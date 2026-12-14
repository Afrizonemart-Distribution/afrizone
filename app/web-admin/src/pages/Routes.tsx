import { useEffect, useMemo, useRef, useState } from 'react'
import { api } from '../api/client'
import { useApi } from '../lib/useApi'
import type { RouteTrip } from '../api/types'
import PageHeader from '../components/PageHeader'
import StatusPill from '../components/ui/StatusPill'
import RouteMap from '../components/RouteMap'
import { EmptyState, ErrorState, LoadingState } from '../components/ui/StateView'
import './Routes.css'

const OUTCOME: Record<string, string> = {
  GOT_ALL: 'Got everything',
  GOT_SOME: 'Got some items',
  GOT_NONE: "Couldn't get anything",
}

const km = (m: number) => (m >= 1000 ? `${(m / 1000).toFixed(1)} km` : `${m} m`)
const hm = (min: number) => (min >= 60 ? `${Math.floor(min / 60)}h ${min % 60}m` : `${min} min`)
const clock = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })

/**
 * Routes recorded on tasks with Track route on (server/src/services/
 * routeTrips.ts): live ones first, then the rest. Picking one shows it on the
 * map; a live one refreshes every 15 seconds.
 */
export default function Routes() {
  const list = useApi((signal) => api.routeTrips(undefined, signal))
  const [selected, setSelected] = useState<string | null>(null)
  const [trip, setTrip] = useState<RouteTrip | null>(null)
  // Read by the refresh timer, so it sees the latest trip, not the first one.
  const liveRef = useRef(true)

  const trips = useMemo(
    () => [...(list.data ?? [])].sort((a, b) => Number(b.live) - Number(a.live) || b.startedAt.localeCompare(a.startedAt)),
    [list.data]
  )

  useEffect(() => {
    if (!selected && trips.length) setSelected(trips[0].id)
  }, [trips, selected])

  useEffect(() => {
    if (!selected) return
    liveRef.current = true
    let stop = false
    const load = () =>
      api
        .routeTrip(selected)
        .then((t) => {
          if (stop) return
          liveRef.current = t.live
          setTrip(t)
        })
        .catch(() => {})
    void load()
    const timer = setInterval(() => {
      if (liveRef.current) void load()
    }, 15_000)
    return () => {
      stop = true
      clearInterval(timer)
    }
  }, [selected])

  // Keep the list's live trips fresh too.
  useEffect(() => {
    const t = setInterval(() => list.reload(), 30_000)
    return () => clearInterval(t)
  }, [list])

  const live = trips.filter((t) => t.live).length

  return (
    <div className="routes-page">
      <PageHeader
        crumb="Operations / Routes"
        title="Routes"
        sub={list.loading ? 'Loading…' : `${live} live now · ${trips.length} recorded · points kept 90 days`}
      />
      {list.error ? (
        <ErrorState message={list.error} onRetry={list.reload} />
      ) : list.loading && !list.data ? (
        <LoadingState label="Loading routes…" />
      ) : trips.length === 0 ? (
        <EmptyState
          icon="pin"
          title="No routes yet"
          sub="Turn on Track route when posting a task. When the Partimer taps Start task, their route shows here."
        />
      ) : (
        <div className="routes-grid">
          <ul className="routes-list" aria-label="Recorded routes">
            {trips.map((t) => (
              <li key={t.id}>
                <button
                  type="button"
                  className={`route-row ${t.id === selected ? 'on' : ''}`}
                  onClick={() => setSelected(t.id)}
                  aria-current={t.id === selected}
                >
                  <span className="route-row-top">
                    <b>{t.worker?.name ?? 'Partimer'}</b>
                    {t.live ? <StatusPill variant="active" label="Live" /> : <StatusPill variant="ready" label="Done" />}
                  </span>
                  <span className="route-row-task">{t.task?.title}</span>
                  <span className="route-row-meta">
                    {clock(t.startedAt)} · {hm(t.minutes)} · {km(t.distanceM)}
                    {t.outcome ? ` · ${OUTCOME[t.outcome]}` : ''}
                  </span>
                  {t.mockedCount > 0 ? <span className="route-flag">Fake-location app detected</span> : null}
                </button>
              </li>
            ))}
          </ul>

          <section className="routes-detail">
            {trip && trip.id === selected ? (
              <>
                <RouteMap trip={trip} />
                <div className="routes-facts">
                  <div>
                    <span>Partimer</span>
                    <b>{trip.worker?.name}</b>
                  </div>
                  <div>
                    <span>Time</span>
                    <b>
                      {clock(trip.startedAt)} – {trip.finishedAt ? clock(trip.finishedAt) : 'now'} ({hm(trip.minutes)})
                    </b>
                  </div>
                  <div>
                    <span>Distance</span>
                    <b>{km(trip.distanceM)}</b>
                  </div>
                  <div>
                    <span>Outcome</span>
                    <b>{trip.outcome ? OUTCOME[trip.outcome] : 'Still on the task'}</b>
                  </div>
                </div>
                {trip.outcomeNote ? <p className="routes-note">“{trip.outcomeNote}”</p> : null}
                {trip.mockedCount > 0 || (trip.jumps ?? 0) > 0 ? (
                  <p className="routes-warn" role="alert">
                    {trip.mockedCount > 0 ? `${trip.mockedCount} points came from a fake-location app. ` : ''}
                    {(trip.jumps ?? 0) > 0 ? `${trip.jumps} impossible jumps were left out of the distance.` : ''}
                  </p>
                ) : null}
                <h2 className="routes-h2">Stops</h2>
                {(trip.stops ?? []).length === 0 ? (
                  <p className="routes-muted">No stops of 3 minutes or more.</p>
                ) : (
                  <ol className="routes-stops">
                    {(trip.stops ?? []).map((s, i) => (
                      <li key={i}>
                        {clock(s.arrivedAt)} – {clock(s.leftAt)} · <b>{s.minutes} min</b> ·{' '}
                        <a href={`https://www.google.com/maps?q=${s.lat},${s.lng}`} target="_blank" rel="noopener noreferrer">
                          Open in Google Maps
                        </a>
                      </li>
                    ))}
                  </ol>
                )}
              </>
            ) : (
              <LoadingState label="Loading route…" />
            )}
          </section>
        </div>
      )}
    </div>
  )
}
