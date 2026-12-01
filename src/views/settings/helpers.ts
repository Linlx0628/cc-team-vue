import type { Protocol } from '@/api/types'

export const PROTOCOL_LABELS: Record<Protocol, string> = {
  anthropic: 'Anthropic',
  responses: 'OpenAI',
}

export function protocolLabel(protocol: Protocol | undefined): string {
  return protocol === 'responses' ? 'OpenAI · Responses' : 'Anthropic · Messages'
}

export const BILLING_LABELS: Record<string, string> = {
  coding_plan: '编程套餐',
  token_plan: 'Token 套餐',
  on_demand: '按量付费',
}

export function billingLabel(value: string | undefined): string {
  if (!value) return '未设置'
  return BILLING_LABELS[value] ?? value
}

export const PERIOD_OPTIONS: { value: string; label: string }[] = [
  { value: 'day', label: '每日' },
  { value: 'week', label: '每周' },
  { value: 'month', label: '每月' },
  { value: 'total', label: '总量' },
]

export function periodLabel(value: string | undefined): string {
  return PERIOD_OPTIONS.find((item) => item.value === value)?.label ?? value ?? '—'
}

export interface SettingsNavItem {
  key: string
  label: string
  hint?: string
}

export const SETTINGS_NAV: SettingsNavItem[] = [
  { key: 'profiles', label: '方案配置', hint: '上游 / 模型 / 倍率 / 成员' },
  { key: 'quota-pools', label: '额度池', hint: '每日 Token 限额' },
  { key: 'point-budgets', label: '点数预算', hint: '点数与计费系数' },
  { key: 'schedule', label: '方案组调度', hint: '默认组 / 规则 / 手动覆盖' },
  { key: 'global-proxy', label: '全局代理', hint: '超时 / 限流 / 自动配额' },
  { key: 'review', label: '代码评审', hint: '仓库与模型' },
  { key: 'users', label: '用户管理', hint: '成员与虚拟 Key' },
  { key: 'notifications', label: '通知管理', hint: '站内通知' },
  { key: 'notifier', label: '通知设置', hint: 'Webhook / 邮件' },
  { key: 'upstream', label: '上游额度', hint: '余额巡检' },
  { key: 'data', label: '数据管理', hint: '导入 / 清理 / 备份' },
  { key: 'migration', label: '数据迁移', hint: '从旧版 Node 导入' },
  { key: 'audit', label: '操作日志', hint: '审计记录' },
  { key: 'diagnostics', label: '诊断工具', hint: '一键排障包' },
  { key: 'budget-alerts', label: '预算告警', hint: '月度预算 / 用量异常' },
  { key: 'review-quality', label: '评审质量', hint: '趋势 / 门禁' },
  { key: 'cost-attribution', label: '成本归因', hint: '项目 / 仓库 / 成员' },
  { key: 'cache-insights', label: '缓存洞察', hint: '命中率 / 回本' },
  { key: 'report-settings', label: '周报 / 月报', hint: '定时摘要' },
  { key: 'smart-routing', label: '智能路由', hint: '延迟 / 错误评分' },
  { key: 'quota-requests', label: '加量申请', hint: '成员申请处理' },
]

export function settingsNavLabel(key: string): string {
  return SETTINGS_NAV.find((item) => item.key === key)?.label ?? '设置'
}

export interface SettingsNavGroup {
  title: string
  items: SettingsNavItem[]
}

function navItems(keys: string[]): SettingsNavItem[] {
  return keys
    .map((key) => SETTINGS_NAV.find((item) => item.key === key))
    .filter((item): item is SettingsNavItem => Boolean(item))
}

export const NAV_GROUPS: SettingsNavGroup[] = [
  {
    title: '方案与额度',
    items: navItems(['profiles', 'quota-pools', 'point-budgets', 'schedule']),
  },
  {
    title: '成员与通知',
    items: navItems(['users', 'notifications', 'notifier', 'quota-requests']),
  },
  {
    title: '系统与运维',
    items: navItems(['global-proxy', 'upstream', 'review', 'data', 'migration', 'audit', 'diagnostics']),
  },
]
