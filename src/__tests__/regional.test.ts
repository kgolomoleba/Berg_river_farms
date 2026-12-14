import { describe, expect, it } from 'vitest'
import { buildRegionalTrends, regionalPlainSummary } from '../regional'

const history = (
  cover: Array<{ date: string; ndvi: number }>,
  monthly: Array<{ month: string; rain: number; tmax: number }>
) => ({ start: '2024-01-01', end: '2025-12-31', cover, monthly })

describe('regional trends', () => {
  it('aggregates monthly cover and rainfall across participating farms', () => {
    const points = buildRegionalTrends(
      [
        history(
          [
            { date: '2024-05-01', ndvi: 0.5 },
            { date: '2024-06-01', ndvi: 0.6 },
          ],
          [
            { month: '2024-05', rain: 100, tmax: 20 },
            { month: '2024-06', rain: 120, tmax: 19 },
          ]
        ),
        history(
          [
            { date: '2024-05-15', ndvi: 0.7 },
            { date: '2024-06-15', ndvi: 0.8 },
          ],
          [
            { month: '2024-05', rain: 140, tmax: 21 },
            { month: '2024-06', rain: 160, tmax: 18 },
          ]
        ),
      ],
      'monthly'
    )

    expect(points).toHaveLength(2)
    expect(points[0].coverFarms).toBe(2)
    expect(points[0].rainFarms).toBe(2)
    expect(points[0].cover).not.toBeNull()
    expect(points[0].rain).toBe(120)
  })

  it('does not treat missing readings as zero', () => {
    const points = buildRegionalTrends(
      [
        history(
          [{ date: '2024-05-01', ndvi: NaN }],
          [{ month: '2024-05', rain: NaN, tmax: NaN }]
        ),
        history(
          [{ date: '2024-05-01', ndvi: 0.5 }],
          [{ month: '2024-05', rain: 80, tmax: 20 }]
        ),
      ],
      'monthly'
    )
    expect(points).toHaveLength(1)
    expect(points[0].coverFarms).toBe(1)
    expect(points[0].rainFarms).toBe(1)
    expect(points[0].cover).not.toBeNull()
    expect(points[0].rain).toBe(80)
  })

  it('reports changing farm participation between periods', () => {
    const points = buildRegionalTrends(
      [
        history(
          [
            { date: '2024-05-01', ndvi: 0.5 },
            { date: '2024-06-01', ndvi: 0.6 },
          ],
          []
        ),
        history(
          [{ date: '2024-06-01', ndvi: 0.7 }],
          []
        ),
      ],
      'monthly'
    )
    expect(points.map((point) => point.coverFarms)).toEqual([1, 2])
  })

  it('marks a regional cover change as improved, declined or unchanged', () => {
    const points = buildRegionalTrends(
      [
        history(
          [
            { date: '2024-05-01', ndvi: 0.3 },
            { date: '2024-06-01', ndvi: 0.5 },
            { date: '2024-07-01', ndvi: 0.2 },
          ],
          []
        ),
      ],
      'monthly'
    )
    expect(points.map((point) => point.status)).toEqual([
      'unknown',
      'improved',
      'declined',
    ])
  })

  it('returns a plain summary only from comparable available data', () => {
    const summary = regionalPlainSummary([
      {
        period: '2024-05',
        label: 'May 24',
        cover: 40,
        coverFarms: 2,
        rain: 100,
        rainFarms: 2,
        status: 'unknown',
        rainMonths: 1,
      },
      {
        period: '2024-06',
        label: 'Jun 24',
        cover: 50,
        coverFarms: 1,
        rain: 130,
        rainFarms: 1,
        status: 'improved',
        rainMonths: 1,
      },
    ])
    expect(summary.coverChange).toBe(10)
    expect(summary.rainChange).toBe(30)
  })

  it('requires enough monthly rainfall readings for a seasonal total', () => {
    const points = buildRegionalTrends(
      [
        history(
          [],
          [
            { month: '2024-05', rain: 10, tmax: 20 },
            { month: '2024-06', rain: 10, tmax: 20 },
            { month: '2024-07', rain: 10, tmax: 20 },
          ]
        ),
      ],
      'seasonal'
    )
    expect(points).toEqual([])
  })
})
