import type { PeriodStats } from './stats'

export const COVER_CHANGE_THRESHOLD = 5
export const MIN_REGIONAL_COMPARISON_FARMS = 2

export type ComparisonStatus =
  | 'improved'
  | 'declined'
  | 'unchanged'
  | 'unknown'

export type FarmPerformanceStatus =
  | 'above'
  | 'around'
  | 'below'
  | 'unknown'

export type FarmComparison = {
  id: string
  name: string
  hasData: boolean
  previousCover: number | null
  currentCover: number | null
  coverChange: number | null
  previousRain: number | null
  currentRain: number | null
  rainChangePct: number | null
  status: ComparisonStatus
  error?: string
}

export type ComparisonRow = {
  farm: { id: string; name: string }
  stats?: [PeriodStats, PeriodStats]
  error?: string
}

export type FarmIntelligence = {
  id: string
  name: string
  rank: number | null
  status: FarmPerformanceStatus
  currentCover: number | null
  regionalCover: number | null
  coverDifference: number | null
  currentRain: number | null
  regionalRain: number | null
  rainDifference: number | null
  trend: ComparisonStatus
  coverChange: number | null
}

export type FarmIntelligenceSummary = {
  regionalCover: number | null
  regionalRain: number | null
  farms: FarmIntelligence[]
}

export function buildFarmComparisons(rows: ComparisonRow[]): FarmComparison[] {
  return rows.map(({ farm, stats, error }) => {
    const previousCover =
      stats && Number.isFinite(stats[0].meanCover) ? stats[0].meanCover : null
    const currentCover =
      stats && Number.isFinite(stats[1].meanCover) ? stats[1].meanCover : null
    const reliableRain = (period: PeriodStats) =>
      Number.isFinite(period.totalRain) &&
      (period.rainDataDays != null
        ? period.rainDataDays > 0
        : period.days > 0)
    const previousRain =
      stats && reliableRain(stats[0]) ? stats[0].totalRain : null
    const currentRain =
      stats && reliableRain(stats[1]) ? stats[1].totalRain : null
    const coverChange =
      previousCover != null && currentCover != null
        ? currentCover - previousCover
        : null
    const rainChangePct =
      previousRain != null &&
      previousRain > 0 &&
      currentRain != null
        ? ((currentRain - previousRain) / previousRain) * 100
        : null

    const status: ComparisonStatus =
      coverChange == null
        ? 'unknown'
        : coverChange >= COVER_CHANGE_THRESHOLD
          ? 'improved'
          : coverChange <= -COVER_CHANGE_THRESHOLD
            ? 'declined'
            : 'unchanged'

    return {
      id: farm.id,
      name: farm.name,
      hasData: !!stats,
      previousCover,
      currentCover,
      coverChange,
      previousRain,
      currentRain,
      rainChangePct,
      status,
      error,
    }
  })
}

export function strongestImprovement(
  comparisons: FarmComparison[]
): FarmComparison | null {
  const withChange = comparisons.filter(
    (row): row is FarmComparison & { coverChange: number } =>
      row.status === 'improved' && row.coverChange != null
  )
  return withChange.reduce<FarmComparison | null>(
    (best, row) =>
      !best || row.coverChange > (best.coverChange ?? -Infinity) ? row : best,
    null
  )
}

export function needsAttention(
  comparisons: FarmComparison[]
): FarmComparison[] {
  return comparisons
    .filter((row) => row.status === 'declined')
    .sort((a, b) => (a.coverChange ?? 0) - (b.coverChange ?? 0))
}

export function buildFarmIntelligence(
  comparisons: FarmComparison[]
): FarmIntelligenceSummary {
  const mean = (values: number[]): number | null =>
    values.length
      ? values.reduce((sum, value) => sum + value, 0) / values.length
      : null

  const coverValues = comparisons
    .map((row) => row.currentCover)
    .filter((value): value is number => value != null)
  const rainValues = comparisons
    .map((row) => row.currentRain)
    .filter((value): value is number => value != null)
  const regionalCover =
    coverValues.length >= MIN_REGIONAL_COMPARISON_FARMS
      ? mean(coverValues)
      : null
  const regionalRain =
    rainValues.length >= MIN_REGIONAL_COMPARISON_FARMS
      ? mean(rainValues)
      : null

  const ranked = comparisons
    .filter((row) => row.currentCover != null)
    .sort((a, b) => (b.currentCover ?? -Infinity) - (a.currentCover ?? -Infinity))

  const rankedIds = new Set(ranked.map((row) => row.id))
  const farms = ranked.map((row, index) => {
    const coverDifference =
      row.currentCover != null && regionalCover != null
        ? row.currentCover - regionalCover
        : null
    const status: FarmPerformanceStatus =
      coverDifference == null
        ? 'unknown'
        : coverDifference >= COVER_CHANGE_THRESHOLD
          ? 'above'
          : coverDifference <= -COVER_CHANGE_THRESHOLD
            ? 'below'
            : 'around'

    return {
      id: row.id,
      name: row.name,
      rank: regionalCover != null ? index + 1 : null,
      status,
      currentCover: row.currentCover,
      regionalCover,
      coverDifference,
      currentRain: row.currentRain,
      regionalRain,
      rainDifference:
        row.currentRain != null && regionalRain != null
          ? row.currentRain - regionalRain
          : null,
      trend: row.status,
      coverChange: row.coverChange,
    }
  })

  comparisons
    .filter((row) => !rankedIds.has(row.id))
    .forEach((row) => {
      farms.push({
        id: row.id,
        name: row.name,
        rank: null,
        status: 'unknown',
        currentCover: null,
        regionalCover,
        coverDifference: null,
        currentRain: row.currentRain,
        regionalRain,
        rainDifference:
          row.currentRain != null && regionalRain != null
            ? row.currentRain - regionalRain
            : null,
        trend: row.status,
        coverChange: row.coverChange,
      })
    })

  return { regionalCover, regionalRain, farms }
}
