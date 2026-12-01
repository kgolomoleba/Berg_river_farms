// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  SG_SERVICE,
  cleanFarmNumber,
  findFarmByNumber,
  nameFrom,
  normaliseLayerUrl,
  readBoundaryFile,
} from '../boundaries'

describe('normaliseLayerUrl', () => {
  it('keeps a whole MapServer or a single layer, dropping query strings', () => {
    expect(normaliseLayerUrl(SG_SERVICE)).toBe(SG_SERVICE)
    expect(normaliseLayerUrl(`${SG_SERVICE}/identify?f=json&geometry=1,2`)).toBe(
      SG_SERVICE
    )
    expect(normaliseLayerUrl(`${SG_SERVICE}/7/query?where=1%3D1`)).toBe(
      `${SG_SERVICE}/7`
    )
    expect(
      normaliseLayerUrl('https://x.org/arcgis/rest/services/A/FeatureServer/0')
    ).toBe('https://x.org/arcgis/rest/services/A/FeatureServer/0')
  })
  it('rejects things that are not ArcGIS services', () => {
    expect(normaliseLayerUrl('')).toBeNull()
    expect(normaliseLayerUrl('https://example.com/map')).toBeNull()
    expect(normaliseLayerUrl('javascript:alert(1)//MapServer/1')).toBeNull()
  })
})

describe('nameFrom', () => {
  it('builds "FARM NAME number/portion" from Surveyor-General fields', () => {
    expect(
      nameFrom({ FARM_NAME: 'KLEINFONTEIN', FARM_NO: 123, PORTION: 4 }, 'x')
    ).toBe('KLEINFONTEIN 123/4')
    expect(
      nameFrom({ FARM_NAME: 'KLEINFONTEIN', FARM_NO: 123, PORTION: 0 }, 'x')
    ).toBe('KLEINFONTEIN 123')
  })
  it('names Surveyor-General parcels by farm number and division', () => {
    // Real attributes from the Western Cape service near Paarl.
    expect(
      nameFrom({ TAG_VALUE: 'RE/750', RD_name: 'PAARL', P_FARMNAME: 'x' }, 'x')
    ).toBe('Farm RE/750, Paarl')
    expect(nameFrom({ TAG_VALUE: '750', RD_name: 'MALMESBURY' }, 'x')).toBe(
      'Farm 750, Malmesbury'
    )
  })
  it('falls back sensibly', () => {
    expect(nameFrom({ Name: 'Block A' }, 'x')).toBe('Block A')
    expect(nameFrom({}, 'Farm 1')).toBe('Farm 1')
  })
})

// jsdom's File has no .text(); this is the part of File the app uses.
const file = (name: string, text: string) =>
  ({ name, text: async () => text }) as unknown as File

describe('readBoundaryFile', () => {
  it('reads polygons (with holes) from KML', async () => {
    const kml = `<?xml version="1.0"?><kml xmlns="http://www.opengis.net/kml/2.2"><Document>
      <Placemark><name>Block 1</name><Polygon>
        <outerBoundaryIs><LinearRing><coordinates>18.95,-33.70,0 18.96,-33.70,0 18.96,-33.71,0 18.95,-33.71,0 18.95,-33.70,0</coordinates></LinearRing></outerBoundaryIs>
        <innerBoundaryIs><LinearRing><coordinates>18.954,-33.704 18.956,-33.704 18.956,-33.706 18.954,-33.704</coordinates></LinearRing></innerBoundaryIs>
      </Polygon></Placemark>
      <Placemark><name>A point, skipped</name><Point><coordinates>18.9,-33.6</coordinates></Point></Placemark>
    </Document></kml>`
    const got = await readBoundaryFile(file('farms.kml', kml))
    expect(got).toHaveLength(1)
    expect(got[0].name).toBe('Block 1')
    expect(got[0].boundary[0]).toHaveLength(2)
    expect(got[0].boundary[0][0][1]).toEqual([18.96, -33.7])
  })
  it('reads Polygon and MultiPolygon features from GeoJSON', async () => {
    const gj = {
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          properties: { name: 'North' },
          geometry: {
            type: 'Polygon',
            coordinates: [
              [
                [0, 0],
                [1, 0],
                [1, 1],
                [0, 0],
              ],
            ],
          },
        },
        {
          type: 'Feature',
          properties: {},
          geometry: {
            type: 'MultiPolygon',
            coordinates: [
              [
                [
                  [0, 0],
                  [1, 0],
                  [1, 1],
                  [0, 0],
                ],
              ],
              [
                [
                  [2, 2],
                  [3, 2],
                  [3, 3],
                  [2, 2],
                ],
              ],
            ],
          },
        },
        {
          type: 'Feature',
          properties: {},
          geometry: { type: 'Point', coordinates: [0, 0] },
        },
      ],
    }
    const got = await readBoundaryFile(
      file('farms.geojson', JSON.stringify(gj))
    )
    expect(got.map((f) => f.name)).toEqual(['North', 'farms 2'])
    expect(got[1].boundary).toHaveLength(2)
  })
  it('explains that KMZ must be unzipped', async () => {
    await expect(readBoundaryFile(file('farms.kmz', 'PK'))).rejects.toThrow(
      /unzip/
    )
  })
})

describe('boundary service setting', () => {
  it('moves a browser that saved the old, broken default onto the current one', async () => {
    const { loadLayerUrl, saveLayerUrl } = await import('../farms')
    localStorage.setItem(
      'berg-river:cfm-layer',
      'https://gis.westerncape.gov.za/server3/rest/services/DOA-SG/WC_All_Layers/MapServer'
    )
    expect(loadLayerUrl()).toBe(SG_SERVICE)
    // The default isn't stored at all, so it can change again later.
    saveLayerUrl(SG_SERVICE)
    expect(localStorage.getItem('berg-river:cfm-layer')).toBeNull()
    // A service the user pasted in is kept.
    saveLayerUrl('https://example.org/arcgis/rest/services/X/MapServer/0')
    expect(loadLayerUrl()).toBe(
      'https://example.org/arcgis/rest/services/X/MapServer/0'
    )
    localStorage.clear()
  })
})

describe('find by farm number', () => {
  afterEach(() => vi.unstubAllGlobals())
  it('accepts title-deed numbers and nothing else', () => {
    expect(cleanFarmNumber('750')).toBe('750')
    expect(cleanFarmNumber(' re/750 ')).toBe('RE/750')
    expect(cleanFarmNumber('1/396')).toBe('1/396')
    expect(cleanFarmNumber('Farm 750')).toBe('750')
    expect(cleanFarmNumber("750' OR 1=1")).toBeNull()
    expect(cleanFarmNumber('/750')).toBeNull()
    expect(cleanFarmNumber('')).toBeNull()
  })
  it('asks for the exact portion, then the whole farm, by plain equality', async () => {
    const wheres: string[] = []
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        const u = new URL(url)
        wheres.push(`${u.pathname.split('/').slice(-2, -1)[0]}: ${u.searchParams.get('where')}`)
        const hit = u.pathname.includes('/3/query')
        return new Response(
          JSON.stringify({
            features: hit
              ? [{ attributes: { TAG_VALUE: '750', RD_name: 'PAARL' }, geometry: { rings: [[[18.9, -33.8], [18.91, -33.8], [18.91, -33.81], [18.9, -33.8]]] } }]
              : [],
          })
        )
      })
    )
    const found = await findFarmByNumber('PAARL', '750')
    expect(wheres).toEqual([
      "2: RD_name='PAARL' AND TAG_VALUE='750'",
      "3: RD_name='PAARL' AND TAG_VALUE='750'",
    ])
    expect(found[0].name).toBe('Farm 750, Paarl')
  })
})
