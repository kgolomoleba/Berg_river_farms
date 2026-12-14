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
  const byMonth = new Map<
    string,
    { rain: number; rainN: number; tmaxSum: number; tmaxN: number }
  >()
  dates.forEach((d, i) => {
    const month = d.slice(0, 7)
    const e =
      byMonth.get(month) ?? { rain: 0, rainN: 0, tmaxSum: 0, tmaxN: 0 }
    if (Number.isFinite(rain[i])) {
      e.rain += rain[i]
      e.rainN++
    }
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
      rain: e.rainN ? e.rain : NaN,
      tmax: e.tmaxN ? e.tmaxSum / e.tmaxN : NaN,
    }))
}

export type SeasonPattern = {
  season: 'winter' | 'summer' | 'year'
  /** Mean NDVI per calendar month, Jan..Dec (NaN where no readings). */
  byMonth: number[]
  /** 1..12 */
  peakMonth: number
  /** Greenest month minus brownest month (NDVI). */
  swing: number
}

const WINTER = [6, 7, 8, 9] // Jun–Sep: wheat, canola, oats at their greenest
const SUMMER = [12, 1, 2] // Dec–Feb: harvested grain land is bare by now
/** Below this yearly swing in NDVI, the land stays about as green all year. */
const FLAT = 0.08
/**
 * Still this green in mid-summer means a perennial crop in leaf (vines,
 * orchards), not harvested grain land. Checked against real readings:
 * Swartland wheat near Moorreesburg drops to ~0.22 in summer; a Paarl
 * vineyard stays ~0.50.
 */
const GREEN_IN_SUMMER = 0.4

/**
 * Which season a farm grows in, read from its satellite greenness over the
 * years instead of from the crop census. In the Cape's winter-rainfall
 * climate almost everything is greenest in winter -- vineyards too, from
 * cover crops and weeds between the rows -- so the tell is summer: grain
 * land is bare after the harvest, vines and orchards are still in leaf.
 * Pasture and evergreen crops barely change. An estimate, not a crop name.
 */
export function seasonPattern(cover: NdviPoint[]): SeasonPattern | null {
  const sum = Array(12).fill(0)
  const n = Array(12).fill(0)
  for (const p of cover) {
    const m = Number(p.date.slice(5, 7)) - 1
    if (m < 0 || m > 11 || !Number.isFinite(p.ndvi)) continue
    sum[m] += p.ndvi
    n[m]++
  }
  const byMonth = sum.map((s, i) => (n[i] ? s / n[i] : NaN))
  const known = byMonth.filter(Number.isFinite)
  if (known.length < 8) return null
  const mean = (months: number[]) => {
    const v = months.map((m) => byMonth[m - 1]).filter(Number.isFinite)
    return v.length ? v.reduce((a, b) => a + b, 0) / v.length : NaN
  }
  let peakMonth = 1
  byMonth.forEach((v, i) => {
    if (v > (byMonth[peakMonth - 1] || -Infinity)) peakMonth = i + 1
  })
  const swing = Math.max(...known) - Math.min(...known)
  const summer = mean(SUMMER)
  const season =
    swing < FLAT
      ? 'year'
      : summer >= GREEN_IN_SUMMER || summer > mean(WINTER)
        ? 'summer'
        : 'winter'
  return { season, byMonth, peakMonth, swing }
}

/** Just the satellite part of the history (no weather): for the growing pattern. */
export function fetchCoverHistory(
  lat: number,
  lon: number,
  area: NdviArea
): Promise<NdviPoint[]> {
  const { start, end } = historyRange()
  return fetchNdvi(lat, lon, start, end, area)
}

export async function fetchFarmHistory(
  lat: number,
  lon: number,
  area: NdviArea
): Promise<FarmHistory> {
  const { start, end } = historyRange()
  const [cover, weather] = await Promise.all([
    fetchCoverHistory(lat, lon, area),
    fetchWeather(lat, lon, start, end),
  ])
  return {
    start,
    end,
    cover,
    monthly: monthlyWeather(weather.dates, weather.rain, weather.tmax),
  }
}
