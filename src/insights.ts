import type { FarmComparison } from './comparisons'
import type { RegionalTrendPoint } from './regional'

export const COVER_CHANGE_THRESHOLD = 5
export const RAIN_CHANGE_THRESHOLD = 10
export const MIN_SUPPORTING_FARMS = 2

export type InsightTone = 'positive' | 'warning' | 'neutral' | 'insufficient'
export type InsightScope = 'regional' | 'farm'
export type InsightKind =
  | 'cover-improved'
  | 'cover-declined'
  | 'cover-stable'
  | 'rain-increased'
  | 'rain-decreased'
  | 'rain-stable'
  | 'farm-improvements'
  | 'farm-attention'
  | 'insufficient'

export type RegionalInsight = {
  kind: InsightKind
  tone: InsightTone
  scope: InsightScope
  farmCount: number
  periodCount: number
  change?: number
  names?: string[]
  periodLabels?: [string, string]
  messageKey: string
}

type Pair = [RegionalTrendPoint, RegionalTrendPoint]

const latestComparablePair = (
  points: RegionalTrendPoint[],
  value: 'cover' | 'rain'
): Pair | null => {
  for (let i = points.length - 1; i > 0; i--) {
    const previous = points[i - 1]
    const current = points[i]
    const previousValue = value === 'cover' ? previous.cover : previous.rain
    const currentValue = value === 'cover' ? current.cover : current.rain
    const previousFarms =
      value === 'cover' ? previous.coverFarms : previous.rainFarms
    const currentFarms =
      value === 'cover' ? current.coverFarms : current.rainFarms
    if (
      previousValue != null &&
      currentValue != null &&
      previousFarms >= MIN_SUPPORTING_FARMS &&
      currentFarms >= MIN_SUPPORTING_FARMS &&
      (value !== 'rain' || previousValue > 0)
    )
      return [previous, current]
  }
  return null
}

export function generateRegionalInsights(
  regionalPoints: RegionalTrendPoint[],
  comparisons: FarmComparison[]
): RegionalInsight[] {
  const out: RegionalInsight[] = []
  const coverPair = latestComparablePair(regionalPoints, 'cover')
  if (coverPair) {
    const [previous, current] = coverPair
    const change = current.cover! - previous.cover!
    const farmCount = Math.min(previous.coverFarms, current.coverFarms)
    if (change >= COVER_CHANGE_THRESHOLD) {
      out.push({
        kind: 'cover-improved',
        tone: 'positive',
        scope: 'regional',
        farmCount,
        periodCount: 2,
        change,
        periodLabels: [previous.label, current.label],
        messageKey: 'insight.coverImproved',
      })
    } else if (change <= -COVER_CHANGE_THRESHOLD) {
      out.push({
        kind: 'cover-declined',
        tone: 'warning',
        scope: 'regional',
        farmCount,
        periodCount: 2,
        change: Math.abs(change),
        periodLabels: [previous.label, current.label],
        messageKey: 'insight.coverDeclined',
      })
    } else {
      out.push({
        kind: 'cover-stable',
        tone: 'neutral',
        scope: 'regional',
        farmCount,
        periodCount: 2,
        change,
        periodLabels: [previous.label, current.label],
        messageKey: 'insight.coverStable',
      })
    }
  }

  const rainPair = latestComparablePair(regionalPoints, 'rain')
  if (rainPair) {
    const [previous, current] = rainPair
    const change = ((current.rain! - previous.rain!) / previous.rain!) * 100
    const farmCount = Math.min(previous.rainFarms, current.rainFarms)
    if (change >= RAIN_CHANGE_THRESHOLD) {
      out.push({
        kind: 'rain-increased',
        tone: 'positive',
        scope: 'regional',
        farmCount,
        periodCount: 2,
        change: Math.abs(change),
        periodLabels: [previous.label, current.label],
        messageKey: 'insight.rainIncreased',
      })
    } else if (change <= -RAIN_CHANGE_THRESHOLD) {
      out.push({
        kind: 'rain-decreased',
        tone: 'warning',
        scope: 'regional',
        farmCount,
        periodCount: 2,
        change: Math.abs(change),
        periodLabels: [previous.label, current.label],
        messageKey: 'insight.rainDecreased',
      })
    } else {
      out.push({
        kind: 'rain-stable',
        tone: 'neutral',
        scope: 'regional',
        farmCount,
        periodCount: 2,
        change,
        periodLabels: [previous.label, current.label],
        messageKey: 'insight.rainStable',
      })
    }
  }

  const improvements = comparisons.filter(
    (row) => row.status === 'improved' && row.coverChange != null
  )
  if (improvements.length) {
    out.push({
      kind: 'farm-improvements',
      tone: 'positive',
      scope: 'farm',
      farmCount: improvements.length,
      periodCount: 2,
      change: Math.max(...improvements.map((row) => row.coverChange!)),
      names: improvements.map((row) => row.name),
      messageKey: 'insight.farmImprovements',
    })
  }

  const attention = comparisons
    .filter((row) => row.status === 'declined' && row.coverChange != null)
    .sort((a, b) => (a.coverChange ?? 0) - (b.coverChange ?? 0))
  if (attention.length) {
    out.push({
      kind: 'farm-attention',
      tone: 'warning',
      scope: 'farm',
      farmCount: attention.length,
      periodCount: 2,
      change: Math.min(...attention.map((row) => row.coverChange!)),
      names: attention.map((row) => row.name),
      messageKey: 'insight.farmAttention',
    })
  }

  if (!coverPair && !rainPair) {
    out.push({
      kind: 'insufficient',
      tone: 'insufficient',
      scope: 'regional',
      farmCount: regionalPoints.reduce(
        (max, point) => Math.max(max, point.coverFarms, point.rainFarms),
        0
      ),
      periodCount: regionalPoints.length,
      messageKey: 'insight.insufficient',
    })
  }

  return out
}
