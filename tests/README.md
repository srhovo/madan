# 码单器测试脚本

## 可读版与用户版

- 先执行 `npm run build:check`。统一测试入口和 CI 都会拒绝源码与成品不一致、HTML/CSS 变化、脚本语法树变化、模块缺失或压缩无收益。
- `npm run test:equivalence` 对照同版本 `index.source.html` 和 `index.html`，覆盖 320、360、390、430、768、769、1280 七个宽度、空库与旧数据，以及开单、礼物和切回开单。对比字段状态、坐标、宽高和像素。此项在隔离浏览器关闭动画并隐藏浮动提示，真实触控、输入、弹层与提示另用专项核对。
- 需要源码格式、注释与定点替换的静态/反向测试用可读版，涉及界面、存储、备份、原生模拟、用户入口和 OTA 的运行测试用生成版。历史对照优先取对应提交的可读文件，早期没有可读文件时取当时的 index.html。
- 发布后回读各平台页面和 ZIP，检查启动、首笔金额与教程。验证旧 APK 需要对照包内真实页面、检查脚本、插件注册，再做同来源切换。安卓系统、弱网、微信外部跳转和真实 APK 安装情况单列，禁止从桌面模拟外推。

## 开单与安卓升级

使用 `npm ci` 安装锁定的测试依赖，并用 `npx playwright install chromium` 准备浏览器。也可以将 `CHROME_PATH` 指向本机可用的 Chromium。

- `npm run test:ci` 要求有当前版本的 OTA 压缩包，同时检查区间候选、历史并发和备份撤销。
- `npm run test:ui` 在多个宽度验证开单、折扣、锁定、长名单、管理、礼物和星数区间。可另行安装 WebKit、Firefox，设置 `TEST_BROWSER=webkit` 或 `TEST_BROWSER=firefox` 运行。
- `npm run test:release` 使用隔离会话验证刷新、备份导入导出、断网、旋转、外部入口模拟和多页面同时开单。
- `node tests/upgrade-android.cjs ../old.html` 使用此前正式版 HTML 创建资料，切换为本次发布入口，核对原历史、金额、单价库、派单锁定和备注。可在末尾追加从旧 APK 提取的 `assets/public/index.html` 路径。测试使用本地模拟网页来源，系统安装与外部应用跳转需另做真机验证。
- `node tests/ota-upgrade.cjs /path/to/old.apk` 读取已有 APK 的页面、更新脚本和插件注册信息，在隔离浏览器模拟原生桥。检查一次切换、启动确认、断网重开、派单锁定和历史回填。正式部署后追加 `--live` 读取实际清单和 ZIP 并比对本地版本。此测试不会安装或改写 APK，不能证明具体手机的原生插件、系统网络或签名行为。
- `node tests/ota-e2e.js` 从实际 OTA 包解压并模拟原生启动，检查健康回执和同版本避免重复下载。

## 微信跳转专项

运行 `bash tests/run-all.sh --only=wechat` 验证本机偏好、保存、重试、历史失效、超额卡费以及原生能力降级。该套件在快速和全量流程中运行，模拟剪贴板和外部微信。

另在有 playwright-core 和 Chromium 的环境运行 `CHROME_PATH=/path/to/chromium node tests/wechat-touch.cjs index.html`。可追加上一版 HTML 路径及截图目录。使用隔离浏览器上下文和测试域，实际读写浏览器剪贴板，模拟外部微信。覆盖两套布局、六种宽度、主按钮和悬浮按钮、滑动取消、长按松手、重开、重复制与重载。原生验收见[安卓接入说明](../native/android/README.md)。

## 文件

| 文件 | 来源 | 用途 |
| --- | --- | --- |
| `码单器8.3_AI可运行全链路测试脚本_8.3架构版.py` | 本地资产 | 五段式全链路：静态架构 / JS 语法 / 计算引擎 / 真实素材提取 / DOM 链路，另加边界诊断探针 |
| `_materials.json` | 从上游脚本原样导出 | 真实素材与期望名单（40KB 聊天记录），供上面的脚本读取 |
| `dom-full.js` | 上游一致 | 适配懒加载 chunk 的 DOM 全链路联动（26 项） |
| `combo.js` | **已加固** | 跨模块组合联动（6 大场景 / 27 项，含 8.3.19 回归看护） |
| `project-chain.js` | **新增** | **喂入链路**（界面输入 → 解析 → 结算 → 渲染）真机回归，122 项 |
| `mutate-chain.py` | **新增** | 对 `project-chain.js` 做变异测试，9 条链路级缺陷 + combo.js 交叉验证 |
| `price-alias.js` | **新增** | 精确项目「其他名字」（多别名）专项，含反向验证 |
| `history-refill.js` | **新增** | 历史记录「编辑回填」详情同步专项，含反向验证 |
| `hint-dynamic.js` | **新增** | 辅助提示随实际情况变化专项（重点守刷新链路），含反向验证 |
| `gift-quantity.js` | **新增** | 礼物码单「单价 × 个数 = 总价」专项（重点守动态注入元素的绑定与显隐），含 6 种反向验证 |
| `hint-layout.js` | **新增** | 输入框提示文案 + 动态控件类名专项（**真实浏览器**；守提示消失/截断/折行与 classname 这类无效属性），含反向验证 |
| `percent-card.js` | **新增** | 单子百分比加价与礼物扣卡费专项：96,000 组百分比舍入、8,985 组扣款边界、项目范围、分成、超额拦截、历史与备份往返、连点重试 |
| `percent-card-touch.cjs` | **新增** | 上述功能的触屏端到端（**真实浏览器**）：五档宽度 × 完整/精简、提示与清空恢复、卡费备注保护、历史回填；需 playwright-core 与 Chromium |
| `fee-compare.cjs` | **新增** | 与上一版逐组对照原结算/模板、原固定与关键词规则及表单结果（需旧版 HTML） |
| `fee-negative.py` | **新增** | 注入 5 处计价错误，验证百分比/卡费专项测试能明确报红 |
| `gift-combo.js` | **新增** | 礼物码单多礼物组合（`5满天星+3同心结`）+ 按码单类型隐藏时长那一组 + 服务类型提示分流专项，含反向验证 |
| `gift-fill.js` | **已加固** | 逐项补价（一次补一个、按确定换下一个）+ 纯数字也出候选 + 测试版号不占正式序列专项，含 4 组反向验证 |
| `gift-fill-ui.js` | **新增** | 补价那一排的宽度与按钮可见性（**真实浏览器 / 三档窄屏**）：守「确定·换XX」被裁字、按钮要到「打完组合」就出现、记忆库已有价不重复要求补，含 3 组反向验证（分别报红 21/4/13 项） |
| `version-single-source.js` | **新增** | 版本号单一真源：title ↔ APP_VERSION ↔ version.json ↔ zip 交叉校验（测试号期间允许 version.json 落后一版） |
| `arch-snapshot.js` | **新增** | 架构边界快照：app 方法 / state 键 / feature 顺序不得越界 |
| `check-package-selfcontained.py` | **新增** | OTA 包自包含性：包内 index.html 必须与仓库根逐字节一致 |
| `inline-integrity.js` | **新增** | 内联完整性：`__INLINE_CHUNKS_RAW__` 与 `src/chunks/` 源码一致 |
| `multi-library.js` | **新增** | **同时使用多个价格库**专项：编辑只动当前库 / 查价用并集 / 当前库优先 / 最后一个库不能取消，含 12 组反向验证 |
| `suggest-meta-layout.js` | **新增** | 候选说明行排版（**真实浏览器**）：〔库名〕必须完整落在第一行、两行装不下才放宽到三行 |
| `rule-id-stability.js` | **新增** | 规则 id 稳定性：反复归一化不变 / 增删邻居不影响 / 跨库同名同价不撞车，含反向验证 |
| `season-pair-switch.js` | **新增** | **赛季配对切换**专项（**真实 DOM**）：当前库必须始终参与查价且排最前；点整行切库须与点 ⟳ 一致地收敛赛季对，含反向验证 |
| `_anchors.js` | **新增** | **源码锚点表 + 体检**：13 条变异测试锚点集中登记（含期望命中次数），逐条校验「恰好命中 1 处」；找不到报「代码改过但锚点没同步，反向验证会静默失效」，命中多处报「替换只会作用在第一个位置」。所有依赖锚点的测试改为从这里取，不再各写一份裸字符串 |
| `amount-property.js` | **新增** | **金额属性测试**：固定种子随机 780 组，压「守恒 / 单价线性 / 加价可加 / 折数线性与单调 / 人数线性 / 抽成闭合 / 精度 / 顺序无关 / 非法输入 / 文本与数值一致」十条性质；两组反向验证（聚合漏加、漏乘人数）确保断言不是假的绿 |
| `regression-854.js` | **新增** | 8.3.54 回归（**真实 DOM**）：手输单价不许串项 / 老板记忆删除后不许写错人 / 名字不吃时间、句末标点与身份词（「面面。」不得变「面面.」多算一人；「弯月（歌牌）」不得留括号）/ 输入框内 Ctrl+C 不许劫持 / 清空后按钮与预览复位；七组各配「把修复拆掉必须变红」的反向验证，另含 3 条库列表布局源码守卫 |
| `settlement-build.js` | 结算引擎源码与内联副本、生成幂等及边界异常 |
| `preview-boundaries.js` | 双库查询、同步读取次数、换库、人数文案、相同文本更新、存储故障注入 |
| `run-all.sh` | **新增** | 统一测试入口，一次跑完所有防线并给出汇总退出码 |

> **已退役的脚本不在本目录**：`legacy/` 子目录下的那份"上游"全链路脚本基于
> 8.2.22 编写，在懒加载 chunk 架构引入后已失去回归对照能力，**不再维护、也不参与
> run-all.sh**。把它单独放进 `legacy/` 而不是留在本目录，是为了让"这个已退役"
> 从路径上就能看出来 —— 不必靠记文件名或翻这份文档去分辨。新测试一律用本目录里
> 的 8.3 架构版。

## 依赖

```bash
npm ci                # 还原锁定的 jsdom 和 TypeScript
# Python 脚本自身无第三方依赖，但会调用 node 运行内嵌 JS
```

## 运行

### 推荐：统一入口

```bash
bash tests/run-all.sh              # 全量（含变异测试）
bash tests/run-all.sh --fast       # 跳过变异测试（日常提交用）
bash tests/run-all.sh --only=chain # 只跑某一套
# --only 可选: engine | chunk | arch | chain | dom | combo | fullchain | mutate | package | version | alias | historyrefill | hints | giftqty | hintlayout | percentcard | giftfill | giftfillui | multilibrary | metalayout | ruleid | seasonpair | reg854 | amountprop | xss | uiadapt | dashboard | anchors
```

退出码 `0` 全通过 / `1` 有套件失败。可直接挂 CI。

### 单独运行

```bash
python3 tests/码单器8.3_AI可运行全链路测试脚本_8.3架构版.py --html index.html --report-dir ./report
node tests/dom-full.js index.html ./domfull.json
node tests/combo.js index.html ./combo.json
node tests/project-chain.js index.html ./project-chain.json
node test-engine.js index.html                # 版本号自动提取，勿手写

# 变异测试：验证断言不是「假的绿」
python3 tests/mutate-chain.py
```

> ⚠ `test-engine.js` 的第二个参数是**期望版本号**，省略时自动从 `APP_VERSION` 提取。
> **不要手写**：写错版本会得到一条与代码质量无关的假失败。实测：
> `node test-engine.js index.html 8.3.28` 在 8.3.27 的文件上会输出
> `FAIL: version mismatch, actual=8.3.27 expected=8.3.28`。
> 只有需要显式锁定版本时（CI 断言发版号）才手写。

单套退出码：`project-chain.js` / `dom-full.js` / `combo.js` 为 `0` 全通过 / `2` 断言失败；
`码单器8.3_AI可运行全链路测试脚本_8.3架构版.py` 为 `0` 全通过 / `1` 硬错误。

---

## 各套件的职责边界（不要重叠）

四个 JS 套件各管一段，**故意不互相重复**：

| 套件 | 职责 | 典型病 |
| --- | --- | --- |
| `test-engine.js` | 引擎被喂**正确入参**时算得对不对 | 算法错 |
| `project-chain.js` | 界面输入有没有被**正确喂进去**（单链路力学） | 8.3.25 / 26 / 27 |
| `combo.js` | **跨模块协同**是否断裂 | 集成错 |
| `dom-full.js` | DOM 全链路在懒加载架构下是否可用 | 架构漂移 |

> 判据：若一条变异属于「单条加价链路的力学」（如多项目定位、缓存失效），
> 归 `project-chain.js`；只有当它**同时**牵动两个以上模块时，才进 `combo.js`。
> 把单路径力学塞进组合测试会造成职责重叠、维护成本翻倍。

---

## project-chain.js：为什么还需要一个「喂入链路」测试

`test-engine.js` 把引擎类抠出来在 `vm` 里跑，测的是**「引擎被喂了正确入参时算得对不对」**。
它测不到**「界面上的输入有没有被正确喂进去」**。

而 8.3.25 / 8.3.26 / 8.3.27 是**三连 bug**，全部出在喂入链路上，当时**零自动化覆盖**：

| 版本 | 缺陷 | 归属 |
| --- | --- | --- |
| 8.3.25 | 未保存项目 + 自定义单价算不出总价（手输价没锚到正确项目） | 喂入链路 |
| 8.3.26 | 局数模式总价算错、切「局数/小时」按钮不触发重算 | 喂入链路 |
| 8.3.27 | 清空重打（改时长）时单价被当作「撤销定价」丢弃，总价不刷新 | 喂入链路 |

`project-chain.js` 用**真实 App 实例**（真实 DOM + 真实事件）跑这些场景，不 mock 业务逻辑。

### 两个必须知道的数据源区别（踩过的坑）

| 字段 | 内容 | 加价是否影响 |
| --- | --- | --- |
| `app.orderProjects` | **基础价项目** | ❌ 不受影响，`unitPrice`/`subtotal` 恒为基础值 |
| `pricedAggregate.projects` | **加价后的结算项目** | ✅ 含 `baseUnitPrice` / `surchargeUnitPrice` / `effectiveUnitPrice` / `subtotal` |

界面上 `priceSubtotalNote` 渲染的是 **`pricedAggregate.projects`**。
**断言加价落位必须读 `pricedAggregate`，读 `orderProjects` 会永远读到未加价的值。**

### 加价规则必须先注入

默认 `getRules()` 返回 `[]`。此时加价框只走「纯数字加价」一条路，
**关键词命中、目标歧义、缺价目等分支根本不会被走到**。

实测证据：不注入规则时，把 `combinedNote` 改回 `note + 加价框`（即回归 8.3.19 已修掉的缺陷）
**不会让任何断言变红**。因此脚本用 App 自己的持久化入口 `priceLibraryStore.saveActiveSurcharges()`
注入规则，保证走的是与真人操作一致的存储链路。

---

## mutate-chain.py：证明断言不是「假的绿」

**变异测试**：向 `index.html` 注入已知缺陷，看 `project-chain.js` 能否抓住。
每条变异都对应 CHANGELOG 记录过的真实 bug。抓不住 = 该防线是假的绿。

默认并发数为 2，可用环境变量 `MADAN_MUTATION_WORKERS` 设为 1 至 5。每项独立创建临时文件。检查退出码、JSON 报告、断言集合以及 C2 交叉检出。运行崩溃、报告不完整或组合测试漏检都会让整套失败。

### 这个过程实际抓到的问题（保留记录，勿重蹈）

| 阶段 | 捕捉率 | 暴露的问题 |
| --- | --- | --- |
| 初版 | **1/9** | 断言函数签名写成 `t(name, ok, actual)`，而调用处全按 `(name, actual, expected)` 写 → 大量断言**永远为真** |
| 修断言语义后 | 6/9 | 锚点缩进不符（`index.html` 主脚本是 **1 空格缩进**）、C3 变异本身是空操作 |
| 补关键词规则注入 + 渲染层断言 | 8/9 | C9 仍是盲区：所有用例都走会显式 invalidate 的路径 |
| 补快照失效契约（`cache_contract_*`） | **9/9** | — |

**结论**：只跑一次「全绿」毫无意义。上面 1/9 那次，套件是 114/114 全绿的。

### 两条「变异本身是空操作」的记录（勿重蹈）

| 变异 | 为什么它测不出东西 |
| --- | --- |
| C3（原版）「加价写回 `orderProjects`」 | `resolveProjects` 返回的项目在 `render:false` 且无 targetIndex 时与入参同构；且渲染读的是 `pricedAggregate` 而非 `orderProjects` → 写不写回**观察不到差异**。已换成「加价并入基础单价」 |
| C9（原版）「服务类型框清空后不清理项目」 | 该清理**有两处**：`applyCombinedExpression` 与 `priceMemoryFeature.handleServiceTypeInputChange()`。删掉任一处，另一处仍生效 → 实测渲染输出**逐字节相同**。已换成「快照不随加价框失效」 |

> 教训：**变异改动必须实测确认它真的改变了行为**，否则会把「测不出来」误判成「测试盲区」。

### 交叉验证：combo.js 曾经的真盲区

`combo.js` 的 `combo2` 场景往备注写了关键词 `甜蜜单`，却只断言 `okCalc === true`。
注入「备注重新参与加价」（8.3.19 已修的缺陷）后，`combo.js` **仍然 exit 0**。

实测对照（同一变异）：

| 信号 | 原始 | 变异 |
| --- | --- | --- |
| `okCalc` | `true` | **`false`** |
| `discountedPrice` | `180` | **`-`** |
| `surchargeStatus` | `""` | **`⚠ 加价关键词命中了…`** |

变异是**可观测的**，只是原版没断言这些信号。**2026-09-14 已加固**：
`combo2` 现注入启用规则并断言 4 项，注入该变异后报 4 条失败、exit 2。
`mutate-chain.py` 把它固化为长期交叉验证项。

---

## 相对上游脚本的适配

全部属于「**脚本滞后于架构**」，不是产品缺陷。每一条都做了「改前 / 改后」对照验证。

| 编号 | 问题 | 上游表现 | 8.3 架构版处理 |
| --- | --- | --- | --- |
| **A1** | 懒加载 chunk 未解包 | `49个类完整` 报 `DataPortabilityFeature` / `DurationCalculatorFeature` 缺失 | 新增 `unpack_chunks()`：按**行尾**定位 + JS 模板语义求值，把 chunk 源码合并进检索源 |
| **A2** | Feature 注册名写错 | `23个Feature完整` 报 `dataPortability` 缺失 | 实际注册名是 `dataPortabilityFeature`（见 `this.lazyFeatures`），已纠正 |
| **A3** | DOM id 写错 | `关键DOM ID完整` 报 `dataPortabilityModal` 缺失 | 实际 id 为 `dataPortabilityPanel`，已纠正 |
| **A4** | 未等懒加载 | `完整页面DOM链路` 崩溃于 `buildBackup` 未定义 | 主动 `await app.ensureLazyFeature(name)` 后再断言 |
| **A5** | Feature 数硬编码 | 硬编码 23，架构演进即脆断 | 改为「核心全在 + 总数 ≥ 23」的语义判定 |
| **A6** | 期望 DOM id 已被产品下线 | `关键DOM ID完整` 报 `diyLayoutModal` 缺失 | 8.3.23 起 DIY 布局弹窗**整体下线**（CHANGELOG §8.3.23），该 id 在 `index.html` 中出现 **0 次**，仅存 `diyLayoutBtn` / `diyLayoutIconUse`。已从期望清单移除 |

### A1 的实现坑（勿改）

解包 chunk 时有两个必须避开的陷阱：

1. **结束位置必须用「整行行尾」**，不能用首个 `` `; ``。chunk 内的内层模板字符串同样以反引号结尾，首个匹配会在约 3.2k 字符处提前截断，漏掉 95% 内容。
2. **必须走 JS 模板字符串语义求值**，不能 Python 直接 `json.loads`。内层 `` \` `` 与 `\${` 转义只有在模板求值后才还原为 JSON 可解析形态；Python 侧会撞 `Invalid \escape`。

---

## 提取段的差异分类机制

上游的比对是「完全一致才算通过」，会把**基准本身的问题**误报为**产品缺陷**。

上游 `EXPECTED` 名单**自身不自洽**——它同时包含：

```
卡密黄色          ← 带颜色后缀，说明「保留颜色词」
孤豪              ← 不带后缀，说明「剥离颜色词」
```

两种互相矛盾的期望共存，说明该名单是**人工速记**而非严格基准。

### 判定口径

| 分类 | 含义 | 计硬失败 |
| --- | --- | --- |
| **strict** | 单条构造用例，必须完全一致 | ✅ |
| **realMissing** | 期望项缺失，且无法用包含关系解释 | ✅ |
| **unrelated** | 多出的项在期望名单里找不到任何对应 | ✅ |
| **contained** | 实际是期望的超集（`孤豪蓝色` ⊃ `孤豪`），且期望语义已裁决 | ❌ 计为「已知偏差」 |

**关键口径**：判定**不要求数量相等**。因为「3 个期望项被并入 7 个更长结果」时数量必然对不上，但每项差异都被解释。若强制等量，会把「已知偏差」误报为「硬失败」。

> 该口径已用 9 组模拟用例自检：能放过已知偏差（颜色/数字），
> 但**不放过**真错误（缺名字、多无关名字、已知偏差与真错误混合）。

---

## 提取边界哨兵（期望语义已裁决）

**用户裁决（2026-09-11）**：

1. 颜色后缀 → **应剥离**。`孤豪 蓝色` 期望 `孤豪`
2. 条目内残留数字 → **应剥离**。`1. 1安然` 期望 `安然`
3. 颜色属**特殊情况**，不常见

### 当前实现 vs 期望

| 输入 | 实际 | 期望 | 状态 |
| --- | --- | --- | --- |
| `1. 孤豪 蓝色` | `孤豪蓝色` | `孤豪` | ⚠️ 已知偏差 |
| `1. 孤豪蓝色` | `孤豪蓝色` | `孤豪` | ⚠️ 已知偏差 |
| `1. 1安然` | `1安然` | `安然` | ⚠️ 已知偏差 |
| `1. 无忧（上班版） 蓝色` | `无忧(上班版)蓝色` | `无忧(上班版)` | ⚠️ 已知偏差 |
| `1. kk猫🐾 蓝色` | `kk猫` | `kk猫` | ✅ |
| `1. 安然` | `安然` | `安然` | ✅ |
| `1. 928H` | `928H` | `928H` | ✅ 真名含数字不得误伤 |
| `我拍了拍"See.佳一(娱乐)"` | `佳一` | `佳一` | ✅ |

**根因**：`EnhancedNameExtractor.decidePlayableName()` 的第 4947 行强分隔符清单里含 `👑🐾/|\` 等，但**不含颜色词，也不含空格**。所以 `孤豪👑 蓝色` 会出 `孤豪`（👑 连带吃掉颜色），而 `孤豪 蓝色` 会出 `孤豪蓝色`（空格不是分隔符，颜色留下）。同一性质的内容，因前置分隔物不同得出两种结果。

### 为什么登记而不修

| 维度 | 评估 |
| --- | --- |
| 收益 | 接龙中偶发颜色标记被正确剥离（用户判定为「特殊情况，不常见」） |
| 风险 | `decidePlayableName()` 是**提取链路核心**，输出会影响老板记忆、单价记忆、历史记录、价格库匹配等**全部下游功能** |
| 测试覆盖 | 该模块此前几乎为空，且期望名单本身不自洽 |
| 依据 | 《工程推进指令》三.4「不为重构/理论优雅增加风险」 |

**决策**：登记为已知边界行为，**不修改产品代码**。

### 哨兵的作用

脚本把「实际值」与「期望值」**同时钉进报告**。将来若有人改动提取逻辑：

- 若行为**变好**（如真的剥离了颜色）→ 报告会显示偏差项减少，可确认改进生效
- 若行为**变坏**（如误伤真名 `928H`）→ 报告会立刻显示该哨兵项由 ✅ 变 ⚠️，暴露无声回归

**这比现在修改更有价值**：它把「边界行为」变成了可对比的快照。

---

## 为什么上游脚本退休

不是因为「不好用」——它的五段式设计、真实素材回归、归一化比对三个理念都很正确，
8.3 架构版完整继承了这三点。退休的原因是：

它基于 **8.2.22** 编写，而 8.3.x 引入了**懒加载 chunk** 架构。
5 处失败全部来自这个架构演进，且**在未修改的 8.3.17 基线上失败得一模一样**——
即它已经失去了「版本间回归对照」的能力。

上游原版作为**历史参照**保留在 `tests/legacy/` 子目录，不再维护、不参与
run-all.sh。放到子目录里是为了让"已退役"这件事从路径上一眼可见 ——
原先它和现役的"8.3架构版"并排放在同一目录、文件名又高度相似，
只靠这份文档说明谁是现役的，太依赖记忆。新测试请用 8.3 架构版。

浏览器专项可通过环境变量 `CHROME_PATH` 指定 Chromium 可执行文件的绝对路径。未设置时沿用各套件原有查找方式。指定的程序启动失败时测试会报错。

### 名字索引复测

- `bash tests/run-all.sh --only=nameindex` 在两个隔离实例中对比顺序查找与索引查找。通过只表示两者行为一致，提取规则的正确性仍由五段式测试及人工复核判定。
- `node tests/name-index.cjs index.html /path/to/baseline.html` 与指定基线逐组比对。测试不输出原始聊天材料。
- 可选的 `CHROME_PATH=/path/to/chromium node tests/name-benchmark.cjs /path/to/baseline.html index.html` 需要独立可用的 Playwright 环境。比较不同名单规模下的同步识别时间，覆盖复用索引、重建索引和单条首项匹配。数字不含输入防抖、学习保存、复核和页面绘制。共享 CI 不用墙钟耗时决定通过与否。

### 名字复核

- `bash tests/run-all.sh --only=namereview` 使用合成群聊和隔离存储，覆盖三种提取方式、局部选择、取消与撤销、拒写恢复、清空重开、同名合并、原文转义及继续应用。与索引测试共用 `name-harness.cjs`，不加载个人浏览器数据。
- `CHROME_PATH=/path/to/chromium node tests/name-touch.cjs` 使用另备的 Playwright 运行四档触控模拟，检查面板可见性、长名单末项和应用后金额。脚本只载入本地候选 HTML，其余联网请求全部拦截。
- 自动弹窗以当前提取结果的复核理由为准。新名字不会单独触发弹窗。只在确认时写入明确选择的行。测试中的旧接口对照不代替实际交互测试。
- `CHROME_PATH=/path/to/chromium node tests/name-visual.cjs /path/to/baseline.html` 分别对比 320、390、768 像素宽度下输入总价后的主页面及取消复核、按原结果应用后的主页面，同时检查名单、底栏总价与报单。两份 HTML 在同一 Chromium 进程使用相同视口、字体和渲染设置，排除本次有意更改的弹窗。

### 首屏测速

在仓库根目录运行。基线可从旧版 Git 提交中单独导出。默认使用本地 Chromium 和 390 × 844 触屏视口。每次导航使用干净的浏览器上下文，浏览器进程复用，回环 HTTP 传输 gzip 页面，不使用响应缓存，拦截外部请求。每版预热 3 次，随后交替运行并输出 P50、P90（毫秒）。测速时请单独运行，不在 CI 中按耗时判定通过。

```bash
node tests/startup.cjs /path/to/previous.html index.html 30
CPU=2 MBPS=4 OUT=/tmp/madan-empty.json node tests/startup.cjs /path/to/previous.html index.html 30
CPU=2 FROM_FILE=1 node tests/startup.cjs /path/to/previous.html index.html 30
CPU=2 ITEMS=240 node tests/startup.cjs /path/to/previous.html index.html 30
ITEMS=80 LIBRARIES=3 TEST_BROWSER=webkit node tests/startup.cjs /path/to/previous.html index.html 30
```

- `FROM_FILE=1` 直接打开独立的本地 HTML，适合检查空库离线启动。所有外部 HTTP 请求均拦截，不含原生进程和 WebView 容器启动时间。
- `CPU` 为处理器降速倍数。`MBPS` 非零时限制下载带宽并设置 60 毫秒延迟。两种限速仅支持 Chromium，默认均不限速。
- `ITEMS` 为每库项目数，默认空库。设置后用旧版生成同一份测试数据，在导航前写入价格库、老板记录和 10 条历史。`LIBRARIES` 默认 1。`TEST_BROWSER` 可选 chromium、webkit、firefox。Firefox 仅使用窄视口和触控，不启用移动端模拟。
- 可指定 `CHROME_PATH`、`WEBKIT_PATH` 或 `FIREFOX_PATH`。可选的 `OUT` 写出设置及全部测量样本，请指定已存在的目录。
- `responseEnd` 和 `fcp` 分别从导航起点量到接收完成和首次内容绘制。`ready` 量到应用完成初始化、动态单价框已挂载。`init` 是从 DOM 可交互到这一步的时间。
- `field` 量到初始化后第二次动画帧回调，核对总价框位于视口内且可编辑。这给浏览器留出一次绘制机会，不能代替实机触摸测量。
- `preview` 从派发金额输入到页面自行更新底栏合计。`search` 是紧接着第一次调用项目联想的同步耗时。每次都校验金额、载入的库及条目数和查询能否命中。

### 昵称、性能和跨版本验证

统一入口 `bash tests/run-all.sh --fast` 包含下列确定性检查，可用 `--only=名称` 单独运行。

| 名称 | 验证内容 |
| --- | --- |
| types | TypeScript 严格检查结算引擎 JS 和编译期反例，禁止输出产物 |
| duration | 时长输入、跨日、结算档位、同值格式单选、错误拦截及回填 |
| nickname | 三种锁定字段的空值、数字、旧存储、Cookie 兜底及备份 |
| namepure | 姓名纯逻辑，默认用独立的顺序查找实现作为对照 |
| pinyin | 从源表生成内联表，核对每个码位的全拼、首字母和空位。跨版本脚本还会比对旧版 |
| startup | 首屏布局、首笔预览、快速连打与输入法、空闲任务中断、启动工作量、失败回滚、重试与迁移 |
| priceindex | 查价、切库、来源、可变对象、搜索缓存和工作量。无基线时做同版回归 |
| workload | 短查询、价格变化与候选一致性、归一化次数、拼音复用、历史分页、加价、复制重试、清空及回填 |
| workloadimport | 旧备份、首次或后续拒写时的回滚、重试与撤销 |

跨版本检查从仓库根目录运行。保留一份独立的上一版 HTML，选用支持多价格库和姓名复核的版本。常规 CI 不依赖旧包。下方浏览器专项需要另备 Playwright 和可用的 Chromium。

```bash
bash tests/compare-baseline.sh /path/to/previous.html
export CHROME_PATH=/path/to/chromium
node tests/nickname-touch.cjs
node tests/duration-touch.cjs
node tests/name-touch.cjs
node tests/name-visual.cjs /path/to/previous.html
node tests/workload-visual.cjs /path/to/previous.html
node tests/startup-visual.cjs /path/to/previous.html
node tests/workload-bench.cjs /path/to/previous.html index.html
node tests/workload-bench.cjs /path/to/previous.html index.html --queries
```

浏览器测试只加载本地 HTML，拦截外部请求。高频操作使用合成数据，按空库、40 项、240 项和三库各 80 项分组。每种操作交替执行两版，预热 3 次再测量 15 次，报告同步耗时中位数与 P90。每次也比较返回值和相关区域内容。布局测量不涵盖整帧绘制，浏览器模拟不能替代手机实机验证。复测时单独运行计时脚本，保留所有轮次，避免在共享 CI 中用毫秒数决定是否通过。

单文件候选尚未打包时，旧的正式 OTA 与工作区故意不同。若要验证打包相关规则，在独立副本中生成配对的临时包和清单。不要将它们作为正式版本提交。

参数 `--queries` 单独比较大量命中、精确命中和无匹配，每项预热 5 次后交替测量 100 次。

### 百分比加价与礼物卡费

- `bash tests/run-all.sh --only=percentcard` 运行 `percent-card.js`，覆盖单子百分比加价与礼物扣卡费的舍入、范围、超额拦截、历史与备份往返、连点重试和跨库场景。
- `node tests/fee-compare.cjs /path/to/previous.html index.html` 对照上一版的原结算与输出模板、固定/关键词/未匹配规则及表单预览结果，确认原有行为不变。
- `python3 tests/fee-negative.py index.html` 向临时副本注入 5 处计价错误，验证专项测试能明确报出断言失败。
- `CHROME_PATH=/path/to/chromium node tests/percent-card-touch.cjs index.html [截图目录] [基线HTML]` 使用触屏模拟检查 360 至 1024 五档宽度下的完整/精简布局，覆盖提示恢复、卡费备注保护、清空与历史回填。需要另备 playwright-core。

### 时长计算

- `bash tests/run-all.sh --only=duration` 运行输入和订单回填检查。
- `node tests/duration.cjs index.html /path/to/previous.html` 额外遍历 0 至 1439 分钟，每分钟核对自动、零局、上限前一局、上限和超过上限一局五种情况。此项比较引擎结果，界面在缺失时间、无有效局数或输入错误时的拦截另有断言。
- `CHROME_PATH=/path/to/chromium node tests/duration-touch.cjs` 检查弹窗等宽等高、首次打开、横竖屏、缩小可视区域、展开依据、连续输入和回填。使用浏览器模拟触控，实际的系统键盘和安全区需另行在设备上复核。
