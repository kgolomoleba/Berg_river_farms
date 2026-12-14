import { describe, expect, it } from 'vitest'
import {
  buildFarmComparisons,
  needsAttention,
  strongestImprovement,
} from '../comparisons'
import type { PeriodStats } from '../stats'

const stats = (meanCover: number, totalRain: number): PeriodStats => ({
  meanNdvi: Number.NaN,
  peakNdvi: Number.NaN,
  meanCover,
  totalRain,
  rainDataDays: Number.isFinite(totalRain) ? 1 : 0,
  rainDays: 0,
  meanTmax: Number.NaN,
  hotDays: Number.NaN,
  frostDays: Number.NaN,
  longestDrySpell: Number.NaN,
  et0: 0,
  waterBalance: Number.NaN,
  days: 1,
})

describe('farm comparisons', () => {
  it('calculates season cover and rainfall differences', () => {
    const result = buildFarmComparisons([
      {
        farm: { id: 'a', name: 'A' },
        stats: [stats(40, 100), stats(52, 130)],
      },
    ])[0]
    expect(result.coverChange).toBe(12)
    expect(result.rainChangePct).toBe(30)
    expect(result.status).toBe('improved')
  })

  it('does not invent missing historical measurements', () => {
    const result = buildFarmComparisons([
      {
        farm: { id: 'a', name: 'A' },
        stats: [stats(Number.NaN, 100), stats(50, Number.NaN)],
      },
    ])[0]
    expect(result.previousCover).toBeNull()
    expect(result.coverChange).toBeNull()
    expect(result.status).toBe('unknown')
    expect(result.currentRain).toBeNull()
    expect(result.rainChangePct).toBeNull()
  })

  it('identifies the strongest improvement and farms needing attention', () => {
    const comparisons = buildFarmComparisons([
      { farm: { id: 'a', name: 'A' }, stats: [stats(40, 100), stats(52, 100)] },
      { farm: { id: 'b', name: 'B' }, stats: [stats(60, 100), stats(49, 100)] },
      { farm: { id: 'c', name: 'C' }, stats: [stats(50, 100), stats(53, 100)] },
    ])
    expect(strongestImprovement(comparisons)?.id).toBe('a')
    expect(needsAttention(comparisons).map((row) => row.id)).toEqual(['b'])
  })

  it('marks small cover changes as unchanged', () => {
    const result = buildFarmComparisons([
      { farm: { id: 'a', name: 'A' }, stats: [stats(50, 100), stats(54, 100)] },
    ])[0]
    expect(result.status).toBe('unchanged')
  })

  it('uses the same five-point boundary for improved and declined status', () => {
    const improved = buildFarmComparisons([
      { farm: { id: 'a', name: 'A' }, stats: [stats(50, 100), stats(55, 100)] },
    ])[0]
    const declined = buildFarmComparisons([
      { farm: { id: 'b', name: 'B' }, stats: [stats(50, 100), stats(45, 100)] },
    ])[0]
    expect(improved.status).toBe('improved')
    expect(declined.status).toBe('declined')
  })

  it('does not calculate a rainfall percentage from a zero previous total', () => {
    const result = buildFarmComparisons([
      { farm: { id: 'a', name: 'A' }, stats: [stats(50, 0), stats(52, 30)] },
    ])[0]
    expect(result.previousRain).toBe(0)
    expect(result.rainChangePct).toBeNull()
  })

  it('does not choose an unchanged farm as the strongest improvement', () => {
    const comparisons = buildFarmComparisons([
      { farm: { id: 'a', name: 'A' }, stats: [stats(50, 100), stats(53, 100)] },
      { farm: { id: 'b', name: 'B' }, stats: [stats(50, 100), stats(52, 100)] },
    ])
    expect(strongestImprovement(comparisons)).toBeNull()
  })

  it('does not report rainfall when reliable rainfall readings are missing', () => {
    const period = stats(50, 100)
    period.rainDataDays = 0
    const result = buildFarmComparisons([
      {
        farm: { id: 'a', name: 'A' },
        stats: [period, stats(52, 130)],
      },
    ])[0]
    expect(result.previousRain).toBeNull()
    expect(result.rainChangePct).toBeNull()
  })
})
