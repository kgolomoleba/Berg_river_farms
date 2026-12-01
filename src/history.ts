/**
 * A farm's longer-term history: green cover and rainfall over the last few
 * years, instead of just the two periods being compared. Used for the
 * "History" tab and included automatically when printing/sharing a report.
 */
import { fetchNdvi, fetchWeather, type NdviArea, type NdviPoint } from './api'

export const HISTORY_YEARS = 3

export type MonthlyWeather = { month: string; rain: number; tmax: number }

export type FarmHistory = {
  start: string
  end: string
  cover: NdviPoint[]
  monthly: MonthlyWeather[]
}

/** The last HISTORY_YEARS, ending today (both as plain ISO dates, UTC). */
export function historyRange(now = new Date()): { start: string; end: string } {
  const end = new Date(now)
  const start = new Date(end)
  start.setUTCFullYear(start.getUTCFullYear() - HISTORY_YEARS)
  const iso = (d: Date) => d.toISOString().slice(0, 10)
  return { start: iso(start), end: iso(end) }
}

/** Daily rain summed, and daily highs averaged, by calendar month ("2024-05"). */
export function monthlyWeather(
  dates: string[],
  rain: number[],
  tmax: number[]
): MonthlyWeather[] {
  const byMonth = new Map<string, { rain: number; tmaxSum: number; tmaxN: number }>()
  dates.forEach((d, i) => {
    const month = d.slice(0, 7)
    const e = byMonth.get(month) ?? { rain: 0, tmaxSum: 0, tmaxN: 0 }
    if (Number.isFinite(rain[i])) e.rain += rain[i]
    if (Number.isFinite(tmax[i])) {
      e.tmaxSum += tmax[i]
      e.tmaxN++
    }
    byMonth.set(month, e)
  })
  return [...byMonth.entries()]
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([month, e]) => ({
      month,
      rain: e.rain,
      tmax: e.tmaxN ? e.tmaxSum / e.tmaxN : NaN,
    }))
}

export async function fetchFarmHistory(
  lat: number,
  lon: number,
  area: NdviArea
): Promise<FarmHistory> {
  const { start, end } = historyRange()
  const [cover, weather] = await Promise.all([
    fetchNdvi(lat, lon, start, end, area),
    fetchWeather(lat, lon, start, end),
  ])
  return {
    start,
    end,
    cover,
    monthly: monthlyWeather(weather.dates, weather.rain, weather.tmax),
  }
}
