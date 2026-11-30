/**
 * 成员页公共工具：Key 持久化、分区定义、热力图分档与展示辅助。
 *
 * 成员页是公共页面（/my-usage），不依赖管理员 cookie：虚拟 Key 存在 localStorage，
 * 也兼容旧入口 /my-usage?key=xxx 与 /usage/:vk（由路由转成 ?key=）。
 */

import { fmtBJ } from '@/utils/time'

export type MemberSection =
  | 'overview'
  | 'points'
  | 'rates'
  | 'analysis'
  | 'requests'
  | 'sessions'
  | 'leaderboard'
  | 'review'
  | 'notify'
  | 'agent'

export const MEMBER_SECTIONS: { key: MemberSection; label: string; hint: string }[] = [
  { key: 'overview', label: '概览', hint: '额度、点数与今日用量' },
  { key: 'points', label: '点数', hint: '点数预算、签到与兑换' },
  { key: 'rates', label: '价目', hint: '模型峰谷倍率与上下文' },
  { key: 'analysis', label: '用量分析', hint: '趋势与模型分布' },
  { key: 'requests', label: '请求明细', hint: '最近 90 天请求记录' },
  { key: 'sessions', label: '会话', hint: '会话质量与缓存表现' },
  { key: 'leaderboard', label: '排行榜', hint: '团队成员用量对比' },
  { key: 'review', label: '代码评审', hint: '代码评审运行与意见' },
  { key: 'notify', label: '通知', hint: '通知偏好与站内信' },
  { key: 'agent', label: '接入', hint: 'Claude Code / Codex 接入' },
]

export function memberSectionLabel(section: MemberSection): string {
  return MEMBER_SECTIONS.find((item) => item.key === section)?.label ?? '概览'
}

const STORAGE_KEY = 'cc-team-vk'

export function loadStoredKey(): string {
  try {
    return localStorage.getItem(STORAGE_KEY) ?? ''
  } catch {
    return ''
  }
}

export function storeKey(key: string): void {
  try {
    if (key) localStorage.setItem(STORAGE_KEY, key)
    else localStorage.removeItem(STORAGE_KEY)
  } catch {
    /* 隐私模式下忽略 */
  }
}

/** 热力图 5 档（GitHub 风格）：空档 + 四分位三档。 */
export const HEAT_TONES = ['#e9e9e3', '#cfe3d7', '#9dc4ab', '#5f9a7a', '#2f6e50'] as const

/** 依据活跃日数值计算分位阈值（排除 0）。 */
export function heatThresholds(values: number[]): [number, number, number] {
  const active = values.filter((value) => value > 0).sort((a, b) => a - b)
  if (active.length === 0) return [1, 2, 3]
  const pick = (ratio: number): number =>
    active[Math.min(active.length - 1, Math.floor(active.length * ratio))]
  return [pick(0.25), pick(0.5), pick(0.75)]
}

export function heatTone(value: number, thresholds: [number, number, number]): string {
  if (value <= 0) return HEAT_TONES[0]
  if (value <= thresholds[0]) return HEAT_TONES[1]
  if (value <= thresholds[1]) return HEAT_TONES[2]
  if (value <= thresholds[2]) return HEAT_TONES[3]
  return HEAT_TONES[4]
}

export function quotaPct(used: number, limit: number): number {
  if (!limit || limit <= 0) return 0
  return Math.max(0, Math.min(1000, (used / limit) * 100))
}

export function statusLabel(status?: string): string {
  const map: Record<string, string> = {
    good: '良好',
    warn: '留意',
    bad: '偏差',
    unknown: '未知',
  }
  return (status && map[status]) || status || '未知'
}

export function statusTone(status?: string): string {
  if (status === 'good' || status === 'ok' || status === 'success') return 'ok'
  if (status === 'warn' || status === 'warning' || status === 'partial') return 'warn'
  if (status === 'bad' || status === 'error' || status === 'failed') return 'bad'
  return 'plain'
}

/** 排行榜维度/窗口来自 types.ts 的常量，这里做一次容错包装。 */
export function leaderboardUnit(dimension: string): string {
  if (dimension === 'cacheRate') return '%'
  if (dimension === 'requests') return '次'
  return 'Token'
}

/** Token 统一展示：不足 100 万用千分位，随后 M / B。 */
export function fmtTokens(value: number | null | undefined): string {
  const n = Number(value ?? 0)
  if (!Number.isFinite(n)) return '—'
  const abs = Math.abs(n)
  if (abs >= 1_000_000_000) return `${(n / 1_000_000_000).toFixed(1)}B`
  if (abs >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`
  if (abs < 10) {
    return n.toLocaleString('en-US', { maximumFractionDigits: 1 })
  }
  return n.toLocaleString('en-US', { maximumFractionDigits: 0 })
}

/** 完整北京时间（到分钟），用于表格时间列。 */
export function fmtStamp(value: string | number | Date | null | undefined): string {
  const text = fmtBJ(value)
  return text === '-' ? '—' : text.slice(0, 16)
}

/** 缓存命中率维度展示为百分比。 */
export function leaderboardDisplay(dimension: string, value: number): string {
  return dimension === 'cacheRate' ? value.toFixed(1) + '%' : String(Math.round(value))
}

/** 成员页「用量分析」筛选条件（与 MyUsageView 的 query 参数联动）。 */
export interface AnalysisFilters {
  start: string
  end: string
  profile: string
  protocol: string
}
