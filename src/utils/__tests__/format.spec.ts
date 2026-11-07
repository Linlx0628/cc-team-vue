import { describe, expect, it } from 'vitest'

import {
  clientLabel,
  displayWidth,
  fmtBytes,
  fmtCompact,
  fmtDuration,
  fmtNum,
  fmtPercent,
  fmtPoints,
  fmtRatio,
  ioTokens,
  maskAccount,
  maskKey,
  percentOf,
  quotaTone,
  totalTokens,
  truncateWidth,
} from '../format'

describe('format', () => {
  it('紧凑数字只到 M，与旧版 fmtTk 一致', () => {
    expect(fmtCompact(999)).toBe('999')
    expect(fmtCompact(1500)).toBe('1.5k')
    expect(fmtCompact(1234567)).toBe('1.2M')
    expect(fmtCompact(-1234)).toBe('-1.2k')
  })

  it('千分位与点数格式', () => {
    expect(fmtNum(1234567)).toBe('1,234,567')
    expect(fmtPoints(10)).toBe('10')
    expect(fmtPoints(12.345)).toBe('12.35')
  })

  it('百分比封顶 1000，比率转百分比', () => {
    expect(fmtPercent(42.34)).toBe('42.3%')
    expect(fmtPercent(1200)).toBe('1000.0%')
    expect(fmtRatio(0.8)).toBe('80.0%')
  })

  it('字节与耗时', () => {
    expect(fmtBytes(512)).toBe('512 B')
    expect(fmtBytes(1536)).toBe('1.5 KB')
    expect(fmtDuration(450)).toBe('450ms')
    expect(fmtDuration(2500)).toBe('2.5 秒')
    expect(fmtDuration(90_000)).toBe('1.5 分钟')
  })

  it('Token 汇总与 Key 掩码', () => {
    expect(ioTokens({ inputTokens: 10, outputTokens: 5, cacheReadTokens: 100 })).toBe(15)
    expect(
      totalTokens({ inputTokens: 10, outputTokens: 5, cacheCreationTokens: 3, cacheReadTokens: 2 }),
    ).toBe(20)
    expect(maskKey('cf0b2ff0ac004d58891d10f708bd3831')).toBe('cf0b2ff0****3831')
    expect(maskKey('short')).toBe('short')
    expect(maskAccount('jx-linxiao')).toBe('jx***ao')
  })

  it('客户端中文名与配额色调', () => {
    expect(clientLabel('claude-cli')).toBe('Claude Code')
    expect(clientLabel('unknown')).toBe('未识别')
    expect(clientLabel('')).toBe('未识别')
    expect(quotaTone(95)).toBe('bad')
    expect(quotaTone(80)).toBe('warn')
    expect(quotaTone(20)).toBe('ok')
  })

  it('占比与按显示宽度截断（汉字算 2）', () => {
    expect(percentOf(1, 4)).toBe(25)
    expect(percentOf(1, 0)).toBe(0)
    expect(displayWidth('模型abc')).toBe(7)
    expect(truncateWidth('模型模型模型', 6)).toBe('模型模…')
    expect(truncateWidth('abc', 10)).toBe('abc')
  })
})
