/**
 * Mock 后端：浏览器内模拟 cc-team-go 的管理面 / 成员面接口。
 *
 * 仅用于「后端未就绪」时的演示与前端自测：
 * - src/api/client.ts 仅在开发环境网络错误时自动回退到这里（或显式 VITE_USE_MOCK=1）；
 * - 状态保存在内存中（刷新后重置），写操作会同步内存里的 config，页面行为与真实后端一致；
 * - 每个写操作都记录一条操作日志，便于验证「操作日志」页。
 */

import type {
  AppConfig,
  AppConfig as AppConfigType,
  AuditLogRow,
  CodeReviewComment,
  CodeReviewRun,
  MyActivityResponse,
  MyNotificationsResponse,
  MyReviewResponse,
  MyUsageResponse,
  NotificationItem,
  PointBudgetUser,
  QuotaRequestItem,
  StatsPayload,
  UsageRow,
} from '@/api/types'
import { addDays, todayBJ } from '@/utils/time'
import { toSettingsView } from '@/api/settings-model'

import {
  buildAuditLog,
  buildCodeReview,
  buildConcurrency,
  buildHeatmap,
  buildMyActivity,
  buildMyRequests,
  buildNotifications,
  buildPlanExportJobs,
  buildPlanModelAnalysis,
  buildPointBudgets,
  buildProduction,
  buildProductionAlerts,
  buildProductionCosts,
  buildProductionProjects,
  buildQuotaRequests,
  buildSchedule,
  buildSessions,
  buildStats,
  buildUpstreamSites,
  createMockConfig,
  MOCK_PROFILES,
  MOCK_TODAY,
  MOCK_USERS,
} from './data'

export interface MockResponse {
  status: number
  body: unknown
  contentType?: string
}

interface State {
  authenticated: boolean
  username: string
  config: AppConfigType
  stats: StatsPayload
  errors: NonNullable<StatsPayload['errors']>
  audit: AuditLogRow[]
  quotaRequests: QuotaRequestItem[]
  notifications: NotificationItem[]
  pointBudgets: PointBudgetUser[]
  upstreamSites: ReturnType<typeof buildUpstreamSites>
  upstreamUpdatedAt: string
  runs: CodeReviewRun[]
  comments: CodeReviewComment[]
  repos: AppConfigType['codeReview']['repos']
  exportJobs: ReturnType<typeof buildPlanExportJobs>['jobs']
  importPreview: { sourceHash: string; counts: Record<string, number> } | null
  checkin: Record<
    string,
    {
      checkedInToday: boolean
      todayAmount: number
      streak: number
      total: number
      poolCount: number
    }
  >
  prefs: Record<string, { anthropic: string; responses: string }>
  memberNotify: Record<string, { email: string; enabled: boolean }>
  myReviewSeen: Set<string>
}

function ok(body: unknown, status = 200): MockResponse {
  return { status, body }
}

function fail(status: number, code: string, message: string): MockResponse {
  return { status, body: { error: { code, message } } }
}

function text(body: string): MockResponse {
  return { status: 200, body, contentType: 'text/plain;charset=utf-8' }
}

function parse(path: string): { pathname: string; query: URLSearchParams } {
  const url = new URL(path, 'http://mock.local')
  return { pathname: url.pathname, query: url.searchParams }
}

function num(value: string | null, fallback = 0): number {
  const n = Number(value)
  return Number.isFinite(n) ? n : fallback
}

export class MockBackend {
  private state: State | null = null

  private ensure(): State {
    if (this.state) return this.state
    const config = createMockConfig()
    const { stats } = buildStats(config)
    const review = buildCodeReview(() => Date.now())
    const checkin: State['checkin'] = {}
    const prefs: State['prefs'] = {}
    const memberNotify: State['memberNotify'] = {}
    for (const user of MOCK_USERS) {
      checkin[user.key] = {
        checkedInToday: false,
        todayAmount: 0,
        streak: 12,
        total: 96,
        poolCount: 1,
      }
      prefs[user.key] = { anthropic: '', responses: '' }
      memberNotify[user.key] = { email: `${user.username}@team.local`, enabled: true }
    }
    this.state = {
      authenticated: sessionStorage.getItem('cc_mock_anon') !== '1',
      username: 'admin',
      config,
      stats,
      errors: stats.errors ?? [],
      audit: buildAuditLog(),
      quotaRequests: buildQuotaRequests(),
      notifications: buildNotifications(),
      pointBudgets: buildPointBudgets(config),
      upstreamSites: buildUpstreamSites(),
      upstreamUpdatedAt: new Date().toISOString(),
      runs: review.runs,
      comments: review.comments,
      repos: review.repos,
      exportJobs: buildPlanExportJobs().jobs,
      importPreview: null,
      checkin,
      prefs,
      memberNotify,
      myReviewSeen: new Set(),
    }
    return this.state
  }

  private audit(actor: string, action: string, target: string, detail: string): void {
    const state = this.ensure()
    state.audit.unshift({
      id: Date.now(),
      time: new Date().toISOString(),
      actor,
      action,
      target,
      detail,
      ip: '127.0.0.1',
    })
  }

  private member(
    headers: Record<string, string>,
    query: URLSearchParams,
  ): (typeof MOCK_USERS)[number] | null {
    const auth = headers.authorization ?? headers.Authorization ?? ''
    const bearer = /^Bearer\s+(.+)$/i.exec(auth)?.[1]
    const key = bearer ?? query.get('key') ?? ''
    if (!key) return null
    return MOCK_USERS.find((u) => u.vk === key || u.key === key) ?? null
  }

  handle(
    method: string,
    rawPath: string,
    body: unknown,
    headers: Record<string, string> = {},
  ): MockResponse {
    const state = this.ensure()
    const { pathname, query } = parse(rawPath)
    const m = method.toUpperCase()

    // ── 鉴权 ────────────────────────────────────────────────
    if (pathname === '/api/login' && m === 'POST') {
      const payload = (body ?? {}) as { password?: string }
      if (payload.password && payload.password.length > 0) {
        state.authenticated = true
        sessionStorage.removeItem('cc_mock_anon')
        this.audit('admin', '登录', 'admin', '管理员登录成功')
        return ok({ ok: true, username: 'admin', role: 'admin' })
      }
      return fail(401, 'invalid_password', '密码错误，请重试（演示环境任意非空口令均可登录）')
    }
    if (pathname === '/api/logout' && m === 'POST') {
      state.authenticated = false
      sessionStorage.setItem('cc_mock_anon', '1')
      this.audit('admin', '退出', 'admin', '管理员退出登录')
      return ok({ ok: true })
    }
    if (pathname === '/api/session') {
      return ok({
        authenticated: state.authenticated,
        username: state.authenticated ? state.username : undefined,
        role: state.authenticated ? 'admin' : undefined,
      })
    }
    if (pathname === '/health') {
      return ok({ status: 'ok', role: 'mock', version: '0.0.0-mock', uptime_seconds: 60 })
    }

    // ── 统计 ────────────────────────────────────────────────
    if (pathname === '/api/stats' && m === 'GET') {
      const profile = query.get('profile') ?? ''
      const protocol = query.get('protocol') ?? ''
      const payload: StatsPayload = { ...state.stats, errors: state.errors }
      payload.users = state.stats.users
      if (protocol) {
        const allowed = new Set(
          MOCK_PROFILES.filter((p) => p.protocol === protocol).flatMap((p) =>
            MOCK_USERS.filter((u) => (state.config.profiles[p.name]?.users ?? {})[u.key]).map(
              (u) => u.key,
            ),
          ),
        )
        if (payload.users) {
          payload.users = Object.fromEntries(
            Object.entries(payload.users).filter(([key]) => allowed.has(key)),
          )
        }
      }
      if (profile) {
        payload.profileView = profile
      }
      return ok(payload)
    }
    if (pathname === '/api/user-hours') {
      return ok(this.userHours(query.get('user') ?? '', query.get('start') ?? MOCK_TODAY))
    }
    if (pathname === '/api/concurrency') {
      const granularity = query.get('granularity') === 'second' ? 'second' : 'minute'
      return ok(buildConcurrency(granularity))
    }
    if (pathname === '/api/clear-errors' && m === 'POST') {
      const cleared = state.errors.length
      state.errors = []
      state.stats.errors = []
      this.audit('admin', '清空统计', 'errors', `清除 ${cleared} 条错误记录`)
      return ok({ ok: true, cleared })
    }
    if (pathname === '/api/upstream-quota' && m === 'GET') {
      const providers: Record<string, (typeof state.upstreamSites)[number]> = {}
      for (const site of state.upstreamSites) providers[site.key] = site
      return ok({
        enabled: state.config.upstreamQuota.enabled,
        generatedAt: state.upstreamUpdatedAt,
        sites: state.upstreamSites,
        providers,
      })
    }
    if (pathname === '/api/upstream-quota/refresh' && m === 'POST') {
      state.upstreamUpdatedAt = new Date().toISOString()
      return ok({ ok: true, updatedAt: state.upstreamUpdatedAt, sites: state.upstreamSites })
    }
    if (pathname === '/api/upstream-quota/config' && m === 'GET') {
      return ok({
        ok: true,
        config: state.config.upstreamQuota,
        catalog: Object.fromEntries(
          Object.entries(state.config.upstreamQuota.providers).map(([id, provider]) => [
            id,
            provider.label ?? id,
          ]),
        ),
      })
    }
    if (pathname === '/api/upstream-quota/save' && m === 'POST') {
      const payload = (body ?? {}) as {
        config?: Partial<typeof state.config.upstreamQuota>
      } & Partial<typeof state.config.upstreamQuota>
      const incoming = payload.config ?? payload
      state.config.upstreamQuota = { ...state.config.upstreamQuota, ...incoming }
      this.audit('admin', '上游额度', 'upstreamQuota', '保存上游额度巡检配置')
      return ok({ ok: true, config: state.config.upstreamQuota })
    }
    if (
      (pathname === '/api/upstream-quota/config' || pathname === '/api/upstream-quota/save') &&
      m === 'POST'
    ) {
      state.config.upstreamQuota = { ...state.config.upstreamQuota, ...((body ?? {}) as object) }
      this.audit('admin', '上游额度配置', 'upstreamQuota', '更新上游额度配置')
      return ok({ ok: true, config: state.config.upstreamQuota })
    }
    if (pathname === '/api/upstream-quota/console-login/start' && m === 'POST') {
      return ok({ ok: true, ticket: `console-${Date.now()}`, message: '演示环境：模拟控制台登录' })
    }
    if (pathname === '/api/upstream-quota/console-login/poll') {
      return ok({ ok: true, state: 'done' })
    }

    // ── 点数预算 ────────────────────────────────────────────
    if (pathname === '/api/point-budgets' && m === 'GET') {
      return ok({ ok: true, rows: state.pointBudgets, settings: state.config.pointSettings })
    }
    if (pathname === '/api/point-budget/save' && m === 'POST') {
      const payload = (body ?? {}) as {
        key: string
        budget?: Partial<PointBudgetUser['budget']>
      } & Partial<PointBudgetUser['budget']>
      const key = payload.key
      const budget = (payload.budget ?? payload) as Partial<PointBudgetUser['budget']>
      state.config.pointBudgets[key] = {
        enabled: Boolean(budget.enabled),
        budgetPoints:
          num(String(budget.budgetPoints)) || state.config.pointBudgets[key]?.budgetPoints || 0,
        period: (budget.period as AppConfig['pointBudgets'][string]['period']) ?? 'month',
        startsAt: budget.startsAt ?? null,
        note: budget.note,
        billingFactor: budget.billingFactor,
      }
      state.pointBudgets = buildPointBudgets(state.config)
      const user = MOCK_USERS.find((u) => u.key === key)
      this.audit('admin', '点数预算', user?.username ?? key, '保存成员点数预算')
      return ok({ ok: true })
    }
    if (pathname === '/api/point-budget/bulk' && m === 'POST') {
      const payload = (body ?? {}) as {
        keys?: string[]
        enabled?: boolean
        budgetPoints?: number
        period?: string
      }
      for (const key of payload.keys ?? []) {
        const current = state.config.pointBudgets[key] ?? {
          enabled: false,
          budgetPoints: 0,
          period: 'month' as const,
          startsAt: null,
        }
        state.config.pointBudgets[key] = {
          ...current,
          enabled: payload.enabled ?? current.enabled,
          budgetPoints: payload.budgetPoints ?? current.budgetPoints,
          period: (payload.period as AppConfig['pointBudgets'][string]['period']) ?? current.period,
        }
      }
      state.pointBudgets = buildPointBudgets(state.config)
      this.audit('admin', '点数预算', '批量', `批量更新 ${payload.keys?.length ?? 0} 名成员`)
      return ok({ ok: true, users: state.pointBudgets })
    }
    if (pathname === '/api/point-budget/settings' && m === 'POST') {
      state.config.pointSettings = { ...state.config.pointSettings, ...((body ?? {}) as object) }
      this.audit('admin', '点数预算', 'pointSettings', '更新全局点数设置')
      return ok({ ok: true, settings: state.config.pointSettings })
    }
    if (
      (pathname === '/api/point-budget/grant' || pathname === '/api/point-budget/reset') &&
      m === 'POST'
    ) {
      const payload = (body ?? {}) as { key?: string; points?: number }
      const user = MOCK_USERS.find((u) => u.key === payload.key) ?? MOCK_USERS[0]
      this.audit(
        'admin',
        pathname.endsWith('grant') ? '点数发放' : '点数重置',
        user.username,
        `调整 ${payload.points ?? 0} 点`,
      )
      return ok({ ok: true })
    }
    if (pathname === '/api/point-usage') {
      return ok({
        ok: true,
        rows: state.pointBudgets.map((entry) => ({
          key: entry.key,
          username: entry.username,
          granularity: 'month',
          bucketStart: entry.periodStart ?? MOCK_TODAY,
          points: entry.usage.usedPoints,
          pointsExact: entry.usage.usedPointsExact ?? entry.usage.usedPoints,
          billingWeightedTokens: Math.round(entry.usage.usedPoints * 10_000),
          requests: 0,
          updatedAt: new Date().toISOString(),
        })),
      })
    }

    // ── 生产质量 / 会话 / 成本 ──────────────────────────────
    if (pathname === '/api/production/summary') return ok(buildProduction())
    if (pathname === '/api/production/projects') return ok(buildProductionProjects())
    if (pathname === '/api/production/alerts') {
      const alerts = buildProductionAlerts()
      return ok({
        rows: alerts.rows.map((row) => ({
          ...row,
          seen: row.seen || state.myReviewSeen.has(String(row.id)),
        })),
      })
    }
    if (pathname === '/api/production/alerts/unread') {
      const alerts = buildProductionAlerts().rows
      return ok({ idle: alerts.filter((row) => !row.seen).length })
    }
    if (pathname === '/api/production/alerts/seen' && m === 'POST') {
      const payload = (body ?? {}) as {
        id?: string | number
        ids?: (string | number)[]
        all?: boolean
      }
      for (const id of payload.ids ?? []) state.myReviewSeen.add(String(id))
      if (payload.id != null) state.myReviewSeen.add(String(payload.id))
      if (payload.all)
        for (const row of buildProductionAlerts().rows) state.myReviewSeen.add(String(row.id))
      return ok({ ok: true })
    }
    if (pathname === '/api/production/costs') return ok(buildProductionCosts())
    if (pathname === '/api/production/settings' && m === 'GET') {
      return ok({
        ok: true,
        productionTracking: state.config.productionTracking ?? { enabled: false },
        costRates: (state.config as unknown as Record<string, unknown>).costRates ?? {},
        alerts: {},
      })
    }
    if (pathname === '/api/production/settings' && m === 'POST') {
      const payload = (body ?? {}) as Record<string, unknown>
      const tracking = (payload.productionTracking ?? payload) as Record<string, unknown>
      state.config.productionTracking = {
        ...(state.config.productionTracking ?? { enabled: false }),
        ...tracking,
      }
      this.audit('admin', '产出设置', 'productionTracking', '更新产出质量设置')
      return ok({ ok: true, settings: state.config.productionTracking })
    }
    if (pathname === '/api/production/me') {
      return ok({
        available: true,
        range: query.get('range') ?? '7d',
        rows: [
          { label: '净增行数', value: 842, unit: '行' },
          { label: '改动文件', value: 63, unit: '个' },
          { label: '失败率', value: 0.08, unit: '' },
          { label: '返工率', value: 0.11, unit: '' },
          { label: '每行成本', value: 46, unit: 'token' },
        ],
        projects: buildProductionProjects().rows.slice(0, 3),
      })
    }
    if (pathname === '/api/sessions') {
      const sessions = buildSessions()
      const user = query.get('user') ?? ''
      const userKey = MOCK_USERS.find((u) => u.username === user || u.key === user)?.key
      const rows = userKey ? sessions.rows.filter((row) => row.user === userKey) : sessions.rows
      return ok({ ...sessions, rows })
    }

    // ── 代码评审 ────────────────────────────────────────────
    if (pathname === '/api/code-review/status') {
      return ok({
        enabled: state.config.codeReview.enabled,
        running: state.runs.filter((run) => run.status === 'running').length,
        queued: state.runs.filter((run) => run.status === 'queued').length,
        pendingComments: state.comments.filter((comment) => !comment.resolved && !comment.dismissed)
          .length,
        lastRun: state.runs[0] ?? null,
        repos: state.repos.length,
        nextRuns: [],
      })
    }
    if (pathname === '/api/code-review/runs' && m === 'GET') {
      const rows = state.runs.slice(0, num(query.get('limit'), 50))
      return ok({ ok: true, rows, total: state.runs.length })
    }
    if (pathname === '/api/code-review/run' && m === 'GET') {
      const id = query.get('id') ?? ''
      const run = state.runs.find((item) => String(item.id) === id) ?? state.runs[0]
      return ok({ run, comments: state.comments })
    }
    if (pathname === '/api/code-review/report' && m === 'GET') {
      const id = query.get('id') ?? ''
      const run = state.runs.find((item) => String(item.id) === id) ?? state.runs[0]
      return ok({
        run,
        summary:
          '本次评审共发现 3 处需要关注的问题：429 重试策略、图表隐藏时宽度为 0、周起点口径。其余改动符合规范。',
        comments: state.comments,
        stats: { 严重: 1, 警告: 1, 建议: 1 },
      })
    }
    if (
      (pathname === '/api/code-review/run/start' || pathname === '/api/code-review/runs/start') &&
      m === 'POST'
    ) {
      const payload = (body ?? {}) as { repoId?: string }
      const repo = state.repos.find((r) => r.id === payload.repoId) ?? state.repos[0]
      const run: CodeReviewRun = {
        id: Date.now(),
        repo: repo?.name ?? 'demo',
        repoId: repo?.id,
        branch: repo?.branch ?? 'main',
        status: 'queued',
        statusLabel: '排队中',
        createdAt: new Date().toISOString(),
        trigger: 'manual',
        author: 'admin',
        comments: 0,
      }
      state.runs.unshift(run)
      this.audit('admin', '评审触发', repo?.name ?? 'demo', '手动触发代码评审')
      return ok({ ok: true, run })
    }
    if (pathname === '/api/code-review/cancel' && m === 'POST') {
      const payload = (body ?? {}) as { id?: string | number }
      const run = state.runs.find((item) => String(item.id) === String(payload.id))
      if (run) {
        run.status = 'cancelled'
        run.statusLabel = '已取消'
      }
      return ok({ ok: true })
    }
    if (pathname === '/api/code-review/delete' && m === 'POST') {
      const payload = (body ?? {}) as { id?: string | number }
      state.runs = state.runs.filter((item) => String(item.id) !== String(payload.id))
      return ok({ ok: true })
    }
    if (pathname === '/api/code-review/resolve' && m === 'POST') {
      const payload = (body ?? {}) as { id?: string | number; resolved?: boolean }
      const comment = state.comments.find((item) => String(item.id) === String(payload.id))
      if (comment) comment.resolved = payload.resolved ?? true
      return ok({ ok: true })
    }
    if (pathname === '/api/code-review/comment/dismiss' && m === 'POST') {
      const payload = (body ?? {}) as { id?: string | number; dismissed?: boolean }
      const comment = state.comments.find((item) => String(item.id) === String(payload.id))
      if (comment) comment.dismissed = payload.dismissed ?? true
      return ok({ ok: true })
    }
    if (pathname === '/api/code-review/notify' && m === 'POST') {
      this.audit('admin', '评审通知', 'code-review', '发送评审通知')
      return ok({ ok: true })
    }
    if (pathname === '/api/code-review/standard') {
      return ok({
        standard: '## 评审标准\n\n- 正确性优先\n- 不引入新的未使用依赖\n- 前端禁止 innerHTML 拼接',
      })
    }
    if (pathname === '/api/code-review/settings' && m === 'GET') {
      return ok({ ...state.config.codeReview, repos: state.repos })
    }
    if (pathname === '/api/code-review/settings' && m === 'POST') {
      state.config.codeReview = { ...state.config.codeReview, ...((body ?? {}) as object) }
      this.audit('admin', '评审设置', 'codeReview', '更新代码评审设置')
      return ok({ ok: true, settings: state.config.codeReview })
    }
    if (pathname === '/api/code-review/repos/save' && m === 'POST') {
      const payload = (body ?? {}) as { repo?: AppConfig['codeReview']['repos'][number] }
      if (payload.repo) {
        const index = state.repos.findIndex((repo) => repo.id === payload.repo?.id)
        if (index >= 0) state.repos[index] = payload.repo
        else state.repos.push(payload.repo)
      }
      state.config.codeReview.repos = state.repos
      this.audit('admin', '评审仓库', payload.repo?.name ?? 'repo', '保存代码评审仓库')
      return ok({ ok: true, repos: state.repos })
    }
    if (pathname === '/api/code-review/repos/branches') {
      return ok({ branches: ['main', 'develop', 'feature/dashboard', 'feature/settings'] })
    }
    if (pathname === '/api/code-review/repos/test') {
      return ok({ ok: true, message: '仓库连通正常（演示）' })
    }

    // ── 导出 / 方案分析 ────────────────────────────────────
    if (pathname === '/api/plan-export/periods') {
      const periods: { period: 'month'; value: string; from: string; to: string }[] = []
      const seen = new Set<string>()
      for (let i = 0; i < 12; i += 1) {
        const day = addDays(`${MOCK_TODAY.slice(0, 7)}-01`, -i * 30)
        const value = day.slice(0, 7)
        if (seen.has(value)) continue
        seen.add(value)
        periods.push({ period: 'month', value, from: `${value}-01`, to: MOCK_TODAY })
      }
      return ok({ ok: true, periods })
    }
    if (pathname === '/api/plan-export' && m === 'POST') {
      const payload = (body ?? {}) as { profile?: string; period?: string }
      const job = {
        id: `job-${Date.now()}`,
        kind: 'html' as const,
        status: 'running' as const,
        profile: payload.profile ?? '',
        period: payload.period ?? '',
        fileName: `plan-${payload.period ?? 'month'}.html`,
        createdAt: new Date().toISOString(),
      }
      state.exportJobs.unshift(job)
      this.audit('admin', '导出方案', payload.profile ?? '', `导出 ${payload.period ?? ''} 报表`)
      return ok({ ok: true, job })
    }
    if (pathname === '/api/plan-export/jobs') return ok({ ok: true, rows: state.exportJobs })
    if (pathname === '/api/plan-model-analysis') {
      return ok(buildPlanModelAnalysis(query.get('profile') ?? ''))
    }

    // ── 设置（config） ─────────────────────────────────────
    if (pathname === '/api/settings' && m === 'GET') {
      if (!state.authenticated) return fail(401, 'unauthorized', '未登录')
      return ok(this.settingsPayload())
    }
    if (pathname === '/api/settings' && m === 'POST') {
      const payload = (body ?? {}) as Record<string, unknown>
      const activeName = Object.keys(state.config.profiles)[0] ?? ''
      const name = String(payload.profile ?? payload.profileName ?? activeName)
      const profile = state.config.profiles[name]
      if (profile) {
        if (payload.upstream != null) profile.upstream = String(payload.upstream)
        if (payload.proxy && typeof payload.proxy === 'object') {
          state.config.proxy = {
            ...state.config.proxy,
            ...(payload.proxy as typeof state.config.proxy),
          }
        }
        if (payload.allowedModels) profile.allowedModels = payload.allowedModels as string[]
        if (payload.modelAliases)
          profile.modelAliases = payload.modelAliases as typeof profile.modelAliases
        if (payload.peakModelAliases)
          profile.peakModelAliases = payload.peakModelAliases as typeof profile.peakModelAliases
        if (payload.users) profile.users = payload.users as typeof profile.users
        if (payload.imageBridgeProfile)
          state.config.imageBridge = { profile: String(payload.imageBridgeProfile) }
      }
      this.audit('admin', '设置保存', name, '保存当前方案设置')
      return ok({ ok: true })
    }
    if (pathname === '/api/settings-save' && m === 'POST') {
      const payload = (body ?? {}) as Partial<AppConfig> & { config?: Partial<AppConfig> }
      const incoming = payload.config ?? payload
      state.config = { ...state.config, ...incoming } as AppConfigType
      state.pointBudgets = buildPointBudgets(state.config)
      this.audit('admin', '设置保存', 'config', '保存全局设置')
      return ok({ ok: true, config: state.config })
    }
    if (pathname === '/api/profile/switch' && m === 'POST') {
      const payload = (body ?? {}) as { profile?: string; name?: string }
      const name = payload.profile ?? payload.name ?? ''
      for (const key of Object.keys(state.config.profiles)) {
        state.config.profiles[key].isDefault = key === name
      }
      this.audit('admin', '方案切换', name, '切换当前编辑方案')
      return ok({ ok: true })
    }
    if (pathname === '/api/profile/save' && m === 'POST') {
      const payload = (body ?? {}) as {
        name?: string
        profile?: AppConfig['profiles'][string] | string
        isNew?: boolean
      } & Partial<AppConfig['profiles'][string]>
      const name =
        (typeof payload.profile === 'string' ? payload.profile : payload.name)?.trim() ?? ''
      const incoming =
        payload.profile && typeof payload.profile === 'object'
          ? payload.profile
          : ({ ...payload, profile: undefined } as Partial<AppConfig['profiles'][string]>)
      if (!name) return fail(400, 'invalid_payload', '方案名称与配置不能为空')
      const previous = state.config.profiles[name]
      state.config.profiles[name] = {
        ...(previous ?? {}),
        ...incoming,
      } as AppConfig['profiles'][string]
      this.audit('admin', '方案保存', name, '保存方案配置')
      return ok({ ok: true, profile: name })
    }
    if (pathname === '/api/profile/import' && m === 'POST') {
      const payload = (body ?? {}) as { name?: string; code?: string }
      const name = payload.name ?? '导入方案'
      if (payload.code) {
        const template = Object.values(state.config.profiles)[0]
        if (template) state.config.profiles[name] = JSON.parse(JSON.stringify(template))
      }
      return ok({ ok: true, imported: 1 })
    }
    if (pathname === '/api/profile/default' && m === 'POST') {
      const payload = (body ?? {}) as { profile?: string; name?: string }
      const name = payload.profile ?? payload.name ?? ''
      const profile = state.config.profiles[name]
      if (profile) {
        state.config.defaultProfileGroup ??= []
        state.config.responsesProfileGroup ??= []
        const list =
          profile.protocol === 'responses'
            ? state.config.responsesProfileGroup
            : state.config.defaultProfileGroup
        const idx = list.indexOf(name)
        if (idx > 0) {
          list.splice(idx, 1)
          list.unshift(name)
        } else if (idx < 0) {
          list.unshift(name)
        }
      }
      this.audit('admin', '默认入口', name, '设置默认入口')
      return ok({ ok: true })
    }
    if (pathname === '/api/profile/delete' && m === 'POST') {
      const payload = (body ?? {}) as { profile?: string; name?: string }
      const name = payload.profile ?? payload.name
      if (name) delete state.config.profiles[name]
      this.audit('admin', '方案删除', name ?? '', '删除方案')
      return ok({ ok: true })
    }
    if (pathname === '/api/profile/rename' && m === 'POST') {
      const payload = (body ?? {}) as {
        profile?: string
        name?: string
        from?: string
        to?: string
      }
      const from = payload.profile ?? payload.from
      const to = payload.name ?? payload.to
      if (from && to && state.config.profiles[from]) {
        state.config.profiles[to] = state.config.profiles[from]
        delete state.config.profiles[from]
      }
      this.audit('admin', '方案重命名', from ?? '', `重命名为 ${to ?? ''}`)
      return ok({ ok: true })
    }
    if (pathname === '/api/profile/clone' && m === 'POST') {
      const payload = (body ?? {}) as { profile?: string; from?: string; to?: string }
      const from = payload.profile ?? payload.from
      const to = payload.to ?? (from ? `${from} 副本` : '')
      if (from && to && state.config.profiles[from]) {
        state.config.profiles[to] = JSON.parse(JSON.stringify(state.config.profiles[from]))
      }
      return ok({ ok: true })
    }
    if (pathname === '/api/profile/test' && m === 'POST') {
      const payload = (body ?? {}) as { profile?: string; name?: string }
      const name = payload.profile ?? payload.name ?? ''
      const profile = state.config.profiles[name] ?? Object.values(state.config.profiles)[0]
      if (!profile?.upstream) return fail(400, 'no_upstream', '方案未配置上游地址')
      return ok({
        ok: true,
        status: 200,
        latencyMs: 186,
        model: profile.allowedModels[0],
        message: '上游连通正常（演示）',
      })
    }
    if (pathname === '/api/profile/export') {
      const payload = (body ?? {}) as { profile?: string }
      const name = payload.profile ?? query.get('profile') ?? query.get('name') ?? ''
      return ok({ ok: true, profile: state.config.profiles[name] ?? null })
    }
    if (pathname === '/api/restrict-group-suffix' && m === 'POST') {
      const payload = (body ?? {}) as { on?: boolean; enabled?: boolean }
      const enabled = Boolean(payload.on ?? payload.enabled)
      state.config.restrictGroupSuffix = enabled
      this.audit('admin', '限制直连', 'restrictGroupSuffix', enabled ? '开启' : '关闭')
      return ok({ ok: true })
    }

    // ── 方案组 / 默认组 ────────────────────────────────────
    if (pathname === '/api/schedule' && m === 'GET') {
      return ok(buildSchedule(state.config))
    }
    if (pathname === '/api/schedule/groups' && m === 'POST') {
      const payload = (body ?? {}) as {
        groups?: AppConfig['scheduleGroups']
        protocol?: 'anthropic' | 'responses'
        name?: string
        members?: string[]
      }
      if (payload.groups) {
        state.config.scheduleGroups = payload.groups
      } else if (payload.protocol && payload.name) {
        state.config.scheduleGroups[payload.protocol][payload.name] = {
          protocol: payload.protocol,
          members: payload.members ?? [],
        }
      }
      this.audit('admin', '方案组', 'schedule', '更新方案组')
      return ok({ ok: true, schedule: buildSchedule(state.config) })
    }
    if (pathname === '/api/schedule/groups/rename' && m === 'POST') {
      const payload = (body ?? {}) as {
        protocol?: 'anthropic' | 'responses'
        from?: string
        to?: string
      }
      if (payload.protocol && payload.from && payload.to) {
        const groups = state.config.scheduleGroups[payload.protocol]
        if (groups[payload.from]) {
          groups[payload.to] = groups[payload.from]
          delete groups[payload.from]
        }
      }
      return ok({ ok: true, schedule: buildSchedule(state.config) })
    }
    if (pathname === '/api/schedule/groups/delete' && m === 'POST') {
      const payload = (body ?? {}) as { protocol?: 'anthropic' | 'responses'; name?: string }
      if (payload.protocol && payload.name)
        delete state.config.scheduleGroups[payload.protocol][payload.name]
      return ok({ ok: true, schedule: buildSchedule(state.config) })
    }
    if (pathname === '/api/schedule/rules' && m === 'POST') {
      const payload = (body ?? {}) as {
        protocol?: 'anthropic' | 'responses'
        rules?: AppConfig['scheduleRules']['anthropic']
      }
      if (payload.protocol) state.config.scheduleRules[payload.protocol] = payload.rules ?? []
      this.audit('admin', '调度规则', payload.protocol ?? '', '更新方案组调度规则')
      return ok({ ok: true, schedule: buildSchedule(state.config) })
    }
    if (pathname === '/api/schedule/override' && m === 'POST') {
      const payload = (body ?? {}) as {
        protocol?: 'anthropic' | 'responses'
        action?: 'set' | 'clear'
        group?: string
        until?: string
      }
      if (payload.protocol) {
        const next = { ...state.config.scheduleOverride }
        if (payload.action === 'clear' || !payload.group) delete next[payload.protocol]
        else next[payload.protocol] = { group: payload.group, until: payload.until }
        state.config.scheduleOverride = next
      }
      this.audit(
        'admin',
        '调度覆盖',
        payload.protocol ?? '',
        `临时切换到 ${payload.group ?? '（取消）'}`,
      )
      return ok({ ok: true, schedule: buildSchedule(state.config) })
    }

    // ── 额度池 ─────────────────────────────────────────────
    if (pathname === '/api/quota-pool/save' && m === 'POST') {
      const payload = (body ?? {}) as {
        pool?: string
        name?: string
        label?: string
        dailyTokenLimit?: number | null
        users?: AppConfig['quotaPools'][string]['users']
      }
      const name = payload.pool ?? payload.name ?? ''
      if (name) {
        const previous = state.config.quotaPools[name]
        state.config.quotaPools[name] = {
          label: payload.label ?? previous?.label ?? name,
          dailyTokenLimit: payload.dailyTokenLimit ?? previous?.dailyTokenLimit ?? 0,
          users: payload.users ?? previous?.users ?? {},
        }
      }
      this.audit('admin', '额度池', name, '保存额度池')
      return ok({ ok: true })
    }
    if (pathname === '/api/quota-pool/create' && m === 'POST') {
      const payload = (body ?? {}) as { pool?: string; label?: string; name?: string }
      const name = payload.pool ?? payload.name ?? ''
      if (name) {
        state.config.quotaPools[name] = {
          label: payload.label ?? name,
          dailyTokenLimit: 1_000_000,
          users: {},
        }
      }
      this.audit('admin', '额度池', name, '新建额度池')
      return ok({ ok: true })
    }
    if (pathname === '/api/quota-pool/delete' && m === 'POST') {
      const payload = (body ?? {}) as { pool?: string; name?: string }
      const name = payload.pool ?? payload.name
      if (name) delete state.config.quotaPools[name]
      this.audit('admin', '额度池', name ?? '', '删除额度池')
      return ok({ ok: true })
    }
    if (pathname === '/api/quota/daily-op' && m === 'POST') {
      this.audit('admin', '额度操作', 'quota', '调整成员当日额度')
      return ok({ ok: true })
    }

    // ── 数据管理 ───────────────────────────────────────────
    if (
      (pathname === '/api/sticky/clear' ||
        pathname === '/api/rate-limit/clear' ||
        pathname === '/api/image-bridge/cache/clear') &&
      m === 'POST'
    ) {
      this.audit('admin', '清理缓存', pathname, '清理运行时缓存')
      return ok({ ok: true, cleared: 12 })
    }
    if (pathname === '/api/rate-limit/override' && m === 'POST') {
      const payload = (body ?? {}) as { suffix?: string; until?: string }
      this.audit('admin', '限流', payload.suffix ?? '', `设置限额到期：${payload.until || '清除'}`)
      return ok({ ok: true, suffix: payload.suffix ?? '', until: payload.until ?? '' })
    }
    if (pathname === '/api/data-import/preview' && m === 'POST') {
      const counts = { daily: 744, dailyModels: 1_820, sessions: 96, errors: 14 }
      state.importPreview = { sourceHash: `hash-${Date.now()}`, counts }
      return ok({
        sourceHash: state.importPreview.sourceHash,
        counts,
        warnings: ['演示环境：导入数据不会真正写入'],
      })
    }
    if (pathname === '/api/data-import/apply' && m === 'POST') {
      const payload = (body ?? {}) as { sourceHash?: string; mode?: string; password?: string }
      if (!payload.sourceHash) return fail(400, 'missing_source_hash', '缺少导入预览标识，请先预览')
      if (
        state.config.dashboardPassword &&
        payload.mode === 'replace' &&
        payload.password !== state.config.dashboardPassword
      ) {
        return fail(403, 'invalid_password', 'replace 模式需要管理员口令')
      }
      this.audit('admin', '数据导入', payload.mode ?? 'merge', `应用数据导入 ${payload.sourceHash}`)
      return ok({ ok: true, mode: payload.mode ?? 'merge' })
    }
    if (pathname === '/api/stats-cleanup/list') {
      return ok({
        items: [
          { user: 'guest', rows: 128, oldest: addDays(MOCK_TODAY, -90), newest: MOCK_TODAY },
          {
            model: 'claude-3-haiku',
            rows: 42,
            oldest: addDays(MOCK_TODAY, -60),
            newest: addDays(MOCK_TODAY, -10),
          },
        ],
      })
    }
    if (
      (pathname === '/api/stats-user/delete' || pathname === '/api/stats-model/delete') &&
      m === 'POST'
    ) {
      this.audit('admin', '删除统计', pathname, '删除指定统计维度')
      return ok({ ok: true, deleted: 128 })
    }
    if (pathname === '/api/data-clear' && m === 'POST') {
      this.audit('admin', '清空数据', 'data', '清空业务数据（保留审计）')
      return ok({ ok: true, cleared: ['daily', 'hourly', 'errors'] })
    }

    // ── 操作日志 / 加量申请 ────────────────────────────────
    if (pathname === '/api/audit-log') {
      const limit = num(query.get('limit'), 50)
      return ok({ ok: true, rows: state.audit.slice(0, limit), total: state.audit.length })
    }
    if (pathname === '/api/quota-requests' && m === 'GET') {
      const status = query.get('status')
      const limit = num(query.get('limit'), 50)
      const items = status
        ? state.quotaRequests.filter((item) => item.status === status)
        : state.quotaRequests
      return ok({
        ok: true,
        rows: items.slice(0, limit),
        total: state.quotaRequests.length,
        pending: state.quotaRequests.filter((item) => item.status === 'pending').length,
      })
    }
    if (
      (pathname === '/api/quota-request/grant' || pathname === '/api/quota-request/update') &&
      m === 'POST'
    ) {
      const payload = (body ?? {}) as {
        id?: string | number
        status?: QuotaRequestItem['status']
        amount?: number
        note?: string
      }
      const item = state.quotaRequests.find((entry) => String(entry.id) === String(payload.id))
      if (item) {
        item.status = payload.status ?? 'handled'
        item.handledAt = new Date().toISOString()
        item.adminNote = payload.note
        item.amountTokens = payload.amount
      }
      this.audit(
        'admin',
        '加量处理',
        item?.user_name ?? '',
        `${item?.status === 'rejected' ? '驳回' : '同意'}加量申请`,
      )
      return ok({ ok: true })
    }

    // ── 通知管理 / 通知设置 ────────────────────────────────
    if (pathname === '/api/notifications' && m === 'GET') {
      return ok({
        ok: true,
        rows: [...state.notifications].sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
        users: MOCK_USERS.map((user) => ({ key: user.key, username: user.username })),
      })
    }
    if (pathname === '/api/notifications/create' && m === 'POST') {
      const payload = (body ?? {}) as {
        title?: string
        body?: string
        content?: string
        noticeType?: string
        targetType?: string
        targetKeys?: string[]
      }
      const item: NotificationItem = {
        id: Date.now(),
        title: payload.title ?? '未命名通知',
        body: payload.body ?? payload.content ?? '',
        content: payload.content ?? payload.body ?? '',
        noticeType: payload.noticeType ?? 'notice',
        targetType: payload.targetType ?? 'all',
        targetKeys: payload.targetKeys ?? [],
        createdAt: new Date().toISOString(),
        published: false,
        status: 'draft',
        kind: 'notice',
      }
      state.notifications.push(item)
      this.audit('admin', '通知创建', item.title, '创建站内通知')
      return ok({ ok: true, item })
    }
    if (
      (pathname === '/api/notifications/update' ||
        pathname === '/api/notifications/publish' ||
        pathname === '/api/notifications/unpublish' ||
        pathname === '/api/notifications/delete') &&
      m === 'POST'
    ) {
      const payload = (body ?? {}) as {
        id?: string | number
        title?: string
        body?: string
        content?: string
        noticeType?: string
        targetType?: string
        targetKeys?: string[]
      }
      const item = state.notifications.find((entry) => String(entry.id) === String(payload.id))
      if (pathname.endsWith('delete')) {
        state.notifications = state.notifications.filter(
          (entry) => String(entry.id) !== String(payload.id),
        )
      } else if (item) {
        if (pathname.endsWith('publish')) {
          item.published = true
          item.status = 'published'
          item.publishedAt = new Date().toISOString()
        } else if (pathname.endsWith('unpublish')) {
          item.published = false
          item.status = 'draft'
          item.publishedAt = null
        } else {
          if (payload.title) item.title = payload.title
          const content = payload.content ?? payload.body
          if (content != null) {
            item.content = content
            item.body = content
          }
          if (payload.noticeType) item.noticeType = payload.noticeType
          if (payload.targetType) item.targetType = payload.targetType
          if (payload.targetKeys) item.targetKeys = payload.targetKeys
        }
      }
      this.audit('admin', '通知管理', item?.title ?? '通知', pathname.split('/').pop() ?? '')
      return ok({ ok: true })
    }
    if (pathname === '/api/notifier/save' && m === 'POST') {
      const payload = (body ?? {}) as { notifier?: Partial<typeof state.config.notifier> }
      state.config.notifier = {
        ...state.config.notifier,
        ...(payload.notifier ?? (payload as object)),
      }
      this.audit('admin', '通知设置', 'notifier', '保存通知渠道设置')
      return ok({ ok: true, notifier: state.config.notifier })
    }
    if (pathname === '/api/notifier/test' && m === 'POST') {
      return ok({ ok: true, message: '测试通知已发送（演示）' })
    }

    // ── 用户管理 ───────────────────────────────────────────
    if (pathname === '/api/global-user/save' && m === 'POST') {
      const payload = (body ?? {}) as {
        key?: string
        user?: AppConfig['users'][string]
        users?: Record<string, AppConfig['users'][string]>
        profileUsers?: Record<string, Record<string, { key: string; disabled?: boolean }>>
        profileSuffix?: string
      }
      if (payload.users) state.config.users = { ...state.config.users, ...payload.users }
      if (payload.key && payload.user) state.config.users[payload.key] = payload.user
      if (payload.profileUsers && payload.profileSuffix) {
        const profile = state.config.profiles[payload.profileSuffix]
        if (profile)
          profile.users = { ...profile.users, ...payload.profileUsers[payload.profileSuffix] }
      }
      this.audit('admin', '用户管理', payload.key ?? payload.profileSuffix ?? '', '保存全局用户')
      return ok({ ok: true })
    }
    if (pathname === '/api/global-user/delete' && m === 'POST') {
      const payload = (body ?? {}) as { key?: string }
      if (payload.key) delete state.config.users[payload.key]
      this.audit('admin', '用户管理', payload.key ?? '', '删除全局用户')
      return ok({ ok: true })
    }

    // ── 成员页（Bearer VK） ────────────────────────────────
    const member = this.member(headers, query)
    if (
      pathname.startsWith('/api/my-') ||
      pathname === '/api/checkin' ||
      pathname === '/api/quota-request' ||
      pathname === '/api/leaderboard'
    ) {
      if (!member) return fail(401, 'invalid_key', 'Key 无效或已过期，请重新输入')
    }
    if (pathname === '/api/my-usage' && m === 'GET') {
      if (!member) return fail(401, 'invalid_key', 'Key 无效或已过期，请重新输入')
      if ((query.get('section') ?? '') === 'leaderboard') {
        const dimension = query.get('dimension') ?? 'requests'
        const window = query.get('window') ?? 'week'
        return ok(this.leaderboardData(dimension, window, member.username))
      }
      return ok(this.myUsage(member, query))
    }
    if (pathname === '/api/checkin' && m === 'POST') {
      const user = member ?? MOCK_USERS[0]
      const checkin = state.checkin[user.key]
      if (checkin.checkedInToday) return fail(429, 'already_checked_in', '今天已经签到过了')
      const amount = 10_000 + Math.round(Math.random() * 90_000)
      checkin.checkedInToday = true
      checkin.todayAmount = amount
      checkin.streak += 1
      checkin.total += 1
      this.audit(user.username, '签到', 'checkin', `获得 ${amount} token`)
      return ok({ ok: true, amount, pools: ['GLM 池'] })
    }
    if (pathname === '/api/quota-request' && m === 'POST') {
      const payload = (body ?? {}) as { reason?: string; pool?: string }
      if (!payload.reason?.trim()) return fail(400, 'missing_reason', '请填写申请理由')
      if (payload.reason.length > 200)
        return fail(400, 'reason_too_long', '申请理由不能超过 200 字')
      const user = member ?? MOCK_USERS[0]
      state.quotaRequests.unshift({
        id: Date.now(),
        status: 'pending',
        reason: payload.reason.trim(),
        pool: payload.pool,
        poolLabel: state.config.quotaPools[payload.pool ?? '']?.label ?? payload.pool,
        user: user.key,
        user_name: user.username,
        createdAt: new Date().toISOString(),
      })
      this.audit(user.username, '加量申请', payload.pool ?? '', payload.reason.slice(0, 60))
      return ok({ ok: true })
    }
    if (pathname === '/api/my-usage/requests' && m === 'GET') {
      const user = member ?? MOCK_USERS[0]
      const date = query.get('date') || MOCK_TODAY
      const limit = num(query.get('limit'), 20)
      const beforeId = query.get('beforeId')
      let rows = buildMyRequests(user.key, date, MOCK_PROFILES)
      if (beforeId) {
        const index = rows.findIndex((row) => String(row.id) === beforeId)
        rows = index >= 0 ? rows.slice(index + 1) : rows
      }
      const billingMode = state.config.pointBudgets[user.key]?.enabled ? 'points' : 'quota'
      const summary = rows.reduce(
        (acc, row) => ({
          points: acc.points + (row.points ?? 0),
          billingWeightedTokens: acc.billingWeightedTokens + (row.billingWeightedTokens ?? 0),
          requests: acc.requests + 1,
          inputTokens: acc.inputTokens + (row.inputTokens ?? 0),
          outputTokens: acc.outputTokens + (row.outputTokens ?? 0),
        }),
        { points: 0, billingWeightedTokens: 0, requests: 0, inputTokens: 0, outputTokens: 0 },
      )
      return ok({
        items: rows.slice(0, limit),
        cursor: rows[limit]?.id ?? null,
        hasMore: rows.length > limit,
        enabled: true,
        billingMode,
        total: rows.length,
        summary,
        retentionDays: 90,
        range: { start: date, end: date },
      })
    }
    if (pathname === '/api/my-activity') {
      const user = member ?? MOCK_USERS[0]
      const range = query.get('range') ?? 'week'
      const payload: MyActivityResponse = { rows: buildMyActivity(user.key), range }
      if (range === 'today')
        payload.rows = payload.rows.filter((row) => String(row.start).startsWith(MOCK_TODAY))
      return ok(payload)
    }
    if (pathname === '/api/leaderboard') {
      const dimension = query.get('dimension') ?? 'tokens'
      const window = query.get('window') ?? 'week'
      return ok(this.leaderboardData(dimension, window, member?.username ?? ''))
    }
    if (pathname === '/api/my-review' && m === 'GET') {
      const user = member ?? MOCK_USERS[0]
      const limit = num(query.get('limit'), 20)
      const reviewRuns = state.runs
        .filter((run) => run.author === user.username)
        .slice(0, limit)
        .map((run) => ({ ...run, repoName: run.repo }))
      const payload: MyReviewResponse = {
        pending: state.comments.filter((comment) => !comment.resolved && !comment.dismissed).length,
        runs: reviewRuns.length ? reviewRuns : state.runs.slice(0, limit),
        emailGate: false,
        note: '演示数据：将展示与你相关的评审运行',
      }
      return ok(payload)
    }
    if (pathname === '/api/my-review/seen' && m === 'POST') {
      return ok({ ok: true })
    }
    if (pathname === '/api/my-review/run' && m === 'GET') {
      const id = query.get('id') ?? ''
      const run = state.runs.find((item) => String(item.id) === id) ?? state.runs[0]
      return ok({ run, comments: state.comments })
    }
    if (pathname === '/api/my-review/resolve' && m === 'POST') {
      const payload = (body ?? {}) as { id?: string | number; resolved?: boolean }
      const comment = state.comments.find((item) => String(item.id) === String(payload.id))
      if (comment) comment.resolved = payload.resolved ?? true
      return ok({ ok: true })
    }
    if (pathname === '/api/my-review/comment/dismiss' && m === 'POST') {
      const payload = (body ?? {}) as { id?: string | number; dismissed?: boolean }
      const comment = state.comments.find((item) => String(item.id) === String(payload.id))
      if (comment) comment.dismissed = payload.dismissed ?? true
      return ok({ ok: true })
    }
    if (pathname === '/api/my-notify' && m === 'GET') {
      return ok({ ...state.memberNotify[member?.key ?? MOCK_USERS[0].key] })
    }
    if (pathname === '/api/my-notify' && m === 'POST') {
      const payload = (body ?? {}) as { email?: string; enabled?: boolean }
      state.memberNotify[member?.key ?? MOCK_USERS[0].key] = {
        email: payload.email ?? '',
        enabled: payload.enabled ?? true,
      }
      return ok({ ok: true })
    }
    if (pathname === '/api/my-notify/test' && m === 'POST') {
      return ok({ ok: true, message: '测试通知已发送（演示）' })
    }
    if (pathname === '/api/my-notifications' && m === 'GET') {
      const id = query.get('id')
      if (id) {
        const item = state.notifications.find((entry) => String(entry.id) === id)
        return item ? ok({ item }) : fail(404, 'not_found', '通知不存在')
      }
      const items = state.notifications.filter((item) => item.published)
      const payload: MyNotificationsResponse = { items, unread: Math.max(0, items.length - 1) }
      if (query.get('poll') === '1') return ok({ unread: payload.unread })
      return ok(payload)
    }
    if (pathname === '/api/my-notifications/read' && m === 'POST') {
      return ok({ ok: true })
    }
    if (pathname === '/api/my-preferred-profile' && m === 'POST') {
      const payload = (body ?? {}) as { protocol?: 'anthropic' | 'responses'; suffix?: string }
      const user = member ?? MOCK_USERS[0]
      const proto = payload.protocol ?? 'anthropic'
      if (payload.protocol) state.prefs[user.key][payload.protocol] = payload.suffix ?? ''
      this.audit(user.username, '偏好方案', proto, payload.suffix || '恢复默认自动')
      return ok({ ok: true, name: MOCK_PROFILES.find((p) => p.suffix === payload.suffix)?.display })
    }

    // ── setup 安装脚本 ─────────────────────────────────────
    const setupMatch = /^\/api\/(claude|codex)-setup(-win)?\/([^/]+)$/.exec(pathname)
    if (setupMatch) {
      const [, kind, win, vk] = setupMatch
      return text(
        this.setupScript(kind as 'claude' | 'codex', Boolean(win), decodeURIComponent(vk)),
      )
    }

    return fail(404, 'mock_not_found', `演示接口未实现：${m} ${pathname}`)
  }

  // ───────────────────────────── 成员页数据组装 ─────────────────────────────

  /** 排行榜演示数据（成员页 my-usage?section=leaderboard 与旧 /api/leaderboard 共用）。 */
  private leaderboardData(dimension: string, window: string, me: string): Record<string, unknown> {
    const scale = window === 'today' ? 0.28 : window === '30d' ? 2.4 : 1
    const dimScale: Record<string, number> = {
      tokens: 1,
      requests: 1 / 2400,
      output: 0.42,
      cacheRate: 0.0000001,
    }
    const values = [
      { name: '林晓', base: 4_820_000 },
      { name: '陈默', base: 3_640_000 },
      { name: '王珂', base: 2_980_000 },
      { name: '李航', base: 1_760_000 },
      { name: '赵敏', base: 1_420_000 },
      { name: '周舟', base: 980_000 },
    ]
    const rows = values.map((entry, index) => ({
      rank: index + 1,
      name: entry.name,
      value: Math.round(entry.base * scale * (dimScale[dimension] ?? 1)),
      isMe: entry.name === me,
    }))
    return {
      rows,
      dimension,
      window,
      note: '排行榜仅统计样本量达到门槛的成员（演示数据）。',
    }
  }

  private myUsage(member: (typeof MOCK_USERS)[number], query: URLSearchParams): MyUsageResponse {
    const state = this.ensure()
    const profileSuffix = query.get('profile') ?? ''
    const protocol = query.get('protocol') ?? ''
    const hourlyDay = state.stats.hourly?.[MOCK_TODAY] ?? {}
    const todayDaily = state.stats.daily?.[MOCK_TODAY]?.[member.key]
    const today = {
      total: todayDaily ? todayDaily.inputTokens + todayDaily.outputTokens : 0,
      requests: todayDaily?.requests ?? 0,
      input: todayDaily?.inputTokens ?? 0,
      output: todayDaily?.outputTokens ?? 0,
      cacheWrite: todayDaily?.cacheCreationTokens ?? 0,
      cacheRead: todayDaily?.cacheReadTokens ?? 0,
    }
    const matrix = state.stats.userQuotaMatrix?.matrix[member.key] ?? {}
    let quotaUsed = 0
    let quotaLimit = 0
    for (const cell of Object.values(matrix)) {
      quotaUsed += cell.used
      quotaLimit += cell.limit
    }
    if (quotaLimit === 0) quotaLimit = 2_000_000
    const quota = {
      limit: quotaLimit,
      used: quotaUsed,
      remaining: Math.max(0, quotaLimit - quotaUsed),
      bonus: 0,
      rawUsed: quotaUsed,
      rate: 0.8,
      inPeak: true,
      resetApplied: false,
      autoAdjusted: false,
      cacheReadQuotaRate: 0.1,
      cacheInInput: true,
      nextRateChange: { at: '18:00', toPeak: false, rate: 0.5 },
    }

    const pointBudget = state.config.pointBudgets[member.key]
    const pointUsed =
      state.pointBudgets.find((entry) => entry.key === member.key)?.usage.usedPoints ?? 0
    const pointInfo = {
      enabled: Boolean(pointBudget?.enabled),
      unitTokens: 10000,
      usedPoints: pointUsed,
      budgetPoints: pointBudget?.budgetPoints ?? 0,
      overPoints: Math.max(0, pointUsed - (pointBudget?.budgetPoints ?? 0)),
      exhausted: Boolean(pointBudget?.enabled) && pointUsed >= (pointBudget?.budgetPoints ?? 0),
      periodStart: `${MOCK_TODAY.slice(0, 7)}-01`,
      periodEnd: MOCK_TODAY,
      cacheReadFactor: state.config.pointSettings.cacheReadFactor,
      cacheWriteFactor: state.config.pointSettings.cacheWriteFactor,
    }

    const checkin = state.checkin[member.key]
    const checkinInfo = {
      available: state.config.checkIn.enabled && !pointInfo.enabled,
      enabled: state.config.checkIn.enabled,
      streak: checkin.streak,
      totalCheckIns: checkin.total,
      totalTokens: checkin.streak * 42_000,
      checkedInToday: checkin.checkedInToday,
      todayAmount: checkin.todayAmount,
      todayPools: checkin.checkedInToday ? ['GLM 池'] : [],
      minTokens: state.config.checkIn.minTokens,
      maxTokens: state.config.checkIn.maxTokens,
    }

    const myRequests = state.quotaRequests.filter((item) => item.user === member.key)
    const quotaRequest = {
      available: state.config.quotaRequest.enabled && !pointInfo.enabled,
      enabled: state.config.quotaRequest.enabled,
      weeklyLimit: state.config.quotaRequest.weeklyLimit,
      remaining: Math.max(0, state.config.quotaRequest.weeklyLimit - 1),
      todaySubmitted: false,
      handledThisWeek: 1,
      pools: Object.entries(state.config.quotaPools).map(([name, pool]) => ({
        name,
        label: pool.label,
        limited: pool.dailyTokenLimit != null,
      })),
      myRecent: myRequests.slice(0, 5).map((item) => ({
        status: item.status,
        reason: item.reason,
        poolLabel: item.poolLabel,
        createdAt: item.createdAt,
        adminNote: item.adminNote,
      })),
    }

    const profilesOfUser = MOCK_PROFILES.filter(
      (profile) => (state.config.profiles[profile.name]?.users ?? {})[member.key],
    )
    const availableProfiles = profilesOfUser.map((profile) => ({
      name: profile.display,
      suffix: profile.suffix,
      isDefault: state.config.profiles[profile.name]?.isDefault,
      protocol: profile.protocol,
    }))

    const profileQuotas = profilesOfUser.map((profile) => {
      const cell = matrix[profile.suffix]
      const pool = state.config.quotaPools[profile.pool]
      const limit = cell?.limit ?? pool?.dailyTokenLimit ?? 0
      const used = cell?.used ?? 0
      return {
        limit,
        used,
        remaining: Math.max(0, limit - used),
        pct: limit > 0 ? Math.min(999, Math.round((used / limit) * 100)) : 0,
        isDefault: state.config.profiles[profile.name]?.isDefault,
        isPool: true,
        poolProfiles: [profile.display],
        protocol: profile.protocol,
        rate: 0.8,
        inPeak: true,
        bonus: 0,
        resetApplied: false,
        rawUsed: Math.round(used / 0.8),
        type: '池配额',
        cacheInInput: true,
        cacheRead: cell?.used ?? 0,
        cacheReadQuotaRate: 0.1,
        name: profile.display,
        suffix: profile.suffix,
      }
    })

    const rateCard = profilesOfUser.flatMap((profile) =>
      Object.entries(state.config.profiles[profile.name]?.modelQuotaRates ?? {}).map(
        ([model, rate]) => ({
          model,
          peak: rate.peak,
          offPeak: rate.offPeak,
          contextWindow: 200_000,
          multimodal: true,
          profile: profile.display,
        }),
      ),
    )

    const models: Record<
      string,
      { requests: number; total: number; weighted?: number; rate?: number | null; profile?: string }
    > = {}
    for (const [model, row] of Object.entries(
      state.stats.dailyModels?.[MOCK_TODAY]?.[member.key] ?? {},
    )) {
      models[model] = {
        requests: row.requests,
        total: row.inputTokens + row.outputTokens,
        weighted: Math.round((row.inputTokens + row.outputTokens) * 0.8),
        rate: 0.8,
        profile: MOCK_PROFILES.find(
          (p) =>
            (state.config.profiles[p.name]?.users ?? {})[member.key] && p.models.includes(model),
        )?.suffix,
      }
    }
    const clients: Record<string, { requests: number; total: number }> = {}
    for (const [client, row] of Object.entries(
      state.stats.dailyClients?.[MOCK_TODAY]?.[member.key] ?? {},
    )) {
      clients[client] = { requests: row.requests, total: row.inputTokens + row.outputTokens }
    }

    const hourly: Record<string, UsageRow> = {}
    for (const [hour, users] of Object.entries(hourlyDay)) {
      const usage = users[member.key]
      if (usage) hourly[hour] = usage
    }

    const trend: Record<string, { total: number; points?: number }> = {}
    for (let offset = 29; offset >= 0; offset -= 1) {
      const date = addDays(MOCK_TODAY, -offset)
      const row = state.stats.daily?.[date]?.[member.key]
      trend[date] = {
        total: row ? row.inputTokens + row.outputTokens : 0,
        points: row ? Math.round(((row.inputTokens + row.outputTokens) / 10000) * 10) / 10 : 0,
      }
    }

    const preferred = state.prefs[member.key]
    const plansFor = (protocolKey: 'anthropic' | 'responses') =>
      MOCK_PROFILES.filter(
        (profile) =>
          profile.protocol === protocolKey &&
          (state.config.profiles[profile.name]?.users ?? {})[member.key],
      ).map((profile, index) => ({
        suffix: profile.suffix,
        name: profile.display,
        protocol: protocolKey,
        active: true,
        tags: state.config.profiles[profile.name]?.pointTags,
        isDefault: index === 0,
        billingType: state.config.profiles[profile.name]?.billingType ?? 'coding_plan',
        pointsEligible: state.config.profiles[profile.name]?.pointsEligible !== false,
        peak: 1,
        offPeak: 0.5,
        pointPeak: 1.5,
        pointOffPeak: 0.8,
        modelRates:
          index === 0
            ? [
                { model: 'glm-4.6', peak: 1.2, offPeak: 0.6 },
                { model: 'glm-4.5-air', peak: 0.5, offPeak: 0.3 },
              ]
            : undefined,
        pointDefault: { peak: 1.5, offPeak: 0.8, set: true },
        pointCap: index === 0 ? ({ scope: 'user', points: 500, period: 'week' } as const) : undefined,
        cacheReadQuotaRate: 0.1,
        limit: 2_000_000,
        userLimit: index === 0 ? 1_000_000 : 0,
        quotaPool: 'GLM',
        quotaPoolLabel: 'GLM 额度池',
        directConnect: index === 0,
        inGroup: true,
        inPeak: index === 0,
      }))
    const preferredProfiles = {
      selfSelect: state.config.pointSettings.allowSelfSelect,
      anthropic: {
        suffix: preferred.anthropic,
        name: MOCK_PROFILES.find((p) => p.suffix === preferred.anthropic)?.display ?? '',
        active: true,
      },
      responses: {
        suffix: preferred.responses,
        name: MOCK_PROFILES.find((p) => p.suffix === preferred.responses)?.display ?? '',
        active: true,
      },
      plans: { anthropic: plansFor('anthropic'), responses: plansFor('responses') },
      auto: {
        anthropic: {
          available: true,
          groupName: 'Anthropic 默认组',
          headName: 'Claude 官方',
          inPeak: true,
        },
        responses: {
          available: true,
          groupName: 'OpenAI 默认组',
          headName: 'Codex Plus',
          inPeak: false,
        },
      },
    }

    const filtered = profileSuffix
      ? profilesOfUser.filter((profile) => profile.suffix === profileSuffix)
      : protocol
        ? profilesOfUser.filter((profile) => profile.protocol === protocol)
        : profilesOfUser
    const profileNames = filtered.map((profile) => profile.display)

    return {
      username: member.username,
      profile: profileNames.join('、') || '全部方案',
      availableProfiles,
      quota,
      today,
      usageRange: { start: addDays(MOCK_TODAY, -29), end: MOCK_TODAY, label: '近 30 天' },
      points: pointInfo,
      checkin: checkinInfo,
      quotaRequest,
      preferredProfiles,
      profileQuotas,
      rateCard,
      models,
      clients,
      hourly: hourly as MyUsageResponse['hourly'],
      trend,
      heatmap:
        query.get('heatmap') === '0'
          ? undefined
          : buildHeatmap(state.stats.daily ?? {}, member.key),
      production: { available: true },
      profileStats: Object.fromEntries(
        filtered.map((profile) => {
          const rowsOf = Object.values(state.stats.profileDaily?.[profile.suffix] ?? {})
          const tokens = rowsOf.reduce((sum, row) => sum + row.inputTokens + row.outputTokens, 0)
          return [
            profile.suffix,
            {
              requests: rowsOf.reduce((sum, row) => sum + row.requests, 0),
              tokens,
              // 1 点 = 1 万计费 Token（与后端 points.Unit 一致）
              points: Math.round((tokens / 10_000) * 100) / 100,
            },
          ]
        }),
      ),
    }
  }

  private userHours(user: string, date: string): unknown {
    const state = this.ensure()
    const userKey =
      MOCK_USERS.find((u) => u.key === user || u.username === user)?.key ?? MOCK_USERS[0].key
    const daily = state.stats.daily?.[date]?.[userKey]
    const base = daily ?? {
      inputTokens: 0,
      outputTokens: 0,
      requests: 0,
      cacheCreationTokens: 0,
      cacheReadTokens: 0,
    }
    const scaled = 1 / 96
    const hours: Record<string, unknown> = {}
    for (let slot = 0; slot < 96; slot += 1) {
      const hour = Math.floor(slot / 4)
      const minute = String((slot % 4) * 15).padStart(2, '0')
      const curve =
        hour < 7
          ? 0.08
          : hour < 9
            ? 0.4
            : hour < 12
              ? 1
              : hour < 14
                ? 0.75
                : hour < 19
                  ? 1.1
                  : hour < 22
                    ? 0.45
                    : 0.1
      const key = `${String(hour).padStart(2, '0')}:${minute}`
      hours[key] = {
        inputTokens: Math.round(base.inputTokens * curve * scaled),
        outputTokens: Math.round(base.outputTokens * curve * scaled),
        requests: Math.round(base.requests * curve * scaled),
        cacheCreationTokens: Math.round((base.cacheCreationTokens ?? 0) * curve * scaled),
        cacheReadTokens: Math.round((base.cacheReadTokens ?? 0) * curve * scaled),
      }
    }
    const profile = MOCK_PROFILES.find((p) => (state.config.profiles[p.name]?.users ?? {})[userKey])
    return {
      hours,
      models: (profile?.models ?? ['claude-sonnet-4-5']).map((model) => ({
        model,
        requests: Math.max(1, Math.round((daily?.requests ?? 10) / 2)),
        inputTokens: Math.round((daily?.inputTokens ?? 0) / 2),
        outputTokens: Math.round((daily?.outputTokens ?? 0) / 2),
      })),
      profiles: [
        {
          name: profile?.display ?? 'Claude 官方',
          requests: daily?.requests ?? 0,
          inputTokens: daily?.inputTokens ?? 0,
          outputTokens: daily?.outputTokens ?? 0,
        },
      ],
      retentionStart: addDays(todayBJ(), -6),
    }
  }

  private settingsPayload() {
    const state = this.ensure()
    const activeName = Object.keys(state.config.profiles)[0] ?? ''
    return toSettingsView(state.config, activeName)
  }

  private setupScript(kind: 'claude' | 'codex', win: boolean, vk: string): string {
    const host = 'http://127.0.0.1:6789'
    if (kind === 'claude') {
      if (win) {
        return `$ErrorActionPreference = "Stop"\n$env:ANTHROPIC_BASE_URL = "${host}"\n$env:ANTHROPIC_AUTH_TOKEN = "${vk}"\nWrite-Host "已为当前会话配置 Claude Code（演示脚本）" -ForegroundColor Green`
      }
      return `#!/usr/bin/env bash
set -euo pipefail
# CC Team · Claude Code 一键接入（演示脚本）
export ANTHROPIC_BASE_URL="${host}"
export ANTHROPIC_AUTH_TOKEN="${vk}"
echo "已为当前 shell 配置 Claude Code"
echo "验证: claude 'hello'"
`
    }
    if (win) {
      return `$ErrorActionPreference = "Stop"\n$env:OPENAI_BASE_URL = "${host}/v1"\n$env:OPENAI_API_KEY = "${vk}"\nWrite-Host "已为当前会话配置 Codex（演示脚本）" -ForegroundColor Green`
    }
    return `#!/usr/bin/env bash
set -euo pipefail
# CC Team · Codex 一键接入（演示脚本）
export OPENAI_BASE_URL="${host}/v1"
export OPENAI_API_KEY="${vk}"
echo "已为当前 shell 配置 Codex"
echo "验证: codex exec 'hello'"
`
  }
}

export const mockBackend = new MockBackend()
