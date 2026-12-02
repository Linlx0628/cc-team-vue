import { describe, expect, it } from 'vitest'

import { defaultFilters, hourSeries } from '../helpers'

const filters = { ...defaultFilters(), start: '2026-12-02', end: '2026-12-02' }

function stats(hourly: Record<string, unknown>, bucketMinutes?: number) {
  return { hourly: { '2026-12-02': hourly }, bucketMinutes } as never
}

describe('hourSeries 15 分钟兼容', () => {
  it('新 15 分钟键不缩放', () => {
    const { rows } = hourSeries(
      stats({
        '00:00': { requests: 10, inputTokens: 100, outputTokens: 50 },
        '00:15': { requests: 20, inputTokens: 200, outputTokens: 100 },
      }),
      filters,
    )
    expect(rows[0].requests).toBe(10)
    expect(rows[1].requests).toBe(20)
    expect(rows[2].requests).toBe(0)
  })

  it('旧半小时键各拆两格、权重 0.5', () => {
    const { rows } = hourSeries(
      stats({
        '00:00': { requests: 10, inputTokens: 100, outputTokens: 0 },
        '00:30': { requests: 20, inputTokens: 200, outputTokens: 0 },
      }),
      filters,
    )
    expect(rows.slice(0, 4).map((row) => row.requests)).toEqual([5, 5, 10, 10])
  })

  it('后端声明 15 分钟桶时，即使只有 :00/:30 也不缩放', () => {
    const { rows } = hourSeries(
      stats(
        {
          '00:00': { requests: 10, inputTokens: 100, outputTokens: 0 },
          '00:30': { requests: 20, inputTokens: 200, outputTokens: 0 },
        },
        15,
      ),
      filters,
    )
    expect(rows[0].requests).toBe(10)
    expect(rows[2].requests).toBe(20)
  })

  it('更早的整点键拆四格、权重 0.25', () => {
    const { rows } = hourSeries(
      stats({ '09': { requests: 100, inputTokens: 400, outputTokens: 0 } }),
      filters,
    )
    expect(rows.slice(36, 40).map((row) => row.requests)).toEqual([25, 25, 25, 25])
  })
})
