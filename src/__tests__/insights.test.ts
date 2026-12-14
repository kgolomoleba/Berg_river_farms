import { describe, expect, it } from 'vitest'
import type { FarmComparison } from '../comparisons'
import { generateRegionalInsights } from '../insights'
import type { RegionalTrendPoint } from '../regional'

const point = (
  period: string,
  cover: number | null,
  rain: number | null,
  coverFarms = 2,
  rainFarms = 2
): RegionalTrendPoint => ({
  period,
  label: period,
  cover,
  coverFarms,
  rain,
  rainFarms,
  status: 'unknown',
  rainMonths: rain == null ? 0 : 1,
})

const comparison = (
  id: string,
  name: string,
  change: number | null,
  status: FarmComparison['status']
): FarmComparison => ({
  id,
  name,
  hasData: change != null,
  previousCover: change == null ? null : 50,
  currentCover: change == null ? null : 50 + change,
  coverChange: change,
  previousRain: 100,
  currentRain: 100,
  rainChangePct: 0,
  status,
})

describe('smart regional insights', () => {
  it('creates positive vegetation and rainfall observations', () => {
    const insights = generateRegionalInsights(
      [point('A', 40, 100), point('B', 47, 120)],
      [comparison('a', 'A Farm', 8, 'improved')]
    )
    expect(insights.map((insight) => insight.kind)).toEqual([
      'cover-improved',
      'rain-increased',
      'farm-improvements',
    ])
  })

  it('creates warning insights for regional and individual declines', () => {
    const insights = generateRegionalInsights(
      [point('A', 50, 120), point('B', 44, 100)],
      [comparison('b', 'B Farm', -7, 'declined')]
    )
    expect(insights.map((insight) => insight.kind)).toEqual([
      'cover-declined',
      'rain-decreased',
      'farm-attention',
    ])
  })

  it('creates neutral observations below significant thresholds', () => {
    const insights = generateRegionalInsights(
      [point('A', 50, 100), point('B', 53, 104)],
      [comparison('c', 'C Farm', 3, 'unchanged')]
    )
    expect(insights.map((insight) => insight.kind)).toEqual([
      'cover-stable',
      'rain-stable',
    ])
  })

  it('does not generate findings for missing or insufficient data', () => {
    const insights = generateRegionalInsights(
      [
        point('A', null, null, 0, 0),
        point('B', 50, null, 1, 0),
      ],
      [comparison('x', 'X Farm', null, 'unknown')]
    )
    expect(insights).toHaveLength(1)
    expect(insights[0].kind).toBe('insufficient')
  })

  it('requires at least two supporting farms for regional findings', () => {
    const insights = generateRegionalInsights(
      [point('A', 40, 100, 1, 1), point('B', 55, 150, 1, 1)],
      []
    )
    expect(insights).toHaveLength(1)
    expect(insights[0].kind).toBe('insufficient')
  })

  it('does not calculate rainfall change from zero baseline', () => {
    const insights = generateRegionalInsights(
      [point('A', null, 0), point('B', null, 50)],
      []
    )
    expect(insights).toHaveLength(1)
    expect(insights[0].kind).toBe('insufficient')
  })
})
