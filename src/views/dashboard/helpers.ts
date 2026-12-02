import type { ChartData, ChartOptions } from 'chart.js'

import type { ModelUsageRow, StatsPayload, UsageRow } from '@/api/types'
import { clientLabel, fmtAxis, fmtCompact, totalTokens } from '@/utils/format'
import type { Period } from '@/utils/time'
import {
  addDays,
  QUARTER_HOUR_LABELS,
  periodKey,
  periodLabel,
  todayBJ,
  weekStart,
} from '@/utils/time'

export type ProtocolFilter = 'all' | 'anthropic' | 'responses'
export type MetricKind = 'tokens' | 'requests'

export interface DashboardFilters {
  protocol: ProtocolFilter
  period: Period
  metric: MetricKind
  profile: string
  user: string
  start: string
  end: string
}

export function defaultFilters(): DashboardFilters {
  return {
    protocol: 'all',
    period: 'day',
    metric: 'tokens',
    profile: 'all',
    user: 'all',
    start: '',
    end: '',
  }
}

export const COLORS = [
  '#2f6e50',
  '#4a6fa5',
  '#c2604f',
  '#c4a23a',
  '#7a6bb0',
  '#d4824a',
  '#4a9ba8',
  '#c47a99',
  '#6ba368',
  '#5a6bc4',
  '#8a6db5',
  '#5a9b8e',
]

export const WORKSPACES = [
  { key: 'overview', label: '数据总览' },
  { key: 'concurrency', label: '并发监控' },
  { key: 'upstream', label: '上游额度' },
  { key: 'users', label: '用户用量' },
  { key: 'points', label: '点数余额' },
  { key: 'clients', label: '客户端用量' },
  { key: 'detail', label: '明细记录' },
  { key: 'profiles', label: '方案中心' },
  { key: 'rates', label: '配额模型倍率' },
  { key: 'planrates', label: '方案模型倍率' },
  { key: 'errors', label: '错误记录' },
  { key: 'production', label: '产出质量' },
  { key: 'sessions', label: '会话使用情况' },
  { key: 'costs', label: '等值成本' },
  { key: 'review', label: '代码评审' },
] as const

export type WorkspaceKey = (typeof WORKSPACES)[number]['key']

export function workspaceLabel(key: string): string {
  return WORKSPACES.find((item) => item.key === key)?.label ?? key
}

export function emptyUsage(): UsageRow {
  return {
    inputTokens: 0,
    outputTokens: 0,
    requests: 0,
    cacheCreationTokens: 0,
    cacheReadTokens: 0,
  }
}

export function addUsage(target: UsageRow, row: Partial<UsageRow> | null | undefined): UsageRow {
  if (!row) return target
  target.inputTokens += row.inputTokens ?? 0
  target.outputTokens += row.outputTokens ?? 0
  target.requests += row.requests ?? 0
  target.cacheCreationTokens = (target.cacheCreationTokens ?? 0) + (row.cacheCreationTokens ?? 0)
  target.cacheReadTokens = (target.cacheReadTokens ?? 0) + (row.cacheReadTokens ?? 0)
  return target
}

export function sumUsage(rows: Iterable<Partial<UsageRow> | null | undefined>): UsageRow {
  const acc = emptyUsage()
  for (const row of rows) addUsage(acc, row)
  return acc
}

export function scaleUsage(row: UsageRow, factor: number): UsageRow {
  return {
    inputTokens: Math.round(row.inputTokens * factor),
    outputTokens: Math.round(row.outputTokens * factor),
    requests: Math.round(row.requests * factor),
    cacheCreationTokens: Math.round((row.cacheCreationTokens ?? 0) * factor),
    cacheReadTokens: Math.round((row.cacheReadTokens ?? 0) * factor),
  }
}

export function rowValue(row: Partial<UsageRow> | null | undefined, metric: MetricKind): number {
  if (!row) return 0
  return metric === 'requests' ? (row.requests ?? 0) : totalTokens(row)
}

export function userKeyList(stats: StatsPayload | undefined): string[] {
  return Object.keys(stats?.users ?? {})
}

/** 协议 / 用户筛选后的可见用户 Key 集合。 */
export function visibleUsers(stats: StatsPayload | undefined, filters: DashboardFilters): string[] {
  const all = userKeyList(stats)
  let keys = all
  if (filters.protocol !== 'all') {
    const suffixes = new Set(
      (stats?.profiles ?? [])
        .filter((profile) => profile.protocol === filters.protocol)
        .map((profile) => profile.suffix),
    )
    const matrix = stats?.userQuotaMatrix?.matrix ?? {}
    const matched = all.filter((key) =>
      Object.entries(matrix[key] ?? {}).some(
        ([suffix, cell]) => suffixes.has(suffix) && cell.limit > 0,
      ),
    )
    if (matched.length > 0) keys = matched
  }
  if (filters.user !== 'all') keys = keys.filter((key) => key === filters.user)
  return keys
}

export function dateInRange(date: string, filters: DashboardFilters): boolean {
  if (filters.start && date < filters.start) return false
  if (filters.end && date > filters.end) return false
  return true
}

export interface BucketSeries {
  keys: string[]
  labels: string[]
  rows: UsageRow[]
}

/** 按周期（日/周/月/年）聚合最近 count 个桶。 */
export function bucketSeries(
  stats: StatsPayload | undefined,
  filters: DashboardFilters,
  count = 30,
): BucketSeries {
  const users = new Set(visibleUsers(stats, filters))
  const buckets = new Map<string, UsageRow>()
  for (const [date, perUser] of Object.entries(stats?.daily ?? {})) {
    if (!dateInRange(date, filters)) continue
    const key = periodKey(date, filters.period)
    let bucket = buckets.get(key)
    if (!bucket) {
      bucket = emptyUsage()
      buckets.set(key, bucket)
    }
    for (const [userKey, row] of Object.entries(perUser)) {
      if (users.size > 0 && !users.has(userKey)) continue
      addUsage(bucket, row)
    }
  }
  let keys = [...buckets.keys()].sort()
  if (keys.length === 0) {
    keys = filters.start && filters.end
      ? rangePeriodKeys(filters.start, filters.end, filters.period)
      : fallbackPeriodKeys(filters.period, count)
  }
  keys = keys.slice(-Math.max(count, keys.length))
  return {
    keys,
    labels: keys.map((key) => periodLabel(key, filters.period)),
    rows: keys.map((key) => buckets.get(key) ?? emptyUsage()),
  }
}

function rangePeriodKeys(start: string, end: string, period: Period): string[] {
  if (period === 'week') return [periodKey(weekStart(start), period)]
  if (period === 'month') return [start.slice(0, 7)]
  if (period === 'year') return [start.slice(0, 4)]
  const keys: string[] = []
  let cur = start
  while (cur <= end && keys.length < 366) {
    keys.push(cur)
    cur = addDays(cur, 1)
  }
  return keys
}

function fallbackPeriodKeys(period: Period, count: number): string[] {
  const today = todayBJ()
  const step = period === 'week' ? 7 : period === 'month' ? 30 : period === 'year' ? 365 : 1
  const keys: string[] = []
  for (let i = count - 1; i >= 0; i -= 1) {
    const date =
      period === 'week' ? weekStart(addDays(today, -i * step)) : addDays(today, -i * step)
    keys.push(periodKey(date, period))
  }
  return [...new Set(keys)]
}

export interface TrendChartData {
  data: ChartData
  options: ChartOptions
}

function stackOptions(yTitle: string): ChartOptions {
  return {
    plugins: {
      legend: { display: true, position: 'bottom', labels: { boxWidth: 12, padding: 10 } },
    },
    scales: {
      x: { stacked: true, grid: { display: false } },
      y: {
        stacked: true,
        beginAtZero: true,
        title: { display: true, text: yTitle },
        ticks: { callback: (value) => fmtAxis(Number(value)) },
      },
    },
  } as ChartOptions
}

export function trendChart(
  stats: StatsPayload | undefined,
  filters: DashboardFilters,
): TrendChartData {
  const series = bucketSeries(stats, filters)
  let labels: string[]
  let datasets: NonNullable<ChartData<'bar'>['datasets']>
  if (filters.metric === 'requests') {
    labels = series.labels
    datasets = [
      {
        label: '请求数',
        data: series.rows.map((row) => row.requests),
        backgroundColor: COLORS[0],
        borderRadius: 3,
      },
    ]
  } else {
    labels = series.labels
    datasets = [
      {
        label: '输入',
        data: series.rows.map((row) => row.inputTokens),
        backgroundColor: COLORS[0],
        borderRadius: 2,
      },
      {
        label: '输出',
        data: series.rows.map((row) => row.outputTokens),
        backgroundColor: COLORS[1],
        borderRadius: 2,
      },
      {
        label: '缓存写入',
        data: series.rows.map((row) => row.cacheCreationTokens ?? 0),
        backgroundColor: COLORS[3],
        borderRadius: 2,
      },
      {
        label: '缓存命中',
        data: series.rows.map((row) => row.cacheReadTokens ?? 0),
        backgroundColor: COLORS[6],
        borderRadius: 2,
      },
    ]
  }
  return {
    data: { labels, datasets } as ChartData,
    options: stackOptions(filters.metric === 'requests' ? '请求数' : 'Token'),
  }
}

export interface NamedValue {
  key: string
  label: string
  value: number
  meta?: Record<string, number | string>
}

/** 横向 bar 图（用户分布 / 客户端 / 模型分布）。 */
export function horizontalChart(
  items: NamedValue[],
  options?: { axisWidthPx?: number },
): TrendChartData {
  const labels = items.map((item) => item.label)
  const data = items.map((item) => item.value)
  const chartOptions: ChartOptions = {
    indexAxis: 'y',
    plugins: {
      legend: { display: false },
      tooltip: {
        callbacks: {
          label: (context) => ` ${fmtCompact(context.parsed.x)}`,
        },
      },
    },
    scales: {
      x: {
        beginAtZero: true,
        ticks: { callback: (value) => fmtAxis(Number(value)) },
      },
      y: {
        grid: { display: false },
        ticks: { autoSkip: false, font: { size: 10 } },
        ...(options?.axisWidthPx
          ? {
              afterFit: (scale: { width: number }) =>
                void (scale.width = options.axisWidthPx as number),
            }
          : {}),
      },
    },
  } as ChartOptions
  return {
    data: {
      labels,
      datasets: [{ label: '用量', data, backgroundColor: COLORS[0], borderRadius: 3 }],
    } as ChartData,
    options: chartOptions,
  }
}

export function userDistribution(
  stats: StatsPayload | undefined,
  filters: DashboardFilters,
  tokenMode: 'total' | 'inputOutput' = 'total',
): NamedValue[] {
  const users = new Set(visibleUsers(stats, filters))
  const totals = new Map<string, UsageRow>()
  for (const [date, perUser] of Object.entries(stats?.daily ?? {})) {
    if (!dateInRange(date, filters)) continue
    for (const [userKey, row] of Object.entries(perUser)) {
      if (users.size > 0 && !users.has(userKey)) continue
      let bucket = totals.get(userKey)
      if (!bucket) {
        bucket = emptyUsage()
        totals.set(userKey, bucket)
      }
      addUsage(bucket, row)
    }
  }
  return [...totals.entries()]
    .map(([key, row]) => ({
      key,
      label: userLabel(stats, key),
      value:
        filters.metric === 'requests'
          ? row.requests
          : tokenMode === 'inputOutput'
            ? row.inputTokens + row.outputTokens
            : totalTokens(row),
      meta: { requests: row.requests, tokens: totalTokens(row) },
    }))
    .filter((item) => item.value > 0)
    .sort((a, b) => b.value - a.value)
}

export function userLabel(stats: StatsPayload | undefined, key: string): string {
  return stats?.users?.[key]?.name ?? (key.length > 12 ? `${key.slice(0, 8)}****` : key)
}

/** 客户端聚合（按请求数 / Token 排序）。 */
export function clientDistribution(
  stats: StatsPayload | undefined,
  filters: DashboardFilters,
): NamedValue[] {
  const users = new Set(visibleUsers(stats, filters))
  const totals = new Map<string, ModelUsageRow>()
  for (const [date, perUser] of Object.entries(stats?.dailyClients ?? {})) {
    if (!dateInRange(date, filters)) continue
    for (const [userKey, perClient] of Object.entries(perUser)) {
      if (users.size > 0 && !users.has(userKey)) continue
      for (const [client, row] of Object.entries(perClient)) {
        const bucket = totals.get(client) ?? { requests: 0, inputTokens: 0, outputTokens: 0 }
        bucket.requests += row.requests
        bucket.inputTokens += row.inputTokens
        bucket.outputTokens += row.outputTokens
        totals.set(client, bucket)
      }
    }
  }
  return [...totals.entries()]
    .map(([key, row]) => ({
      key,
      label: clientLabel(key),
      value: filters.metric === 'requests' ? row.requests : row.inputTokens + row.outputTokens,
      meta: { requests: row.requests },
    }))
    .filter((item) => item.value > 0)
    .sort((a, b) => b.value - a.value)
}

export type ModelDimension = 'model' | 'client' | 'modelProfile'

/** 模型 / 客户端 / 模型×方案 维度分布（不含缓存，旧版口径）。 */
export function modelDistribution(
  stats: StatsPayload | undefined,
  filters: DashboardFilters,
  dimension: ModelDimension,
): NamedValue[] {
  const users = new Set(visibleUsers(stats, filters))
  const profileNames = new Map(
    (stats?.profiles ?? []).map((profile) => [profile.suffix, profile.name]),
  )
  const totals = new Map<string, ModelUsageRow>()
  const bump = (key: string, row: ModelUsageRow): void => {
    const bucket = totals.get(key) ?? { requests: 0, inputTokens: 0, outputTokens: 0 }
    bucket.requests += row.requests
    bucket.inputTokens += row.inputTokens
    bucket.outputTokens += row.outputTokens
    totals.set(key, bucket)
  }
  if (dimension === 'client') {
    for (const [date, perUser] of Object.entries(stats?.dailyClients ?? {})) {
      if (!dateInRange(date, filters)) continue
      for (const [userKey, perClient] of Object.entries(perUser)) {
        if (users.size > 0 && !users.has(userKey)) continue
        for (const [client, row] of Object.entries(perClient)) bump(clientLabel(client), row)
      }
    }
  } else if (dimension === 'modelProfile') {
    let any = false
    for (const [suffix, perDate] of Object.entries(stats?.profileDailyModels ?? {})) {
      for (const [date, perModel] of Object.entries(perDate)) {
        if (!dateInRange(date, filters)) continue
        for (const [model, row] of Object.entries(perModel)) {
          if (filters.profile !== 'all' && suffix !== filters.profile) continue
          any = true
          bump(`${profileNames.get(suffix) ?? suffix} · ${model}`, row)
        }
      }
    }
    if (!any) return modelDistribution(stats, filters, 'model')
  } else {
    for (const [date, perUser] of Object.entries(stats?.dailyModels ?? {})) {
      if (!dateInRange(date, filters)) continue
      for (const [userKey, perModel] of Object.entries(perUser)) {
        if (users.size > 0 && !users.has(userKey)) continue
        for (const [model, row] of Object.entries(perModel)) bump(model, row)
      }
    }
  }
  return [...totals.entries()]
    .map(([label, row]) => ({
      key: label,
      label,
      value: filters.metric === 'requests' ? row.requests : row.inputTokens + row.outputTokens,
      meta: { requests: row.requests },
    }))
    .filter((item) => item.value > 0)
    .sort((a, b) => b.value - a.value)
}

/** 15 分钟粒度 24h 序列（兼容旧版半小时/整点历史键与 per-user 嵌套）。 */
export function hourSeries(
  stats: StatsPayload | undefined,
  filters: DashboardFilters,
): { labels: string[]; rows: UsageRow[] } {
  const date = filters.start || filters.end || todayBJ()
  const hours = (stats?.hourly?.[date] ?? {}) as Record<string, unknown>
  const users = new Set(visibleUsers(stats, filters))
  // 当天有 :15/:45 键就是新 15 分钟数据；只有 :30 或整点键的是旧半小时数据。
  const legacy = stats?.bucketMinutes === 15 ? false : legacyHalfHourDay(hours)
  const rows = QUARTER_HOUR_LABELS.map((label) => {
    if (!legacy) {
      const direct = hours[label]
      if (direct !== undefined) return sumNestedUsage(direct, users)
      // 混合数据里若还有更早的整点键，仍按 4 槽摊开。
      const hourly = hours[label.slice(0, 2)]
      if (hourly !== undefined) return scaleUsage(sumNestedUsage(hourly, users), 0.25)
      return emptyUsage()
    }
    const minute = Number(label.slice(3))
    const half = hours[`${label.slice(0, 2)}:${minute < 30 ? '00' : '30'}`]
    if (half !== undefined) return scaleUsage(sumNestedUsage(half, users), 0.5)
    const hourly = hours[label.slice(0, 2)]
    if (hourly !== undefined) return scaleUsage(sumNestedUsage(hourly, users), 0.25)
    return emptyUsage()
  })
  return { labels: QUARTER_HOUR_LABELS, rows }
}

/** 摊平任意层级的 usage 嵌套（date→slot→userKey→UsageRow 或聚合行）。 */
export function sumNestedUsage(value: unknown, users: Set<string>): UsageRow {
  const acc = emptyUsage()
  if (!value || typeof value !== 'object') return acc
  const record = value as Record<string, unknown>
  if (typeof record.inputTokens === 'number' || typeof record.requests === 'number') {
    addUsage(acc, record as unknown as UsageRow)
    return acc
  }
  for (const [key, child] of Object.entries(record)) {
    if (users.size > 0 && /^[a-zA-Z0-9_-]{8,}$/.test(key) && !users.has(key)) continue
    addUsage(acc, sumNestedUsage(child, users))
  }
  return acc
}

/** 取某个模型在 15 分钟槽的用量，兼容旧版半小时/整点键。 */
function hourModelRow(
  hours: Record<string, Record<string, ModelUsageRow>>,
  label: string,
  model: string,
  legacy: boolean,
): ModelUsageRow | undefined {
  if (!legacy) {
    const direct = hours[label]?.[model]
    if (direct) return direct
    const hourly = hours[label.slice(0, 2)]?.[model]
    return hourly ? scaleModelUsage(hourly, 0.25) : undefined
  }
  const minute = Number(label.slice(3))
  const half = hours[`${label.slice(0, 2)}:${minute < 30 ? '00' : '30'}`]?.[model]
  if (half) {
    return scaleModelUsage(half, 0.5)
  }
  const hourly = hours[label.slice(0, 2)]?.[model]
  if (hourly) return scaleModelUsage(hourly, 0.25)
  return undefined
}

function scaleModelUsage(row: ModelUsageRow, factor: number): ModelUsageRow {
  return {
    ...row,
    requests: row.requests * factor,
    inputTokens: row.inputTokens * factor,
    outputTokens: row.outputTokens * factor,
  }
}

/** 旧版半小时/整点数据：没有 :15/:45 键，但有 :30 或整点键。 */
function legacyHalfHourDay(hours: Record<string, unknown>): boolean {
  const keys = Object.keys(hours)
  const hasQuarter = keys.some((key) => key.endsWith(':15') || key.endsWith(':45'))
  const hasHalfHour = keys.some((key) => key.endsWith(':30'))
  const hasHourly = keys.some((key) => /^\d{2}$/.test(key))
  return !hasQuarter && (hasHalfHour || hasHourly)
}

/** 24h 模型 Top6 + 其他（今日 hourModels）。 */
export function hourModelSeries(
  stats: StatsPayload | undefined,
  filters: DashboardFilters,
): TrendChartData | null {
  const date = filters.start || filters.end || todayBJ()
  const hours = (stats?.hourlyModels?.[date] ?? {}) as Record<string, Record<string, ModelUsageRow>>
  const legacy = stats?.bucketMinutes === 15 ? false : legacyHalfHourDay(hours)
  const totals: Record<string, number> = {}
  for (const perModel of Object.values(hours)) {
    for (const [model, row] of Object.entries(perModel)) {
      const value =
        filters.metric === 'requests' ? row.requests : row.inputTokens + row.outputTokens
      totals[model] = (totals[model] ?? 0) + value
    }
  }
  const models = Object.entries(totals)
    .sort((a, b) => b[1] - a[1])
    .map(([model]) => model)
  if (models.length === 0) return null
  const top = models.slice(0, 6)
  const labels = QUARTER_HOUR_LABELS
  const datasets: {
    label: string
    data: number[]
    borderColor: string
    backgroundColor: string
    tension: number
    pointRadius: number
    borderWidth: number
    fill: boolean
    borderDash?: number[]
  }[] = top.map((model, index) => {
    const data = labels.map((label) => {
      const row = hourModelRow(hours, label, model, legacy)
      if (!row) return 0
      return filters.metric === 'requests' ? row.requests : row.inputTokens + row.outputTokens
    })
    return {
      label: model,
      data,
      borderColor: COLORS[index % COLORS.length],
      backgroundColor: COLORS[index % COLORS.length],
      tension: 0.28,
      pointRadius: 0,
      borderWidth: 2,
      fill: false,
    }
  })
  if (models.length > 6) {
    const rest = models.slice(6)
    datasets.push({
      label: '其他',
      data: labels.map((label) =>
        rest.reduce((sum, model) => {
          const row = hours[label]?.[model]
          if (!row) return sum
          return (
            sum +
            (filters.metric === 'requests' ? row.requests : row.inputTokens + row.outputTokens)
          )
        }, 0),
      ),
      borderColor: '#92928c',
      backgroundColor: '#92928c',
      borderDash: [4, 4],
      tension: 0.28,
      pointRadius: 0,
      borderWidth: 1.5,
      fill: false,
    })
  }
  return {
    data: { labels, datasets } as ChartData,
    options: {
      plugins: {
        legend: {
          display: true,
          position: 'bottom',
          labels: { boxWidth: 10, padding: 8, font: { size: 10 } },
        },
      },
      scales: {
        x: { grid: { display: false }, ticks: { maxTicksLimit: 12 } },
        y: {
          beginAtZero: true,
          ticks: { callback: (value) => fmtAxis(Number(value)) },
        },
      },
    } as ChartOptions,
  }
}

/** 方案请求情况（堆叠 bar，最近 30 桶）。 */
export function profileSeries(
  stats: StatsPayload | undefined,
  filters: DashboardFilters,
): TrendChartData {
  const period = filters.period
  const keysSet = new Set<string>()
  const perProfile = new Map<string, Map<string, UsageRow>>()
  for (const [suffix, perDate] of Object.entries(stats?.profileDaily ?? {})) {
    if (filters.profile !== 'all' && suffix !== filters.profile) continue
    for (const [date, row] of Object.entries(perDate)) {
      if (!dateInRange(date, filters)) continue
      const bucket = periodKey(date, period)
      keysSet.add(bucket)
      const bucketMap = perProfile.get(suffix) ?? new Map<string, UsageRow>()
      const acc = bucketMap.get(bucket) ?? emptyUsage()
      addUsage(acc, row)
      bucketMap.set(bucket, acc)
      perProfile.set(suffix, bucketMap)
    }
  }
  const keys = [...keysSet].sort().slice(-30)
  const names = new Map((stats?.profiles ?? []).map((profile) => [profile.suffix, profile.name]))
  const datasets = [...perProfile.entries()].map(([suffix, bucketMap], index) => ({
    label: names.get(suffix) ?? suffix,
    data: keys.map((key) => rowValue(bucketMap.get(key) ?? emptyUsage(), filters.metric)),
    backgroundColor: COLORS[index % COLORS.length],
    borderRadius: 2,
  }))
  return {
    data: { labels: keys.map((key) => periodLabel(key, period)), datasets } as ChartData,
    options: stackOptions(filters.metric === 'requests' ? '请求数' : 'Token'),
  }
}

export interface SummaryCards {
  todayUsage: number
  todayRequests: number
  totalUsage: number
  totalRequests: number
  todayErrors: number
  egress: { upBytes: number; downBytes: number }
  activeUsers: number
}

export function summaryCards(
  stats: StatsPayload | undefined,
  filters: DashboardFilters,
): SummaryCards {
  const users = new Set(visibleUsers(stats, filters))
  const today = todayBJ()
  const total = emptyUsage()
  const todayRow = emptyUsage()
  const active = new Set<string>()
  for (const [date, perUser] of Object.entries(stats?.daily ?? {})) {
    if (!dateInRange(date, filters)) continue
    for (const [userKey, row] of Object.entries(perUser)) {
      if (users.size > 0 && !users.has(userKey)) continue
      addUsage(total, row)
      if (row.requests > 0) active.add(userKey)
      if (date === today) addUsage(todayRow, row)
    }
  }
  const todayErrors = (stats?.errors ?? []).filter(
    (row) => String(row.time ?? '').slice(0, 10) === today,
  ).length
  return {
    todayUsage: totalTokens(todayRow),
    todayRequests: todayRow.requests,
    totalUsage: totalTokens(total),
    totalRequests: total.requests,
    todayErrors,
    egress: {
      upBytes: Number(stats?.egress?.upBytes ?? 0),
      downBytes: Number(stats?.egress?.downBytes ?? 0),
    },
    activeUsers: active.size,
  }
}

/** 用户总览行（用户用量工作区）。 */
export interface UserAggregate {
  key: string
  name: string
  usage: UsageRow
  today: UsageRow
  lastActive: string
  quota: Record<
    string,
    {
      pct: number
      used: number
      limit: number
      remaining: number
      rate?: number | null
      bonus?: number
    }
  >
}

export function userAggregates(
  stats: StatsPayload | undefined,
  filters: DashboardFilters,
): UserAggregate[] {
  const visible = visibleUsers(stats, filters)
  const matrix = stats?.userQuotaMatrix?.matrix ?? {}
  const profileProtocol = new Map(
    (stats?.profiles ?? []).map((profile) => [profile.suffix, profile.protocol] as const),
  )
  const matrixKeys = Object.keys(matrix).filter((key) => {
    const cells = Object.entries(matrix[key] ?? {}).filter(([, cell]) => cell.limit > 0)
    if (cells.length === 0) return false
    if (filters.protocol !== 'all') {
      return cells.some(([suffix]) => profileProtocol.get(suffix) === filters.protocol)
    }
    return true
  })
  const keys = [...new Set([...(visible.length > 0 ? visible : userKeyList(stats)), ...matrixKeys])].filter(
    (key) => filters.user === 'all' || key === filters.user,
  )
  const today = todayBJ()
  return keys.map((key) => {
    const usage = emptyUsage()
    const todayUsage = emptyUsage()
    for (const [date, perUser] of Object.entries(stats?.daily ?? {})) {
      const row = perUser[key]
      if (!row || !dateInRange(date, filters)) continue
      addUsage(usage, row)
      if (date === today) addUsage(todayUsage, row)
    }
    return {
      key,
      name: userLabel(stats, key),
      usage,
      today: todayUsage,
      lastActive: String(stats?.users?.[key]?.lastActive ?? ''),
      quota: stats?.userQuotaMatrix?.matrix?.[key] ?? {},
    }
  })
}

export interface ProfileAggregate {
  suffix: string
  name: string
  protocol?: string
  billingType?: string
  isDefault: boolean
  members: number
  usage: UsageRow
}

export function profileAggregates(
  stats: StatsPayload | undefined,
  filters: DashboardFilters,
): ProfileAggregate[] {
  const summaries = stats?.profiles ?? stats?.profileSummaries ?? []
  const usageMap = new Map<string, UsageRow>()
  for (const [suffix, perDate] of Object.entries(stats?.profileDaily ?? {})) {
    const acc = emptyUsage()
    for (const [date, row] of Object.entries(perDate)) {
      if (!dateInRange(date, filters)) continue
      addUsage(acc, row)
    }
    usageMap.set(suffix, acc)
  }
  return summaries.map((profile) => ({
    suffix: profile.suffix,
    name: profile.name,
    protocol: profile.protocol,
    billingType: profile.billingType,
    isDefault: Boolean(profile.isDefault),
    members: profile.memberCount ?? 0,
    usage: usageMap.get(profile.suffix) ?? emptyUsage(),
  }))
}

/** 明细记录行（按日 + 用户摊平）。 */
export interface DetailRow {
  date: string
  userKey: string
  user: string
  usage: UsageRow
  total: number
}

export function detailRows(
  stats: StatsPayload | undefined,
  filters: DashboardFilters,
): DetailRow[] {
  const users = new Set(visibleUsers(stats, filters))
  const rows: DetailRow[] = []
  for (const [date, perUser] of Object.entries(stats?.daily ?? {})) {
    if (!dateInRange(date, filters)) continue
    for (const [userKey, usage] of Object.entries(perUser)) {
      if (users.size > 0 && !users.has(userKey)) continue
      if (usage.requests <= 0) continue
      rows.push({
        date,
        userKey,
        user: userLabel(stats, userKey),
        usage,
        total: filters.metric === 'requests' ? usage.requests : totalTokens(usage),
      })
    }
  }
  return rows.sort((a, b) => b.date.localeCompare(a.date) || b.total - a.total)
}

export function chartTitleSuffix(filters: DashboardFilters): string {
  return `${filters.metric === 'requests' ? '请求数' : 'Token'} · ${periodLabel('', filters.period) === '' ? '' : ''}`
}
