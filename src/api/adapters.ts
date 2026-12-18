/**
 * 后端实际响应 → 视图模型的适配层。
 *
 * 背景：cc-team-go 的实现比 OpenAPI 更具体（部分端点在 spec 之外、部分响应包裹不同）。
 * 视图层保持稳定的视图模型，本文件集中处理差异；`VITE_USE_MOCK=1` 时 mock 直接返回
 * 视图模型，endpoints 会跳过这里的适配（见 endpoints.ts 的 withMockBypass）。
 */

import type {
  CodeReviewComment,
  CodeReviewCoverage,
  CodeReviewRun,
  CodeReviewRunsResponse,
  ConcurrencyResponse,
  LeaderboardResponse,
  MyActivityResponse,
  MyActivityRow,
  MyCheckInInfo,
  MyNotificationsResponse,
  MyNotifyConfig,
  MyModelStat,
  MyPointStatEntry,
  MyPointStats,
  MyPointsInfo,
  MyPreferredPlan,
  PointModelRate,
  MyPreferredProfiles,
  MyProductionProfile,
  MyProductionTotals,
  MyProfileStat,
  MyQuotaNotice,
  MyProfileQuota,
  MyQuotaInfo,
  MyQuotaRequestInfo,
  MyRateCardRow,
  MyRequestRow,
  MyRequestsResponse,
  MyReviewResponse,
  MyReviewRun,
  MyUsageResponse,
  PlanExportJob,
  PlanExportPeriod,
  PlanExportPeriodsResponse,
  PlanModelAnalysisResponse,
  PlanModelAnalysisRow,
  PointBudgetUser,
  PointBudgetsResponse,
  PointSettings,
  PointUsageBucket,
  ProfileSummary,
  ProfileMember,
  ScheduleResponse,
  ScheduleRule,
  SessionRow,
  SessionsResponse,
  SettingsProfileDetail,
  SettingsQuotaPool,
  SettingsView,
  UpstreamQuotaConfig,
  UpstreamQuotaConfigResponse,
  UpstreamQuotaItem,
  UpstreamQuotaResponse,
  UpstreamQuotaSummary,
  UpstreamRefreshResult,
  UpstreamSite,
  UpstreamSiteStatus,
} from './types'

type Raw = Record<string, unknown>

function rec(value: unknown): Raw {
  return value !== null && typeof value === 'object' && !Array.isArray(value) ? (value as Raw) : {}
}

function list(value: unknown): Raw[] {
  return Array.isArray(value) ? value.map(rec) : []
}

function n(value: unknown, fallback = 0): number {
  if (typeof value === 'number' && Number.isFinite(value)) return value
  if (typeof value === 'string' && value.trim() !== '' && Number.isFinite(Number(value))) {
    return Number(value)
  }
  return fallback
}

/** 可缺省的数值：字段不存在 / null / 空串 / 非数字时返回 undefined（而不是 0）。 */
function optNum(value: unknown): number | undefined {
  if (typeof value === 'number' && Number.isFinite(value)) return value
  if (typeof value === 'string' && value.trim() !== '' && Number.isFinite(Number(value))) {
    return Number(value)
  }
  return undefined
}

function nameOf(value: unknown): string {
  if (typeof value === 'string') return value
  const row = rec(value)
  return s(row.name) || s(row.label) || s(row.suffix)
}

function s(value: unknown, fallback = ''): string {
  return typeof value === 'string'
    ? value
    : value === null || value === undefined
      ? fallback
      : String(value)
}

// ───────────────────────────── 设置 ─────────────────────────────

/** 后端 GET /api/settings 的原始形状（config 视图，非扁平 SettingsView）。 */
export interface AdminSettingsRaw {
  ok?: boolean
  authDisabled?: boolean
  username?: string
  configVersion?: number
  settings?: Raw
  profiles?: Record<string, Raw>
  users?: Record<string, Raw>
  quotaPools?: Record<string, Raw>
  defaultProfileGroup?: string[]
  responsesProfileGroup?: string[]
  profilePointLimits?: Record<string, unknown>
  pointBudgets?: Record<string, unknown>
  imageBridge?: Raw
}

export function adaptScheduleResponse(rawValue: unknown): ScheduleResponse {
  const raw = rec(rawValue)
  if (raw.protocols) {
    return { protocols: rec(raw.protocols) as ScheduleResponse['protocols'] }
  }
  const groups = rec(raw.groups)
  const rules = rec(raw.rules)
  const override = rec(raw.override)
  const protocols: NonNullable<ScheduleResponse['protocols']> = {}
  for (const protocol of ['anthropic', 'responses'] as const) {
    const groupMap = rec(groups[protocol])
    const outGroups: Record<string, { protocol?: 'anthropic' | 'responses'; members?: string[] }> =
      {}
    for (const [name, group] of Object.entries(groupMap)) {
      const g = rec(group)
      outGroups[name] = {
        protocol: (s(g.protocol, protocol) as 'anthropic' | 'responses') || protocol,
        members: Array.isArray(g.members) ? g.members.map((v) => s(v)) : [],
      }
    }
    protocols[protocol] = {
      groups: outGroups,
      rules: list(rules[protocol]).map((row) => ({
        days: Array.isArray(row.days) ? row.days.map((v) => n(v)) : [],
        start: s(row.start),
        end: s(row.end),
        group: s(row.group),
      })) as ScheduleRule[],
      override: override[protocol]
        ? {
            group: s(rec(override[protocol]).group),
            until: s(rec(override[protocol]).until) || undefined,
          }
        : null,
    }
  }
  return { protocols }
}

function adaptProfileDetail(name: string, raw: Raw): SettingsProfileDetail {
  const imageBridge = rec(raw.imageBridge)
  const users = rec(raw.users)
  const members: Record<string, ProfileMember> = {}
  for (const [key, value] of Object.entries(users)) {
    const member = rec(value)
    members[key] = {
      key: s(member.key),
      disabled: Boolean(member.disabled),
      dailyTokenLimit: member.dailyTokenLimit === undefined ? undefined : n(member.dailyTokenLimit),
    }
  }
  return {
    name: s(raw.name, name) || name,
    suffix: s(raw.suffix),
    protocol: (s(raw.protocol, 'anthropic') as 'anthropic' | 'responses') || 'anthropic',
    isDefault: Boolean(raw.isDefault),
    billingType:
      (s(raw.billingType, 'coding_plan') as SettingsProfileDetail['billingType']) ?? 'coding_plan',
    upstream: s(raw.upstream),
    pointsEligible: raw.pointsEligible === undefined ? true : Boolean(raw.pointsEligible),
    quotaPool: s(raw.quotaPool) || undefined,
    memberCount: Object.keys(members).length,
    pointTags: Array.isArray(raw.pointTags) ? raw.pointTags.map((v) => s(v)) : [],
    responsesPath: s(raw.responsesPath) || undefined,
    userCount: Object.keys(members).length,
    allowedModels: Array.isArray(raw.allowedModels) ? raw.allowedModels.map((v) => s(v)) : [],
    modelAliases: rec(raw.modelAliases) as Record<string, string>,
    peakModelAliases: rec(raw.peakModelAliases) as Record<string, string>,
    modelContextWindows: rec(raw.modelContextWindows) as Record<string, number>,
    modelMultimodal: rec(raw.modelMultimodal) as Record<string, boolean>,
    imageBridge: { enabled: Boolean(imageBridge.model), model: s(imageBridge.model) || undefined },
    peakHours: list(raw.peakHours).map((row) => ({ start: s(row.start), end: s(row.end) })),
    peakQuotaRate: n(raw.peakQuotaRate, 1),
    offPeakQuotaRate: n(raw.offPeakQuotaRate, 1),
    modelQuotaRates: rec(raw.modelQuotaRates) as Record<
      string,
      { peak?: number; offPeak?: number }
    >,
    pointPeakRate: raw.pointPeakRate === null ? null : n(raw.pointPeakRate, 1),
    pointOffPeakRate: raw.pointOffPeakRate === null ? null : n(raw.pointOffPeakRate, 1),
    pointModelRates: rec(raw.pointModelRates) as Record<
      string,
      { peak?: number | null; offPeak?: number | null }
    >,
    pointsBillingFactor: n(raw.pointsBillingFactor, 1),
    cacheReadQuotaRate: n(raw.cacheReadQuotaRate, 0),
    allowDirectConnect: Boolean(raw.allowDirectConnect),
    configured: true,
    users: members,
  }
}

/** 把 cc-team-go 的 GET /api/settings 适配成设置页视图模型。 */
export function adaptAdminSettings(rawValue: unknown): SettingsView {
  const raw = rawValue as AdminSettingsRaw
  const settings = rec(raw.settings)
  const admin = rec(settings.admin)
  const profileMap = rec(raw.profiles)
  const profiles: SettingsProfileDetail[] = Object.entries(profileMap).map(([name, value]) =>
    adaptProfileDetail(name, rec(value)),
  )
  const profileAssignments: Record<string, Record<string, ProfileMember>> = {}
  for (const profile of profiles) {
    profileAssignments[profile.suffix] = profile.users ?? {}
  }
  const quotaPools: SettingsQuotaPool[] = Object.entries(rec(raw.quotaPools)).map(
    ([name, value]) => {
      const pool = rec(value)
      return {
        name,
        label: s(pool.label, name),
        dailyTokenLimit: pool.dailyTokenLimit === null ? null : n(pool.dailyTokenLimit),
        users: rec(pool.users) as Record<string, { dailyTokenLimit: number | null }>,
        profiles: Array.isArray(pool.profiles) ? pool.profiles.map((item) => String(item)) : [],
      }
    },
  )
  const scheduleRaw = rec(settings.schedule)
  return {
    upstream: profiles[0]?.upstream,
    proxy: rec(settings.proxy) as unknown as SettingsView['proxy'],
    allowedModels: profiles[0]?.allowedModels,
    modelAliases: profiles[0]?.modelAliases,
    peakModelAliases: profiles[0]?.peakModelAliases,
    profileUsers: profiles[0]?.users,
    profileAssignments,
    globalUsers: rec(raw.users) as SettingsView['globalUsers'],
    activeProfile: profiles[0]?.name,
    profiles,
    quotaPools,
    pointSettings: rec(settings.pointSettings) as unknown as PointSettings,
    pointBudgets: (raw.pointBudgets ?? {}) as SettingsView['pointBudgets'],
    profilePointLimits: (raw.profilePointLimits ?? {}) as SettingsView['profilePointLimits'],
    defaultProfileGroup: Array.isArray(raw.defaultProfileGroup)
      ? raw.defaultProfileGroup.map((v) => s(v))
      : [],
    responsesProfileGroup: Array.isArray(raw.responsesProfileGroup)
      ? raw.responsesProfileGroup.map((v) => s(v))
      : [],
    circuitBreaker: { state: 'UNKNOWN' },
    port: n(settings.port),
    hasPassword: Boolean(admin.hasPassword),
    autoQuotaAdjust: rec(settings.autoQuotaAdjust) as unknown as SettingsView['autoQuotaAdjust'],
    checkIn: rec(settings.checkIn) as unknown as SettingsView['checkIn'],
    quotaRequest: rec(settings.quotaRequest) as unknown as SettingsView['quotaRequest'],
    schedule: adaptScheduleResponse(scheduleRaw),
    codeReview: rec(settings.codeReview),
    imageBridgeProfile: s(rec(settings.imageBridge).profile),
    notifier: rec(settings.notifier) as unknown as SettingsView['notifier'],
  }
}

// ───────────────────────────── 点数预算 ─────────────────────────────

/** 把 GET /api/point-budgets（budgets[] 行）适配成表格行。 */
export function adaptPointBudgets(rawValue: unknown): PointBudgetsResponse {
  const raw = rec(rawValue)
  const rows = list(raw.budgets).map((row) => {
    const usage = rec(row.usage)
    const preferred = rec(row.preferred)
    const hasPreferred = Boolean(s(preferred.anthropic) || s(preferred.responses))
    return {
      username: s(row.username),
      key: s(row.user),
      disabled: Boolean(row.disabled),
      // Go 当前不下发 preferred；后端补齐后无需改页面即可展示。
      preferred: hasPreferred
        ? {
            anthropic: s(preferred.anthropic) || undefined,
            responses: s(preferred.responses) || undefined,
          }
        : undefined,
      budget: {
        enabled: Boolean(row.enabled),
        budgetPoints: n(row.budgetPoints),
        period: (s(row.period, 'month') as PointBudgetUser['budget']['period']) || 'month',
        startsAt: (s(row.startsAt) || null) as string | null,
        note: s(row.note),
        billingFactor: n(row.billingFactor, 1),
      },
      usage: {
        usedPoints: n(row.usedPoints),
        // 只有后端真的下发 usedExact 才用精确值；否则保持 undefined，页面回退 usedPoints。
        usedPointsExact: optNum(row.usedExact),
      },
      remainingPoints: n(row.remainingPoints),
      remainingPointsExact: optNum(row.remainingExact),
      pct: n(row.pct),
      periodStart: s(row.periodStart),
      periodEnd: s(row.periodEnd),
      windowStart: s(row.windowStart) || undefined,
      limitPoints: optNum(row.limitPoints),
      grantPoints: optNum(row.grantPoints),
      usedWeighted: optNum(row.usedWeighted),
      limitWeighted: optNum(row.limitWeighted),
      baselineWeighted: optNum(row.baselineWeighted),
      rawWeighted: optNum(row.rawWeighted),
      exhausted: Boolean(row.exhausted),
      grants: list(row.grants) as unknown as PointBudgetUser['grants'],
      usageBreakdown: {
        today: rec(usage.today) as PointUsageBucket,
        week: rec(usage.week) as PointUsageBucket,
        month: rec(usage.month) as PointUsageBucket,
      },
    } as PointBudgetUser
  })
  return {
    ok: true,
    rows,
    settings: rec(raw.settings) as unknown as PointSettings,
    unitTokens: optNum(raw.unitTokens),
    maxBudgetPoints: optNum(raw.maxBudgetPoints),
    configVersion: optNum(raw.configVersion),
  }
}

// ───────────────────────────── 会话 / 并发 ─────────────────────────────

/** 把 GET /api/sessions 的行适配成会话表。 */
export function adaptSessions(rawValue: unknown): SessionsResponse {
  const raw = rec(rawValue)
  const items = Array.isArray(raw.rows) ? raw.rows : raw.items
  const rows: SessionRow[] = list(items).map((row, index) => {
    const session = s(row.session || row.id, String(index))
    const userKey = s(row.userKey || row.user_key)
    return {
      id: `${s(row.date)}-${session}-${index}`,
      userKey: userKey || undefined,
      user: s(row.userName || row.user_name || userKey),
      user_name: s(row.userName || row.user_name) || undefined,
      session,
      title: s(row.title) || undefined,
      client: s(row.client) || undefined,
      start: s(row.firstSeen || row.first_seen || row.date) || undefined,
      end: s(row.lastSeen || row.last_seen) || undefined,
      time: s(row.lastSeen || row.last_seen || row.firstSeen || row.first_seen) || undefined,
      date: s(row.date) || undefined,
      days: n(row.days),
      requests: n(row.requests),
      inputTokens: n(row.inputTokens ?? row.input_tokens),
      outputTokens: n(row.outputTokens ?? row.output_tokens),
      cacheReadTokens: n(row.cacheRead ?? row.cache_read),
      cacheCreationTokens: n(row.cacheCreation ?? row.cache_creation),
      totalTokens: n(row.total ?? row.totalTokens),
      newInputPerTurn: n(row.newInputPerRequest ?? row.newInputPerTurn ?? row.new_input_per_turn),
      cacheRate: n(row.cacheRate ?? row.cache_rate),
    }
  })
  const summaryRaw = rec(raw.summary)
  return {
    rows,
    thresholds: rec(raw.thresholds) as unknown as SessionsResponse['thresholds'],
    range: s(raw.range) || undefined,
    note: s(raw.note) || undefined,
    summary: Object.keys(summaryRaw).length
      ? {
          users: n(summaryRaw.users),
          sessions: n(summaryRaw.sessions),
          requests: n(summaryRaw.requests),
          tokens: n(summaryRaw.tokens),
        }
      : undefined,
    truncated: raw.truncated === true,
    limit: n(raw.limit) || undefined,
    from: s(raw.from) || undefined,
    to: s(raw.to) || undefined,
  }
}

// ───────────────────────────── 代码评审 ─────────────────────────────

function flag(value: unknown, fallback = false): boolean {
  return typeof value === 'boolean' ? value : fallback
}

function adaptReviewCoverage(value: unknown): CodeReviewCoverage | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined
  const raw = rec(value)
  const sample = list(raw.sample).map((item) => ({
    path: s(item.path),
    classification: s(item.classification) || undefined,
    reason: s(item.reason) || undefined,
  }))
  return {
    selected: n(raw.selected),
    completed: n(raw.completed),
    reused: n(raw.reused),
    failed: n(raw.failed),
    waived: n(raw.waived),
    byClass: Object.keys(rec(raw.byClass)).length
      ? (Object.fromEntries(
          Object.entries(rec(raw.byClass)).map(([key, count]) => [key, n(count)]),
        ) as Record<string, number>)
      : undefined,
    reasons: Object.keys(rec(raw.reasons)).length
      ? (Object.fromEntries(
          Object.entries(rec(raw.reasons)).map(([key, count]) => [key, n(count)]),
        ) as Record<string, number>)
      : undefined,
    sample,
    completedPaths: Array.isArray(raw.completedPaths)
      ? raw.completedPaths.map((item) => s(item)).filter(Boolean)
      : undefined,
    budgetExceeded: flag(raw.budgetExceeded),
    terminalState: s(raw.terminalState) || undefined,
    engineMessage: s(raw.engineMessage) || undefined,
    ocrVersion: s(raw.ocrVersion) || undefined,
    budgetNotice: s(raw.budgetNotice) || undefined,
  }
}

/** 把 GET /api/code-review/runs|run 的运行行折叠成稳定视图模型。 */
export function adaptReviewRun(rawValue: unknown): CodeReviewRun {
  const raw = rec(rawValue)
  const coverage = adaptReviewCoverage(raw.coverage)
  const autoResume = rec(raw.autoResume)
  return {
    id: n(raw.id),
    repo: s(raw.repoName || raw.repo) || undefined,
    repoName: s(raw.repoName) || undefined,
    repoId: s(raw.repoId) || undefined,
    branch: s(raw.branch) || undefined,
    status: s(raw.status, 'unknown'),
    statusLabel: s(raw.statusLabel) || undefined,
    createdAt: s(raw.createdAt) || undefined,
    startedAt: s(raw.startedAt) || undefined,
    finishedAt: s(raw.finishedAt) || undefined,
    durationMs: n(raw.durationMs),
    elapsedMs: n(raw.elapsedMs),
    comments: n(raw.commentsCount ?? raw.comments),
    commentsCount: n(raw.commentsCount ?? raw.comments),
    pendingComments: n(raw.pendingComments),
    dismissedCount: n(raw.dismissedCount),
    droppedComments: n(raw.droppedComments),
    commit: s(raw.toCommit || raw.commit) || undefined,
    fromCommit: s(raw.fromCommit) || undefined,
    toCommit: s(raw.toCommit) || undefined,
    error: s(raw.error) || undefined,
    errorClass: s(raw.errorClass) || undefined,
    exitCode: n(raw.exitCode),
    trigger: s(raw.trigger) || undefined,
    triggerLabel: s(raw.triggerLabel) || undefined,
    actor: s(raw.actor) || undefined,
    author: s(raw.authorName || raw.actor) || undefined,
    authorName: s(raw.authorName) || undefined,
    authorEmail: s(raw.authorEmail) || undefined,
    pusherEmail: s(raw.pusherEmail) || undefined,
    note: s(raw.note) || undefined,
    rangeMode: s(raw.rangeMode) || undefined,
    rangeSource: s(raw.rangeSource) || undefined,
    rangeNote: s(raw.rangeNote) || undefined,
    commitsCount: n(raw.commitsCount),
    filesReviewed: n(raw.filesReviewed),
    unreviewedCount: n(raw.unreviewedCount),
    coverageIncomplete: flag(raw.coverageIncomplete),
    standardVersion: s(raw.standardVersion) || undefined,
    inputTokens: n(raw.inputTokens),
    outputTokens: n(raw.outputTokens),
    cacheReadTokens: n(raw.cacheReadTokens),
    cacheWriteTokens: n(raw.cacheWriteTokens),
    attributedRequests: n(raw.attributedRequests),
    attributedInput: n(raw.attributedInput),
    attributedOutput: n(raw.attributedOutput),
    ocrModel: s(raw.ocrModel) || undefined,
    ocrProvider: s(raw.ocrProvider) || undefined,
    sessionId: s(raw.sessionId) || undefined,
    cursorAdvanced: flag(raw.cursorAdvanced),
    notified: flag(raw.notified),
    resolved: flag(raw.resolved),
    resolvedAt: s(raw.resolvedAt) || undefined,
    resolvedBy: s(raw.resolvedBy) || undefined,
    coverage,
    autoResume: Object.keys(autoResume).length
      ? {
          rounds: n(autoResume.rounds),
          reused: n(autoResume.reused),
          pending: n(autoResume.pending),
          configured: n(autoResume.configured),
          max: n(autoResume.max),
          stopped: s(autoResume.stopped) || undefined,
        }
      : undefined,
  }
}

/** 评论的 content→body、startLine→line 折叠；mock 已是视图模型。 */
export function adaptReviewComment(rawValue: unknown): CodeReviewComment {
  const raw = rec(rawValue)
  const startLine = n(raw.startLine ?? raw.line)
  return {
    id: n(raw.id),
    runId: n(raw.runId ?? raw.run_id) || undefined,
    idx: n(raw.idx) || undefined,
    path: s(raw.path || raw.file) || undefined,
    file: s(raw.path || raw.file) || undefined,
    line: startLine,
    startLine,
    endLine: n(raw.endLine) || undefined,
    body: s(raw.body ?? raw.content ?? raw.message),
    content: s(raw.content) || undefined,
    message: s(raw.message) || undefined,
    severity: s(raw.severity) || undefined,
    existingCode: s(raw.existingCode) || undefined,
    suggestionCode: s(raw.suggestionCode) || undefined,
    truncated: flag(raw.truncated),
    resolved: flag(raw.resolved),
    dismissed: flag(raw.dismissed),
    dismissedAt: s(raw.dismissedAt) || undefined,
    dismissedBy: s(raw.dismissedBy) || undefined,
    dismissedReason: s(raw.dismissReason) || undefined,
    author: s(raw.author) || undefined,
    createdAt: s(raw.createdAt) || undefined,
    replies: Array.isArray(raw.replies) ? list(raw.replies).map(adaptReviewComment) : undefined,
  }
}

export function adaptReviewRuns(rawValue: unknown): CodeReviewRunsResponse {
  const raw = rec(rawValue)
  const items = Array.isArray(raw.rows) ? raw.rows : raw.items
  return {
    ok: flag(raw.ok, true),
    rows: list(items).map(adaptReviewRun),
    total: n(raw.total) || undefined,
  }
}

export function adaptReviewRunDetail(rawValue: unknown): {
  run: CodeReviewRun
  comments: CodeReviewComment[]
} {
  const raw = rec(rawValue)
  return {
    run: adaptReviewRun(raw.run),
    comments: list(raw.comments).map(adaptReviewComment),
  }
}

/** 把 GET /api/concurrency 适配成图表模型（window 为字符串窗口）。 */
export function adaptConcurrency(rawValue: unknown): ConcurrencyResponse {
  const raw = rec(rawValue)
  const summary = rec(raw.summary)
  return {
    from: s(raw.from),
    to: s(raw.to),
    granularity: (s(raw.granularity, 'minute') as 'second' | 'minute') || 'minute',
    bucketMs: n(raw.bucketMs),
    current: n(raw.current),
    summary: {
      avg: n(summary.avg),
      peak: n(summary.peak ?? summary.max),
      requests: n(summary.requests),
    },
    points: list(raw.points).map((point) => ({
      t: s(point.t ?? point.ts),
      activeMs: n(point.activeMs),
      denomMs: n(point.denomMs),
      avg: n(point.avg),
      peak: n(point.peak ?? point.max),
      requests: n(point.requests),
    })),
  }
}

// ───────────────────────────── 上游额度 ─────────────────────────────

function siteStatus(raw: Raw): UpstreamSiteStatus {
  if (raw.enabled === false) return 'disabled'
  if (raw.error) return 'error'
  if (raw.ok === false && raw.stale !== true) return 'error'
  if (raw.alert || raw.stale) return 'warn'
  if (raw.ok === true) return 'ok'
  return 'unknown'
}

function adaptUpstreamItem(raw: Raw): UpstreamQuotaItem {
  return {
    id: s(raw.id),
    label: s(raw.label) || s(raw.id) || '—',
    kind: s(raw.kind) || undefined,
    used: optNum(raw.used),
    total: optNum(raw.total ?? raw.limit),
    remaining: optNum(raw.remaining),
    percent: optNum(raw.percent),
    unit: s(raw.unit) || undefined,
    resetsAt: s(raw.resetsAt) || undefined,
    note: s(raw.note) || undefined,
    available: raw.available === undefined ? undefined : Boolean(raw.available),
    plan: raw.plan === undefined ? undefined : Boolean(raw.plan),
    voucher: raw.voucher === undefined ? undefined : Boolean(raw.voucher),
  }
}

function adaptUpstreamSite(raw: Raw, key: string): UpstreamSite {
  const items = list(raw.items).map(adaptUpstreamItem)
  const windows = items
    .filter(
      (item) => item.used !== undefined || item.total !== undefined || item.percent !== undefined,
    )
    .map((item, index) => ({
      key: item.id || `${key}-${index}`,
      label: item.label,
      used: item.used ?? undefined,
      limit: item.total ?? undefined,
      percent: item.percent ?? undefined,
    }))
  const kind = s(raw.kind) === 'site' ? 'site' : 'provider'
  return {
    key,
    provider: s(raw.provider, key),
    label: s(raw.label, key),
    kind,
    bucket: s(raw.bucket) || undefined,
    group: s(raw.group) || undefined,
    siteKey: s(raw.siteKey) || undefined,
    enabled: raw.enabled === undefined ? true : Boolean(raw.enabled),
    configured: raw.configured === undefined ? undefined : Boolean(raw.configured),
    status: siteStatus(raw),
    balance: optNum(raw.remaining) ?? null,
    currency: s(raw.currency) || undefined,
    used: optNum(raw.used) ?? null,
    limit: optNum(raw.total) ?? null,
    remaining: optNum(raw.remaining),
    total: optNum(raw.total),
    percent: optNum(raw.percent) ?? null,
    unit: s(raw.unit) || undefined,
    plan: s(raw.plan) || undefined,
    unlimited: Boolean(raw.plan) && optNum(raw.total) === undefined,
    manualOnly: Boolean(raw.manualOnly),
    experimental: Boolean(raw.experimental),
    stale: Boolean(raw.stale),
    fromCache: Boolean(raw.fromCache),
    alert: Boolean(raw.alert),
    source: s(raw.source) || undefined,
    credLabel: s(raw.credLabel) || undefined,
    maskedKey: s(raw.maskedKey) || undefined,
    windows,
    items,
    detail: s(raw.note) || s(raw.credLabel) || undefined,
    error: s(raw.error) || undefined,
    warnings: Array.isArray(raw.warnings) ? raw.warnings.map((row) => s(row)).filter(Boolean) : [],
    lastCheckedAt: s(raw.updatedAt) || undefined,
    updatedAt: s(raw.updatedAt) || undefined,
    resetsAt: s(raw.resetsAt) || undefined,
    latencyMs: optNum(raw.latencyMs),
    consoleUrl: s(raw.consoleUrl) || undefined,
    docsUrl: s(raw.docsUrl) || undefined,
    note: s(raw.note) || undefined,
    extra: {
      plan: s(raw.plan),
      bucket: s(raw.bucket),
      group: s(raw.group),
      kind,
    },
  }
}

/** 把 GET /api/upstream-quota（snapshot 包裹）适配成视图模型。 */
export function adaptUpstreamQuota(rawValue: unknown): UpstreamQuotaResponse {
  const raw = rec(rawValue)
  const snapshot = rec(raw.snapshot)
  const providers = list(snapshot.providers).map((site) =>
    adaptUpstreamSite(site, s(site.key, s(site.id))),
  )
  const sites = list(snapshot.sites).map((site) => adaptUpstreamSite(site, s(site.key, s(site.id))))
  const map: Record<string, UpstreamSite> = {}
  for (const site of providers) map[site.key] = site
  const summaryRaw = rec(snapshot.summary)
  const summary: UpstreamQuotaSummary | undefined = Object.keys(summaryRaw).length
    ? {
        total: n(summaryRaw.total),
        configured: n(summaryRaw.configured),
        ok: n(summaryRaw.ok),
        failed: n(summaryRaw.failed),
        alerts: n(summaryRaw.alerts),
        unconfigured: n(summaryRaw.unconfigured),
        alertPercent: n(summaryRaw.alertPercent ?? snapshot.alertPercent),
      }
    : undefined
  return {
    ok: raw.ok === undefined ? true : Boolean(raw.ok),
    enabled: snapshot.enabled === undefined ? undefined : Boolean(snapshot.enabled),
    generatedAt: s(snapshot.fetchedAt) || s(raw.generatedAt) || undefined,
    fetchedAt: s(snapshot.fetchedAt) || undefined,
    alertPercent: optNum(snapshot.alertPercent),
    cacheSeconds: optNum(snapshot.cacheSeconds),
    summary,
    providers: map,
    sites,
    catalog: list(raw.catalog).map((site) => adaptUpstreamSite(site, s(site.key, s(site.id)))),
    note: s(raw.note) || undefined,
  }
}

/** GET /api/upstream-quota/config：配置 + 静态目录（目录为空时调用方回退到 providers）。 */
export function adaptUpstreamConfig(rawValue: unknown): UpstreamQuotaConfigResponse {
  const raw = rec(rawValue)
  const config = rec(raw.config)
  return {
    ok: raw.ok === undefined ? true : Boolean(raw.ok),
    config: config as unknown as UpstreamQuotaConfig,
    catalog: list(raw.catalog).map((site) => adaptUpstreamSite(site, s(site.key, s(site.id)))),
  }
}

/** POST /api/upstream-quota/refresh：单卡返回 provider，全量返回 snapshot。 */
export function adaptUpstreamRefresh(rawValue: unknown): UpstreamRefreshResult {
  const raw = rec(rawValue)
  const provider = rec(raw.provider)
  return {
    ok: raw.ok === undefined ? true : Boolean(raw.ok),
    provider: Object.keys(provider).length
      ? adaptUpstreamSite(provider, s(provider.key))
      : undefined,
    snapshot: raw.snapshot ? adaptUpstreamQuota(rawValue) : undefined,
  }
}

// ───────────────────────────── 导出 ─────────────────────────────

/** 把 GET /api/plan-export/periods 适配成 {periods[]}。 */
export function adaptPlanExportPeriods(rawValue: unknown): PlanExportPeriodsResponse {
  const raw = rec(rawValue)
  const periods: PlanExportPeriod[] = []
  for (const value of Array.isArray(raw.months) ? raw.months : []) {
    const text = s(value)
    periods.push({ period: 'month', value: text, label: text })
  }
  for (const week of list(raw.weeks)) {
    const start = s(week.start)
    const end = s(week.end)
    const label = s(week.label) || `${start} ~ ${end}`
    // 后端 week 的 value 必须是周一日期；label 仅用于展示。
    periods.push({ period: 'week', value: start, from: start, to: end, label })
  }
  return { ok: true, periods, profile: s(raw.suffix) || undefined }
}

function flattenExportJob(raw: Raw, index: number): PlanExportJob {
  const files = list(raw.files)
  const file = files[0] ?? {}
  const created = raw.createdAt
  return {
    id: s(raw.id, String(index)),
    status: (s(raw.status, 'queued') as PlanExportJob['status']) ?? 'queued',
    kind: file.kind ? (s(file.kind) as PlanExportJob['kind']) : undefined,
    period: s(raw.period) || undefined,
    profile: s(raw.profileName) || s(raw.suffix) || undefined,
    fileName: s(file.name) || s(raw.fileName) || undefined,
    size: file.size === undefined ? undefined : n(file.size),
    error: s(raw.error) || undefined,
    createdAt: created === undefined ? undefined : new Date(n(created)).toISOString(),
  }
}

/** 把 GET /api/plan-export/jobs 适配成 {rows[]}。 */
export function adaptPlanExportJobs(rawValue: unknown): {
  ok?: boolean
  rows: PlanExportJob[]
  total?: number
} {
  const raw = rec(rawValue)
  return {
    ok: true,
    rows: list(raw.jobs).map(flattenExportJob),
    total: n(raw.total),
  }
}

// ───────────────────────────── 成员面 ─────────────────────────────

/** 把 /api/my-usage/requests 适配成游标分页响应。 */
export function adaptMyRequests(rawValue: unknown): MyRequestsResponse {
  const raw = rec(rawValue)
  const items: MyRequestRow[] = list(raw.items).map((row) => ({
    id: n(row.id),
    time: s(row.at || row.createdAt || row.time || row.ts),
    day: s(row.day) || undefined,
    model: s(row.model) || undefined,
    profile: s(row.profileName || row.profile) || undefined,
    profileName: s(row.profileName) || undefined,
    protocol: s(row.protocol) || undefined,
    client: s(row.client) || undefined,
    turnKind: s(row.turnKind) || undefined,
    inputTokens: n(row.inputTokens),
    outputTokens: n(row.outputTokens),
    cacheReadTokens: n(row.cacheReadTokens ?? row.cacheRead),
    cacheCreationTokens: n(row.cacheCreationTokens ?? row.cacheWrite),
    weightedTokens: n(row.weightedTokens),
    billingWeightedTokens: n(row.billingWeightedTokens),
    pointRate: n(row.pointRate),
    points: n(row.points),
    durationMs: n(row.durationMs) || undefined,
    reasoningEffort: s(row.reasoningEffort) || undefined,
    pointsMode: row.pointsMode === undefined ? undefined : Boolean(row.pointsMode),
    status: s(row.status) || undefined,
  }))
  const cursor = raw.nextBeforeId
  const summary = rec(raw.summary)
  const range = rec(raw.range)
  return {
    items,
    cursor: cursor === null || cursor === undefined ? null : String(cursor),
    hasMore: Boolean(raw.hasMore),
    total: n(raw.total),
    enabled: raw.enabled === undefined ? undefined : Boolean(raw.enabled),
    billingMode: s(raw.billingMode) || undefined,
    summary: {
      points: n(summary.points),
      billingWeightedTokens: n(summary.billingWeightedTokens),
      requests: n(summary.requests),
      inputTokens: n(summary.inputTokens),
      outputTokens: n(summary.outputTokens),
    },
    retentionDays: n(raw.retentionDays) || undefined,
    range: {
      start: s(range.start) || undefined,
      end: s(range.end) || undefined,
    },
  }
}

/** 把 GET /api/my-activity 适配成会话行（后端按方案×客户端聚合）。 */
export function adaptMyActivity(rawValue: unknown): MyActivityResponse {
  const raw = rec(rawValue)
  const rows: MyActivityRow[] = list(raw.rows).map((row, index) => ({
    id: s(row.session) || `${s(row.profile)}-${s(row.client)}-${index}`,
    user: s(row.profileName) || s(row.profile),
    client: s(row.client),
    start: s(row.firstSeen),
    end: s(row.lastSeen),
    requests: n(row.requests),
    turns: n(row.turns ?? row.days),
    inputTokens: n(row.inputTokens),
    outputTokens: n(row.outputTokens),
    cacheRate: n(row.cacheRate),
  }))
  return {
    rows,
    range: s(rec(raw.range).start),
    summary: { sessions: rows.reduce((sum, row) => sum + (row.turns ?? 0), 0) },
  }
}

/** 把 /api/my-review 适配成成员评审视图。 */
export function adaptMyReview(rawValue: unknown): MyReviewResponse {
  const raw = rec(rawValue)
  const runs: MyReviewRun[] = list(raw.items).map((row) => ({
    id: n(row.id),
    repoId: s(row.repoId),
    repoName: s(row.repoName),
    branch: s(row.branch),
    status: s(row.status),
    statusLabel: s(row.statusLabel),
    trigger: s(row.trigger),
    createdAt: s(row.createdAt),
    comments: n(row.commentsCount),
    commentsCount: n(row.commentsCount),
    resolved: Boolean(row.resolved),
  }))
  return {
    // 角标口径是「未解决数」，只有标记已解决才会减少；老后端只回 unread 时降级使用。
    pending: n(raw.pending ?? raw.unread),
    runs,
    note: raw.available === false ? '代码评审未启用或当前成员没有可查看的仓库' : undefined,
  }
}

/** 把 GET /api/my-notify（{prefs,hasSmtp}）适配成偏好扁平对象。 */
export function adaptMyNotify(rawValue: unknown): MyNotifyConfig {
  const raw = rec(rawValue)
  const prefs = rec(raw.prefs)
  return {
    ...prefs,
    hasSmtp: Boolean(raw.hasSmtp),
  } as MyNotifyConfig
}

/** /api/my-notifications 已返回 {items,unread}，仅做字段兜底。 */
export function adaptMyNotifications(rawValue: unknown): MyNotificationsResponse {
  const raw = rec(rawValue)
  return {
    items: list(raw.items) as unknown as MyNotificationsResponse['items'],
    unread: n(raw.unread),
  }
}

/** 成员面原始 my-usage 载荷（按 section 返回不同键）。 */
export interface MyUsageRaw {
  username?: string
  section?: string
  profiles?: string[]
  protocolView?: string | null
  usageRange?: { start?: string; end?: string }
  profile?: string
  profileSuffix?: string
  profileName?: string
  range?: { start?: string; end?: string }
  today?: Raw
  trend?: Raw[]
  models?: Raw[]
  clients?: Raw[]
  hourly?: Raw[]
  cache?: Raw
  quota?: Raw
  heatmap?: Raw
  pointStats?: Raw
  pointsSection?: Raw
  profileStats?: Raw
  modelRows?: Raw[]
  quotaNotice?: Raw[]
  pending?: number
  production?: Raw
  rates?: Raw[]
  rows?: Raw[]
  summary?: Raw
  leaderboard?: Raw
  review?: Raw
  notify?: Raw
  agent?: Raw
  error?: string
}

function usageRowOf(raw: Raw): { inputTokens: number; outputTokens: number; requests: number } {
  return {
    inputTokens: n(raw.input),
    outputTokens: n(raw.output),
    requests: n(raw.requests),
  }
}

function recordModels(rows: Raw[]): Record<string, { requests: number; total: number }> {
  const out: Record<string, { requests: number; total: number }> = {}
  for (const row of rows) {
    const key = s(row.model) || s(row.name)
    if (!key) continue
    out[key] = { requests: n(row.requests), total: n(row.inputTokens) + n(row.outputTokens) }
  }
  return out
}

function recordClients(rows: Raw[]): Record<string, { requests: number; total: number }> {
  const out: Record<string, { requests: number; total: number }> = {}
  for (const row of rows) {
    const key = s(row.client) || 'unknown'
    out[key] = { requests: n(row.requests), total: n(row.inputTokens) + n(row.outputTokens) }
  }
  return out
}

function recordHourly(
  rows: Raw[],
): Record<string, { inputTokens: number; outputTokens: number; requests: number }> {
  const out: Record<string, { inputTokens: number; outputTokens: number; requests: number }> = {}
  for (const row of rows) {
    const key = s(row.hour)
    if (!key) continue
    out[key] = usageRowOf(row)
  }
  return out
}

function recordTrend(rows: Raw[]): Record<string, { total: number; points?: number }> {
  const out: Record<string, { total: number; points?: number }> = {}
  for (const row of rows) {
    const key = s(row.date)
    if (!key) continue
    const points = n(row.points)
    out[key] = points > 0 ? { total: n(row.total), points } : { total: n(row.total) }
  }
  return out
}

function adaptHeatmap(raw: Raw): MyUsageResponse['heatmap'] {
  const days = list(raw.days)
    .map((day) => ({
      date: s(day.date),
      total: n(day.total),
      requests: n(day.requests),
    }))
    .filter((day) => Boolean(day.date))
    .sort((a, b) => a.date.localeCompare(b.date))
  if (days.length === 0) return undefined

  const localMax = days.reduce(
    (best, day) => (day.total > best.total ? { date: day.date, total: day.total } : best),
    { date: '', total: 0 },
  )
  let localStreak = 0
  let running = 0
  for (let i = 0; i < days.length; i += 1) {
    const day = days[i]
    if (!day) continue
    const prev = days[i - 1]
    const consecutive = !prev || dayGap(prev.date, day.date) === 1
    running = day.total > 0 ? (consecutive ? running + 1 : 1) : 0
    localStreak = Math.max(localStreak, running)
  }
  const backend = rec(raw.summary)
  const backendMax = rec(backend.maxDay)
  const summary = {
    activeDays: n(backend.activeDays) || days.filter((day) => day.total > 0).length,
    totalTokens: n(backend.totalTokens) || days.reduce((sum, day) => sum + day.total, 0),
    longestStreak: n(backend.longestStreak) || localStreak,
    maxDay: {
      date: s(backendMax.date) || localMax.date,
      total: n(backendMax.total) || localMax.total,
    },
  }
  return {
    startDate: s(raw.startDate, days[0]?.date ?? ''),
    endDate: s(raw.endDate, days[days.length - 1]?.date ?? ''),
    days,
    summary,
  }
}

function adaptPointStatEntry(value: unknown): MyPointStatEntry | null {
  const raw = rec(value)
  if (!value || typeof value !== 'object') return null
  const entry: MyPointStatEntry = {
    points: n(raw.points),
    requests: n(raw.requests),
  }
  const name = s(raw.name)
  const profile = s(raw.profile)
  const model = s(raw.model)
  const protocol = s(raw.protocol)
  if (name) entry.name = name
  if (profile) entry.profile = profile
  if (model) entry.model = model
  if (protocol) entry.protocol = protocol
  return entry
}

function adaptPointStatMap(value: unknown): Record<string, MyPointStatEntry> {
  const out: Record<string, MyPointStatEntry> = {}
  if (Array.isArray(value)) {
    for (const item of value) {
      const entry = adaptPointStatEntry(item)
      const key = entry?.model || entry?.profile || entry?.name
      if (entry && key) out[key] = entry
    }
    return out
  }
  for (const [key, item] of Object.entries(rec(value))) {
    const entry = adaptPointStatEntry(item)
    if (entry) out[key] = entry
  }
  return out
}

function adaptPointStats(value: unknown): MyPointStats | undefined {
  if (!value) return undefined
  const raw = rec(value)
  const daily = list(raw.daily)
    .map((day) => ({ date: s(day.date), points: n(day.points), requests: n(day.requests) }))
    .filter((day) => Boolean(day.date))
  const entries = (input: unknown): MyPointStatEntry[] =>
    list(input)
      .map(adaptPointStatEntry)
      .filter((entry): entry is MyPointStatEntry => Boolean(entry))
  const peak = rec(raw.peakDay)
  return {
    days: n(raw.days) || undefined,
    from: s(raw.from) || undefined,
    to: s(raw.to) || undefined,
    unitTokens: n(raw.unitTokens) || undefined,
    daily,
    totalPoints: n(raw.totalPoints),
    avgDailyPoints: n(raw.avgDailyPoints),
    todayPoints: n(raw.todayPoints),
    activeDays: n(raw.activeDays),
    peakDay: s(peak.date) ? { date: s(peak.date), points: n(peak.points) } : null,
    requests: n(raw.requests),
    billingWeightedTokens: n(raw.billingWeightedTokens) || undefined,
    byModel: adaptPointStatMap(raw.byModel),
    byProfile: adaptPointStatMap(raw.byProfile),
    topProfiles: entries(raw.topProfiles),
    topModels: entries(raw.topModels),
  }
}

function adaptProfileStats(value: unknown): Record<string, MyProfileStat> | undefined {
  if (!value) return undefined
  const out: Record<string, MyProfileStat> = {}
  for (const [key, item] of Object.entries(rec(value))) {
    const raw = rec(item)
    out[key] = {
      requests: n(raw.requests),
      tokens: n(raw.tokens, n(raw.total)),
      points: n(raw.points),
      cacheRead: n(raw.cacheRead),
      cacheWrite: n(raw.cacheWrite),
      weighted: n(raw.weighted),
      billingWeightedTokens: n(raw.billingWeightedTokens),
      todayRequests: n(raw.todayRequests),
      todayTokens: n(raw.todayTokens),
      todayPoints: n(raw.todayPoints),
    }
  }
  return Object.keys(out).length > 0 ? out : undefined
}

function adaptModelRows(value: unknown): MyModelStat[] | undefined {
  if (!Array.isArray(value)) return undefined
  const rows = value.map((item) => {
    const raw = rec(item)
    return {
      profile: s(raw.profile),
      profileName: s(raw.profileName, s(raw.profile)),
      model: s(raw.model),
      protocol: s(raw.protocol) || undefined,
      requests: n(raw.requests),
      inputTokens: n(raw.inputTokens),
      outputTokens: n(raw.outputTokens),
      cacheRead: n(raw.cacheRead),
      cacheWrite: n(raw.cacheWrite),
      total: n(raw.total),
      weighted: n(raw.weighted),
      billingWeightedTokens: n(raw.billingWeightedTokens),
      points: n(raw.points),
      rate: n(raw.rate, 1),
      rateIsDefault: raw.rateIsDefault === undefined ? undefined : Boolean(raw.rateIsDefault),
      inPeak: raw.inPeak === undefined ? undefined : Boolean(raw.inPeak),
    }
  })
  return rows.length > 0 ? rows : undefined
}

function adaptQuotaNotice(value: unknown): MyQuotaNotice[] | undefined {
  const notices = list(value)
    .map((item) => {
      const raw = rec(item)
      const tone = s(raw.tone)
      return {
        kind: s(raw.kind),
        tone:
          tone === 'accent' || tone === 'warn' || tone === 'bad' || tone === 'plain'
            ? (tone as MyQuotaNotice['tone'])
            : undefined,
        title: s(raw.title),
        text: s(raw.text),
      }
    })
    .filter((notice) => Boolean(notice.title) && Boolean(notice.text))
  return notices.length > 0 ? notices : undefined
}

function adaptPlan(value: unknown): MyPreferredPlan | null {
  const raw = rec(value)
  const suffix = s(raw.suffix)
  if (!suffix) return null
  const plan: MyPreferredPlan = { suffix, name: s(raw.name, suffix) }
  const protocol = s(raw.protocol)
  if (protocol === 'anthropic' || protocol === 'responses') plan.protocol = protocol
  const directUrl = s(raw.directUrl)
  if (directUrl) plan.directUrl = directUrl
  const billingType = s(raw.billingType)
  if (billingType) plan.billingType = billingType
  const quotaPool = s(raw.quotaPool)
  if (quotaPool) plan.quotaPool = quotaPool
  const quotaPoolLabel = s(raw.quotaPoolLabel)
  if (quotaPoolLabel) plan.quotaPoolLabel = quotaPoolLabel
  const tags = Array.isArray(raw.tags) ? raw.tags.map((tag) => s(tag)).filter(Boolean) : []
  if (tags.length > 0) plan.tags = tags
  if (n(raw.limit) > 0) plan.limit = n(raw.limit)
  if (n(raw.userLimit) > 0) plan.userLimit = n(raw.userLimit)
  if (n(raw.peak) > 0) plan.peak = n(raw.peak)
  if (n(raw.offPeak) > 0) plan.offPeak = n(raw.offPeak)
  if (n(raw.pointPeak) > 0) plan.pointPeak = n(raw.pointPeak)
  if (n(raw.pointOffPeak) > 0) plan.pointOffPeak = n(raw.pointOffPeak)
  if (Array.isArray(raw.modelRates)) {
    const rates: PointModelRate[] = []
    for (const item of raw.modelRates) {
      const r = rec(item)
      const model = s(r.model)
      if (model) rates.push({ model, peak: n(r.peak, 1), offPeak: n(r.offPeak, 1) })
    }
    if (rates.length > 0) plan.modelRates = rates
  }
  const pointDefault = rec(raw.pointDefault)
  if (pointDefault && Boolean(pointDefault.set)) {
    plan.pointDefault = { peak: n(pointDefault.peak, 1), offPeak: n(pointDefault.offPeak, 1), set: true }
  }
  const pointCap = rec(raw.pointCap)
  const capScope = pointCap.scope
  if (capScope === 'user' || capScope === 'total') {
    plan.pointCap = { scope: capScope, points: n(pointCap.points), period: s(pointCap.period, 'month') }
  }
  if (raw.cacheReadQuotaRate !== undefined) plan.cacheReadQuotaRate = n(raw.cacheReadQuotaRate)
  if (raw.inPeak !== undefined) plan.inPeak = Boolean(raw.inPeak)
  if (raw.isDefault !== undefined) plan.isDefault = Boolean(raw.isDefault)
  if (raw.pointsEligible !== undefined) plan.pointsEligible = Boolean(raw.pointsEligible)
  if (raw.directConnect !== undefined) plan.directConnect = Boolean(raw.directConnect)
  if (raw.inGroup !== undefined) plan.inGroup = Boolean(raw.inGroup)
  return plan
}

/** GET /api/production/me → 产出画像视图模型。 */
export function adaptMyProduction(value: unknown): MyProductionProfile {
  const raw = rec(value)
  const totalsRaw = raw.totals === undefined ? undefined : rec(raw.totals)
  let totals: MyProductionTotals | undefined
  if (totalsRaw) {
    totals = {
      net_lines: n(totalsRaw.net_lines, n(totalsRaw.netLines)),
      files: n(totalsRaw.files),
      fail_rate:
        totalsRaw.fail_rate === null ? null : n(totalsRaw.fail_rate, n(totalsRaw.failRate)),
      rewrite_rate:
        totalsRaw.rewrite_rate === null
          ? null
          : n(totalsRaw.rewrite_rate, n(totalsRaw.rewriteRate)),
      tool_calls: n(totalsRaw.tool_calls),
      edit_count: n(totalsRaw.edit_count),
      lines_add: n(totalsRaw.lines_add),
      lines_del: n(totalsRaw.lines_del),
      edit_errors: n(totalsRaw.edit_errors),
      verify_runs: n(totalsRaw.verify_runs),
      output_tokens: n(totalsRaw.output_tokens),
      verify_density: totalsRaw.verify_density === null ? null : n(totalsRaw.verify_density),
      token_per_line: totalsRaw.token_per_line === null ? null : n(totalsRaw.token_per_line),
    }
  }
  const healthRaw = rec(raw.health)
  const health =
    healthRaw.ratio === undefined && healthRaw.cacheRead === undefined
      ? undefined
      : {
          userKey: s(healthRaw.userKey) || undefined,
          userName: s(healthRaw.userName) || undefined,
          cacheRead: n(healthRaw.cacheRead),
          inputTokens: n(healthRaw.inputTokens),
          ratio: n(healthRaw.ratio),
          advice: s(healthRaw.advice),
        }
  const idleRaw = rec(raw.idle)
  const idle =
    idleRaw.message === undefined
      ? undefined
      : {
          active: Boolean(idleRaw.active),
          tokens: n(idleRaw.tokens),
          window: s(idleRaw.window) || undefined,
          windowLabel: s(idleRaw.windowLabel) || undefined,
          message: s(idleRaw.message),
        }
  return {
    available: Boolean(raw.available),
    reason: s(raw.reason) || undefined,
    range: s(raw.range) || undefined,
    from: s(raw.from) || undefined,
    to: s(raw.to) || undefined,
    userKey: s(raw.userKey) || undefined,
    userName: s(raw.userName) || undefined,
    totals,
    days: list(raw.days).map((day) => ({
      date: s(day.date),
      la: n(day.la),
      ld: n(day.ld),
      edits: n(day.edits),
      errs: n(day.errs),
    })),
    files: list(raw.files).map((file) => ({
      path: s(file.path),
      edits: n(file.edits),
      lines_add: n(file.lines_add),
    })),
    languages: list(raw.languages).map((item) => ({
      ext: s(item.ext),
      lines_add: n(item.lines_add),
      edits: n(item.edits),
    })),
    tools: list(raw.tools).map((item) => ({
      tool: s(item.tool),
      calls: n(item.calls),
      file_edits: n(item.file_edits),
      lines_add: n(item.lines_add),
    })),
    filesTruncated: Boolean(raw.filesTruncated),
    health,
    idle,
    advice: Array.isArray(raw.advice)
      ? raw.advice.map((item) => s(item)).filter(Boolean)
      : undefined,
    rows: Array.isArray(raw.rows) ? (raw.rows as MyProductionProfile['rows']) : undefined,
  }
}

/** 两个 YYYY-MM-DD 之间相差的自然日数（b - a）。 */
function dayGap(a: string, b: string): number {
  const start = Date.parse(`${a}T00:00:00Z`)
  const end = Date.parse(`${b}T00:00:00Z`)
  if (Number.isNaN(start) || Number.isNaN(end)) return Number.NaN
  return Math.round((end - start) / 86_400_000)
}

function adaptQuota(raw: Raw): MyQuotaInfo {
  const pools = list(raw.pools)
  const unlimited = Boolean(raw.unlimited)
  const limit = n(raw.limit)
  const used = n(raw.used)
  const quota: MyQuotaInfo = {
    limit,
    used,
    remaining: n(raw.remaining),
    rate: n(raw.rate, 1),
    inPeak: Boolean(raw.inPeak),
    bonus: n(raw.bonus),
    resetApplied: Boolean(raw.resetApplied),
    resetAt: s(raw.resetAt) || undefined,
    // rawUsed 是未计权的实际用量，与 used 不同即说明计权折算生效。
    rawUsed: raw.rawUsed === undefined ? undefined : n(raw.rawUsed),
    cacheRead: raw.cacheRead === undefined ? undefined : n(raw.cacheRead),
    autoAdjusted: Boolean(raw.autoAdjusted),
    cacheReadQuotaRate: n(raw.cacheReadQuotaRate),
    pointsMode: Boolean(raw.pointsMode),
    poolMode: pools.length > 0,
    unlimited,
  }
  return quota
}

function adaptPoints(raw: Raw | undefined): MyPointsInfo | undefined {
  if (!raw) return undefined
  const settings = rec(raw.settings)
  const period = rec(raw.period)
  const total = n(raw.totalPoints, n(raw.budgetPoints) + n(raw.grantPoints))
  return {
    enabled: Boolean(raw.enabled),
    unitTokens: n(settings.unit, 10000),
    usedPoints: n(raw.usedPoints),
    usedWeightedTokens: n(raw.usedWeightedTokens) || undefined,
    periodElapsedDays: n(raw.periodElapsedDays) || undefined,
    avgDailyPoints: n(raw.avgDailyPoints) || undefined,
    projectedExhaustDate: s(raw.projectedExhaustDate) || undefined,
    budgetPoints: total,
    exhausted: total > 0 ? n(raw.remainingPoints) <= 0 : false,
    periodStart: s(period.start),
    periodEnd: s(period.end),
    cacheReadFactor: n(settings.cacheReadFactor),
    cacheWriteFactor: n(settings.cacheWriteFactor),
  }
}

function adaptCheckin(value: unknown): MyCheckInInfo | undefined {
  if (!value) return undefined
  const raw = rec(value)
  const mode = s(raw.mode) || undefined
  const pointsMode = mode === 'points' || Number(raw.todayPoints) > 0 || raw.minPoints !== undefined
  return {
    available: Boolean(raw.available),
    enabled: Boolean(raw.enabled),
    mode: mode ?? (pointsMode ? 'points' : 'quota'),
    streak: n(raw.streak),
    totalCheckIns: n(raw.totalCheckIns),
    totalTokens: n(raw.totalTokens),
    totalPoints: n(raw.totalPoints),
    checkedInToday: Boolean(raw.checkedInToday),
    todayAmount: n(raw.todayAmount),
    todayPoints: n(raw.todayPoints),
    todayPools: Array.isArray(raw.todayPools) ? raw.todayPools.map((v) => s(v)) : [],
    minTokens: n(raw.minTokens),
    maxTokens: n(raw.maxTokens),
    minPoints: n(raw.minPoints),
    maxPoints: n(raw.maxPoints),
  }
}

/** 把成员面 my-usage 按 section 适配成视图模型。 */
export function adaptMyUsage(
  _section: string,
  rawValue: unknown,
  extras: {
    points?: unknown
    quotaRequest?: unknown
    preferred?: unknown
  } = {},
): MyUsageResponse {
  const raw = rawValue as MyUsageRaw
  const range = raw.range ?? raw.usageRange ?? {}
  const pointsPayload = rec(extras.points).pointsSection
    ? rec(rec(extras.points).pointsSection)
    : rec(extras.points)
  const quotaRequestRaw = rec(extras.quotaRequest)

  const quota = adaptQuota(rec(raw.quota))
  const pools = list(rec(raw.quota).pools)
  const profileQuotas: MyProfileQuota[] = pools.map((pool) => {
    const limit = n(pool.limit)
    const used = n(pool.used)
    const pct = limit > 0 ? Math.min(100, (used / limit) * 100) : 0
    return {
      name: s(pool.label) || s(pool.name) || '额度池',
      suffix: s(pool.name),
      isPool: true,
      type: '额度池',
      limit,
      used,
      remaining: n(pool.remaining),
      pct,
      rate: 1,
      inPeak: false,
      cacheReadQuotaRate: 0,
    }
  })

  const availableProfiles: ProfileSummary[] = Array.isArray(raw.profiles)
    ? (raw.profiles.map((item) => {
        // 不同分区的 profiles 可能是字符串（方案名）或对象（listProfiles 精简信息）。
        if (item && typeof item === 'object') {
          const value = item as Record<string, unknown>
          const suffix = s(value.suffix) || s(value.name)
          return {
            name: s(value.name) || suffix,
            suffix,
            isDefault: Boolean(value.isDefault),
            protocol: s(value.protocol) || undefined,
            billingType: s(value.billingType) || undefined,
          }
        }
        const suffix = s(item)
        return { name: suffix, suffix, isDefault: false }
      }) as unknown as ProfileSummary[])
    : []

  const fallbackPlans: MyPreferredPlan[] = availableProfiles.map((item) => ({
    name: item.name,
    suffix: item.suffix,
    ...(item.protocol === 'anthropic' || item.protocol === 'responses'
      ? { protocol: item.protocol }
      : {}),
  }))
  // 后端 plans 明细优先（含名称/协议/倍率/直连地址）；可能按协议分组，也可能是平铺数组。
  // 两者都兼容，最后退回已授权方案列表。
  const preferSource =
    extras.preferred ?? rec((rawValue as Record<string, unknown>).preferredProfiles)
  const preferRaw = rec(preferSource)
  const flatPlans = Array.isArray(preferRaw.plans)
    ? (preferRaw.plans as unknown[])
        .map(adaptPlan)
        .filter((plan): plan is MyPreferredPlan => Boolean(plan))
    : []
  const plansFor = (protocol: 'anthropic' | 'responses'): MyPreferredPlan[] => {
    const keyed = list(rec(preferRaw.plans)[protocol])
      .map(adaptPlan)
      .filter((plan): plan is MyPreferredPlan => Boolean(plan))
    if (keyed.length > 0) {
      return keyed.map((plan) => ({ ...plan, protocol: plan.protocol ?? protocol }))
    }
    if (flatPlans.length > 0) {
      return flatPlans
        .filter((plan) => plan.protocol === undefined || plan.protocol === protocol)
        .map((plan) => ({ ...plan, protocol: plan.protocol ?? protocol }))
    }
    return fallbackPlans.filter(
      (plan) => plan.protocol === undefined || plan.protocol === protocol,
    )
  }
  const preferredInfo = (protocol: 'anthropic' | 'responses') => {
    const preferred = rec(preferRaw.preferred)
    const suffix = s(preferred[protocol])
    const plan = plansFor(protocol).find((item) => item.suffix === suffix)
    return { suffix, name: plan?.name ?? suffix, active: Boolean(suffix) }
  }
  const autoFor = (protocol: 'anthropic' | 'responses') => {
    const autoRaw = rec(rec(preferRaw.auto)[protocol])
    return {
      available: Boolean(autoRaw.available),
      groupName: s(autoRaw.groupName) || undefined,
      headName: s(autoRaw.headName) || undefined,
      inPeak: autoRaw.inPeak === undefined ? undefined : Boolean(autoRaw.inPeak),
    }
  }
  const selfSelectRaw = preferRaw.allowSelfSelect ?? preferRaw.selfSelect

  const preferred: MyPreferredProfiles | undefined = preferSource
    ? {
        selfSelect: Boolean(selfSelectRaw),
        anthropic: preferredInfo('anthropic'),
        responses: preferredInfo('responses'),
        plans: { anthropic: plansFor('anthropic'), responses: plansFor('responses') },
        auto: { anthropic: autoFor('anthropic'), responses: autoFor('responses') },
      }
    : undefined

  const quotaRequest: MyQuotaRequestInfo | undefined = extras.quotaRequest
    ? {
        available: Boolean(quotaRequestRaw.available),
        enabled: Boolean(quotaRequestRaw.enabled),
        weeklyLimit: n(quotaRequestRaw.weeklyLimit),
        remaining: n(quotaRequestRaw.remaining),
        todaySubmitted: Boolean(quotaRequestRaw.todaySubmitted),
        handledThisWeek: n(quotaRequestRaw.handledThisWeek),
        pools: list(quotaRequestRaw.pools).map((pool) => ({
          name: s(pool.name),
          label: s(pool.label, s(pool.name)),
          limited: Boolean(pool.limited),
        })),
        myRecent: list(quotaRequestRaw.myRecent).map((item) => ({
          status: s(item.status, 'pending') as MyQuotaRequestInfo['myRecent'][number]['status'],
          reason: s(item.reason),
          poolLabel: s(item.poolLabel) || undefined,
          createdAt: s(item.createdAt),
          adminNote: s(item.adminNote),
        })),
      }
    : undefined

  let rateCard: MyRateCardRow[] | undefined
  if (Array.isArray(raw.rates)) {
    rateCard = []
    for (const plan of raw.rates) {
      const planRow = rec(plan)
      for (const model of list(planRow.models)) {
        rateCard.push({
          model: s(model.model),
          peak: n(planRow.peakQuotaRate, n(model.quotaRate, 1)),
          offPeak: n(planRow.offPeakQuotaRate, n(model.quotaRate, 1)),
          pointRate: n(model.pointRate) || undefined,
          pointPeak: n(model.pointPeakRate) || undefined,
          pointOffPeak: n(model.pointOffPeakRate) || undefined,
          contextWindow: n(model.contextWindow) || undefined,
          multimodal: model.multimodal === undefined ? undefined : Boolean(model.multimodal),
          profile: s(planRow.name),
        })
      }
    }
  }

  const response: MyUsageResponse = {
    username: s(raw.username),
    profile: s(raw.profileName) || s(raw.profile) || nameOf(raw.profiles?.[0]) || '全部方案',
    availableProfiles,
    quota,
    today: {
      total: n(rec(raw.today).total),
      requests: n(rec(raw.today).requests),
      input: n(rec(raw.today).input),
      output: n(rec(raw.today).output),
      cacheWrite: n(rec(raw.today).cacheWrite),
      cacheRead: n(rec(raw.today).cacheRead),
    },
    usageRange: {
      start: s(range.start),
      end: s(range.end),
      label: s(range.start) && s(range.end) ? `${s(range.start)} ~ ${s(range.end)}` : '近 30 天',
    },
    profileQuotas,
    rateCard,
    points: adaptPoints(pointsPayload),
    checkin: adaptCheckin(rec(pointsPayload).checkin),
    quotaRequest,
    preferredProfiles: preferred,
  }

  if (Array.isArray(raw.trend)) {
    response.trend = recordTrend(raw.trend)
  }
  if (Array.isArray(raw.models)) {
    response.models = recordModels(raw.models)
  }
  if (Array.isArray(raw.clients)) {
    response.clients = recordClients(raw.clients)
  }
  if (Array.isArray(raw.hourly)) {
    response.hourly = recordHourly(raw.hourly)
  }
  if (raw.heatmap) {
    response.heatmap = adaptHeatmap(rec(raw.heatmap))
  }
  const pointStats = adaptPointStats(raw.pointStats)
  if (pointStats) response.pointStats = pointStats
  const profileStats = adaptProfileStats(raw.profileStats)
  if (profileStats) response.profileStats = profileStats
  const modelRows = adaptModelRows(raw.modelRows)
  if (modelRows) response.modelRows = modelRows
  const quotaNotice = adaptQuotaNotice(raw.quotaNotice)
  if (quotaNotice) response.quotaNotice = quotaNotice
  if (raw.leaderboard) {
    // leaderboard 由 LeaderboardSection 单独渲染，这里只保留以兼容类型。
    response.leaderboard = raw.leaderboard as unknown as MyUsageResponse['leaderboard']
  }
  if (raw.review !== undefined) {
    const reviewRaw = rec(raw.review)
    response.review = {
      available: reviewRaw.available === undefined ? undefined : Boolean(reviewRaw.available),
      enabled: reviewRaw.enabled === undefined ? undefined : Boolean(reviewRaw.enabled),
      repoCount: n(reviewRaw.repoCount) || undefined,
      unread: n(reviewRaw.unread),
      lastSeenAt: s(reviewRaw.lastSeenAt) || undefined,
      note: s(reviewRaw.note) || undefined,
    }
    response.pending = n(reviewRaw.unread)
  }
  return response
}

/** 成员排行榜载荷（/api/my-usage?section=leaderboard）→ 视图模型。 */
export function adaptLeaderboard(rawValue: unknown): LeaderboardResponse {
  const raw = rec(rawValue)
  const source = rec(raw.leaderboard)
  const rows = list(source.rows).map((row) => ({
    rank: n(row.rank),
    name: s(row.name) || s(row.userName) || s(row.user_name) || s(row.userKey),
    value: n(row.value, n(row.requests) || n(row.tokens)),
    isMe: Boolean(row.isMe),
    userKey: s(row.userKey) || s(row.user_key) || undefined,
    detail: rec(row.detail) as Record<string, number>,
  }))
  let me: LeaderboardResponse['me']
  for (const row of rows) {
    if (row.isMe) me = { rank: row.rank, value: row.value }
  }
  const cohortRaw = rec(source.cohort)
  const dimensions = list(source.dimensions).map((item) => ({
    key: s(item.key),
    label: s(item.label, s(item.key)),
    unit: s(item.unit) || undefined,
    available: item.available === undefined ? undefined : Boolean(item.available),
    minSample: n(item.minSample) || undefined,
  }))
  return {
    rows,
    dimension: s(source.dimension) || undefined,
    dimensionLabel: s(source.dimensionLabel) || undefined,
    unit: s(source.unit) || undefined,
    hint: s(source.hint) || undefined,
    window: s(source.window) || undefined,
    me:
      me ??
      (rec(source.me).rank
        ? { rank: n(rec(source.me).rank), value: n(rec(source.me).value) }
        : undefined),
    note: s(source.note) || s(raw.error) || undefined,
    sample: { minRequests: n(rec(source.sample).minRequests) || undefined },
    cohort: {
      active: n(cohortRaw.active) || undefined,
      qualified: n(cohortRaw.qualified) || undefined,
      total: n(cohortRaw.total) || undefined,
      listed: n(cohortRaw.listed) || undefined,
    },
    dimensions: dimensions.length > 0 ? dimensions : undefined,
  }
}

/** 会话聚合（my-activity）摘要字段兜底。 */
export function activitySummary(rawValue: unknown): {
  sessions: number
  requests: number
  tokens: number
} {
  const raw = rec(rawValue)
  const rows = list(raw.rows)
  return {
    sessions: rows.reduce((sum, row) => sum + n(row.sessions), 0),
    requests: rows.reduce((sum, row) => sum + n(row.requests), 0),
    tokens: rows.reduce((sum, row) => sum + n(row.tokens), 0),
  }
}

export type { SessionRow }

// ───────────────────────────── 方案模型分析 ─────────────────────────────

/**
 * 把 GET /api/plan-model-analysis 归一成视图模型。
 *
 * Go 把明细放在 `modelAnalysis.rows`（`rows` 为旧 mock 形状），同时下发
 * summary/modelAnalysis/windowLabel；视图层统一只读归一后的结构。
 */
export function adaptPlanModelAnalysis(rawValue: unknown): PlanModelAnalysisResponse {
  const raw = rec(rawValue)
  const analysisRaw = rec(raw.modelAnalysis)
  const summaryRaw = rec(raw.summary)
  const toRow = (value: unknown): PlanModelAnalysisRow => {
    const row = rec(value)
    const billShare = row.billShare === undefined ? undefined : n(row.billShare)
    return {
      model: s(row.model),
      profile: s(row.profile) || undefined,
      requests: row.requests === undefined ? undefined : n(row.requests),
      inputTokens: row.inputTokens === undefined ? undefined : n(row.inputTokens),
      outputTokens: row.outputTokens === undefined ? undefined : n(row.outputTokens),
      weighted: row.weighted === undefined ? undefined : n(row.weighted),
      raw: row.raw === undefined ? undefined : n(row.raw),
      billShare,
      cumShare: row.cumShare === undefined ? undefined : n(row.cumShare),
      effRate: row.effRate === undefined ? undefined : n(row.effRate),
      cost: row.cost === undefined ? undefined : n(row.cost),
      share: row.share === undefined ? billShare : n(row.share),
    }
  }
  // 旧形状直接平铺 rows；Go 形状放在 modelAnalysis 里。
  const sourceRows = Array.isArray(raw.rows) ? list(raw.rows) : list(analysisRaw.rows)
  const rows = sourceRows.map(toRow).filter((row) => row.model !== '')
  const topRaw = analysisRaw.topModel
  return {
    ok: raw.ok === undefined ? true : Boolean(raw.ok),
    rows,
    window: s(raw.window) || undefined,
    windowLabel: s(raw.windowLabel) || undefined,
    profile: s(raw.profile) || undefined,
    profileName: s(raw.profileName) || undefined,
    from: s(raw.from) || undefined,
    to: s(raw.to) || undefined,
    generatedAt: s(raw.generatedAt) || undefined,
    summary: {
      requests: n(summaryRaw.requests) || undefined,
      input: n(summaryRaw.input) || undefined,
      output: n(summaryRaw.output) || undefined,
      cacheWrite: n(summaryRaw.cacheWrite) || undefined,
      cacheRead: n(summaryRaw.cacheRead) || undefined,
      total: n(summaryRaw.total) || undefined,
      weighted: n(summaryRaw.weighted) || undefined,
      activeUsers: n(summaryRaw.activeUsers) || undefined,
      daysWithData: n(summaryRaw.daysWithData) || undefined,
    },
    modelAnalysis: {
      rows,
      topModel: topRaw ? toRow(topRaw) : null,
      top2Share: n(analysisRaw.top2Share),
      attribution: n(analysisRaw.attribution),
      planWeighted: n(analysisRaw.planWeighted),
      planRequests: n(analysisRaw.planRequests),
    },
  }
}
