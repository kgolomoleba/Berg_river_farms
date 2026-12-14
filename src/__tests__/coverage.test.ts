import { describe, expect, it } from 'vitest'
import { coverageSummary } from '../coverage'
import type { Farm } from '../farms'
import type { MultiPolygon, Ring } from '../geo'

const catchment: MultiPolygon = [
  [
    [
      [18, -34],
      [19, -34],
      [19, -33],
      [18, -33],
      [18, -34],
    ],
  ],
]

const farm = (id: string, lat: number, lon: number, areaHa?: number): Farm => ({
  id,
  name: id,
  lat,
  lon,
  boundary: areaHa == null ? undefined : [
    [
      [
        [lon - 0.01, lat - 0.01],
        [lon + 0.01, lat - 0.01],
        [lon + 0.01, lat + 0.01],
        [lon - 0.01, lat + 0.01],
        [lon - 0.01, lat - 0.01],
      ] as Ring,
    ],
  ],
  areaHa,
})

describe('coverageSummary', () => {
  it('counts represented farms and sums only complete boundary areas', () => {
    expect(coverageSummary([farm('a', -33.5, 18.5, 40), farm('b', -33.4, 18.6, 60)], catchment)).toEqual({
      total: 2,
      withBoundary: 2,
      recordedAreaHa: 100,
      insideCatchment: 2,
      outsideCatchment: 0,
    })
  })

  it('does not invent an area when a boundary area is missing', () => {
    const missingArea = farm('a', -33.5, 18.5, 40)
    missingArea.areaHa = undefined
    expect(coverageSummary([missingArea, farm('b', -33.4, 18.6, 60)], catchment).recordedAreaHa).toBeNull()
  })

  it('reports catchment status as unknown when the catchment is unavailable', () => {
    expect(coverageSummary([farm('a', -33.5, 18.5, 40)], null)).toEqual({
      total: 1,
      withBoundary: 1,
      recordedAreaHa: 40,
      insideCatchment: null,
      outsideCatchment: null,
    })
  })
})
