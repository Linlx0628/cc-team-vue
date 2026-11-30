# 数据看板对齐审计

**审计对象**：旧版 `token-monitor` 数据看板 15 个工作区（功能唯一规格）→ 新版 `cc-team-vue` 同名工作区。
**证据来源**（只读，未改任何源码）：

- 旧版 DOM/控件：`token-monitor/lib/pages.mjs:1395-1597`（侧栏 tab、工具栏、15 个 panel、导出/文件管理/倍率到期/模型分析弹窗）
- 旧版交互：`token-monitor/public/assets/dashboard.js`、`code-review.js`、`upstream-quota.js`
- 旧版接口：`token-monitor/server.mjs`（`/api/stats`、`/api/sessions`、`/api/user-hours`、`/api/concurrency`、`/api/production/*`、`/api/code-review/*`、`/api/upstream-quota`）
- 新版视图：`cc-team-vue/src/views/dashboard/DashboardView.vue`、`helpers.ts`、`workspaces/*.vue`
- 新版接口层：`cc-team-vue/src/api/endpoints.ts`、`types.ts`、`adapters.ts`、`mock/data.ts`
- 新版后端：`cc-team-go/internal/admin/stats.go`、`misc_routes.go`、`production_routes.go`、`review_routes.go`、`wave4_upstream.go`；`internal/production/*`、`internal/upstreamquota/types.go`、`internal/review/review_dto.go`

**结论速览**：15 个工作区全部存在（`helpers.ts:48-64` 的 `WORKSPACES` 与旧版一一对应，`planrates` 复用 `RatesWorkspace mode="planrates"`），但**只有「数据总览」接近等价**。共 119 处缺口，其中 P0 19、P1 52、P2 48。按形态分：8 个是「表还在、列与交互被削」的弱化（overview/users/points/clients/detail/rates/errors/costs），1 个实现方式改变（production），4 个关键能力缺失（profiles/planrates/sessions/review）；concurrency 虽归为弱化，但存在「秒级粒度不可用却仍可选、脚注写 5 秒实际 60s 桶」的 P0 级误导；upstream 的主要缺口是 KPI/分组/单卡刷新（P1）。代码评审退化最严重——旧版整套运行详情、覆盖率、导出/通知/已解决能力仅剩「意见列表」。

**图例**：`OK` 等价｜`弱化` 能力在但信息/交互减少｜`缺失` 无对应实现｜`差异` 实现不同且需产品确认。优先级 P0=功能不可用/数据错误或误导；P1=核心能力缺口；P2=体验/口径打磨。

---

## 数据总览（overview）

### 旧版功能点

- 指标卡 6 张：今日用量（含缓存标注）、今日请求、总用量（终身累计）、总请求、今日错误（按北京时间当日过滤）、今日出网（↑upBytes/↓downBytes + 上传次数/请求数/tooltip）——`dashboard.js:691-724`、`dashboard.js:227`（`egressCard`），数字滚动动画 `runCountUps`（`dashboard.js:691-724`）。
- 筛选：协议 seg（全部/anthropic/responses）、周期 tab（日/周/月/年）、指标 seg（tokens/requests）、方案下拉、用户下拉、日期起止、重置、`#chartFilterHint` 口径提示——`pages.mjs:1419-1443`。
- 六张图：
  - Token 趋势：堆叠柱按用户，note 标「总Token(含缓存)」（`dashboard.js:725-937`）
  - 用户分布：**按用户 / 按客户端可切**（`#pieDim`；`setPieDim` `dashboard.js:637-640`），note/标题随维度变，客户端维度用 input+output 不含缓存
  - 模型分布：**按模型 / 按方案 / 按模型+方案三视图**（`setModelDim` `dashboard.js:641-659`），modelProfile 拆柱、同模型同色、双行轴标签、tooltip 全名
  - 24h 趋势 + 24h 模型：**仅在单日视图渲染**（hDay 规则），空数据有原因说明
  - 方案请求情况：按方案堆叠
- 每张图带 note 与口径说明（`chartNote` `dashboard.js:137-138`），轴标签自适应（`axisLabelBudget` `dashboard.js:189-206`）。
- 侧栏 meta 行：`方案: X · 协议 | 上游 | 更新于 HH:MM:SS（北京时间）| 每30秒刷新`（`renderMeta` `dashboard.js:660-670`）。

### 新版现状

`弱化` — 指标卡与 6 图齐全，参数化程度和口径披露大幅下降：

- 6 张 MetricCard（今日用量/今日请求/累计用量/累计请求/今日错误/今日出网）`OverviewWorkspace.vue:132-160`；无口径说明、无缓存标注、无数字动画。
- 六图 `OverviewWorkspace.vue:164-283`，另新增「客户端与用量速览」（`OverviewWorkspace.vue:282`）。
- 用户分布固定按用户（`OverviewWorkspace.vue:40-51`），模型分布维度自动择优（`OverviewWorkspace.vue:46-49`：`modelProfile` 优先），**无任何维度切换控件**。
- 24h 两图恒渲染半小时 48 槽（`OverviewWorkspace.vue:53-111`），跨多日筛选时口径与旧版不同且无提示。
- 筛选全部上提到 `DashboardView.vue:258-356`（协议/周期/指标/方案/用户/日期/重置/30s 自动刷新），与旧版一致的部分为 `OK`。
- 缺侧栏 meta 行（`DashboardView.vue:240-256` 只有标题与两个按钮）。

### 差距清单

1. [P1] 用户分布缺「按用户 / 按客户端」切换：补 seg 并让 note/口径随维度切换（旧 `dashboard.js:637-640`，新 `OverviewWorkspace.vue:40-51`）。
2. [P1] 模型分布缺「按模型 / 按方案 / 按模型+方案」三视图、同模型同色、双行轴标签（旧 `dashboard.js:641-659`、`dashboard.js:725-937`；新 `OverviewWorkspace.vue:46-49` 硬编码择优）。
3. [P2] 六图与卡片缺口径 note（旧 `chartNote` `dashboard.js:137-138`，每图一个 `#*Note`；新无）。
4. [P1] 24h 图缺「仅单日」限制与跨日提示，当前始终渲染 48 槽，跨日筛选时聚合口径无说明（`OverviewWorkspace.vue:53-111`）。
5. [P2] 缺 `#chartFilterHint` 式的当前筛选口径提示与「数据来源」说明（`pages.mjs:1419-1443`）。
6. [P2] 指标卡缺「含缓存/不含缓存」标注与今日错误的口径 tooltip（`dashboard.js:691-724`）。
7. [P2] 缺侧栏 meta（方案/协议/上游/更新时间/刷新频率），排障时无法确认数据快照（`dashboard.js:660-670`）。

### 修复优先级

**P1**（第 1、2、4 项直接决定总览能否回答「谁在用、按什么口径」；第 3-7 项可随迭代补）。

---

## 并发监控（concurrency）

### 旧版功能点

- 粒度 seg（秒级/分钟级）+ 窗口下拉，**窗口选项按粒度裁剪**：秒级仅 5m/30m/2h，分钟级 30m/2h/today/7d/30d（`concRangeOptions` `dashboard.js:1017-1023`）。
- 默认秒级 + 5m（`concSwitchGran` `dashboard.js:1024-1030`）。
- `#concSummary`「from 至 to · 秒级/分钟级」+ `#concNote`「聚合 N 秒 · 秒级保留最近 6 小时 / 分钟级保留最近 30 天」（`dashboard.js:1075-1112`）。
- 4 张卡：当前并发 / 平均并发（2 位小数）/ 峰值 / 窗口请求，各带 `title` 口径解释。
- 折线图：平均（实线填充）+ 峰值（虚线 `#c2604f`、`borderDash:[4,3]`），tooltip `afterBody` 追加「请求数 / 聚合窗口 N 秒」。
- **Top8 峰值表**：时间/峰值/平均/请求数，按 peak、avg 降序，空态「该窗口无并发数据」（`pages.mjs:1445-1459`）。
- 降采样 `concDownsample`（`dashboard.js:1063-1074`）：按块累加 `activeMs/denomMs`、`peak=max`、`requests` 求和——不是抽样。
- 30s 自动刷新（`concScheduleRefresh` `dashboard.js:1032-1036`）。

### 新版现状

`弱化`，且存在**误导性 UI**：

- 默认 `granularity='minute'`、`window='30m'`（`ConcurrencyWorkspace.vue:16-17`），与旧版秒级 5m 不同。
- 粒度 seg 只有秒级/分钟级，但窗口下拉**两个粒度都列 5m/30m/2h/today/7d/30d**（`ConcurrencyWorkspace.vue:106-125`）。
- Go 侧 `granularity=second` 被强制改成 `minute`（`misc_routes.go:690-692`），`bucketMs` 固定 60000（`misc_routes.go:699`）→「秒级」是空开关。
- 脚注写「采样间隔：秒级 5 秒 / 分钟级 30 秒」（`ConcurrencyWorkspace.vue:143-145`），与后端 60s 固定桶矛盾。
- 降采样是**每 step 取一个点**（`ConcurrencyWorkspace.vue:31-35`），直接丢峰值。
- 图只有平均（实线填充）+ 峰值（实线），无虚线区分（`ConcurrencyWorkspace.vue:37-79`）；四卡无 `title` 口径（`ConcurrencyWorkspace.vue:82-90`）。
- 缺 `#concSummary`、`#concNote`、Top8 表；tooltip 仅数值，无请求数/聚合窗口。
- 自定义「刷新」按钮（`ConcurrencyWorkspace.vue` 头部），但全局「刷新」按钮不生效（`refreshTick` 未进 queryKey，`ConcurrencyWorkspace.vue:20` vs `DashboardView.vue:399-409`）。

### 差距清单

1. [P0] 「秒级」粒度不可用却仍可选，且脚注文案（5 秒）与后端（60s 固定桶）矛盾 → 要么后端支持秒级，要么前端隐藏秒级并改口径（`misc_routes.go:690-699`、`ConcurrencyWorkspace.vue:106-125,143-145`）。
2. [P0] 降采样改回分块合并，否则长窗口峰值被抽样抹平（旧 `dashboard.js:1063-1074`；新 `ConcurrencyWorkspace.vue:31-35`）。
3. [P1] 窗口选项按粒度裁剪（秒级 5m/30m/2h），避免秒级选 7d/30d 产生无意义请求（`dashboard.js:1017-1023`）。
4. [P1] 补 Top8 峰值表（时间/峰值/平均/请求数 + 空态）（`pages.mjs:1445-1459`）。
5. [P1] 补 `#concSummary` 时间范围行与 `#concNote`「聚合粒度 + 保留期」。
6. [P2] 峰值线改虚线，与平均区分（`dashboard.js:1075-1112`）。
7. [P2] 4 卡补口径 `title`（当前/平均/峰值/窗口请求）。
8. [P2] 默认值对齐旧版（second + 5m），或在 UI 明示「默认分钟级」。
9. [P2] tooltip 补请求数与聚合窗口秒数。

### 修复优先级

**P0**（1、2 会让用户读到错误结论：以为在看秒级、以为峰值就是真实峰值）。

---

## 上游额度（upstream）

### 旧版功能点

- 面板结构（`upstream-quota.js`）：`#uqSummary` 概览 + KPI 条（`kpiHTML:548`、`summaryHTML:627`、`summaryText:620`）+ 站点卡片网格 + 「已关闭/未配置」折叠分组（`588-610`，折叠状态存 localStorage，30s 重绘不回弹）+ 元信息条（`metaList:825`）。
- KPI/摘要：已配置、正常、异常、告警、未配置数量与 alertPercent 阈值（`panelHTML:566`）。
- 卡片（`cardHTML:479`）：平台名 + 状态 LED（`ledCls:357`）+ 「只刷新这个平台」按钮（`516`）+ 控制台链接（`530`）+ 余额（`balanceHTML:372`）+ **代金券分块**（`voucherHTML:386`、`voucherWrapHTML:397`）+ 配额窗口进度条（`quotaHTML:406`、`usedPercent:329`、`severity:343`）+ **套餐配额分块**（`planQuotaHTML:431`、`planHTML:449`）+ 相对时间（`ago:305`/`untilText:315`）+ 失败原因/重试。
- 单卡刷新（`refreshOne:788`）只换该卡并重算概览（`787-812`）、全量刷新（`refresh:756`，按钮文案 刷新中…/刷新全部）。
- 一键获取控制台令牌（阿里云百炼，`consoleLogin:1334`，按钮 `965`），不可达时降级提示本机 CLI（`976-985`）。
- 高级配置折叠（`1018-1030`）：缓存、自动刷新分钟、超时、告警阈值；配置卡（`cfgCardHTML:889`，含 `consoleUrl` 打开控制台 `910`）。
- 布局：列高打包 + 滚动位置保持（`packColumns:654`、`layoutGrid:681`、`renderInto:740`、`snapSig:748`）。

### 新版现状

`弱化` — 只有「一组卡片 + 全量刷新」：

- `sites` = `Object.values(providers)` 或 `sites`（`UpstreamWorkspace.vue:27-33`），`statusBadge`（`:36-43`）、`percentOfSite`（`:44-50`）、全量刷新（`:52-64`）。
- 卡片只有：余额（unlimited/币种）、用量·限额、windows 进度条、detail、error、最后检查时间（`UpstreamWorkspace.vue:82-150`）。
- 60s 轮询 + note 文案。
- 适配层把 Go 的富字段削平：`adaptUpstreamSite`（`adapters.ts:344-388`）只映射 items/percent/balance，**丢弃** `stale`、`voucher`、`plan`、`planQuota` 分块、`alert`、`warnings`、`maskedKey`、`credLabel`、`consoleUrl`、`resetsAt`（顶层）、`fromCache`；`summary` 虽被 adapters 读出（`adapters.ts:406`）但页面未用。
- `endpoints.ts:151-170` 有 `getUpstreamQuota`/`refresh`/`config`/`save`/`consoleLogin start|poll|clear`，前端只接了前两个。

### 差距清单

1. [P1] 缺 KPI/摘要条（已配置/正常/异常/告警/未配置 + 阈值），无法一眼判断「哪些站挂了」（旧 `kpiHTML:548`、`summaryHTML:627`）。
2. [P1] 缺「已关闭/未配置」折叠分组与 localStorage 记忆，大量未配置站会淹没可用站（`upstream-quota.js:588-610`）。
3. [P1] 缺单卡刷新（旧 `refreshOne:788`、按钮 `516`），现在只能全量刷。
4. [P1] 缺代金券分块与套餐配额分块（`voucherHTML:386`、`planQuotaHTML:431`、`planHTML:449`），余额语义被压成一个数字。
5. [P1] 缺控制台跳转与 docsUrl（`530`、`542`、`910`）。
6. [P2] 缺「一键获取控制台令牌」与不可达降级提示（`965`、`976-985`；注意 `pollConsoleLogin` 后端 501，需降级文案，见 `endpoints.ts` 注释）。
7. [P2] 缺告警阈值/自动刷新/超时等高级配置入口与配置卡（`1018-1030`、`cfgCardHTML:889`）。
8. [P1] 缺 stale（数据过期）标记、失败原因聚合、重试与相对时间（`ago:305`、`untilText:315`、`ledCls:357`）；`adapters.ts:344-388` 丢弃 `stale/warnings/fromCache`。
9. [P1] 适配层补齐 voucher/plan/consoleUrl/credLabel/resetsAt/maskedKey，并把 `summary` 用起来（`adapters.ts:391-410`、`upstreamquota/types.go:101-108`）。

### 修复优先级

**P1**（不补 KPI 与分组，站点数一多就不可用；代金券/套餐是余额判读的主要依据）。

---

## 用户用量（users）

### 旧版功能点

- 表头动态生成（`renderUserTableHead` `dashboard.js:438-454`）：基础列为 用户/状态/请求数/输入/输出/缓存写入/缓存命中/合计/今日 + 最后活跃；**当有配额池时，把「配额」一列换成每个池一列**，表头写池 label + 副标题「N 个方案 · 套餐/包月/按量」+ `title` 列出成员方案。
- 行内容（`renderUsersPanel` `dashboard.js:938-957`）：排名 `n.`、状态 LED 在线/离线（`lastActive` 36e5 内）、各用量列、今日用量（`todayBJ()` 单日）、配额格、最后活跃 `ago()`。
- 配额格（`quotaMatrixCell` `dashboard.js:495-511`）：百分比数字（>=100 红 / >90 红 / >70 橙 / 绿）+ `quotaBar` + 「+N」今日加量 + 「已重置」+ 「×rate」倍率徽标；`title` 含 已用/limit(source)/剩余/倍率×rate（实际 rawUsed）/含 N 个方案/今日临时加量/今日已重置。
- 无配额显示「-」+ tooltip「无配额限制或无访问权限」。
- 「只看配额」开关（`toggleQuotaFocus` `dashboard.js:455`、`applyQuotaFocus:460-465`）：localStorage `tm_quota_focus`，开启后**隐藏 `.stat-col`（请求/输入/输出/缓存/合计）**只留用户+今日+配额+最后活跃。
- 配额汇总条（`renderUserQuotaContext` `dashboard.js:467-493`）：「共 N 项配额 · X 项已用尽 · Y 项超过 80%」+ Top3「用户名 @ 池 label pct%」。
- 用户按总 Token 降序。

### 新版现状

`弱化`：

- `UsersWorkspace.vue:20-21` 有排序（total/requests/today）与「只看配额高水位」；`:40-42` 以 `pct>=70` 过滤行。
- `:47-55` `quotaCells` 只保留 `limit>0` 的池，返回 `[poolKey, cell]`。
- 表 10 列：用户/请求数/输入/输出/缓存写入/缓存命中/合计/今日/配额/最后活跃（`UsersWorkspace.vue:95-158`）。
- 配额格只显示前 2 个池 + 「+N 方案」/「未分配额度池」，无百分比、无 bonus/rate/reset、无 tooltip。
- `helpers.ts:669-704` `userAggregates` 提供 lastActive 与 quota（matrix[key]），数据层面够用。

### 差距清单

1. [P1] 缺「状态」列（在线/离线 LED，36e5 阈值）（旧 `dashboard.js:938-957`）。
2. [P2] 缺排名序号 `n.`（旧 `dashboard.js:938-957` 的 `rank`）。
3. [P1] 缺「每方案一列」动态表头与副标题/成员 tooltip，方案多时只能看前 2 个池（旧 `renderUserTableHead:438-454`；新 `UsersWorkspace.vue:47-55`）。
4. [P1] 缺配额汇总条（共 N 项/已用尽/超 80%/Top3），无法快速定位超额用户（旧 `renderUserQuotaContext:467-493`）。
5. [P2] 「只看配额」语义退化为行过滤（pct≥70），旧版是隐藏用量列（`applyQuotaFocus:460-465`）。
6. [P1] 配额格缺百分比数字、+bonus、已重置、×rate 徽标与明细 tooltip（旧 `quotaMatrixCell:495-511`；Go 已提供 `bonus/resetApplied/rawUsed/rate/source/poolProfiles`，`stats.go:79-90`）。
7. [P2] 配额列「最多 2 个 + N」需改为「全部池 + 横向可滚动/换行」，否则 3 个池以上信息不可见。
8. [P2] 缺「无配额」的「-」+ tooltip 文案（旧 `quotaMatrixCell:495-511`）。

### 修复优先级

**P1**（3、4、6 是配额治理的主路径；其余体验项）。

---

## 点数余额（points）

### 旧版功能点

- 数据源 `GET /api/point-budgets`（`loadPointBalances` `dashboard.js:388-399`）。
- 汇总 pill：「N 人启用」「合计剩余 X 点」（`renderPointBalances:400-431`）。
- 排序：启用优先，再按用户名。
- 表 10 列：成员 / 虚拟 Key / 状态 / 周期 / 预算点数 / 本期已用 / 剩余 / 使用率 / 本期 / 首选方案（`pages.mjs:1475-1478`）。
- 状态列取值：已禁用 / 未启用 / 已用尽 / 正常（红/灰/红/绿）。
- 使用率：条 + 颜色分级（<80 绿 / >=80 橙 / 100 红）。
- 虚拟 Key：`maskDetailKey`（`dashboard.js:433`）8+`****`+末 4，`title` 全文。
- 周期 label 中文（`pointPeriodLabel:387`：日/周/月）；本期 `periodStart~periodEnd`。
- 首选方案：「A: x · R: y」或「自动」。

### 新版现状

`弱化`，且两处**数据恒为空**：

- 4 张卡：启用预算用户 / 预算点数合计 / 已用点数 / 全局点设置（`PointsWorkspace.vue:19-43`）。
- 表 9 列：用户 / 偏好方案 / 周期 / 已用点数 / 预算点数 / 剩余 / 进度 / 周期起止 / 操作（`PointsWorkspace.vue:190-245`）。
- 编辑弹窗（启用/预算/周期/起始/计费系数/备注，`:44-95`）、全局设置弹窗（`:97-131`）、点用量弹窗（`:133-180`）。
- 「偏好方案」读 `user.preferred`，但 Go 的预算行结构**没有 preferred 字段**（`points.go:109-130`）→ 两枚 badge 恒为「—」。
- adapters 读 `row.usedExact`（`adapters.ts:263`）→ Go 只有 `usedPoints`，`usedPointsExact` 恒 0。
- Go 已返回 `exhausted/grantPoints/limitPoints/usedWeighted`（`points.go:109-130`），前端未用。

### 差距清单

1. [P0] `preferred` 缺失导致「偏好方案」列恒空 → 要么 Go 补 `preferred`，要么改用 `grantPoints/limitPoints` 展示点（`points.go:109-130`、`PointsWorkspace.vue:215-219`）。
2. [P0] `usedPointsExact` 恒 0（`adapters.ts:263`、`points.go:120`），"精确点数"能力不可用。
3. [P1] 缺「状态」列（已禁用/未启用/已用尽/正常）——Go 已给 `exhausted`/`enabled`，纯前端可补（旧 `renderPointBalances:400-431`）。
4. [P2] 使用率只有进度条，缺百分比数字与 <80/>=80/100 的颜色分级。
5. [P2] 缺「N 人启用 / 合计剩余 X 点」汇总 pill。
6. [P1] 批量启用/停用/重置/发放未接（`endpoints.ts` 已有 bulk* 接口，页面无入口，逐人操作成本高）。
7. [P2] Key 掩码只 `slice(0,8)+"****"`，无末 4 位与全文 `title`（旧 `maskDetailKey:433`）。
8. [P2] 缺周期中文 label 与「本期」语义（旧 `pointPeriodLabel:387`）。

### 修复优先级

**P0**（1、2 是后端字段/适配器错配，页面看着有列实际永远是空值）。

---

## 客户端用量（clients）

### 旧版功能点

- 说明 note：UA / X-App / Originator 可伪造（`pages.mjs:1479-1485`）。
- 聚合（`renderClientBoard` `dashboard.js:259-310`）：`client → {requests, input, output, users}`，合计 = Σ(input+output)（**不含缓存**），按合计降序。
- **两层表**：组行 = 客户端名 + 「N 位用户」+ 请求/输入/输出/合计/占比；组内成员行（缩进 22px）= 用户名 + 同列。
- unknown 客户端用 dim 色，语义为「未识别」。
- `#clientContext`「N 个客户端 · 合计 X Token」。

### 新版现状

`弱化` — 只有单层汇总：

- `ClientsWorkspace.vue:11-13` 调 `clientDistribution`，模板为「客户端 / 请求数 / Token / 占比 / 份额条」+ 柱图。
- `helpers.ts:352-384` `clientDistribution` 聚合到客户端总数（label=clientLabel，value=tokens|requests），**丢弃 users 分层**。

### 差距清单

1. [P1] 缺客户端 × 用户两层下钻（组行 + 组内成员行），现在无法回答「这个客户端是谁在用」（旧 `renderClientBoard:259-310`）。
2. [P1] 缺「N 位用户」计数与组内成员的请求/输入/输出/合计/占比。
3. [P2] 缺 unknown 的 dim 视觉语义与「未识别」标注。
4. [P2] 缺 `#clientContext` 汇总（N 个客户端 · 合计 X Token）。
5. [P2] 缺「UA / X-App / Originator 可伪造，仅用于粗分」的口径说明（`pages.mjs:1479-1485`），读者容易把它当权威身份。

### 修复优先级

**P1**（分层是这张表的主要用途）。

---

## 明细记录（detail）

### 旧版功能点

- 筛选：用户查询框、范围（全部/7/30/90）、排序（时间/tokens/requests）、重置（`pages.mjs:1486-1496`；`updateDetailFilters:518`、`resetDetailFilters:519`）。
- 按周期分组（`grp()` `dashboard.js:120`），组行可折叠（`toggleDetailPeriod:522`、`aria-expanded`、Enter/Space），**默认展开最新周期**（`renderDetail:564-627` 的 `detailInitialized`）。
- 组内成员按 `detailTokens` 降序，带 share% 占比。
- 分页 `DETAIL_PAGE_SIZE` + `setDetailPage:520`；`#detailHint`「N 个周期 · M 条用户记录」。
- 行点用户名下钻 `loadUserHours(periodKey, userKey)`（`dashboard.js:532-543`）→ `GET /api/user-hours?user&start&end&profile|protocol`；展示半小时 48 槽双轴图（柱请求 + 线总 Token 含缓存）+ `detailBreakdownHTML`（按模型/按方案请求 top8 横条，含「另有 N 项」，`dashboard.js:544-563`）。
- 超出保留期提示「小时数据仅保留近 7 天」。
- 周期 key 换算（`detailPeriodRange:525`：week→+6 天，month→-01~-31，year→全年）。

### 新版现状

`弱化` — 扁平表 + 简化下钻：

- `DetailWorkspace.vue:16-33`：`PAGE_SIZE=10`、排序仅 `time|total`、`detailRows` 直接平铺 date×user（`helpers.ts:740-762`）。
- 表 9 列：日期/用户/请求/输入/输出/缓存写入/缓存命中/合计/下钻（`DetailWorkspace.vue:112-175`）+ `Pagination`（`:171`）。
- 下钻 `getUserHours(user, date, date)`（`DetailWorkspace.vue:41-50`）——**不传 profile/protocol**；图 48 槽（`:52-101`）；按模型仅 requests+input+output（`:101-102`）、按方案仅 name+requests。
- 无周期分组/折叠、无查询框/范围/重置、无 share%、无 hint。

### 差距清单

1. [P1] 缺周期分组与组折叠（默认展开最新周期、`aria-expanded`、键盘 Enter/Space）（旧 `renderDetail:564-627`）。
2. [P1] 缺用户查询框 / 范围（全部/7/30/90）/ 排序 tokens|requests / 重置（`pages.mjs:1486-1496`、`dashboard.js:518-519`）。
3. [P2] 缺成员用量占比 share%。
4. [P2] 缺 `#detailHint`「N 个周期 · M 条用户记录」。
5. [P2] 分页缺「第 x/y 页 · 共 n 条」文案（只剩组件）。
6. [P1] 下钻未带 profile/protocol 过滤 → 与全局筛选不一致（旧 `loadUserHours:532-543`；新 `DetailWorkspace.vue:41-50`）。
7. [P1] 下钻拆解缺横条与「另有 N 项」，按模型/按方案信息量大幅下降（旧 `detailBreakdownHTML:544-563`）。
8. [P2] 下钻缺「小时数据仅保留近 7 天」明确文案（现为 `retentionStart` 弱提示）。
9. [P2] 缺组内成员 tokens 排序（现仅按日期或合计）。

### 修复优先级

**P1**（6 会让下钻数字与页面筛选口径打架，属正确性问题；1、2 是可用性主路径）。

---

## 方案中心（profiles）

### 旧版功能点

- 表 8 列：方案 / 入口 / 上游 / 今日请求 / 今日用量 / 使用状态 / 状态 / 操作（`pages.mjs:1497-1499`）。
- 方案名徽标：默认 / 默认组·序号 / Resp组·序号 / OpenAI / CP / TP / 高峰中或区间 / 默认配额倍率 `×N`(+N 自定义模型)（`renderProfilesPanel:671-690`）。
- 入口列：`restricted`（同组≥2）只显示 `/v1` 或 `/v1/responses` 并注「仅 xxx」，否则 `/suffix` + 默认入口标注。
- 上游列：去 `https://`，单行省略。
- 使用状态：使用中（+inflight）/ 休眠中（`title` 最后活跃）。
- 状态列：`rateLimit` → 「限额中 X恢复」+「手动」标 + 「设到期」可用；否则 `breakerState` CLOSED 正常 / HALF_OPEN 探测中 / 熔断 + `ceil(cooldown/1000)s后探测`。
- 操作列：导出（`openPlanExportModal:1368`）/ 分析（`pmRender:1518+` 模型分析弹窗）/ 设到期（`openRateLimitOverride:1387`）。
- 按协议插入分组行 `proto-row`「Anthropic · 入口 /v1 · N 个方案」。
- `#profileContext`「当前查看：X · 协议」。

### 新版现状

`缺失` 关键列：

- `ProfilesWorkspace.vue` 只有：方案请求堆叠柱 + 协议 seg 本地过滤（`:14-24`）+ 方案卡片（名称/suffix/徽标/合计Token/请求+成员/协议/份额）+ 「方案明细」表 11 列（方案/后缀/协议/计费类型/成员/请求/输入/输出/缓存写入/缓存命中/合计）。
- 无入口/上游/今日/使用状态/状态/操作六列，无 proto-row，无 `#profileContext`。
- 后端字段也不支持：
  - `profileSummaries`（`stats.go:861-874`）无 `breakerState/breakerCooldownRemaining/rateLimit/inDefaultGroup/groupOrder/inResponsesGroup/responsesGroupOrder/lastActive`；
  - `profiles` 段 `active` 与 `inflight` **硬编码** `false/0`（`stats.go:840-841`）；
  - 只有 `todayTokens/todayRequests` 可用（`stats.go:833-841`）。

### 差距清单

1. [P1] 缺「入口」列与 `restricted` 判定（同组≥2 时只显示 `/v1` 或 `/v1/responses`）（旧 `renderProfilesPanel:671-690`）。
2. [P2] 缺「上游」列。
3. [P1] 缺「今日请求 / 今日用量」列（Go 已提供，`stats.go:833-841`，纯前端可补）。
4. [P0] 缺「使用状态」列（active/inflight/lastActive）——Go 硬编码 `active:false`、`inflight:0`（`stats.go:840-841`），需后端先实现。
5. [P0] 缺「状态」列（限额中/熔断/探测中/冷却秒数）——Go `profileSummaries` 无 `breakerState/rateLimit` 字段（`stats.go:861-874`），需后端补。
6. [P0] 缺「操作」列（导出 / 分析 / 设到期）与三个弹窗接线；旧版这是方案中心唯一的操作入口（`dashboard.js:1368`、`dashboard.js:1387`、`dashboard.js:1518+`）。
7. [P1] 缺方案徽标体系（默认组·序号/Resp组·序号/OpenAI/CP/TP/高峰/默认倍率 `×N`）。
8. [P2] 缺按协议分组行 `proto-row`（现为顶部 seg 过滤，丢失「同屏对比」）。
9. [P2] 缺 `#profileContext`「当前查看：…」。
10. [P2] 卡片缺「今日用量」而表里有 11 列原始量，信息重复且无「今日」视角。

### 修复优先级

**P0**（4、5、6 是方案中心的核心用途——判断哪个方案在限额/熔断、并直接导出/分析；缺了整页退化成统计表，且 4、5 需后端字段）。

---

## 配额模型倍率（rates）

### 旧版功能点

- `renderRateList(hostId, ctxId, mode)`（`dashboard.js:336-384`）：按协议分组（anthropic/responses），组内**按方案聚合，一行一个方案**的表格。
- 每行：方案名（含 alias chips，`rateAliasChips:311`）、**当前倍率**（按此刻峰谷取值）、今日请求、每模型倍率（峰/谷）+ 「单独定价」tag + 「未配置点数倍率」tag（point 模式）。
- `ctx` pill：高峰/低谷时段、方案数、模型配置数；point 模式追加「点数倍率与配额模型倍率独立」。
- 倍率着色（`rateTone:329`）：>1 hot、<1 cool；数值统一 `toFixed(2)`（`rateNum:328`）。

### 新版现状

`弱化`：

- `RatesWorkspace.vue:18-31` 用 `modelBoard`；`:33-35` 排序；`:70-92` 方案卡片（配额倍率峰/谷、「模型倍率覆盖 N 个模型」、高峰/低谷 badge）；约 `:95-160` 「配额模型倍率」平表（模型/高峰倍率/低谷倍率/涉及方案）。
- 平表把多方案合并成「涉及方案」串（`adapters`/`flatProfileModels:37-60`），无法逐方案比对。
- Go `modelRateBoard` 本身按模型聚合（`stats.go:870-965`），不含 per-profile 行、不含 `todayRequests`。

### 差距清单

1. [P1] 缺「按协议 → 按方案」两级分组与「一行一方案」表（旧 `renderRateList:336-384`）。
2. [P1] 缺「当前倍率」列（按此刻峰谷），只剩峰/谷两列，需自己心算当前生效值。
3. [P1] 缺每模型「今日请求」（Go `modelRateBoard` 也不含，需后端补）。
4. [P2] 缺 alias chips、「单独定价」tag、「未配置点数倍率」tag（`rateAliasChips:311`）。
5. [P2] 缺顶部 ctx pill（坡谷时段 / 方案数 / 模型配置数）。
6. [P2] 倍率数值未统一 2 位小数与 hot/cool 着色（`rateNum:328`、`rateTone:329`）。

### 修复优先级

**P1**（1、2 决定这张表能不能用来核对「现在按几倍计费」）。

---

## 方案模型倍率（planrates）

### 旧版功能点

- 独立 tab（`pages.mjs:1500-1507`：`#planRateList` + `#planRateContext`），复用 `renderRateList(..., 'point')`（`renderPlanRateBoard` `dashboard.js:385`）。
- point 模式字段：`pointRate/pointPeak/pointOffPeak/pointConfigured` + 「方案系数 ×factor」+ 「未配置点数倍率」tag。
- 方案模型分析弹窗（`#planModelDlg` `pages.mjs:1598`；`pmRender` `dashboard.js:1518+`）：
  - 摘要句「计费占比最高的是 X，占…配额消耗的 P%（实际倍率 ×N）· 前两名合计 Q%」
  - `attribution < 0.999` 时橙色警告「模型明细仅覆盖 P% 的计权消耗（超出 400 天保留期部分无法归因）」
  - 4 卡：计权用量 / 实际 Token / 请求次数 / 活跃用户
  - 表：模型 / 计权Token / 计费占比 / 占比条 / 累计占比 / 实际倍率 / 请求 / 实际Token
  - 窗口 seg 7d/30d/month；尾注解释口径；由方案行「分析」按钮触发（`GET /api/plan-model-analysis?profile&window`）。

### 新版现状

`缺失` 核心数据源：

- `RatesWorkspace.vue:18` 读 `stats.profileRates`，但 **Go 从不返回该 section**——只存在于 `api/mock/data.ts:704,795` 与 `api/types.ts:208` → `:70` 的卡片、`:92` 的模型列表**恒为空态**「暂无配额倍率配置」。
- `:37-60` `flatProfileModels` 用 `modelBoard.profiles.join('、')` 充当「方案」名，属降级兜底。
- planrates 模式 = 方案选择 + 窗口 select（7d/30d/month）+ 内嵌平表（模型/请求/输入/输出/加权Token/成本/份额），无卡片、无弹窗。

### 差距清单

1. [P0] `profileRates` 数据源缺失导致方案倍率卡片恒空（`RatesWorkspace.vue:18,70,92`；Go 无此 section）→ 需 Go 补 `/api/stats?section=profileRates` 或前端改用 `modelRateBoard` 重建。
2. [P0] 缺点数倍率整套（`pointRate/pointPeak/pointOffPeak/pointConfigured`），旧版这一栏的标题就是「点数倍率」（`renderRateList:336-384`）。
3. [P1] 缺「方案系数 ×factor」标注。
4. [P1] 缺「当前倍率」与「今日请求」列。
5. [P1] 模型分析应是「方案行 → 分析」弹窗（按方案逐个看），现为页内下拉 + 平表，且无 4 卡与摘要句（旧 `pmRender dashboard.js:1518+`）。
6. [P1] 缺 `billShare / cumShare / effRate` 与占比条（`BillShare/CumShare/EffRate` 在 `types.ts` 有定义但页面未渲染）。
7. [P2] 缺 `attribution` 覆盖率警告与口径尾注。
8. [P2] 缺「前两名合计 Q%」等结论性文案。

### 修复优先级

**P0**（1、2：页面主数据源为空，等于方案模型倍率整页不可用）。

---

## 错误记录（errors）

### 旧版功能点

- 表 时间/用户/状态码/模型/路径/错误信息 + 分页（`pages.mjs:1508-1511`）。
- 点行展开完整错误（`toggleErrorRow:968`；`expandedErrors` Set 跨刷新/翻页保留），展开行显示「完整错误信息（N 字符 · 上限 2000，超出部分在入库前截断）」+「复制」按钮（`copyErrorText:969-973`）。
- 状态码着色：>=500 红 / >=400 橙。
- 页脚「第 x/y 页（共 n 条）· 点行展开完整错误」；`#errorCount` 显示条数；`#errorHint`「N 条错误」/「暂无错误」（`renderErrorsPanel:974-995`）。
- 清除：`confirm` + `POST /api/clear-errors`（带 `x-csrf-token`）+ toast，页码归 1（`dashboard.js` 清除逻辑）。
- 折叠区 `#errorSecIcon`（`toggleSec:997`）。

### 新版现状

`弱化`：

- `ErrorsWorkspace.vue:17-21` `PAGE_SIZE=20`，`statusFilter`/`userFilter` 本地过滤（旧版没有这两个筛选，属新增）。
- 表：时间/用户/状态码/模型/路径/错误/复制（`:23-56`），`copy` 拼 `[time] user code model path` + error（`:51-56`）。
- `Pagination`（`:134`）。
- 无行展开、无截断说明、无状态码着色、无页脚计数、无 `#errorHint`。
- Go `statsError`（`stats.go:69-77`）无 `truncated` 标志，截断上限说明只能前端写死。

### 差距清单

1. [P1] 缺行展开查看完整错误（现在错误列被截断后无法看到全文）（旧 `toggleErrorRow:968`）。
2. [P1] 缺「上限 2000 字符、超出在入库前截断」说明（`dashboard.js:968-973`；Go 无 `truncated` 字段，需按常量说明）。
3. [P2] 缺状态码着色（>=500 红 / >=400 橙）。
4. [P2] 缺页脚「第 x/y 页（共 n 条）· 点行展开完整错误」与表头 `(n)` / `#errorHint`。
5. [P2] 缺「最近 7 天 · 最多保留 200 条」的后端依据（需核 Go 错误保留策略，否则是自撰文案）。

### 修复优先级

**P1**（1、2：错误被截断且不能展开，等于只能看到问题的一半）。

---

## 产出质量（production）

### 旧版功能点

- 范围 today/7d/30d（`pages.mjs:1512-1524`）；`#prodReportLink` 下载报告（`/api/production/report?range=7d`）。
- 三个请求并行且**都带 range**（`loadProduction` `dashboard.js:1113-1151`）。
- `#prodSummary`「净产出 N 行 · M 人有工具活动」。
- 表格列：成员 / 净产出 / 文件 / 失败率 / 重写率 / 验证密度 / token per line / 告警；三色阈值（失败率 >=30 橙 <10 绿；重写率 >=80 橙 <30 绿；验证密度 ==0 橙、0.1-0.8 绿）。
- 行点击下钻 `loadProdDetail`（`dashboard.js:1152-1180`）：120px 日净产出折线 + 文件 Top（路径只取末两段、`title` 全路径、`+la/-ld`）+ 语言 chips + 工具 chips（`file_edits=0` 灰字，`title` 调用/编辑次数）+ 零产出引导「有 N 次工具调用但无文件编辑…`config.productionTracking.fileTools` 扩展」。
- `#prodZero`：零产出用户 chip 列表；`#projTable` 项目/成员/文件/净产出（带占比 bar）；`#prodAlertTable` 时间/成员/类型/说明（`seen` 行置灰），`markProdAlerts` 一次 `POST {id:0}` 全部已读（`dashboard.js:1181-1188`）。
- `#prodIdleBadge` 侧栏 tab 未读 `idle_burn` 角标（`updateProdIdleBadge:1189-1200`）。
- `#prodMetricHelp` 折叠「指标口径」（`pages.mjs:1516-1523`）。

### 新版现状

`差异 + 弱化`，有一处**行为错误**：

- `ProductionWorkspace.vue:29` range 仅 `7d|30d`（无 today）。
- `:31-48` 三个 query：summary 30s / projects 60s / alerts 30s，**projects 与 alerts 不传 range，queryKey 也不含 range** → 切 30d 不生效。
- `:156-165` `markSeen(all)`：`targets = all ? alerts : unseen`，**for 循环逐条 POST**；单条「已读」按钮也调 `markSeen(false)` → 会标记全部未读（`:321` 是「全部已读」）。
- 表列 用户/净增行数/文件数/失败率/返工率/验证密度/Token 行/告警：仅 `fail_rate>0.2` 一处着色。
- 零产出是脚注文本；项目表 项目/用户/文件/新增/删除（无净产出占比 bar）；告警是卡片列表；下钻弹窗只有语言/工具/最近文件。
- 新增「产出设置」弹窗（含 `pruneProduction`），旧版在设置页，属形态差异。

### 差距清单

1. [P0] 切换 range 不作用于项目与告警（`ProductionWorkspace.vue:31-48`；Go 侧 `production_routes.go:117,146` 本支持 `?range=`）。
2. [P0] 单条「已读」会标记全部未读（`:156-165` + `:321`），且「全部已读」发出 N 次请求 → 改为一次 `{id:0}` 或按 id 精确标记。
3. [P1] 缺 today 范围（旧 `pages.mjs:1512-1524`）。
4. [P1] 缺三色阈值着色（失败率/重写率/验证密度），现在只有一个橙色条件。
5. [P1] 零产出用户应为 chip 列表 `#prodZero`，便于点选与复制。
6. [P2] 项目表缺净产出占比 bar。
7. [P1] 下钻缺 120px 日净产出折线、缺「有 N 次工具调用但无文件编辑」引导、文件路径未做末两段省略（`loadProdDetail:1152-1180`）。
8. [P2] 告警应为表格（时间/成员/类型/说明），现为卡片列表。
9. [P2] 缺侧栏 tab 未读角标联动（`updateProdIdleBadge:1189-1200`）。

### 修复优先级

**P0**（1、2 会给出错误数据/错误副作用；单条已读误标全部是数据污染）。

---

## 会话使用情况（sessions）

### 旧版功能点

- 范围选择 `#sessRangeSel`（`pages.mjs:1533-1542`）。
- **总结句**（`loadSessions:1243-1328`）：摊开「合计 N 个会话（真人 X + 自动化 Y，真人碎片 Z）/ M 轮 · 缓存率 · 单轮新增 · 总档位」，并带 `title` 公式说明。
- **两张表**：
  - 用户聚合表：成员 / 会话 / 轮数 / Token / 缓存率 / 单轮新增 / 失败率 / 碎片 / 分档；行点击 `drillSess`（`dashboard.js:1233`）下钻，选中行底色；`clearSessDrill:1234` 清除。
  - 会话流水：成员 / 客户端(`clientLabel`) / 项目（跨 N 项目 chip；无产出显示「无代码产出」）/ 会话（title 或截断 session）/ 时段 `bjClock` 起→止 / 轮数（仅工具数据显示，否则「—」）/ Token / 缓存率 / 单轮新增 / 工具调用（失败数红字）/ 文件 / 净产出 / 失败率 / 分档 pill + 自动化、碎片 chip。
- 自动化账号默认折叠（`toggleSessAuto:1237`，`sess-auto-bar`「▸ 自动化账号 N 个… 点击展开」）。
- 阈值着色：`sessRatio:1229`（缓存率 .9/.8）、`sessPerTurn:1230`（3000/8000）、`sessFail:1231`（10%/30%）；`sessGrade:1228` 用服务端 `grade/gradeLabel`。
- `sessNote` 追加披露：「另有 N 次请求没有会话标识…」「会话流水只显示最近 N 条，缩小时间范围可看到更早的会话」。
- 分档、碎片、失败率、自动化全部来自服务端字段。

### 新版现状

`缺失` 大半，且后端字段不支持：

- `SessionsWorkspace.vue:11` 声明 `props{refreshTick,user}` 但 refreshTick 未进 queryKey（`:17`）；`range` 仅 week/7d/30d（`:14`）；`getSessions(range,user)` **不传 limit**（`:16-21`）。
- 单表 10 列：最近活跃/用户/客户端/请求/输入/输出/缓存读取/缓存命中率/每轮新输入/合计（`:30-88`），合计 = input+output（非 total）。
- 脚注写阈值公式 + `data.note`；无总结句/聚合表/下钻/折叠/分档/项目/工具/文件/净产出/失败率/碎片。
- Go 侧：`sessionItem`（`misc_routes.go:268-286`）**无** project/tool_calls/files/net_lines/grade/fragments/errors/automation；payload（`:419-455`）无 `users[]/sessions[]` 双表、无 attributed/unattributed；`limit` 默认 100（`:303` `miscLimit`）。

### 差距清单

1. [P0] 缺总结句（真人/自动化/碎片拆分 + 公式 tooltip）——需 Go 补 `summary.human/automation/fragments`（旧 `loadSessions:1243-1328`）。
2. [P0] 缺用户聚合表与行下钻（`drillSess:1233`、`clearSessDrill:1234`），无法从「哪个用户」下到「哪些会话」。
3. [P0] 会话流水缺 项目 / 会话名 / 工具调用（含失败数）/ 文件 / 净产出 / 失败率 / 碎片 / 分档 八列——`sessionItem` 无对应字段（`misc_routes.go:268-286`），需后端扩展。
4. [P1] 缺分档 pill（`sessGrade:1228` 用服务端 `grade/gradeLabel`）。
5. [P1] 缺自动化账号默认折叠（`toggleSessAuto:1237`）。
6. [P1] 缺未归属披露「另有 N 次请求没有会话标识」（`sessNote`）。
7. [P1] 缺 truncated/总条数提示（Go 默认 `limit=100`，超限静默截断，`misc_routes.go:303`）。
8. [P2] 缺客户端 label 语义（`clientLabel`）与时段「起→止」。
9. [P2] 「合计」定义为 input+output，与全站「含缓存」口径不同且无标注。
10. [P2] 缺分页（现在一次渲染 100 行）。

### 修复优先级

**P0**（1-3 是本工作区的全部价值；需后端先扩展 `sessionItem` 与 `summary`）。

---

## 等值成本（costs）

### 旧版功能点

- 时间范围 `#costRangeSel`（`pages.mjs:1525-1532`），`loadCosts` 传 range（`dashboard.js:1201-1227`）。
- `#costPeakBadge`：任一方案 `inPeakNow` → pill-warn「高峰生效中: A、B」，否则 pill-ok「低谷时段」。
- `#costSummary`「合计 $X」。
- 表：成员 / 方案 / 模型成本 / 缓存成本 / 合计。
- `#unpricedNote`：未定价模型 chips +「(在设置页补充)」。

### 新版现状

`弱化`：

- `CostsWorkspace.vue:11-27` `getProductionCosts()` **不传 range**、60s 轮询。
- 4 卡：模型调用成本 / 缓存成本 / 合计成本 / 当前高峰方案（`peakProfiles = peak.profiles.filter(inPeakNow)`）。
- 表：用户 / 模型成本 / 缓存成本 / 合计 / 占比（`:11-27` 取 `unpriced` 渲染一行文字）。
- Go `CostRow`（`costs.go:26-43`）无 `profile` 字段 → 「方案」列缺失有后端原因。

### 差距清单

1. [P1] 无时间范围选择（旧 `#costRangeSel`；`loadCosts:1201-1227` 传 range；Go `production_routes.go:188` 支持 `?range=`）。
2. [P1] 缺「方案」列（`costs.go:26-43` 无 profile，需后端按 profile 聚合）。
3. [P2] 缺「高峰生效中: A、B」列举 pill（现只在卡片显示第一个方案名）。
4. [P2] `unpriced` 退化为一行文字，缺 chips + 「(在设置页补充)」链接。
5. [P2] 缺「合计 $X」汇总行（旧 `#costSummary`）。

### 修复优先级

**P1**（1、2：没有时间范围与方案维度，成本表无法用于对账）。

---

## 代码评审（review）

### 旧版功能点

（`public/assets/code-review.js`）

- 状态行 `#crStatusLine`「仓库 N · 队列 N · 运行中 N」（`loadCodeReview:113`）；未启用显示引导卡；引擎缺失显示安装命令。
- 引擎条 `crEngineStrip:140`：ocr 版本、git 版本、工作区大小（`fmtMB`）。
- 手动范围补评 `crManualBox:150`：from/to 提交 + `startReviewRange:577`（不推进游标）。
- 工具栏 `renderCodeReview:165`：仓库 select + **分支 select**（`crLoadBranches:533`、`crOnRepoChange:559`）+ 开始评审（`startReviewRun:564`）+ 提示「首次回溯最近 N 个提交、之后增量、只评已推送」。
- 运行列表工具栏 `crRunsToolbar:211`：搜索（仓库/结论/错误）+ 状态过滤；分页 15 条/页（`dlgPager`）。
- 运行行 `crRunRow:219`：#id、repo_name、状态 pill、已解决/未解决 pill、trigger 徽标、「N 条不处理」「丢弃 N 条（缺取证推理）」、范围文本 `crRangeText`、提交数、文件「已评/选取」+「覆盖不全，详见详情」、意见数、token、耗时、note/error、前 3 个文件名 chip + `+N`；取消/删除按状态互斥（`cancelReviewRun:597`、`deleteReviewRun:606`）。
- 详情 `openReviewRun:369`：事实表 `crFact`（结论/评审范围/覆盖率/自动续评/范围来源/覆盖提交/提交人/模型/评审标准/丢弃意见/引擎动作/token（网关计 vs 引擎自报）/耗时）；覆盖不全降级横幅（选取/已评/未评 + budgetNotice + ocrVersion + terminal_state + 未评文件清单样例）；`warnings_json` 语义化（`crWarnText`）；提交清单 details（sha/subject/author/at）；选取文件清单；0 意见时区分「未评完，结论不完整」与「无意见」绿勾；意见搜索 + 分页 20。
- 「不处理」`crDismissAsk:310`（理由必填 ≤500）+ 撤销。
- 意见渲染 `crDetailRender:326`：path:line、content、`existing_code/suggestion_code/thinking` details、不处理理由与操作人。
- 详情工具 `crDetailTools:362`：导出报告（`#crDetailExport` → `GET /api/code-review/report?id=`）、发送给负责人（`crDetailNotify:642`）、标记已解决（`crDetailResolve:624`，文字随状态切换，仅 `comments_count>0` 时可见）。

### 新版现状

`缺失` 详情与操作层：

- `ReviewWorkspace.vue:130-155` 4 卡（评审状态/运行中/排队中/待解决意见）；「待解决意见」读 `status.pendingComments`，Go **不返回**（`review_routes.go:192-210`）→ 恒 0。
- `:168-186` 工具栏仅 仓库 select + 开始评审 + 刷新；**无分支 select、无按范围补评、无搜索/状态过滤**。
- `:190-240` 运行表 50 条（无分页）：仓库/分支/状态/意见/触发/时间/耗时/操作（报告/取消/通知/删除）。
- `:258-300` 报告弹窗只有意见卡（severity、path:line、body、已解决切换 `toggleComment:126-133`）。
- Go 侧其实**字段齐全**（`review_dto.go:73-128` 的 `runView` 有 coverage/coverageIncomplete/commits/committedFiles/filesReviewed/commentsCount/dismissedCount/droppedComments/token/attributed*/resolved 等，`review_routes.go:56-57` 有 `report/{id}` 与 `report`），属前端未接。

### 差距清单

1. [P0] 缺分支下拉与仓库切换重载（`crLoadBranches:533`、`crOnRepoChange:559`），只能评审默认分支。
2. [P0] 缺「按范围补评」from/to（`crManualBox:150`、`startReviewRange:577`）——回溯历史提交的唯一入口。
3. [P1] 缺运行列表搜索/状态过滤/分页（`crRunsToolbar:211`、15 条/页）。
4. [P1] 缺行级结论字段：已解决/未解决 pill、「N 条不处理」、「丢弃 N 条」、范围文本、提交数、文件「已评/选取」+「覆盖不全」标、token（网关 vs 引擎）——`runView` 已有，纯前端可补（`review_dto.go:73-128`）。
5. [P0] 缺详情事实表（结论/范围/覆盖率/提交人/模型/标准/丢弃/引擎/token/耗时）（旧 `openReviewRun:369`、`crDetailStaticBox:349`）。
6. [P0] 缺覆盖率降级横幅与未评文件清单（旧 `369` 内降级块）——直接决定「这次评审结论能不能信」。
7. [P1] 缺提交清单（sha/subject/author/at）与选取文件清单。
8. [P0] 缺导出报告 / 发送给负责人 / 整体标记已解决（`crDetailExport`、`crDetailNotify:642`、`crDetailResolve:624`）；现仅逐条意见切换已解决。
9. [P1] 缺「不处理」标记与理由（`crDismissAsk:310`）。
10. [P1] 「待解决意见」卡恒 0（`review_routes.go:192-210` 无 `pendingComments`），需后端补或改为统计运行结果。
11. [P2] 缺引擎/自检信息（ocr/git 版本、工作区大小、预算 `todayTokens/dailyTokenBudget`）与未启用引导（`crEngineStrip:140`、`loadCodeReview:113`；Go `probe` 字段已有）。

### 修复优先级

**P0**（1、2、5、6、8：评审的「补评 + 结论可信度 + 交付动作」三件事全部缺失，页面目前只能看意见列表）。

---

## 汇总表

| #   | 工作区       | key         | 新版现状 | 缺口数  | P0     | P1     | P2     | 最高优先级 |
| --- | ------------ | ----------- | -------- | ------- | ------ | ------ | ------ | ---------- |
| 1   | 数据总览     | overview    | 弱化     | 7       | 0      | 3      | 4      | P1         |
| 2   | 并发监控     | concurrency | 弱化     | 9       | 2      | 3      | 4      | **P0**     |
| 3   | 上游额度     | upstream    | 弱化     | 9       | 0      | 7      | 2      | P1         |
| 4   | 用户用量     | users       | 弱化     | 8       | 0      | 4      | 4      | P1         |
| 5   | 点数余额     | points      | 弱化     | 8       | 2      | 2      | 4      | **P0**     |
| 6   | 客户端用量   | clients     | 弱化     | 5       | 0      | 2      | 3      | P1         |
| 7   | 明细记录     | detail      | 弱化     | 9       | 0      | 4      | 5      | P1         |
| 8   | 方案中心     | profiles    | 缺失     | 10      | 3      | 3      | 4      | **P0**     |
| 9   | 配额模型倍率 | rates       | 弱化     | 6       | 0      | 3      | 3      | P1         |
| 10  | 方案模型倍率 | planrates   | 缺失     | 8       | 2      | 4      | 2      | **P0**     |
| 11  | 错误记录     | errors      | 弱化     | 5       | 0      | 2      | 3      | P1         |
| 12  | 产出质量     | production  | 差异     | 9       | 2      | 4      | 3      | **P0**     |
| 13  | 会话使用情况 | sessions    | 缺失     | 10      | 3      | 4      | 3      | **P0**     |
| 14  | 等值成本     | costs       | 弱化     | 5       | 0      | 2      | 3      | P1         |
| 15  | 代码评审     | review      | 缺失     | 11      | 5      | 5      | 1      | **P0**     |
| —   | **合计**     | —           | —        | **119** | **19** | **52** | **48** | —          |

### 跨区共性问题（建议单独排期，一次修完）

1. **全局「刷新」不生效**：`DashboardView.vue:399-409` 传了 `refreshTick`，但 `ConcurrencyWorkspace.vue:20`、`CostsWorkspace.vue:15`、`SessionsWorkspace.vue:17`、`ReviewWorkspace.vue:42-45` 的 queryKey 都不含它 → 只有 8 个 STATS 工作区能刷。
2. **range 未贯穿**：`ProductionWorkspace.vue:31-48`（projects/alerts 无 range）、`CostsWorkspace.vue:11-27`（无 range 参数），而 Go 侧 `production_routes.go:56-58,117,146,188` 全部支持 `?range=`。
3. **适配层丢字段**：`adapters.ts:344-388`（upstream 丢 voucher/plan/stale/warnings）、`:281-307`（sessions 丢 summary/users/truncated）、`:263`（`usedExact` 恒 0）。
4. **后端字段缺失（需 Go 先做）**：`stats.go:840-841`（active/inflight 硬编码）、`stats.go:861-874`（无 breaker/rateLimit）、`stats.go:870-965`（modelRateBoard 无 todayRequests）、`misc_routes.go:268-286`（sessionItem 无 project/tools/files/grade/fragments）、`review_routes.go:192-210`（无 pendingComments）、`costs.go:26-43`（CostRow 无 profile）、`points.go:109-130`（无 preferred）。
5. **口径/文案自撰**：`ConcurrencyWorkspace.vue:143-145`（秒级 5 秒）、`ErrorsWorkspace.vue`（最近 7 天/200 条保留）需与后端常量对齐，否则属误导。
