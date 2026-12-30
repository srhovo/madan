#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""变异测试：向 index.source.html 注入「喂入链路」级别的缺陷，验证 tests/project-chain.js 能抓住。

与 /tmp/mutate.py（面向 test-engine.js，改的是引擎内部算法）不同，
本脚本改的是**界面事件 → 状态 → 结算 → 渲染**这条链路，
每条变异都对应 CHANGELOG 里记录过的真实历史 bug。若抓不住，说明该防线是「假的绿」。

注意：index.source.html 主脚本内部使用 1 空格缩进（非 2/4 空格），锚点必须按实际文本匹配。
"""
import json
import os
import subprocess
import sys
import tempfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

# 路径相对脚本自身定位，保证仓库克隆到任意目录都能跑。
# （早先版本写死了一个绝对路径，只在开发机上有效，属可移植性缺陷。）
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'index.source.html')
TEST = os.path.join(ROOT, 'tests', 'project-chain.js')

MUTATIONS = [
    # ── 加价落位链路 ──────────────────────────────────────────────
    (
        'C1 数字加价忽略 targetIndex（回归 8.3.21 修复）',
        "let manualIndexes = sourceProjects.map((_, index) => index);\n if (sourceProjects.length > 1 && !targetAll && targetIndex >= 0 && targetIndex < sourceProjects.length) {\n manualIndexes = [targetIndex];\n }",
        "let manualIndexes = sourceProjects.map((_, index) => index);",
    ),
    (
        'C2 备注重新参与加价（回归 8.3.19 决策）',
        # 8.4.5 的 feeKind 统一读取手填和结构化项目的加价。空加价已提前返回，
        # apply 的 note 参数固定为空，故应在实际输入源混入备注，才能复现同一缺陷。
        "const raw = String(this.el.inputs?.surcharge?.value || '').trim();",
        "const raw = [this.el.inputs?.note?.value, this.el.inputs?.surcharge?.value].filter(Boolean).join(' ').trim();",
    ),
    # C3 原拟「把带加价的项目写回 orderProjects」。
    # 实测该变异**不改变任何行为**：resolveProjects 返回的 projects 在
    # render:false 且无 targetIndex 时与入参同构，且下游渲染读的是
    # pricedAggregate 而非 orderProjects，因此写不写回观察不到差异。
    # 结论：orderProjects 与结算结果本就是两条数据流，不存在「污染」路径。
    # 改用真正会破坏「基础价独立性」的变异：让 createProject 把加价并进基础单价
    # （即历史上最典型的「加价被固化进单价」缺陷）。
    (
        'C3 加价并入基础单价（加价被固化，破坏基础价独立性）',
        "unitPrice: baseUnitPrice,\n baseUnitPrice,\n surchargeUnitPrice,",
        "unitPrice: effectiveUnitPrice,\n baseUnitPrice: effectiveUnitPrice,\n surchargeUnitPrice: 0,",
    ),
    # ── 单位换算链路 ─────────────────────────────────────────────
    (
        'C4 1h 不再按 3 局换算（局数模式）',
        # 只破坏换算倍率，保留实际返回结构，避免生成与计价无关的异常。
        ": hours * 3 + minutes / 20 + rounds;",
        ": hours + minutes / 20 + rounds;",
    ),
    # ── 渲染链路 ────────────────────────────────────────────────
    (
        'C5 小计改用基础项目渲染（丢掉加价）',
        "pricedPriceBreakdown: feature.formatProjectPriceBreakdown(pricedAggregate.projects, pricedAggregate),",
        "pricedPriceBreakdown: feature.formatProjectPriceBreakdown(baseAggregate.projects, baseAggregate),",
    ),
    (
        'C6 金额截断为整数（丢掉小数）',
        "static roundThree(value) {",
        "static roundThree(value) { return Math.round(Number(value) || 0);",
    ),
    # ── 刷新链路（8.3.26 / 8.3.27 病灶）──────────────────────────
    (
        'C7 加价框输入不再触发重算（刷新断链）',
        "refreshOrderPreview() {\n if (!this.autoPriceFeature?.syncUI) return false;",
        "refreshOrderPreview() {\n if (true) return false;\n if (!this.autoPriceFeature?.syncUI) return false;",
    ),
    (
        'C8 切单位后表达式不再重算（回归 8.3.26 修复）',
        "if (changed && this._expressionActive) {",
        "if (false && changed && this._expressionActive) {",
    ),
    # C9 原拟「服务类型框清空后不再清理项目」。
    # 实测该变异**不改变任何行为**（见下方 diagnosed_as 说明）。
    # 改用同族但会真正断链的变异：让结算快照不再按「加价框内容」失效，
    # 于是改了加价框但缓存命中旧结果 —— 这就是 8.3.26「按钮点了不重算」的同款病灶。
    (
        'C9 结算快照不再随加价框失效（缓存命中旧结果）',
        "surcharge: String(feature.getElement('surcharge')?.value || ''),",
        "surcharge: '',",
    ),
]


COMBO = os.path.join(ROOT, 'tests', 'combo.js')
# C2 曾经仅被项目链路测出。备注参与加价必须同时被组合测试检出。
CROSSCHECK = {1}


def run_checks(script, html, report):
    """只接受完整报告与退出码相符的运行。崩溃、缺失断言或旧报告不能计作检出。"""
    process = subprocess.run(['node', script, str(html), str(report)], cwd=ROOT,
                             capture_output=True, text=True)
    if process.returncode not in (0, 2):
        raise RuntimeError(f'{script} 执行异常，退出码 {process.returncode}\n{(process.stdout + process.stderr)[-600:]}')
    data = json.loads(report.read_text(encoding='utf-8'))
    checks = data['checks']
    if not isinstance(checks, dict) or not checks or data.get('error'):
        raise ValueError(f'{script} 未返回完整断言')
    if any(not isinstance(v, dict) or type(v.get('ok')) is not bool for v in checks.values()):
        raise ValueError(f'{script} 的断言状态不完整')
    failed = [key for key, value in checks.items() if not value['ok']]
    if data.get('ok') is not (not failed) or (process.returncode == 2) != bool(failed):
        raise ValueError(f'{script} 的报告与退出码不一致')
    return set(checks), failed


def check_mutation(index, base, expected):
    name, old, new = MUTATIONS[index]
    if base.count(old) != 1 or old == new:
        raise ValueError(f'锚点未唯一命中或变异无效，{name}')
    with tempfile.TemporaryDirectory() as folder:
        path = Path(folder)
        html = path / 'mutant.html'
        html.write_text(base.replace(old, new, 1), encoding='utf-8')
        scripts = [TEST, COMBO] if index in CROSSCHECK else [TEST]
        results = {}
        for script in scripts:
            keys, failed = run_checks(script, html, path / (Path(script).stem + '.json'))
            if keys != expected[script]:
                raise ValueError(f'{name} 更改了断言集合，不能计作检出')
            results[script] = failed
        return name, results


def main():
    base = Path(SRC).read_text(encoding='utf-8')
    expected = {}
    with tempfile.TemporaryDirectory() as folder:
        for script in (TEST, COMBO):
            keys, failed = run_checks(script, SRC, Path(folder) / (Path(script).stem + '.json'))
            if failed:
                print(f'基线断言失败 {Path(script).name} {failed}')
                return 1
            expected[script] = keys
            print(f'基线 {Path(script).name} {len(keys)} 项通过')

    # 每个变异用独立文件和进程。限制并发，保留低内存机器串行运行的选择。
    workers = max(1, min(5, int(os.getenv('MADAN_MUTATION_WORKERS', '2'))))
    with ThreadPoolExecutor(max_workers=workers) as pool:
        jobs = [pool.submit(check_mutation, i, base, expected) for i in range(len(MUTATIONS))]
        results = [job.result() for job in jobs]
    caught = cross = 0
    for name, found in results:
        caught += bool(found[TEST])
        cross += bool(found.get(COMBO))
        for script, failures in found.items():
            print(f'[{Path(script).name}] {name} {failures[:3] or "漏检"}')
    print(f'变异捕捉率: {caught}/{len(MUTATIONS)}（project-chain.js）')
    print(f'交叉覆盖: {cross}/{len(CROSSCHECK)}（combo.js）')
    return 0 if caught == len(MUTATIONS) and cross == len(CROSSCHECK) else 2


if __name__ == '__main__':
    sys.exit(main())
