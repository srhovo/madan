# 码单器

> 陪玩团 / 陪玩俱乐部 / 代练团 / 游戏代打 — 陪玩团订单结算、码单、报单工具。纯前端单页应用，无需后端、无需注册，开箱即用，支持网页版与 Android APK 离线使用。

## 观看使用教程

在「管理 → 使用说明与教程」点「播放使用教程」，可全屏观看。新版教程采用 48 kHz 普通话配音，用下雪、林林和小1演示区间计价、加价、扣卡费、重名编辑与备份换机。

[播放视频](https://cdn.jsdmirror.com/gh/srhovo/tutorialvideo@d93820ef9e7b0ce223070d4b11d67f18437d033a/video.mp4) · [备用线路](https://cdn.jsdelivr.net/gh/srhovo/tutorialvideo@d93820ef9e7b0ce223070d4b11d67f18437d033a/video.mp4) · [章节和字幕](https://github.com/srhovo/tutorialvideo#按操作跳转)

- 开单和打开说明时均不请求视频。点击播放才连接主线路。起播缓慢或持续卡顿时，程序会试读备用线路的前 1 KiB，验证成功且原播放仍未恢复才切换。播放错误时直接尝试备用线路。每次自动切换最多一次，避免来回跳转。
- 手动点「换线路」可以接着原进度和倍速播放。手机要求再次点播放时按提示操作。两条线路都失败时可重试。退出播放器会停止播放、释放视频，并取消尚未完成的试读。
- 视频地址固定到同一份内容。更新时一并核对两个仓库中的 `TUTORIAL_VIDEO_URL`、章节和字幕。可用 `TUTORIAL_FILE=../tutorialvideo/video.mp4 node tests/tutorial-player.cjs` 检查成片解码、拖动与续播。

## 这是什么

专为**陪玩团、陪玩团俱乐部、代练工作室、游戏代打团队**设计的订单结算报单码单工具，也可用于日常的**码单、报单、分成计算**。

如果你日常需要：
- 在群里接单、派单、报单，记录陪陪和老板信息
- 手动算团抽成、平台抽成、陪陪到手
- 反复查价格表、算折扣、统计时长
- 把结算结果整理成文本发到群里或存档

码单器帮你**把这一整套流程压缩到几秒钟**：
填好字段 → 点一下 → 自动算好钱 → 自动生成可复制的订单文本。

## 界面与操作

| 任务 | 在哪里操作 | 操作结果 |
| --- | --- | --- |
| 切换业务 | 顶部「单子码单 / 礼物码单」 | 在同一张表继续填。重复点当前模式不会切换分成。跨模式时加价与扣卡费分别处理，有值被清空时会提示。 |
| 改分成 | 点模式下面的「分成」 | 直接选默认比例、已有比例或新建，当前比例始终可见。 |
| 填人和价格 | 人员信息旁的「老板库」、计价区旁的「单价库」 | 点记录填入本单。要维护资料则从右上角「管理」进入，点记录打开编辑器。 |
| 减少空白输入框 | 顶部「完整 / 精简」 | 精简收起空的叠折、时长、加价或扣卡费、备注，以及常规说明。点「＋」展开，已填项继续显示。 |
| 核对计价 | 总价旁提示、底部金额区 | 多人单显示每人原价或每人金额，加价时区分加价前原价与已含加价的折前小计。组合礼物分项列出单价、数量和小计。 |
| 看输出或改错 | 手机底部金额区，电脑右侧订单详情 | 手机有结果时点开核对，关掉回到填写位置。缺金额或扣卡费超额时可直接定位输入框。 |
| 找回历史 | 顶部「历史」 | 点正文不会覆盖草稿。明确选择「用作新单」或「修改原单」，替换未提交的草稿前会提示。 |
| 调整其他设置 | 右上角「管理」 | 记忆库、名字与学习、自定义比例、备份、微信跳转和帮助集中在这里。 |

## 功能一览

### 订单结算
- 录入陪陪、派单、老板、单价、数量 / 时长、备注
- 自动计算：折扣后总价 → 团抽成 → 平台抽成 → 陪陪到手
- 支持自定义分成比例（默认 5/20/75 与 10/20/70 两档）。先选单子或礼物模式，填齐团抽、派抽、陪陪到手三项并核对合计。创建时可选「仅保存」或「保存并使用」，重置输入保留所选模式。
- 礼物码单的加价框变为「扣卡费」：在每人分成到手后按人扣一次，总价、团抽和派抽不变。卡费自动写入备注，超出每人到手金额时不能生成；切换码单类型会清空费用。
- 折数输入兼容多种写法，`8` / `80` / `0.8` 均识别为 8 折

### 价格库
- 最多 6 个独立价格库，可按游戏或模式切换
- 每个库支持：
  - **精确单价**：按服务类型直接设定单价，点列表左侧填入本单，右侧可编辑或删除
  - **区间规则**：按段位 / 星数 / 名次自动匹配单价，带冲突检测
  - **加价**：在加价框填写固定金额、百分比（如 `50%`）、触发词或临时加价。百分比按所选项目原小计乘一次，再算折扣与分成；默认全部项目，多项目可点选单项。备注只记录文字，未入库服务也能加价。
  - **礼物名称记忆**：输入礼物名自动联想对应金额
- 旧版单价记忆可自动迁移到新价格库
- 当前库始终参与查价。合并查价时，不同 ID 的同名加价规则可同时命中。例如原价 100 元、2 局，两库每局分别加 10 和 20 元，合计 160 元。只需一次加价时，可仅使用目标库或填写本单数字加价。

### 老板记忆
- 先搜索老板或派单，点「新增」填写昵称、派单和折数。收起可保留本次输入，取消会清空。最近老板可存入或同步。
- 自动记忆常用老板昵称、派单、折扣
- 输入时按使用频率、时间、拼音智能排序联想
- 陪陪、派单和老板都可锁定，允许锁定空白。两种布局都可点右侧锁头锁定或解锁。临时换人时，点「还原」恢复锁定的名字。

### 名字提取
从微信群聊文本中批量提取陪陪名字，三种模式：
- **拍一拍模式**：识别"拍了拍 XXX"
- **@ 模式**：识别 @XXX
- **接龙模式**：识别"1. XXX / 2. XXX"格式
- 有疑点时自动打开核对。点名字即可修改，保存核对后，只有主动确认和修改的名字会被记住。点「忽略」并保存会长期忽略该名字，可在「已保存名字」中恢复。
- 直接修改提取结果只影响本次名单。未处理完疑点也可点「应用到陪陪」，再选择返回核对或继续应用。
- 自动过滤平台前缀、Emoji、重复名

### 微信跳转

点主按钮保存并复制。长按约半秒，或打开「管理 → 微信跳转」，可切换本机偏好。页面内按钮和底部悬浮按钮共用设置。

- 「跟随系统」沿用手机的微信打开方式。「仅复制」保存并复制后留在码单器，手动切到需要的微信。临时操作只影响本次提交。
- 跳错微信时，直接换到另一个微信粘贴即可。「仅打开微信」无需重新保存。「再复制上单」使用最近成功复制的订单原文，输入框后续改动不会混入。清空、回填历史、删除记录或刷新页面后不再提供该副本。
- 复制失败时，保留原单直接重试。正常提交仍允许连续开两笔内容相同的订单。
- 网页和现有安装包不能清除手机的分身偏好。系统是否列出分身由设备决定。只有已接入[安卓选择器插件](native/android/README.md)的壳才提供「每次选择」和「重新选择微信」。微信内置浏览器中仅复制。

### 历史与备份

- 预览就绪后需要点「确认导入」。保存成功时按钮显示对勾和「导入成功」，3 秒后保留「已导入」。当前预览不能重复提交，改选库、导入方式或内容后可重新确认。
- 导入后可直接撤销，或点「去导出」核对并导出。新库会出现在导出列表里。默认全选时包含新库，手动只选部分库时保留仍存在的选择。
- 如果本机只将部分数据写到了临时或备用存储，按钮提示「保存受限」。离开页面前请先导出备份并核对。
- 自动保存最近 10 条订单，支持一键回填再编辑
- 导出时可选模块和具体价格库。导入支持粘贴 JSON、选择文件或选择 Club。核对解析预览后再导入，默认合并，选择覆盖时会再次确认。
- 订单、名单、价格库等业务数据保存在本地。匿名使用统计的范围见下文。

- 导入后 30 分钟内可撤销。撤销时恢复原昵称草稿，保留导入后手改的名字。覆盖恢复价格库时只保留选中范围内的查价勾选，合并时沿用本机选择。
- 另一页改动历史后，旧页删除或清空会先刷新，让你重新选择。编辑冲突时可以将草稿转为新单。

## 按星数填单价

在「单价库 → 区间」设置覆盖目标星数的规则，并为需要的档位填写局数价或小时价。下例使用测试价格。

1. 新增 0–20 星区间，别名填「低星」，包 c 每局填 18 元。普排、包星可按需设置。
2. 在「服务类型」输入 `1h+2局19星`，候选按实际的 19 星显示，只列有价格的档位。继续输「包」可缩小范围，也可以直接输入完整的 `1h+2局19星包c`。
3. 点「19星包c」后，服务类型和订单保留 19 星。1 小时加 2 局合计 5 局，单人、无加价和折扣时，按每局 18 元得 90 元。若该档只设小时价，则按小时折算。
4. 多个库有同一星数的报价时，按库名选取本单要用的价格。清空本单后恢复默认查价顺序。没有覆盖该星数、或该档没设价时，会提示检查区间或补充单价。

单项区间服务会在单价框显示实际用价。只改时长时保留该项的手填价，重新点选区间候选可恢复库价。多项服务分别计算，点候选只替换光标所在的服务名。原先的别名仍能用于查价和指定加价项目。

## 编辑本单陪陪名单

点「陪陪」下方带铅笔的人数即可打开。完整和精简布局都支持，直接点原输入框仍可照常输入、粘贴和使用系统选字。

1. 找到名字后，点想改的字放置光标。要直接换掉整个名字，点左边的序号。编辑时可用「上一位」「下一位」在当前结果间切换。
2. 满 6 人时会显示搜索框。可以搜「小澈」、拼音或首字母「xc」，也可以输入「#12」精确定位第 12 位。过滤后保留原序号，两个同名的陪陪可以分别编辑。
3. 可连续改多人。搜索其他名字时已修改的内容会保留，点某行「还原」只撤回该行的修改。留空会移除这一位，填入多个由空格、逗号或顿号分开的名字会按多人计数。
4. 点「完成」把整份修改应用到本单。人数发生变化会先确认，取消确认可以继续编辑。点 ×、点遮罩或按 Esc 退出时，有修改会询问是否放弃。
5. 完成后，原输入框会显示最后修改的位置。锁定状态下可以在主页面点「还原」恢复原名单。本操作不会更新锁定值、已确认名字或已保存的历史记录。

## 使用方法

### 网页版
直接访问：`https://srhovo.github.io/madan`

### Android APK

「下雪码单器」使用原有 Capacitor 容器。更新前可在「管理 → 数据备份」导出一份资料，然后直接安装同签名的新版本。保留旧应用及其数据。首次打开时可在管理页底部核对版本。

网页热更新会同步开单功能。桌面图标、应用名称和启动图随 APK 安装更新。浏览器和应用各自保存数据，换端时请导出再导入。

## 维护与用户版

维护人和 AI 请从 [完整可读版](index.source.html) 和 [工程约定](AGENTS.md) 开始。每次更新都保留完整可读版与原有模块源，运行 `npm run build` 生成根 `index.html`。网页、安卓 OTA 和艾可秀使用同一份精简的单文件页面。**不要手改生成版，也不要把生成版回写为源码。**

构建只精简 JavaScript 的注释和多余空白。四段内联脚本与各懒加载模块做语法树对照，HTML 和 CSS 保持原文。界面尺寸、交互、金额、数据存储与离线能力都要对照验收。压缩页面体积和服务器提供的 gzip / Brotli 传输压缩可叠加使用。已有 APK 通过网络下载新网页后仍可离线使用，原生应用版本与网页版本各自管理。

## 技术操作与设计要点

### 单文件架构
整个应用是一个 `index.html`，HTML / CSS / JS 全部内联，无外部依赖：
- 首屏只需一个请求，加载即可用
- 适合 GitHub Pages 直出与 WebView 离线打包
- 运行页面无需安装依赖。开发时请通过 npm ci 还原锁定的测试依赖，改动外部源码后同步对应内联副本。

### 分层设计
虽为单文件，但内部严格分层：

| 层 | 职责 | 说明 |
|---|---|---|
| **Engine 层** | 纯计算 | `OrderEngine`、`PriceRuleEngine`、`SurchargeRuleEngine`、`ProjectSettlementEngine` 等，无 DOM 操作、无副作用，可独立测试 |
| **Storage 层** | 持久化 | `UltimateStorageManager` 统一封装 localStorage / cookie / memory 三级降级，重要数据写入后回读校验 |
| **Feature 层** | UI 交互 | 各 Feature 类负责绑定事件、渲染列表、协调 Engine 与 Store |
| **渲染层** | UI 渲染 | `UiRenderHelper`（统一渲染 / 转义 / 列表更新）、`AppShellRenderer`（首屏骨架）、`DialogManager`（弹窗注册与焦点陷阱） |

### 存储健壮性
- 三级降级兜底：localStorage → cookie → 内存，内存仅在当前页面存续期间保留。主存储拒写时，历史操作提示保存失败
- 写入后回读校验：`setPersistent` 写完立即读回比对，不一致视为失败
- 配额检测：捕获 `QuotaExceededError`，提示用户导出备份并清理
- Schema 迁移：多版本数据模型带版本号，升级时自动迁移老数据

### 名字提取引擎
- 多模式正则匹配：拍一拍 / @ 提及 / 接龙
- 学习数据持久化：纠正过的名字与确认过的名字分别存储，逐次自改善
- 预处理滤除平台前缀、Emoji、重复项

### 时长计算
- 起止时间支持跨午夜。两个局数框都留空时自动匹配时长档位。若指定总局数，可手填达标局数或使用“全达标”。
- 可选标准结算、实际时长或折算局数。确认时将所选值追加到服务类型并同步服务时长。点击“结算依据”可查看匹配原因。
- 时长与提取弹窗共享尺寸规则。键盘遮挡时，时长弹窗按可见区域收缩，正文可单独滚动。

### 首屏与查价
- 首屏同步恢复布局、锁定字段和单价。主库内容已经规范时只整理一次，仍执行主库和兼容副本的写入、回读及失败回滚。
- 普通单子首次手填有效总价后即可预览合计。连续输入合并计算，礼物、加价和自动回填保留联动等待。
- 拼音按汉字编码直接查表，页面无需下载字典。编辑 `src/pinyin.txt` 后运行 `node tools/sync-pinyin.js --write` 更新内联表。
- 空闲时分批准备项目和别名的搜索词。马上输入也能查价，价格、结算方式和来源库在本次查询时确定。
- [首屏检查及跨版本测速](tests/README.md#首屏测速)使用隔离浏览器和合成记录。

### 懒加载
非首屏功能（数据备份、时长计算器、陪陪名单）以内联 chunk 形式存储，通过 `requestIdleCallback` 在浏览器空闲时加载，不阻塞首屏渲染。若在预加载完成前打开时长计算，首次点击会直接请求该模块。

### 安全性
- 不使用 `eval` 执行动态代码，懒加载 chunk 通过临时 `<script>` 标签注入
- 所有用户输入在渲染时做 HTML 转义
- **业务数据（订单、陪陪名单、老板记忆、价格库等）全部只存在本地，绝不上传**
- 另有独立的匿名使用统计（`analytics.js`）：仅上报本地随机设备 ID、事件类型、
  App 版本号、会话时长、是否主屏幕 App，不读取任何业务数据；失败静默降级，不影响使用

## 适用场景

- 陪玩团接单结算
- 代练工作室订单管理
- 游戏代打团队分成计算
- 任何需要"录入 → 算钱 → 生成文本"的轻量结算场景

## 常见问题

### 码单器适合哪些场景？
适合陪玩团、陪玩团俱乐部、代练团、游戏代打团队等需要快速**码单、报单、结算订单**的场景。

### 这是收费软件吗？
完全免费。纯前端工具，无需注册，无需付费，所有数据保存在本地浏览器。

### 码单、报单有什么区别？
在码单器里，「码单」和「报单」指同一件事：把订单信息录入后自动生成结算文本。不同圈子的叫法不同，本工具都支持。

### 需要安装吗？
不需要。打开网页即用，也支持打包成 Android APK 离线使用。

### 数据安全吗？
所有业务数据（订单、陪陪名单、老板记忆、价格库等）仅保存在你的本地浏览器 / WebView 中，不上传任何服务器。卸载应用或清除浏览器数据会清空，请定期导出备份。另有独立的匿名使用统计（不含任何业务数据，详见上文「安全性」）。

## 项目结构

```
.
├── index.source.html   # 完整可读应用，维护和调试从这里开始
├── index.html          # 自动生成的用户版，保留既有访问路径
├── AGENTS.md           # 维护、同源对照与发布约定
├── update-checker.js   # OTA 热更新检测 / 下载 / 替换
│                       # ⚠️ 8.3.30 起其内容已【内联】进 index.source.html，本文件保留为源文件
│                       #    改完请运行 node tools/sync-root-scripts.js 同步内联副本
├── analytics.js        # 匿名使用统计（纯 Web API，失败静默降级）
│                       # ⚠️ 同上：本文件是源文件，改动后须同步内联副本
├── src/pinyin.txt      # 拼音维护源，每行一个音节和对应汉字
├── src/engines/        # 结算引擎源码，按原位置拼回同一脚本
├── src/chunks/         # 懒加载 chunk 的【源文件】（8.3.34 起为唯一可读之处，A4）
│   ├── dataPortability.js                             # 数据备份/导入 Feature（约 1118 行）
│   ├── peiPeiRoster.js                               # 陪陪名单
│   └── durationCalculator.js                          # 时长计算器 Feature
│                       # ⚠️ index.source.html 里的 __INLINE_CHUNKS_RAW__ 由本目录生成，
│                       #    改完请运行 node tools/build-inline-chunks.js
├── test-engine.js      # 引擎单元测试（Node 隔离运行，L3 核心回归，126 项）
├── tests/              # 全链路测试资产
│   ├── 码单器8.3_AI可运行全链路测试脚本_8.3架构版.py                                   # 主入口：五段式全链路
│   ├── _materials.json                                # 真实素材与期望名单
│   ├── dom-full.js                                    # DOM 全链路（懒加载感知，26 项）
│   ├── combo.js                                       # 跨模块组合联动（6 场景，27 项）
│   ├── project-chain.js                               # 喂入链路真机回归（122 项）
│   ├── mutate-chain.py                                # 变异测试（9 条）＋ combo.js 交叉验证
│   ├── check-package-selfcontained.py                 # OTA 包自包含性（防「包内引用包外文件」）
│   ├── ota-loop-guard.js                              # OTA 防无限重载闸门（对照实验）
│   ├── ota-e2e.js                                     # OTA 端到端（真实 zip + 真实 version.json）
│   ├── inline-integrity.js                            # 内联副本与 .js 源文件逐字节一致性
│   ├── arch-snapshot.js                               # 架构边界快照（app 方法/state 键/feature 数）
│   ├── arch-baseline.json                             # 上述快照的基线，有意改动后须 --update
│   ├── season-pair-switch.js                          # 赛季配对切换（真实 DOM，守「当前库必须参与查价」）
│   ├── regression-854.js                              # 8.3.54 回归（单价/记忆/提取/复位，含反向验证）
│   ├── xss-import.js                                  # 导入恶意备份 → 历史渲染 XSS（含反向验证）
│   ├── ui-adaptive.js                                 # 界面可用性与平板自适应（字号/对比度/命中区/列数）
│   ├── preview-boundaries.js    # 同步预览、人数提示、价格库拒写恢复
│   ├── settlement-build.js     # 结算引擎同步与生成边界
│   ├── percent-card.js         # 单子百分比加价与礼物扣卡费专项（表单/归档/备份/回填）
│   ├── percent-card-touch.cjs  # 上述功能的触屏端到端（需 playwright-core 与 Chromium）
│   ├── fee-compare.cjs         # 与上一版结算、模板和表单结果的一致性对照
│   ├── fee-negative.py         # 百分比/卡费计价变异反向验证
│   └── run-all.sh                                     # 统一测试入口（全部防线一次跑完）
├── tools/             # 开发工具（非运行时依赖，不参与 index.html）
│   ├── build-page.cjs           # index.source.html → index.html
│   ├── sync-pinyin.js          # src/pinyin.txt → index.source.html
│   ├── sync-settlement.js      # src/engines/ProjectSettlementEngine.js → index.source.html
│   ├── set-version.js                                 # 版本号落点改写器（发版用）
│   ├── release.sh                                     # 一键发布（改版本号→打包→写清单→跑防线）
│   ├── build-inline-chunks.js                         # src/chunks/*.js → __INLINE_CHUNKS_RAW__
│   ├── sync-root-scripts.js                           # update-checker/analytics → index.source.html 内联副本
│   └── css-diff-check.js                              # CSS 改动等价性验证（真实 Chromium 计算样式比对）
├── version.json        # OTA 更新清单（version / url / checksum）
├── madan-<版本>.zip    # OTA 更新包，Pages 直出，不可从仓库删除
├── CHANGELOG.md        # 版本更新日志
├── README.md           # 本文件
├── functions/          # Cloudflare Pages Functions（服务端）
│   ├── api/track.js    # POST /api/track 事件收集
│   └── dashboard.js    # GET /dashboard 统计仪表盘
└── memex/              # Club 记忆库数据
    ├── index.json      # Club 清单
    └── <Club名>club.json
```

> `madan-<版本>.zip` 由 Cloudflare Pages 从仓库根目录直出，`version.json` 的 `url`
> 指向该文件。**绝不能删除当前版本对应的 zip** —— 删了会让已安装设备的 OTA 下载 404。
>
> 发布时保留旧包，便于按版本核查与恢复。已升级的客户端只接受更高版本，切回旧清单不能让设备自动降级。

## 测试

```bash
npm ci
npx playwright install chromium     # 已配置 CHROME_PATH 时可跳过这一步
npm run build                      # 同步维护源之后生成用户版
npm run build:check                # 只校验，不修改文件
npm run test:equivalence           # 同一版本 42 组布局和像素对照
npm run test:ui                    # 开单、名单、管理、区间候选与播放器
npm run test:release               # 存储、备份、断网和多标签页

npm run typecheck                   # 检查实际结算引擎和类型反例
bash tests/compare-baseline.sh /path/to/previous.html  # 名单、价格库、报单和状态差分

# 推荐：统一入口，一次跑完全部防线
bash tests/run-all.sh              # 全量（含变异测试）
bash tests/run-all.sh --fast       # 日常提交：跳过变异测试
bash tests/run-all.sh --fast --require-package   # CI / 发版：缺包即判失败

# 一键发布（A1，8.3.36）
NEXT="$(node tools/next-version.js)"   # 另核对远端和线上清单，避免版本冲突
bash tools/release.sh "$NEXT" --notes @notes.txt --dry-run
bash tools/release.sh "$NEXT" --notes @notes.txt --theme "主题"
bash tests/release-selftest.sh     # 负向自检：验证 release.sh 真的拦得住、真的回滚

# 也可单独运行
python3 tests/码单器8.3_AI可运行全链路测试脚本_8.3架构版.py --html index.html --report-dir ./report
node tests/dom-full.js index.html ./domfull.json
node tests/combo.js index.html ./combo.json
node tests/project-chain.js index.html ./project-chain.json
node test-engine.js index.html                # 版本号自动从 APP_VERSION 提取
python3 tests/mutate-chain.py      # 变异测试：验证断言不是「假的绿」
node tests/percent-card.js index.html         # 百分比加价与礼物卡费
node tests/fee-compare.cjs /path/to/previous.html index.html
python3 tests/fee-negative.py index.source.html
CHROME_PATH=/path/to/chromium node tests/percent-card-touch.cjs index.html

# 发布专项（run-all.sh 已含前两者）
python3 tests/check-package-selfcontained.py madan-<版本>.zip   # 包必须自包含
node tests/ota-loop-guard.js       # 防无限重载闸门（含旧逻辑对照）
node tests/ota-e2e.js              # 真实包 + 真实 version.json 端到端（版本自适应）
node tests/inline-integrity.js     # 内联副本与 .js 源文件是否同步

# 源码/产物一致性（8.3.34 A4 新增）
node tools/sync-pinyin.js --check           # 内联拼音表和源表一致性
node tools/sync-settlement.js --check       # 修改 src/engines/ProjectSettlementEngine.js 后用 --write 同步
node tests/preview-boundaries.js            # 预览、人数显示和价格库故障恢复
node tools/build-inline-chunks.js --check   # src/chunks/*.js ↔ __INLINE_CHUNKS_RAW__
node tools/sync-root-scripts.js --check     # update-checker/analytics ↔ 内联副本
node tests/arch-snapshot.js                 # 架构边界快照（防隐式动态挂载回归）

# 8.3.37 新增：两项能力的专项防线（各自自带反向验证）
node tests/price-alias.js                   # 精确项目「其他名字」（多别名）能力
node tests/history-refill.js                # 历史记录编辑回填后详情即时同步

# CSS 改动等价性验证（8.3.36 新增，按需使用，不参与门禁）
node tools/css-diff-check.js <改动前.html> <改动后.html>
```

> **改了 CSS 之后怎么做等价性证明**：不要靠肉眼，也不要靠静态分析 —— 实测过三种
> 静态方法，结论互相矛盾且都是假象。用真实浏览器比对：
>
> ```bash
> # 1. 取改动前的版本（用 git，不要靠备份文件）
> git show HEAD~1:index.html > /tmp/before.html
>
> # 2. 装一次依赖（刻意不进 package.json：CI 不需要它，
> #    不该为它付 14MB + 364MB 的代价）
> npm ci && npx playwright install chromium
>
> # 3. 比对（默认 6 组视口 × 18 项属性，自动报告媒体查询命中情况）
> node tools/css-diff-check.js /tmp/before.html index.html
> ```
>
> 零差异时退出码 0；发现差异为 1；**依赖缺失为 2**（工具没跑起来 ≠ 发现差异）。
> 输出会明确声明测试范围 —— 它只覆盖被测视口/属性，不含交互态与 JS 行为。

> **改了 `update-checker.js` / `analytics.js` 之后**：这两个文件的内容已被内联进
> `index.source.html`（见「项目结构」中的 ⚠️ 说明），**必须同步更新 `index.source.html` 里的内联副本**，
> 否则打包出去的仍是旧逻辑。跑 `node tools/sync-root-scripts.js` 同步，
> `--check` 可校验是否一致（已纳入 `run-all.sh`）。

> **改了 `src/chunks/*.js` 之后**：这些懒加载 Feature 的源码在 `index.source.html` 里以
> JSON 转义后的单行字符串（`__INLINE_CHUNKS_RAW__`）存在，编辑器无法索引 ——
> 所以**日常维护请改 `src/chunks/` 下的源文件**，再运行
> `node tools/build-inline-chunks.js` 重新生成字符串。
> `--check` 模式可校验两者是否一致（已纳入 `run-all.sh`）。
> 注意：`index.source.html` 里那行字符串**不要手改**，手改会被下次生成覆盖。

> **关于 `test-engine.js` 的版本参数**：它的第二个参数是**期望版本号**，省略时会
> 自动从 `index.html` 的 `APP_VERSION` 提取。
>
> **不要手写这个参数**。它的设计意图是防止「测试通过，但测的是旧版本」，
> 一旦手写的版本与文件实际版本不符，就会产生一条**与代码质量无关的假失败**。
> 实测踩坑记录：
>
> ```console
> $ node test-engine.js index.html 8.3.28      # 而文件实际是 8.3.27
> APP_VERSION: 8.3.27 (expected 8.3.28)
> FAIL: version mismatch, actual=8.3.27 expected=8.3.28
> ```
>
> 只有在需要**显式锁定**某个版本（例如 CI 里断言「发的就是这个版本」）时，
> 才手写该参数，并确保与 `index.html` 同步。`run-all.sh` 内部已自动提取，无需关心。
>
> 另：若某次改版**有意变更**了引擎行为（如 8.3.19 的「备注不再触发加价」），
> 需同步更新 `test-engine.js` 中对应的期望值，否则 CI 会持续报红、失去门禁意义。

全链路脚本分五段独立报告：静态架构 / JS 语法 / 计算引擎 / 真实素材提取 / DOM 链路，
另有提取边界哨兵。退出码 `0` 全通过 / `1` 硬错误 / `2` 断言失败，可挂 CI。
详见 [tests/README.md](./tests/README.md)。

### 四层测试的分工

| 层 | 文件 | 测什么 | 覆盖的病 |
| --- | --- | --- | --- |
| **引擎** | `test-engine.js` | 引擎被喂**正确入参**时算得对不对 | 算法错 |
| **喂入链路** | `tests/project-chain.js` | 界面输入有没有被**正确喂进去** | 8.3.25 / 26 / 27 三连 bug |
| **DOM / 组合** | `tests/dom-full.js`、`tests/combo.js` | 模块间联动是否断裂 | 集成错 |
| **全链路** | `tests/码单器8.3_AI可运行全链路测试脚本_8.3架构版.py` | 静态结构 / 语法 / 素材提取 / 边界行为 | 架构漂移 |

> `tests/mutate-chain.py` 不测产品，它测**测试本身**：向 `index.source.html` 注入 9 条真实历史缺陷，
> 验证 `project-chain.js` 能逐条抓住，并交叉确认 `combo.js` 不再是加价链路的盲区。
> **抓不住的断言就是「假的绿」**。
> 初版曾出现 114/114 全绿、捕捉率却只有 1/9 的情况——大量断言因函数签名写错而恒真。

## 版本

当前版本：`8.4.63`

版本规则：第三位用于内部修订；第二位在整体达到预期、无已知阻断并确认可交付后晋升。

版本号的**参与代码**落点只有 2 处（`index.source.html` 的 `<title>` 与 `APP_VERSION`），
跟随项包括 `package.json`、`package-lock.json` 的顶层与根包版本，以及本文件的「当前版本」。依赖版本独立管理。
发版时由 `tools/set-version.js` 一并同步，**不要手改**：

```bash
node tools/set-version.js --check           # 校验各落点是否一致（含 README 漂移提醒）
node tools/set-version.js --to 8.3.37       # 同步改写全部落点
```

> `index.source.html` 里另有 160+ 处 `8.3.x` 字样，全部是变更考古注释（记录「这个功能为什么长这样」），
> **必须原样保留**，任何批量替换都会毁掉它们。所以版本号只能走 `set-version.js`，
> 它会拒绝在「出现白名单之外的版本号字面量」时写入。

更新历史详见 [CHANGELOG.md](./CHANGELOG.md)。
