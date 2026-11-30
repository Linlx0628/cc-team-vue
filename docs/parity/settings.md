# 设置页对齐审计

审计对象：旧版 `token-monitor`（功能唯一规格）↔ 新版 `cc-team-vue`（前端）+ `cc-team-go/internal/admin`（后端）。
方法：旧版 DOM 逐字段（`token-monitor/lib/pages.mjs`）+ 旧版事件/校验/提示（`token-monitor/public/assets/settings.js`）→ 对照 `cc-team-vue/src/views/settings/views/*.vue`、`cc-team-vue/src/api/endpoints.ts`、`cc-team-vue/src/api/adapters.ts` → 核对 Go 处理器（`cc-team-go/internal/admin/*.go`）的真实入参/出参。

判定档位：

- **OK**：字段、请求、校验、反馈都在，且与后端真正匹配。
- **弱化**：功能在，但少了校验/说明/联动/批量/分页等旧版能力。
- **缺失**：旧版有入口，新版完全没有（或已封装接口但无 UI）。
- **差异**：语义/文案/形状与旧版不同，可能造成误用或直接报错。

统计：**51 项缺口**（P0 14 / P1 16 / P2 21）。

---

## 方案配置（profiles）

### 旧版功能点

1. 方案列表按协议两个 tab 分栏（`token-monitor/lib/pages.mjs:192-195`），每张卡片可点切换（`settings.js:180 switchToProfile`）。
2. 默认方案组（failover 链）在侧栏可直接编辑：成员 ↑↓ / 移出 / 「＋ 加入」pop / `restrictGroupSuffix` 复选框（`lib/pages.mjs:206-219`、`settings.js:1679-1704`）；调度生效时侧栏降级为只读提示 `#schedDockHint-*`（`settings.js:2256-2279`）。
3. 新建方案弹窗：**粘贴方案分享码自动填表**（`#profileCodePaste` + `applyProfileCode`，`lib/pages.mjs:1267-1304`、`settings.js:1644`），字段含名称/后缀/协议/上游/Responses 端点（仅 responses）/所属额度池（空=新建同名池）。
4. 方案表单字段全量（`lib/pages.mjs:265-482`）：上游地址、URL 后缀（联动接入地址预览 `#accessUrlPreview`）、Responses 出站端点、模型别名表（含**快捷添加 jx-fable/jx-opus/jx-haiku/jx-sonnet**、上下文长度下拉 `CW_OPTIONS`、多模态勾选）、**高峰期别名覆盖表 `#peakRows`**、允许模型只读汇总 `#allowedTags`（由别名自动去重）、图片桥辅助模型 + 「清空转述缓存」、计费类型、`pointsEligible`、**`allowDirectConnect`**、方案真实 Key 成员表、**方案点数上限（本方案总上限 + 逐成员上限）**、额度池 + 池摘要、峰谷配额倍率 + `cacheReadQuotaRate`、按模型配额倍率（含「全部模型铺开」`fillAllRateRows`）、点数倍率三件套、点数标签（最多 3）、按模型点数倍率（`fillAllPointRateRows`）、高峰时段行编辑 + 「当前是否高峰」状态。
5. 方案代码导出弹窗（`#codeModal`，`settings.js:1628`）/ 克隆 / 重命名 / 删除 / 设为默认入口 / 测试连通性（`settings.js:1557-1617`）。
6. 保存后刷新全局 `SETTINGS` 状态并提示（`settings.js:1449-1520`）。

### 新版现状

- **OK**：基础信息（名称/后缀/协议/计费类型/上游/Responses 端点/额度池/默认上下文窗口/图片桥模型/`pointsEligible`）在 `ProfileFormView.vue:22-92`；别名表 `:95-123`；峰谷倍率 + 按模型配额倍率 `:143-202`；点数倍率 + 标签 + 按模型点数倍率 `:205-270`；成员/真实 Key 表 `:273-307`；保存/保存并设为默认/测试/克隆/重命名/删除/导出 `:309-321`、`:549-640`。
- **差异（P0）**：成员与真实 Key 表**只渲染不提交**——`buildProfile()`（`:508-547`）不产出 `users`，`profileSavePayload()`（`cc-team-vue/src/api/settings-model.ts:205-237`）也不含 `users`，保存时 `saveProfile({...profileSavePayload(profile), profile: profile.name})`（`ProfileFormView.vue:564`）→ 用户改完方案成员点保存，界面上「成功」，实际全部丢弃。后端 `cc-team-go/internal/admin/profiles.go:85-87` 有 `if p.Users == nil && existing != nil { p.Users = existing.Users }` 兜底，所以不会报错、只会静默不回写。
- **缺失（P0）**：默认方案组（failover 顺序）**只能看不能改**。侧栏 `SettingsView.vue:41-46` 是只读 `<ol>`，`saveDefaultGroup/currentDefaultGroupFromDom/add-remove-move`（`settings.js:1679-1704`）全部没有；`setDefaultProfileGroup` 已封装（`endpoints.ts:479-484`）但无任何视图调用 → 顺序无法调整、无法移出成员、无法加入成员。
- **缺失（P0）**：**全局配置整块没有入口**。旧版 `#globalForm`（`lib/pages.mjs:495-580`）含超时/流式超时/重试/重试延迟/可重试状态码/熔断阈值与冷却/并发上限/每分钟限流/图片桥全局方案/自动配额 7 项/签到 4 项/加量申请周上限；新版导航只有 12 项（`cc-team-vue/src/views/settings/helpers.ts:40-53`），无「全局配置」。`CostsWorkspace.vue:89` 甚至还在提示用户「在『设置 → 产出与成本』配置 costRates」——该页面不存在（悬空引用）。
- **缺失（P1）**：高峰期别名覆盖表（`lib/pages.mjs:298-303`，后端 `config.Profile.PeakModelAliases` 支持，`cc-team-go/internal/config/config.go:185-222`）——新版 `emptyProfile()` 里 `peakModelAliases: {}` 写死（`ProfileFormView.vue:411`），无任何编辑 UI。
- **缺失（P1）**：方案点数上限（本方案总上限 + 逐成员上限，`lib/pages.mjs:365-382`）。新版把「方案点数上限」搬到点数预算页，但只保留总量、**逐成员上限恒被写成 `users: {}`**（`PointBudgetsView.vue:110-146`），且该保存请求本身必失败（见「点数预算」节）。
- **差异（P1）**：`allowDirectConnect`（旧版 `lib/pages.mjs:344-348`，勾选/回填在 `settings.js:1497-1498`）在新版表单和后端 `config.Profile`（`config.go:185-222`）**都不存在**——旧版方案级的「允许直连」能力整体丢失，需确认是否被 `superUser`（全局用户级）取代。
- **弱化（P2）**：别名表没有快捷添加按钮、没有 `CW_OPTIONS` 上下文长度下拉（改成裸 number 输入）、没有「允许模型」独立只读区（只在 `:124` 拼一行文本）；`quota rate` 与 `point rate` 都没有「按全部模型铺开」；高峰时段用两个 `type=text` 输入（`:127-141`）而非 时/分 下拉，且无「当前是否高峰」状态提示。
- **弱化（P2）**：导入方案改为「粘贴分享码」`SettingsView.vue:126-160`（可接受），但**没有方案代码导出弹窗**（`settings.js:1628`），只有 `exportProfile()` 直接复制（`ProfileFormView.vue:630-640`），失败只 toast，无「代码含真实 Key」之类警示。
- **差异（P2）**：`toolPatternCompat`（旧版引擎 auto 探测，`token-monitor/lib/tool-pattern-compat.mjs:101-225`；Go `config.Profile.ToolPatternCompat`）在新版类型里存在（`cc-team-vue/src/api/types.ts:631`）但表单无字段、`profileSavePayload` 不提交 → 无法关闭/固定该模式。

### 差距清单

1. `ProfileFormView.buildProfile()` 补 `users`（`membersToProfileUsers` 已在 `settings-model.ts:122-133` 写好），或改用 `/api/global-user/save` 的 `profileUsers` 通道；保存后 `invalidate` 并回读校验（`ProfileFormView.vue:508-577`）。
2. 侧栏默认方案组补「↑ ↓ 移出 ＋加入」并调 `setDefaultProfileGroup`（`SettingsView.vue:41-58`）。
3. 新增「全局配置」视图，恢复 `lib/pages.mjs:495-580` 全部 24 个字段（走 `POST /api/settings-save`）。
4. 方案表单补高峰期别名覆盖表（写 `peakModelAliases`）。
5. 方案点数上限恢复「逐成员」维度，并与点数预算页共用一套保存流程。
6. 明确 `allowDirectConnect` 的去留：要恢复就在 Go `config.Profile` 加字段 + 代理判定；否则在旧版功能清单里标注废弃。
7. 别名表恢复快捷别名 + 上下文下拉 + 倍率「铺开」。

### 修复优先级

P0：1、2、3；P1：4、5、6；P2：7 及其余弱化项。

---

## 额度池（quota-pools）

### 旧版功能点

1. 池列表卡片：显示名（可改 `renamePoolLabel`，`settings.js:466`）、池 key、**「N 个方案共用」徽章**、池级每日限额输入 `[data-poollimit]`、空池可删除（`lib/pages.mjs:686-742`、`settings.js:445-518`）。
2. 成员表：虚拟 Key / 成员名 / 每人每日配额 `[data-pool][data-user]` / 操作；**点数模式下每人配额 disabled 并提示「点数模式下不生效」**；每行可开「今日临时额度」弹窗（`openQuotaOpFromPool`，`settings.js:491`）。
3. 临时额度弹窗（`lib/pages.mjs:1245-1266`、`settings.js:1909-1978`）：显示基础每日配额（个人/池级、是否计权口径）、快捷加量 10万/50万/100万、**设置临时加量（仅当日）**、**重置今日用量**、**撤销今日手工操作**；基础配额为 0 时按钮 disabled 并说明原因。
4. 新建池：输入名 → 创建（`settings.js:496-517`），池名与服务端校验/冲突提示。
5. 保存整池：`savePoolQuota`（`settings.js:445-464`）提交 `{pool,dailyTokenLimit,users}`。

### 新版现状

- **OK**：卡片结构、显示名、池级限额、成员表、加入/移出成员、新建（`QuotaPoolsView.vue:27-83`）；保存 `saveQuotaPool({pool,label,dailyTokenLimit,users})`（`:133-146`）与 Go `handleQuotaPoolSave`（`cc-team-go/internal/admin/quota_pools.go:115-180`，要求池已存在、label ≤40、成员必须存在）匹配；删除见 `handleQuotaPoolDelete:253-280`（被方案引用会 400 并列出方案）。
- **缺失（P0）**：**临时额度（加量/重置/清除）整块没有 UI**。`saveQuotaDailyOp` 已封装（`endpoints.ts:584-586`），Go `handleQuotaDailyOp`（`quota_pools.go:283-395`）实现完整（bonus/reset/clear，池不限量时拒绝加量并给出明确错误），但没有任何视图调用 → 管理员无法给某人当天加额度，这是运营高频动作。
- **差异（P0）**：每人每日配额**在点数模式下没有禁用/提示**。旧版明确 disabled + 「点数模式下不生效」（`lib/pages.mjs:711-728`）；新版无条件可编辑，管理员会以为生效。
- **差异（P1）**：池卡片上的「N 个方案共用」恒为 0。`adapters.ts:196-206` 组装 `quotaPools` 时不填 `profiles`，而视图 `QuotaPoolsView.vue:16` 读 `pool.profiles?.length ?? 0`；Go 的 `quotaPoolView`（`quota_pools.go:37-52`）其实返回了 `profiles`。
- **弱化（P2）**：新建池用 `window.prompt`（`:148-159`），`name` 与 `label` 都取用户输入，且无池名正则提示（Go 侧 `^[A-Za-z0-9][A-Za-z0-9._-]{0,39}$`，`quota_pools.go:15`），失败只弹原始错误；改名合并进 label 输入，没有独立「重命名」按钮（旧版 `renamePoolLabel`）。

### 差距清单

1. 池卡片成员行加「临时额度」按钮 → 弹窗（加量/重置/清除），调 `saveQuotaDailyOp`。
2. 点数模式（`pointSettings` 已启用或方案 `pointsEligible`）时禁用每人配额并挂提示。
3. `adaptAdminSettings` 补 `quotaPools[*].profiles`（`adapters.ts:196-206`）。
4. 新建池改用对话框：池名 + 显示名分开，前端预校验正则。

### 修复优先级

P0：1、2；P1：3；P2：4。

---

## 点数预算（point-budgets）

### 旧版功能点

1. 全局开关「允许成员自选**首选方案**」+ 刷新 + 全局缓存读/写系数 + 保存（`lib/pages.mjs:744-770`、`settings.js:1059-1085`）。
2. 主表 13 列（`lib/pages.mjs:770-790`）：勾选 / 成员 / 虚拟 Key / 启用 / 预算点数 / **用户系数** / 周期 / **本期已用** / **剩余** / **近 30 天用量** / **建议预算**（可一键采纳 `pbAdoptSuggested`）/ **首选方案** / 操作。
3. 批量条：批量预算 + 周期 + 启用 + 「应用到选中」`savePointBudgetBulk`（`settings.js:1023-1057`）+ 「保存全部修改」`saveAllPointBudgets`（`:990`）。
4. 发放点数：`pbGrantPoints`（`settings.js:935-949`，点数 + 到期日 + 备注）；**发放记录列表 + 撤销**（`getPointGrants`/`revoke`）；重置本期已用 `pbResetUsed`（`:951-989`，按周期边界写 reset 基线）。
5. 方案点数上限集中区：批量总上限（点数/周期/起始日/启用 + 「应用到所有方案」`pbFillAllProfileTotals`）、方案表（总量）、**按成员批量**（选成员 → 点数/周期/起始日 + `pbFillAllProfileUserLimits` + 执行）、成员上限表；保存 `saveProfilePointLimits`（`settings.js:816-845`）。
6. 保存后同步方案设置页并提示（`settings.js:836-844`）。

### 新版现状

- **OK**：全局设置四项（`PointBudgetsView.vue:16-45`，`:268-277`）；成员预算行编辑（启用/预算点数/周期/起始日/计费系数/备注，`:54-104`，`:279-295`）；发放（成员/点数/到期日/备注，默认 +30 天，`:148-169`、`:323-343`）；重置本期用量（`:345-356`）。单条保存 `{key,...budget}` 与 Go `handlePointBudgetSave`（`cc-team-go/internal/admin/points.go:237-274` 读 `user|userKey|key`）匹配。
- **差异（P0）**：**方案点数上限一保存就 400**。前端 `saveProfilePointLimits(profiles)` → `POST /api/profile-point-limits/save {profiles}`（`endpoints.ts:215-217`，视图 `PointBudgetsView.vue:297-321`），Go `handleProfilePointLimitsSave` 只认 `limits` / `profilePointLimits`，否则 `400 "limits is required"`（`points.go:369-380`）。旧版发的也是 `{profiles}`（`settings.js:834`），即**该接口与两代前端都不兼容**，属后端接口契约漂移。
- **差异（P1）**：批量预算接口同样对不上。`bulkPointBudget(keys,...)` 发 `{keys,...}`（`endpoints.ts:204-209`），Go `handlePointBudgetBulk` 只认 `users` 数组（`points.go:277-291`，旧版也发 `keys`，`settings.js:1046`）。目前视图未调用，但一旦恢复批量就必 400。
- **缺失（P0）**：**方案逐成员上限没有 UI**，且现有保存把 `users` 写成 `{}`（`PointBudgetsView.vue:110-146` 构造 `{enabled,total:{...},users:{}}`）→ 即使把接口字段修好，也会**清空**旧版设置过的逐成员上限（数据丢失风险）。
- **缺失（P1）**：批量设置（`savePointBudgetBulk` / `pbFillAllProfileTotals` / `pbFillAllProfileUserLimits` / `saveAllPointBudgets`）全部没有；主表缺「用户系数 / 本期已用 / 剩余 / 近 30 天用量 / 建议预算 / 首选方案」列（`PointBudgetsView` 只显示预算与实际值，无建议）。
- **缺失（P1）**：**发放记录与撤销**没有入口：`getPointGrants`（`endpoints.ts:242-246`）、`revokePointsGrant`（`:228-230`）已封装，Go 侧 `handlePointBudgetGrantRevoke`（`points.go:492-513`）实现，但无 UI → 发错点数无法撤回。
- **差异（P2）**：全局开关文案与语义变了——旧版是「允许成员自选**首选方案**」（`lib/pages.mjs:750`），新文案「允许成员自选点数周期」（`PointBudgetsView.vue:45`），而 Go `PointSettings.AllowSelfSelect`（`config.go:452-457`）的语义需与旧版一致，否则成员看不到首选方案切换。
- **差异（P2）**：发放时 `expiresAt` 为空则前端**默认 +30 天**（`:323-343`），后端要求必填且 `startsAt <= expiresAt`（`points.go:433-489`）；旧版并未强制 30 天，属隐式策略变更。

### 差距清单

1. 修 `saveProfilePointLimits` 请求体为 `{limits:{...}}`（或后端同时接受 `profiles`），并补视图内 `users` 的读写，避免覆盖清空。
2. 修 `bulkPointBudget` 为 `{users:[...]}`，并恢复批量条与两个「铺开」按钮。
3. 成员行加「发放记录 / 撤销」（`getPointGrants` + `revokePointsGrant`）。
4. 主表补用户系数、本期已用、剩余、近 30 天、建议预算（含一键采纳）、首选方案列。
5. 校正全局开关文案与后端语义；发放到期日默认值与旧版对齐或明确提示。

### 修复优先级

P0：1、2（数据丢失风险优先）；P1：3、4；P2：5。

---

## 方案组调度（schedule）

### 旧版功能点

1. 两协议各自一块（`token-monitor/lib/pages.mjs:1037-1073`），显示「当前生效组 / 来源」`#schedActive-{proto}`、手动指定 `#schedOverridePick` + 取消覆盖、组健康 `#schedHealth`。
2. 组成员编辑器（`settings.js:2369-2401`）：**HTML5 拖动排序 + 置顶 + ↑↓**（`schedDragStart/Over/Drop`，`:2540-2560`；`scheduleMoveMemberTo` 置顶=移到 0），每行显示成员名 + 计费类型标签 + 移出；未入组方案下拉「＋ 加入」；组重命名、删除；每次变动**立即 POST 保存**（`schedSaveGroups`，`:2409-2424`）并 toast 说明顺序生效。
3. 新建组（`scheduleToggleAddGroup:2426-2440` + `scheduleCreateGroup:2442-2454`）：组名 ≤24、必须选第一个方案（head）、重名/`@` 开头拒绝。
4. 时间规则（`settings.js:2578-2609`）：序号、**启用勾选（可临时停用某条规则）**、星期 7 选、**「全天」勾选**（勾上禁用时段下拉）、时/分下拉（`schedHourOpts/schedMinOpts:2290-2291`）、生效组下拉、**命中徽章**（当前时刻命中的那条高亮）、↑↓ 重排、删除、说明文本（≤40）；保存按钮带协议名并提示「N 条，自上而下首条命中胜」（`scheduleSaveRules:2656-2667`）。
5. 手动覆盖：指定组 + 「强制使用」+ 「取消覆盖」，提示「到下一个时间边界自动收回」（`settings.js:2337-2357`、`scheduleSetOverride:2668-2673`）。
6. 底部规则说明：列表顺序即优先级、北京时间、规则表为空时当日 24:00 收回、调度生效期间方案卡片默认入口徽章不参与路由（`lib/pages.mjs:1060-1073`）。
7. 侧栏联动：调度生效时把默认组操作降级为只读提示（`settings.js:2256-2279`）。

### 新版现状

- **OK**：协议 seg（`ScheduleView.vue:9-24`）、组 CRUD 与成员移出/加入（`:33-74`、`:217-272`）、规则增删与字段（`:82-123`、`:274-298`）、手动覆盖/取消（`:126-138`、`:300-320`）；五个请求体全部与 Go 一致（`saveScheduleGroups{protocol,groups}`、`renameScheduleGroup{protocol,name,to}`、`deleteScheduleGroup{protocol,name}`、`saveScheduleRules{protocol,rules}`、`saveScheduleOverride{protocol,action,group}`；Go 见 `cc-team-go/internal/admin/schedule.go:70-294`）。
- **缺失（P0）**：**成员顺序（failover 优先级）无法调整**。没有拖动、没有 ↑↓、没有置顶（`:33-74` 只有「× 移出」和「＋ 加入」）。而 Go 的组成员就是**有序数组**（`schedule.go:70-110` 整表替换），顺序即优先级——现在只能在末尾追加。旧版这是核心交互。
- **缺失（P1）**：**规则顺序无法调整**（`:82-123` 无 ↑↓），而调度是「自上而下首条命中」，等价于无法设定优先级。
- **差异（P1）**：规则表多了两个**幽灵字段**——「说明」(`:114` input) 与「启用」(`:115` checkbox)。Go `config.ScheduleRule` 只有 `days/start/end/group` 四个字段（`cc-team-go/internal/config/config.go:326-331`），`adaptScheduleResponse` 也只映射这四个（`cc-team-vue/src/api/adapters.ts:114-119`）→ 说明填了不保存（重载后为空），启用取消勾选后仍会生效（重载后回 true）。管理员会误以为某条规则已停用。
- **差异（P1）**：缺少「全天」语义。旧版用勾选 + 时段置空（`scheduleToggleAllDay:2611-2617`），Go 用 `start/end` 同时为空表示全天（`admin/settings.go:744-793`）；新版两个自由文本框，空串虽能表达全天，但无提示、且只填一个会 400（`"start and end must be provided together"`）。
- **弱化（P1）**：「当前生效」提示（`:27-30`）实际不会显示：`adaptScheduleResponse` 不产出新版的 `effective` 结构，Go 返回的 `effective{protocol:{group,source,members}}` 与 `now`（`schedule.go:12-39`）未被使用；没有组健康、没有「下一个时间边界」、没有命中规则高亮。
- **弱化（P2）**：时/分改成自由文本（`:106-107`），无下拉与格式提示；新建组不强制选第一个方案（旧版强制 head，`scheduleCreateGroup`），新建后是空组，而 `ensureScheduleReferences` 会拒绝**空组**被规则/覆盖引用（`admin/settings.go:813-834`）→ 用户会看到「组不存在/为空」类 400；`@base` 保留字校验、重名预校验、脏标记（`scheduleMarkDirty`）都没有。

### 差距清单

1. 组成员行加拖动/↑↓/置顶，改完立即 `saveScheduleGroups`（或加「保存顺序」）。
2. 规则行加 ↑↓ + 「全天」勾选 + 时/分下拉；把「说明/启用」要么落到 Go `config.ScheduleRule`（加 `enabled`/`note` 字段并让 `applyScheduleRules` 跳过 `enabled=false`），要么从 UI 移除。
3. 顶部接上 `effective`：显示当前生效组、命中规则、下次切换时间。
4. 新建组对话框强制选择首个方案；对空组引用给前端预校验。

### 修复优先级

P0：1；P1：2、3；P2：4。

---

## 代码评审（review）

### 旧版功能点

1. 开关 + 评审账号（`crProfile`/`crModel`/只读 `crKeyText` + 「创建评审账号」+「重新检测引擎」+「运行自检」`#crSelfCheck`，`lib/pages.mjs:823-856`）。
2. **统一评审标准**查看/编辑（`#crStdBody` + 重新载入，`:857-872`）+ **全局业务背景** `#crBackground`（maxlength 20000，`:874-882`）。
3. 仓库白名单表（名称/来源/地址/分支/凭据/定时/在线触发/成员/操作，`:884-960`）+ 编辑器：来源 remote|local、地址、分支（**可拉取远端分支下拉** `fetchReviewRepoBranches`）、凭据方式/凭据、定时 `{mode,intervalHours,at,weekdays}`、冷启动、仓库背景、API 触发、推送触发、成员勾选、测试连接、保存/取消。
4. 高级参数（`:962-995`）：并发、超时、探索深度 effort、单次/当日 token 预算、冷启动提交数、续评轮数、单请求超时、保留天数、保留运行数、通知时机（每次/仅失败/不通知）、磁盘上限、排除规则、OCR 路径、是否保存评论。
5. Webhook（`:996-1014`）：只读 URL、secret 生成/复制、防抖秒数、通知测试。
6. 运行记录（`:884-890` 下方表）+ **报告查看**、**评论处置（dismiss）**、取消、**重跑 retry**、通知。
7. 维护（`:1016-1036`）：工作区占用信息 `#crWorkspaceInfo`、清理历史 `pruneReviewHistory`、清空数据（+ 口令，`clearReviewData(false|true)`）。

### 新版现状

- **OK**：12 项基础设置（`ReviewView.vue:18-118`）+ 保存（`:311-321`，与 Go `handleSettingsSave` `review_settings.go:110-146` 支持平铺体匹配）；仓库列表与保存/删除/测试/触发（`:122-160`、`:323-335`）；运行记录列表 + 标记已解决/取消/通知/删除（`:162-206`、`:387-407`）。
- **差异（P0）**：**通知时机选项里 `issues` 是非法值**。前端 `notifyOn` select 为 `always|issues|never`（`ReviewView.vue:107-114`），Go `applyCodeReview` 只接受 `always|failure|never|""`，否则整单 `400 invalid_request "codeReview.notifyOn must be always, failure or never"`（`cc-team-go/internal/admin/settings.go:633-638`）。旧版就是 always/failure/never（`lib/pages.mjs:966`）→ 选「仅有问题时」会让**整个保存失败**。
- **缺失（P0）**：**统一评审标准**（旧版 `#crStdBody`）完全没有 UI，`getReviewStandard`（`endpoints.ts`）已封装但无视图调用，Go `GET /api/code-review/standard` 已实现（`review_routes.go:52`）→ 评审标准无法查看/修改，直接决定评审质量。
- **缺失（P1）**：**评审报告与运行详情**。`getReviewRun`/`getReviewReport` 只在 `cc-team-vue/src/views/dashboard/workspaces/ReviewWorkspace.vue:122` 被用于看报告，设置页无入口；`dismissReviewComment`（评论处置/误报忽略）前端**完全没有调用点**（Go `POST /api/code-review/comment/dismiss` 已实现）。
- **缺失（P1）**：重跑 `retry`、自检 `self-check`、引擎探测、维护区（工作区占用/清理历史/清空数据/磁盘上限）、Webhook secret 生成/复制、通知测试（`notify-test`）、全局业务背景 `background`、评审账号创建 —— 旧版 7 大类，新版只覆盖基础设置与仓库。
- **缺失（P1）**：仓库编辑器字段大量缺失：`source`(remote|local)、`localPath`、`authType`/`username`、`schedule{mode,intervalHours,at,weekdays}`、`overrides{background,exclude,coldStartCommits,timeoutMinutes}`、`apiTrigger`、`members`。新版只有 name/url/branch/pushTrigger/enabled（`:122-160`，`:323-335`），而 Go `reviewRepoPayload` 支持全部 13 个字段（`review_settings.go:18-32`）→ 定时评审、成员范围、凭据方式均无法配置。
- **差异（P2）**：新增仓库用 `id: repo-${Date.now()}` 造前端假 id（`ReviewView.vue:323-335`），Go `upsertReviewRepo` 按 id 命中则更新、否则新建并分配服务端 id（`review_settings.go:230-254`）——假 id 不会落库，重载后同一仓库会出现「前端 id 与服务端 id 不一致」的错觉；另外 `cancel/notify/resolve/delete` 多数无 try/catch（`:387-407`），失败静默。

### 差距清单

1. `notifyOn` 改为 `always|failure|never`（或 Go 兼容 `issues`）。
2. 补「统一评审标准」编辑区（GET/POST standard）。
3. 补运行详情 + 报告 + 评论 dismiss + 重跑 + 自检 + 引擎探测。
4. 仓库编辑器补 source/localPath/authType/credential/schedule/apiTrigger/members/overrides。
5. 补维护区（工作区信息、清理历史、清空数据、磁盘上限）与 Webhook secret 生成/复制、通知测试。

### 修复优先级

P0：1、2；P1：3、4；P2：5。

---

## 用户管理（users）

### 旧版功能点

1. 全局用户表（`lib/pages.mjs:1135-1151`）：虚拟 Key（等宽、可选中）/ 用户名称 / **失效时间（datetime-local）** / 全局禁用 / 超级用户（带 tooltip「可直连任意方案并借用其真实 Key」）/ 删除。
2. 「添加用户」：自动生成虚拟 Key（`genVK` 用 `crypto.getRandomValues` 取 24 位，`settings.js:1979`），并在**逐方案分配表里同步出现**（`addGlobalUser:1980-1997`）。
3. **逐方案真实 Key 分配表**（`lib/pages.mjs:1152-1167`）：方案下拉 `#userProfileSel` 切换（`switchUserProfile:1835`）、列 虚拟 Key / 成员名 / **真实 Key** / 方案禁用；「保存全部」`saveUsers`（`:1875-1930`）一次提交 `{users, profileUsers, profileSuffix}`，成功后 `applySavedUsers` 就地回填 + toast（`:1847`）。
4. 删除成员、失效时间清理、保存后回到用户视图（`sessionStorage tm_return_user_view`）。

### 新版现状

- **OK**：全局成员表与行内编辑（`UsersView.vue:12-38`）、保存（`:100-120`，`{users:{key:{username,expiresAt,disabled,superUser}}}` 与 Go `handleGlobalUserSave` 的 `users` 对象形态一致，`cc-team-go/internal/admin/users.go:14-45`）、新增（`:122-139`）、删除（`:141-153`）。
- **缺失（P0）**：**逐方案分配/移除、真实 Key、方案禁用没有 UI**。旧版这张表是「给成员开通某方案」的唯一入口；新版 `ProfileFormView.vue:273-307` 虽画出成员与真实 Key 表，但保存时 `users` 被丢弃（见「方案配置」P0）。`handleGlobalUserSave` 的 `profileUsers` 通道（`users.go:46-90`）完全未被调用 → **无法再给新成员分配方案**。
- **差异（P1）**：虚拟 Key 生成退化为 `Math.random().toString(36)` 取 8 位（`UsersView.vue:95-98`），旧版是 24 位 `crypto.getRandomValues`（`settings.js:1979`）——熵从 ~143 bit 降到 ~41 bit 且非加密随机，作为长期凭证不合适。
- **弱化（P2）**：没有「失效时间」语义提示（旧版 datetime-local 精确到分钟，新版只到日期，提交时拼 `T23:59:59+08:00`，`:100-120`）；没有「超级用户」解释文案；没有成员搜索/分页（旧版也无分页，但表格有表头说明）；删除无二次确认以外的守卫（旧版同样，可接受）。

### 差距清单

1. 恢复「逐方案成员分配」：方案页保存时带 `users`，或在用户页加 `profileUsers` 提交（二选一，别两边都不做）。
2. `randomKey()` 改用 `crypto.getRandomValues` 并延长到 24 位。
3. 补超级用户 tooltip 与过期时间说明。

### 修复优先级

P0：1；P1：2；P2：3。

---

## 通知管理（notifications）

### 旧版功能点

1. 列表（`lib/pages.mjs:1215-1220`）：标题 / 类型 / 目标 / 状态 / **发布时间** / 操作（查看/编辑/发布/撤回/删除）。
2. 编辑器（`:1171-1214`）：标题 maxlength 100、类型 `notice`(通知)/`announcement`(公告) + 类型说明 `#notifyTypeHint`、接收对象 `all`/`user` + 成员多选、正文 Markdown、**预览面板 `#notifyPreviewBox`**、保存草稿、取消。
3. 查看弹窗 `#notifyViewModal`（标题/元信息/正文渲染，`:1235-1243`）。
4. 发布 / 撤回 / 删除（`settings.js:3523-3525`），撤回文案「撤回后成员铃铛里会立即消失（已读记录保留，重新发布不重置）」。
5. 编辑已发布通知会被服务端拒绝（草稿才能改）。

### 新版现状

- **OK**：列表与状态徽章（`NotificationsView.vue:12-48`）、新建/编辑对话框（`:51-96`）、保存/发布/撤回/删除（`:156-190`）；请求体 `{title,content,noticeType,targetType,targetKeys}` 与 Go `miscNotificationInput` 兼容（`cc-team-go/internal/admin/misc_routes.go:1418-1451`）；已发布不可编辑的 409（`:1453-1488`）会以错误条显示。
- **缺失（P1）**：**Markdown 预览**没有（旧版 `#notifyPreviewBox` + `notifyPreview:3480`）。
- **缺失（P2）**：查看弹窗（旧版 `#notifyViewModal`）、**发布时间列**（只显示 createdAt）、标题 maxlength、正文必填校验（现在只有 `if (!form.title.trim())`，`:157`）。
- **差异（P2）**：类型语义换成 `info|maintenance|warning`（`:60-66`），旧版是 `notice|announcement`（`lib/pages.mjs:1180-1187`）且带「公告会置顶/强提醒」类说明；Go 侧只存字符串不校验，但成员端渲染/筛选按类型分组，语义迁移需确认。

### 差距清单

1. 编辑器加 Markdown 预览（复用 `md.js` 渲染或组件）。
2. 列表补发布时间列 + 查看弹窗。
3. 补正文必填与标题长度校验。
4. 类型枚举与旧版对齐或补迁移说明。

### 修复优先级

P1：1；P2：2、3、4。

---

## 通知设置（notifier）

### 旧版功能点

1. 18 个字段成组展示（`token-monitor/lib/pages.mjs:640-677`）：启用、恢复通知、飞书/钉钉/企业微信/Server酱/Bark、SMTP 主机/端口/TLS/跳过校验/用户名/密码/发件人/发件人名/收件人、最小间隔。
2. SMTP 密码**明文回填**并在 placeholder 提示「未设置 —— 填入邮箱的授权码」；`hasSmtpPass` 控制提示（`settings.js:1315-1338`），空值 = 保留原密码。
3. 测试发送：逐渠道结果拼成「飞书 ✓ / 企业微信 ✗ 401」并按 allOk 上色（`settings.js:1372-1382`，读 `data.results[]`）。
4. 保存/测试均带 CSRF、失败弹 `alert('保存失败: ...')`。

### 新版现状

- **OK**：18 个字段齐全（`NotifierView.vue:15-118`，含 barkServer、smtpInsecure）；保存 `saveNotifier({...form})`（`:167-178`）与 Go `handleNotifierSave`（`cc-team-go/internal/admin/notifier.go:102-118`，支持平铺体）匹配；`applyNotifierPatch` 对回传 `***`/空值保留原密码（`notifier.go:75-99`），所以「不改密码直接保存」是安全的。
- **差异（P1）**：测试结果只读 `result.ok` / `result.message`（`:180-191`），而 Go 返回 `{ok,skipped,sent[],errors{}}`（`notifier.go:121-148`，**没有 message 字段**）→ 失败时永远显示「发送失败：未知错误」，成功时也看不到哪个渠道成功、哪个被跳过。旧版逐渠道明细完全丢失。
- **弱化（P2）**：密码框没有「留空/`***` = 保留原值」提示（旧版 `settings.js:1335-1337`），用户会以为密码真的是 `***`，或以为留空会清空。
- **弱化（P2）**：`GET /api/notifier` 还返回 `enabled` 与 `channels`（逗号串，`notifier.go:28-36`），视图只用 `notifier` 对象 → 顶部没有「当前已配置哪些渠道」的汇总徽章。

### 差距清单

1. 测试结果改读 `sent[]/errors{}/skipped`，逐渠道渲染（成功绿、失败红 + 错误原文）。
2. 密码框加 placeholder「留空或保持 `***` 表示不修改」。
3. 顶部展示已配置渠道徽章。

### 修复优先级

P1：1；P2：2、3。

---

## 上游额度（upstream）

### 旧版功能点

1. 由 `public/assets/upstream-quota.js` 注入的完整面板（`token-monitor/lib/pages.mjs:1222-1231` 只留 `#uqCfgBody` 占位）：总开关、自动刷新间隔、缓存秒数、请求超时、告警阈值、**平台目录（catalog）**、按 group/bucket（plan|balance）分段、每个平台的 used/total/remaining/percent/unit、套餐窗口与代金券明细（items）、resetsAt、maskedKey/凭据来源、stale/alert 状态、错误与 warnings、控制台入口。
2. **百炼（阿里云）控制台授权**：`console-login/start` 拉起扫码/登录 → `poll` 轮询 → `clear` 清除 token。
3. 站点（sites）配置：站点级启用、Key 来源（auto/profile/inline/member）、备注。
4. 页面内说明「低于阈值时通过通知渠道告警」。

### 新版现状

- **OK**：总开关/刷新间隔/缓存/超时/告警阈值（`UpstreamView.vue:15-42`）；providers 表（enabled、keySource 四选一、profileSuffix/memberKey/apiKey、label，`:44-95`）；保存/刷新（`:216-238`）；快照卡片能显示 remaining/percent/QuotaBar/error/updatedAt（`:97-115`），因为 `adaptUpstreamQuota` 把 `snapshot.providers/sites` 正确映射（`cc-team-vue/src/api/adapters.ts:397-416`）。
- **缺失（P1）**：**百炼控制台授权三件套没有 UI**，且 Go 侧明确未实现（`cc-team-go/internal/admin/wave4_upstream.go:10-12` 注释 + 返 501）。`startConsoleLogin/pollConsoleLogin/clearConsoleToken` 已在 `endpoints.ts:172-190` 封装，无任何视图调用 → 需要控制台 Cookie 的平台（百炼）无法授权。
- **缺失（P1）**：**额度明细与目录缺失**：catalog 平台目录、`used/total/plan/resetsAt`、`items[]`（套餐窗口/代金券）、`summary`（已配置/正常/告警计数）、按 `group/bucket` 分段、`maskedKey/credLabel`、`warnings[]` 全部未渲染，而 Go `Status`/`Snapshot` 都返回了（`cc-team-go/internal/upstreamquota/types.go:17-108`）。
- **差异（P2）**：状态徽章恒为「未知」——视图读 `site.status`（`UpstreamView.vue:209-214`），Go `Status` 没有 `status` 字段（只有 `ok/stale/configured/alert`），应改为按 `ok/stale/alert` 组合判定。
- **弱化（P2）**：没有站点（sites）增删与单独配置（仅 providers），保存时也只发 providers 不发 sites（`:216-226`），而 Go 白名单同时接受 `sites`（`wave4_upstream.go:30-38`）。
- **弱化（P2）**：`saveUpstreamConfig` 直接发 `{...form}`，Go 对**未知顶层键硬报 400**（`"不支持的配置字段："`，`wave4_upstream.go:56-64`）；一旦以后表单加键而 Go 未同步，会整单失败——当前 5 键安全。

### 差距清单

1. 控制台授权区块（start/poll/clear），并在 Go 未实现时给出「该平台暂不支持自动授权」的明确降级提示。
2. 快照区补 used/total/plan/resetsAt/items/summary 分段与 catalog 目录。
3. 徽章判定改 `ok|stale|alert`。
4. 站点增删 + 保存带 `sites`。

### 修复优先级

P1：1、2；P2：3、4。

---

## 数据管理（data）

### 旧版功能点

1. 顶部「清除限流状态」「清除粘性绑定」+ 说明（`token-monitor/lib/pages.mjs:489-494`、`settings.js:9/15`）。
2. 全局代理配置（超时/重试/熔断/并发/限流/图片桥/自动配额/签到/加量申请，`lib/pages.mjs:495-580`）。
3. 产出与成本：模型价格表（输入/输出/缓存写/缓存读/高峰各字段）+ 保存（`:581-594`）。
4. 旧数据导入（`:596-613` + `settings.js:36-73`）：**选文件**（`#dataImportFile`）→ 预览 → 摘要 4 卡（用户/请求/记录/日期 minDate–maxDate）→ **逐来源方案映射下拉（含「跳过此来源」，默认选中 matchedTarget）** → 方式 merge/replace → replace 需后台密码 → 执行；任一映射未选则拒绝提交。
5. 统计清理（`:615-638` + `settings.js:1390-1460`）：用户/模型两个 tab + 计数、刷新、脱敏 Key、`existsInConfig` 孤儿高亮、时间「N 天前」、删除前自动备份。
6. 通知设置、危险操作（清空全部数据，需后台密码，执行前自动备份）。

### 新版现状

- **OK**：导出全部数据（`DataView.vue:9-11`，裸链 `/api/data-export` 靠 cookie 会话，Go `adminRead`，`cc-team-go/internal/admin/wave4_routes.go:32`）；统计清理列表与删除（`:47-77`，`getStatsCleanup` 已把 `users/models` 适配成 items，`endpoints.ts:622-640`）；清除粘性/限流/图片桥缓存/熔断（`:79-87`）；清空数据需口令 + confirm（`:89-101`、`:215-230`）。
- **差异（P0）**：**导入缺方案映射，必然失败**。`applyImport({..., profileMap: {}}) `（`DataView.vue:169-187`）恒传空映射；Go `resolveImportProfileMap` 对任何「本地不存在的来源后缀」直接 `400 "来源方案 %s 尚未映射"`（`cc-team-go/internal/admin/wave4_data.go:426-461`），预览已经给出 `sourceProfiles[{suffix,matchedTarget}]`，但视图只把 suffix join 成一行文字（`:37-40`），没有下拉可选 → 只要导入文件来自另一套部署，就 100% 失败且无法补救。
- **差异（P0）**：**「清空数据」文案严重误导**。视图写「清空用量统计（保留审计与配置），操作不可撤销」（`:91`），而 Go `handleDataClear` 除了清 11 张数据表，还会 `resetConfigToUnconfigured` **清空 Profiles / Users / QuotaPools / 调度等全部域配置**（`wave4_data.go:676-724`、`:733-757`）→ 管理员以为只清统计，实际把方案和成员全删了。
- **弱化（P2）**：导入用「粘贴 JSON」而不是选文件（`:16`），预览摘要直接 `JSON.stringify` 每个值（`:34-36`），没有旧的 4 卡摘要与日期范围；上传大文件（Go 上限 50MB）时 textarea 粘贴不现实。
- **缺失（P2）**：没有「清除错误记录」按钮（`clearErrors` 已封装 `endpoints.ts:145-147`，Go `POST /api/clear-errors`），旧版也没有，但 Go 已提供，属可补能力。
- **差异（P2）**：统计清理表头「行数」实际显示 `requests`（`:53` 列 + `endpoints.ts:631`），「最早」列在用户行显示 `—`、模型行显示 token（`:63`），与表头不符。

### 差距清单

1. 恢复来源方案映射 UI（读 `previewResult.sourceProfiles[].suffix/matchedTarget`，写 `profileMap`，含「跳过」），提交前校验。
2. 「清空数据」文案改为「清空全部业务数据（方案、成员、额度池、统计、错误），仅保留服务器/数据库/管理员配置」，并加二次确认输入框。
3. 导入支持文件选择 + 摘要卡片（含日期范围）。
4. 补「清除错误记录」。
5. 修表头与列语义。

### 修复优先级

P0：1、2；P2：3、4、5。

---

## 操作日志（audit）

### 旧版功能点

1. 筛选 seg（`token-monitor/lib/pages.mjs:1074-1097` + `settings.js:1294-1298`）：全部 / 管理 admin / 系统 system / 认证 auth / 签到 checkin / 加量申请 request，切换即刷新。
2. 表格 6 列（时间/角色/操作/对象/详情/IP）+ 状态行 + **「加载更多」分页**（`settings.js:1174-1200 loadAuditLog/loadMoreAudit`，每次 20 条，显示总数）。
3. 详情过长截断 + title 悬浮。

### 新版现状

- **OK**：操作人筛选 + 6 类分类筛选（`AuditView.vue:9-20`，值 `auth/admin/system/checkin/request` 与 Go `auditCategories` 完全一致，`cc-team-go/internal/admin/audit.go:20-26`）；表格 7 列含分类徽章（`:23-48`）；总数显示（`:50`）；参数名 `actor/category/limit/offset` 与 Go 一致（`audit.go:129-155`）。
- **弱化（P1）**：**没有分页/加载更多**：查询固定 `limit: 200`（`:64-72`），超过 200 条的历史只能改代码才能看；Go 支持 `offset`（`audit.go:146-155`）且 `limit` 上限 500。
- **差异（P2）**：分类文案「请求」（`:17`）与旧版「加量申请」不一致（实际语义是 quota request）；没有自动刷新/时间范围筛选。

### 差距清单

1. 加「加载更多」（offset 累加，或分页器），limit 用 100/200。
2. 文案对齐「加量申请」，可选补自动刷新。

### 修复优先级

P1：1；P2：2。

---

## 加量申请（quota-requests）

### 旧版功能点

1. 侧栏入口带**待处理计数徽章** `#qrPendingBadge`（`token-monitor/lib/pages.mjs:255-257`、`settings.js:1202-1210`）。
2. 筛选 待处理 / 全部 / 已加量 / 已驳回 + 刷新 + 状态行（`:1099-1117`、`settings.js:1192-1225`）。
3. 表格 时间 / 成员 / 额度池 / 理由 / 状态 / 操作(处理备注)。
4. **发放弹窗**（`lib/pages.mjs:1119-1133`、`settings.js:1256-1282`）：成员名、理由、**可改额度池** `#qrGrantPool`、金额、按钮「发放并标记已处理」，一次完成；驳回带理由（`:1283-1293`）。

### 新版现状

- **OK**：筛选四档（`QuotaRequestsView.vue:10-15`）、表格 7 列（`:20-59`）、驳回带理由（`:108-116`）；`GET /api/quota-requests?status=&limit=` 与 Go 一致（`cc-team-go/internal/admin/quota_requests.go:30-77`，并回填 `poolLabel`）。
- **差异（P0）**：**「批准」100% 报「操作失败」**（额度其实已发放）。`approve()` 先 `grantQuotaRequest({id,pool,amount})`（`:94-100`），Go `handleQuotaRequestGrant` 会把状态置 handled 并把 note 写成 `granted <amount>`（`quota_requests.go:196-208`）；紧接着的 `handleQuotaRequest({id,status:'handled',note:'管理员批准'})`（`:101`）撞上 `row.Status != "pending"` → `409 conflict "quota request N is already handled"`（`quota_requests.go:120-127`）→ catch 里 `window.alert('操作失败')`（`:104`）。管理员会重复点击或误以为没发。
- **差异（P1）**：没有发放弹窗，也就**不能改额度池**（旧版 `#qrGrantPool`）；金额为行内输入（`:46-52`），不显示申请金额作为默认值（仅在为空时才回落 `item.amount`，`:99`）。
- **弱化（P2）**：侧栏没有待处理计数徽章；批准成功后不刷新设置页其它数据（只 invalidate `quota-requests`，`:118-120`）。

### 差距清单

1. 删除批准后的第二次 `handleQuotaRequest` 调用（grant 已标记 handled），或改成先 update 再 grant 的幂等流程；错误提示区分 409。
2. 恢复发放弹窗（可改池 + 金额默认申请值 + 一站完成）。
3. 侧栏补待处理计数。

### 修复优先级

P0：1；P1：2；P2：3。

---

## 汇总

| 视图（key）                | 缺口   | P0     | P1     | P2     | 结论                                           |
| -------------------------- | ------ | ------ | ------ | ------ | ---------------------------------------------- |
| 方案配置（profiles）       | 8      | 3      | 2      | 3      | 主体在，成员保存丢弃 + 默认组/全局配置缺失     |
| 额度池（quota-pools）      | 4      | 2      | 1      | 1      | CRUD 可用，临时额度与点数模式约束缺失          |
| 点数预算（point-budgets）  | 5      | 2      | 2      | 1      | 单条可用，方案上限 400 + 逐成员上限被清空      |
| 方案组调度（schedule）     | 4      | 1      | 2      | 1      | CRUD 可用，顺序与规则启用不可控                |
| 代码评审（review）         | 5      | 2      | 2      | 1      | 基础设置可用，notifyOn 破坏保存、标准/报告缺失 |
| 用户管理（users）          | 3      | 1      | 1      | 1      | 全局成员可用，逐方案分配缺失                   |
| 通知管理（notifications）  | 4      | 0      | 1      | 3      | CRUD 完整，预览/查看/发布列缺失                |
| 通知设置（notifier）       | 3      | 0      | 1      | 2      | 字段齐全，测试结果丢明细                       |
| 上游额度（upstream）       | 5      | 0      | 2      | 3      | 配置与快照可用，授权/明细缺失                  |
| 数据管理（data）           | 5      | 2      | 0      | 3      | 导入必失败 + 清空文案误导                      |
| 操作日志（audit）          | 2      | 0      | 1      | 1      | 可用，仅缺分页                                 |
| 加量申请（quota-requests） | 3      | 1      | 1      | 1      | 批准必误报失败                                 |
| **合计**                   | **51** | **14** | **16** | **21** | —                                              |

### 最影响使用的 10 个问题

1. **方案成员/真实 Key 保存被静默丢弃**（`ProfileFormView.vue:508-577` 无 `users`，`settings-model.ts:205-237` 无 `users`）——「保存方案」对成员改动无效，且无任何提示。
2. **默认方案组（failover 链）只能看不能改**（`SettingsView.vue:41-46` 只读；`setDefaultProfileGroup` 无调用）——无法调整降级顺序。
3. **全局配置整块没有入口**（旧版 `lib/pages.mjs:495-580` 24 个字段；新版导航 `helpers.ts:40-53` 无此项，`CostsWorkspace.vue:89` 还在指向不存在的「设置 → 产出与成本」）——超时/重试/熔断/并发/限流/签到/自动配额全不可调。
4. **数据导入必然 400**（`DataView.vue:169-187` 传空 `profileMap`；Go `wave4_data.go:426-461` 拒绝未映射来源）。
5. **「清空数据」文案与真实行为不符**（`DataView.vue:91` 说只清统计；Go `wave4_data.go:676-757` 会清空方案/成员/额度池）——一键误删全站配置。
6. **加量申请「批准」必弹「操作失败」**（`QuotaRequestsView.vue:94-106` 二次调用撞 409，`quota_requests.go:120-127`）——额度已发但管理员以为失败。
7. **方案点数上限保存必 400**（`endpoints.ts:215-217` 发 `{profiles}`，Go `points.go:369-380` 只认 `limits`），且现有 payload 会把逐成员上限写成 `{}`（`PointBudgetsView.vue:110-146`）。
8. **代码评审 notifyOn 选「仅有问题时」导致整单保存失败**（`ReviewView.vue:107-114` vs `cc-team-go/internal/admin/settings.go:633-638`）。
9. **调度组成员顺序无法调整**（`ScheduleView.vue:33-74` 无排序控件），而顺序就是 failover 优先级；规则表「说明/启用」是幽灵字段（Go `config.go:326-331` 无此字段）。
10. **额度池临时额度（当日加量/重置/清除）无 UI**（`saveQuotaDailyOp` 已封装未使用，Go `quota_pools.go:283-395` 已实现）——成员撞限额时无法当日放量。

### 建议修复顺序

1. 第一批（半天，全是「点击即错/数据丢失」）：4 → 6 → 7 → 8 → 5（文案+二次确认）→ 1（补 `users`）。
2. 第二批（1–2 天，恢复被删能力）：2 默认组排序、3 全局配置视图、10 临时额度、9 成员排序、用户逐方案分配。
3. 第三批（体验补齐）：导入映射 UI、评审标准/报告/维护、点数批量与发放撤销、通知预览、审计分页、上游授权与明细。
