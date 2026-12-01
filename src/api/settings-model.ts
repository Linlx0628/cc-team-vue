/**
 * 设置页数据模型：把后端 GET /api/settings（扁平「当前激活方案」+ 各配置列表）归一成
 * 方案表单可直接编辑的形状，并提供保存请求体的构造与转换工具。
 *
 * 关键事实（对照 token-monitor/server.mjs getPublicSettings / listProfiles）：
 * - profiles[] 里每个方案都带全部可编辑字段（峰谷、倍率、别名、上下文、多模态……），
 *   所以编辑任意方案都不需要先切换；
 * - 每个方案的成员真实 Key 在 profileAssignments[suffix][userKey].key，不随 profiles[] 下发；
 * - quotaPools 是数组（name 为池键），不是 config.json 里的对象。
 */

import type {
  AppConfig,
  PeakHour,
  ProfileMember,
  SettingsProfileDetail,
  SettingsQuotaPool,
  SettingsView,
} from './types'

export const DEFAULT_PROXY = {
  timeout: 180000,
  streamTimeout: 600000,
  maxRetries: 3,
  retryDelay: 1000,
  retryableStatusCodes: [429, 502, 503, 504],
  maxConcurrentPerUser: 5,
  rateLimitPerMinute: 60,
  circuitBreakerFailures: 5,
  circuitBreakerCooldown: 30000,
  rateLimitFallbackSeconds: 120,
  streamIdleTimeout: 120000,
  stickySessionTtlSeconds: 300,
  ipRateLimitPerMinute: 120,
  maxRequestBodyBytes: 0,
  uploadBudgetAttempts: 8,
  uploadBudgetBytesMult: 4,
  uploadBudgetMinBytes: 8 * 1024 * 1024,
  retry429Mode: 'retry' as const,
}

/** 方案名 → 默认 URL 后缀（小写、空格转 -；中文名保留但去空白）。 */
export function slugifySuffix(name: string): string {
  const text = name
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '-')
    .replace(/[^a-z0-9\u4e00-\u9fff-]/g, '')
  return text || 'profile'
}

/** 新建方案的空白模板。 */
export function blankProfile(name = ''): SettingsProfileDetail {
  return {
    name,
    suffix: name ? slugifySuffix(name) : '',
    protocol: 'anthropic',
    billingType: 'coding_plan',
    upstream: '',
    allowedModels: [],
    modelAliases: {},
    peakModelAliases: {},
    modelContextWindows: {},
    modelMultimodal: {},
    peakHours: [],
    peakQuotaRate: 1,
    offPeakQuotaRate: 1,
    modelQuotaRates: {},
    pointsEligible: true,
    pointPeakRate: null,
    pointOffPeakRate: null,
    pointModelRates: {},
    pointsBillingFactor: 1,
    cacheReadQuotaRate: 0,
    allowDirectConnect: false,
    pointTags: [],
    quotaPool: '',
    responsesPath: '/v1/responses',
    imageBridge: { enabled: false, model: '' },
    contextWindow: 128000,
  }
}

/** 把 profiles[] 转成方案表单的深拷贝（避免直接改 query 缓存）。 */
export function cloneProfile(profile: SettingsProfileDetail): SettingsProfileDetail {
  return JSON.parse(JSON.stringify(profile)) as SettingsProfileDetail
}

export function findProfile(
  view: SettingsView | undefined,
  name: string,
): SettingsProfileDetail | undefined {
  return view?.profiles?.find((item) => item.name === name)
}

/** GET /api/settings 的 activeProfile 对应方案。 */
export function activeProfile(view: SettingsView | undefined): SettingsProfileDetail | undefined {
  if (!view) return undefined
  const name = typeof view.activeProfile === 'string' ? view.activeProfile : ''
  return findProfile(view, name) ?? view.profiles?.[0]
}

export interface MemberRow {
  userKey: string
  username: string
  key: string
  disabled: boolean
  expiresAt?: string | null
  /** 该成员在本方案的每日 Token 上限（0/空 = 不限制）。 */
  dailyTokenLimit?: number | null
}

/** 某方案的成员行：userKey 是全局用户键，key 是该方案下分配的真实上游 Key。 */
export function memberRows(view: SettingsView | undefined, suffix: string): MemberRow[] {
  const assignments = view?.profileAssignments?.[suffix] ?? {}
  const globals = view?.globalUsers ?? {}
  return Object.entries(assignments).map(([userKey, member]) => {
    const record = member && typeof member === 'object' ? (member as ProfileMember) : undefined
    const rawKey = record ? String(record.key ?? '') : String(member ?? '')
    return {
      userKey,
      username: globals[userKey]?.username || userKey.slice(0, 12),
      // 旧数据可能把虚拟 Key 写进真实 Key；虚拟 Key 永远不能当上游凭证。
      key: rawKey.trim() === userKey ? '' : rawKey,
      disabled: Boolean(record?.disabled),
      expiresAt: globals[userKey]?.expiresAt ?? null,
      dailyTokenLimit: Number(record?.dailyTokenLimit ?? 0) || 0,
    }
  })
}

/** 成员行 → profile.users 结构（空 userKey 行忽略）。 */
export function membersToProfileUsers(rows: MemberRow[]): Record<string, ProfileMember> {
  const users: Record<string, ProfileMember> = {}
  for (const row of rows) {
    if (!row.userKey.trim()) continue
    users[row.userKey.trim()] = {
      key: row.key.trim(),
      disabled: row.disabled,
      // 0 表示不限制，必须显式下发：profile save 对 users map 做深合并，省略会保留旧限额。
      dailyTokenLimit: Math.max(0, Math.trunc(Number(row.dailyTokenLimit) || 0)),
      ...(row.expiresAt ? { expiresAt: row.expiresAt } : {}),
    }
  }
  return users
}

export function quotaPoolList(view: SettingsView | undefined): SettingsQuotaPool[] {
  return (view?.quotaPools ?? []) as SettingsQuotaPool[]
}

export function quotaPoolLabel(view: SettingsView | undefined, name: string): string {
  const pool = quotaPoolList(view).find((item) => item.name === name)
  return pool?.label ?? name
}

export function globalUserOptions(
  view: SettingsView | undefined,
): { key: string; username: string; disabled: boolean }[] {
  return Object.entries(view?.globalUsers ?? {}).map(([key, user]) => ({
    key,
    username: user?.username || key.slice(0, 12),
    disabled: Boolean(user?.disabled),
  }))
}

export interface RateRow {
  model: string
  peak: number
  offPeak: number
}

/** Record<model,{peak,offPeak}> ↔ 可编辑行。 */
export function toRateRows(
  source: Record<string, { peak?: number; offPeak?: number }> | undefined,
): RateRow[] {
  return Object.entries(source ?? {}).map(([model, rate]) => ({
    model,
    peak: Number(rate?.peak ?? 1),
    offPeak: Number(rate?.offPeak ?? 1),
  }))
}

export function fromRateRows(rows: RateRow[]): Record<string, { peak: number; offPeak: number }> {
  const result: Record<string, { peak: number; offPeak: number }> = {}
  for (const row of rows) {
    const model = row.model.trim()
    if (!model) continue
    result[model] = { peak: Number(row.peak) || 0, offPeak: Number(row.offPeak) || 0 }
  }
  return result
}

export interface AliasRow {
  alias: string
  model: string
}

export function toAliasRows(source: Record<string, string> | undefined): AliasRow[] {
  return Object.entries(source ?? {}).map(([alias, model]) => ({ alias, model }))
}

export function fromAliasRows(rows: AliasRow[]): Record<string, string> {
  const result: Record<string, string> = {}
  for (const row of rows) {
    const alias = row.alias.trim()
    if (!alias || !row.model.trim()) continue
    result[alias] = row.model.trim()
  }
  return result
}

export function peakHourRows(profile: SettingsProfileDetail): PeakHour[] {
  return (profile.peakHours ?? []).map((hour) => ({ start: hour.start, end: hour.end }))
}

/** 方案表单 → POST /api/profile/save 请求体（profile 为方案名；除列出的字段外允许扩展）。 */
export function profileSavePayload(profile: SettingsProfileDetail): Record<string, unknown> {
  return {
    profile: profile.name,
    upstream: profile.upstream ?? '',
    suffix: profile.suffix ?? slugifySuffix(profile.name),
    protocol: profile.protocol ?? 'anthropic',
    billingType: profile.billingType ?? 'on_demand',
    allowedModels: profile.allowedModels ?? [],
    modelAliases: profile.modelAliases ?? {},
    peakModelAliases: profile.peakModelAliases ?? {},
    modelContextWindows: profile.modelContextWindows ?? {},
    modelMultimodal: profile.modelMultimodal ?? {},
    // 后端 ImageBridgeConfig 是 {profile,model}：方案级只保存辅助模型，profile 走全局设置。
    imageBridge: {
      profile: '',
      model: profile.imageBridge?.enabled === false ? '' : (profile.imageBridge?.model ?? ''),
    },
    contextWindow: Number(profile.contextWindow ?? 128000) || 128000,
    quotaPool: profile.quotaPool ?? '',
    responsesPath: profile.responsesPath ?? '/v1/responses',
    // 成员真实 Key / disabled / 每日上限必须进 profile save，否则编辑会被 mergeMaps 丢弃。
    users: profile.users ?? {},
    peakHours: profile.peakHours ?? [],
    peakQuotaRate: Number(profile.peakQuotaRate ?? 1) || 1,
    offPeakQuotaRate: Number(profile.offPeakQuotaRate ?? 1) || 1,
    modelQuotaRates: profile.modelQuotaRates ?? {},
    pointsEligible: profile.pointsEligible !== false,
    pointTags: profile.pointTags ?? [],
    pointPeakRate: profile.pointPeakRate ?? null,
    pointOffPeakRate: profile.pointOffPeakRate ?? null,
    pointModelRates: profile.pointModelRates ?? {},
    pointsBillingFactor: Number(profile.pointsBillingFactor ?? 1) || 1,
    cacheReadQuotaRate: Number(profile.cacheReadQuotaRate ?? 0) || 0,
    allowDirectConnect: profile.allowDirectConnect === true,
    toolPatternCompat: profile.toolPatternCompat || 'auto',
  }
}

/** config（mock / 旧数据源）→ SettingsView（GET /api/settings 的形状）。 */
export function toSettingsView(config: AppConfig, activeName?: string): SettingsView {
  const names = Object.keys(config.profiles ?? {})
  const active =
    activeName && config.profiles[activeName]
      ? activeName
      : (names.find((n) => config.profiles[n].isDefault) ?? names[0] ?? '')
  const activeProfileConfig = active ? config.profiles[active] : undefined
  const group = Array.isArray(config.defaultProfileGroup) ? config.defaultProfileGroup : []
  const responsesGroup = Array.isArray(config.responsesProfileGroup)
    ? config.responsesProfileGroup
    : []

  const profiles: SettingsProfileDetail[] = names.map((name) => {
    const raw = config.profiles[name]
    const users = (raw.users ?? {}) as Record<string, ProfileMember>
    return {
      name,
      suffix: raw.suffix ?? slugifySuffix(name),
      protocol: raw.protocol ?? 'anthropic',
      billingType: raw.billingType ?? 'on_demand',
      pointsEligible: raw.pointsEligible !== false,
      allowDirectConnect: raw.allowDirectConnect === true,
      pointTags: raw.pointTags ?? [],
      upstream: raw.upstream ?? '',
      responsesPath: raw.responsesPath ?? '/v1/responses',
      userCount: Object.values(users).filter((member) => member && String(member.key ?? '').trim())
        .length,
      allowedModels: raw.allowedModels ?? [],
      modelAliases: raw.modelAliases ?? {},
      peakModelAliases: raw.peakModelAliases ?? {},
      modelContextWindows: raw.modelContextWindows ?? {},
      modelMultimodal: raw.modelMultimodal ?? {},
      imageBridge: raw.imageBridge ?? { enabled: false, model: '' },
      contextWindow: raw.contextWindow ?? 128000,
      quotaPool: raw.quotaPool ?? '',
      peakHours: raw.peakHours ?? [],
      peakQuotaRate: raw.peakQuotaRate ?? 1,
      offPeakQuotaRate: raw.offPeakQuotaRate ?? 1,
      modelQuotaRates: raw.modelQuotaRates ?? {},
      pointPeakRate: raw.pointPeakRate ?? null,
      pointOffPeakRate: raw.pointOffPeakRate ?? null,
      pointModelRates: raw.pointModelRates ?? {},
      pointsBillingFactor: raw.pointsBillingFactor ?? 1,
      cacheReadQuotaRate: raw.cacheReadQuotaRate ?? 0,
      configured: Boolean(raw.upstream),
      inDefaultGroup: group.includes(name),
      groupOrder: group.indexOf(name),
      inResponsesGroup: responsesGroup.includes(name),
      responsesGroupOrder: responsesGroup.indexOf(name),
      isDefault: Boolean(raw.isDefault),
      users,
    }
  })

  const assignments: Record<string, Record<string, ProfileMember>> = {}
  for (const name of names) {
    const raw = config.profiles[name]
    const suffix = raw.suffix ?? slugifySuffix(name)
    assignments[suffix] = {}
    for (const [userKey, value] of Object.entries(raw.users ?? {})) {
      const entry = value as ProfileMember | string
      assignments[suffix][userKey] = {
        key: typeof entry === 'object' && entry ? String(entry.key ?? '') : String(entry ?? ''),
        disabled: typeof entry === 'object' && entry ? Boolean(entry.disabled) : false,
      }
    }
  }

  const activeSuffix = activeProfileConfig?.suffix ?? slugifySuffix(active)
  const pools: SettingsQuotaPool[] = Object.entries(config.quotaPools ?? {}).map(
    ([name, pool]) => ({
      name,
      label: pool.label ?? name,
      dailyTokenLimit: pool.dailyTokenLimit ?? 0,
      users: pool.users ?? {},
    }),
  )

  return {
    upstream: activeProfileConfig?.upstream ?? '',
    proxy: {
      ...DEFAULT_PROXY,
      ...(config.proxy ?? {}),
    },
    allowedModels: activeProfileConfig?.allowedModels ?? [],
    modelAliases: activeProfileConfig?.modelAliases ?? {},
    peakModelAliases: activeProfileConfig?.peakModelAliases ?? {},
    profileUsers: assignments[activeSuffix] ?? {},
    profileAssignments: assignments,
    globalUsers: config.users ?? {},
    activeProfile: active,
    profiles,
    quotaPools: pools,
    pointSettings: config.pointSettings,
    pointBudgets: config.pointBudgets,
    profilePointLimits: config.profilePointLimits,
    defaultProfileGroup: group,
    responsesProfileGroup: responsesGroup,
    selectedProfileSuffix: activeSuffix,
    circuitBreaker: {
      state: 'CLOSED',
      failureCount: 0,
      totalSuccesses: 0,
      totalFailures: 0,
      cooldownRemaining: 0,
    },
    port: config.port,
    hasPassword: Boolean(config.dashboardPassword),
    profileQuota: {},
    autoQuotaAdjust: config.autoQuotaAdjust,
    checkIn: config.checkIn,
    quotaRequest: config.quotaRequest,
    schedule: {
      protocols: {
        anthropic: {
          groups: config.scheduleGroups?.anthropic ?? {},
          rules: config.scheduleRules?.anthropic ?? [],
        },
        responses: {
          groups: config.scheduleGroups?.responses ?? {},
          rules: config.scheduleRules?.responses ?? [],
        },
      },
    },
    codeReview: config.codeReview as unknown as Record<string, unknown>,
    imageBridgeProfile: config.imageBridge?.profile,
    notifier: config.notifier,
  }
}
