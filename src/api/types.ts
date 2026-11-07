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

/** 方案倍率看板行。 */
export interface ModelRateBoardRow {
  model: string
  peak: number
  offPeak: number
  profiles?: string[]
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
}

export interface ConcurrencyResponse {
  from: string
  to: string
  granularity: 'second' | 'minute'
  bucketMs: number
  current: number
  summary: { avg: number; peak: number; requests: number }
  points: ConcurrencyPoint[]
}

export type UpstreamSiteStatus = 'ok' | 'warn' | 'error' | 'unknown' | 'disabled'

/** 上游额度站点（字段随 provider 变化，统一按可选展平）。 */
export interface UpstreamSite {
  key: string
  provider: string
  label: string
  enabled?: boolean
  status?: UpstreamSiteStatus
  balance?: number | null
  currency?: string
  used?: number | null
  limit?: number | null
  percent?: number | null
  unlimited?: boolean
  windows?: { key: string; label?: string; used?: number; limit?: number; percent?: number }[]
  detail?: string
  error?: string
  lastCheckedAt?: string
  /** 任意 provider 附加字段 */
  extra?: Record<string, unknown>
}

export type UpstreamQuotaProviderResult = components['schemas']['UpstreamQuotaProviderResult']

/** /api/upstream-quota 快照：providers 是 providerId → 结果 的映射。 */
export interface UpstreamQuotaResponse {
  generatedAt?: string
  updatedAt?: string
  enabled?: boolean
  refreshing?: boolean
  providers?: Record<string, UpstreamSite>
  sites?: UpstreamSite[]
  note?: string
  [key: string]: unknown
}

export interface UpstreamQuotaConfigResponse {
  ok?: boolean
  config: UpstreamQuotaConfig
  catalog?: Record<string, unknown>
}

// ───────────────────────────── 点数预算 ─────────────────────────────

export interface PointBudgetUser {
  username: string
  key: string
  disabled?: boolean
  preferred?: { anthropic?: string; responses?: string }
  budget: {
    enabled: boolean
    budgetPoints: number
    period: BudgetPeriod
    startsAt?: string | null
    note?: string
    billingFactor?: number
  }
  usage: { usedPoints: number; usedPointsExact?: number }
  remainingPoints: number
  remainingPointsExact?: number
  pct: number
  periodStart?: string
  periodEnd?: string
}

export interface PointBudgetsResponse {
  ok?: boolean
  rows: PointBudgetUser[]
  settings?: PointSettings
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
  files: number
  lines_add: number
  lines_del: number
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
  files: { file_path: string; la: number; ld: number }[]
  languages: { ext: string }[]
  tools: { tool: string; calls: number; file_edits: number }[]
  days: { date: string; la: number; ld: number }[]
}

export type SessionGrade = 'good' | 'warn' | 'bad' | 'unknown'

export interface SessionRow {
  id?: string | number
  user?: string
  user_name?: string
  client?: string
  model?: string
  profile?: string
  start?: string
  end?: string
  time?: string
  date?: string
  durationMs?: number
  requests?: number
  inputTokens?: number
  outputTokens?: number
  cacheReadTokens?: number
  newInputPerTurn?: number
  cacheRate?: number
  failRate?: number
  grade?: SessionGrade
  gradeLabel?: string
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
}

// ───────────────────────────── 代码评审 ─────────────────────────────

export interface CodeReviewRun {
  id: number | string
  repo?: string
  repoId?: string
  branch?: string
  status: 'queued' | 'running' | 'success' | 'failed' | 'cancelled' | 'skipped' | string
  statusLabel?: string
  createdAt?: string
  startedAt?: string
  finishedAt?: string
  durationMs?: number
  comments?: number
  pendingComments?: number
  commit?: string
  error?: string
  trigger?: string
  author?: string
}

export interface CodeReviewStatusResponse {
  enabled: boolean
  running: number
  queued: number
  pendingComments?: number
  lastRun?: CodeReviewRun | null
  repos?: number
  nextRuns?: { repo: string; at: string }[]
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
  path?: string
  /** 旧版字段别名 */
  file?: string
  line?: number
  body: string
  message?: string
  severity?: string
  resolved?: boolean
  dismissed?: boolean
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
  branches: string[]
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
  cost?: number
  share?: number
}

export interface PlanModelAnalysisResponse {
  rows: PlanModelAnalysisRow[]
  window?: string
  profile?: string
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
  toolPatternCompat?: boolean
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
  sites?: Record<string, unknown>[]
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
  profiles?: { name: string; suffix?: string }[]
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
  streak: number
  totalCheckIns: number
  totalTokens: number
  checkedInToday: boolean
  todayAmount: number
  todayPools?: string[]
  minTokens: number
  maxTokens: number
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
  nextRateChange?: { at: string; toPeak: boolean; rate?: number }
  type?: string
  cacheInInput?: boolean
  cacheRead?: number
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

export interface MyPreferredProfiles {
  selfSelect: boolean
  anthropic: PreferredProfileInfo
  responses: PreferredProfileInfo
  plans: Record<Protocol, (PreferredProfileInfo & { memberCount?: number; tags?: string[] })[]>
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
  pointStats?: { byModel?: Record<string, number>; byProfile?: Record<string, number> }
  pointHourly?: Record<string, number>
  checkin?: MyCheckInInfo
  quotaRequest?: MyQuotaRequestInfo
  preferredProfiles?: MyPreferredProfiles
  profileQuotas?: MyProfileQuota[]
  rateCard?: MyRateCardRow[]
  rateCards?: MyRateCardRow[]
  profileStats?: Record<string, { requests: number; total: number }>
  models?: Record<string, MyModelUsage>
  clients?: Record<string, MyModelUsage>
  hourly?: Record<string, UsageRow>
  trend?: Record<string, { total: number; points?: number }>
  heatmap?: HeatmapData
  leaderboard?: Record<string, unknown>
  production?: { available: boolean /** 其他字段在 production/me 单独拉取 */ }
}

/** GET /api/my-usage/requests 请求明细行。 */
export interface MyRequestRow {
  id: number | string
  time: string
  model?: string
  profile?: string
  client?: string
  inputTokens?: number
  outputTokens?: number
  cacheReadTokens?: number
  cacheCreationTokens?: number
  points?: number
  durationMs?: number
  status?: string
  statusCode?: number
}

export interface MyRequestsResponse {
  items: MyRequestRow[]
  cursor?: string | null
  hasMore?: boolean
  total?: number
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
}

export interface LeaderboardResponse {
  rows: LeaderboardRow[]
  dimension?: string
  window?: string
  me?: { rank: number; value: number }
  note?: string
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
