import { describe, expect, it } from 'vitest'

import { defaultFilters, userDistribution } from '../helpers'

const stats = {
  users: {
    u1: { name: '甲' },
    u2: { name: '乙' },
  },
  daily: {
    '2026-12-01': {
      u1: { requests: 9, inputTokens: 900, outputTokens: 90 },
    },
    '2026-12-02': {
      u1: {
        requests: 1,
        inputTokens: 10,
        outputTokens: 5,
        cacheReadTokens: 100,
        cacheCreationTokens: 20,
      },
      u2: { requests: 2, inputTokens: 20, outputTokens: 10 },
    },
  },
} as never

const today = { ...defaultFilters(), start: '2026-12-02', end: '2026-12-02' }

describe('userDistribution 统计对齐', () => {
  it('严格按筛选日期聚合，不累计窗口外数据', () => {
    const rows = userDistribution(stats, today, 'inputOutput')
    expect(rows.map((row) => row.key)).toEqual(['u2', 'u1'])
    expect(rows.find((row) => row.key === 'u1')?.value).toBe(15)
  })

  it('默认 Input + Output 口径，不含缓存', () => {
    const rows = userDistribution(stats, today, 'inputOutput')
    expect(rows.find((row) => row.key === 'u1')?.value).toBe(15)
    expect(rows.find((row) => row.key === 'u1')?.meta?.tokens).toBe(135)
  })

  it('可切换含缓存总 Token 口径', () => {
    const rows = userDistribution(stats, today, 'total')
    expect(rows.find((row) => row.key === 'u1')?.value).toBe(135)
  })
})
