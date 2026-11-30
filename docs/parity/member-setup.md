# 成员页与接入对齐审计

- 审计对象：成员「我的用量」（`/my-usage/:section`）、旧版 `/usage/<key>`、接入指南（`/setup`、`/setup/<key>`）、登录页、wiki
- 旧版功能规格：`/Users/linlx/Project/AI Pro/CodingPlanCompare/token-monitor`（`lib/pages.mjs` 2123 行、`public/assets/my-usage.js` 2290 行、`public/assets/setup-guide.js` 139 行、`server.mjs` 9445 行）
- 新版前端：`/Users/linlx/Project/AI Pro/CodingPlanCompare/cc-team-vue`（`src/views/my-usage/MyUsageView.vue` 等 12 个组件、`src/api/endpoints.ts` 892 行、`src/api/adapters.ts`、`src/app/router.ts`）
- 新版后端：`/Users/linlx/Project/AI Pro/CodingPlanCompare/cc-team-go`（`internal/member`、`internal/admin/setup_routes.go`、`internal/mcp`、`internal/setup`）
- 方法：以 `pages.mjs` 的 DOM/控件为功能清单，用 `my-usage.js`、`setup-guide.js` 补齐交互、请求、空态与错误处理，再逐项对照新组件、`endpoints.ts`、`adapters.ts` 与 Go 侧实现；每条结论都带真实 file:line。
- 只读审计，未修改任何源码；本文件是唯一写入产物。
- 结论概览：**共 60 条差距（G01–G60）**，其中 P0 **6** 条、P1 **30** 条、P2 **24** 条；7 条属「后端已实现、前端没接」（G03、G06、G22、G25、G32、G36、G41），6 条属「前端有 UI、后端无数据」（G05、G09、G15、G34、G35、G38），1 条属「OpenAPI 声明了但两侧都没实现」（G57 wiki）。

> 特别提醒（影响判断）：新版 `src/api/mock` 会返回 `profileStats`、热力图 `summary` 等真实后端不返回的字段（`src/api/mock/index.ts:1560`），本地 mock 模式下页面看起来是满的，接真后端才暴露空表。下文凡涉及「恒空/假数据」的条目都已标出。

---

## 我的用量（/my-usage/:section）

> 本节按旧版左侧 10 个分区展开；外壳（Key 门、工具栏、轮询）先讲，因为它决定了所有分区的可见性。

### 1. 外壳：Key 门、导航、工具栏、轮询

**旧版功能点**

- 侧栏 10 个分区按钮，`data-section` 驱动，代码评审带未解决角标 `#mrPendingBadge`，点数分区带 `data-points-only`（`lib/pages.mjs:1952`）。
- 工具栏：协议分段 `#protoSeg`（全部/Anthropic/OpenAI）、方案下拉 `#profileSel`（title 明确「只切换下方数据的查看范围，不改变请求实际走的方案」）、申请加量按钮 `#qrBtn`、手动刷新 `#myManualRefreshBtn`、通知铃铛 `#noticeBell`+未读角标 `#noticeBadge`+hover 弹层 `#noticePop`（`lib/pages.mjs:1956`）。
- 方案切换只重置查看范围，切协议时把方案重置为 all（`public/assets/my-usage.js:281-296`）。
- 进页面 `load()` + `setInterval` 30s 轮询（`document.hidden` 跳过）+ `visibilitychange` 立即刷（`public/assets/my-usage.js:1067-1069`）。
- 手动刷新按当前分区选接口，完成后 toast「已刷新」（`public/assets/my-usage.js:1214-1304`）。
- 分区切换惰性拉数（`paintSection`），键盘方向键/Home/End 在侧栏内导航（`public/assets/my-usage.js:1214-1304`）。
- Key 来源：`/my-usage?key=` 或 `/usage/<key>` 直出；`localStorage` 只是便利，URL 始终带 key（`lib/pages.mjs:1665`、`server.mjs:8686`）。
- 错误态：非 200 时 `#meta` 显示「认证失败」；异常显示 `Error: …`（`public/assets/my-usage.js:244-280`）。

**新版现状：弱化**

- 有 Key 门（`MyUsageView.vue:29-55`），提交后写 localStorage 并清 URL 参数（`MyUsageView.vue:132-147`、`helpers.ts:37-54`）。
- 10 个分区齐全（`MyUsageView.vue:8-19`、`helpers.ts:20-31`），但有两点差异：文案改成「概览/点数/价目/用量分析/请求明细/会话/排行榜/代码评审/通知/接入」，旧版是「本期点数/配额价目表/会话使用情况/团队排行榜/通知设置/配置 Agent」；评审角标不存在（`MyUsageView.vue` 全文无 pending 绑定，`adaptMyUsage` 也不取 review.unread）。
- 轮询只在 overview/points/analysis 三个分区开 30s（`MyUsageView.vue:160-176`），其余分区一次拉完不刷新，可接受；但没有「手动刷新」兜底。
- 401 会清 Key 并回 Key 门（`MyUsageView.vue:211-219`），但文案是服务端 error 原文，没有「认证失败」这一固定提示。

**差距**

- **G01｜工具栏整体缺失（P0）**：协议筛选、方案范围下拉、申请加量入口、手动刷新、通知铃铛/未读角标/公告弹屏全部没有。后果：成员无法在页面上切协议/方案看数据（旧版核心查看能力），也无法从页面发起加量申请；通知只有切到「通知」分区才看得到，等于没有提醒。修复：在 `MyUsageView.vue` 主体上方加 toolbar 组件，协议/方案写进 `filters`（已被 `usageQuery` 使用），铃铛复用 `getMyNotifications` 的 unread。
- **G02｜评审未解决角标缺失（P1）**：`adaptMyUsage` 只映射 `review.pending` 到顶层 `pending`，侧栏不展示；旧版角标是成员发现「有意见待处理」的唯一入口（`public/assets/my-usage.js:1691-1718`）。修复：`MyUsageView.vue:8-19` 的 review 项加 badge，数据取 `usage.totalPending`（types 已有 `pending`）。

### 2. 概览（overview）

**旧版功能点**

- KPI 卡：今日用量（输入+输出）、今日请求、计重用量（仅计权生效时）、剩余额度、每日限额、今日输入·输出、今日缓存写入、今日缓存命中（`lib/pages.mjs:1957-1963`，渲染 `public/assets/my-usage.js:244-280`）。
- 上下文提示 `#qNotice`：点数模式优先（本期点数已用完 / 团队池护栏 ≥80%），否则三条按序判定「今日临时加量已生效」「计权折算生效（缓存命中按 ×k 或不计入、默认倍率、下次峰谷切换时刻）」「今日用量已被管理员重置」（`public/assets/my-usage.js:318-377`）。
- 签到条 `#checkinBar`：未签到显示随机区间 + 「签到」按钮，已签到显示「✓今日已签到 +N token · 已加入 X 个额度池」+ 连续/累计/累计获得三统计；点数模式整条隐藏（`public/assets/my-usage.js:39-69`）。
- 各方案配额卡 `#pqSection`：仅聚合视图；点数模式改名「团队池护栏」，全 0 上限整块隐藏；每卡含默认入口/池内方案数/协议/峰谷倍率/临时加量/已重置标签、已用/上限/剩余/实际+抵扣、>80% 警示（`public/assets/my-usage.js:382-430`）。
- 近一年热力图 `#calendarBox`：371 天、GitHub 五档色（按活跃日四分位）、月份标签、今日格高亮、tooltip 显示 token/计权/请求数、自动滚到最右（`public/assets/my-usage.js:122-207`）。
- 产出画像 `#prodProfile`：净产出/编辑次数/失败率（≥30% 橙、<10% 绿）/缓存命中率（≥90 绿、≥80 黄、否则红）+ advice，失败静默隐藏整块（`public/assets/my-usage.js:972-996`）。
- 近 30 天趋势柱状 + 今日模型表/客户端表。

**新版现状：弱化**

- 8 张 KPI + 额度卡（含当前倍率/峰谷/签到加成/缓存读倍率/下次切换/公式说明）+ 点数或签到卡 + 近 30 天趋势 + 热力图 + `profileQuotas` 卡 + 今日模型/客户端表（`OverviewSection.vue:6-23`、`45-90`、`92-166`、`168-197`、`199-224`、`226-262`）。
- 热力图组件可用，但 `longestStreak` 被写死 0（`adapters.ts:645`），页脚恒显示「最长连续 0 天」（`Heatmap.vue:16-17`）。
- `profileQuotas` 只由 `quota.pools` 生成（`adapters.ts:736-753`），方案级的池内方案数/协议/临时加量标签没有数据来源（`internal/member/usage.go:130-260` 的 `buildOverview` 只回 `quota`，没有 plan 级清单）。

**差距**

- **G03｜点数模式下无法签到（P0）**：概览的签到卡分支 `v-else` 才渲染按钮（`OverviewSection.vue:163`），点数面板又只显示一句「当前为点数模式，签到已切换为点数兑换」（`PointsSection.vue:165`）。旧版点数模式是在点数卡里签到（`public/assets/my-usage.js:522-548`，POST `/api/checkin` 返回 `{ok,amount,billingWeighted}`，`internal/member/rewards.go:47-100`）。现状：点数部署下成员完全没有签到入口，签到兑换点数这条激励链断了。修复：`PointsSection.vue:130-165` 点数模式恢复按钮 + 「签到成功！获得 N 点，已计入本期预算」文案。
- **G04｜上下文提示 `#qNotice` 缺失（P1)**：三条「临时加量生效/计权折算生效/今日被重置」的解释性提示全无。后果：成员看到额度数字变了但不知道为什么（尤其管理员重置后）。修复：`buildOverview` 增加 `quotaNotice`（数据 Go 侧已有 `quotaView`），`OverviewSection` 顶部加提示条。
- **G05｜各方案配额卡退化为额度池（P1）**：旧版按方案展示「默认入口/池内方案数/协议/峰谷/临时加量/已重置」，新版只有池维度（`adapters.ts:736-753`）。修复：`buildOverview` 补 plan 级配额清单，`OverviewSection.vue:199-224` 按方案渲染。
- **G06｜产出画像整块缺失（P1）**：后端已实现 `GET /api/production/me`（`internal/member/rewards.go:549`，`member.go:81-120` 已注册），前端 `endpoints.ts` 里根本没有这个函数，`OverviewSection` 也没有对应卡片。旧版净产出/失败率/缓存命中率对成员判断「AI 有没有真的省事」是核心指标（`public/assets/my-usage.js:972-996`）。修复：`endpoints.ts` 加 `getMyProduction(range)`，`OverviewSection` 补卡片（失败静默隐藏，保持旧版降级策略）。
- **G07｜热力图降级（P1）**：`adapters.ts:645` 硬编码 `longestStreak: 0`；`Heatmap.vue:1-34` 无月份标签、无今日高亮、无自动滚到今日；后端 `buildHeatmap` 只回非零日期（`internal/member/usage.go:239-263`），零用量日缺格，周列会错位。修复：后端按 371 天补齐每日（total=0 也回），前端算连续天数或后端给 summary。
- **G08｜概览趋势口径缺失（P2）**：旧版趋势有计重/点数/请求多轴与「近 N 天」标注；新版只有 token 柱状（`OverviewSection.vue:168-186`），点数折线只在分析页。修复：复用 `AnalysisSection.vue:186-219` 的双数据集。

### 3. 本期点数（points）

**旧版功能点**

- 点数预算卡：剩余点数（exact 优先）、周期 `fmtPeriod`、进度条（耗尽红 / ≥80% 橙）、明细「已用 X / 预算(+签到 +N + 临时 +N) 点（pct%）· 剩余/已超出 Y 点」、预计用完日期、日均、临时点有效期（`public/assets/my-usage.js:435-474`）。
- 点数公式折叠 `#pointsFormula`：读/写缓存系数由服务端下发（`lib/pages.mjs:1987-1996`）。
- 点数统计 5 卡（近 30 天合计/日均/今日/活跃天数/单日最高）+ 每日柱状 + topProfiles/topModels 表（`public/assets/my-usage.js:475-514`）。
- 点数签到（`public/assets/my-usage.js:522-548`）。
- 加量申请：按钮三态（今日已申请 / 申请加量 / 申请·本周已满）、弹窗内额度池下拉（不限量池 disabled 并标「（不限量，无需申请）」）+ 理由 textarea（maxlength 200）+ 历史行状态徽章/理由/池/北京时间/管理员备注、前端校验「请选择申请的额度池」「请填写申请理由」（`public/assets/my-usage.js:71-121`、`lib/pages.mjs:2096`）。
- 首选方案表：按协议两张，行动态含默认自动（调度组名+当前优先+高峰期）、方案名+标签、后缀+直连地址可复制、高峰期、4 档模型列（fable/opus/sonnet/haiku 带倍率）、限额情况（限流中+预计恢复）、选择按钮；不可选 disabled 带 title；首选被删时保留红色「当前不可用」行（`public/assets/my-usage.js:596-732`、`lib/pages.mjs:1998`）。

**新版现状：弱化**

- 4 张指标 + 点数周期卡（含读写系数公式、overPoints）+ 今日半小时点数图 + 按模型/按方案点数分布 + 签到文本 + 内联加量表单 + 偏好方案卡（`PointsSection.vue:4-19`、`21-47`、`49-78`、`79-128`、`130-165`、`166-215`、`217-245`）。
- 加量：内联 `select + textarea + 提交`，只列最近 3 条状态与时间（`PointsSection.vue:166-215`）。
- 偏好方案：每个协议一个 select + 保存（`PointsSection.vue:217-245`、`savePreferred` 340-352）。

**差距**

- **G09｜点数统计表恒空（P1）**：`adapters.ts:857-866` 把 `pointStats.byModel/byProfile` 写死成 `{}`，`internal/member/usage.go:299-305` 也只回总量。结果「按模型/按方案点数分布」两张表永远空表，`src/api/mock` 却有数据（`mock/index.ts:1560` 一带）掩盖问题。修复：Go 侧按 `point_request_log` 聚合 by model/profile，前端透传。
- **G10｜加量申请流程弱化（P1）**：没有弹窗与全量历史（旧版列出全部历史含管理员备注），没有「今日已申请/本周已满」按钮三态，不限量池仍可选（旧版 disabled，后端也会返回 `pool_unlimited` 400，`internal/member/rewards.go:376`），没有前端必填校验，理由长度从 200 字放宽到无限制。修复：抽 `QuotaRequestDialog.vue`，按钮三态取 `quotaRequest` 载荷（`endpoints.ts:773` 已存在）。
- **G11｜点数预算细节缺失（P2）**：日均、预计用完日期、临时点有效期没有展示（`PointsSection.vue:21-47` 只有已用/预算/剩余/超支）。这些字段后端 `pointsPayload` 已算，只是没进适配层。
- **G12｜首选方案弱化（P1）**：下拉选项只有 suffix，且两个协议共用同一份 `availableProfiles` 当候选（`adapters.ts:871-879`），名称等于后缀（`MyUsageView.vue:8-19` 之外的 `adapters.ts:815-819` 把字符串当 name）。旧版的 4 档模型列、倍率、限额情况、直连地址复制、当前不可用行全部没有。后果：成员无法判断「选哪个方案更省/哪个在限流」，这恰恰是首选方案页的全部价值。修复：`/api/my-preferred-profile` 补 plans 明细（模型/倍率/限额/直连），或复用 `rates` + `profileQuotas` 拼装。

### 4. 配额价目表（rates）

**旧版功能点**

- 多方案卡片：别名/实际模型/当前倍率/峰谷/点数模式再加「约点数/百万」；点数模式整块改名「点数价目表」并同步侧栏标签 `#ratesTabLabel`；无单独定价时整块隐藏（`public/assets/my-usage.js:928-968`、`lib/pages.mjs:2002`）。

**新版现状：差异**

- 一张模型价目表（模型/高峰倍率/低谷倍率/上下文/多模态/方案）+ 一张「我的配额上限」（8 列含剩余/占用/缓存读计入）（`RatesSection.vue:19-43`、`57-85`、`44-47`）。

**差距**

- **G13｜按方案分卡与点数改名缺失（P2）**：现为单一扁平表，没有「约点数/百万」列，点数模式下标题不切换（`RatesSection.vue:1-18`）。侧栏「价目」也不再随模式改名（`helpers.ts:20-31` 是静态标签）。
- **G14｜无定价隐藏缺失（P2）**：旧版 `rates` 为空时整块隐藏，新版会渲染空表。

### 5. 用量分析（analysis）

**旧版功能点**

- 日期筛选：预设 今日/本周/本月/今年 + 起止日期 + 重置回默认档（分析默认今日、会话默认本周），起止倒换自动对调（`public/assets/my-usage.js:997-1064`）。
- 今日 24 小时趋势（48 个半小时槽、双 Y 轴，点数模式加第三轴）（`public/assets/my-usage.js:877-923`）。
- 趋势图：跨度 >92 天按月合并（`public/assets/my-usage.js:877-923`）。
- 点数统计块 `#pointStatsBox`：5 卡 + 每日柱 + topProfiles/topModels（`lib/pages.mjs:2012`、`public/assets/my-usage.js:475-514`）。
- 方案统计表 `#planStatsTable`：仅点数模式，方案/请求数/实际 Token/点数（`lib/pages.mjs:2013-2018`、`public/assets/my-usage.js:860-872`）。
- 模型请求表 8-9 列：方案/模型/请求数/实际 Token/缓存读/缓存写/倍率/计入配额（点数模式追加「点数」列，`syncPointsColumn` 动态加 th）（`lib/pages.mjs:2019`、`public/assets/my-usage.js:789-835`）。
- 客户端表：按 token 降序 + 占比 + 「未知客户端可被伪造，仅供参考」（`public/assets/my-usage.js:841-859`）。
- 项目分布 `#projDistTable`：项目/文件/净产出/Token/缓存率（`lib/pages.mjs:2020-2022`、`public/assets/my-usage.js:1448-1689`）。

**新版现状：弱化/缺失**

- 有协议分段 + 方案下拉 + 起止日期 + 清空筛选；Token 与点数柱线图；24 小时图；模型分布（4 列）、客户端分布（3 列）、方案用量（3 列）（`AnalysisSection.vue:11-44`、`47-82`、`84-153`）。
- 模型表只回前 10 条（`AnalysisSection.vue:277`）；方案用量读 `usage.profileStats`（`AnalysisSection.vue:279`），而 `adaptMyUsage` 从不赋值、Go 也不返回（`types.ts:1281` 声明为可选，仅 mock 填充 `mock/index.ts:1560`）。

**差距**

- **G15｜方案用量表恒空（P1）**：真实后端下永远「暂无」。修复：`internal/member/usage.go` 的 analysis 分支补 `profileStats`（`store.PersonalUsage` 已有按方案聚合能力），`adapters.ts` 增加映射。
- **G16｜模型表列缺失（P1）**：现只有模型/请求/Token/计权，缺方案、缓存读、缓存写、倍率、计入配额、点数。旧版这张表是「为什么扣了这么多」的主要解释界面（`lib/pages.mjs:2019`）。修复：后端 `models` 聚合补字段，前端补列（点数模式动态列）。
- **G17｜点数统计块缺失（P1）**：5 卡 + 每日柱 + topProfiles/topModels 全无；`pointStats.points/billingWeightedTokens/requests` 拿到了却没展示（`adapters.ts:857-866` 只用于类型）。
- **G18｜项目分布缺失（P1）**：旧版 `#projDist` 让成员看到「哪个项目在烧 token、净产出多少、缓存率多少」；新版 Go 侧明确标注未迁（`internal/member/usage.go:563` 的 `note`、`sessionsPayload` 注释「项目维度随产出事件迁移后补齐」），前端也没有占位。修复：接 `/api/production/me`（含 lang/project 维度）或补专用聚合。
- **G19｜日期预设缺失（P2）**：只有起止日期，没有今日/本周/本月/今年一键档；「清空筛选」把结束日期也置空后依赖后端默认（`internal/member/usage.go:158-176` 空/空→今天），行为与旧版「重置回默认档」不一致但可接受。
- **G20｜客户端表与方案下拉小瑕疵（P2）**：客户端缺占比与「可被伪造」提示（`AnalysisSection.vue:109-130`）；方案下拉标签拼成「xj-1（xj-1）」（`AnalysisSection.vue:32` + `adapters.ts:815-819` 的 name 取 suffix）。

### 6. 请求明细（requests）

**旧版功能点**

- 起止日期 + 重新加载 + 范围说明 `#prRangeNote`（`lib/pages.mjs:2023-2031`、`public/assets/my-usage.js:1072-1212`）。
- 汇总卡：当日/区间合计「点数 + 请求数 + 共 N 条」与「计费计权」；未启用点数预算时显示「未启用点数预算」（`public/assets/my-usage.js:1072-1212`）。
- 10 列表格：时间/类型/客户端/方案/模型/输入/输出/缓存读写/点数倍率/扣点（`lib/pages.mjs:2033`）。
- 类型徽章 用户提问/工具调用/未知；客户端徽章识别 claude-cli/codex/minimax/deepseek/未识别（`public/assets/my-usage.js:1109-1127`）。
- 游标分页 `PR_PAGE_SIZE=20`，上一页/下一页 + `#prPageInfo`（`public/assets/my-usage.js:1072-1212`、`lib/pages.mjs:2040-2041`）。
- 脚注「只记录成功请求；保留 90 天」。

**新版现状：弱化**

- 只有日期（默认今天）+ 10 列表格（时间/模型/方案/客户端/输入/输出/缓存读/点数/耗时/状态）+ 「加载更多」（`RequestsSection.vue:10`、`20-32`、`60-70`）。后端已回 `summary`、`retentionDays`、`enabled`（`internal/member/usage.go:478-499`），适配层全丢（`adapters.ts:466-491`）。

**差距**

- **G21｜非点数模式请求明细为空且无提示（P0）**：Go 侧 `enabled := pointsMode(...)`，未启用点数时直接返回空数组 + `enabled:false`（`internal/member/usage.go:440`、`478-489`），而旧版任何模式都有明细。新版既不读 `enabled` 也不显示「未启用点数预算」，成员看到的是空白表格，会误判「今天没用量」。修复：后端在非点数模式回落到 usage 事件表，或前端至少按 `enabled:false` 显示明确说明。
- **G22｜汇总卡与区间缺失（P1）**：没有「区间合计点数/请求数/共 N 条」「计费计权」，也无「共 N 条」总数（后端 `total` 已给）。成员无法核对「这段时间一共扣了多少」。
- **G23｜表格字段退化（P1）**：缺类型徽章（`turnKind` 后端有，`internal/member/queries.go:30`）、缓存写（`cacheCreationTokens` 有但没渲染）、点数倍率（`pointRate`/`weightedTokens`）、扣点（`billingWeightedTokens`）。现表格还把「点数」和「状态」放在一起，语义混淆（旧版无状态列，因为只记录成功请求）。
- **G24｜分页退化（P2）**：只有「加载更多」，无上一页/页码/已加载条数；旧版可用游标前后翻。
- **G25｜脚注缺失（P2）**：「只记录成功请求；保留 90 天」这条口径说明没有，成员会拿它跟网关日志对账。

### 7. 会话使用情况（sessions）

**旧版功能点**

- 区间：今日/本周/本月/今年 + 自定义（`public/assets/my-usage.js:997-1064`）。
- 5 张汇总卡：会话数/总轮数/缓存率/平均单轮新增/工具失败率（`public/assets/my-usage.js:1448-1689`）。
- 会话卡 8 格：轮数/时长/Token/单轮新增/工具/文件/净产出/跨项目 + 缓存率 + grade + advice（`public/assets/my-usage.js:1448-1689`）。
- 三处如实披露：`token_data=false` 显示「—」、`unattributed` 请求数、`crossSessions`（`public/assets/my-usage.js:1448-1689`）。
- 项目分布表；脚注 `UNIT_NOTE`「单轮新增 = 每轮平均新增 token · 净产出 = 增行减删行」。

**新版现状：弱化**

- 本周/今日/本月三个区间 + 4 张卡（会话数/平均缓存率/平均每轮新输入/平均失败率）+ 8 列会话表 + 阈值脚注（`SessionsSection.vue:22-37`、`39-71`、`72-77`、`92-96`）。
- 适配层把 `turns ?? days` 当轮数、`summary.sessions` 用 turns 求和（`adapters.ts:492-512`），语义已经偏。

**差距**

- **G26｜项目分布与会话卡缺失（P1）**：**没有**项目分布表、没有会话卡 8 格 + grade + advice、没有「今年」与自定义区间。旧版这三块是「AI 到底帮我干了多少活」的主要界面。
- **G27｜披露与口径缺失（P1）**：`token_data=false`、`unattributed`、`crossSessions` 三个诚实性标记全无（`adapters.ts:492-512` 丢弃），`UNIT_NOTE` 脚注也没有。后果：数据缺失时新版会显示 0 而不是「—」，属于会误导人的降级（旧版专门为此加了披露，见 `public/assets/my-usage.js:1448-1689` 注释）。
- **G28｜汇总卡口径错（P2）**：`summary.sessions` 等于 turns 之和（`adapters.ts:504-508`），与「会话数」标签不符。

### 8. 团队排行榜（leaderboard）

**旧版功能点**

- 维度/窗口由服务端下发（`LB.data.dimensions`），窗口固定 今日/本周/本月（`public/assets/my-usage.js:1306-1446`、`lib/pages.mjs:2045-2047`）。
- 领奖台只在 rows≥3 且前三都有值且非 `low_sample` 时出现，否则退回列表行；皇冠只给第 1 名。
- 行内：rank/姓名/「我」标签/user_key/活跃天数/请求数/「无代码产出」/「样本不足」说明。
- cohort 行：「本期 N 人活跃 · M 人达标 · 共 T 人 · 按 X 由高到低」；空态「本期还没有人产生用量」；错误「加载失败：…」。

**新版现状：弱化**

- 维度来自 `LEADERBOARD_DIMENSIONS`（请求数/总用量/缓存命中率/输出 Tokens，`types.ts:1387-1392`），窗口来自 `LEADERBOARD_WINDOWS`（今日/本周/近 30 天，`types.ts:1394-1398`）。
- 领奖台取前 3，无样本门槛（`LeaderboardSection.vue:107`）；表格 4 列（名次/成员/数值/占比）（`51-79`）；note/我 在 `80-83`。
- 适配层只留 `{rank,name,value,isMe}`（`adapters.ts:884-904`）。

**差距**

- **G29｜cohort 与行内明细缺失（P1）**：没有「N 人活跃/M 人达标/共 T 人」这行——而它决定了榜单是否可被信任；没有活跃天数/请求数；没有「无代码产出/样本不足」。后端只回 `sample.minRequests` + 一行 note（`internal/member/usage.go:594-602`），cohort 计数需要补。
- **G30｜窗口与门槛口径差异（P2）**：旧版是「今日/本周/本月」，新版是「今日/本周/近 30 天」（`types.ts:1394-1398`）；`cacheRate` 维度后端硬过滤 <50 请求（`internal/member/usage.go:581-593`），前端没有任何「样本不足」提示，用户会看到「人数突然变少」。
- **G31｜领奖台门槛缺失（P2）**：`slice(0,3)` 会把 1-2 人榜单也画成领奖台（`LeaderboardSection.vue:107`），旧版会退回列表。

### 9. 代码评审（review）

**旧版功能点**

- 仓库清单 `#mrRepos`：成员可见仓库的名字 + 最近状态徽章 + 分支 + 上次评审时间 + 「连续失败 N 次」+ `(仅可查看,未开外部触发)`；空态「你还不是任何仓库的成员 —— 需要管理员在设置页·代码评审里把你加入对应仓库的成员名单」（`public/assets/my-usage.js:1830-1853`）。
- 说明行「你负责 N 个仓库，以下是它们的评审情况（按时间倒序，最多 20 条）」+ 搜索框 `#mrRunSearch`（按 repo/note/error 过滤）+ 计数 `#mrRunCount`「x 条(共 y)」（`public/assets/my-usage.js:1838-1853`）。
- 运行行：状态 pill、已解决/未解决 pill、「覆盖不全,详见详情」警示、时间、范围文本 `mrRangeText`、提交数、文件 x/y、意见数、token、N 条不处理、已解决人+时间、note、error 截断（`public/assets/my-usage.js:1857-1878`）。
- 详情弹层：搜索 + 分页（`ui.js` 的 dlgPager）、覆盖不全框「本次没有评完：选取 X 个文件,评了 Y 个,Z 个未评审（原因机器词→人话）」、「覆盖不全时不给绿字」、运行级「标记已解决/撤销已解决」、意见条「不用处理」必须填理由（textarea maxlength 500，`mrDismissPost` 传 reason）（`public/assets/my-usage.js:1881-1930`、`1979-2070`）。
- 角标：`/api/my-review?limit=1` 取未解决数，>99 显示 99+；进分区 POST `/api/my-review/seen` 只发一次（`public/assets/my-usage.js:1691-1718`）。
- 邮箱门：`review.needEmail` 时服务端渲染成**打开且不可关闭**的弹窗（无 ✕、无遮罩关闭、无 Esc），保存走 `POST /api/my-notify {email}`，成功后原地关闭（`lib/pages.mjs:2097`、`public/assets/my-usage.js:2095-2130`）。

**新版现状：缺失/差异（本页最严重）**

- 表格 7 列（时间/仓库/分支/状态/意见/耗时/操作）+ 详情弹层（只列意见）+ `onMounted` 无条件 `markMyReviewSeen`（`ReviewSection.vue:20-50`、`53-72`、`102-109`、`111-122`）。
- 「忽略」直接 `dismissMyReviewComment(id, true, '成员忽略')` 固定理由（`ReviewSection.vue:124-133`）。

**差距**

- **G32｜运行级「标记已解决」缺失，角标永远清不掉（P0）**：后端已实现 `POST /api/my-review/resolve {id,resolved}`（`internal/member/member.go:102`、`internal/member/review.go:176-215`，支持传 `resolved:false` 撤销），前端 `endpoints.ts` 没有对应函数、UI 也没有按钮。旧版详情头部有「标记已解决/撤销已解决」（`public/assets/my-usage.js:2040-2070`）。后果：评审角标（G02）即使补上也清不掉，成员无法闭环。
- **G33｜「不用处理」理由被写死（P0）**：前端恒发 `'成员忽略'`（`ReviewSection.vue:133`）。后端强制理由非空（`internal/member/review.go:232-237` `reason_required`「请填写不用处理的理由」，≤500 字），所以请求能过，但**理由字段被系统伪造**，管理员/审计看到的是假的「成员忽略」，且成员无法说明真实原因（旧版必须手填，`public/assets/my-usage.js:1882-1910`）。修复：弹输入框，必填 ≤500 字。
- **G34｜仓库清单与搜索缺失（P1）**：没有「你还不是任何仓库成员」的引导空态，也没有 `canTrigger` 标注与「连续失败 N 次」——成员不知道要找谁加权限、也不知道仓库在持续失败。后端 `reviewSection` 只回 `repoCount` 不回仓库列表（`internal/member/review.go:55-88`），需补 `repos`（管理员侧已有 `repos` 字段，`internal/admin/review_member.go:255-270`）。
- **G35｜覆盖不全/范围/提交/文件/token/不处理数全部缺失（P1）**：成员评审载荷里没有 `unreviewedCount`/`coverageIncomplete`/`rangeNote`/`commitsCount`/`droppedComments`/`note`/`inputTokens` 等字段（`internal/member/review.go:89-105` 只回 12 个字段），前端也无处展示。后果：显示「完成」但实际只评了一半时，新版会**乐观地报告成功**——旧版专门为此加了「覆盖不全,详见详情」和「不给绿字」（`public/assets/my-usage.js:1859-1878`、`1990-2018`）。
- **G36｜已解决人与时间、状态 pill 缺失（P2）**：`resolvedBy` 后端已回（`review.go:103`）但适配层丢弃（`adapters.ts:514-536`）；列表没有已解决/未解决 pill。
- **G37｜详情弹层无搜索/分页（P2）**：意见多时只能一屏。旧版有 dlgPager（`public/assets/my-usage.js:1879-1880`）。
- **G38｜邮箱门缺失（P1）**：后端成员载荷没有 `needEmail`/`emailGate`（管理员侧才有 `emailGate`，`internal/admin/review_member.go:261`），前端也没有阻断弹窗。后果：没登记邮箱的成员看不到按邮箱匹配的运行，也没有任何提示（旧版用不可关闭弹窗强制填一次）。
- **G39｜角标机制残留差异（P2）**：`ReviewSection.vue:102-109` 一进分区就 `seen`，即使加载失败也会标已读，可能与角标状态不一致；旧版失败可重试（`public/assets/my-usage.js:1691-1718`）。

### 10. 通知设置（notify）与站内信

**旧版功能点**

- 偏好：启用开关 + 6 渠道（飞书/钉钉/企业微信/Server酱/Bark Key/收件邮箱），明文回显，清空即清除（null 语义），无 SMTP 时提示「「收件邮箱」这一项暂时发不出去」（`public/assets/my-usage.js:1726-1760`、`lib/pages.mjs:2072-2090`）。
- 保存 `POST /api/my-notify`（返回 `{ok,prefs,hasSmtp}`）；测试 `POST /api/my-notify/test` **提交整张表单**，结果按渠道拼接「feishu 成功；email 失败:…」（`public/assets/my-usage.js:1762-1790`）。
- 站内信：铃铛 hover 弹未读、点击开全量列表、60s 轮询未读数；公告类消息走全屏 `#announceMask`（「暂时关闭」/「我已阅读，不再弹出」，带「第 x / y 条」），正文用 `window.renderMarkdown` 渲染（`public/assets/my-usage.js:2134-2180`、`2238-2290`、`lib/pages.mjs:2095`）。
- 公告与通知都是同一套 `noticeType`，公告未读即弹（`public/assets/my-usage.js:2238-2256`）。

**新版现状：OK/弱化**

- 偏好表单有开关 + 邮箱/飞书/钉钉/企业微信/Server酱/Bark（多了 `barkServer`，后端支持，`internal/config/config.go:273-274`）+ 保存（`NotifySection.vue:14-57`）。
- 站内通知列表 + 全部已读/标为已读 + 60s 轮询（`NotifySection.vue:61-92`、`119`）。
- 测试只有「测试飞书」「测试邮箱」两个按钮，且只传 `{channel}`（`NotifySection.vue:55-56`、`endpoints.ts:838-868`）。

**差距**

- **G40｜测试覆盖与语义退化（P1）**：只能测 2 个渠道（钉钉/企业微信/Server酱/Bark 无法测）；后端测试接口支持 `channel` 白名单（`internal/member/notify.go:139-160`），但**只读已保存的偏好**，不像旧版先落库再测——成员改了 webhook 点测试，测的是旧值。修复：保存后再测，或沿用旧版「整表单提交」语义；补齐 6 渠道按钮并逐条展示 `results`。
- **G41｜站内信入口与公告弹屏缺失（P1）**：没有铃铛/未读角标/hover 弹层（见 G01），也没有公告全屏弹窗与「我已阅读，不再弹出」。后端 `notifications` 已带 `noticeType`（`endpoints.ts:846-856`），前端未用。后果：管理员发公告等于没发——成员不切到通知分区就看不到。
- **G42｜正文不渲染 Markdown（P2）**：旧版用 `md.js`（`public/assets/md.js:1-114`）渲染公告正文，新版按纯文本插值，公告里的列表/链接会原样露出。

### 11. 配置 Agent（agent）

**旧版功能点**

- 三个子 tab：Claude Code / Codex / MCP，每个子 tab 内再分「一键脚本 / 手动配置 / cc-switch 用户」三块（`lib/pages.mjs:2048-2059`、`1750-1842`）。
- 顶部 host 行：scheme 自动 + host 可编辑，改 host 实时重算所有片段（`lib/pages.mjs:1674`、`public/assets/setup-guide.js:66-136`）。
- 脚本区：macOS/Linux curl 与 Windows PowerShell **并列显示**，各带复制；执行后说明（备份、合并 settings 的 env 段、只改 `ANTHROPIC_BASE_URL`/`ANTHROPIC_AUTH_TOKEN`、settings.json 优先于 shell export）（`lib/pages.mjs:1750-1807`、`1703-1744`）。
- 手动配置：Claude 的 settings.json 片段 + 模型别名提示（`ANTHROPIC_HIDE_*`/别名）+ shell export + 「地址带不带方案后缀」4 条；Codex 的 `config.toml` + `models.json` + `model_catalog_json` 提示（`lib/pages.mjs:1750-1807`、`1703-1744`）。
- cc-switch：深链 + 复制链接 + 私有端点风险说明（`lib/pages.mjs:1684-1700`、`public/assets/setup-guide.js:49-65`）。
- MCP：`claude mcp add` 一条命令（含 `claude mcp remove cc-team`）+ 工具一览 9 项 + Codex toml 段 + 「命令里带虚拟 Key」安全提示（`lib/pages.mjs:1813-1842`）。

**新版现状：缺失/差异**

- 3 个 tab（`AgentSection.vue:81-85`），脚本按需请求（`90-95`），复制 Key/脚本/下载（`123-135`），MCP 只给一段 JSON（`103-116`）。

**差距**

- **G43｜Agent 接入能力大面积缺失（P1）**：无 host 可编辑（沿用 `location.origin`）、无 PowerShell 并列（只在 win 模式生成，且下载名固定 `claude-setup.sh`/`codex-setup.sh`，`AgentSection.vue:131-134`，Windows 用户拿到 `.sh` 后缀内容却是 PowerShell）、无手动配置片段、无 cc-switch、MCP 无 `claude mcp add` 命令/无 9 工具清单/无安全提示。后端 MCP 已有 9 个工具（`internal/mcp/tools.go:13-56`：`my_quota`/`price_list`/`check_in`/`request_quota`/`my_usage`/`leaderboard`/`code_review_list`/`code_review_trigger`/`code_review_findings`），页面上一个都没列。

---

## 旧版 /usage/<key> 成员页

**旧版功能点**

- `/usage/<vk>` 直接服务成员页，不经弹窗、不重定向；`?key=` 二进制同源，key 始终在 URL 上（`server.mjs:8686-8695`）。
- 无效 Key 返回专门的 404 页面：标题「Key 不存在」+「请检查你的虚拟 Key 是否正确。」（`server.mjs:8684-8686`）。
- 页面内容即 `personalUsageHtml`：10 个 section（结构同 `lib/pages.mjs:1905-2123`），侧栏文档链接 `/wiki/?scope=member#/my-usage`（`lib/pages.mjs:1953`）。
- 无「方案下拉/协议切换」之外的入口差异；Key 直接决定可见方案集合（服务端按 vk 算 profiles）。

**新版现状：差异**

- 路由 `/usage/:vk` → `redirect` 到 `/my-usage?key=<vk>`（`src/app/router.ts:55-59`）；`initKey` 取到 query 里的 key 后**立刻把 URL 里的 key 抹掉**（`MyUsageView.vue:132-147`）。
- 无效 Key：`/api/my-usage` 401 → 清 Key + `keyError` 文案（`MyUsageView.vue:211-219`），没有独立「Key 不存在」页。

**差距**

- **G44｜`/usage/<key>` 语义退化为一次性跳转（P2）**：能打开，但地址栏不再保留 key，成员无法把「我自己的用量页」发给别人或收藏（旧版 URL 即是身份）。若产品希望保持兼容，`/usage/:vk` 应直接渲染成员页并保留路径，而不是 redirect + 抹参。
- **G45｜无效 Key 无专门页面（P2）**：旧版有独立 404 页与明确文案，新版是 Key 门内一行错误。对「点别人发的链接」的成员，两者体验差别明显。
- **G46｜文档链接缺失（P2）**：旧版侧栏固定挂 `/wiki/?scope=member#/my-usage`（`lib/pages.mjs:1953`），新版无任何 wiki 入口（另见 G48）。

---

## 接入指南 /setup 与 /setup/<key>

**旧版功能点**

- 路由：`GET /setup` 与 `GET /setup/<vk>`，**都渲染 Codex 接入页**；`<vk>` 用于判定 `state`：不存在→`invalid`、存在但没有 `responses` 方案→`no-profile`、否则 `ok`（`server.mjs:8615-8626`）。
- `invalid` banner：「该 Key 不存在——请检查链接里的虚拟 Key 是否完整。」；`no-profile` banner：「该 Key 尚未分配到任何 Responses(Codex) 方案——请联系管理员在设置页为其分配后再来配置。」（`lib/pages.mjs:1844-1870`）。对应脚本接口在无效时返回 **404 且正文以 `#` 开头**，因为 `curl … | sh` 会把正文当脚本执行（`server.mjs:8655-8662` 注释、`8682-8683`）。
- 页面骨架：host 行（scheme 只读 + host 可编辑 + 「自动取自当前访问地址（含 https），可修改」）+ 三 tab「一键脚本 / 手动配置 / cc-switch 用户」（`lib/pages.mjs:1674-1684`）。
- 每个 tab 的内容：脚本（curl + PowerShell + 执行后说明）、手动（JSON/TOML + 模型别名 + 后缀说明）、cc-switch（深链 + 复制 + 私有端点风险）（`lib/pages.mjs:1703-1807`、`public/assets/setup-guide.js:66-136`）。
- 可选模型提示：`可用模型：…（来自方案配置的别名）`，来自 `buildCodexModelCatalog`（`lib/pages.mjs:1706`）。
- 服务端拼脚本：`/api/claude-setup/<vk>`、`/api/claude-setup-win/<vk>`、`/api/codex-setup/<vk>`、`/api/codex-setup-win/<vk>`，host 取请求 Host（含 `x-forwarded-proto` 与 socket 加密判定）（`server.mjs:8627-8672`）。

**新版现状：弱化**

- `SetupView.vue`：两个 tab（Claude Code / Codex，`30-33`），手动配置片段客户端拼（`37-58`），复制/下载（`62-79`），「生成安装脚本」按需请求（`139-147`），错误横幅（`157-159`）。
- 脚本地址 `/api/{kind}-setup[/-win]/{key}`（`endpoints.ts:874-884`），Go 侧四条路由齐全（`internal/admin/setup_routes.go:14-19`），host 取 `X-Forwarded-Host`（`83-91`），scheme 取 `X-Forwarded-Proto`/TLS（`94-105`），无效时 404 + `text/plain` 正文 `# 原因`（`31-72`、`74-79`）。
- Go 侧脚本模板已有 POSIX 与 PowerShell 两套（`internal/setup/scripts.go:40`、`63`、`85`）。

**差距**

- **G47｜三 Tab 变两 Tab，手动/cc-switch 方式消失（P1）**：旧版的「一键脚本 / 手动配置 / cc-switch 用户」是按**接入方式**分组，新版按**客户端**分组，方式退化成「一键脚本 + 一段 JSON」。cc-switch 深链（`public/assets/setup-guide.js:49-65`）完全没有，Windows 用户也没有 PowerShell 命令可复制。
- **G48｜MCP 接入指南缺失（P1）**：`SetupView.vue` 只有 claude/codex 两个 tab，没有 MCP；后端也没有 MCP 的 setup 路由（只有 claude/codex，`internal/admin/setup_routes.go:14-19`）。旧版 `/setup` 页同屏给 `claude mcp add` 命令与安全提示（`lib/pages.mjs:1813-1842`）。
- **G49｜host/scheme 不可编辑（P1）**：旧版允许成员改 host（比如走内网域名/反代地址），新版固定用当前访问地址（`SetupView.vue:37-58` 的 `baseUrl`）。经反代访问时，成员拿到的地址可能正是自己机器连不通的那个——旧版专门为此提供了可编辑 host。
- **G50｜invalid / no-profile 两态提示缺失（P1）**：新版只有一条通用错误横幅（`SetupView.vue:157-159`），而 Go 的 404 正文是 `# 无效的虚拟 Key 或该 Key 未分配到 Anthropic(Claude Code) 方案` 这类 shell 注释（`internal/admin/setup_routes.go:31-79`）。前端链路是 `getSetupScript` → `apiText` → `request`，非 2xx 直接 throw（`src/api/endpoints.ts:874-884`、`src/api/client.ts:221`），`errorFrom` 对字符串体取 `body.trim().slice(0, 300)` 当消息（`src/api/client.ts:144-147`），于是成员在 `AgentSection.vue:52-54` 的 `notice bad` 错误条 / `SetupView.vue:157-159` 的错误横幅里看到的是一条带 `#` 的 shell 注释原文——既不像人话，也**分不清「Key 不存在」与「Key 未分配方案」**，更不知道下一步该找谁。旧版是两条独立 banner（`lib/pages.mjs:1844-1870` 的 `state==="invalid"` / `state==="no-profile"`）。修法：后端 404 改回结构化 `{state:"invalid"|"no-profile"}`（或前端按 Key 存在性另探一次），前端按 state 出两条 banner。
- **G51｜Codex 模型目录/别名提示缺失（P1）**：旧版页头显示「可用模型：…（来自方案配置的别名）」，并把 catalog 注入脚本（`lib/pages.mjs:1706`、`server.mjs:8649`）；Go 侧 `internal/setup/codex_catalog.go` 187 行仍在校验，但新版页面不展示可用模型。
- **G52｜手动片段不完整（P2）**：只有 `ANTHROPIC_BASE_URL`/`ANTHROPIC_AUTH_TOKEN` 与 Codex 的 `model_provider`/`base_url`/`wire_api`/`env_key`，缺 settings.json 合并说明、模型别名、`models.json`、`model_catalog_json`、「地址带不带方案后缀」4 条（`lib/pages.mjs:1750-1807`、`1703-1744`）。
- **G53｜`/setup` 语义变化（P2）**：旧版 `/setup` 是 Codex 自助页，新版是双 tab 入口页。行为更好，但 wiki/文档里凡是引用 `/setup` 的说法需要同步（见 G57）。
- **G54｜文档链接缺失（P2）**：旧版接入页挂 `/wiki/…` 相关说明链接（`lib/pages.mjs` 内 `docsLink`），新版无（wiki 本身也 404，见 G48）。

---

## 登录页 /login

**旧版功能点**

- 仅管理员：一个密码框 `#pw`（autofocus）+ 登录按钮 + 预置错误 div「密码错误，请重试。」（`lib/pages.mjs:1623-1644`）。
- Enter 提交；`POST /api/login {password}` 成功 `location.reload()`，失败显示通用错误（`lib/pages.mjs:1640-1643`）。
- 服务端有 IP 失败计数与 15 分钟锁定（`server.mjs:1886`），登录限流返回 429 + `Retry-After`（`server.mjs:2938`、`5113`），但**页面不区分**锁定/限流，一律「密码错误」。
- 成员不走登录页：`/my-usage` 有独立 Key 落地页（`lib/pages.mjs:1646-1665`：`#key` 输入 + 「或直接访问 `/usage/你的虚拟Key`」）。

**新版现状：OK（部分增强）**

- 密码框 + 错误行 + 提交（`LoginView.vue:20-36`、`61`）；`signIn` 对 429 显示「尝试次数过多，请稍后再试」（`src/stores/session.ts:50-52`），其余显示服务端 message 或「密码错误，请重试」。
- 有「成员不在这里登录 → 进入我的用量」提示（`LoginView.vue:77-80`），mock 账号提示（`73-75`）。

**差距**

- **G55｜成员入口只有一行文字链接（P2）**：旧版成员落地页可以直接输 Key 进入（`lib/pages.mjs:1655-1663`），新版跳 `/my-usage` 后还要再输一次 Key。可接受，但「输 Key 进入」的直达体验弱化。
- **G56｜锁定提示粒度（P2）**：429 文案有了（比旧版好），但没有「剩余 N 次」提示；旧版服务端记录剩余次数并写审计（`server.mjs:5139`），可以透出。

---

## wiki

**旧版功能点**

- `/wiki/` 是 docsify 静态站，`/wiki` → 301 `/wiki/`，`/wiki/*` 走 `serveWiki`，**免登录**（`server.mjs:5078-5082`）。
- `serveWiki`：剥前缀、默认 `index.html`、MIME 白名单（`.md/.html/.css/.js/.json/.svg/.png/.jpg/.jpeg/.webp/.ico`）、路径穿越校验、`ETag="w-<size>-<mtime>"` 命中回 304、`Cache-Control: no-cache`（`server.mjs:148-196`）。
- 成员页与接入页内到处是 `/wiki/?scope=member#/…` 深链（`lib/pages.mjs:1953`、`1832`（MCP 页脚），接入指南脚注）；`scope=member` 是导航约定（wiki 内 docsify 侧栏/链接按 scope 区分成员与管理员章节）。
- 全文搜索由 docsify 拉整本 `.md` 实现——这也是 `serveWiki` 特意做 304 的原因（`server.mjs:169-180` 注释）。

**新版现状：缺失（整块）**

- 前端路由表里**没有 wiki**（`src/app/router.ts:20-90` 只有 login/dashboard/settings/my-usage/setup/usage/403/404）。
- Go 侧**没有任何 `/wiki` HTTP 路由**：`CC_WIKI_DIR` 只喂给 MCP（`internal/app/app.go:187-195`），全仓 grep `"/wiki` 无命中；`internal/admin/static.go` 只服务 SPA。
- 但 `AppShell.vue:62` 仍挂着 `<a href="/wiki/">使用手册</a>`，`src/api/generated/schema.d.ts:2490-2507` 还声明了 `/wiki` 与 `/wiki/{path}` 两个接口（注释「使用手册入口（301 到 `/wiki/`，免登录）」）——**声明存在、实现不存在**。
- `cc-team-go/wiki/` 目录里 docsify 站点文件在（`wiki/index.html`、`README.md`、`deploy.md` 等），但网页不可访问；MCP 仍把它当资源（`internal/mcp/mcp.go:560-625`，`resources` 列表只列 `.md`）。

**差距**

- **G57｜wiki 整站不可访问（P0）**：管理员导航点「使用手册」→ 404；文档链接全断；新成员没有任何自助说明。修复：在 `internal/admin/static.go` 前挂 `/wiki`（301）+ `/wiki/*`（`http.FileServer(http.Dir(WikiDir))` + MIME/穿越/ETag 校验移植 `server.mjs:148-196`），或由 SPA 提供只读 MD 渲染。
- **G58｜`?scope=member` 导航约定丢失（P1）**：即使补了静态服务，`scope` 过滤（成员只看成员章节）与 docsify 侧栏联动没有实现，成员会看到管理员文档。
- **G59｜搜索依赖 docsify 全文拉取（P1）**：没有 304/ETag 与 no-cache 时，每次搜索会把整本 `.md` 全量拉一遍；旧版用 ETag+304 把出网字节压到 0（`server.mjs:169-196`）。补路由时必须一并补缓存语义。
- **G60｜MCP 资源与网页割裂（P2）**：`wiki/` 现在是「只对 MCP 可见」的资料，人和 agent 看到的内容范围不一致；建议同一 `WikiDir` 同时供网页与 MCP。

---

## 汇总表

| 页面 / 分组          | 旧版功能点 | 差距条数              | P0    | P1     | P2     |
| -------------------- | ---------- | --------------------- | ----- | ------ | ------ |
| 我的用量·外壳        | 8          | 2（G01–G02）          | 1     | 1      | 0      |
| 我的用量·概览        | 7          | 6（G03–G08）          | 1     | 4      | 1      |
| 我的用量·点数        | 6          | 4（G09–G12）          | 0     | 3      | 1      |
| 我的用量·价目表      | 2          | 2（G13–G14）          | 0     | 0      | 2      |
| 我的用量·用量分析    | 8          | 6（G15–G20）          | 0     | 4      | 2      |
| 我的用量·请求明细    | 6          | 5（G21–G25）          | 1     | 2      | 2      |
| 我的用量·会话        | 5          | 3（G26–G28）          | 0     | 2      | 1      |
| 我的用量·排行榜      | 5          | 3（G29–G31）          | 0     | 1      | 2      |
| 我的用量·代码评审    | 6          | 8（G32–G39）          | 2     | 3      | 3      |
| 我的用量·通知/站内信 | 4          | 3（G40–G42）          | 0     | 2      | 1      |
| 我的用量·配置 Agent  | 6          | 1（G43，含 6 个子项） | 0     | 1      | 0      |
| 旧版 /usage/<key>    | 4          | 3（G44–G46）          | 0     | 0      | 3      |
| 接入指南 /setup      | 6          | 8（G47–G54）          | 0     | 5      | 3      |
| 登录页 /login        | 4          | 2（G55–G56）          | 0     | 0      | 2      |
| wiki                 | 4          | 4（G57–G60）          | 1     | 2      | 1      |
| **合计**             | **81**     | **60**                | **6** | **30** | **24** |

> 说明：「旧版功能点」是本节逐条列出的旧版条目数（等价性度量），「差距条数」按 G 编号计数，每条只计一次。G43 在表格里是 1 条，但内含 6 个子缺口（host 编辑、PowerShell 并列、手动配置、cc-switch、MCP 命令/工具清单、Windows 下载后缀），排工时需按子项拆。

### 跨页面共性问题（3 条，不计入上表）

1. **mock 掩盖真空**：`src/api/mock/index.ts:1560` 等提供 `profileStats`、热力图 summary，本地演示是满的，真后端空表（G15、G09 相关）。
2. **后端已实现、前端未接**：`GET /api/production/me`（G06）、`POST /api/my-review/resolve`（G32）、`POST /api/checkin` 点数分支（G03）、`total`/`summary`/`retentionDays`（G22、G25）、`resolvedBy`（G36）、`noticeType` 公告（G41）——这些只改前端就能补。
3. **前端有 UI、后端无数据**：`profileStats`（G15）、`pointStats.byModel/byProfile`（G09）、计划级配额（G05）、成员评审的 `repos`/覆盖率字段（G34、G35）、`needEmail`（G38）。

---

## 最影响使用的 10 个问题

1. **G57 wiki 整站 404**（P0）：`AppShell.vue:62` 与 `schema.d.ts:2490` 都指向 `/wiki/`，Go 侧根本没有路由；新成员自助说明与所有文档深链全断。
2. **G32 评审「标记已解决」不可用**（P0）：后端 `POST /api/my-review/resolve` 已就绪（`internal/member/review.go:176-215`），前端没函数也没按钮，未解决角标逻辑上永远清不掉——评审闭环断了。
3. **G33 「不用处理」理由被前端写死成「成员忽略」**（P0）：`ReviewSection.vue:133`，后端明明强制 `reason_required`（`internal/member/review.go:232-237`），结果是系统伪造理由、成员没法说明原因。
4. **G03 点数模式下没有签到入口**（P0）：`OverviewSection.vue:163` + `PointsSection.vue:165` 双向互斥，签到兑换点数这条激励链在点数部署下完全失效。
5. **G21 非点数模式请求明细直接空白**（P0）：后端 `enabled:false` + 空数组（`internal/member/usage.go:478-489`），前端不解释，成员会以为「今天没用」。
6. **G01 工具栏整体缺失**（P0）：没有协议/方案筛选下拉、没有通知铃铛与未读角标、没有手动刷新；「申请加量」也从随手可点的按钮退化成点数分区里的内联表单（`PointsSection.vue:166-215`），成员在概览页看不到额度告急时的救急入口。
7. **G43 / 接入指南的 Windows 与手动路径**（P1）：claude/codex 下载名恒 `.sh`（`AgentSection.vue:131-134`），Windows 用户拿到内容为 PowerShell 的 `.sh`；`/setup` 也没有 PowerShell 可复制命令、没有手动 JSON/TOML、没有 cc-switch。
8. **G05 / G35 语义性误导**：各方案配额退化成池维度（`adapters.ts:736-753`）、评审覆盖不全不再警示（`internal/member/review.go:89-105` 无 `unreviewedCount`）。旧版专门「覆盖不全时不给绿字」（`public/assets/my-usage.js:2018`），新版的「完成」会把只评了一半的运行报告成成功。
9. **G06 产出画像缺失**（P1）：`/api/production/me` 后端已有（`internal/member/rewards.go:549`），页面没有——成员看不到净产出/失败率/缓存命中率，也看不到 G18 的项目分布。
10. **G41 公告与提醒失效**（P1）：没有铃铛与公告弹屏，「我已阅读，不再弹出」也不存在；管理员发的 `noticeType=announcement` 消息无人看见（后端已带该字段，`endpoints.ts:846-856`）。
