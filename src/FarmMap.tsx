import { useEffect, useRef } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { TOWNS } from './area'
import { RIVER_LINE, type Farm } from './farms'
import type { MultiPolygon } from './geo'

export type MapFocus = { lat: number; lon: number; zoom: number; key: number }

type Props = {
  farms: Farm[]
  selectedId: string
  onSelect: (id: string) => void
  onAdd: (lat: number, lon: number) => void
  /** Official river line and catchment, once loaded (else a rough sketch of the river is shown). */
  river: [number, number][][] | null
  area: MultiPolygon | null
  focus: MapFocus | null
  labels: { map: string; river: string; area: string }
  coverageRequest: number
}

const toLatLng = (ring: [number, number][]) =>
  ring.map(([x, y]) => [y, x] as [number, number])

export default function FarmMap({
  farms,
  selectedId,
  onSelect,
  onAdd,
  river,
  area,
  focus,
  labels,
  coverageRequest,
}: Props) {
  const el = useRef<HTMLDivElement>(null)
  const map = useRef<L.Map | null>(null)
  const farmLayer = useRef<L.LayerGroup | null>(null)
  const waterLayer = useRef<L.LayerGroup | null>(null)
  const addRef = useRef(onAdd)
  addRef.current = onAdd

  useEffect(() => {
    if (!el.current || map.current) return
    const m = L.map(el.current, { scrollWheelZoom: false, tapTolerance: 20 })
    m.fitBounds(L.latLngBounds(RIVER_LINE).pad(0.05))
    // Esri's own street map, not OpenStreetMap's raw tile server: that one
    // is for light testing only and explicitly disallows production/app use
    // at any real volume (it rate-limited and blocked this app). Esri's
    // tiles are the same policy-friendly, no-key provider the satellite
    // layer below already uses.
    const streets = L.tileLayer(
      'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}',
      {
        maxZoom: 19,
        attribution: '&copy; Esri &mdash; Source: Esri, HERE, Garmin, OpenStreetMap contributors',
      }
    )
    const satellite = L.tileLayer(
      'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
      {
        maxZoom: 19,
        attribution: 'Imagery &copy; Esri, Maxar, Earthstar Geographics',
      }
    )
    const places = L.tileLayer(
      'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}',
      { maxZoom: 19, pane: 'shadowPane' }
    )
    satellite.addTo(m)
    places.addTo(m)
    L.control
      .layers({ Satellite: satellite, Map: streets }, undefined, {
        position: 'topright',
      })
      .addTo(m)
    m.on('baselayerchange', (e: L.LayersControlEvent) => {
      if (e.layer === streets) places.remove()
      else places.addTo(m)
    })
    m.on('click', (e: L.LeafletMouseEvent) =>
      addRef.current(e.latlng.lat, e.latlng.lng)
    )
    // So the Berg River valley is recognisable at a glance even when the
    // official catchment/river layers can't be loaded: the towns the app's
    // own "go to a town" picker already knows about (TOWNS' `major` flag
    // decides which always show; the rest only once zoomed in).
    const CLOSE_ZOOM = 11
    const townLayer = L.layerGroup().addTo(m)
    const townMarkers: L.CircleMarker[] = []
    for (const town of TOWNS) {
      const marker = L.circleMarker([town.lat, town.lon], {
        radius: 3,
        color: '#fff',
        weight: 1,
        fillColor: '#f6d36b',
        fillOpacity: 1,
        interactive: false,
      })
        .bindTooltip(town.name, {
          permanent: true,
          direction: 'right',
          className: 'town-label',
          offset: [4, 0],
        })
        .addTo(townLayer)
      if (!town.major) townMarkers.push(marker)
    }
    const updateTownDensity = () => {
      const show = m.getZoom() >= CLOSE_ZOOM
      for (const marker of townMarkers)
        show ? marker.openTooltip() : marker.closeTooltip()
    }
    updateTownDensity()
    m.on('zoomend', updateTownDensity)
    waterLayer.current = L.layerGroup().addTo(m)
    farmLayer.current = L.layerGroup().addTo(m)
    map.current = m
    return () => {
      m.remove()
      map.current = null
    }
  }, [])

  // River and catchment outline.
  useEffect(() => {
    const g = waterLayer.current
    if (!g) return
    g.clearLayers()
    if (area)
      L.polygon(
        area.map((poly) => poly.map(toLatLng)),
        {
          color: '#f6d36b',
          weight: 2,
          opacity: 0.8,
          fill: false,
          dashArray: '4 6',
          interactive: false,
        }
      ).addTo(g)
    const lines = river?.length ? river.map(toLatLng) : [RIVER_LINE]
    L.polyline(lines, {
      color: '#5aa9ff',
      weight: river?.length ? 3 : 2,
      opacity: 0.9,
      dashArray: river?.length ? undefined : '6 6',
      interactive: false,
    }).addTo(g)
  }, [river, area, labels.river])

  // Farms.
  useEffect(() => {
    const g = farmLayer.current
    if (!g) return
    g.clearLayers()
    for (const f of farms) {
      const sel = f.id === selectedId
      const click = (e: L.LeafletMouseEvent) => {
        L.DomEvent.stopPropagation(e)
        onSelect(f.id)
      }
      if (f.boundary) {
        L.polygon(
          f.boundary.map((poly) => poly.map(toLatLng)),
          {
            color: sel ? '#eb6834' : '#8fe08f',
            weight: sel ? 3 : 2,
            fillOpacity: sel ? 0.25 : 0.12,
          }
        )
          .bindTooltip(f.name)
          .on('click', click)
          .addTo(g)
      } else {
        L.circleMarker([f.lat, f.lon], {
          radius: sel ? 11 : 8,
          color: '#ffffff',
          weight: 2,
          fillColor: sel ? '#eb6834' : '#008300',
          fillOpacity: 1,
        })
          .bindTooltip(f.name)
          .on('click', click)
          .addTo(g)
      }
    }
  }, [farms, selectedId, onSelect])

  // Zoom to the selected farm.
  const selected = farms.find((f) => f.id === selectedId)
  useEffect(() => {
    const m = map.current
    if (!m || !selected) return
    if (selected.boundary) {
      const pts = selected.boundary.flatMap((poly) => toLatLng(poly[0]))
      m.fitBounds(L.latLngBounds(pts).pad(0.4), { maxZoom: 15 })
    } else m.setView([selected.lat, selected.lon], Math.max(m.getZoom(), 13))
  }, [selected?.id, selected?.boundary, selected?.lat, selected?.lon])

  // "Use my location" / "Go to a town".
  useEffect(() => {
    if (focus)
      map.current?.flyTo([focus.lat, focus.lon], focus.zoom, { duration: 0.8 })
  }, [focus])

  useEffect(() => {
    if (!coverageRequest) return
    const m = map.current
    if (!m || !farms.length) return
    const points: [number, number][] = []
    for (const farm of farms) {
      if (farm.boundary) {
        for (const polygon of farm.boundary)
          for (const [lon, lat] of polygon[0])
            points.push([lat, lon])
      } else {
        points.push([farm.lat, farm.lon])
      }
    }
    if (points.length)
      m.fitBounds(L.latLngBounds(points).pad(0.2), { maxZoom: 13 })
  }, [coverageRequest, farms])

  return (
    <div className="map" ref={el} role="application" aria-label={labels.map} />
  )
}
