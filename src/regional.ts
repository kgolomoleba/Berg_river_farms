import type { MonthlyWeather } from './history'
import type { NdviPoint } from './api'
import { coverFromNdvi } from './stats'
import { COVER_CHANGE_THRESHOLD } from './comparisons'

export type RegionalView = 'monthly' | 'seasonal'
export type TrendStatus = 'improved' | 'declined' | 'unchanged' | 'unknown'

export type RegionalTrendPoint = {
  period: string
  label: string
  cover: number | null
  coverFarms: number
  rain: number | null
  rainFarms: number
  status: TrendStatus
  rainMonths: number
}

type FarmSeries = {
  cover: NdviPoint[]
  monthly: MonthlyWeather[]
}

const mean = (values: number[]): number | null => {
  const valid = values.filter(Number.isFinite)
  return valid.length
    ? valid.reduce((sum, value) => sum + value, 0) / valid.length
    : null
}

const monthlySeason = (month: string, lang: 'en-ZA' | 'af-ZA' = 'en-ZA') => {
  const [year, m] = month.split('-').map(Number)
  const winter = lang === 'af-ZA' ? 'Winter' : 'Winter'
  const summer = lang === 'af-ZA' ? 'Somer' : 'Summer'
  if (m >= 5 && m <= 10) return { key: `${year}-winter`, label: `${winter} ${year}` }
  if (m >= 11) return { key: `${year}-${year + 1}-summer`, label: `${summer} ${year}/${String(year + 1).slice(-2)}` }
  return { key: `${year - 1}-${year}-summer`, label: `${summer} ${year - 1}/${String(year).slice(-2)}` }
}

function coverByMonth(series: FarmSeries): Map<string, number[]> {
  const out = new Map<string, number[]>()
  series.cover.forEach((point) => {
    const month = point.date.slice(0, 7)
    if (!Number.isFinite(point.ndvi)) return
    const values = out.get(month) ?? []
    values.push(coverFromNdvi(point.ndvi))
    out.set(month, values)
  })
  return out
}

export function buildRegionalTrends(
  histories: FarmSeries[],
  view: RegionalView = 'monthly',
  locale = 'en-ZA'
): RegionalTrendPoint[] {
  const periods = new Map<
    string,
    { label: string; cover: number[]; rain: number[]; rainMonths: number[] }
  >()

  histories.forEach((series) => {
    const farmCover = coverByMonth(series)
    const farmRain = new Map(
      series.monthly
        .filter((month) => Number.isFinite(month.rain))
        .map((month) => [month.month, month.rain])
    )

    if (view === 'monthly') {
      farmCover.forEach((values, month) => {
        const value = mean(values)
        if (value == null) return
        const period = periods.get(month) ?? {
          label: month,
          cover: [],
          rain: [],
          rainMonths: [],
        }
        period.cover.push(value)
        periods.set(month, period)
      })
      farmRain.forEach((value, month) => {
        const period = periods.get(month) ?? {
          label: month,
          cover: [],
          rain: [],
          rainMonths: [],
        }
        period.rain.push(value)
        period.rainMonths.push(1)
        periods.set(month, period)
      })
    } else {
      const seasonalCover = new Map<string, number[]>()
      farmCover.forEach((values, month) => {
        const value = mean(values)
        if (value == null) return
        const season = monthlySeason(month, locale === 'af-ZA' ? 'af-ZA' : 'en-ZA')
        const group = seasonalCover.get(season.key) ?? []
        group.push(value)
        seasonalCover.set(season.key, group)
      })
      seasonalCover.forEach((values, key) => {
        const month = [...farmCover.keys()].find(
          (candidate) => monthlySeason(candidate, locale === 'af-ZA' ? 'af-ZA' : 'en-ZA').key === key
        )
        if (!month) return
        const value = mean(values)
        if (value == null) return
        const season = monthlySeason(month, locale === 'af-ZA' ? 'af-ZA' : 'en-ZA')
        const period = periods.get(key) ?? {
          label: season.label,
          cover: [],
          rain: [],
          rainMonths: [],
        }
        period.cover.push(value)
        periods.set(key, period)
      })

      const seasonalRain = new Map<string, { total: number; months: number }>()
      farmRain.forEach((value, month) => {
        const season = monthlySeason(month, locale === 'af-ZA' ? 'af-ZA' : 'en-ZA')
        const group = seasonalRain.get(season.key) ?? { total: 0, months: 0 }
        group.total += value
        group.months++
        seasonalRain.set(season.key, group)
      })
      seasonalRain.forEach((value, key) => {
        if (value.months < 4) return
        const month = [...farmRain.keys()].find(
          (candidate) => monthlySeason(candidate, locale === 'af-ZA' ? 'af-ZA' : 'en-ZA').key === key
        )
        if (!month) return
        const season = monthlySeason(month, locale === 'af-ZA' ? 'af-ZA' : 'en-ZA')
        const period = periods.get(key) ?? {
          label: season.label,
          cover: [],
          rain: [],
          rainMonths: [],
        }
        period.rain.push(value.total)
        period.rainMonths.push(value.months)
        periods.set(key, period)
      })
    }
  })

  const sorted = [...periods.entries()].sort(([a], [b]) => (a < b ? -1 : 1))
  let previousCover: number | null = null
  return sorted.map(([period, values]) => {
    const cover = mean(values.cover)
    const rain = mean(values.rain)
    const change =
      cover != null && previousCover != null ? cover - previousCover : null
    const status: TrendStatus =
      change == null
        ? 'unknown'
        : change >= COVER_CHANGE_THRESHOLD
          ? 'improved'
          : change <= -COVER_CHANGE_THRESHOLD
            ? 'declined'
            : 'unchanged'
    if (cover != null) previousCover = cover
    return {
      period,
      label: view === 'monthly'
        ? monthlyLabel(period, locale)
        : values && periods ? valuesLabel(period, values.label) : values.label,
      cover,
      coverFarms: values.cover.length,
      rain,
      rainFarms: values.rain.length,
      status,
      rainMonths: values.rainMonths.length
        ? Math.max(...values.rainMonths)
        : 0,
    }
  })
}

function monthlyLabel(period: string, locale = 'en-ZA'): string {
  const [year, month] = period.split('-')
  const date = new Date(Number(year), Number(month) - 1, 1)
  return date.toLocaleDateString(locale, {
    month: 'short',
    year: '2-digit',
    timeZone: 'UTC',
  })
}

function valuesLabel(_period: string, label: string): string {
  return label
}

export function regionalPlainSummary(
  points: RegionalTrendPoint[]
): { coverChange: number | null; rainChange: number | null } {
  const cover = points.filter((point) => point.cover != null)
  const rain = points.filter((point) => point.rain != null)
  const firstCover = cover[0]?.cover ?? null
  const lastCover = cover[cover.length - 1]?.cover ?? null
  const firstRain = rain[0]?.rain ?? null
  const lastRain = rain[rain.length - 1]?.rain ?? null
  return {
    coverChange:
      firstCover != null && lastCover != null ? lastCover - firstCover : null,
    rainChange:
      firstRain != null && lastRain != null && firstRain > 0
        ? ((lastRain - firstRain) / firstRain) * 100
        : null,
  }
}
