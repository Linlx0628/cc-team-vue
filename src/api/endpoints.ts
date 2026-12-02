/**
 * 资源函数：集中封装所有后端端点，视图层不直接拼 URL。
 * 路径与请求体以 cc-team-go/contracts/openapi/openapi.yaml 为准（`pnpm gen:api` 生成 schema.d.ts）。
 * 宽松响应用手写类型（types.ts），结构明确的响应可用生成类型。
 */

import { isMockActive } from './client'
import { apiDelete, apiGet, apiGetQuiet, apiPost, apiPut, apiText, postMultipart } from './client'
import {
  adaptAdminSettings,
  adaptConcurrency,
  adaptLeaderboard,
  adaptMyActivity,
  adaptMyNotify,
  adaptMyProduction,
  adaptMyRequests,
  adaptMyReview,
  adaptPlanExportJobs,
  adaptPlanExportPeriods,
  adaptPlanModelAnalysis,
  adaptPointBudgets,
  adaptReviewRunDetail,
  adaptReviewRuns,
  adaptScheduleResponse,
  adaptSessions,
  adaptUpstreamConfig,
  adaptUpstreamQuota,
  adaptUpstreamRefresh,
} from './adapters'
import type {
  AppConfig,
  AuditLogResponse,
  CodeReviewBranchesResponse,
  CodeReviewReport,
  CodeReviewRunsResponse,
  CodeReviewStatusResponse,
  CodeReviewSettingsView,
  ConcurrencyResponse,
  DataImportApplyRequest,
  DataImportPreview,
  LeaderboardResponse,
  LoginResponse,
  MyActivityResponse,
  MyNotificationsResponse,
  MyNotifyConfig,
  MyProductionProfile,
  MyRequestsResponse,
  MyReviewResponse,
  NotificationItem,
  NotificationsResponse,
  OkResult,
  PlanExportJob,
  PlanExportPeriodsResponse,
  PlanModelAnalysisResponse,
  PointBudgetsResponse,
  PointGrant,
  PointSettings,
  PointUsageRow,
  ProfileSaveRequest,
  ProfileTestResult,
  ProductionCostsResponse,
  ProductionAlertRow,
  ProductionProjectRow,
  ProductionSummaryResponse,
  QuotaDailyOpRequest,
  QuotaDailyOpResult,
  QuotaPoolSaveRequest,
  QuotaRequestItem,
  QuotaRequestsResponse,
  ScheduleResponse,
  ScheduleRule,
  SessionsResponse,
  SettingsUpdateRequest,
  SettingsView,
  StatsCleanupItem,
  StatsPayload,
  UpstreamQuotaConfigResponse,
  UpstreamQuotaResponse,
  UpstreamQuotaSaveRequest,
  UpstreamRefreshResult,
  UserHoursResponse,
} from './types'

// ───────────────────────────── 鉴权 ─────────────────────────────

export function login(password: string): Promise<OkResult> {
  return apiPost<OkResult>('/api/login', { password })
}

export function logout(): Promise<OkResult> {
  return apiPost<OkResult>('/api/logout')
}

export interface SessionProbe {
  authenticated?: boolean
  username?: string
  authDisabled?: boolean
}

/**
 * 会话探测：cc-team-go 实际提供 GET /api/session（始终 200）。
 * mock 模式没有该端点时退回 GET /api/settings 判 401。
 */
export function getSessionProbe(): Promise<SessionProbe> {
  return apiGetQuiet<SessionProbe>('/api/session').catch((error) => {
    if (isMockActive()) {
      return apiGetQuiet<SessionProbe>('/api/settings').then(() => ({
        authenticated: true,
        username: 'admin',
      }))
    }
    throw error
  })
}

// ───────────────────────────── 统计看板 ─────────────────────────────

export interface StatsQuery {
  section?: string
  profile?: string
  protocol?: string
  user?: string
  start?: string
  end?: string
}

function qs(params: object): string {
  const search = new URLSearchParams()
  for (const [key, value] of Object.entries(params as Record<string, unknown>)) {
    if (value !== undefined && value !== null && value !== '') search.set(key, String(value))
  }
  const text = search.toString()
  return text ? `?${text}` : ''
}

export function getStats(query: StatsQuery = {}): Promise<StatsPayload> {
  return apiGet<StatsPayload>(`/api/stats${qs(query)}`)
}

export function getUserHours(user: string, start: string, end: string): Promise<UserHoursResponse> {
  return apiGet<UserHoursResponse>(`/api/user-hours${qs({ user, start, end })}`)
}

/**
 * 并发曲线。cc-team-go 的 window 只接受字符串窗口：
 * today | 7d | 30d | 2h | 30m | 5m（其它值回退 5m），granularity second 会被强制成 minute。
 */
export function getConcurrency(
  granularity: 'second' | 'minute',
  window = '5m',
): Promise<ConcurrencyResponse> {
  return apiGet(`/api/concurrency${qs({ granularity, window })}`).then((raw) =>
    isMockActive() ? (raw as ConcurrencyResponse) : adaptConcurrency(raw),
  )
}

export function clearErrors(): Promise<OkResult & { cleared: number }> {
  return apiPost<OkResult & { cleared: number }>('/api/clear-errors')
}

// ───────────────────────────── 上游额度 ─────────────────────────────

export function getUpstreamQuota(ids?: string): Promise<UpstreamQuotaResponse> {
  return apiGet(`/api/upstream-quota${qs({ ids })}`).then((raw) =>
    isMockActive() ? (raw as UpstreamQuotaResponse) : adaptUpstreamQuota(raw),
  )
}

/** GET /api/notifier：通知渠道配置（管理面）。 */
export function getNotifier(): Promise<Record<string, unknown>> {
  return apiGet('/api/notifier')
}

/**
 * POST /api/upstream-quota/refresh：带 id 只刷一张卡（返回 provider），
 * 不带则全量刷新（返回 snapshot）。调用后快照缓存已被服务端强制更新。
 */
export function refreshUpstreamQuota(id?: string): Promise<UpstreamRefreshResult> {
  return apiPost('/api/upstream-quota/refresh', id ? { id } : {}).then((raw) =>
    isMockActive() ? (raw as UpstreamRefreshResult) : adaptUpstreamRefresh(raw),
  )
}

export function getUpstreamConfig(): Promise<UpstreamQuotaConfigResponse> {
  return apiGet('/api/upstream-quota/config').then((raw) =>
    isMockActive() ? (raw as UpstreamQuotaConfigResponse) : adaptUpstreamConfig(raw),
  )
}

/** 服务端只接受这 7 个顶层字段，多余字段直接 400。 */
export function saveUpstreamConfig(
  config: UpstreamQuotaSaveRequest,
): Promise<UpstreamQuotaConfigResponse> {
  return apiPost('/api/upstream-quota/save', config).then((raw) =>
    isMockActive() ? (raw as UpstreamQuotaConfigResponse) : adaptUpstreamConfig(raw),
  )
}

/** 发起百炼控制台浏览器授权：服务端开一次性 state 会话并返回控制台授权 URL。 */
export interface ConsoleLoginStart {
  ok: boolean
  state: string
  url: string
  notice: string
  loopback: boolean
  noticeSource: 'override' | 'host' | 'fallback'
  expiresInMs: number
  field: string
}

export interface ConsoleLoginPoll {
  ok: boolean
  status: 'pending' | 'saved' | 'error' | 'expired'
  field?: string
  error?: string
}

export function startConsoleLogin(id: string): Promise<ConsoleLoginStart> {
  return apiPost('/api/upstream-quota/console-login/start', { id })
}

/** 轮询授权结果；saved 表示令牌已写入 provider.extra。 */
export function pollConsoleLogin(state: string): Promise<ConsoleLoginPoll> {
  return apiPost('/api/upstream-quota/console-login/poll', { state })
}

export function clearConsoleToken(
  id: string,
): Promise<{ ok: boolean; cleared: boolean; field: string }> {
  return apiPost('/api/upstream-quota/console-login/clear', { id })
}

// ───────────────────────────── 点数预算 ─────────────────────────────

export function getPointBudgets(): Promise<PointBudgetsResponse> {
  return apiGet('/api/point-budgets').then((raw) =>
    isMockActive() ? (raw as PointBudgetsResponse) : adaptPointBudgets(raw),
  )
}

export function savePointBudget(key: string, budget: Record<string, unknown>): Promise<OkResult> {
  return apiPost<OkResult>('/api/point-budget/save', { key, ...budget })
}

export function bulkPointBudget(
  keys: string[],
  budget: Record<string, unknown>,
): Promise<OkResult & { updated: number }> {
  return apiPost('/api/point-budget/bulk', { keys, ...budget })
}

export function savePointSettings(settings: PointSettings): Promise<OkResult> {
  return apiPost<OkResult>('/api/point-budget/settings', settings)
}

/**
 * POST /api/profile-point-limits/save。
 * Go 契约只认 `limits`（`profiles` 是旧字段名，语义不同）；逐成员上限 `users`
 * 不传时服务端会保留原值，避免把成员级封顶清空。
 */
export function saveProfilePointLimits(
  limits: Record<string, { total?: Record<string, unknown> }>,
): Promise<OkResult> {
  return apiPost<OkResult>('/api/profile-point-limits/save', { limits })
}

export function grantPoints(
  key: string,
  points: number,
  expiresAt?: string,
  note?: string,
): Promise<OkResult> {
  return apiPost<OkResult>('/api/point-budget/grant', { key, points, expiresAt, note })
}

export function revokePointsGrant(key: string, id: number): Promise<OkResult> {
  return apiPost<OkResult>('/api/point-budget/grant/revoke', { key, id })
}

export function resetPoints(key: string): Promise<OkResult> {
  return apiPost<OkResult>('/api/point-budget/reset', { key })
}

export function getPointUsage(
  query: { granularity?: string; key?: string; from?: string; to?: string; limit?: number } = {},
): Promise<{ rows: PointUsageRow[] }> {
  return apiGet(`/api/point-usage${qs(query)}`)
}

export function getPointGrants(key: string): Promise<{ rows: PointGrant[] }> {
  return apiGet<{ ok?: boolean; grants?: PointGrant[]; count?: number }>(
    `/api/point-grants${qs({ user: key })}`,
  ).then((raw) => ({ rows: raw.grants ?? [] }))
}

// ───────────────────────────── 产出质量 / 会话 / 成本 ─────────────────────────────

export function getProductionSummary(range = '7d'): Promise<ProductionSummaryResponse> {
  return apiGet<ProductionSummaryResponse>(`/api/production/summary${qs({ range })}`)
}

export function getProductionProjects(range = '7d'): Promise<{ rows: ProductionProjectRow[] }> {
  return apiGet(`/api/production/projects${qs({ range })}`)
}

export function getProductionAlerts(range = '7d'): Promise<{ rows: ProductionAlertRow[] }> {
  return apiGet(`/api/production/alerts${qs({ range })}`)
}

export function markProductionAlertsSeen(id: string | number): Promise<OkResult> {
  return apiPost<OkResult>('/api/production/alerts/seen', { id })
}

export function getProductionAlertsUnread(): Promise<{ idle: number }> {
  return apiGet('/api/production/alerts/unread')
}

export function getProductionCosts(range = '7d'): Promise<ProductionCostsResponse> {
  return apiGet<ProductionCostsResponse>(`/api/production/costs${qs({ range })}`)
}

/** cc-team-go 的产出报告是 HTML 附件，用新窗口下载（cookie 鉴权）。 */
export function productionReportUrl(range = '7d'): string {
  return `/api/production/report${qs({ range })}`
}

export function getProductionUser(key: string, range = '7d'): Promise<Record<string, unknown>> {
  return apiGet(`/api/production/user/${encodeURIComponent(key)}${qs({ range })}`)
}

export function getProductionMe(range = '7d'): Promise<Record<string, unknown>> {
  return apiGet(`/api/production/me${qs({ range })}`)
}

export function getProductionSettings(): Promise<Record<string, unknown>> {
  return apiGet('/api/production/settings')
}

export function saveProductionSettings(settings: Record<string, unknown>): Promise<OkResult> {
  return apiPost<OkResult>('/api/production/settings', settings)
}

export function pruneProduction(days: number): Promise<OkResult> {
  return apiPost<OkResult>('/api/production/prune', { days })
}

export function getSessions(range = '7d', user = '', limit = 500): Promise<SessionsResponse> {
  return apiGet(`/api/sessions${qs({ range, user, limit })}`).then((raw) =>
    isMockActive() ? (raw as SessionsResponse) : adaptSessions(raw),
  )
}

// ───────────────────────────── 代码评审 ─────────────────────────────

export function getReviewStatus(): Promise<CodeReviewStatusResponse> {
  return apiGet<CodeReviewStatusResponse>('/api/code-review/status')
}

export function getReviewRuns(limit = 200): Promise<CodeReviewRunsResponse> {
  return apiGet<CodeReviewRunsResponse>(`/api/code-review/runs${qs({ limit })}`).then((raw) =>
    isMockActive() ? raw : adaptReviewRuns(raw),
  )
}

export function getReviewRun(id: string | number): Promise<{
  run: CodeReviewRunsResponse['rows'][number]
  comments: CodeReviewReport['comments']
}> {
  return apiGet<{
    run: CodeReviewRunsResponse['rows'][number]
    comments: CodeReviewReport['comments']
  }>(`/api/code-review/run${qs({ id, commentsLimit: 500 })}`).then((raw) =>
    isMockActive() ? raw : adaptReviewRunDetail(raw),
  )
}

/** 评审报告由后端直接渲染 HTML（text/html），用 apiText 取回后在新窗口打开。 */
export function getReviewReport(id: string | number): Promise<string> {
  return apiText(`/api/code-review/report${qs({ id })}`)
}

export function getReviewStandard(): Promise<{ standard?: string; ok?: boolean; error?: string }> {
  return apiGet('/api/code-review/standard')
}

export function getReviewSettings(): Promise<CodeReviewSettingsView> {
  return apiGet('/api/code-review/settings')
}

export function saveReviewSettings(settings: Record<string, unknown>): Promise<OkResult> {
  return apiPost<OkResult>('/api/code-review/settings', settings)
}

export function saveReviewRepo(repo: Record<string, unknown>): Promise<OkResult> {
  return apiPost<OkResult>('/api/code-review/repos/save', repo)
}

export function deleteReviewRepo(id: string): Promise<OkResult> {
  return apiPost<OkResult>('/api/code-review/repos/delete', { id })
}

export function getReviewBranches(repo: {
  id?: string
  url?: string
}): Promise<CodeReviewBranchesResponse> {
  return apiPost<CodeReviewBranchesResponse>('/api/code-review/repos/branches', repo)
}

export function testReviewRepo(repo: {
  id?: string
  url?: string
  branch?: string
}): Promise<{ ok: boolean; message?: string }> {
  return apiPost('/api/code-review/repos/test', repo)
}

export function triggerReview(repo: string): Promise<OkResult> {
  return apiPost('/api/code-review/trigger', { repo })
}

export function startReview(payload: {
  repo: string
  branch?: string
  from?: string
  to?: string
}): Promise<OkResult> {
  return apiPost('/api/code-review/runs/start', payload)
}

export function cancelReview(id: string | number): Promise<OkResult> {
  return apiPost('/api/code-review/runs/cancel', { id })
}

export function deleteReview(id: string | number): Promise<OkResult> {
  return apiPost('/api/code-review/runs/delete', { id })
}

export function resolveReviewRun(id: string | number, resolved: boolean): Promise<OkResult> {
  return apiPost('/api/code-review/runs/resolve', { id, resolved })
}

export function dismissReviewComment(
  id: string | number,
  dismissed: boolean,
  reason?: string,
): Promise<OkResult> {
  return apiPost('/api/code-review/comment/dismiss', { id, dismissed, reason })
}

export function notifyReview(id: string | number): Promise<OkResult> {
  return apiPost('/api/code-review/runs/notify', { id })
}

// ───────────────────────────── 导出 / 方案分析 ─────────────────────────────

export function getExportPeriods(profile: string): Promise<PlanExportPeriodsResponse> {
  return apiGet(`/api/plan-export/periods${qs({ profile })}`).then((raw) =>
    isMockActive() ? (raw as PlanExportPeriodsResponse) : adaptPlanExportPeriods(raw),
  )
}

export function startExport(
  profile: string,
  period: string,
  value = '',
): Promise<{ ok: boolean; job?: PlanExportJob }> {
  return apiPost('/api/plan-export', { profile, period, value })
}

export function getExportJobs(
  page = 0,
  pageSize = 10,
): Promise<{
  ok?: boolean
  rows: PlanExportJob[]
  total?: number
}> {
  return apiGet(`/api/plan-export/jobs${qs({ page, pageSize })}`).then((raw) =>
    isMockActive()
      ? (raw as { ok?: boolean; rows: PlanExportJob[]; total?: number })
      : adaptPlanExportJobs(raw),
  )
}

export function getExportJob(id: string): Promise<{ ok?: boolean; job?: PlanExportJob }> {
  return apiGet(`/api/plan-export/job${qs({ id })}`)
}

export function getPlanModelAnalysis(
  profile: string,
  window = '7d',
): Promise<PlanModelAnalysisResponse> {
  return apiGet(`/api/plan-model-analysis${qs({ profile, window })}`).then((raw) =>
    isMockActive() ? (raw as PlanModelAnalysisResponse) : adaptPlanModelAnalysis(raw),
  )
}

export function exportFileUrl(jobId: string, kind: 'html' | 'xlsx'): string {
  return `/api/plan-export/file${qs({ job: jobId, kind })}`
}

// ───────────────────────────── 设置 ─────────────────────────────

export function getSettings(): Promise<SettingsView> {
  return apiGet<unknown>('/api/settings').then((raw) =>
    isMockActive() ? (raw as SettingsView) : adaptAdminSettings(raw),
  )
}

export function saveSettings(
  payload: SettingsUpdateRequest,
): Promise<OkResult & { settings?: SettingsView }> {
  return apiPost('/api/settings', payload)
}

export function switchProfile(profile: string): Promise<OkResult> {
  return apiPost('/api/profile/switch', { profile })
}

export function saveProfile(payload: ProfileSaveRequest): Promise<OkResult> {
  return apiPost('/api/profile/save', payload)
}

export function setDefaultProfile(
  profile: string,
  protocol: 'anthropic' | 'responses',
  suffix?: string,
): Promise<OkResult> {
  return apiPost('/api/profile/default', { profile, protocol, suffix })
}

export function setDefaultProfileGroup(
  group: string[],
  protocol: 'anthropic' | 'responses',
): Promise<OkResult> {
  return apiPost('/api/profile/default-group', { group, protocol })
}

export function deleteProfile(profile: string): Promise<OkResult> {
  return apiPost('/api/profile/delete', { profile })
}

export function renameProfile(profile: string, name: string): Promise<OkResult> {
  return apiPost('/api/profile/rename', { profile, name })
}

export function cloneProfile(profile: string): Promise<OkResult> {
  return apiPost('/api/profile/clone', { profile })
}

export function testProfile(profile: string): Promise<ProfileTestResult> {
  return apiPost('/api/profile/test', { profile })
}

export function importProfile(payload: Record<string, unknown>): Promise<OkResult> {
  return apiPost('/api/profile/import', payload)
}

export function exportProfile(
  profile: string,
): Promise<{ ok?: boolean; profile?: unknown; code?: string; error?: string }> {
  return apiPost('/api/profile/export', { profile })
}

export function saveRestrictGroupSuffix(on: boolean): Promise<OkResult> {
  return apiPost('/api/restrict-group-suffix', { on })
}

// ───────────────────────────── 方案组调度 ─────────────────────────────

export function getSchedule(): Promise<ScheduleResponse> {
  return apiGet<unknown>('/api/schedule').then((raw) => {
    const value = raw as ScheduleResponse
    if (value.protocols) return value
    return adaptScheduleResponse(raw)
  })
}

export function saveScheduleGroups(
  groups: Record<string, unknown>,
  protocol: 'anthropic' | 'responses',
): Promise<OkResult & { schedule?: ScheduleResponse }> {
  return apiPost('/api/schedule/groups', { protocol, groups })
}

export function renameScheduleGroup(
  protocol: 'anthropic' | 'responses',
  name: string,
  to: string,
): Promise<OkResult> {
  return apiPost('/api/schedule/groups-rename', { protocol, name, to })
}

export function deleteScheduleGroup(
  protocol: 'anthropic' | 'responses',
  name: string,
): Promise<OkResult> {
  return apiPost('/api/schedule/groups-delete', { protocol, name })
}

export function saveScheduleRules(
  protocol: 'anthropic' | 'responses',
  rules: ScheduleRule[],
): Promise<OkResult> {
  return apiPost('/api/schedule/rules', { protocol, rules })
}

export function saveScheduleOverride(
  protocol: 'anthropic' | 'responses',
  action: 'set' | 'clear',
  group?: string,
): Promise<OkResult> {
  return apiPost('/api/schedule/override', { protocol, action, group })
}

// ───────────────────────────── 额度池 ─────────────────────────────

export function saveQuotaPool(
  payload: QuotaPoolSaveRequest,
): Promise<OkResult & { pools?: AppConfig['quotaPools'] }> {
  return apiPost('/api/quota-pool/save', payload)
}

export function createQuotaPool(
  label: string,
  pool: string,
): Promise<OkResult & { pools?: AppConfig['quotaPools'] }> {
  return apiPost('/api/quota-pool/create', { label, pool })
}

export function deleteQuotaPool(
  pool: string,
): Promise<OkResult & { pools?: AppConfig['quotaPools'] }> {
  return apiPost('/api/quota-pool/delete', { pool })
}

export function saveQuotaDailyOp(payload: QuotaDailyOpRequest): Promise<QuotaDailyOpResult> {
  return apiPost<QuotaDailyOpResult>('/api/quota/daily-op', payload)
}

// ───────────────────────────── 数据管理 ─────────────────────────────

export function clearSticky(): Promise<OkResult> {
  return apiPost('/api/sticky/clear')
}

export function clearRateLimit(): Promise<OkResult> {
  return apiPost('/api/rate-limit/clear')
}

export function clearImageBridgeCache(): Promise<OkResult> {
  return apiPost('/api/image-bridge/cache/clear')
}

export function resetCircuitBreaker(profile?: string): Promise<OkResult> {
  return apiPost('/api/circuit-breaker-reset', { profile })
}

export function previewImport(payload: Record<string, unknown>): Promise<DataImportPreview> {
  return apiPost<Record<string, unknown>>('/api/data-import/preview', payload).then((raw) => ({
    ok: Boolean(raw.ok),
    sourceHash: String(raw.sourceHash ?? ''),
    summary: (raw.summary ?? {}) as Record<string, unknown>,
    sourceProfiles: Array.isArray(raw.sourceProfiles)
      ? (raw.sourceProfiles as { suffix: string; matchedTarget: string | null }[])
      : [],
    warnings: Array.isArray(raw.warnings) ? raw.warnings.map((item) => String(item)) : [],
  }))
}

export function applyImport(payload: DataImportApplyRequest): Promise<OkResult> {
  return apiPost('/api/data-import/apply', payload)
}

export function getStatsCleanup(): Promise<{ items: StatsCleanupItem[] }> {
  return apiGet<{ users?: Record<string, unknown>[]; models?: Record<string, unknown>[] }>(
    '/api/stats-cleanup/list',
  ).then((raw) => {
    const items: StatsCleanupItem[] = []
    for (const user of raw.users ?? []) {
      items.push({
        user: String(user.key ?? ''),
        user_name: String(user.name ?? ''),
        rows: Number(user.requests ?? 0),
        newest: String(user.lastActive ?? ''),
      })
    }
    for (const model of raw.models ?? []) {
      items.push({
        model: String(model.model ?? ''),
        rows: Number(model.requests ?? 0),
        tokens: Number(model.tokens ?? 0),
      })
    }
    return { items }
  })
}

export function deleteStatsUser(key: string): Promise<OkResult> {
  return apiPost('/api/stats-user/delete', { key })
}

export function deleteStatsModel(model: string): Promise<OkResult> {
  return apiPost('/api/stats-model/delete', { model })
}

export function clearData(password: string): Promise<OkResult> {
  return apiPost('/api/data-clear', { password })
}

export function exportDataUrl(): string {
  return '/api/data-export'
}

// ───────────────────────────── 操作日志 / 加量申请 ─────────────────────────────

export function getAuditLog(
  query: { limit?: number; offset?: number; actor?: string; category?: string } = {},
): Promise<AuditLogResponse> {
  return apiGet<AuditLogResponse>(`/api/audit-log${qs(query)}`)
}

export async function downloadDiagnostics(): Promise<{ blob: Blob; filename: string }> {
  const res = await fetch('/api/diagnostics', { credentials: 'include' })
  if (!res.ok) {
    let detail = `HTTP ${res.status}`
    try {
      const body = (await res.json()) as { error?: string }
      if (body.error) detail = body.error
    } catch {
      /* ignore */
    }
    throw new Error(`生成诊断包失败：${detail}`)
  }
  const disposition = res.headers.get('Content-Disposition') ?? ''
  const match = /filename="([^"]+)"/.exec(disposition)
  return {
    blob: await res.blob(),
    filename: match?.[1] ?? 'cc-team-diagnostics.zip',
  }
}

export interface LegacyMigrationInfo {
  running: boolean
  driver: string
  dsnMasked: string
  targetLabel: string
  tables: number
  maxUploadMB: number
  configPath: string
  profiles?: number
  users?: number
  hint: string
}

export interface LegacyMigrationTable {
  table: string
  source: number
  inserted: number
  skipped: number
  note?: string
}

export interface LegacyMigrationReport {
  mode: 'preview' | 'import'
  sourceName: string
  sourceSize: number
  driver: string
  dsnMasked: string
  tables: LegacyMigrationTable[]
  totalRead: number
  totalWrite: number
  warnings?: string[]
  verify?: Record<string, number[]>
  mismatched?: string[]
  configApplied: boolean
  configBackup?: string
  tookMs: number
  startedAt: string
}

export async function getLegacyMigrationInfo(): Promise<LegacyMigrationInfo> {
  return apiGet<LegacyMigrationInfo>('/api/migrations/legacy')
}

export async function analyzeLegacyMigration(file: File): Promise<LegacyMigrationReport> {
  const form = new FormData()
  form.append('file', file)
  return postMultipart<LegacyMigrationReport>('/api/migrations/legacy/analyze', form)
}

export async function importLegacyMigration(
  file: File,
  options: { confirm: string; backupConfirmed: boolean; configFile?: File | null },
): Promise<LegacyMigrationReport> {
  const form = new FormData()
  form.append('file', file)
  form.append('confirm', options.confirm)
  form.append('backupConfirmed', options.backupConfirmed ? '1' : '0')
  if (options.configFile) form.append('config', options.configFile)
  return postMultipart<LegacyMigrationReport>('/api/migrations/legacy/import', form)
}

export interface LegacyConfigImportResult {
  applied: boolean
  backup?: string
  configPath?: string
  profiles: number
  users: number
}

export async function importLegacyConfig(file: File): Promise<LegacyConfigImportResult> {
  const form = new FormData()
  form.append('config', file)
  return postMultipart<LegacyConfigImportResult>('/api/migrations/legacy/config', form)
}

export interface QuotaRequestsQuery {
  limit?: number
  status?: string
}

export function getQuotaRequests(query: QuotaRequestsQuery = {}): Promise<QuotaRequestsResponse> {
  // Go 返回 { requests, count }；mock 返回 rows。两种形态都归一到 rows。
  return apiGet<RawQuotaRequests>(`/api/quota-requests${qs(query)}`).then((raw) => ({
    ...raw,
    rows: raw.rows ?? raw.requests ?? [],
    total: raw.total ?? raw.count ?? raw.requests?.length ?? 0,
  }))
}

type RawQuotaRequests = QuotaRequestsResponse & {
  requests?: QuotaRequestItem[]
  count?: number
}

export function handleQuotaRequest(payload: {
  id: number | string
  status: QuotaRequestItem['status']
  note?: string
}): Promise<OkResult> {
  return apiPost('/api/quota-request/update', payload)
}

export function grantQuotaRequest(payload: {
  id: number | string
  pool?: string
  amount?: number
}): Promise<OkResult> {
  return apiPost('/api/quota-request/grant', payload)
}

// ───────────────────────────── 通知管理 / 通知设置 ─────────────────────────────

export function getNotifications(): Promise<NotificationsResponse> {
  return apiGet<NotificationsResponse>('/api/notifications')
}

export function createNotification(
  payload: Record<string, unknown>,
): Promise<OkResult & { item?: NotificationItem }> {
  return apiPost('/api/notifications/create', payload)
}

export function updateNotification(
  payload: Record<string, unknown>,
): Promise<OkResult & { item?: NotificationItem }> {
  return apiPost('/api/notifications/update', payload)
}

export function publishNotification(id: number | string): Promise<OkResult> {
  return apiPost('/api/notifications/publish', { id })
}

export function unpublishNotification(id: number | string): Promise<OkResult> {
  return apiPost('/api/notifications/unpublish', { id })
}

export function deleteNotification(id: number | string): Promise<OkResult> {
  return apiPost('/api/notifications/delete', { id })
}

export function saveNotifier(payload: Record<string, unknown>): Promise<OkResult> {
  return apiPost('/api/notifier/save', payload)
}

export function testNotifier(
  payload: Record<string, unknown> = {},
): Promise<{ ok: boolean; message?: string }> {
  return apiPost('/api/notifier/test', payload)
}

// ───────────────────────────── 用户管理 ─────────────────────────────

export function saveGlobalUser(payload: {
  users?: Record<string, unknown>
  profileUsers?: Record<string, unknown>
  profileSuffix?: string
}): Promise<OkResult> {
  return apiPost('/api/global-user/save', payload)
}

export function deleteGlobalUser(key: string): Promise<OkResult> {
  return apiPost('/api/global-user/delete', { key })
}

// ───────────────────────────── 成员面（Bearer VK） ─────────────────────────────

export interface MyUsageQuery {
  section?: string
  start?: string
  end?: string
  profile?: string
  protocol?: string
  heatmap?: 0 | 1
  dimension?: string
  window?: string
  limit?: number
  beforeId?: string
}

/**
 * 成员面 /api/my-usage 是**分区式**接口：?section=overview|analysis|points|rates|requests|sessions|leaderboard|review|notify|agent，
 * 各 section 返回不同键。视图层用 adaptMyUsage 适配。
 */
export function getMyUsage(query: MyUsageQuery = {}): Promise<Record<string, unknown>> {
  return apiGet(`/api/my-usage${qs(query)}`)
}

/** GET /api/quota-request：成员加量申请状态与历史。 */
export function getQuotaRequestStatus(): Promise<Record<string, unknown>> {
  return apiGet('/api/quota-request')
}

/** GET /api/my-preferred-profile：成员偏好方案。 */
export function getPreferredProfile(): Promise<Record<string, unknown>> {
  return apiGet('/api/my-preferred-profile')
}

export interface CheckInResult {
  ok: boolean
  mode?: 'points' | 'quota' | string
  amount: number
  pools?: string[]
  billingWeighted?: number
  status?: Record<string, unknown>
}

export function checkIn(): Promise<CheckInResult> {
  return apiPost('/api/checkin')
}

export function submitQuotaRequest(reason: string, pool: string): Promise<OkResult> {
  return apiPost('/api/quota-request', { reason, pool })
}

export function getMyRequests(
  date: string,
  beforeId?: string,
  limit = 20,
): Promise<MyRequestsResponse> {
  return apiGet(`/api/my-usage/requests${qs({ date, beforeId, limit })}`).then((raw) =>
    isMockActive() ? (raw as MyRequestsResponse) : adaptMyRequests(raw),
  )
}

export function getMyActivity(range: string): Promise<MyActivityResponse> {
  return apiGet(`/api/my-activity${qs({ range })}`).then((raw) =>
    isMockActive() ? (raw as MyActivityResponse) : adaptMyActivity(raw),
  )
}

export function getLeaderboard(dimension: string, window: string): Promise<LeaderboardResponse> {
  return apiGet<unknown>(`/api/my-usage${qs({ section: 'leaderboard', dimension, window })}`).then(
    (raw) => (isMockActive() ? (raw as LeaderboardResponse) : adaptLeaderboard(raw)),
  )
}

export function getMyReview(limit = 1): Promise<MyReviewResponse> {
  return apiGet(`/api/my-review${qs({ limit })}`).then((raw) =>
    isMockActive() ? (raw as MyReviewResponse) : adaptMyReview(raw),
  )
}

export function markMyReviewSeen(id?: number | string): Promise<OkResult> {
  return apiPost('/api/my-review/seen', { id })
}

export function getMyReviewRun(id: string | number): Promise<Record<string, unknown>> {
  return apiGet(`/api/my-review/run${qs({ id })}`)
}

/** POST /api/my-review/resolve：把整次评审运行标记为已解决 / 撤销。 */
export function resolveMyReview(id: string | number, resolved = true): Promise<OkResult> {
  return apiPost('/api/my-review/resolve', { id, resolved })
}

/** 兼容旧调用名。 */
export function resolveMyReviewComment(id: string | number, resolved: boolean): Promise<OkResult> {
  return resolveMyReview(id, resolved)
}

/** GET /api/production/me：成员产出画像（产出追踪关闭时返回 available:false）。 */
export function getMyProduction(range = '7d'): Promise<MyProductionProfile> {
  return apiGet(`/api/production/me${qs({ range })}`).then((raw) => adaptMyProduction(raw))
}

export function dismissMyReviewComment(
  id: string | number,
  dismissed: boolean,
  reason?: string,
): Promise<OkResult> {
  return apiPost('/api/my-review/comment/dismiss', { id, dismissed, reason })
}

export function getMyNotify(): Promise<MyNotifyConfig> {
  return apiGet(`/api/my-notify`).then((raw) =>
    isMockActive() ? (raw as MyNotifyConfig) : adaptMyNotify(raw),
  )
}

export function saveMyNotify(payload: Record<string, unknown>): Promise<OkResult> {
  return apiPost('/api/my-notify', payload)
}

export function testMyNotify(channel: string): Promise<{ ok: boolean; message?: string }> {
  return apiPost('/api/my-notify/test', { channel })
}

export function getMyNotifications(poll = false): Promise<MyNotificationsResponse> {
  return apiGet<MyNotificationsResponse>(`/api/my-notifications${poll ? '?poll=1' : ''}`)
}

export function getMyNotification(id: string | number): Promise<{ item?: NotificationItem }> {
  return apiGet(`/api/my-notifications${qs({ id })}`)
}

export function readMyNotifications(payload: {
  ids?: (string | number)[]
  all?: boolean
}): Promise<OkResult> {
  return apiPost('/api/my-notifications/read', payload)
}

export function setMyPreferredProfile(
  protocol: 'anthropic' | 'responses',
  suffix: string,
): Promise<OkResult> {
  return apiPost('/api/my-preferred-profile', { protocol, suffix })
}

/**
 * 手动设置方案的限流到期时间（管理员）。
 * until 为北京时间 "YYYY-MM-DD HH:mm"；置空/省略表示清除手动到期时间。
 */
export function overrideRateLimit(suffix: string, until: string): Promise<OkResult> {
  return apiPost('/api/rate-limit/override', { suffix, until })
}

export function getSetupScript(
  kind: 'claude' | 'codex',
  win: boolean,
  key: string,
): Promise<string> {
  const platform = win ? '-win' : ''
  return apiText(`/api/${kind}-setup${platform}/${encodeURIComponent(key)}`)
}

// ───────────────────────────── 其他 ─────────────────────────────

export function pingHealth(): Promise<{ status: string; role?: string; version?: string }> {
  return apiGet('/health')
}

// 兼容旧版调用：PUT/DELETE 保留导出，供后续契约使用
export const httpPut = apiPut
export const httpDelete = apiDelete
export type { LoginResponse }

export interface BudgetRule {
  id: string
  scope: 'member' | 'profile'
  target: string
  label: string
  limitTokens: number
  period: string
}

export interface BudgetAlert {
  id: number
  kind: string
  scope: string
  target: string
  label?: string
  level: string
  threshold: number
  periodKey: string
  used: number
  limitTokens: number
  message: string
  status: string
  createdAt: string
  ackedAt?: string
  ackedBy?: string
}

export interface BudgetAlertsPayload {
  enabled: boolean
  checkIntervalMinutes: number
  thresholds: number[]
  anomalyEnabled: boolean
  anomalyMultiplier: number
  anomalyMinTokens: number
  rules: BudgetRule[]
  alerts: BudgetAlert[]
}

export interface BudgetConfigPayload {
  enabled: boolean
  checkIntervalMinutes: number
  thresholds: number[]
  anomalyEnabled: boolean
  anomalyMultiplier: number
  anomalyMinTokens: number
  rules: BudgetRule[]
}

export function getBudgetAlerts(
  query: { limit?: number; status?: string } = {},
): Promise<BudgetAlertsPayload> {
  return apiGet<BudgetAlertsPayload>(`/api/budget-alerts${qs(query)}`)
}

export function saveBudgetConfig(payload: BudgetConfigPayload): Promise<{ ok: boolean }> {
  return apiPost<{ ok: boolean }>('/api/budget-alerts/config', payload)
}

export function runBudgetEvaluation(): Promise<{
  checked: number
  created: number
  notified: number
  problems?: string[]
}> {
  return apiPost('/api/budget-alerts/run')
}

export function ackBudgetAlert(id: number): Promise<{ ok: boolean }> {
  return apiPost<{ ok: boolean }>('/api/budget-alerts/ack', { id })
}

export interface ReviewQualityTotals {
  runs: number
  completed: number
  comments: number
  resolvedRuns: number
  unresolvedRuns: number
  unresolvedComments: number
  avgCommentsPerRun: number
  avgResolveHours: number
}

export interface ReviewQualityPoint {
  date: string
  runs: number
  comments: number
  resolved: number
}

export interface ReviewQualityRepo {
  repoId: string
  repoName: string
  runs: number
  comments: number
  unresolved: number
}

export interface ReviewQuality {
  from: string
  to: string
  totals: ReviewQualityTotals
  points: ReviewQualityPoint[]
  topTypes: { type: string; count: number }[]
  topUnresolved: {
    id: number
    repoId: string
    repoName: string
    branch: string
    comments: number
    createdAt: string
    note?: string
  }[]
  repos: ReviewQualityRepo[]
}

export interface ReviewGateResult {
  pass: boolean
  repo: string
  repoName?: string
  checkedAt: string
  gateEnabled: boolean
  thresholds: { maxUnresolvedRuns: number; maxUnresolvedComments: number }
  unresolvedRuns: number
  unresolvedComments: number
  statusMessage: string
  blocking: ReviewQuality['topUnresolved']
}

export function getReviewQuality(days = 30, repo = ''): Promise<ReviewQuality> {
  return apiGet<ReviewQuality>(`/api/review/quality${qs({ days, repo })}`)
}

export function getReviewGate(repo: string): Promise<ReviewGateResult> {
  return apiGet<ReviewGateResult>(`/api/review/gate${qs({ repo })}`)
}

export interface CostAttributionRow {
  key: string
  name: string
  runs?: number
  requests: number
  inputTokens: number
  outputTokens: number
  cacheCreation: number
  cacheRead: number
  weightedTokens: number
  cost: number
  priced: boolean
  unresolved?: number
}

export interface CostAttributionReport {
  from: string
  to: string
  dimension: 'project' | 'repo' | 'member'
  rows: CostAttributionRow[]
  totalCost: number
  totalWeightedTokens: number
  unpriced: string[]
  generatedAt: string
  note: string
}

export type CostDimension = 'project' | 'repo' | 'member'

export function getCostAttribution(
  dimension: CostDimension,
  from: string,
  to: string,
): Promise<CostAttributionReport> {
  return apiGet<CostAttributionReport>(`/api/cost-attribution${qs({ dimension, from, to })}`)
}

export async function downloadCostAttribution(
  dimension: CostDimension,
  from: string,
  to: string,
): Promise<{ blob: Blob; filename: string }> {
  const res = await fetch(`/api/cost-attribution${qs({ dimension, from, to, format: 'csv' })}`, {
    credentials: 'include',
  })
  if (!res.ok) throw new Error(`导出失败：HTTP ${res.status}`)
  const disposition = res.headers.get('Content-Disposition') ?? ''
  const match = /filename="([^"]+)"/.exec(disposition)
  return { blob: await res.blob(), filename: match?.[1] ?? `cost-attribution-${dimension}.csv` }
}

export interface CacheInsightModel {
  profile: string
  model: string
  requests: number
  inputTokens: number
  outputTokens: number
  cacheCreation: number
  cacheRead: number
  hitRate: number
  cacheWriteCost: number
  cacheSavedCost: number
  cacheROI: number
  paybackReadTokens: number
  priced: boolean
}

export interface CacheInsightMember {
  userKey: string
  name: string
  inputTokens: number
  cacheRead: number
  cacheCreation: number
  requests: number
  hitRate: number
}

export interface CacheInsightSession {
  session: string
  title?: string
  userKey: string
  name: string
  profile: string
  inputTokens: number
  cacheRead: number
  cacheCreation: number
  hitRate: number
}

export interface CacheInsightsReport {
  from: string
  to: string
  totals: {
    requests: number
    inputTokens: number
    outputTokens: number
    cacheCreation: number
    cacheRead: number
    hitRate: number
  }
  models: CacheInsightModel[]
  members: CacheInsightMember[]
  sessions: CacheInsightSession[]
  suggestions: string[]
  unpriced: string[]
  note: string
}

export function getCacheInsights(days: number): Promise<CacheInsightsReport> {
  return apiGet<CacheInsightsReport>(`/api/cache-insights${qs({ days })}`)
}

export interface ReportConfig {
  enabled: boolean
  weeklyDay: number
  weeklyHour: number
  monthlyDay: number
}

export function getReportSettings(): Promise<{ reports: ReportConfig }> {
  return apiGet<{ reports: ReportConfig }>('/api/report-settings')
}

export function saveReportSettings(
  config: ReportConfig,
): Promise<{ ok: boolean; reports: ReportConfig }> {
  return apiPost<{ ok: boolean; reports: ReportConfig }>('/api/report-settings', config)
}

export function runReport(
  kind: 'weekly' | 'monthly',
): Promise<{ ok: boolean; sent: boolean; kind: string }> {
  return apiPost<{ ok: boolean; sent: boolean; kind: string }>(`/api/reports/run?kind=${kind}`)
}

export interface SmartRoutingSettings {
  mode: 'off' | 'observe' | 'active'
  windowSeconds: number
  weightLatency: number
  weightErrors: number
}

export interface RouteSignal {
  suffix: string
  success: number
  failure: number
  errorRate: number
  latencyMs: number
  score: number
}

export interface SmartRoutingPayload {
  config: SmartRoutingSettings
  signals?: RouteSignal[]
  scores?: Record<string, number>
  updatedAt?: number
}

export async function getSmartRouting(): Promise<SmartRoutingPayload> {
  return apiGet<SmartRoutingPayload>('/api/smart-routing')
}

export async function saveSmartRouting(
  payload: SmartRoutingSettings,
): Promise<{ ok: boolean; config: SmartRoutingSettings }> {
  return apiPost('/api/smart-routing', payload)
}
