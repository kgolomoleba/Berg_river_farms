import { describe, expect, it } from 'vitest'
import { historyRange, monthlyWeather, HISTORY_YEARS } from '../history'

describe('historyRange', () => {
  it('spans HISTORY_YEARS ending on the given date', () => {
    const r = historyRange(new Date('2026-12-01T00:00:00Z'))
    expect(r.end).toBe('2026-12-01')
    expect(r.start).toBe(`${2026 - HISTORY_YEARS}-12-01`)
  })
})

describe('monthlyWeather', () => {
  it('sums rain and averages daily highs per calendar month', () => {
    const dates = ['2024-01-30', '2024-01-31', '2024-02-01', '2024-02-02']
    const rain = [2, 3, 0, 10]
    const tmax = [30, 32, 20, 22]
    const out = monthlyWeather(dates, rain, tmax)
    expect(out).toEqual([
      { month: '2024-01', rain: 5, tmax: 31 },
      { month: '2024-02', rain: 10, tmax: 21 },
    ])
  })
  it('sorts months chronologically regardless of input order', () => {
    const dates = ['2024-03-01', '2024-01-01', '2024-02-01']
    const rain = [1, 2, 3]
    const tmax = [10, 20, 30]
    expect(monthlyWeather(dates, rain, tmax).map((m) => m.month)).toEqual([
      '2024-01',
      '2024-02',
      '2024-03',
    ])
  })
  it('ignores non-finite readings instead of poisoning the total', () => {
    const dates = ['2024-01-01', '2024-01-02']
    const rain = [5, NaN]
    const tmax = [NaN, 25]
    const out = monthlyWeather(dates, rain, tmax)
    expect(out).toEqual([{ month: '2024-01', rain: 5, tmax: 25 }])
  })
  it('returns an empty array for no data', () => {
    expect(monthlyWeather([], [], [])).toEqual([])
  })
})
