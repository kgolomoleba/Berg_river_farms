import type { PeriodStats } from './stats'

export type ComparisonStatus =
  | 'improved'
  | 'declined'
  | 'unchanged'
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
        : coverChange >= 5
          ? 'improved'
          : coverChange <= -5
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
