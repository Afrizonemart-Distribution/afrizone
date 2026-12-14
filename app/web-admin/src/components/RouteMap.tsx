import { useEffect, useRef } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import type { RouteTrip } from '../api/types'

/**
 * Draws one recorded route on a street map (OpenStreetMap tiles via Leaflet):
 * the path, start (green), stops (amber), the task's place (navy) and the
 * latest position (red, pulsing while live). Keeps the view still while live
 * updates arrive unless the person hasn't moved the map yet.
 */
export default function RouteMap({ trip }: { trip: RouteTrip }) {
  const el = useRef<HTMLDivElement | null>(null)
  const map = useRef<L.Map | null>(null)
  const layer = useRef<L.LayerGroup | null>(null)
  const fitted = useRef<string | null>(null)

  useEffect(() => {
    if (!el.current || map.current) return
    map.current = L.map(el.current, { zoomControl: true, attributionControl: true }).setView([6.5244, 3.3792], 12)
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap contributors',
    }).addTo(map.current)
    layer.current = L.layerGroup().addTo(map.current)
    return () => {
      map.current?.remove()
      map.current = null
    }
  }, [])

  useEffect(() => {
    const m = map.current
    const g = layer.current
    if (!m || !g) return
    g.clearLayers()
    const pts = (trip.points ?? []).map((p) => [p.lat, p.lng] as L.LatLngTuple)
    const dot = (ll: L.LatLngTuple, color: string, r = 7, title?: string) =>
      L.circleMarker(ll, { radius: r, color: '#fff', weight: 2, fillColor: color, fillOpacity: 1 })
        .bindTooltip(title ?? '')
        .addTo(g)

    if (pts.length) {
      L.polyline(pts, { color: '#000066', weight: 4, opacity: 0.85 }).addTo(g)
      dot(pts[0], '#1E7B4F', 7, `Start ${new Date(trip.startedAt).toLocaleTimeString()}`)
      for (const s of trip.stops ?? []) {
        dot([s.lat, s.lng], '#FBAC34', 8, `Stopped ${s.minutes} min, ${new Date(s.arrivedAt).toLocaleTimeString()}`)
      }
      dot(pts[pts.length - 1], '#B42318', trip.live ? 9 : 7, trip.live ? 'Now' : 'Finish')
    }
    if (trip.task?.lat != null && trip.task?.lng != null) {
      dot([trip.task.lat, trip.task.lng], '#000066', 6, trip.task.address ?? 'Task place')
    }
    // Fit once per trip, so a live refresh doesn't yank the view away.
    if (pts.length && fitted.current !== trip.id) {
      m.fitBounds(L.latLngBounds(pts).pad(0.2), { maxZoom: 16 })
      fitted.current = trip.id
    }
  }, [trip])

  return <div ref={el} className="route-map" role="img" aria-label={`Route map for ${trip.worker?.name ?? 'Partimer'}`} />
}
