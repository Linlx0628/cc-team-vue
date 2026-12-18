/**
 * 前端 API 类型定义（单一来源）。
 *
 * 背景：Go 后端的管理面接口仍在开发中（cc-team-go/contracts/openapi/openapi.yaml 目前只有
 * /health 与代理端点），因此本文件先按「旧版 Node 实现 + refactor-plan/notes/02-control-plane.md」
 * 的真实载荷形状定义 TS 类型，作为视图与 mock 的共同契约。
 *
 * 后端 OpenAPI 落地后执行 `pnpm gen:api` 生成 `src/api/generated/schema.d.ts`，
 * 再把这些类型逐段替换为生成类型（路径见每个分节的注释），视图层不需要改动。
 *
 * 约定：
 * - 日期均为北京时间的 YYYY-MM-DD 字符串；时间为 ISO 字符串（服务端 UTC）。
 * - 分页统一 limit + cursor（旧版的分页参数在 key 接口上保留兼容）。
 * - 错误体 { error: { code, message } }，由 api/client.ts 统一抛出 ApiError。
 */

import type { components } from './generated/schema'

// ───────────────────────────── 通用 ─────────────────────────────

export interface OkResult {
  ok: boolean
  message?: string
}

export interface PageResult<T> {
  items: T[]
  total?: number
  limit?: number
  cursor?: string | null
  hasMore?: boolean
}

export interface RangeQuery {
  start?: string
  end?: string
}

export type Protocol = 'anthropic' | 'responses'
export type BillingType = 'coding_plan' | 'token_plan' | 'on_demand'
export type BudgetPeriod = 'day' | 'week' | 'month'

// ───────────────────────────── 会话 / 鉴权 ─────────────────────────────

/** POST /api/login（旧版返回 {ok:true}，新契约可带 username/role）。 */
export interface LoginResponse {
  ok: boolean
  username?: string
  role?: 'admin' | 'member'
  csrfToken?: string
}

/** GET /api/session（若后端未提供则由登录态 + 401 推断）。 */
export interface SessionInfo {
  authenticated: boolean
  username?: string
  role?: 'admin' | 'member'
}

// ───────────────────────────── 统计（dashboard） ─────────────────────────────
// 对应旧版 GET /api/stats?section=&profile=&protocol=&start=

/** 某个用户在某天 / 某小时的用量行。 */
export interface UsageRow {
  inputTokens: number
  outputTokens: number
  requests: number
  cacheCreationTokens?: number
  cacheReadTokens?: number
}

/** 模型维度用量行（不含缓存字段，旧版口径）。 */
export interface ModelUsageRow {
  requests: number
  inputTokens: number
  outputTokens: number
}

export interface UserUsage {
  name: string
  totalRequests: number
  totalInputTokens: number
  totalOutputTokens: number
  cacheCreationTokens?: number
  cacheReadTokens?: number
  lastActive?: string | null
}

/** date -> userKey -> UsageRow */
export type DailyUsage = Record<string, Record<string, UsageRow>>

/** date -> userKey -> client -> ModelUsageRow */
export type DailyClients = Record<string, Record<string, Record<string, ModelUsageRow>>>

/** date -> userKey -> model -> ModelUsageRow */
export type DailyModels = Record<string, Record<string, Record<string, ModelUsageRow>>>

/** date -> 'HH:00' | 'HH:30'（旧数据兼容 'HH'） -> UsageRow */
export type HourlyUsage = Record<string, Record<string, Record<string, UsageRow>>>

/** date -> 'HH:00' -> model -> ModelUsageRow */
export type HourlyModels = Record<string, Record<string, Record<string, ModelUsageRow>>>

/** suffix -> date -> UsageRow */
export type ProfileDaily = Record<string, Record<string, UsageRow>>

/** suffix -> date -> model -> ModelUsageRow */
export type ProfileDailyModels = Record<string, Record<string, Record<string, ModelUsageRow>>>

export interface ProfileSummary {
  name: string
  suffix: string
  isDefault?: boolean
  protocol?: Protocol
  billingType?: BillingType
  memberCount?: number
  members?: string[]
  /** 点数模式标记（部分接口返回） */
  pointsEligible?: boolean
  /**
   * `/api/stats?section=profiles` 的 profileSummaries 运行态（Go 已下发，旧后端可能缺省）。
   * 缺省时视图层显示「—」，不猜测。
   */
  todayTokens?: number
  todayRequests?: number
  /** 后端按活跃窗口计算的是否使用中。 */
  active?: boolean | null
  /** 在途上游请求数。 */
  inflight?: number
  /** 最后活跃时间（ISO）。 */
  lastActive?: string
  /** 熔断状态：closed / half / open。 */
  breakerState?: 'closed' | 'half' | 'open' | string
  /** 熔断冷却剩余秒数（open 时有效）。 */
  breakerCooldownRemaining?: number
  /** 限流信息（后端尚未返回；旧版字段形状）。 */
  rateLimit?: { resumeAt?: string | number; source?: string; [key: string]: unknown } | null
  /** 旧版徽标 / 入口列所需分组信息（后端尚未返回）。 */
  inDefaultGroup?: boolean
  inResponsesGroup?: boolean
  defaultGroupOrder?: number
  responsesGroupOrder?: number
  restricted?: boolean
  /**
   * `/api/stats` 的 rates 段实际会带出方案的倍率配置（OpenAPI 的 ProfileSummary 未列全）：
   * 配额峰谷倍率、模型级覆盖、峰时段与点数计费系数。全部可选，缺省时视图层按「未配置」处理。
   */
  upstream?: string
  userCount?: number
  quotaPool?: string
  allowedModels?: string[]
  peakHours?: PeakHour[]
  peakQuotaRate?: number
  offPeakQuotaRate?: number
  modelQuotaRates?: Record<string, { peak?: number; offPeak?: number }>
  pointsBillingFactor?: number
  pointPeakRate?: number | null
  pointOffPeakRate?: number | null
  pointModelRates?: Record<string, { peak?: number | null; offPeak?: number | null }>
}

export interface EgressStats {
  upBytes: number
  downBytes: number
  requests?: number
  upstreamPosts?: number
  resetAt?: string
}

export interface StatsErrorRow {
  id: number | string
  time: string
  user?: string
  statusCode?: number
  model?: string
  path?: string
  error?: string
  client?: string
  count?: number
}

/** 用户 × 方案配额矩阵里的单元格。 */
export interface UserQuotaCell {
  pct: number
  used: number
  limit: number
  remaining: number
  source?: string
  bonus?: number
  resetApplied?: boolean
  rate?: number | null
  rawUsed?: number
}

export interface UserQuotaMatrix {
  matrix: Record<string, Record<string, UserQuotaCell>>
  pools: { key: string; label: string; memberCount: number; memberNames: string[] }[]
}

export interface UserQuotaEff {
  used: number
  limit: number
  bonus?: number
  resetApplied?: boolean
  rate?: number | null
  rawUsed?: number
}

/**
 * 方案倍率看板行。
 *
 * Go 当前 `/api/stats?section=rates` 只下发「按模型聚合」的 `{model, peak, offPeak, profiles}`；
 * 旧版 Node 还按（方案 × 模型）展开，额外带 profile/suffix/protocol/rate/point* 等字段。
 * 这里把两类字段都声明为可选，视图层按「有 profile 就是展开行，否则用 profiles 反查方案」兼容。
 */
export interface ModelRateBoardRow {
  model: string
  peak?: number | null
  offPeak?: number | null
  /** 按模型聚合时：引用该模型的方案名（可能重复，使用方需去重） */
  profiles?: string[]
  /** 以下为按（方案 × 模型）展开时的行级字段（旧版 Node 形状，Go 当前未下发）。 */
  profile?: string
  suffix?: string
  protocol?: Protocol
  rate?: number | null
  inPeak?: boolean
  custom?: boolean
  aliases?: string[]
  peakAliases?: string[]
  pointPeak?: number | null
  pointOffPeak?: number | null
  pointRate?: number | null
  pointCustom?: boolean
  pointConfigured?: boolean
  planPointsFactor?: number
  todayRaw?: number
  todayWeighted?: number
  todayRequests?: number
}

export interface ProfileRateSummary {
  name: string
  suffix: string
  peakQuotaRate?: number
  offPeakQuotaRate?: number
  inPeak?: boolean
  models?: ModelRateBoardRow[]
}

/** GET /api/stats 的完整返回（旧版一次性合并返回，字段按 section 裁剪）。 */
export interface StatsPayload {
  /** 24h 图表桶宽（分钟）；新版后端返回 15，旧版无此字段。 */
  bucketMinutes?: number
  users?: Record<string, UserUsage>
  daily?: DailyUsage
  models?: Record<string, ModelUsageRow>
  hourly?: HourlyUsage
  dailyModels?: DailyModels
  hourlyModels?: HourlyModels
  dailyClients?: DailyClients
  profileDaily?: ProfileDaily
  profileDailyModels?: ProfileDailyModels
  profiles?: ProfileSummary[]
  profileSummaries?: ProfileSummary[]
  profileView?: string
  protocolView?: string
  upstream?: Record<string, number>
  egress?: EgressStats
  userQuotaMatrix?: UserQuotaMatrix
  userQuotas?: Record<string, number>
  userQuotaEff?: Record<string, UserQuotaEff>
  profileQuota?: number
  modelRateBoard?: ModelRateBoardRow[]
  profileRates?: ProfileRateSummary[]
  errors?: StatsErrorRow[]
  generatedAt?: string
  /** 后端可能返回的旧版直接字段：今日汇总 */
  today?: Partial<UsageRow>
}

/** GET /api/user-hours 明细下钻。 */
export interface UserHoursResponse {
  hours: Record<string, UsageRow>
  models: (ModelUsageRow & { model: string })[]
  profiles: { name: string; requests: number; inputTokens?: number; outputTokens?: number }[]
  retentionStart?: string
}

// ───────────────────────────── 并发 / 上游额度 ─────────────────────────────

/** 成员点用量明细行（/api/point-usage，OpenAPI 生成类型）。 */
export type PointUsageRow = components['schemas']['PointUsageRow']

/** 点数发放记录（/api/point-budget/grant 相关）。 */
export type PointGrant = components['schemas']['PointGrant']

export interface ConcurrencyPoint {
  t: string
  activeMs: number
  denomMs: number
  avg: number
  peak: number
  requests: number
  /** 后端兼容字段：部分版本用 max/ts/tMs 命名。 */
  max?: number
  ts?: string
  tMs?: number
}

export interface ConcurrencyResponse {
  from: string
  to: string
  granularity: 'second' | 'minute'
  bucketMs: number
  current: number
  summary: { avg: number; peak: number; requests: number; max?: number; p95?: number }
  points: ConcurrencyPoint[]
  /** 后端附加说明与保留期（真实接口已返回，前端不伪造）。 */
  note?: string
  minuteRetentionDays?: number
  secondRetentionHours?: number
}

export type UpstreamSiteStatus = 'ok' | 'warn' | 'error' | 'unknown' | 'disabled'

/** 上游额度卡片里的一条明细（余额 / 代金券 / 某个配额窗口）。 */
export interface UpstreamQuotaItem {
  id?: string
  label: string
  kind?: 'balance' | 'quota' | string
  used?: number | null
  total?: number | null
  remaining?: number | null
  percent?: number | null
  unit?: string
  resetsAt?: string
  note?: string
  available?: boolean
  /** 套餐窗口（GLM Coding Plan 的 token 窗口等），面板会圈成一块。 */
  plan?: boolean
  /** 代金券而不是余额。 */
  voucher?: boolean
}

/** 上游额度站点 / 平台（字段随 provider 变化，统一按可选展平）。 */
export interface UpstreamSite {
  key: string
  provider: string
  label: string
  /** provider=平台卡；site=Sub2API / NewAPI 的站点卡。 */
  kind?: 'provider' | 'site'
  /** 面板分段：plan=套餐窗口，balance=余额。 */
  bucket?: 'plan' | 'balance' | string
  group?: string
  siteKey?: string
  enabled?: boolean
  /** 是否已配置好凭据（false 时归入「未配置」折叠组）。 */
  configured?: boolean
  status?: UpstreamSiteStatus
  balance?: number | null
  currency?: string
  used?: number | null
  limit?: number | null
  remaining?: number | null
  total?: number | null
  percent?: number | null
  unit?: string
  plan?: string
  unlimited?: boolean
  /** 仅控制台可见、无 API 的平台。 */
  manualOnly?: boolean
  credential?: 'apiKey' | 'accessKey' | 'none'
  experimental?: boolean
  /** 本次查询失败但展示的是上一次成功的数据。 */
  stale?: boolean
  fromCache?: boolean
  alert?: boolean
  source?: string
  credLabel?: string
  maskedKey?: string
  windows?: { key: string; label?: string; used?: number; limit?: number; percent?: number }[]
  items?: UpstreamQuotaItem[]
  detail?: string
  error?: string
  warnings?: string[]
  lastCheckedAt?: string
  updatedAt?: string
  resetsAt?: string
  latencyMs?: number
  consoleUrl?: string
  docsUrl?: string
  note?: string
  /** 任意 provider 附加字段 */
  extra?: Record<string, unknown>
}

/** 快照顶部计数（后端 summarize 的口径：manualOnly 只计入 total）。 */
export interface UpstreamQuotaSummary {
  total: number
  configured: number
  ok: number
  failed: number
  alerts: number
  unconfigured: number
  alertPercent: number
}

export type UpstreamQuotaProviderResult = components['schemas']['UpstreamQuotaProviderResult']

/** /api/upstream-quota 快照：providers 是 providerId → 结果 的映射，sites 是站点卡。 */
export interface UpstreamQuotaResponse {
  ok?: boolean
  enabled?: boolean
  generatedAt?: string
  fetchedAt?: string
  updatedAt?: string
  refreshing?: boolean
  alertPercent?: number
  cacheSeconds?: number
  summary?: UpstreamQuotaSummary
  /** 静态目录（21 个平台 + 站点展开项），失败/未启用时也能展示。 */
  catalog?: UpstreamSite[]
  providers?: Record<string, UpstreamSite>
  sites?: UpstreamSite[]
  note?: string
  [key: string]: unknown
}

/** 站点型平台（Sub2API / NewAPI）的配置项；保存时按数组整体回写。 */
export interface UpstreamSiteConfig {
  key: string
  type: 'sub2api' | 'newapi'
  label?: string
  enabled?: boolean
  keySource?: string
  apiKey?: string
  profileSuffix?: string
  memberKey?: string
  baseUrl?: string
  extra?: Record<string, string>
}

/** POST /api/upstream-quota/save 的请求体（服务端白名单：这 7 个字段）。 */
export interface UpstreamQuotaSaveRequest {
  enabled: boolean
  autoRefreshMinutes: number
  cacheSeconds: number
  timeoutMs: number
  alertPercent: number
  providers: Record<string, UpstreamProviderConfig>
  sites: UpstreamSiteConfig[]
}

/** POST /api/upstream-quota/refresh：带 id 只刷一张卡，不带则全量。 */
export interface UpstreamRefreshResult {
  ok?: boolean
  provider?: UpstreamSite
  snapshot?: UpstreamQuotaResponse
}

export interface UpstreamQuotaConfigResponse {
  ok?: boolean
  config: UpstreamQuotaConfig
  catalog?: UpstreamSite[]
}

// ───────────────────────────── 点数预算 ─────────────────────────────

/** 点数周期用量桶（/api/point-budgets 的 usage.today/week/month）。 */
export interface PointUsageBucket {
  period?: string
  points?: number
  requests?: number
}

/** 点数发放记录（/api/point-budgets 行的 grants[]）。 */
export interface PointBudgetGrant {
  id?: number | string
  points?: number
  expiresAt?: string
  note?: string
  [key: string]: unknown
}

export interface PointBudgetUser {
  username: string
  key: string
  disabled?: boolean
  /** 成员偏好方案；Go 当前预算接口不下发，保留字段以便后端补齐后自动展示 */
  preferred?: { anthropic?: string; responses?: string }
  budget: {
    enabled: boolean
    budgetPoints: number
    period: BudgetPeriod
    startsAt?: string | null
    note?: string
    billingFactor?: number
  }
  usage: {
    usedPoints: number
    /** 后端下发 usedExact 时才存在；缺省时页面用 usedPoints 两位小数兜底 */
    usedPointsExact?: number
  }
  remainingPoints: number
  remainingPointsExact?: number
  pct: number
  periodStart?: string
  periodEnd?: string
  /** 本期窗口起点（可能与周期起点不同，如中途开启预算） */
  windowStart?: string
  /** = 预算点数 + 有效发放点数（Go 的 limitPoints） */
  limitPoints?: number
  /** 仍在有效期内的发放点数合计（Go 的 grantPoints） */
  grantPoints?: number
  /** 已用计费加权 Token（1 点 = 10000） */
  usedWeighted?: number
  limitWeighted?: number
  baselineWeighted?: number
  rawWeighted?: number
  exhausted?: boolean
  grants?: PointBudgetGrant[]
  /** today / week / month 三桶用量 */
  usageBreakdown?: Record<string, PointUsageBucket>
}

export interface PointBudgetsResponse {
  ok?: boolean
  rows: PointBudgetUser[]
  settings?: PointSettings
  /** 1 点对应的 billing weighted tokens（Go 当前固定 10000） */
  unitTokens?: number
  maxBudgetPoints?: number
  configVersion?: number
}

// ───────────────────────────── 生产质量 / 会话 / 成本 ─────────────────────────────

export interface ProductionSummaryRow {
  user_key: string
  user_name: string
  net_lines: number
  files: number
  fail_rate: number
  rewrite_rate: number
  verify_density: number
  token_per_line: number
  /** Go 额外下发（OpenAPI 未列全）。 */
  tool_calls?: number
  edit_count?: number
  errs?: number
  lines_add?: number
  lines_del?: number
  alerts?: number
}

export interface ProductionSummaryResponse {
  rows: ProductionSummaryRow[]
  zeroOutput: { user_key: string; user_name: string }[]
  alertCounts: Record<string, number>
  range?: string
  generatedAt?: string
}

export interface ProductionProjectRow {
  project: string
  users: number
  sessions?: number
  files: number
  lines_add: number
  lines_del: number
  net_lines: number
  edit_count?: number
}

export interface ProductionAlertRow {
  id: number | string
  time: string
  user_name: string
  kind: string
  kindLabel: string
  detailText: string
  detail?: Record<string, unknown>
  seen?: boolean
}

export interface ProductionCostRow {
  user_name: string
  profile?: string
  model_cost: number
  cache_cost: number
  total_cost: number
}

export interface ProductionCostsResponse {
  rows: ProductionCostRow[]
  peak: { profiles: { name: string; inPeakNow: boolean }[] }
  unpriced: string[]
}

export interface ProductionUserDetail {
  user_key?: string
  user_name?: string
  from?: string
  to?: string
  totals?: {
    tool_calls?: number
    edit_count?: number
    lines_add?: number
    lines_del?: number
    net_lines?: number
    files?: number
  }
  /** Go 用 path / lines_add / edits；la / ld / file_path 为旧版字段兜底。 */
  files: {
    path?: string
    file_path?: string
    edits?: number
    lines_add?: number
    la?: number
    ld?: number
  }[]
  languages: { ext: string; lines_add?: number; edits?: number }[]
  tools: { tool: string; calls: number; file_edits: number; lines_add?: number }[]
  days: { date: string; la: number; ld: number; edits?: number; errs?: number }[]
}

export type SessionGrade = 'good' | 'warn' | 'bad' | 'unknown'

export interface SessionRow {
  id?: string | number
  /** 分组用的稳定标识（后端已掩码），仅用于前端筛选，不展示。 */
  userKey?: string
  user?: string
  user_name?: string
  session?: string
  client?: string
  model?: string
  profile?: string
  project?: string
  title?: string
  start?: string
  end?: string
  time?: string
  date?: string
  days?: number
  durationMs?: number
  requests?: number
  inputTokens?: number
  outputTokens?: number
  cacheReadTokens?: number
  cacheCreationTokens?: number
  /** 后端 total 口径：inputTokens + outputTokens（不含缓存读写）。 */
  totalTokens?: number
  newInputPerTurn?: number
  cacheRate?: number
  /** 以下字段当前后端 /api/sessions 未返回，列位保留，禁止伪造。 */
  toolCalls?: number
  toolErrors?: number
  files?: number
  netLines?: number
  failRate?: number
  fragments?: number
  automation?: boolean
  grade?: SessionGrade
  gradeLabel?: string
}

/** GET /api/sessions 的 summary（仅全量口径，不含真人/自动化拆分）。 */
export interface SessionsSummary {
  users: number
  sessions: number
  requests: number
  tokens: number
}

export interface SessionThresholds {
  cache_rate_good: number
  cache_rate_warn: number
  new_input_good: number
  new_input_bad: number
}

export interface SessionsResponse {
  rows: SessionRow[]
  thresholds: SessionThresholds
  range?: string
  note?: string
  summary?: SessionsSummary
  truncated?: boolean
  limit?: number
  from?: string
  to?: string
}

// ───────────────────────────── 代码评审 ─────────────────────────────

export interface CodeReviewCoverageSample {
  path: string
  classification?: string
  reason?: string
}

/** 后端的覆盖率清单：selected 是选中集，sample 才是未评集。 */
export interface CodeReviewCoverage {
  selected?: number
  completed?: number
  reused?: number
  failed?: number
  waived?: number
  byClass?: Record<string, number>
  reasons?: Record<string, number>
  sample?: CodeReviewCoverageSample[]
  completedPaths?: string[]
  budgetExceeded?: boolean
  terminalState?: string
  engineMessage?: string
  ocrVersion?: string
  budgetNotice?: string
}

export interface CodeReviewAutoResume {
  rounds?: number
  reused?: number
  pending?: number
  configured?: number
  max?: number
  stopped?: string
}

export interface CodeReviewRun {
  id: number | string
  repo?: string
  repoName?: string
  repoId?: string
  branch?: string
  status: 'queued' | 'running' | 'success' | 'failed' | 'cancelled' | 'skipped' | string
  statusLabel?: string
  createdAt?: string
  startedAt?: string
  finishedAt?: string
  durationMs?: number
  elapsedMs?: number
  comments?: number
  commentsCount?: number
  pendingComments?: number
  dismissedCount?: number
  droppedComments?: number
  commit?: string
  fromCommit?: string
  toCommit?: string
  error?: string
  errorClass?: string
  exitCode?: number
  trigger?: string
  triggerLabel?: string
  actor?: string
  author?: string
  authorName?: string
  authorEmail?: string
  pusherEmail?: string
  note?: string
  rangeMode?: string
  rangeSource?: string
  rangeNote?: string
  commitsCount?: number
  filesReviewed?: number
  unreviewedCount?: number
  coverageIncomplete?: boolean
  standardVersion?: string
  inputTokens?: number
  outputTokens?: number
  cacheReadTokens?: number
  cacheWriteTokens?: number
  attributedRequests?: number
  attributedInput?: number
  attributedOutput?: number
  ocrModel?: string
  ocrProvider?: string
  sessionId?: string
  cursorAdvanced?: boolean
  notified?: boolean
  resolved?: boolean
  resolvedAt?: string
  resolvedBy?: string
  coverage?: CodeReviewCoverage
  autoResume?: CodeReviewAutoResume
}

export interface CodeReviewProbe {
  ocrInstalled?: boolean
  ocrVersion?: string
  gitInstalled?: boolean
  gitVersion?: string
  gitOk?: boolean
}

export interface CodeReviewStatusResponse {
  enabled: boolean
  running: number
  queued: number
  pendingComments?: number
  lastRun?: CodeReviewRun | null
  repos?: number
  nextRuns?: { repo: string; at: string }[]
  /** 后端实际返回的字段（review_routes.go 的 status 视图）。 */
  ok?: boolean
  workspaceDir?: string
  queue?: number
  repoList?: CodeReviewRepo[]
  todayTokens?: number
  dailyTokenBudget?: number
  budgetExhausted?: boolean
  providerKeySet?: boolean
  probe?: CodeReviewProbe
}

export interface CodeReviewRunsResponse {
  ok?: boolean
  rows: CodeReviewRun[]
  total?: number
}

/** GET /api/code-review/settings：脱敏后的评审配置 + 仓库列表。 */
export interface CodeReviewSettingsView {
  enabled?: boolean
  providerProfile?: string
  providerKey?: string
  hasProviderKey?: boolean
  webhookSecret?: string
  webhookDebounceSeconds?: number
  maxParallelJobs?: number
  dailyTokenBudget?: number
  runRetentionDays?: number
  keepRunsPerRepo?: number
  coldStartCommits?: number
  notifyOn?: string
  language?: string
  background?: string
  exclude?: string[]
  repos?: CodeReviewRepo[]
  [key: string]: unknown
}

export interface CodeReviewComment {
  id: number | string
  runId?: number | string
  idx?: number
  path?: string
  /** 旧版字段别名 */
  file?: string
  line?: number
  startLine?: number
  endLine?: number
  body: string
  /** 后端原始字段名（review_dto.go 的 content），适配层会折叠到 body。 */
  content?: string
  message?: string
  /** 后端当前不返回严重级别，旧字段保留兼容。 */
  severity?: string
  existingCode?: string
  suggestionCode?: string
  truncated?: boolean
  resolved?: boolean
  dismissed?: boolean
  dismissedAt?: string
  dismissedBy?: string
  dismissedReason?: string
  author?: string
  createdAt?: string
  replies?: CodeReviewComment[]
}

export interface CodeReviewReport {
  run: CodeReviewRun
  summary?: string
  comments: CodeReviewComment[]
  stats?: Record<string, number>
}

export interface CodeReviewRepo {
  id: string
  name?: string
  source?: 'remote' | 'local'
  url?: string
  localPath?: string
  branch?: string
  enabled?: boolean
  pushTrigger?: boolean
  apiTrigger?: boolean
  members?: string[]
  schedule?: { mode?: string; intervalHours?: number; at?: string; weekdays?: number[] }
}

export interface CodeReviewBranchesResponse {
  ok?: boolean
  branches: string[]
  error?: string
}

// ───────────────────────────── 导出 / 方案分析 ─────────────────────────────

export interface PlanExportJob {
  id: string
  kind?: 'html' | 'xlsx'
  status: 'queued' | 'running' | 'done' | 'failed' | 'canceled'
  fileName?: string
  size?: number
  period?: string
  profile?: string
  error?: string
  createdAt?: string
  startedAt?: string
  finishedAt?: string
}

export interface PlanExportPeriod {
  period: 'week' | 'month'
  value: string
  from?: string
  to?: string
  label?: string
}

export interface PlanExportPeriodsResponse {
  ok?: boolean
  periods: PlanExportPeriod[]
  profile?: string
}

export interface PlanModelAnalysisRow {
  model: string
  profile?: string
  requests?: number
  inputTokens?: number
  outputTokens?: number
  weighted?: number
  /** 原始 Token（未乘倍率）。 */
  raw?: number
  /** 计权消耗占比 0..1。 */
  billShare?: number
  /** 累计计权占比 0..1。 */
  cumShare?: number
  /** 实际倍率（计权 / 原始）。 */
  effRate?: number
  cost?: number
  share?: number
}

export interface PlanModelAnalysisSummary {
  requests?: number
  input?: number
  output?: number
  cacheWrite?: number
  cacheRead?: number
  total?: number
  weighted?: number
  activeUsers?: number
  daysWithData?: number
}

export interface PlanModelAnalysis {
  rows?: PlanModelAnalysisRow[]
  topModel?: PlanModelAnalysisRow | null
  top2Share?: number
  /** 模型明细覆盖的计权消耗比例；<0.999 时提示超出保留期部分无法归因。 */
  attribution?: number
  planWeighted?: number
  planRequests?: number
}

export interface PlanModelAnalysisResponse {
  ok?: boolean
  /** 兼容旧形状；Go 实际把明细放在 modelAnalysis.rows。 */
  rows?: PlanModelAnalysisRow[]
  window?: string
  windowLabel?: string
  profile?: string
  profileName?: string
  from?: string
  to?: string
  generatedAt?: string
  summary?: PlanModelAnalysisSummary
  modelAnalysis?: PlanModelAnalysis
}

// ───────────────────────────── 设置（config） ─────────────────────────────

export interface ProxyConfig {
  timeout: number
  streamTimeout: number
  maxRetries: number
  retryDelay: number
  retryableStatusCodes: number[]
  maxConcurrentPerUser: number
  rateLimitPerMinute: number
  circuitBreakerFailures: number
  circuitBreakerCooldown: number
  rateLimitFallbackSeconds: number
  streamIdleTimeout: number
  stickySessionTtlSeconds: number
  /** 每 IP 每分钟最大请求数（0 = 不限制）。 */
  ipRateLimitPerMinute?: number
  /** 请求体上限（字节，0 = 不限制）。 */
  maxRequestBodyBytes?: number
  /** 上传预算：允许的尝试次数（0 = 关闭预算）。 */
  uploadBudgetAttempts?: number
  /** 上传预算：每次重试可增长的请求体倍数。 */
  uploadBudgetBytesMult?: number
  /** 上传预算：触发预算的最小请求体（字节）。 */
  uploadBudgetMinBytes?: number
}

/** 方案成员（方案内分配的虚拟 Key）。 */
export interface ProfileMember {
  key: string
  disabled?: boolean
  expiresAt?: string | null
  dailyTokenLimit?: number | null
}

export interface ModelRate {
  peak: number
  offPeak: number
}

export interface PeakHour {
  start: string
  end: string
}

export interface ProfileConfig {
  upstream: string
  allowedModels: string[]
  users: Record<string, ProfileMember>
  suffix: string
  isDefault?: boolean
  modelAliases: Record<string, string>
  billingType: BillingType
  peakHours: PeakHour[]
  peakModelAliases: Record<string, string>
  protocol: Protocol
  modelContextWindows: Record<string, number>
  peakQuotaRate: number
  offPeakQuotaRate: number
  modelMultimodal: Record<string, boolean>
  imageBridge: { model?: string }
  modelQuotaRates: Record<string, ModelRate>
  quotaPool?: string
  cacheReadQuotaRate: number
  pointsEligible?: boolean
  pointPeakRate?: number | null
  pointOffPeakRate?: number | null
  pointsBillingFactor?: number
  pointModelRates?: Record<string, ModelRate>
  pointTags?: string[]
  /** Responses 出站端点（仅 responses 方案） */
  responsesPath?: string
  /** "auto"（默认）| "always" | "off"，旧版三态兼容策略 */
  toolPatternCompat?: string
  /** 允许点数成员直连（/后缀/ 绕过方案组调度） */
  allowDirectConnect?: boolean
  contextWindow?: number
}

export interface GlobalUser {
  username: string
  expiresAt?: string | null
  disabled?: boolean
  superUser?: boolean
}

export interface AutoQuotaAdjustConfig {
  enabled: boolean
  evaluationPeriodDays: number
  hitThreshold: number
  triggerRate: number
  increaseFactor: number
  safetyFactor: number
  maxIncreaseFactor: number
  maxAutoQuota: number
  cooldownDays: number
}

export interface NotifierConfig {
  enabled: boolean
  minIntervalSeconds: number
  notifyRecovery: boolean
  feishuWebhook: string
  dingtalkWebhook: string
  wecomWebhook: string
  serverchanSendKey: string
  barkServer: string
  barkDeviceKey: string
  smtpHost: string
  smtpPort: number
  smtpSecure: boolean
  smtpUser: string
  smtpPass: string
  smtpFrom: string
  smtpFromName: string
  smtpTo: string
  smtpInsecure: boolean
}

export interface QuotaPool {
  label: string
  dailyTokenLimit: number | null
  users: Record<string, { dailyTokenLimit: number | null }>
}

export interface CheckInConfig {
  enabled: boolean
  minTokens: number
  maxTokens: number
  pointMinPoints: number
  pointMaxPoints: number
}

export interface QuotaRequestConfig {
  enabled: boolean
  weeklyLimit: number
}

export interface ProductionTrackingConfig {
  enabled: boolean
  storeFilePaths?: string[]
  fileTools?: string[]
  alerts?: Record<string, unknown>
}

export interface ScheduleRule {
  days: number[]
  start: string
  end: string
  group: string
  protocol?: Protocol
  enabled?: boolean
  note?: string
}

export interface ScheduleGroupsConfig {
  anthropic: Record<string, { protocol: Protocol; members: string[] }>
  responses: Record<string, { protocol: Protocol; members: string[] }>
}

export interface ScheduleOverrideConfig {
  group?: string
  until?: string
  protocol?: Protocol
}

export interface CodeReviewConfig {
  enabled: boolean
  ocrPath?: string
  ocrConfigMode?: string
  workspaceDir?: string
  perRepoDiskLimitMB?: number
  maxParallelJobs: number
  defaultTimeoutMinutes?: number
  defaultConcurrency?: number
  defaultEffort?: string
  defaultMaxTokensBudget?: number
  autoResumeRounds?: number
  llmRequestTimeoutSeconds?: number
  coldStartCommits: number
  dailyTokenBudget: number
  runRetentionDays: number
  keepRunsPerRepo: number
  storeComments?: boolean
  notifyOn: string
  webhookSecret?: string
  webhookDebounceSeconds: number
  notifyCommitAuthor?: boolean
  notifyMembers?: string[]
  providerKey?: string
  providerProfile?: string
  providerName?: string
  providerUrl?: string
  providerProtocol?: string
  providerModel?: string
  background?: string
  language?: string
  exclude?: string[]
  apiKeys?: string[]
  repos: CodeReviewRepo[]
}

export interface UpstreamProviderConfig {
  enabled: boolean
  keySource: 'auto' | 'profile' | 'inline' | 'member'
  apiKey?: string
  profileSuffix?: string
  memberKey?: string
  baseUrl?: string
  label?: string
  extra?: Record<string, unknown>
}

export interface UpstreamQuotaConfig {
  enabled: boolean
  autoRefreshMinutes: number
  cacheSeconds: number
  timeoutMs: number
  alertPercent: number
  providers: Record<string, UpstreamProviderConfig>
  sites?: UpstreamSiteConfig[]
}

export interface PointSettings {
  defaultPeriod: BudgetPeriod
  allowSelfSelect: boolean
  cacheReadFactor: number
  cacheWriteFactor: number
}

export interface PointBudgetConfig {
  enabled: boolean
  budgetPoints: number
  period: BudgetPeriod
  startsAt?: string | null
  note?: string
  billingFactor?: number
}

export interface ProfilePointLimitEntry {
  enabled: boolean
  points: number
  period: BudgetPeriod
  startsAt?: string | null
}

export interface ProfilePointLimit {
  total?: Omit<ProfilePointLimitEntry, 'enabled'> & { enabled: boolean }
  users: Record<string, ProfilePointLimitEntry>
}

export interface ImageBridgeConfig {
  profile?: string
}

/** 完整 dashboard 配置（对应旧版 config.json）。 */
export interface AppConfig {
  port: number
  dashboardPassword?: string
  proxy: ProxyConfig
  profiles: Record<string, ProfileConfig>
  users: Record<string, GlobalUser>
  autoQuotaAdjust?: AutoQuotaAdjustConfig
  defaultProfileGroup?: string[]
  responsesProfileGroup?: string[]
  restrictGroupSuffix?: boolean
  notifier: NotifierConfig
  quotaPools: Record<string, QuotaPool>
  checkIn: CheckInConfig
  quotaRequest: QuotaRequestConfig
  productionTracking?: ProductionTrackingConfig
  scheduleGroups: ScheduleGroupsConfig
  scheduleRules: Record<Protocol, ScheduleRule[]>
  scheduleOverride?: Record<string, ScheduleOverrideConfig>
  codeReview: CodeReviewConfig
  upstreamQuota: UpstreamQuotaConfig
  pointSettings: PointSettings
  pointBudgets: Record<string, PointBudgetConfig>
  profilePointLimits: Record<string, ProfilePointLimit>
  imageBridge?: ImageBridgeConfig
}

/**
 * 设置视图（GET /api/settings，OpenAPI SettingsView）。
 * 服务端只下发「当前激活方案」的扁平字段 + 各配置列表；扩展字段（峰谷/倍率/多模态等）
 * 仍随 SettingsView 的 additionalProperties 下发，见 src/api/settings-model.ts 的归一化。
 */
export interface SettingsView {
  upstream?: string
  proxy?: ProxyConfig
  allowedModels?: string[]
  modelAliases?: Record<string, string>
  peakModelAliases?: Record<string, string>
  profileUsers?: Record<string, ProfileMember>
  profileAssignments?: Record<string, Record<string, ProfileMember>>
  globalUsers?: Record<string, GlobalUser>
  activeProfile?: string
  profiles?: SettingsProfileDetail[]
  quotaPools?: SettingsQuotaPool[]
  pointSettings?: PointSettings
  pointBudgets?: Record<string, PointBudgetConfig>
  profilePointLimits?: Record<string, ProfilePointLimit>
  defaultProfileGroup?: string[]
  responsesProfileGroup?: string[]
  selectedProfileSuffix?: string
  circuitBreaker?: {
    state?: 'CLOSED' | 'OPEN' | 'HALF_OPEN' | 'UNKNOWN'
    failureCount?: number
    totalSuccesses?: number
    totalFailures?: number
    cooldownRemaining?: number
  }
  port?: number
  hasPassword?: boolean
  profileQuota?: Record<string, unknown>
  autoQuotaAdjust?: AutoQuotaAdjustConfig
  checkIn?: CheckInConfig
  quotaRequest?: QuotaRequestConfig
  schedule?: ScheduleViewState
  codeReview?: Record<string, unknown>
  imageBridgeProfile?: string
  notifier?: NotifierConfig
  [key: string]: unknown
}

/** 设置页方案摘要（OpenAPI ProfileSummary）。 */
export interface SettingsProfileSummary {
  name: string
  suffix: string
  protocol?: Protocol
  billingType?: BillingType
  upstream?: string
  pointsEligible?: boolean
  quotaPool?: string
  isDefault?: boolean
  memberCount?: number
  [key: string]: unknown
}

/**
 * 设置页方案详情（GET /api/settings 的 profiles[]，与旧版 listProfiles() 同源）：
 * 在摘要之外带全部可编辑字段，方案表单因此可以直接编辑任意方案，无需先切换。
 */
export interface SettingsProfileDetail extends SettingsProfileSummary {
  pointTags?: string[]
  responsesPath?: string
  userCount?: number
  allowedModels?: string[]
  modelAliases?: Record<string, string>
  peakModelAliases?: Record<string, string>
  modelContextWindows?: Record<string, number>
  modelMultimodal?: Record<string, boolean>
  imageBridge?: { enabled?: boolean; model?: string; [key: string]: unknown }
  contextWindow?: number
  peakHours?: PeakHour[]
  peakQuotaRate?: number
  offPeakQuotaRate?: number
  modelQuotaRates?: Record<string, { peak?: number; offPeak?: number }>
  pointPeakRate?: number | null
  pointOffPeakRate?: number | null
  pointModelRates?: Record<string, { peak?: number | null; offPeak?: number | null }>
  pointsBillingFactor?: number
  cacheReadQuotaRate?: number
  /** 允许点数成员直连（/后缀/ 绕过方案组调度） */
  allowDirectConnect?: boolean
  configured?: boolean
  inDefaultGroup?: boolean
  groupOrder?: number
  inResponsesGroup?: boolean
  responsesGroupOrder?: number
  users?: Record<string, ProfileMember>
}

/** 设置页额度池（服务端下发数组形态；name 为池键）。 */
export interface SettingsQuotaPool extends QuotaPool {
  name: string
  pool?: string
  /** 引用该额度池的方案名列表（GET /api/settings 的 quotaPools 视图）。 */
  profiles?: string[]
  userLimits?: Record<string, { dailyTokenLimit: number }>
  [key: string]: unknown
}

/** 调度状态（GET /api/settings 的 schedule 字段与 GET /api/schedule 同源）。 */
export interface ScheduleViewState {
  protocols?: Partial<
    Record<
      Protocol,
      {
        groups?: Record<string, { protocol?: Protocol; members?: string[] }>
        rules?: ScheduleRule[]
        override?: { group?: string; until?: string } | null
        activeGroup?: string
        inPeak?: boolean
        [key: string]: unknown
      }
    >
  >
  [key: string]: unknown
}

/** POST /api/settings 请求体（OpenAPI SettingsUpdateRequest；只接受显式列出的字段）。 */
export interface SettingsUpdateRequest {
  profileName?: string
  profileSuffix?: string
  upstream?: string
  proxy?: ProxyConfig
  allowedModels?: string[]
  modelAliases?: Record<string, string>
  peakModelAliases?: Record<string, string>
  users?: Record<string, unknown>
  imageBridgeProfile?: string
  autoQuotaAdjust?: AutoQuotaAdjustConfig
  checkIn?: CheckInConfig
  quotaRequest?: QuotaRequestConfig
  imageBridge?: ImageBridgeConfig
  [key: string]: unknown
}

/** POST /api/profile/save 请求体：方案基础字段 + 扩展字段（backed by additionalProperties）。 */
export interface ProfileSaveRequest {
  profile: string
  upstream?: string
  allowedModels?: string[]
  suffix?: string
  modelAliases?: Record<string, string>
  billingType?: BillingType
  protocol?: Protocol
  quotaPool?: string
  responsesPath?: string
  [key: string]: unknown
}

export interface ProfileTestResult {
  ok: boolean
  status?: number
  latencyMs?: number
  model?: string
  message?: string
}

export interface QuotaPoolSaveRequest {
  pool: string
  label?: string
  dailyTokenLimit?: number | null
  users?: Record<string, { dailyTokenLimit: number | null }>
  [key: string]: unknown
}

/** POST /api/quota/daily-op：今日临时额度（bonus 为覆盖而非累加）。 */
export interface QuotaDailyOpRequest {
  pool: string
  user: string
  action: 'bonus' | 'reset' | 'clear'
  /** bonus 必填：0..10000000000 的整数 token。 */
  amount?: number
  /** YYYY-MM-DD，缺省为服务端今日。 */
  date?: string
}

export interface QuotaDailyOpRow {
  pool?: string
  userKey?: string
  date?: string
  bonus?: number
  resetBaseline?: number
  resetTime?: string
}

export interface QuotaDailyOpResult extends OkResult {
  dailyOp?: QuotaDailyOpRow
  resetBaselineWeighted?: number
  cleared?: boolean
}

// ───────────────────────────── 操作日志 / 加量申请 / 通知 ─────────────────────────────

export interface AuditLogRow {
  id: number | string
  time: string
  actor?: string
  action?: string
  target?: string
  detail?: string
  ip?: string
  category?: 'auth' | 'system' | 'admin' | 'checkin' | 'request' | string
}

export interface AuditLogResponse {
  ok?: boolean
  rows: AuditLogRow[]
  total?: number
  limit?: number
  offset?: number
}

export type QuotaRequestStatus = 'pending' | 'handled' | 'rejected'

export interface QuotaRequestItem {
  id: number | string
  status: QuotaRequestStatus
  reason: string
  pool?: string
  poolLabel?: string
  user?: string
  user_name?: string
  userKey?: string
  username?: string
  amount?: number
  amountTokens?: number
  createdAt: string
  handledAt?: string
  adminNote?: string
}

export interface QuotaRequestsResponse {
  ok?: boolean
  rows: QuotaRequestItem[]
  total?: number
  pending?: number
}

export interface NotificationItem {
  id: number | string
  title: string
  body?: string
  content?: string
  createdAt: string
  published?: boolean
  kind?: string
  noticeType?: string
  targetType?: 'all' | 'selected' | string
  targetKeys?: string[]
  status?: 'draft' | 'published' | string
  publishedAt?: string | null
  createdBy?: string
  /** 成员端是否已读 */
  read?: boolean
}

export interface NotificationsResponse {
  ok?: boolean
  rows: NotificationItem[]
  users?: { key?: string; username?: string }[]
  total?: number
  unread?: number
}

export interface NotificationSaveRequest {
  id?: number | string
  title: string
  body: string
  published?: boolean
}

// ───────────────────────────── 数据管理 ─────────────────────────────

export interface DataImportPreview {
  ok?: boolean
  sourceHash?: string
  summary?: Record<string, unknown>
  sourceProfiles?: { suffix: string; matchedTarget: string | null }[]
  conflicts?: { kind: string; id: string; reason?: string }[]
  counts?: Record<string, number>
  warnings?: string[]
}

export interface DataImportApplyRequest {
  data?: unknown
  sourceHash: string
  mode: 'merge' | 'replace'
  profileMap?: Record<string, string | null>
  password?: string
}

export interface StatsCleanupItem {
  user?: string
  user_name?: string
  model?: string
  rows?: number
  tokens?: number
  oldest?: string
  newest?: string
}

// ───────────────────────────── 方案组调度 ─────────────────────────────

/** /api/schedule 返回的调度状态（protocols.anthropic/responses 内含 groups/rules/override/activeGroup/inPeak）。 */
export type ScheduleResponse = ScheduleViewState

// ───────────────────────────── 成员页 /my-usage ─────────────────────────────

export interface MyQuotaInfo {
  limit: number
  used: number
  remaining: number
  bonus?: number
  rawUsed?: number
  rate?: number | null
  inPeak?: boolean
  resetApplied?: boolean
  autoAdjusted?: boolean
  cacheReadQuotaRate?: number
  cacheInInput?: boolean
  pointsMode?: boolean
  poolMode?: boolean
  unlimited?: boolean
  /** 今日缓存命中 Token（用于「计权折算」提示） */
  cacheRead?: number
  /** 今日额度被重置的时间（RFC3339），无重置时为空 */
  resetAt?: string
  nextRateChange?: { at: string; toPeak: boolean; rate?: number }
}

export interface MyTodayInfo {
  total: number
  requests: number
  input: number
  output: number
  cacheWrite: number
  cacheRead: number
}

export interface MyPointsInfo {
  enabled: boolean
  unitTokens: number
  usedPoints: number
  /** 本期计权 Token（billing-weighted，点数 = 该值 ÷ unitTokens） */
  usedWeightedTokens?: number
  /** 本期已过天数（用于日均推算） */
  periodElapsedDays?: number
  avgDailyPoints?: number
  /** 预计耗尽日期（YYYY-MM-DD），余额充足或用量为 0 时为空 */
  projectedExhaustDate?: string
  budgetPoints: number
  overPoints?: number
  exhausted?: boolean
  periodStart?: string
  periodEnd?: string
  startsAt?: string | null
  cacheReadFactor?: number
  cacheWriteFactor?: number
}

export interface MyCheckInInfo {
  available: boolean
  enabled?: boolean
  /** points = 点数模式（签到得点），quota = 额度池模式（签到得额度） */
  mode?: 'points' | 'quota' | string
  streak: number
  totalCheckIns: number
  totalTokens: number
  totalPoints?: number
  checkedInToday: boolean
  todayAmount: number
  todayPoints?: number
  todayPools?: string[]
  minTokens: number
  maxTokens: number
  minPoints?: number
  maxPoints?: number
}

export interface MyQuotaRequestInfo {
  available: boolean
  enabled?: boolean
  weeklyLimit: number
  remaining: number
  todaySubmitted: boolean
  handledThisWeek: number
  pools: { name: string; label: string; limited: boolean }[]
  myRecent: {
    status: QuotaRequestStatus
    reason: string
    poolLabel?: string
    createdAt: string
    adminNote?: string
  }[]
}

export interface MyProfileQuota {
  limit: number
  used: number
  remaining: number
  pct: number
  isDefault?: boolean
  isPool?: boolean
  poolProfiles?: string[]
  protocol?: Protocol
  rate?: number | null
  inPeak?: boolean
  bonus?: number
  resetApplied?: boolean
  rawUsed?: number
  /** 今日缓存命中 Token（用于「计权折算」提示） */
  cacheRead?: number
  /** 今日额度被重置的时间（RFC3339），无重置时为空 */
  resetAt?: string
  nextRateChange?: { at: string; toPeak: boolean; rate?: number }
  type?: string
  cacheInInput?: boolean
  cacheReadQuotaRate?: number
  name?: string
  suffix?: string
}

export interface MyModelUsage {
  requests: number
  total: number
  weighted?: number
  billingWeighted?: number
  rate?: number | null
  profile?: string
}

export interface MyRateCardRow {
  model: string
  peak: number
  offPeak: number
  pointRate?: number
  pointPeak?: number
  pointOffPeak?: number
  contextWindow?: number
  multimodal?: boolean
  profile?: string
}

export interface HeatmapDay {
  date: string
  total: number
  weighted?: number
  requests: number
}

export interface HeatmapData {
  startDate: string
  endDate: string
  days: HeatmapDay[]
  summary: {
    activeDays: number
    totalTokens: number
    longestStreak: number
    maxDay?: { date: string; total: number }
  }
}

export interface PreferredProfileInfo {
  suffix: string
  name: string
  active?: boolean
  reason?: string
}

/** 首选方案里的一个模型级点数倍率。 */
export interface PointModelRate {
  model: string
  peak: number
  offPeak: number
}

/** 首选方案下拉的一个选项（后端 plans 明细）。 */
export interface MyPreferredPlan extends PreferredProfileInfo {
  protocol?: Protocol
  isDefault?: boolean
  billingType?: string
  pointsEligible?: boolean
  /** 高峰倍率 */
  peak?: number
  /** 低谷倍率 */
  offPeak?: number
  pointPeak?: number
  pointOffPeak?: number
  /** 点数模式：按模型的峰/谷点数倍率，口径与计费一致（配置了模型级就整体生效，未配置的一侧为 ×1） */
  modelRates?: PointModelRate[]
  /** 点数模式：方案级默认倍率，只对没有模型级配置的模型生效 */
  pointDefault?: { peak: number; offPeak: number; set: boolean }
  /** 点数模式：对该成员真正生效的方案点数上限（额度池限额对点数成员无效，后端不再下发） */
  pointCap?: { scope: 'user' | 'total'; points: number; period: string }
  cacheReadQuotaRate?: number
  /** 额度池上限（Token） */
  limit?: number
  /** 本人上限（Token） */
  userLimit?: number
  quotaPool?: string
  quotaPoolLabel?: string
  inPeak?: boolean
  tags?: string[]
  /** 直连地址，形如 https://host/suffix */
  directUrl?: string
  /** 该方案是否显式开放了 /后缀/ 直连（额度池模式） */
  directConnect?: boolean
  /** 方案是否在方案组内（点数模式下组内方案默认未开放直连） */
  inGroup?: boolean
}

/** 点数统计里的一行（按模型 / 按方案）。 */
export interface MyPointStatEntry {
  name?: string
  profile?: string
  model?: string
  protocol?: string
  points: number
  requests: number
}

export interface MyPointStats {
  days?: number
  from?: string
  to?: string
  unitTokens?: number
  /** 最近 30 天（已按天补齐） */
  daily: { date: string; points: number; requests: number }[]
  totalPoints: number
  avgDailyPoints: number
  todayPoints: number
  activeDays: number
  peakDay?: { date: string; points: number } | null
  requests: number
  billingWeightedTokens?: number
  byModel: Record<string, MyPointStatEntry>
  byProfile: Record<string, MyPointStatEntry>
  topProfiles: MyPointStatEntry[]
  topModels: MyPointStatEntry[]
}

/** analysis 分区按方案聚合的一行。 */
export interface MyProfileStat {
  requests: number
  tokens: number
  points: number
  cacheRead?: number
  cacheWrite?: number
  weighted?: number
  billingWeightedTokens?: number
  todayRequests?: number
  todayTokens?: number
  todayPoints?: number
}

/** analysis 分区按方案 + 模型聚合的一行（旧版模型表口径）。 */
export interface MyModelStat {
  profile: string
  profileName: string
  model: string
  protocol?: string
  requests: number
  inputTokens: number
  outputTokens: number
  cacheRead: number
  cacheWrite: number
  total: number
  weighted: number
  billingWeightedTokens?: number
  points: number
  rate: number
  rateIsDefault?: boolean
  inPeak?: boolean
}

/** 额度提示条（quotaNotice），tone 决定左侧色条。 */
export interface MyQuotaNotice {
  kind: string
  tone?: 'plain' | 'accent' | 'warn' | 'bad'
  title: string
  text: string
}

export interface MyPreferredProfiles {
  selfSelect: boolean
  anthropic: PreferredProfileInfo
  responses: PreferredProfileInfo
  plans: Record<Protocol, MyPreferredPlan[]>
  auto?: Record<
    Protocol,
    { available: boolean; groupName?: string; headName?: string; inPeak?: boolean }
  >
}

/** GET /api/my-usage */
export interface MyUsageResponse {
  username: string
  profile: string
  availableProfiles: ProfileSummary[]
  quota: MyQuotaInfo
  today: MyTodayInfo
  usageRange?: { start: string; end: string; label?: string }
  points?: MyPointsInfo
  pointStats?: MyPointStats
  /** 额度提示条（临时加量 / 计权折算 / 今日已重置 / 点数耗尽 / 池护栏） */
  quotaNotice?: MyQuotaNotice[]
  pointHourly?: Record<string, number>
  checkin?: MyCheckInInfo
  quotaRequest?: MyQuotaRequestInfo
  preferredProfiles?: MyPreferredProfiles
  profileQuotas?: MyProfileQuota[]
  rateCard?: MyRateCardRow[]
  rateCards?: MyRateCardRow[]
  profileStats?: Record<string, MyProfileStat>
  /** analysis 分区按方案 + 模型的明细（含缓存/倍率/点数），旧版模型表用 */
  modelRows?: MyModelStat[]
  models?: Record<string, MyModelUsage>
  clients?: Record<string, MyModelUsage>
  hourly?: Record<string, UsageRow>
  trend?: Record<string, { total: number; points?: number }>
  heatmap?: HeatmapData
  leaderboard?: Record<string, unknown>
  /** 代码评审未解决意见数（我的用量侧栏角标） */
  pending?: number
  /** 代码评审摘要（section=review 时由后端返回） */
  review?: {
    available?: boolean
    enabled?: boolean
    repoCount?: number
    unread?: number
    lastSeenAt?: string
    note?: string
  }
  production?: { available: boolean /** 其他字段在 production/me 单独拉取 */ }
}

/** GET /api/production/me 成员产出画像。 */
export interface MyProductionTotals {
  net_lines: number
  files: number
  fail_rate: number | null
  rewrite_rate: number | null
  tool_calls?: number
  edit_count?: number
  lines_add?: number
  lines_del?: number
  edit_errors?: number
  verify_runs?: number
  output_tokens?: number
  verify_density?: number | null
  token_per_line?: number | null
}

export interface MyProductionProfile {
  available: boolean
  reason?: string
  range?: string
  from?: string
  to?: string
  userKey?: string
  userName?: string
  totals?: MyProductionTotals
  days?: { date: string; la: number; ld: number; edits: number; errs: number }[]
  files?: { path: string; edits: number; lines_add: number }[]
  languages?: { ext: string; lines_add: number; edits: number }[]
  tools?: { tool: string; calls: number; file_edits: number; lines_add: number }[]
  filesTruncated?: boolean
  /** 缓存健康度（缓存读 / (缓存读+输入)） */
  health?: {
    userKey?: string
    userName?: string
    cacheRead: number
    inputTokens: number
    ratio: number
    advice: string
  }
  /** 空转提示：有 Token 消耗但没有工具产出 */
  idle?: { active: boolean; tokens: number; window?: string; windowLabel?: string; message: string }
  advice?: string[]
  rows?: {
    netLines?: number
    files?: number
    failRate?: number
    rewriteRate?: number
    verifyDensity?: number
    tokenPerLine?: number
  }[]
}

/** 评审意见（/api/my-review/run 返回）。 */
export interface MyReviewComment {
  id: number | string
  idx?: number
  path?: string
  file?: string
  startLine?: number
  endLine?: number
  content?: string
  message?: string
  existingCode?: string
  suggestionCode?: string
  thinking?: string
  truncated?: boolean
  dismissed?: boolean
  dismissReason?: string
  dismissedBy?: string
}

/** GET /api/my-usage/requests 请求明细行。 */
export interface MyRequestRow {
  id: number | string
  time: string
  day?: string
  model?: string
  profile?: string
  profileName?: string
  protocol?: string
  client?: string
  turnKind?: string
  inputTokens?: number
  outputTokens?: number
  cacheReadTokens?: number
  cacheCreationTokens?: number
  weightedTokens?: number
  billingWeightedTokens?: number
  pointRate?: number
  points?: number
  durationMs?: number
  reasoningEffort?: string
  pointsMode?: boolean
  status?: string
  statusCode?: number
}

export interface MyRequestsResponse {
  items: MyRequestRow[]
  cursor?: string | null
  hasMore?: boolean
  total?: number
  /** 两种计费模式都会记录请求；保留供旧服务端兼容 */
  enabled?: boolean
  billingMode?: 'points' | 'quota' | string
  summary?: {
    points?: number
    billingWeightedTokens?: number
    requests?: number
    inputTokens?: number
    outputTokens?: number
  }
  retentionDays?: number
  range?: { start?: string; end?: string }
}

/** GET /api/my-activity 会话行（含评分）。 */
export interface MyActivityRow extends SessionRow {
  id: string | number
  start: string
  end?: string
  turns?: number
}

export interface MyActivityResponse {
  rows: MyActivityRow[]
  thresholds?: SessionThresholds
  range?: string
  summary?: Record<string, number>
}

export interface LeaderboardRow {
  rank: number
  name: string
  value: number
  unit?: string
  isMe?: boolean
  userKey?: string
  sampleOk?: boolean
  lowSample?: boolean
  tier?: string
  detail?: Record<string, number>
}

export interface LeaderboardResponse {
  rows: LeaderboardRow[]
  dimension?: string
  dimensionLabel?: string
  unit?: string
  hint?: string
  window?: string
  me?: { rank: number; value: number }
  note?: string
  sample?: { minRequests?: number }
  cohort?: { active?: number; qualified?: number; total?: number; listed?: number }
  dimensions?: {
    key: string
    label: string
    unit?: string
    available?: boolean
    minSample?: number
  }[]
}

export interface MyReviewRun extends CodeReviewRun {
  repoName?: string
  /** 评审意见数 / 耗时（OpenAPI ReviewRun 与旧版字段并存） */
  commentsCount?: number
  elapsedMs?: number
}

export interface MyReviewResponse {
  pending: number
  runs: MyReviewRun[]
  emailGate?: boolean
  note?: string
}

/** 成员通知偏好（POST /api/my-notify）。 */
export interface MemberNotifyPrefs {
  enabled?: boolean
  email?: string
  feishuWebhook?: string
  dingtalkWebhook?: string
  wecomWebhook?: string
  serverchanSendKey?: string
  barkServer?: string
  barkDeviceKey?: string
}

export interface MyNotifyConfig {
  email?: string
  webhook?: string
  feishuWebhook?: string
  enabled?: boolean
  [key: string]: unknown
}

export interface MyNotificationsResponse {
  items: NotificationItem[]
  unread?: number
}

/** GET /api/leaderboard 支持的维度 / 窗口（旧版 7 维度 × 今日/7天/30天）。 */
// 与 cc-team-go 成员排行榜一致：维度 requests/tokens/cacheRate/output，窗口 today/week/30d。
export const LEADERBOARD_DIMENSIONS = [
  { key: 'requests', label: '请求数' },
  { key: 'tokens', label: '总用量' },
  { key: 'cacheRate', label: '缓存命中率' },
  { key: 'output', label: '输出 Tokens' },
] as const

export const LEADERBOARD_WINDOWS = [
  { key: 'today', label: '今日' },
  { key: 'week', label: '本周' },
  { key: '30d', label: '近 30 天' },
] as const

// ───────────────────────────── setup / 接入指南 ─────────────────────────────

export interface SetupScriptResponse {
  script: string
  filename?: string
}

/** 前端路由 query 的筛选参数（dashboard / my-usage 共用）。 */
export interface DashboardFilters {
  protocol: '' | 'anthropic' | 'responses'
  profile: string
  user: string
  start: string
  end: string
  metric: 'tokens' | 'requests'
}
