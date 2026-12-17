import { useState } from 'react'
import { api } from '../api/client'
import { useApi } from '../lib/useApi'
import { formatDateTime, martEventPill } from '../lib/format'
import type { MartEventStatus } from '../api/types'
import PageHeader from '../components/PageHeader'
import Glass from '../components/ui/Glass'
import Button from '../components/ui/Button'
import Select from '../components/ui/Select'
import StatusPill from '../components/ui/StatusPill'
import { EmptyState, ErrorState, LoadingState } from '../components/ui/StateView'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/shadcn/table'
import './Mart.css'

/**
 * What AfriZoneMart has told us (Blueprint §5). Since 2026-12-14 no event
 * creates a task; they are logged as "No new work".
 *
 * This is the screen somebody opens when a task they expected does not exist.
 * The whole value of it is separating three answers that look identical from
 * the outside: Mart never sent it, we de-duplicated it, or we could not place
 * it.
 *
 * "Held for replay" is no longer produced by anything. Old order.confirmed rows
 * carry it, from before Part Time stopped doing deliveries (2026-12-02); the
 * filter stays so they can still be found.
 */

type StatusFilter = MartEventStatus | 'ALL'

const STATUS_FILTERS: { key: StatusFilter; label: string }[] = [
  { key: 'ALL', label: 'All' },
  { key: 'PROCESSED', label: 'Task created' },
  { key: 'DEFERRED', label: 'Held for replay' },
  { key: 'IGNORED', label: 'No new work' },
  { key: 'FAILED', label: 'Failed' },
]

/** Plain English for each status, shown under its count. */
const STATUS_MEANING: Record<MartEventStatus, string> = {
  PROCESSED: 'A task was created',
  DEFERRED: 'Old delivery orders, from before Part Time stopped doing deliveries',
  IGNORED: 'Logged only. Tasks are posted by hand',
  FAILED: 'Could not be processed — these need a person',
}

const EVENT_TYPES: { key: string; label: string; makes: string }[] = [
  { key: 'ALL', label: 'All events', makes: '' },
  { key: 'stock.low', label: 'stock.low', makes: 'Sourcing' },
  { key: 'listing.needs_media', label: 'listing.needs_media', makes: 'Photography' },
]

export default function Mart() {

  const [status, setStatus] = useState<StatusFilter>('ALL')
  const [type, setType] = useState<string>('ALL')

  const { data, loading, error, reload } = useApi(
    (signal) => api.martEvents({ status, type }, signal),
    [status, type],
  )

  const events = data?.events ?? []
  const counts = data?.counts ?? {}
  const total = Object.values(counts).reduce((a, b) => a + (b ?? 0), 0)
  const filtered = status !== 'ALL' || type !== 'ALL'

  return (
    <>
      <PageHeader
        crumb="Operations / Mart"
        title="AfriZoneMart integration"
        sub="What AfriZoneMart has sent. Events no longer create tasks: every task is posted by hand from Tasks."
        actions={
          <Button variant="glass" size="sm" icon="check" onClick={reload}>
            Refresh
          </Button>
        }
      />

      {/* Counts are tallied across every event, not the 200 shown below: the
          number that matters — how much is sitting deferred — is rarely on the
          first page. */}
      <div className="mart-counts" style={{ marginBottom: 18 }}>
        {(['PROCESSED', 'DEFERRED', 'IGNORED', 'FAILED'] as MartEventStatus[]).map((s) => (
          <Glass key={s} reveal className="mart-count">
            <div style={{ fontSize: 12, color: 'var(--muted)', marginBottom: 6 }}>
              {STATUS_FILTERS.find((f) => f.key === s)?.label}
            </div>
            <div className="tnum" style={{ fontSize: 26, fontWeight: 700 }}>
              {counts[s] ?? 0}
            </div>
            <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 6, lineHeight: 1.4 }}>
              {STATUS_MEANING[s]}
            </div>
          </Glass>
        ))}
      </div>

      <div style={{ display: 'flex', gap: 8, marginBottom: 16, flexWrap: 'wrap', alignItems: 'center' }}>
        {STATUS_FILTERS.map((f) => (
          <button
            key={f.key}
            className={`btn btn-sm ${status === f.key ? 'btn-primary' : 'btn-glass'}`}
            onClick={() => setStatus(f.key)}
          >
            {f.label}
            {f.key !== 'ALL' && (counts[f.key as MartEventStatus] ?? 0) > 0 && (
              <span className="badge" style={{ marginLeft: 6 }}>
                {counts[f.key as MartEventStatus]}
              </span>
            )}
          </button>
        ))}
        <div style={{ minWidth: 200, marginLeft: 'auto' }}>
          <Select
            value={type}
            onChange={setType}
            options={EVENT_TYPES.map((t) => ({ value: t.key, label: t.label }))}
            ariaLabel="Filter by event type"
          />
        </div>
      </div>

      {loading ? (
        <LoadingState label="Loading events…" />
      ) : error ? (
        <ErrorState message={error} onRetry={reload} />
      ) : events.length === 0 ? (
        <Glass>
          <EmptyState
            icon="inbox"
            title={filtered ? 'Nothing matches that filter' : 'Mart has not sent anything yet'}
            sub={
              filtered
                ? `${total} event${total === 1 ? '' : 's'} received in total.`
                : 'Events appear the moment Mart posts its first one. Until then this being empty is expected, not a fault.'
            }
          />
        </Glass>
      ) : (
        <Glass reveal delay="d1" className="tablewrap">
          <Table className="dt">
            <TableHeader>
              <TableRow>
                <TableHead>Event</TableHead>
                <TableHead>What happened</TableHead>
                <TableHead>Outcome</TableHead>
                <TableHead>Occurred</TableHead>
                <TableHead>Received</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {events.map((e) => {
                const pill = martEventPill(e.status)
                return (
                  <TableRow key={e.id}>
                    <TableCell>
                      <div style={{ fontWeight: 600, fontSize: 13 }}>{e.type}</div>
                      {/* Mart's own id, and the only thing to quote when asking
                          them about a specific delivery. */}
                      <div
                        style={{
                          fontSize: 11,
                          color: 'var(--muted)',
                          fontFamily: 'monospace',
                          maxWidth: 200,
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}
                        title={e.eventId}
                      >
                        {e.eventId}
                      </div>
                    </TableCell>
                    <TableCell>
                      <span style={{ fontSize: 13, color: 'var(--text)' }}>
                        {e.note ?? (e.taskId ? 'Task created' : '—')}
                      </span>
                    </TableCell>
                    <TableCell>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 6, alignItems: 'flex-start' }}>
                        <StatusPill variant={pill.variant} label={pill.label} />
                        {e.taskId && (
                          <a
                            href={`/tasks?task=${e.taskId}`}
                            style={{ fontSize: 11, color: 'var(--clay-deep)', fontWeight: 600 }}
                          >
                            View task
                          </a>
                        )}
                      </div>
                    </TableCell>
                    <TableCell style={{ color: 'var(--muted)', fontSize: 12 }}>
                      {formatDateTime(e.occurredAt)}
                    </TableCell>
                    <TableCell style={{ color: 'var(--muted)', fontSize: 12 }}>
                      {formatDateTime(e.receivedAt)}
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        </Glass>
      )}

    </>
  )
}

