import type { DiaryEntry } from './store'
import type { MultiPolygon } from './geo'
import { DEMO_FARMS } from './demo'
import { SG_SERVICE } from './boundaries'

export type Farm = {
  id: string
  name: string
  lat: number
  lon: number
  /** Farm boundary, [lon, lat] coordinates, from Cape Farm Mapper or an imported file. */
  boundary?: MultiPolygon
  areaHa?: number
  source?: 'map point' | 'Cape Farm Mapper' | 'file'
  /** Main growing season: picks the default comparison for this farm. */
  season?: Season
}

export type Season = 'winter' | 'summer' | 'year'

/** The Berg River's course, roughly, for drawing on the map. */
export const RIVER_LINE: [number, number][] = [
  [-33.93, 19.07],
  [-33.84, 19.02],
  [-33.73, 18.97],
  [-33.64, 18.98],
  [-33.5, 18.96],
  [-33.4, 18.97],
  [-33.3, 18.98],
  [-33.15, 18.93],
  [-33.0, 18.82],
  [-32.92, 18.6],
  [-32.92, 18.4],
  [-32.86, 18.28],
  [-32.78, 18.16],
]

const STORE_KEY = 'berg-river:farms'

export function loadUserFarms(): Farm[] {
  const found = readStoredFarms()
  // Demo build only: start with two example farms. Dead code in the real site.
  return found.length || import.meta.env.VITE_DEMO !== '1' ? found : DEMO_FARMS
}

function readStoredFarms(): Farm[] {
  try {
    const raw = localStorage.getItem(STORE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw) as (Farm & { sample?: boolean })[]
    return Array.isArray(parsed)
      ? parsed
          .filter((f) => typeof f.lat === 'number' && !f.sample)
          .map(({ sample: _s, ...f }) => f)
      : []
  } catch {
    return []
  }
}

export function saveUserFarms(farms: Farm[]) {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(farms))
  } catch {
    /* storage unavailable: farms stay for this visit only */
  }
}

const LAYER_KEY = 'berg-river:cfm-layer'
/** Earlier default boundary services, now replaced (they need a token). */
const OLD_DEFAULTS = [
  'https://gis.westerncape.gov.za/server3/rest/services/DOA-SG/WC_All_Layers/MapServer',
]
/**
 * The boundary service to use: one the user pasted in, else the default.
 * Only a custom choice is stored, so a browser that saved an older default
 * moves on to the current one instead of keeping the broken address.
 */
export function loadLayerUrl(): string {
  try {
    const saved = localStorage.getItem(LAYER_KEY)
    return saved == null || OLD_DEFAULTS.includes(saved) ? SG_SERVICE : saved
  } catch {
    return SG_SERVICE
  }
}
export function saveLayerUrl(url: string) {
  try {
    if (url === SG_SERVICE) localStorage.removeItem(LAYER_KEY)
    else localStorage.setItem(LAYER_KEY, url)
  } catch {
    /* ignore */
  }
}

// Diary entries kept in this browser when signed out.
const DIARY_KEY = 'berg-river:diary'
export function loadLocalDiary(): DiaryEntry[] {
  try {
    const v = JSON.parse(
      localStorage.getItem(DIARY_KEY) ?? '[]'
    ) as DiaryEntry[]
    return Array.isArray(v)
      ? v.filter(
          (e) => e && typeof e.day === 'string' && typeof e.note === 'string'
        )
      : []
  } catch {
    return []
  }
}
export function saveLocalDiary(entries: DiaryEntry[]) {
  try {
    localStorage.setItem(DIARY_KEY, JSON.stringify(entries))
  } catch {
    /* storage unavailable */
  }
}
