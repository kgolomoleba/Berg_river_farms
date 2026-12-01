// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { parcelTileUrl } from '../FarmMap'

describe('parcelTileUrl', () => {
  it('asks for the right 256 px piece of the map, in web-mercator metres', () => {
    // Tile 15/18104/19656 covers farmland just south of Paarl (18.90 E, 33.80 S).
    const url = new URL(parcelTileUrl(18104, 19656, 15))
    const [xmin, ymin, xmax, ymax] = url.searchParams.get('bbox')!.split(',').map(Number)
    expect(xmax - xmin).toBeCloseTo(1222.99, 1) // one z15 tile is ~1.2 km
    expect(ymax - ymin).toBeCloseTo(1222.99, 1)
    // 18.90 E, 33.80 S in web-mercator
    const x = (18.9 * Math.PI * 6378137) / 180
    const y = 6378137 * Math.log(Math.tan(Math.PI / 4 + (-33.8 * Math.PI) / 360))
    expect(x).toBeGreaterThan(xmin)
    expect(x).toBeLessThan(xmax)
    expect(y).toBeGreaterThan(ymin)
    expect(y).toBeLessThan(ymax)
    expect(url.searchParams.get('layers')).toBe('show:2,3')
    expect(url.searchParams.get('transparent')).toBe('true')
  })
})
