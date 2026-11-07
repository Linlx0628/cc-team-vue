/**
 * 资源函数：集中封装所有后端端点，视图层不直接拼 URL。
 * 路径与请求体以 cc-team-go/contracts/openapi/openapi.yaml 为准（`pnpm gen:api` 生成 schema.d.ts）。
 * 宽松响应用手写类型（types.ts），结构明确的响应可用生成类型。
 */

import { apiDelete, apiGet, apiGetQuiet, apiPost, apiPut, apiText } from './client'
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
  MyRequestsResponse,
  MyReviewResponse,
  MyUsageResponse,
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
  UserHoursResponse,
} from './types'

// ───────────────────────────── 鉴权 ─────────────────────────────

export function login(password: string): Promise<OkResult> {
  return apiPost<OkResult>('/api/login', { password })
}

export function logout(): Promise<OkResult> {
  return apiPost<OkResult>('/api/logout')
}

/**
 * 会话探测：OpenAPI 未提供 /api/session，用管理员专属的 GET /api/settings 判定。
 * 200 = 已登录；401 = 未登录（由调用方处理）。
 */
export function getSessionProbe(): Promise<SettingsView> {
  return apiGetQuiet<SettingsView>('/api/settings')
}

// ───────────────────────────── 统计看板 ─────────────────────────────

export interface StatsQuery {
  section?: string
  profile?: string
  protocol?: string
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

export function getConcurrency(
  granularity: 'second' | 'minute',
  window = 0,
): Promise<ConcurrencyResponse> {
  return apiGet<ConcurrencyResponse>(`/api/concurrency${qs({ granularity, window })}`)
}

export function clearErrors(): Promise<OkResult & { cleared: number }> {
  return apiPost<OkResult & { cleared: number }>('/api/clear-errors')
}

// ───────────────────────────── 上游额度 ─────────────────────────────

export function getUpstreamQuota(ids?: string): Promise<UpstreamQuotaResponse> {
  return apiGet<UpstreamQuotaResponse>(`/api/upstream-quota${qs({ ids })}`)
}

export function refreshUpstreamQuota(): Promise<OkResult> {
  return apiPost<OkResult>('/api/upstream-quota/refresh')
}

export function getUpstreamConfig(): Promise<UpstreamQuotaConfigResponse> {
  return apiGet<UpstreamQuotaConfigResponse>('/api/upstream-quota/config')
}

export function saveUpstreamConfig(config: Record<string, unknown>): Promise<OkResult> {
  return apiPost<OkResult>('/api/upstream-quota/save', config)
}

export function startConsoleLogin(
  id: string,
): Promise<{ ok: boolean; state?: string; message?: string }> {
  return apiPost('/api/upstream-quota/console-login/start', { id })
}

export function pollConsoleLogin(
  state: string,
): Promise<{ ok?: boolean; state: string; message?: string }> {
  return apiGet(`/api/upstream-quota/console-login/poll${qs({ state })}`)
}

export function clearConsoleToken(id: string): Promise<OkResult> {
  return apiPost('/api/upstream-quota/clear-console-token', { id })
}

// ───────────────────────────── 点数预算 ─────────────────────────────

export function getPointBudgets(): Promise<PointBudgetsResponse> {
  return apiGet<PointBudgetsResponse>('/api/point-budgets')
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

export function saveProfilePointLimits(profiles: Record<string, unknown>): Promise<OkResult> {
  return apiPost<OkResult>('/api/profile-point-limits/save', { profiles })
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
  return apiGet(`/api/point-budget/grant${qs({ key })}`)
}

// ───────────────────────────── 产出质量 / 会话 / 成本 ─────────────────────────────

export function getProductionSummary(range = '7d'): Promise<ProductionSummaryResponse> {
  return apiGet<ProductionSummaryResponse>(`/api/production/summary${qs({ range })}`)
}

export function getProductionProjects(): Promise<{ rows: ProductionProjectRow[] }> {
  return apiGet('/api/production/projects')
}

export function getProductionAlerts(): Promise<{ rows: ProductionAlertRow[] }> {
  return apiGet('/api/production/alerts')
}

export function markProductionAlertsSeen(id: string | number): Promise<OkResult> {
  return apiPost<OkResult>('/api/production/alerts/seen', { id })
}

export function getProductionAlertsUnread(): Promise<{ idle: number }> {
  return apiGet('/api/production/alerts/unread')
}

export function getProductionCosts(): Promise<ProductionCostsResponse> {
  return apiGet<ProductionCostsResponse>('/api/production/costs')
}

export function getProductionReport(key?: string): Promise<Record<string, unknown>> {
  return apiGet(`/api/production/report${qs({ key })}`)
}

export function getProductionUser(key: string): Promise<Record<string, unknown>> {
  return apiGet(`/api/production/user/${encodeURIComponent(key)}`)
}

export function getProductionMe(range = '7d'): Promise<Record<string, unknown>> {
  return apiGet(`/api/production/me${qs({ range })}`)
}

export function saveProductionSettings(settings: Record<string, unknown>): Promise<OkResult> {
  return apiPost<OkResult>('/api/production/settings', settings)
}

export function pruneProduction(days: number): Promise<OkResult> {
  return apiPost<OkResult>('/api/production/prune', { days })
}

export function getSessions(range = '7d', user = ''): Promise<SessionsResponse> {
  return apiGet<SessionsResponse>(`/api/sessions${qs({ range, user })}`)
}

// ───────────────────────────── 代码评审 ─────────────────────────────

export function getReviewStatus(): Promise<CodeReviewStatusResponse> {
  return apiGet<CodeReviewStatusResponse>('/api/code-review/status')
}

export function getReviewRuns(limit = 50): Promise<CodeReviewRunsResponse> {
  return apiGet<CodeReviewRunsResponse>(`/api/code-review/runs${qs({ limit })}`)
}

export function getReviewRun(id: string | number): Promise<{
  run: CodeReviewRunsResponse['rows'][number]
  comments: CodeReviewReport['comments']
}> {
  return apiGet(`/api/code-review/run${qs({ id })}`)
}

export function getReviewReport(id: string | number): Promise<CodeReviewReport> {
  return apiGet<CodeReviewReport>(`/api/code-review/report${qs({ id })}`)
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

export function resolveReviewComment(id: string | number, resolved: boolean): Promise<OkResult> {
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
  return apiGet<PlanExportPeriodsResponse>(`/api/plan-export/periods${qs({ profile })}`)
}

export function startExport(
  profile: string,
  period: string,
  value = '',
): Promise<{ ok: boolean; job?: PlanExportJob }> {
  return apiPost('/api/plan-export', { profile, period, value })
}

export function getExportJobs(): Promise<{ ok?: boolean; rows: PlanExportJob[]; total?: number }> {
  return apiGet('/api/plan-export/jobs')
}

export function getPlanModelAnalysis(
  profile: string,
  window = '7d',
): Promise<PlanModelAnalysisResponse> {
  return apiGet<PlanModelAnalysisResponse>(`/api/plan-model-analysis${qs({ profile, window })}`)
}

export function exportFileUrl(jobId: string, kind: 'html' | 'xlsx'): string {
  return `/api/plan-export/file${qs({ job: jobId, kind })}`
}

// ───────────────────────────── 设置 ─────────────────────────────

export function getSettings(): Promise<SettingsView> {
  return apiGet<SettingsView>('/api/settings')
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
  return apiGet<ScheduleResponse>('/api/schedule')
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
  return apiPost('/api/schedule/groups/rename', { protocol, name, to })
}

export function deleteScheduleGroup(
  protocol: 'anthropic' | 'responses',
  name: string,
): Promise<OkResult> {
  return apiPost('/api/schedule/groups/delete', { protocol, name })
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

export function saveQuotaDailyOp(payload: Record<string, unknown>): Promise<OkResult> {
  return apiPost('/api/quota/daily-op', payload)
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

export function resetRateLimitAdmin(profile?: string): Promise<OkResult> {
  return apiPost('/api/rate-limit-reset', { profile })
}

export function previewImport(payload: Record<string, unknown>): Promise<DataImportPreview> {
  return apiPost<DataImportPreview>('/api/data-import/preview', payload)
}

export function applyImport(payload: DataImportApplyRequest): Promise<OkResult> {
  return apiPost('/api/data-import/apply', payload)
}

export function getStatsCleanup(): Promise<{ items: StatsCleanupItem[] }> {
  return apiGet('/api/stats-cleanup/list')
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

export interface QuotaRequestsQuery {
  limit?: number
  status?: string
}

export function getQuotaRequests(query: QuotaRequestsQuery = {}): Promise<QuotaRequestsResponse> {
  return apiGet<QuotaRequestsResponse>(`/api/quota-requests${qs(query)}`)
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
  start?: string
  end?: string
  profile?: string
  protocol?: string
  heatmap?: 0 | 1
}

export function getMyUsage(query: MyUsageQuery = {}): Promise<MyUsageResponse> {
  return apiGet<MyUsageResponse>(`/api/my-usage${qs(query)}`)
}

export function checkIn(): Promise<{ ok: boolean; amount: number; pools: string[] }> {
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
  return apiGet<MyRequestsResponse>(`/api/my-usage/requests${qs({ date, beforeId, limit })}`)
}

export function getMyActivity(range: string): Promise<MyActivityResponse> {
  return apiGet<MyActivityResponse>(`/api/my-activity${qs({ range })}`)
}

export function getLeaderboard(dimension: string, window: string): Promise<LeaderboardResponse> {
  return apiGet(`/api/leaderboard${qs({ dimension, window })}`)
}

export function getMyReview(limit = 1): Promise<MyReviewResponse> {
  return apiGet<MyReviewResponse>(`/api/my-review${qs({ limit })}`)
}

export function markMyReviewSeen(id?: number | string): Promise<OkResult> {
  return apiPost('/api/my-review/seen', { id })
}

export function getMyReviewRun(id: string | number): Promise<Record<string, unknown>> {
  return apiGet(`/api/my-review/run${qs({ id })}`)
}

export function resolveMyReviewComment(id: string | number, resolved: boolean): Promise<OkResult> {
  return apiPost('/api/my-review/resolve', { id, resolved })
}

export function dismissMyReviewComment(
  id: string | number,
  dismissed: boolean,
  reason?: string,
): Promise<OkResult> {
  return apiPost('/api/my-review/comment/dismiss', { id, dismissed, reason })
}

export function getMyNotify(): Promise<MyNotifyConfig> {
  return apiGet<MyNotifyConfig>('/api/my-notify')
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
