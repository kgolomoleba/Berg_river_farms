import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  POST,
  clearReadings,
  dropCloudDips,
  validate,
} from '../../api/sentinel-ndvi'

// A ~1 km square near Paarl, as the app sends it.
const farm = {
  type: 'Polygon',
  coordinates: [
    [
      [18.9, -33.8],
      [18.91, -33.8],
      [18.91, -33.81],
      [18.9, -33.81],
      [18.9, -33.8],
    ],
  ],
}
const req = (body: unknown) =>
  new Request('https://x/api/sentinel-ndvi', {
    method: 'POST',
    body: JSON.stringify(body),
  })
const ok = (b: unknown) => new Response(JSON.stringify(b), { status: 200 })

afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

describe('Sentinel-2 Vercel function', () => {
  it('answers 503 until the Copernicus keys are set, so the app uses NASA', async () => {
    vi.stubEnv('CDSE_CLIENT_ID', '')
    vi.stubEnv('CDSE_CLIENT_SECRET', '')
    const res = await POST(req({ geometry: farm, start: '2025-05-01', end: '2025-10-31' }))
    expect(res.status).toBe(503)
  })

  it('signs in, asks for 10 m cloud-free statistics, and drops cloudy dates', async () => {
    vi.stubEnv('CDSE_CLIENT_ID', 'id')
    vi.stubEnv('CDSE_CLIENT_SECRET', 'secret')
    const calls: { url: string; body: string }[] = []
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init: RequestInit) => {
        calls.push({ url, body: String(init.body) })
        if (url.includes('openid-connect/token'))
          return ok({ access_token: 'tok', expires_in: 600 })
        return ok({
          data: [
            { interval: { from: '2025-06-01T00:00:00Z' }, outputs: { ndvi: { bands: { B0: { stats: { sampleCount: 100, noDataCount: 5, mean: 0.61234 } } } } } },
            // 80% cloud: left out
            { interval: { from: '2025-06-06T00:00:00Z' }, outputs: { ndvi: { bands: { B0: { stats: { sampleCount: 100, noDataCount: 80, mean: 0.2 } } } } } },
          ],
        })
      })
    )
    const res = await POST(req({ geometry: farm, start: '2025-05-01', end: '2025-10-31' }))
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({
      source: 'sentinel-2',
      points: [{ date: '2025-06-01', ndvi: 0.6123, clear: 1 }],
    })
    const stats = JSON.parse(calls.find((c) => c.url.includes('statistics'))!.body)
    expect(stats.input.data[0].type).toBe('sentinel-2-l2a')
    expect(stats.aggregation.resy).toBeCloseTo(10 / 111_320) // 10 m pixels
  })

  it('refuses requests outside the Western Cape, too big, or too long', () => {
    const shift = (dx: number) => ({
      ...farm,
      coordinates: [farm.coordinates[0].map(([x, y]) => [x + dx, y])],
    })
    expect(validate({ geometry: farm, start: '2025-05-01', end: '2025-10-31' })).toBeNull()
    expect(validate({ geometry: shift(10), start: '2025-05-01', end: '2025-10-31' })).toMatch(/Western Cape/)
    expect(validate({ geometry: farm, start: '2016-01-01', end: '2016-06-01' })).toMatch(/March 2017/)
    expect(validate({ geometry: farm, start: '2018-01-01', end: '2025-01-01' })).toMatch(/5 years/)
    // 3 years is fine (the app allows up to 5)
    expect(validate({ geometry: farm, start: '2022-01-01', end: '2025-01-01' })).toBeNull()
  })
})

describe('dropCloudDips', () => {
  it('drops one-off cloud dips seen in live Paarl readings, keeps real change', () => {
    // Real Sentinel-2 values from a farm south of Paarl, winter 2026.
    const live = [0.6269, 0.1918, 0.643, 0.6611, 0.4666, 0.6497, 0.5742, 0.5705]
    const kept = dropCloudDips(live.map((ndvi) => ({ ndvi }))).map((p) => p.ndvi)
    expect(kept).toEqual([0.6269, 0.643, 0.6611, 0.6497, 0.5742, 0.5705])
  })
  it('keeps a real steady decline and the first/last readings', () => {
    const decline = [0.7, 0.6, 0.45, 0.3, 0.2].map((ndvi) => ({ ndvi }))
    expect(dropCloudDips(decline)).toHaveLength(5)
    expect(dropCloudDips([{ ndvi: 0.1 }, { ndvi: 0.6 }])).toHaveLength(2)
  })
})

describe('clearReadings', () => {
  it('judges cloud against the farm, not its bounding rectangle', () => {
    // A thin diagonal farm: only ~20% of its rectangle is inside the outline,
    // so even a cloudless day has 80% "no data". These must all be kept.
    const raw = [
      { date: '2026-06-05', ndvi: 0.62, valid: 2000 }, // cloudless
      { date: '2026-06-10', ndvi: 0.64, valid: 1950 }, // cloudless
      { date: '2026-06-15', ndvi: 0.3, valid: 600 }, // mostly cloud: drop
    ]
    expect(clearReadings(raw).map((r) => r.date)).toEqual([
      '2026-06-05',
      '2026-06-10',
    ])
  })
  it('gives nothing when there were no clear pixels at all', () => {
    expect(clearReadings([{ date: '2026-06-05', ndvi: NaN, valid: 0 }])).toEqual([])
  })
})
