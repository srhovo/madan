"""向独立的临时 HTML 注入单处计价错误，验证专项测试能明确报告断言失败。"""
import hashlib
from pathlib import Path
import subprocess
import sys
import tempfile

TEST_DIR = Path(__file__).resolve().parent
TARGET = Path(sys.argv[1]) if len(sys.argv) > 1 else TEST_DIR.parent / 'index.source.html'
CHECK = TEST_DIR / 'percent-card.js'
FAULTS = [
    ('误按总人数分摊卡费', 'const fee = Math.round(context.cardFee * 100);',
     'const fee = Math.round(context.cardFee * 100 / Math.max(1,context.peiPeiCount));'),
    ('超额时仍生成订单', 'if (fee > before) result.cardFeeError', 'if (false) result.cardFeeError'),
    ('误把百分比套给所有项目', 'manualIndexes = [targetIndex];',
     'manualIndexes = percent === null ? [targetIndex] : manualIndexes;'),
    ('恢复历史时遗漏卡费', "Number(order?.mode) === 2 ? (order.cardFee ?? '') : OrderEngine.getHistoryRawSurcharge(order)",
     "Number(order?.mode) === 2 ? '' : OrderEngine.getHistoryRawSurcharge(order)"),
    ('百分比先舍单价再乘数量', 'this.withPercent(this.roundThree(baseUnitPrice * calculationQuantity), percent);',
     'this.roundThree(effectiveUnitPrice * calculationQuantity);'),
]


def run(target):
    return subprocess.run(['node', str(CHECK), str(target)], capture_output=True, text=True, timeout=90)


def main():
    original = TARGET.read_bytes()
    source = original.decode('utf-8')
    control = run(TARGET)
    if control.returncode or 'PASS' not in control.stdout:
        raise RuntimeError(control.stderr or '正常样本未通过')
    print('PASS 正常对照', hashlib.sha256(original).hexdigest(), flush=True)
    with tempfile.TemporaryDirectory() as directory:
        for i, (name, before, after) in enumerate(FAULTS):
            if source.count(before) != 1 or before == after:
                raise RuntimeError('锚点不唯一或变异无效 ' + name)
            mutated = source.replace(before, after, 1)
            path = Path(directory) / f'mutation-{i}.html'
            path.write_text(mutated, encoding='utf-8')
            outcome = run(path)
            if outcome.returncode != 1 or 'AssertionError' not in outcome.stderr or 'percent-card.js:' not in outcome.stderr:
                raise RuntimeError(name + ' 没触发预期断言 ' + outcome.stderr[:350])
            line = next(line for line in outcome.stderr.splitlines() if 'percent-card.js:' in line)
            print('PASS 检出', name, line[line.index('percent-card.js:'):].rstrip(')'), flush=True)
    if TARGET.read_bytes() != original:
        raise RuntimeError('目标文件变化，请重新运行')


if __name__ == '__main__':
    main()
