// Sharper green-cover readings for Berg River Farms: Sentinel-2 at 10 m, a new
// image about every 5 days, from the free Copernicus Data Space Ecosystem
// (Sentinel Hub Statistical API). Cloudy pixels are left out.
//
// A Vercel Function, served at /api/sentinel-ndvi next to the app. Set two
// environment variables in Vercel (Project -> Settings -> Environment
// Variables), from a free account at https://dataspace.copernicus.eu ->
// User settings -> OAuth clients:
//   CDSE_CLIENT_ID, CDSE_CLIENT_SECRET
// Without them it answers 503 and the app uses NASA MODIS instead.
//
// Request:  POST { "geometry": GeoJSON Polygon | MultiPolygon (lon/lat), "start": "YYYY-MM-DD", "end": "YYYY-MM-DD" }
// Response: { "source": "sentinel-2", "points": [{ "date": "YYYY-MM-DD", "ndvi": 0.61, "clear": 0.93 }] }
//
// (supabase/functions/sentinel-ndvi is the same service for a Supabase setup.)

declare const process: { env: Record<string, string | undefined> }

const TOKEN_URL =
  'https://identity.dataspace.copernicus.eu/auth/realms/CDSE/protocol/openid-connect/token'
const STATS_URL = 'https://sh.dataspace.copernicus.eu/api/v1/statistics'
export const SENTINEL_START = '2017-03-28'
const MAX_DAYS = 5 * 366 // the app allows compared periods up to 5 years

/**
 * Only areas in the Western Cape are served: this app is for Berg River
 * farms, and the limit stops anyone using the endpoint to spend the free
 * Copernicus allowance on the rest of the world.
 */
const REGION = { minLon: 17.5, maxLon: 21.5, minLat: -35, maxLat: -31 }

const json = (body: unknown, status: number, extra: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', ...extra },
  })

// NDVI from red (B04) and near-infrared (B08). Only clear land/water pixels
// count: the scene classification (SCL) drops cloud, cloud shadow and no-data.
const EVALSCRIPT = `//VERSION=3
function setup() {
  return {
    input: [{ bands: ["B04", "B08", "SCL", "dataMask"] }],
    output: [{ id: "ndvi", bands: 1, sampleType: "FLOAT32" }, { id: "dataMask", bands: 1 }]
  };
}
function evaluatePixel(s) {
  var clear = s.dataMask === 1 && [4, 5, 6, 7, 11].indexOf(s.SCL) !== -1;
  var sum = s.B08 + s.B04;
  return { ndvi: [sum === 0 ? 0 : (s.B08 - s.B04) / sum], dataMask: [clear && sum !== 0 ? 1 : 0] };
}`

let token: { value: string; exp: number } | null = null
async function getToken(id: string, secret: string): Promise<string> {
  if (token && token.exp > Date.now() + 60_000) return token.value
  const res = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'client_credentials',
      client_id: id,
      client_secret: secret,
    }),
  })
  if (!res.ok) throw new Error(`Copernicus sign-in failed (${res.status})`)
  const body = (await res.json()) as { access_token: string; expires_in: number }
  token = { value: body.access_token, exp: Date.now() + body.expires_in * 1000 }
  return token.value
}

type Ring = [number, number][]
type Body = {
  geometry?: { type?: string; coordinates?: unknown }
  start?: string
  end?: string
}
const DATE = /^\d{4}-\d{2}-\d{2}$/

function rings(g: { type?: string; coordinates?: unknown }): Ring[] | null {
  if (g?.type === 'Polygon') return g.coordinates as Ring[]
  if (g?.type === 'MultiPolygon') return (g.coordinates as Ring[][]).flat()
  return null
}

/** Basic checks so this can't be used for huge, far-away or malformed requests. */
export function validate(b: Body): string | null {
  if (!b || !DATE.test(b.start ?? '') || !DATE.test(b.end ?? ''))
    return 'start and end dates are required'
  if (b.start! > b.end! || b.start! < SENTINEL_START)
    return 'dates out of range (Sentinel-2 L2A starts March 2017)'
  if (Date.parse(b.end!) - Date.parse(b.start!) > MAX_DAYS * 86_400_000)
    return 'period longer than 5 years'
  const rs = rings(b.geometry ?? {})
  if (!rs?.length) return 'geometry must be a Polygon or MultiPolygon'
  const pts = rs.flat()
  if (
    pts.length > 5000 ||
    pts.some(
      (p) => !Array.isArray(p) || !Number.isFinite(p[0]) || !Number.isFinite(p[1])
    )
  )
    return 'invalid geometry'
  const lons = pts.map((p) => p[0])
  const lats = pts.map((p) => p[1])
  // About 30 x 30 km at most: plenty for a farm, small enough to stay cheap.
  if (
    Math.max(...lons) - Math.min(...lons) > 0.35 ||
    Math.max(...lats) - Math.min(...lats) > 0.3
  )
    return 'area too large'
  if (
    lons.some((x) => x < REGION.minLon || x > REGION.maxLon) ||
    lats.some((y) => y < REGION.minLat || y > REGION.maxLat)
  )
    return 'area outside the Western Cape'
  return null
}

/**
 * Keep readings where at least half of the farm was clear of cloud.
 *
 * "Half of the farm", not half of the request: Copernicus counts every pixel
 * in the farm's bounding rectangle, and pixels outside the outline are
 * no-data. For a 1 km square that's nothing, but a long diagonal strip (like
 * Farm RE/750, Paarl) can be mostly outside its rectangle -- comparing with
 * the whole rectangle threw away every reading, even on cloudless days. So
 * compare with the clearest reading of the same farm instead, which is the
 * farm's own size.
 */
export function clearReadings(
  raw: { date: string; ndvi: number; valid: number }[]
): { date: string; ndvi: number; clear: number }[] {
  const full = Math.max(0, ...raw.map((r) => r.valid))
  if (!full) return []
  return raw
    .map((r) => ({ ...r, clear: r.valid / full }))
    .filter((r) => r.clear >= 0.5 && Number.isFinite(r.ndvi))
    .map((r) => ({
      date: r.date,
      ndvi: Math.round(r.ndvi * 10000) / 10000,
      clear: Math.round(r.clear * 100) / 100,
    }))
}

/** How far a reading may fall below BOTH neighbours before it's treated as cloud. */
const DIP = 0.15

/**
 * Drop readings that fall sharply below both the reading before and after:
 * cloud or cloud shadow the scene classification missed. Real crops don't
 * go brown for one 5-day window and recover. (Seen live near Paarl: 0.19
 * between 0.63 and 0.64 in July.) First and last readings are kept.
 */
export function dropCloudDips<T extends { ndvi: number }>(points: T[]): T[] {
  return points.filter((p, i) => {
    const prev = points[i - 1]
    const next = points[i + 1]
    if (!prev || !next) return true
    return !(p.ndvi < prev.ndvi - DIP && p.ndvi < next.ndvi - DIP)
  })
}

export async function POST(request: Request): Promise<Response> {
  const id = process.env.CDSE_CLIENT_ID
  const secret = process.env.CDSE_CLIENT_SECRET
  if (!id || !secret) return json({ error: 'Sentinel-2 is not set up' }, 503)

  let body: Body
  try {
    body = (await request.json()) as Body
  } catch {
    return json({ error: 'Invalid JSON' }, 400)
  }
  const bad = validate(body)
  if (bad) return json({ error: bad }, 400)

  const lat = rings(body.geometry!)!.flat()[0][1]
  // ~10 m pixels expressed in degrees (the request is in lon/lat).
  const resy = 10 / 111_320
  const resx = 10 / (111_320 * Math.cos((lat * Math.PI) / 180))

  try {
    const res = await fetch(STATS_URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${await getToken(id, secret)}`,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        input: {
          bounds: {
            geometry: body.geometry,
            properties: { crs: 'http://www.opengis.net/def/crs/OGC/1.3/CRS84' },
          },
          data: [{ type: 'sentinel-2-l2a', dataFilter: { mosaickingOrder: 'leastCC' } }],
        },
        aggregation: {
          timeRange: { from: `${body.start}T00:00:00Z`, to: `${body.end}T23:59:59Z` },
          aggregationInterval: { of: 'P5D' },
          evalscript: EVALSCRIPT,
          resx,
          resy,
        },
      }),
    })
    if (!res.ok) {
      console.error('Statistical API error', res.status, await res.text())
      return json({ error: `Copernicus answered ${res.status}` }, res.status === 429 ? 429 : 502)
    }
    type Stat = { sampleCount: number; noDataCount: number; mean: number }
    type Out = {
      data: {
        interval: { from: string }
        outputs?: { ndvi?: { bands?: { B0?: { stats?: Stat } } } }
      }[]
    }
    const out = (await res.json()) as Out
    const points = clearReadings(
      out.data.map((d) => {
        const s = d.outputs?.ndvi?.bands?.B0?.stats
        return {
          date: d.interval.from.slice(0, 10),
          ndvi: s?.mean ?? NaN,
          valid: s ? s.sampleCount - s.noDataCount : 0,
        }
      })
    )
    const kept = dropCloudDips(points)

    const recent = Date.parse(body.end!) > Date.now() - 10 * 86_400_000
    return json({ source: 'sentinel-2', points: kept }, 200, {
      'Cache-Control': recent ? 'max-age=3600' : 'public, max-age=86400',
    })
  } catch (e) {
    console.error('Sentinel request failed', e)
    return json({ error: 'Satellite service unreachable' }, 502)
  }
}
