import { describe, expect, it } from 'vitest'

import {
  QUARTER_HOUR_LABELS,
  addDays,
  bjClock,
  dateRange,
  quarterHourSlot,
  quarterHourSlots,
  inPeakWindow,
  parseClock,
  periodKey,
  periodLabel,
  periodRange,
  weekStart,
} from '../time'

describe('time（北京时间口径）', () => {
  it('UTC ISO 转北京时间显示', () => {
    expect(bjClock('2026-11-07T00:30:00Z')).toBe('11-07 08:30')
  })

  it('日期加减与周起点（周一）', () => {
    expect(addDays('2026-11-07', 3)).toBe('2026-11-10')
    expect(addDays('2026-11-07', -1)).toBe('2026-11-06')
    expect(weekStart('2026-11-07')).toBe('2026-11-02')
    expect(weekStart('2026-11-02')).toBe('2026-11-02')
    expect(dateRange('2026-11-01', '2026-11-03')).toEqual([
      '2026-11-01',
      '2026-11-02',
      '2026-11-03',
    ])
  })

  it('周期 key / 标签 / 区间', () => {
    expect(periodKey('2026-11-07', 'day')).toBe('2026-11-07')
    expect(periodKey('2026-11-07', 'week')).toBe('2026-11-02')
    expect(periodKey('2026-11-07', 'month')).toBe('2026-11')
    expect(periodKey('2026-11-07', 'year')).toBe('2026')
    expect(periodLabel('2026-11-07', 'day')).toBe('11-07')
    expect(periodLabel('2026-11-07', 'week')).toBe('11-07 周')
    expect(periodLabel('2026-11', 'month')).toBe('2026-11')
    expect(periodLabel('2026', 'year')).toBe('2026 年')
    expect(periodRange('2026-11-02', 'week')).toEqual({ start: '2026-11-02', end: '2026-11-08' })
    expect(periodRange('2026-11-07', 'day')).toEqual({ start: '2026-11-07', end: '2026-11-07' })
  })

  it('15 分钟桶：严格 HH:00 / HH:15 / HH:30 / HH:45，旧整点键按 0.25 摊开', () => {
    expect(QUARTER_HOUR_LABELS).toHaveLength(96)
    expect(QUARTER_HOUR_LABELS[0]).toBe('00:00')
    expect(QUARTER_HOUR_LABELS[95]).toBe('23:45')
    expect(quarterHourSlot('14:30')).toBe(58)
    expect(quarterHourSlot('14:15')).toBe(57)
    expect(quarterHourSlot('14:00')).toBe(56)
    expect(quarterHourSlot('14')).toBeNull()
    expect(quarterHourSlot('14:20')).toBeNull()

    const expanded = quarterHourSlots<{ requests: number }>({ '09': { requests: 2 } })
    expect(expanded).toHaveLength(4)
    expect(expanded[0]).toMatchObject({ index: 36, weight: 0.25 })
    expect(expanded[3]).toMatchObject({ index: 39, weight: 0.25 })

    const precise = quarterHourSlots({ '09:00': 1, '09:30': 2 })
    expect(precise).toHaveLength(2)
    expect(precise.every((slot) => slot.weight === 1)).toBe(true)

    const mixed = quarterHourSlots({ '10:00': 5, '10': 99 })
    expect(mixed).toHaveLength(1)
    expect(mixed[0].value).toBe(5)
  })

  it('峰谷时段判断支持跨午夜', () => {
    expect(parseClock('14:00')).toBe(840)
    expect(parseClock('9:05')).toBe(545)
    expect(parseClock('24:00')).toBeNull()
    const at = (iso: string) => new Date(iso)
    expect(inPeakWindow({ start: '09:00', end: '18:00' }, at('2026-11-07T02:00:00Z'))).toBe(true)
    expect(inPeakWindow({ start: '09:00', end: '18:00' }, at('2026-11-07T12:00:00Z'))).toBe(false)
    expect(inPeakWindow({ start: '22:00', end: '02:00' }, at('2026-11-07T15:00:00Z'))).toBe(true)
    expect(inPeakWindow({ start: '22:00', end: '02:00' }, at('2026-11-06T18:00:00Z'))).toBe(false)
  })
})
