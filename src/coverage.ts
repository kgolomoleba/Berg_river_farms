import { inBergArea } from './area'
import type { Farm } from './farms'
import type { MultiPolygon } from './geo'

export type CoverageSummary = {
  total: number
  withBoundary: number
  recordedAreaHa: number | null
  insideCatchment: number | null
  outsideCatchment: number | null
}

export function coverageSummary(
  farms: Farm[],
  catchment: MultiPolygon | null
): CoverageSummary {
  const withBoundary = farms.filter((farm) => !!farm.boundary).length
  const boundaryAreas = farms
    .filter((farm) => !!farm.boundary)
    .map((farm) => farm.areaHa)
    .filter(
      (area): area is number =>
        area != null && Number.isFinite(area) && area >= 0
    )

  let insideCatchment: number | null = null
  let outsideCatchment: number | null = null
  if (catchment) {
    insideCatchment = 0
    outsideCatchment = 0
    for (const farm of farms) {
      if (inBergArea(catchment, farm.lat, farm.lon) === true)
        insideCatchment++
      else if (inBergArea(catchment, farm.lat, farm.lon) === false)
        outsideCatchment++
    }
  }

  return {
    total: farms.length,
    withBoundary,
    recordedAreaHa:
      withBoundary > 0 && boundaryAreas.length === withBoundary
        ? boundaryAreas.reduce((sum, area) => sum + area, 0)
        : null,
    insideCatchment,
    outsideCatchment,
  }
}
