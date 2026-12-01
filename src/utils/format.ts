/**
 * 数字 / 文本格式化工具。
 *
 * 口径与旧版 public/assets/ui.js 保持一致：
 * - 千分位用 zh-CN 本地化；
 * - 紧凑数字只到 M（1e6），不做 B/T，避免与旧版图表轴标签不一致；
 * - 点数保留 2 位小数（整数不带小数点），成本 2 位小数，百分比 1 位小数且不封顶。
 */

export interface TokenCounts {
  inputTokens?: number
  outputTokens?: number
  cacheCreationTokens?: number
  cacheReadTokens?: number
  requests?: number
}

export function num(value: unknown): number {
  const n = Number(value)
  return Number.isFinite(n) ? n : 0
}

/** 千分位整数（与旧版 toLocaleString('zh-CN') 一致）。 */
export function fmtNum(value: unknown): string {
  return num(value).toLocaleString('zh-CN')
}

/** 紧凑数字：1234 → 1.2k，1_234_567 → 1.2M（与旧版 fmtTk 一致）。 */
export function fmtCompact(value: unknown): string {
  const n = num(value)
  if (Math.abs(n) >= 1e6) return `${(n / 1e6).toFixed(1)}M`
  if (Math.abs(n) >= 1e3) return `${(n / 1e3).toFixed(1)}k`
  return String(Math.round(n))
}

/** 图表轴专用：整数也带上短格式，负数保留符号。 */
export function fmtAxis(value: number | string): string {
  return fmtCompact(value)
}

/** 点数：保留最多 2 位小数，整数不显示小数点。 */
export function fmtPoints(value: unknown): string {
  const v = Math.round(num(value) * 100) / 100
  return Number.isInteger(v) ? String(v) : v.toFixed(2)
}

/** 字节容量：B / KB / MB / GB（1024 进制）。 */
export function fmtBytes(value: unknown): string {
  let n = num(value)
  if (n < 1024) return `${Math.round(n)} B`
  const units = ['KB', 'MB', 'GB', 'TB']
  let i = -1
  do {
    n /= 1024
    i += 1
  } while (n >= 1024 && i < units.length - 1)
  return `${n.toFixed(n >= 100 ? 0 : 1)} ${units[i]}`
}

/** 百分比：默认 1 位小数，不封顶（配额可能因倍率超过 100%，旧版最多显示 1000）。 */
export function fmtPercent(value: unknown, digits = 1): string {
  const n = num(value)
  const capped = Math.min(1000, Math.max(0, n))
  return `${Number(capped.toFixed(1)).toFixed(digits)}%`
}

/** 比率（0.1234）转百分比。 */
export function fmtRatio(value: unknown, digits = 1): string {
  return `${(num(value) * 100).toFixed(digits)}%`
}

/** 倍率：0.8 → "0.8×"，1 → "1×"（点数/配额倍率统一按倍数展示，不用百分数）。 */
export function fmtMultiplier(value: unknown, digits = 2): string {
  const n = num(value)
  return `${parseFloat(n.toFixed(digits))}×`
}

/** 成本：美元，默认 2 位小数（旧版等值成本页用 2 位，明细可用 4 位）。 */
export function fmtUSD(value: unknown, digits = 2): string {
  return `$${num(value).toFixed(digits)}`
}

/** 毫秒 → 人类可读时长（秒 / 分 / 时）。 */
export function fmtDuration(ms: unknown): string {
  const n = num(ms)
  if (n < 1000) return `${Math.round(n)}ms`
  if (n < 60_000) return `${(n / 1000).toFixed(n < 10_000 ? 1 : 0)} 秒`
  if (n < 3_600_000) return `${(n / 60_000).toFixed(1)} 分钟`
  return `${(n / 3_600_000).toFixed(1)} 小时`
}

/** 输入 + 输出 Token（不含缓存），旧版 ioTokens。 */
export function ioTokens(row: TokenCounts | null | undefined): number {
  if (!row) return 0
  return num(row.inputTokens) + num(row.outputTokens)
}

/** 总 Token（输入 + 输出 + 缓存写入 + 缓存命中），旧版 totalTokens。 */
export function totalTokens(row: TokenCounts | null | undefined): number {
  if (!row) return 0
  return (
    num(row.inputTokens) +
    num(row.outputTokens) +
    num(row.cacheCreationTokens) +
    num(row.cacheReadTokens)
  )
}

/** 真实 Key 掩码：前 8 位 + **** + 后 4 位（长度不足 12 原样返回）。 */
export function maskKey(key: string | null | undefined): string {
  const value = String(key ?? '')
  if (value.length <= 12) return value
  return `${value.slice(0, 8)}****${value.slice(-4)}`
}

/** 账号 / 用户名掩码（成员页旧版同样只展示掩码 Key）。 */
export function maskAccount(value: string | null | undefined): string {
  const v = String(value ?? '')
  if (v.length <= 4) return v
  return `${v.slice(0, 2)}***${v.slice(-2)}`
}

/** 客户端标识 → 中文名。未知客户端原样显示“未识别”，保持旧版口径。 */
export const CLIENT_LABELS: Record<string, string> = {
  unknown: '未识别',
  'claude-cli': 'Claude Code',
  'claude-code': 'Claude Code',
  codex_cli_rs: 'Codex CLI',
  'codex-tui': 'Codex TUI',
  'codex-tui2': 'Codex TUI',
  codex_vscode: 'Codex VSCode',
  codex_exec: 'Codex Exec',
  codex_sdk_ts: 'Codex SDK',
  'codex-sdk': 'Codex SDK',
  'codex-app-server': 'Codex App',
  codex_app_server: 'Codex App',
  'open-code-review': '代码评审',
  'cc-team': 'CC Team',
}

export function clientLabel(client: string | null | undefined): string {
  const key = String(client ?? '')
  return CLIENT_LABELS[key] ?? (key || '未识别')
}

export type Tone = 'ok' | 'warn' | 'bad' | 'muted'

/** 配额百分比 → 色调：>90 红，>70 橙，其余绿（与旧版 quotaBar 一致）。 */
export function quotaTone(pct: number): 'ok' | 'warn' | 'bad' {
  if (pct > 90) return 'bad'
  if (pct > 70) return 'warn'
  return 'ok'
}

export function quotaColor(pct: number): string {
  const tone = quotaTone(pct)
  return tone === 'bad' ? 'var(--red)' : tone === 'warn' ? 'var(--orange)' : 'var(--green)'
}

/** 占比（0-100 整数），分母为 0 时返回 0。 */
export function percentOf(part: number, total: number): number {
  if (!total) return 0
  return Math.min(100, Math.max(0, Math.round((part / total) * 100)))
}

/** 文本截断（按显示宽度，汉字算 2）。 */
export function truncateWidth(value: string, budget: number): string {
  let width = 0
  let out = ''
  for (const ch of value) {
    const w = /[\u2e80-\u9fff]/.test(ch) ? 2 : 1
    if (width + w > budget) break
    out += ch
    width += w
  }
  return width < displayWidth(value) ? `${out}…` : out
}

export function displayWidth(value: string): number {
  let width = 0
  for (const ch of value) width += /[\u2e80-\u9fff]/.test(ch) ? 2 : 1
  return width
}

/** 状态文案（成员 / 方案 / 运行）。 */
export function boolLabel(value: boolean | null | undefined, on = '启用', off = '禁用'): string {
  return value ? on : off
}
