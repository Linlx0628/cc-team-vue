/**
 * 北京时间（UTC+8）与统计分桶工具。
 *
 * 全站口径：所有日期、周期、24 小时桶都按北京时间；周起点周一；周期为闭区间。
 * 不依赖浏览器时区（服务器返回值可能是 UTC ISO，也可能是北京日期字符串）。
 */

export const BJ_OFFSET_MS = 8 * 3_600_000
const DAY_MS = 86_400_000

function pad(n: number): string {
  return String(n).padStart(2, '0')
}

/** 一个 UTC 时间戳对应的北京日期 YYYY-MM-DD。 */
export function bjDateStr(iso: string | number | Date | null | undefined): string {
  if (iso == null || iso === '') return ''
  const t = iso instanceof Date ? iso.getTime() : new Date(iso).getTime()
  if (!Number.isFinite(t)) return ''
  return new Date(t + BJ_OFFSET_MS).toISOString().slice(0, 10)
}

/** 北京时间的今天 YYYY-MM-DD。 */
export function todayBJ(): string {
  return bjDateStr(Date.now())
}

/** MM-DD HH:mm（图表 / 告警表用短格式）。 */
export function bjClock(iso: string | number | Date | null | undefined): string {
  if (iso == null || iso === '') return '-'
  const t = iso instanceof Date ? iso.getTime() : new Date(iso).getTime()
  if (!Number.isFinite(t)) return '-'
  const d = new Date(t + BJ_OFFSET_MS)
  return `${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`
}

/** 完整北京时间：YYYY-MM-DD HH:mm:ss。 */
export function fmtBJ(iso: string | number | Date | null | undefined): string {
  if (iso == null || iso === '') return '-'
  const t = iso instanceof Date ? iso.getTime() : new Date(iso).getTime()
  if (!Number.isFinite(t)) return '-'
  const d = new Date(t + BJ_OFFSET_MS)
  return `${d.toISOString().slice(0, 10)} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}`
}

/** 相对时间：刚刚 / N 分钟前 / N 小时前 / N 天前。 */
export function ago(iso: string | number | Date | null | undefined): string {
  if (iso == null || iso === '') return '-'
  const t = iso instanceof Date ? iso.getTime() : new Date(iso).getTime()
  if (!Number.isFinite(t)) return '-'
  const diff = Date.now() - t
  if (diff < 60_000) return '刚刚'
  const minutes = Math.floor(diff / 60_000)
  if (minutes < 60) return `${minutes} 分钟前`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours} 小时前`
  return `${Math.floor(hours / 24)} 天前`
}

/** 北京日期字符串加减天数（纯字符串计算，避免时区漂移）。 */
export function addDays(date: string, delta: number): string {
  const t = Date.parse(`${date}T00:00:00Z`) + delta * DAY_MS
  return new Date(t).toISOString().slice(0, 10)
}

/** 生成 [start, end] 区间的北京日期数组（含两端）。 */
export function dateRange(start: string, end: string): string[] {
  const out: string[] = []
  if (!start || !end) return out
  let cursor = start
  const guard = 4000
  for (let i = 0; i < guard && cursor <= end; i += 1) {
    out.push(cursor)
    cursor = addDays(cursor, 1)
  }
  return out
}

/** 周起点（周一）的北京日期。传入 YYYY-MM-DD 或 ISO 时间均可。 */
export function weekStart(input: string): string {
  const date = input.length >= 10 ? input : bjDateStr(input)
  const t = Date.parse(`${date}T00:00:00Z`)
  const weekday = new Date(t).getUTCDay() || 7
  return new Date(t - (weekday - 1) * DAY_MS).toISOString().slice(0, 10)
}

export type Period = 'day' | 'week' | 'month' | 'year'

export const PERIOD_LABELS: Record<Period, string> = {
  day: '按日',
  week: '按周',
  month: '按月',
  year: '按年',
}

export const PERIOD_UNIT: Record<Period, string> = {
  day: '天',
  week: '周',
  month: '个月',
  year: '年',
}

/** 日期 → 周期 key：日=YYYY-MM-DD，周=周一日期，月=YYYY-MM，年=YYYY。 */
export function periodKey(date: string, period: Period): string {
  if (period === 'week') return weekStart(date)
  if (period === 'month') return date.slice(0, 7)
  if (period === 'year') return date.slice(0, 4)
  return date
}

/** 周期 key → 图表标签：日=MM-DD，周=MM-DD 周，月=YYYY-MM，年=YYYY 年。 */
export function periodLabel(key: string, period: Period): string {
  if (period === 'day') return key.slice(5)
  if (period === 'week') return `${key.slice(5)} 周`
  if (period === 'month') return key
  return `${key} 年`
}

/** 周期 key → 覆盖的日期区间（闭区间），用于明细下钻请求。 */
export function periodRange(key: string, period: Period): { start: string; end: string } {
  if (period === 'week') return { start: key, end: addDays(key, 6) }
  if (period === 'month') return { start: `${key}-01`, end: `${key}-31` }
  if (period === 'year') return { start: `${key}-01-01`, end: `${key}-12-31` }
  return { start: key, end: key }
}

/** 当前周期窗口（北京时间的今天所在周期），用于「近 N 个桶」提示与取数下界。 */
export function currentPeriodStart(period: Period): string {
  const today = todayBJ()
  return periodKey(today, period)
}

export const QUARTER_HOUR_LABELS: string[] = Array.from({ length: 96 }, (_, i) => {
  const h = Math.floor(i / 4)
  const m = (i % 4) * 15
  return `${pad(h)}:${pad(m)}`
})

/** @deprecated 旧名，现为 15 分钟粒度；请用 QUARTER_HOUR_LABELS。 */
export const HALF_HOUR_LABELS = QUARTER_HOUR_LABELS

export function quarterHourLabels(): string[] {
  return QUARTER_HOUR_LABELS
}

/** @deprecated 旧名；请用 quarterHourLabels()。 */
export function halfHourLabels(): string[] {
  return QUARTER_HOUR_LABELS
}

/**
 * 15 分钟 bucket key → 槽位下标（0..95）。
 * 接受严格 "HH:00" / "HH:15" / "HH:30" / "HH:45"；非法 key 返回 null。
 */
export function quarterHourSlot(key: string): number | null {
  if (typeof key !== 'string' || key.length !== 5 || key[2] !== ':') return null
  const hour = Number(key.slice(0, 2))
  const minute = Number(key.slice(3))
  if (!Number.isInteger(hour) || hour < 0 || hour > 23) return null
  if (!Number.isInteger(minute) || minute < 0 || minute > 59 || minute % 15 !== 0) return null
  return hour * 4 + minute / 15
}

/** @deprecated 旧名；请用 quarterHourSlot()。 */
export function halfHourSlot(key: string): number | null {
  return quarterHourSlot(key)
}

export interface HalfHourSlot<T> {
  index: number
  value: T
  weight: number
}

/**
 * 把 { "HH:00"|"HH:15"|"HH:30"|"HH:45"|"HH": T } 展开成 96 槽的有序数组。
 * 旧版兼容：只有某小时的精确桶都不存在时，才把 "HH" 整点键按 0.25 权重
 * 摊到四个 15 分钟槽（更早的历史数据只有整点）。
 */
export function quarterHourSlots<T>(hours: Record<string, T> | null | undefined): HalfHourSlot<T>[] {
  if (!hours) return []
  const slots = new Map<number, HalfHourSlot<T>>()
  for (const [key, value] of Object.entries(hours)) {
    const index = quarterHourSlot(key)
    if (index != null) slots.set(index, { index, value, weight: 1 })
  }
  for (const [key, value] of Object.entries(hours)) {
    if (!/^\d{2}$/.test(key)) continue
    const hour = Number(key)
    if (hour > 23) continue
    const first = hour * 4
    const any = [0, 1, 2, 3].some((offset) => slots.has(first + offset))
    if (any) continue
    for (let offset = 0; offset < 4; offset += 1) {
      slots.set(first + offset, { index: first + offset, value, weight: 0.25 })
    }
  }
  return [...slots.values()].sort((a, b) => a.index - b.index)
}

/** @deprecated 旧名；请用 quarterHourSlots()。 */
export function halfHourSlots<T>(hours: Record<string, T> | null | undefined): HalfHourSlot<T>[] {
  return quarterHourSlots(hours)
}

/** 最近 N 个北京日期（含今天，升序），热力图 / 趋势补零用。 */
export function recentDays(count: number, end = todayBJ()): string[] {
  return Array.from({ length: count }, (_, i) => addDays(end, i - count + 1))
}

/** 北京时间的当前分钟数（0-1439），峰谷判断用。 */
export function bjMinuteOfDay(date = new Date()): number {
  const d = new Date(date.getTime() + BJ_OFFSET_MS)
  return d.getUTCHours() * 60 + d.getUTCMinutes()
}

/** "HH:mm" 解析为分钟数。 */
export function parseClock(value: string): number | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(value.trim())
  if (!m) return null
  const h = Number(m[1])
  const min = Number(m[2])
  if (h > 23 || min > 59) return null
  return h * 60 + min
}

/** 判断当前北京时间是否落在峰时段（支持跨午夜，start > end）。 */
export function inPeakWindow(
  peakHours: { start: string; end: string } | null | undefined,
  now = new Date(),
): boolean {
  if (!peakHours?.start || !peakHours?.end) return false
  const start = parseClock(peakHours.start)
  const end = parseClock(peakHours.end)
  if (start == null || end == null || start === end) return false
  const cur = bjMinuteOfDay(now)
  return start < end ? cur >= start && cur < end : cur >= start || cur < end
}
