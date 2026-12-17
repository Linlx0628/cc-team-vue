/**
 * 演示 / 联调兜底用的 mock 数据集。
 *
 * 说明：
 * - 数据形状严格按 src/api/types.ts（来自旧版真实载荷）构造，Go 后端就绪后删掉 mock 即可；
 * - 使用固定种子 + 固定“当前时间”，同一会话内数据稳定，截图 / e2e 可复现；
 * - 所有日期均为北京时间口径，热力图覆盖 371 天。
 */

import type {
  AppConfig,
  AuditLogRow,
  PlanExportJob,
  CodeReviewRepo,
  CodeReviewRun,
  MyActivityRow,
  MyRequestRow,
  NotificationItem,
  PointBudgetUser,
  ProfileConfig,
  QuotaRequestItem,
  ScheduleResponse,
  StatsPayload,
  UpstreamSite,
  UsageRow,
} from '@/api/types'
import { addDays, todayBJ } from '@/utils/time'

// ───────────────────────────── 基础种子 ─────────────────────────────

function mulberry32(seed: number): () => number {
  let a = seed
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const rand = mulberry32(20251107)

function ri(min: number, max: number): number {
  return Math.floor(rand() * (max - min + 1)) + min
}

function pick<T>(items: readonly T[]): T {
  return items[Math.floor(rand() * items.length)]
}

export const MOCK_TODAY = todayBJ()
export const MOCK_NOW = `${MOCK_TODAY}T${String(new Date().getUTCHours() + 8).padStart(2, '0')}:30:00+08:00`

export interface MockUser {
  key: string
  vk: string
  username: string
  superUser?: boolean
  expiresAt?: string | null
  disabled?: boolean
}

export const MOCK_USERS: MockUser[] = [
  {
    key: 'jx-linxiao',
    vk: 'cf0b2ff0ac004d58891d10f708bd3831.wxNI0u09Wihdefl4',
    username: '林晓',
    superUser: true,
  },
  {
    key: 'jx-chenmo',
    vk: '8a41c69f32e14d0bb2c7a1f5d90e6b83.hT2mQ8xLpR4vNsY7',
    username: '陈默',
  },
  {
    key: 'jx-wangke',
    vk: '3d9f7b21c8e64a1fa5d0e7c2b48f9136.kL9nV3wXqT6zPmR1',
    username: '王珂',
  },
  {
    key: 'jx-lihang',
    vk: '6b2e9d84f7a34c1e8b5d0a3f26c97e15.rP4xY8mNqW2vK7sT',
    username: '李航',
  },
]

/** 方案：name 是配置键（展示名），suffix 是 URL 后缀。 */
export interface MockProfile {
  name: string
  suffix: string
  protocol: 'anthropic' | 'responses'
  display: string
  models: string[]
  aliases: Record<string, string>
  pool: string
}

export const MOCK_PROFILES: MockProfile[] = [
  {
    name: 'Claude 官方',
    suffix: 'claude',
    protocol: 'anthropic',
    display: 'Claude 官方',
    models: ['claude-sonnet-4-5', 'claude-opus-4-1', 'claude-haiku-4-5'],
    aliases: {
      'jx-sonnet': 'claude-sonnet-4-5',
      'jx-opus': 'claude-opus-4-1',
      'jx-haiku': 'claude-haiku-4-5',
    },
    pool: 'Claude 池',
  },
  {
    name: 'GLM 编程套餐',
    suffix: 'glm',
    protocol: 'anthropic',
    display: 'GLM 编程套餐',
    models: ['glm-5.3', 'glm-5.3-flash'],
    aliases: { 'jx-glm': 'glm-5.3', 'jx-flash': 'glm-5.3-flash' },
    pool: 'GLM 池',
  },
  {
    name: 'Kimi 长上下文',
    suffix: 'kimi',
    protocol: 'anthropic',
    display: 'Kimi 长上下文',
    models: ['kimi-k2-turbo', 'kimi-k2'],
    aliases: { 'jx-kimi': 'kimi-k2-turbo' },
    pool: 'Kimi 池',
  },
  {
    name: 'Codex Plus',
    suffix: 'cx',
    protocol: 'responses',
    display: 'Codex Plus',
    models: ['gpt-5-codex', 'gpt-5'],
    aliases: { 'jx-codex': 'gpt-5-codex', 'jx-gpt5': 'gpt-5' },
    pool: 'Codex 池',
  },
  {
    name: 'DeepSeek 按量',
    suffix: 'ds',
    protocol: 'responses',
    display: 'DeepSeek 按量',
    models: ['deepseek-chat', 'deepseek-reasoner'],
    aliases: { 'jx-ds': 'deepseek-chat' },
    pool: 'DeepSeek 池',
  },
]

/** 用户与方案的归属关系。 */
export const MOCK_MEMBERSHIP: Record<string, string[]> = {
  'jx-linxiao': ['Claude 官方', 'GLM 编程套餐', 'Codex Plus'],
  'jx-chenmo': ['GLM 编程套餐', 'Kimi 长上下文'],
  'jx-wangke': ['Codex Plus', 'DeepSeek 按量', 'GLM 编程套餐'],
  'jx-lihang': ['Claude 官方', 'Kimi 长上下文'],
}

export const MOCK_CLIENTS = ['claude-cli', 'codex_cli_rs', 'codex_vscode', 'codex-tui', 'unknown']

// ───────────────────────────── 配置 ─────────────────────────────

function memberUsers(): Record<
  string,
  { key: string; disabled?: boolean; expiresAt?: string | null }
> {
  const out: Record<string, { key: string; disabled?: boolean }> = {}
  for (const u of MOCK_USERS) out[u.key] = { key: u.vk, disabled: false }
  return out
}

function baseProfile(p: MockProfile): ProfileConfig {
  const aliases = p.aliases
  const contextWindows: Record<string, number> = {}
  const multimodal: Record<string, boolean> = {}
  for (const alias of Object.keys(aliases)) {
    contextWindows[alias] = p.protocol === 'anthropic' ? 200_000 : 400_000
    multimodal[alias] = alias !== 'jx-opus'
  }
  const modelQuotaRates: Record<string, { peak: number; offPeak: number }> = {}
  const pointModelRates: Record<string, { peak: number; offPeak: number }> = {}
  for (const m of p.models) {
    modelQuotaRates[m] = { peak: 1, offPeak: 0.6 }
    pointModelRates[m] = { peak: 1.2, offPeak: 0.9 }
  }
  return {
    upstream:
      p.protocol === 'anthropic'
        ? p.suffix === 'glm'
          ? 'https://open.bigmodel.cn/api/anthropic'
          : p.suffix === 'kimi'
            ? 'https://api.moonshot.cn/anthropic'
            : 'https://api.anthropic.com'
        : p.suffix === 'ds'
          ? 'https://api.deepseek.com'
          : 'https://chatgpt.com/backend-api/codex',
    allowedModels: p.models,
    users:
      p.suffix === 'claude'
        ? memberUsers()
        : Object.fromEntries(
            MOCK_USERS.filter((u) => (MOCK_MEMBERSHIP[u.key] ?? []).includes(p.name)).map((u) => [
              u.key,
              { key: u.vk, disabled: false },
            ]),
          ),
    suffix: p.suffix,
    isDefault: p.suffix === 'claude' || p.suffix === 'cx',
    modelAliases: { ...p.aliases },
    billingType: p.suffix === 'ds' ? 'on_demand' : 'coding_plan',
    peakHours:
      p.suffix === 'claude' || p.suffix === 'glm' ? [{ start: '14:00', end: '18:00' }] : [],
    peakModelAliases: {},
    protocol: p.protocol,
    modelContextWindows: contextWindows,
    peakQuotaRate: 1,
    offPeakQuotaRate: p.suffix === 'claude' ? 0.8 : 0.5,
    modelMultimodal: multimodal,
    imageBridge: { model: Object.keys(aliases)[0] },
    modelQuotaRates,
    quotaPool: p.pool,
    cacheReadQuotaRate: 0.1,
    pointsEligible: true,
    pointPeakRate: 1.2,
    pointOffPeakRate: 0.9,
    pointsBillingFactor: 1,
    pointModelRates,
    pointTags:
      p.suffix === 'claude' ? ['官方', '稳定'] : p.suffix === 'glm' ? ['国产', '性价比'] : [],
    responsesPath: p.protocol === 'responses' ? '/v1/responses' : undefined,
    toolPatternCompat: 'auto',
  }
}

export function createMockConfig(): AppConfig {
  const profiles: Record<string, ProfileConfig> = {}
  for (const p of MOCK_PROFILES) profiles[p.name] = baseProfile(p)
  const globalUsers: AppConfig['users'] = {}
  for (const u of MOCK_USERS) {
    globalUsers[u.key] = {
      username: u.username,
      expiresAt: null,
      disabled: false,
      superUser: u.superUser,
    }
  }
  return {
    port: 6789,
    dashboardPassword: '',
    proxy: {
      timeout: 180_000,
      streamTimeout: 600_000,
      maxRetries: 3,
      retryDelay: 1000,
      retryableStatusCodes: [429, 500, 502, 503, 504],
      maxConcurrentPerUser: 5,
      rateLimitPerMinute: 60,
      circuitBreakerFailures: 5,
      circuitBreakerCooldown: 30_000,
      rateLimitFallbackSeconds: 30,
      streamIdleTimeout: 60_000,
      stickySessionTtlSeconds: 3600,
    },
    profiles,
    users: globalUsers,
    autoQuotaAdjust: {
      enabled: false,
      evaluationPeriodDays: 3,
      hitThreshold: 0.9,
      triggerRate: 0.9,
      increaseFactor: 1.15,
      safetyFactor: 1.3,
      maxIncreaseFactor: 2,
      maxAutoQuota: 10_000_000,
      cooldownDays: 3,
    },
    defaultProfileGroup: ['Claude 官方', 'GLM 编程套餐', 'Kimi 长上下文'],
    responsesProfileGroup: ['Codex Plus', 'DeepSeek 按量'],
    restrictGroupSuffix: true,
    notifier: {
      enabled: true,
      minIntervalSeconds: 300,
      notifyRecovery: true,
      feishuWebhook: '',
      dingtalkWebhook: '',
      wecomWebhook: '',
      serverchanSendKey: '',
      barkServer: '',
      barkDeviceKey: '',
      smtpHost: '',
      smtpPort: 465,
      smtpSecure: true,
      smtpUser: '',
      smtpPass: '',
      smtpFrom: '',
      smtpFromName: 'CC Team',
      smtpTo: '',
      smtpInsecure: false,
    },
    quotaPools: {
      'Claude 池': {
        label: 'Claude 官方额度池',
        dailyTokenLimit: 8_000_000,
        users: {
          'jx-linxiao': { dailyTokenLimit: 4_000_000 },
          'jx-lihang': { dailyTokenLimit: 2_000_000 },
        },
      },
      'GLM 池': {
        label: 'GLM 编程套餐池',
        dailyTokenLimit: 12_000_000,
        users: {},
      },
      'Kimi 池': { label: 'Kimi 长上下文池', dailyTokenLimit: 5_000_000, users: {} },
      'Codex 池': { label: 'Codex Plus 池', dailyTokenLimit: 6_000_000, users: {} },
      'DeepSeek 池': { label: 'DeepSeek 按量池', dailyTokenLimit: 4_000_000, users: {} },
    },
    checkIn: {
      enabled: true,
      minTokens: 10_000,
      maxTokens: 100_000,
      pointMinPoints: 10,
      pointMaxPoints: 50,
    },
    quotaRequest: { enabled: true, weeklyLimit: 3 },
    productionTracking: {
      enabled: true,
      storeFilePaths: [],
      fileTools: ['apply_patch', 'edit_file'],
    },
    scheduleGroups: {
      anthropic: {
        'Anthropic 默认组': {
          protocol: 'anthropic',
          members: ['Claude 官方', 'GLM 编程套餐', 'Kimi 长上下文'],
        },
        夜间低成本组: { protocol: 'anthropic', members: ['GLM 编程套餐', 'Kimi 长上下文'] },
      },
      responses: {
        'OpenAI 默认组': { protocol: 'responses', members: ['Codex Plus', 'DeepSeek 按量'] },
      },
    },
    scheduleRules: {
      anthropic: [
        { days: [1, 2, 3, 4, 5], start: '09:00', end: '19:00', group: 'Anthropic 默认组' },
        { days: [1, 2, 3, 4, 5, 6, 7], start: '19:00', end: '23:59', group: '夜间低成本组' },
      ],
      responses: [],
    },
    scheduleOverride: {},
    codeReview: {
      enabled: true,
      workspaceDir: '/tmp/cc-review',
      maxParallelJobs: 2,
      defaultMaxTokensBudget: 0,
      coldStartCommits: 10,
      dailyTokenBudget: 50_000_000,
      runRetentionDays: 90,
      keepRunsPerRepo: 50,
      notifyOn: 'always',
      webhookSecret: '',
      webhookDebounceSeconds: 300,
      notifyCommitAuthor: true,
      notifyMembers: ['jx-linxiao', 'jx-chenmo'],
      providerProfile: 'GLM 编程套餐',
      providerModel: 'glm-5.3',
      language: 'zh',
      exclude: ['dist/**', 'node_modules/**'],
      apiKeys: [],
      repos: [
        {
          id: 'repo-cc-team',
          name: 'cc-team-vue',
          source: 'remote',
          url: 'git@github.com:team/cc-team-vue.git',
          branch: 'main',
          enabled: true,
          pushTrigger: true,
          apiTrigger: false,
          members: ['jx-linxiao', 'jx-chenmo'],
          schedule: { mode: 'off' },
        },
        {
          id: 'repo-backend',
          name: 'cc-team-go',
          source: 'remote',
          url: 'git@github.com:team/cc-team-go.git',
          branch: 'main',
          enabled: true,
          pushTrigger: true,
          apiTrigger: true,
          members: ['jx-linxiao', 'jx-wangke'],
          schedule: { mode: 'daily', at: '03:00', weekdays: [1, 2, 3, 4, 5] },
        },
      ],
    },
    upstreamQuota: {
      enabled: true,
      autoRefreshMinutes: 10,
      cacheSeconds: 300,
      timeoutMs: 10_000,
      alertPercent: 90,
      providers: {
        deepseek: { enabled: true, keySource: 'inline', apiKey: 'sk-****mock', label: 'DeepSeek' },
        moonshot: { enabled: true, keySource: 'profile', profileSuffix: 'kimi', label: 'Moonshot' },
        glm: { enabled: true, keySource: 'profile', profileSuffix: 'glm', label: 'GLM' },
        openrouter: { enabled: false, keySource: 'auto', label: 'OpenRouter' },
      },
    },
    pointSettings: {
      defaultPeriod: 'month',
      allowSelfSelect: true,
      cacheReadFactor: 0.1,
      cacheWriteFactor: 0.01,
    },
    pointBudgets: {
      'jx-linxiao': {
        enabled: true,
        budgetPoints: 1200,
        period: 'month',
        startsAt: null,
        note: '前端负责人',
      },
      'jx-chenmo': { enabled: true, budgetPoints: 800, period: 'month', startsAt: null, note: '' },
      'jx-wangke': { enabled: true, budgetPoints: 600, period: 'month', startsAt: null, note: '' },
      'jx-lihang': {
        enabled: false,
        budgetPoints: 400,
        period: 'month',
        startsAt: null,
        note: '试用',
      },
    },
    profilePointLimits: {
      'GLM 编程套餐': {
        total: { enabled: true, points: 800, period: 'month' },
        users: { 'jx-chenmo': { enabled: true, points: 300, period: 'month' } },
      },
    },
    imageBridge: { profile: 'GLM 编程套餐' },
  }
}

// ───────────────────────────── 统计（/api/stats） ─────────────────────────────

function baseWeight(userKey: string): number {
  return (
    { 'jx-linxiao': 1.35, 'jx-chenmo': 1.0, 'jx-wangke': 0.85, 'jx-lihang': 0.62 }[userKey] ?? 0.7
  )
}

/** 生成 35 天日粒度用量。 */
export function buildDaily(): NonNullable<StatsPayload['daily']> {
  const daily: Record<string, Record<string, UsageRow>> = {}
  for (let offset = 34; offset >= 0; offset -= 1) {
    const date = addDays(MOCK_TODAY, -offset)
    const weekday = new Date(`${date}T00:00:00Z`).getUTCDay()
    const weekendFactor = weekday === 0 || weekday === 6 ? 0.45 : 1
    const row: Record<string, UsageRow> = {}
    for (const user of MOCK_USERS) {
      const w = baseWeight(user.key)
      if (!w) continue
      const noise = 0.7 + rand() * 0.6
      const input = Math.round(360_000 * w * weekendFactor * noise)
      const output = Math.round(120_000 * w * weekendFactor * noise)
      row[user.key] = {
        inputTokens: input,
        outputTokens: output,
        requests: Math.round(90 * w * weekendFactor * noise),
        cacheCreationTokens: Math.round(input * 0.12),
        cacheReadTokens: Math.round(input * 1.6),
      }
    }
    daily[date] = row
  }
  return daily
}

function distributeModels(
  userKey: string,
  base: UsageRow,
): Record<string, { requests: number; inputTokens: number; outputTokens: number }> {
  const profiles = MOCK_PROFILES.filter((p) => (MOCK_MEMBERSHIP[userKey] ?? []).includes(p.name))
  const list = profiles.length ? profiles : [MOCK_PROFILES[0]]
  const out: Record<string, { requests: number; inputTokens: number; outputTokens: number }> = {}
  let weightSum = 0
  const weights = list.map(() => 0.6 + rand() * 0.8)
  weightSum = weights.reduce((a, b) => a + b, 0)
  list.forEach((profile, index) => {
    const share = weights[index] / weightSum
    const model = profile.models[index % profile.models.length]
    out[model] = {
      requests: Math.max(1, Math.round(base.requests * share)),
      inputTokens: Math.round(base.inputTokens * share),
      outputTokens: Math.round(base.outputTokens * share),
    }
  })
  return out
}

export interface MockStatsBundle {
  stats: StatsPayload
  profiles: MockProfile[]
}

export function buildStats(config: AppConfig): MockStatsBundle {
  const daily = buildDaily()
  // 今日数据用 96 个 15 分钟桶汇总，保证 overview 卡片与 24h 图一致
  const hourlyDay = buildHourly()
  const hourly: StatsPayload['hourly'] = { [MOCK_TODAY]: hourlyDay }
  const todayRow: Record<string, UsageRow> = {}
  for (const user of MOCK_USERS) {
    const row: UsageRow = {
      inputTokens: 0,
      outputTokens: 0,
      requests: 0,
      cacheCreationTokens: 0,
      cacheReadTokens: 0,
    }
    for (const perUser of Object.values(hourlyDay)) {
      const usage = perUser[user.key]
      if (!usage) continue
      row.inputTokens += usage.inputTokens
      row.outputTokens += usage.outputTokens
      row.requests += usage.requests
      row.cacheCreationTokens = (row.cacheCreationTokens ?? 0) + (usage.cacheCreationTokens ?? 0)
      row.cacheReadTokens = (row.cacheReadTokens ?? 0) + (usage.cacheReadTokens ?? 0)
    }
    todayRow[user.key] = row
  }
  daily[MOCK_TODAY] = todayRow

  const dailyModels: StatsPayload['dailyModels'] = {}
  const dailyClients: StatsPayload['dailyClients'] = {}
  const hourlyModels: StatsPayload['hourlyModels'] = {}
  for (const [date, row] of Object.entries(daily)) {
    const models: Record<
      string,
      Record<string, { requests: number; inputTokens: number; outputTokens: number }>
    > = {}
    const clients: Record<
      string,
      Record<string, { requests: number; inputTokens: number; outputTokens: number }>
    > = {}
    for (const [userKey, usage] of Object.entries(row)) {
      models[userKey] = distributeModels(userKey, usage)
      const clientCount = 3
      const per = Math.max(1, Math.round(usage.requests / clientCount))
      const chosen = [MOCK_CLIENTS[ri(0, 2)], MOCK_CLIENTS[ri(0, 2)], pick(MOCK_CLIENTS)]
      clients[userKey] = {}
      for (const client of chosen) {
        const prev = clients[userKey][client]
        clients[userKey][client] = {
          requests: (prev?.requests ?? 0) + per,
          inputTokens: Math.round(usage.inputTokens / clientCount),
          outputTokens: Math.round(usage.outputTokens / clientCount),
        }
      }
    }
    dailyModels[date] = models
    dailyClients[date] = clients
  }
  // 今日小时模型分布
  {
    const perHour: Record<
      string,
      Record<string, { requests: number; inputTokens: number; outputTokens: number }>
    > = {}
    for (const [hour, users] of Object.entries(hourlyDay)) {
      const agg: Record<string, { requests: number; inputTokens: number; outputTokens: number }> =
        {}
      for (const [userKey, usage] of Object.entries(users)) {
        for (const [model, value] of Object.entries(distributeModels(userKey, usage))) {
          const prev = agg[model] ?? { requests: 0, inputTokens: 0, outputTokens: 0 }
          agg[model] = {
            requests: prev.requests + value.requests,
            inputTokens: prev.inputTokens + value.inputTokens,
            outputTokens: prev.outputTokens + value.outputTokens,
          }
        }
      }
      perHour[hour] = agg
    }
    hourlyModels[MOCK_TODAY] = perHour
  }

  const profileDaily: StatsPayload['profileDaily'] = {}
  const profileDailyModels: StatsPayload['profileDailyModels'] = {}
  for (const profile of MOCK_PROFILES) {
    const perProfile: Record<string, UsageRow> = {}
    const perProfileModels: Record<
      string,
      Record<string, { requests: number; inputTokens: number; outputTokens: number }>
    > = {}
    for (const [date, row] of Object.entries(daily)) {
      const agg: UsageRow = {
        inputTokens: 0,
        outputTokens: 0,
        requests: 0,
        cacheCreationTokens: 0,
        cacheReadTokens: 0,
      }
      for (const user of MOCK_USERS) {
        if (!(MOCK_MEMBERSHIP[user.key] ?? []).includes(profile.name)) continue
        const usage = row[user.key]
        if (!usage) continue
        agg.inputTokens += usage.inputTokens
        agg.outputTokens += usage.outputTokens
        agg.requests += usage.requests
        agg.cacheCreationTokens = (agg.cacheCreationTokens ?? 0) + (usage.cacheCreationTokens ?? 0)
        agg.cacheReadTokens = (agg.cacheReadTokens ?? 0) + (usage.cacheReadTokens ?? 0)
      }
      if (agg.requests > 0) perProfile[date] = agg
    }
    profileDaily[profile.suffix] = perProfile
    profileDailyModels[profile.suffix] = perProfileModels
  }

  const users: NonNullable<StatsPayload['users']> = {}
  for (const user of MOCK_USERS) {
    const agg = { requests: 0, input: 0, output: 0, cacheCreate: 0, cacheRead: 0 }
    for (const row of Object.values(daily)) {
      const usage = row[user.key]
      if (!usage) continue
      agg.requests += usage.requests
      agg.input += usage.inputTokens
      agg.output += usage.outputTokens
      agg.cacheCreate += usage.cacheCreationTokens ?? 0
      agg.cacheRead += usage.cacheReadTokens ?? 0
    }
    users[user.key] = {
      name: user.username,
      totalRequests: agg.requests,
      totalInputTokens: agg.input,
      totalOutputTokens: agg.output,
      cacheCreationTokens: agg.cacheCreate,
      cacheReadTokens: agg.cacheRead,
      lastActive: `${MOCK_TODAY}T${String(9 + ri(0, 8)).padStart(2, '0')}:${String(ri(0, 59)).padStart(2, '0')}:00+08:00`,
    }
  }

  const userQuotaMatrix: NonNullable<StatsPayload['userQuotaMatrix']> = { matrix: {}, pools: [] }
  for (const poolName of Object.keys(config.quotaPools)) {
    const members = MOCK_PROFILES.filter((p) => p.pool === poolName)
    userQuotaMatrix.pools.push({
      key: poolName,
      label: config.quotaPools[poolName].label,
      memberCount: members.length,
      memberNames: members.map((m) => m.display),
    })
  }
  const todayForQuota = daily[MOCK_TODAY] ?? {}
  for (const user of MOCK_USERS) {
    userQuotaMatrix.matrix[user.key] = {}
    for (const profile of MOCK_PROFILES.filter((p) =>
      (MOCK_MEMBERSHIP[user.key] ?? []).includes(p.name),
    )) {
      const used = Math.round((todayForQuota[user.key]?.inputTokens ?? 0) * 0.8)
      const limit = (config.quotaPools[profile.pool]?.dailyTokenLimit ?? 4_000_000) / 2
      userQuotaMatrix.matrix[user.key][profile.suffix] = {
        pct: Math.min(999, Math.round((used / limit) * 100)),
        used,
        limit,
        remaining: Math.max(0, limit - used),
        source: profile.pool,
        bonus: profile.suffix === 'glm' ? 200_000 : 0,
        resetApplied: false,
        rate: profile.suffix === 'claude' ? 0.8 : 0.5,
        rawUsed: Math.round(used / 0.8),
      }
    }
  }

  const userQuotaEff: NonNullable<StatsPayload['userQuotaEff']> = {}
  for (const user of MOCK_USERS) {
    const usage = todayForQuota[user.key]
    const used = Math.round((usage?.inputTokens ?? 0) * 0.8)
    const limit = 3_000_000 + MOCK_USERS.indexOf(user) * 500_000
    userQuotaEff[user.key] = {
      used,
      limit,
      bonus: 0,
      resetApplied: false,
      rate: 0.8,
      rawUsed: Math.round(used / 0.8),
    }
  }

  const modelRateBoard: NonNullable<StatsPayload['modelRateBoard']> = []
  const seenModels = new Set<string>()
  for (const profile of MOCK_PROFILES) {
    for (const model of profile.models) {
      if (seenModels.has(model)) continue
      seenModels.add(model)
      modelRateBoard.push({
        model,
        peak: 1,
        offPeak: profile.suffix === 'claude' ? 0.8 : 0.5,
        profiles: [profile.display],
      })
    }
  }

  const profileRates = MOCK_PROFILES.map((p) => {
    const cfg = config.profiles[p.name]
    return {
      name: p.display,
      suffix: p.suffix,
      peakQuotaRate: cfg?.peakQuotaRate ?? 1,
      offPeakQuotaRate: cfg?.offPeakQuotaRate ?? 1,
      inPeak: p.suffix === 'claude' || p.suffix === 'glm',
      models: (cfg ? Object.entries(cfg.modelQuotaRates) : []).map(([model, rate]) => ({
        model,
        peak: rate.peak,
        offPeak: rate.offPeak,
        profiles: [p.display],
      })),
    }
  })

  const errors: NonNullable<StatsPayload['errors']> = []
  const errorModels = ['claude-sonnet-4-5', 'glm-5.3', 'gpt-5-codex', 'kimi-k2-turbo']
  const errorCodes = [429, 502, 503, 500]
  for (let i = 0; i < 14; i += 1) {
    const user = pick(MOCK_USERS)
    const date = addDays(MOCK_TODAY, -ri(0, 1))
    errors.push({
      id: i + 1,
      time: `${date}T${String(ri(9, 22)).padStart(2, '0')}:${String(ri(0, 59)).padStart(2, '0')}:00+08:00`,
      user: user.username,
      statusCode: pick(errorCodes),
      model: pick(errorModels),
      path: pick(['/v1/messages', '/v1/responses']),
      error: pick([
        '上游返回 429：额度已用尽，切换备用方案后成功',
        '上游连接超时（10s），已重试 3 次',
        '上游 503：服务暂时不可用',
        '流式响应中断：upstream closed prematurely',
      ]),
    })
  }
  errors.sort((a, b) => String(b.time).localeCompare(String(a.time)))

  const stats: StatsPayload = {
    users,
    daily,
    models: Object.values(dailyModels[MOCK_TODAY] ?? {}).reduce(
      (acc, models) => {
        for (const [model, value] of Object.entries(models)) {
          const prev = acc[model] ?? { requests: 0, inputTokens: 0, outputTokens: 0 }
          acc[model] = {
            requests: prev.requests + value.requests,
            inputTokens: prev.inputTokens + value.inputTokens,
            outputTokens: prev.outputTokens + value.outputTokens,
          }
        }
        return acc
      },
      {} as Record<string, { requests: number; inputTokens: number; outputTokens: number }>,
    ),
    hourly,
    dailyModels,
    hourlyModels,
    dailyClients,
    profileDaily,
    profileDailyModels,
    profiles: MOCK_PROFILES.map((p) => ({
      name: p.display,
      suffix: p.suffix,
      isDefault: config.profiles[p.name]?.isDefault,
      protocol: p.protocol,
      billingType: config.profiles[p.name]?.billingType,
      memberCount: MOCK_USERS.filter((u) => (MOCK_MEMBERSHIP[u.key] ?? []).includes(p.name)).length,
    })),
    profileSummaries: MOCK_PROFILES.map((p) => ({
      name: p.display,
      suffix: p.suffix,
      isDefault: config.profiles[p.name]?.isDefault,
      protocol: p.protocol,
      billingType: config.profiles[p.name]?.billingType,
      memberCount: MOCK_USERS.filter((u) => (MOCK_MEMBERSHIP[u.key] ?? []).includes(p.name)).length,
    })),
    profileView: 'all',
    protocolView: '',
    egress: {
      upBytes: 1_820_000_000,
      downBytes: 12_400_000_000,
      requests: 48_200,
      upstreamPosts: 46_950,
    },
    userQuotaMatrix,
    userQuotaEff,
    profileQuota: 0.62,
    modelRateBoard,
    profileRates,
    errors,
    generatedAt: new Date().toISOString(),
    upstream: {},
  }
  return { stats, profiles: MOCK_PROFILES }
}

/** 今日 96 个 15 分钟桶。 */
export function buildHourly(): Record<string, Record<string, UsageRow>> {
  const out: Record<string, Record<string, UsageRow>> = {}
  for (let slot = 0; slot < 96; slot += 1) {
    const hour = Math.floor(slot / 4)
    const minute = String((slot % 4) * 15).padStart(2, '0')
    // 工作时段曲线：9-12、14-19 为高峰
    const curve =
      hour < 7
        ? 0.05
        : hour < 9
          ? 0.35
          : hour < 12
            ? 1
            : hour < 14
              ? 0.7
              : hour < 19
                ? 1.15
                : hour < 22
                  ? 0.5
                  : 0.12
    const key = `${String(hour).padStart(2, '0')}:${minute}`
    const perUser: Record<string, UsageRow> = {}
    for (const user of MOCK_USERS) {
      const w = baseWeight(user.key)
      const usage = {
        inputTokens: Math.round(360_000 * w),
        outputTokens: Math.round(120_000 * w),
        requests: Math.round(90 * w),
      }
      const scale = (curve * (0.75 + rand() * 0.5)) / 96
      perUser[user.key] = {
        inputTokens: Math.round(usage.inputTokens * scale),
        outputTokens: Math.round(usage.outputTokens * scale),
        requests: Math.max(0, Math.round(usage.requests * scale)),
        cacheCreationTokens: Math.round(usage.inputTokens * scale * 0.12),
        cacheReadTokens: Math.round(usage.inputTokens * scale * 1.2),
      }
    }
    out[key] = perUser
  }
  return out
}

// ───────────────────────────── 成员页 / my-usage ─────────────────────────────

export function buildHeatmap(daily: NonNullable<StatsPayload['daily']>, userKey: string) {
  const days = []
  const startDate = addDays(MOCK_TODAY, -370)
  const activeDates: string[] = []
  for (let offset = 370; offset >= 0; offset -= 1) {
    const date = addDays(MOCK_TODAY, -offset)
    const usage = daily[date]?.[userKey]
    const total = usage ? usage.inputTokens + usage.outputTokens : 0
    days.push({
      date,
      total,
      weighted: usage ? Math.round(total * 0.8) : 0,
      requests: usage?.requests ?? 0,
    })
    if (total > 0) activeDates.push(date)
  }
  // 连续使用天数
  let longest = 0
  let current = 0
  for (const day of days) {
    if (day.total > 0) {
      current += 1
      longest = Math.max(longest, current)
    } else current = 0
  }
  let maxDay: { date: string; total: number } | undefined
  for (const day of days)
    if (!maxDay || day.total > maxDay.total) maxDay = { date: day.date, total: day.total }
  return {
    startDate,
    endDate: MOCK_TODAY,
    days,
    summary: {
      activeDays: activeDates.length,
      totalTokens: days.reduce((a, b) => a + b.total, 0),
      longestStreak: longest,
      maxDay,
    },
  }
}

export function buildMyRequests(
  userKey: string,
  date: string,
  profiles: MockProfile[],
): MyRequestRow[] {
  const rows: MyRequestRow[] = []
  const mine = profiles.filter((p) => (MOCK_MEMBERSHIP[userKey] ?? []).includes(p.name))
  const fallback = mine.length ? mine : [profiles[0]]
  for (let i = 0; i < 42; i += 1) {
    const profile = pick(fallback)
    const model = pick(profile.models)
    const hour = String(ri(8, 22)).padStart(2, '0')
    const minute = String(ri(0, 59)).padStart(2, '0')
    rows.push({
      id: `${date}-${i}`,
      time: `${date}T${hour}:${minute}:00+08:00`,
      model,
      profile: profile.suffix,
      client: pick(MOCK_CLIENTS),
      inputTokens: ri(800, 42_000),
      outputTokens: ri(120, 6_800),
      cacheReadTokens: ri(0, 60_000),
      cacheCreationTokens: ri(0, 9_000),
      weightedTokens: 0,
      billingWeightedTokens: Math.round((ri(800, 42_000) + ri(120, 6_800)) * 10.2),
      pointRate: 1,
      points: Math.round(rand() * 600) / 100,
      durationMs: ri(1_200, 92_000),
      reasoningEffort: pick(['low', 'medium', 'high', 'xhigh', 'max']),
      pointsMode: true,
      status: rand() > 0.96 ? 'error' : 'ok',
      statusCode: rand() > 0.96 ? 502 : 200,
    })
  }
  rows.sort((a, b) => String(b.time).localeCompare(String(a.time)))
  return rows
}

export function buildMyActivity(userKey: string): MyActivityRow[] {
  const rows: MyActivityRow[] = []
  const clients = ['claude-cli', 'codex_cli_rs', 'codex_vscode']
  for (let i = 0; i < 16; i += 1) {
    const dayOffset = Math.floor(i / 4)
    const date = addDays(MOCK_TODAY, -dayOffset)
    const startHour = 9 + (i % 4) * 3
    const start = `${date}T${String(startHour).padStart(2, '0')}:${String(ri(0, 59)).padStart(2, '0')}:00+08:00`
    const durationMs = ri(4, 55) * 60_000
    const ends = new Date(new Date(start).getTime() + durationMs)
    const cacheRate = 0.62 + rand() * 0.36
    const newInput = ri(600, 12_000)
    const failRate = rand() * 0.12
    const grade =
      cacheRate >= 0.9 && newInput < 3000
        ? 'good'
        : cacheRate < 0.8 || newInput > 8000
          ? 'bad'
          : 'warn'
    rows.push({
      id: `sess-${i}`,
      user: userKey,
      user_name: MOCK_USERS.find((u) => u.key === userKey)?.username ?? '我',
      client: pick(clients),
      model: pick(['claude-sonnet-4-5', 'gpt-5-codex', 'glm-5.3', 'kimi-k2-turbo']),
      start,
      end: ends.toISOString(),
      durationMs,
      requests: ri(3, 48),
      inputTokens: ri(20_000, 900_000),
      outputTokens: ri(2_000, 80_000),
      cacheReadTokens: ri(10_000, 500_000),
      newInputPerTurn: newInput,
      cacheRate: Math.round(cacheRate * 100) / 100,
      failRate: Math.round(failRate * 100) / 100,
      grade,
      gradeLabel: grade === 'good' ? '健康' : grade === 'warn' ? '一般' : '需关注',
      turns: ri(3, 40),
    })
  }
  return rows
}

// ───────────────────────────── 其他面板 ─────────────────────────────

export function buildPointBudgets(config: AppConfig): PointBudgetUser[] {
  return MOCK_USERS.map((user, index) => {
    const budget = config.pointBudgets[user.key] ?? {
      enabled: false,
      budgetPoints: 0,
      period: 'month' as const,
      startsAt: null,
    }
    const used = Math.round(([268.4, 186.2, 342.7, 58.3][index] ?? 120) * 10) / 10
    const remaining = Math.max(0, Math.round((budget.budgetPoints - used) * 10) / 10)
    return {
      username: user.username,
      key: user.key,
      disabled: false,
      preferred: { anthropic: 'glm', responses: 'cx' },
      budget: {
        enabled: budget.enabled,
        budgetPoints: budget.budgetPoints,
        period: budget.period,
        startsAt: budget.startsAt,
        note: budget.note,
        billingFactor: budget.billingFactor,
      },
      usage: { usedPoints: used, usedPointsExact: used },
      remainingPoints: remaining,
      remainingPointsExact: remaining,
      pct:
        budget.budgetPoints > 0 ? Math.min(999, Math.round((used / budget.budgetPoints) * 100)) : 0,
      periodStart: `${MOCK_TODAY.slice(0, 7)}-01`,
      periodEnd: MOCK_TODAY,
    }
  })
}

export function buildConcurrency(granularity: 'second' | 'minute'): {
  from: string
  to: string
  granularity: 'second' | 'minute'
  bucketMs: number
  current: number
  summary: { avg: number; peak: number; requests: number }
  points: {
    t: string
    activeMs: number
    denomMs: number
    avg: number
    peak: number
    requests: number
  }[]
} {
  const bucketMs = granularity === 'second' ? 1000 : 60_000
  const count = granularity === 'second' ? 240 : 180
  const now = Date.now()
  const points = []
  for (let i = count - 1; i >= 0; i -= 1) {
    const t = now - i * bucketMs
    const hour = new Date(t + 8 * 3600_000).getUTCHours()
    const curve = hour < 7 ? 0.1 : hour < 9 ? 0.5 : hour < 19 ? 1 : 0.4
    const avg = Math.round((1.2 + rand() * 3.4) * curve * 10) / 10
    const peak = Math.round((avg + rand() * 2.5) * 10) / 10
    points.push({
      t: new Date(t).toISOString(),
      activeMs: Math.round(avg * bucketMs),
      denomMs: bucketMs,
      avg,
      peak,
      requests: Math.round(avg * 3),
    })
  }
  return {
    from: new Date(now - (count - 1) * bucketMs).toISOString(),
    to: new Date(now).toISOString(),
    granularity,
    bucketMs,
    current: points[points.length - 1]?.avg ?? 0,
    summary: {
      avg: Math.round((points.reduce((a, b) => a + b.avg, 0) / points.length) * 10) / 10,
      peak: Math.round(Math.max(...points.map((p) => p.peak)) * 10) / 10,
      requests: points.reduce((a, b) => a + b.requests, 0),
    },
    points,
  }
}

export function buildUpstreamSites(): UpstreamSite[] {
  const sites: UpstreamSite[] = [
    {
      key: 'deepseek',
      provider: 'deepseek',
      label: 'DeepSeek',
      enabled: true,
      status: 'ok',
      balance: 128.42,
      currency: 'CNY',
      detail: '按量计费 · 余额充足',
      lastCheckedAt: new Date().toISOString(),
    },
    {
      key: 'moonshot',
      provider: 'moonshot',
      label: 'Moonshot',
      enabled: true,
      status: 'warn',
      balance: null,
      percent: 78,
      used: 41_000_000,
      limit: 50_000_000,
      detail: 'Kimi 长上下文套餐窗口',
      windows: [
        { key: '5h', label: '5 小时窗口', used: 41_000_000, limit: 50_000_000, percent: 82 },
        { key: 'week', label: '周窗口', used: 260_000_000, limit: 500_000_000, percent: 52 },
      ],
      lastCheckedAt: new Date().toISOString(),
    },
    {
      key: 'glm',
      provider: 'glm',
      label: 'GLM',
      enabled: true,
      status: 'ok',
      percent: 46,
      used: 92_000_000,
      limit: 200_000_000,
      detail: '编程套餐周额度',
      lastCheckedAt: new Date().toISOString(),
    },
    {
      key: 'claude-sub',
      provider: 'claude-sub',
      label: 'Claude 订阅',
      enabled: true,
      status: 'ok',
      percent: 21,
      used: 4_100_000,
      limit: 20_000_000,
      detail: 'Pro 订阅窗口',
      lastCheckedAt: new Date().toISOString(),
    },
    {
      key: 'openrouter',
      provider: 'openrouter',
      label: 'OpenRouter',
      enabled: false,
      status: 'disabled',
      balance: null,
      detail: '未启用',
    },
    {
      key: 'codex-plus',
      provider: 'openai-admin',
      label: 'Codex Plus',
      enabled: true,
      status: 'error',
      error: '控制台登录态失效，请重新登录',
      detail: 'Codex 订阅额度',
      lastCheckedAt: new Date().toISOString(),
    },
  ]
  return sites
}

export function buildProduction() {
  const rows = MOCK_USERS.map((user, index) => ({
    user_key: user.key,
    user_name: user.username,
    net_lines: [12_480, 8_930, 6_210, 3_140][index] ?? 1000,
    files: [186, 142, 97, 44][index] ?? 10,
    fail_rate: [0.06, 0.1, 0.14, 0.19][index] ?? 0.1,
    rewrite_rate: [0.08, 0.12, 0.16, 0.21][index] ?? 0.1,
    verify_density: [0.42, 0.35, 0.28, 0.19][index] ?? 0.2,
    token_per_line: [42, 55, 68, 91][index] ?? 50,
    alerts: [0, 1, 2, 0][index] ?? 0,
  }))
  return {
    rows,
    zeroOutput: [{ user_key: 'jx-lihang', user_name: '李航' }],
    alertCounts: { 'jx-chenmo': 1, 'jx-wangke': 2 } as Record<string, number>,
    range: '7d',
    generatedAt: new Date().toISOString(),
  }
}

export function buildProductionProjects() {
  return {
    rows: [
      { project: 'cc-team-vue', users: 3, files: 214, lines_add: 18_420, lines_del: 3_180 },
      { project: 'cc-team-go', users: 2, files: 96, lines_add: 9_120, lines_del: 1_640 },
      { project: 'token-monitor', users: 2, files: 58, lines_add: 4_280, lines_del: 2_910 },
      { project: 'gateway-tools', users: 1, files: 31, lines_add: 1_840, lines_del: 420 },
      { project: 'ops-scripts', users: 1, files: 18, lines_add: 960, lines_del: 280 },
      { project: 'wiki', users: 2, files: 24, lines_add: 1_420, lines_del: 310 },
    ],
  }
}

export function buildProductionAlerts(): {
  rows: {
    id: number
    time: string
    user_name: string
    kind: string
    kindLabel: string
    detailText: string
    detail: Record<string, unknown>
    seen: boolean
  }[]
} {
  const kinds: [string, string, string][] = [
    ['high_fail_rate', '失败率偏高', '近 7 天失败率 19%，高于阈值 15%'],
    ['rewrite_spike', '返工率异常', '近 7 天返工率 21%，连续 2 天上升'],
    ['zero_output', '零产出', '有会话但未产生代码改动'],
    ['token_per_line', '单行成本偏高', '每行代码消耗 91 token，高于团队均值 2.1 倍'],
  ]
  const rows = kinds.map(([kind, kindLabel, detailText], index) => ({
    id: index + 1,
    time: `${addDays(MOCK_TODAY, -index)}T${String(10 + index).padStart(2, '0')}:20:00+08:00`,
    user_name: ['李航', '王珂', '李航', '王珂'][index] ?? '林晓',
    kind,
    kindLabel,
    detailText,
    detail: {},
    seen: index > 1,
  }))
  return { rows }
}

export function buildProductionCosts() {
  return {
    rows: [
      {
        user_name: '林晓',
        profile: 'Claude 官方',
        model_cost: 82.42,
        cache_cost: 12.18,
        total_cost: 94.6,
      },
      {
        user_name: '林晓',
        profile: 'Codex Plus',
        model_cost: 41.26,
        cache_cost: 6.42,
        total_cost: 47.68,
      },
      {
        user_name: '陈默',
        profile: 'GLM 编程套餐',
        model_cost: 18.36,
        cache_cost: 2.14,
        total_cost: 20.5,
      },
      {
        user_name: '王珂',
        profile: 'Codex Plus',
        model_cost: 22.18,
        cache_cost: 3.02,
        total_cost: 25.2,
      },
      {
        user_name: '李航',
        profile: 'Kimi 长上下文',
        model_cost: 8.42,
        cache_cost: 1.12,
        total_cost: 9.54,
      },
    ],
    peak: {
      profiles: [
        { name: 'Claude 官方', inPeakNow: true },
        { name: 'GLM 编程套餐', inPeakNow: true },
        { name: 'Codex Plus', inPeakNow: false },
      ],
    },
    unpriced: ['kimi-k2-turbo'],
  }
}

export function buildSessions() {
  const thresholds = {
    cache_rate_good: 0.9,
    cache_rate_warn: 0.8,
    new_input_good: 3000,
    new_input_bad: 8000,
  }
  const rows = []
  for (let i = 0; i < 14; i += 1) {
    const date = addDays(MOCK_TODAY, -Math.floor(i / 5))
    const hour = 9 + (i % 5) * 2
    const cacheRate = 0.6 + rand() * 0.39
    const newInput = ri(500, 13_000)
    const failRate = rand() * 0.2
    const grade =
      cacheRate >= 0.9 && newInput < 3000
        ? 'good'
        : cacheRate < 0.8 || newInput > 8000
          ? 'bad'
          : 'warn'
    rows.push({
      id: `session-${i}`,
      user: pick(MOCK_USERS).key,
      user_name: pick(MOCK_USERS).username,
      client: pick(['claude-cli', 'codex_cli_rs', 'codex_vscode', 'codex-tui']),
      model: pick(['claude-sonnet-4-5', 'gpt-5-codex', 'glm-5.3', 'kimi-k2-turbo']),
      profile: pick(MOCK_PROFILES).suffix,
      start: `${date}T${String(hour).padStart(2, '0')}:${String(ri(0, 59)).padStart(2, '0')}:00+08:00`,
      durationMs: ri(6, 70) * 60_000,
      requests: ri(4, 60),
      inputTokens: ri(30_000, 1_400_000),
      outputTokens: ri(3_000, 120_000),
      cacheReadTokens: ri(20_000, 900_000),
      newInputPerTurn: newInput,
      cacheRate: Math.round(cacheRate * 100) / 100,
      failRate: Math.round(failRate * 100) / 100,
      grade,
      gradeLabel: grade === 'good' ? '健康' : grade === 'warn' ? '一般' : '需关注',
    })
  }
  return { rows, thresholds, range: 'week' }
}

export function buildCodeReview(now: () => number) {
  const repos: CodeReviewRepo[] = createMockConfig().codeReview.repos
  const runs: CodeReviewRun[] = []
  const statuses: CodeReviewRun['status'][] = [
    'success',
    'success',
    'running',
    'success',
    'failed',
    'success',
    'queued',
    'success',
    'cancelled',
  ]
  for (let i = 0; i < 9; i += 1) {
    const created = now() - i * 5_400_000
    const status = statuses[i]
    const repo = repos[i % repos.length]
    runs.push({
      id: 1289 - i,
      repo: repo.name,
      repoId: repo.id,
      branch: 'main',
      status,
      statusLabel:
        status === 'success'
          ? '完成'
          : status === 'running'
            ? '评审中'
            : status === 'failed'
              ? '失败'
              : status === 'queued'
                ? '排队中'
                : '已取消',
      createdAt: new Date(created).toISOString(),
      startedAt: new Date(created + 12_000).toISOString(),
      finishedAt:
        status === 'running' || status === 'queued'
          ? undefined
          : new Date(created + (status === 'failed' ? 64_000 : 186_000)).toISOString(),
      durationMs: status === 'running' ? undefined : status === 'failed' ? 64_000 : 186_000,
      comments: status === 'success' ? ri(1, 7) : 0,
      pendingComments: status === 'success' ? ri(0, 3) : 0,
      commit: `9f${i}a2c${i}4e`,
      trigger: status === 'queued' ? 'push' : 'push',
      author: pick(['林晓', '陈默', '王珂']),
    })
  }
  const comments = [
    {
      id: 'c1',
      path: 'src/api/client.ts',
      line: 42,
      body: '**重试逻辑**：这里对 4xx 也重试了，建议只重试 429/5xx。',
      severity: 'warn',
      resolved: false,
      dismissed: false,
      createdAt: new Date(now() - 900_000).toISOString(),
    },
    {
      id: 'c2',
      path: 'src/views/dashboard/OverviewPanel.vue',
      line: 118,
      body: '图表在隐藏时宽度为 0，切回菜单需要重建实例，否则会渲染成空白。',
      severity: 'bad',
      resolved: false,
      dismissed: false,
      createdAt: new Date(now() - 900_000).toISOString(),
    },
    {
      id: 'c3',
      path: 'src/utils/time.ts',
      line: 88,
      body: '周起点按北京时间周一聚合，注意 ISO 周与本地日期不要混用。',
      severity: 'info',
      resolved: true,
      dismissed: false,
      createdAt: new Date(now() - 900_000).toISOString(),
    },
  ]
  return { repos, runs, comments }
}

export function buildAuditLog(): AuditLogRow[] {
  const actions: [string, string, string][] = [
    ['设置保存', '方案表单', '更新方案「GLM 编程套餐」的峰谷倍率'],
    ['方案切换', 'Claude 官方', '将默认入口切换到「Claude 官方」'],
    ['点数发放', '陈默', '发放 200 点（月度预算）'],
    ['加量处理', '王珂', '同意加量申请，额度池 GLM 池 +500,000'],
    ['数据导入', 'usage_daily', '导入 2025-10 用量数据（replace）'],
    ['清空统计', 'errors', '清除 128 条错误记录'],
    ['登录', 'admin', '管理员登录成功'],
    ['导出方案', 'Codex Plus', '导出方案金额报表（xlsx）'],
    ['评审触发', 'cc-team-vue', '手动触发代码评审 #1289'],
    ['通知设置', 'notifier', '配置飞书 Webhook'],
  ]
  const rows: AuditLogRow[] = []
  for (let i = 0; i < 32; i += 1) {
    const [action, target, detail] = actions[i % actions.length]
    rows.push({
      id: 5000 - i,
      time: new Date(Date.now() - i * 1_800_000).toISOString(),
      actor: i % 7 === 0 ? 'system' : i % 5 === 0 ? 'guest' : 'admin',
      action,
      target,
      detail,
      ip: `10.0.${ri(0, 8)}.${ri(2, 240)}`,
    })
  }
  return rows
}

export function buildQuotaRequests(): QuotaRequestItem[] {
  const reasons = [
    '本周 Claude 配额已用尽，需要支撑发版前回归测试，请帮忙加 200 万 token',
    'GLM 池下午高峰经常触顶，申请临时加量半天',
    '做 Codex 协议压测，需要额外额度',
    '月底报表导出需要重跑，申请加量 100 万',
  ]
  return [
    {
      id: 31,
      status: 'pending',
      reason: reasons[0],
      pool: 'Claude 池',
      poolLabel: 'Claude 官方额度池',
      user: 'jx-linxiao',
      user_name: '林晓',
      createdAt: new Date(Date.now() - 3_600_000).toISOString(),
    },
    {
      id: 32,
      status: 'pending',
      reason: reasons[1],
      pool: 'GLM 池',
      poolLabel: 'GLM 编程套餐池',
      user: 'jx-chenmo',
      user_name: '陈默',
      createdAt: new Date(Date.now() - 8_000_000).toISOString(),
    },
    {
      id: 30,
      status: 'handled',
      reason: reasons[2],
      pool: 'Codex 池',
      poolLabel: 'Codex Plus 池',
      user: 'jx-wangke',
      user_name: '王珂',
      createdAt: new Date(Date.now() - 26_000_000).toISOString(),
      handledAt: new Date(Date.now() - 20_000_000).toISOString(),
      adminNote: '已加量 50 万',
      amountTokens: 500_000,
    },
    {
      id: 29,
      status: 'rejected',
      reason: reasons[3],
      pool: 'Kimi 池',
      poolLabel: 'Kimi 长上下文池',
      user: 'jx-lihang',
      user_name: '李航',
      createdAt: new Date(Date.now() - 50_000_000).toISOString(),
      handledAt: new Date(Date.now() - 46_000_000).toISOString(),
      adminNote: '池额度充足，无需加量',
    },
  ]
}

export function buildNotifications(): NotificationItem[] {
  return [
    {
      id: 1,
      title: '本周额度池使用情况',
      body: '## 本周概览\n\n- Claude 池使用 **62%**\n- GLM 池使用 **48%**\n- Codex 池使用 **71%**\n\n请留意高峰时段。',
      createdAt: new Date(Date.now() - 5_400_000).toISOString(),
      published: true,
      kind: 'notice',
    },
    {
      id: 2,
      title: '代码评审服务升级',
      body: '评审引擎已升级到 v2，支持增量 diff 与行内评论。详细说明见 wiki。',
      createdAt: new Date(Date.now() - 90_000_000).toISOString(),
      published: true,
      kind: 'notice',
    },
    {
      id: 3,
      title: '国庆值班安排（草稿）',
      body: '值班表待补充。',
      createdAt: new Date(Date.now() - 200_000_000).toISOString(),
      published: false,
      kind: 'notice',
    },
  ]
}

export function buildSchedule(config: AppConfig): ScheduleResponse {
  const protocolState = (protocol: 'anthropic' | 'responses') => ({
    groups: config.scheduleGroups?.[protocol] ?? {},
    rules: config.scheduleRules?.[protocol] ?? [],
    override: config.scheduleOverride?.[protocol] ?? null,
    activeGroup: protocol === 'anthropic' ? 'Anthropic 默认组' : 'OpenAI 默认组',
    inPeak: false,
  })
  return {
    protocols: {
      anthropic: protocolState('anthropic'),
      responses: protocolState('responses'),
    },
  }
}

export function buildPlanExportJobs(): { jobs: PlanExportJob[] } {
  return {
    jobs: [
      {
        id: 'job-20251107-1',
        kind: 'html' as const,
        status: 'done' as const,
        profile: 'claude',
        period: `${MOCK_TODAY.slice(0, 7)}`,
        fileName: 'claude-2025-10.html',
        size: 184_320,
        createdAt: new Date(Date.now() - 1_200_000).toISOString(),
        startedAt: new Date(Date.now() - 1_190_000).toISOString(),
        finishedAt: new Date(Date.now() - 1_140_000).toISOString(),
      },
      {
        id: 'job-20251107-2',
        kind: 'xlsx' as const,
        status: 'running' as const,
        profile: 'glm',
        period: `${MOCK_TODAY.slice(0, 7)}`,
        fileName: 'glm-2025-10.xlsx',
        createdAt: new Date(Date.now() - 20_000).toISOString(),
        startedAt: new Date(Date.now() - 18_000).toISOString(),
      },
    ],
  }
}

export function buildPlanModelAnalysis(profile: string) {
  const candidates = MOCK_PROFILES.filter((p) => !profile || p.suffix === profile)
  const rows = []
  for (const profileItem of candidates) {
    for (const model of profileItem.models) {
      const requests = ri(600, 42_000)
      rows.push({
        model,
        profile: profileItem.suffix,
        requests,
        inputTokens: requests * ri(600, 4000),
        outputTokens: requests * ri(90, 900),
        weighted: requests * ri(500, 3000),
        cost: Math.round(rand() * 4800) / 100,
        share: Math.round(rand() * 1000) / 10,
      })
    }
  }
  return { rows, window: '30d', profile }
}
