import { describe, expect, it } from 'vitest'
import {
  historyRange,
  monthlyWeather,
  seasonPattern,
  HISTORY_YEARS,
} from '../history'

// Two years of readings on the 1st and 17th of each month.
const series = (ndviForMonth: (m: number) => number) =>
  [2024, 2025].flatMap((y) =>
    Array.from({ length: 12 }, (_, i) => i + 1).flatMap((m) =>
      ['01', '17'].map((d) => ({
        date: `${y}-${String(m).padStart(2, '0')}-${d}`,
        ndvi: ndviForMonth(m),
      }))
    )
  )

describe('seasonPattern', () => {
  it('reads a winter crop (green Jun–Sep, bare in summer)', () => {
    const p = seasonPattern(series((m) => (m >= 6 && m <= 9 ? 0.7 : 0.2)))
    expect(p?.season).toBe('winter')
    expect([6, 7, 8, 9]).toContain(p?.peakMonth)
  })
  it('reads a summer crop (vines in leaf Nov–Feb)', () => {
    const p = seasonPattern(
      series((m) => (m >= 11 || m <= 2 ? 0.6 : 0.25))
    )
    expect(p?.season).toBe('summer')
  })
  it('reads a Cape vineyard as summer even though it peaks in winter', () => {
    // Real Paarl readings: cover crops green up with the winter rain, but
    // the vines keep it green through summer, unlike harvested wheat.
    const real = [0.5, 0.48, 0.47, 0.5, 0.57, 0.64, 0.66, 0.64, 0.61, 0.57, 0.56, 0.52]
    const p = seasonPattern(series((m) => real[m - 1]))
    expect(p?.peakMonth).toBe(7)
    expect(p?.season).toBe('summer')
  })
  it('reads Swartland wheat as winter (real Moorreesburg readings)', () => {
    const real = [0.22, 0.22, 0.22, 0.24, 0.36, 0.72, 0.86, 0.84, 0.57, 0.34, 0.23, 0.21]
    expect(seasonPattern(series((m) => real[m - 1]))?.season).toBe('winter')
  })
  it('reads land that stays about as green all year', () => {
    const p = seasonPattern(series((m) => 0.5 + (m % 2) * 0.02))
    expect(p?.season).toBe('year')
  })
  it('gives no answer from too few months', () => {
    expect(
      seasonPattern([
        { date: '2025-01-01', ndvi: 0.5 },
        { date: '2025-02-01', ndvi: 0.6 },
      ])
    ).toBeNull()
  })
})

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
  it('keeps rainfall unavailable instead of turning missing readings into zero', () => {
    const out = monthlyWeather(
      ['2024-01-01', '2024-01-02'],
      [NaN, NaN],
      [20, 21]
    )
    expect(out).toHaveLength(1)
    expect(Number.isFinite(out[0].rain)).toBe(false)
  })
})
