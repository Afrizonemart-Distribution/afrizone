'use client';
/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * My HR: every AZM staff member's own HR, inside the admin they already use.
 *
 * SHARED DESIGN. This folder (MyHr.tsx + my-hr.css) is copied unchanged into
 * every staff admin: storefront (afrizonemart-v2), Ink (azm-publishing), HUD
 * (afrizonemart-hud) and the supplier portal. Keep them in step: change it
 * here, copy it to the others. The only per-product code is the small
 * adapter that passes `client` (calls /api/hr/me with that admin's session).
 *
 * Talks to /api/hr/me/* on the Afrizonemart API (afrizonemart-api
 * modules/hr/me.ts): leave, payslips, documents to sign, expense claims,
 * queries, reviews, policies, training, surveys, and for managers their
 * team's approvals. HR heads run the other side at hr.afrizonemart.com.
 *
 * Layout follows two 21st.dev patterns, rebuilt in plain CSS with the AZM
 * brand: Financial Dashboard (quick actions, balance tiles, activity list)
 * and the CRM hub's segmented section filter.
 */
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import './my-hr.css';

type Any = any;

export interface MyHrClient {
  /** Call /api/hr/me{path} as the signed-in staff member. Throws an Error with a readable message. */
  call<T>(path: string, init?: { method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'; body?: unknown }): Promise<T>;
  /** Fetch a file under /api/hr/me{path} (documents) as a Blob. */
  file(path: string): Promise<Blob>;
}

const msg = (e: unknown, fallback: string) => (e instanceof Error && e.message ? e.message : fallback);
const naira = (kobo: number) => `₦${(kobo / 100).toLocaleString('en-NG', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const nice = (d?: string | null) =>
  d ? new Date(d.length === 10 ? `${d}T00:00:00Z` : d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }) : '—';
const today = () => new Date().toISOString().slice(0, 10);

const STATUS: Record<string, { label: string; tone: 'wait' | 'ok' | 'no' | 'info' }> = {
  PENDING_MANAGER: { label: 'With your manager', tone: 'wait' },
  PENDING_HR: { label: 'With HR', tone: 'wait' },
  APPROVED: { label: 'Approved', tone: 'ok' },
  REJECTED: { label: 'Declined', tone: 'no' },
  CANCELLED: { label: 'Cancelled', tone: 'info' },
  PAID: { label: 'Paid', tone: 'ok' },
  SELF: { label: 'Your part', tone: 'wait' },
  MANAGER: { label: 'With your manager', tone: 'wait' },
  DONE: { label: 'Done', tone: 'ok' },
  ASSIGNED: { label: 'To do', tone: 'wait' },
};

type Section = 'home' | 'profile' | 'work' | 'leave' | 'pay' | 'docs' | 'claims' | 'requests' | 'people' | 'more' | 'team';

function useLoad<T>(client: MyHrClient, path: string) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let live = true;
    client.call<T>(path).then(
      (d) => {
        if (!live) return;
        setData(d);
        setError(null);
      },
      (e) => {
        if (live) setError(msg(e, 'Could not load this'));
      },
    );
    return () => {
      live = false;
    };
  }, [client, path, tick]);
  const reload = useCallback(() => setTick((t) => t + 1), []);
  return { data, error, reload };
}

export default function MyHr({ client }: { client: MyHrClient }) {
  const home = useLoad<Any>(client, '');
  const [section, setSection] = useState<Section>('home');
  const d = home.data;

  if (home.error)
    return (
      <div className="myhr">
        <Note tone="no" title="My HR isn't available right now">
          {home.error}
        </Note>
      </div>
    );
  if (!d)
    return (
      <div className="myhr">
        <p className="myhr-muted">Loading your HR…</p>
      </div>
    );

  const sections: { id: Section; label: string; count?: number }[] = [
    { id: 'home', label: 'Summary' },
    { id: 'profile', label: 'My profile', count: d.hasSignature ? 0 : 1 },
    { id: 'work', label: 'My workdays' },
    { id: 'leave', label: 'Leave' },
    { id: 'pay', label: 'Payslips' },
    { id: 'docs', label: 'Documents', count: d.toSign },
    { id: 'claims', label: 'Claims' },
    { id: 'requests', label: 'Requests' },
    { id: 'people', label: 'People' },
    { id: 'more', label: 'Reviews & more', count: (d.openQueries ?? 0) + (d.trainingDue ?? 0) + (d.surveysOpen ?? 0) },
    ...(d.managesPeople ? [{ id: 'team' as Section, label: 'My team' }] : []),
  ];

  return (
    <div className="myhr">
      <header className="myhr-hero">
        <button type="button" onClick={() => setSection('profile')} aria-label="Change your photo" style={{ border: 0, padding: 0, background: 'none', cursor: 'pointer', flex: 'none' }}>
          <Avatar url={d.avatarUrl} name={d.name} size={64} />
        </button>
        <div style={{ flex: 1, minWidth: 0 }}>
          <p className="myhr-eyebrow">My HR</p>
          <h1>Hello{d.name ? `, ${String(d.name).split(' ')[0]}` : ''}</h1>
          <p className="myhr-sub">
            {[d.jobTitle, d.department, d.managerName && `reports to ${d.managerName}`, d.startDate && `since ${nice(d.startDate)}`].filter(Boolean).join(' · ') ||
              'Your leave, pay, documents and claims in one place.'}
          </p>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6, alignItems: 'flex-end' }}>
          {d.employeeNo ? <span className="myhr-badge">Staff ID {d.employeeNo}</span> : null}
          {d.level ? <span className="myhr-badge">Level {d.level}</span> : null}
        </div>
      </header>

      <nav className="myhr-tabs" aria-label="My HR sections">
        {sections.map((x) => (
          <button key={x.id} type="button" className={section === x.id ? 'on' : ''} aria-current={section === x.id ? 'page' : undefined} onClick={() => setSection(x.id)}>
            {x.label}
            {x.count ? <span className="myhr-count">{x.count}</span> : null}
          </button>
        ))}
      </nav>

      {section === 'home' && <Summary client={client} d={d} go={setSection} reload={home.reload} />}
      {section === 'profile' && <Profile client={client} d={d} onChange={home.reload} go={setSection} />}
      {section === 'work' && <Workdays client={client} />}
      {section === 'leave' && <Leave client={client} onChange={home.reload} />}
      {section === 'pay' && <Payslips client={client} />}
      {section === 'docs' && <Documents client={client} onChange={home.reload} />}
      {section === 'claims' && <Claims client={client} />}
      {section === 'requests' && <Requests client={client} />}
      {section === 'people' && <People client={client} me={d.email} />}
      {section === 'more' && <More client={client} onChange={home.reload} />}
      {section === 'team' && <Team client={client} />}
    </div>
  );
}

/* ── pieces ─────────────────────────────────────────────────────────────── */

function Card({ title, aside, children, accent }: { title?: ReactNode; aside?: ReactNode; children?: ReactNode; accent?: boolean }) {
  return (
    <section className={`myhr-card${accent ? ' accent' : ''}`}>
      {(title || aside) && (
        <div className="myhr-card-head">
          {title ? <h3>{title}</h3> : <span />}
          {aside}
        </div>
      )}
      {children}
    </section>
  );
}

function Pill({ status }: { status: string }) {
  const s = STATUS[status] ?? { label: status, tone: 'info' as const };
  return <span className={`myhr-pill ${s.tone}`}>{s.label}</span>;
}

function Btn({ children, onClick, primary, disabled, busy, type = 'button' }: { children: ReactNode; onClick?: () => void; primary?: boolean; disabled?: boolean; busy?: boolean; type?: 'button' | 'submit' }) {
  return (
    <button type={type} className={`myhr-btn${primary ? ' primary' : ''}`} onClick={onClick} disabled={disabled || busy} aria-busy={busy || undefined}>
      {busy ? 'Please wait…' : children}
    </button>
  );
}

function Note({ tone, title, children }: { tone: 'no' | 'ok' | 'info'; title?: string; children?: ReactNode }) {
  return (
    <div className={`myhr-note ${tone}`} role={tone === 'no' ? 'alert' : 'status'}>
      {title ? <b>{title}</b> : null}
      {children ? <span>{children}</span> : null}
    </div>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="myhr-field">
      <span>{label}</span>
      {children}
    </label>
  );
}

function Empty({ children }: { children: ReactNode }) {
  return <p className="myhr-empty">{children}</p>;
}

function Loading({ error }: { error: string | null }) {
  return error ? <Note tone="no" title="Couldn't load">{error}</Note> : <p className="myhr-muted">Loading…</p>;
}

/** Run an action with busy + error state. */
function useAct() {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const act = async (key: string, fn: () => Promise<unknown>, after?: () => void) => {
    setBusy(key);
    setError(null);
    try {
      await fn();
      after?.();
    } catch (e) {
      setError(msg(e, "That didn't work. Try again."));
    } finally {
      setBusy(null);
    }
  };
  return { busy, error, act, setError };
}

/* ── Summary ────────────────────────────────────────────────────────────── */

function Summary({ client, d, go, reload }: { client: MyHrClient; d: Any; go: (s: Section) => void; reload: () => void }) {
  const { busy, error, act } = useAct();
  const policies = useLoad<Any[]>(client, '/policies');
  const todo = [
    d.toSign ? { t: `${d.toSign} document${d.toSign === 1 ? '' : 's'} to sign`, go: 'docs' as Section } : null,
    d.openQueries ? { t: `${d.openQueries} quer${d.openQueries === 1 ? 'y' : 'ies'} to answer`, go: 'more' as Section } : null,
    d.trainingDue ? { t: `${d.trainingDue} training course${d.trainingDue === 1 ? '' : 's'} to finish`, go: 'more' as Section } : null,
    d.surveysOpen ? { t: `${d.surveysOpen} short survey${d.surveysOpen === 1 ? '' : 's'} waiting`, go: 'more' as Section } : null,
  ].filter(Boolean) as { t: string; go: Section }[];

  return (
    <div className="myhr-stack">
      {d.toSignList?.length > 0 && (
        <Card accent title={`Waiting for your signature (${d.toSignList.length})`}>
          <ul className="myhr-list">
            {d.toSignList.map((x: Any) => (
              <li key={x.id}>
                <span>
                  <b>{x.title}</b>
                  <span className="myhr-muted"> · sent {nice(x.sentAt)}{x.signDueAt ? ` · sign by ${nice(x.signDueAt)}` : ''}</span>
                </span>
                <button type="button" className="myhr-link" onClick={() => go('docs')}>Read and sign</button>
              </li>
            ))}
          </ul>
          {!d.hasSignature && <p className="myhr-muted small">First add your signature in My profile. It’s used for every document you sign.</p>}
        </Card>
      )}
      <MyManagers d={d} go={go} />
      <div className="myhr-actions">
        <button type="button" onClick={() => go('work')}>
          <b>Clock in / out</b>
          <span>Your workdays and hours</span>
        </button>
        <button type="button" onClick={() => go('leave')}>
          <b>Ask for leave</b>
          <span>Goes to your manager, then HR</span>
        </button>
        <button type="button" onClick={() => go('claims')}>
          <b>New expense claim</b>
          <span>Paid by bank transfer</span>
        </button>
        <button type="button" onClick={() => go('pay')}>
          <b>Payslips</b>
          <span>Every month, with the breakdown</span>
        </button>
        <button type="button" onClick={() => go('docs')}>
          <b>Documents</b>
          <span>{d.toSign ? `${d.toSign} waiting for your signature` : 'Contracts, letters, certificates'}</span>
        </button>
      </div>

      {error && <Note tone="no">{error}</Note>}
      {d.policiesToRead.map((p: Any) => (
        <Card key={p.id} accent title={`Please read: ${p.title}`} aside={<span className="myhr-muted">v{p.version}</span>}>
          <p className="myhr-body">{policies.data?.find((x) => x.id === p.id)?.body ?? ''}</p>
          <Btn primary busy={busy === p.id} onClick={() => act(p.id, () => client.call(`/policies/${p.id}/ack`, { method: 'POST', body: {} }), reload)}>
            I have read and understood this
          </Btn>
        </Card>
      ))}

      {todo.length > 0 && (
        <Card title="To do">
          <ul className="myhr-list">
            {todo.map((x) => (
              <li key={x.t}>
                <button type="button" className="myhr-link" onClick={() => go(x.go)}>
                  {x.t} →
                </button>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <div>
        <h2 className="myhr-h2">Leave left this year</h2>
        <div className="myhr-tiles">
          {d.balances.length === 0 && <Empty>HR hasn&apos;t set up leave types yet.</Empty>}
          {d.balances.map((b: Any) => (
            <div key={b.typeId} className="myhr-tile">
              <span>{b.name}</span>
              <b>{b.limited ? b.available : '∞'}</b>
              <small>{b.limited ? `of ${b.allowance + b.adjusted} days · ${b.used} used` : 'no limit'}{b.pending ? ` · ${b.pending} waiting` : ''}</small>
            </div>
          ))}
        </div>
      </div>

      {d.announcements.length > 0 && (
        <div>
          <h2 className="myhr-h2">From HR</h2>
          <div className="myhr-stack">
            {d.announcements.map((a: Any) => (
              <Card key={a.id} title={`${a.pinned ? '📌 ' : ''}${a.title}`} aside={<span className="myhr-muted">{nice(a.publishedAt)}</span>}>
                <p className="myhr-body">{a.body}</p>
              </Card>
            ))}
          </div>
        </div>
      )}

      {d.staffType === 'INTERN' && d.internshipEndsAt ? (
        <Note tone="info">
          Internship ends {nice(d.internshipEndsAt)}
          {d.supervisorName ? ` · supervisor ${d.supervisorName}` : ''}
        </Note>
      ) : null}
      <Personal client={client} d={d} onSaved={reload} />
    </div>
  );
}

function Personal({ client, d, onSaved }: { client: MyHrClient; d: Any; onSaved: () => void }) {
  const [edit, setEdit] = useState(false);
  const init = () => ({
    phone: d.phone ?? '',
    address: d.personal.address ?? '',
    kin: d.personal.nextOfKin?.name ?? '',
    kinRel: d.personal.nextOfKin?.relationship ?? '',
    kinPhone: d.personal.nextOfKin?.phone ?? '',
    em: d.personal.emergency?.name ?? '',
    emRel: d.personal.emergency?.relationship ?? '',
    emPhone: d.personal.emergency?.phone ?? '',
  });
  const [v, setV] = useState(init);
  const { busy, error, act } = useAct();
  const fields = [
    ['phone', 'Phone'],
    ['address', 'Home address'],
    ['kin', 'Next of kin: name'],
    ['kinRel', 'Next of kin: relationship'],
    ['kinPhone', 'Next of kin: phone'],
    ['em', 'Emergency contact: name'],
    ['emRel', 'Emergency contact: relationship'],
    ['emPhone', 'Emergency contact: phone'],
  ] as const;

  return (
    <Card
      title="My details"
      aside={
        <button type="button" className="myhr-link" onClick={() => { setV(init()); setEdit((x) => !x); }}>
          {edit ? 'Close' : 'Update'}
        </button>
      }
    >
      {!edit ? (
        <dl className="myhr-dl">
          <dt>Phone</dt>
          <dd>{d.phone ?? '—'}</dd>
          <dt>Address</dt>
          <dd>{d.personal.address ?? '—'}</dd>
          <dt>Next of kin</dt>
          <dd>{d.personal.nextOfKin?.name ?? '—'}</dd>
          <dt>Emergency contact</dt>
          <dd>{d.personal.emergency?.name ?? '—'}</dd>
          <dt>Bank</dt>
          <dd>{[d.personal.bankName, d.personal.accountNumber].filter(Boolean).join(' ') || '—'}</dd>
          <dt>Pension</dt>
          <dd>{d.personal.pensionPfa ?? '—'}</dd>
        </dl>
      ) : (
        <div className="myhr-grid2">
          {fields.map(([k, label]) => (
            <Field key={k} label={label}>
              <input value={v[k]} onChange={(e) => setV({ ...v, [k]: e.target.value })} maxLength={k === 'address' ? 300 : 120} />
            </Field>
          ))}
        </div>
      )}
      {edit && (
        <div className="myhr-row">
          {error && <Note tone="no">{error}</Note>}
          <Btn
            primary
            busy={busy === 'save'}
            onClick={() =>
              act(
                'save',
                () =>
                  client.call('/file', {
                    method: 'PATCH',
                    body: {
                      phone: v.phone || null,
                      address: v.address,
                      nextOfKin: { name: v.kin, relationship: v.kinRel, phone: v.kinPhone },
                      emergency: { name: v.em, relationship: v.emRel, phone: v.emPhone },
                    },
                  }),
                () => { setEdit(false); onSaved(); },
              )
            }
          >
            Save my details
          </Btn>
        </div>
      )}
      <p className="myhr-muted small">To change your bank, NIN or pension details, ask HR. You can&apos;t change them here, so nobody can redirect your pay.</p>
    </Card>
  );
}

/* ── Leave ──────────────────────────────────────────────────────────────── */

function Leave({ client, onChange }: { client: MyHrClient; onChange: () => void }) {
  const r = useLoad<Any>(client, '/leave');
  const [typeId, setTypeId] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [reason, setReason] = useState('');
  const { busy, error, act } = useAct();
  const d = r.data;
  if (!d) return <Loading error={r.error} />;
  const valid = !!typeId && !!from && (!to || to >= from);

  return (
    <div className="myhr-stack">
      <Card title="Ask for leave">
        <div className="myhr-chips" role="radiogroup" aria-label="Leave type">
          {d.balances.map((t: Any) => (
            <button key={t.typeId} type="button" role="radio" aria-checked={typeId === t.typeId} className={typeId === t.typeId ? 'on' : ''} onClick={() => setTypeId(t.typeId)}>
              {t.name}
              {t.limited ? ` · ${t.available} left` : ''}
            </button>
          ))}
        </div>
        <div className="myhr-grid2">
          <Field label="From">
            <input type="date" value={from} min={today()} onChange={(e) => setFrom(e.target.value)} />
          </Field>
          <Field label="To">
            <input type="date" value={to} min={from || today()} onChange={(e) => setTo(e.target.value)} />
          </Field>
        </div>
        <Field label="Reason (optional, only your manager and HR see it)">
          <input value={reason} maxLength={500} onChange={(e) => setReason(e.target.value)} />
        </Field>
        <p className="myhr-muted small">Weekends and public holidays aren&apos;t counted. It goes to your manager, then HR.</p>
        {error && <Note tone="no">{error}</Note>}
        <div className="myhr-row">
          <Btn
            primary
            disabled={!valid}
            busy={busy === 'send'}
            onClick={() =>
              act('send', () => client.call('/leave', { method: 'POST', body: { typeId, startDate: from, endDate: to || from, reason: reason || undefined } }), () => {
                setFrom('');
                setTo('');
                setReason('');
                r.reload();
                onChange();
              })
            }
          >
            Send request
          </Btn>
        </div>
      </Card>

      <h2 className="myhr-h2">My requests</h2>
      {d.requests.length === 0 && <Empty>No leave requests yet.</Empty>}
      {d.requests.map((l: Any) => {
        const cancellable = ['PENDING_MANAGER', 'PENDING_HR'].includes(l.status) || (l.status === 'APPROVED' && l.startDate > today());
        return (
          <Card key={l.id} title={`${l.type} · ${l.days} day${l.days === 1 ? '' : 's'}`} aside={<Pill status={l.status} />}>
            <p className="myhr-meta">
              {nice(l.startDate)} → {nice(l.endDate)}
            </p>
            {l.hrNote || l.managerNote ? <p className="myhr-body">“{l.hrNote ?? l.managerNote}”</p> : null}
            {cancellable && (
              <div className="myhr-row">
                <Btn busy={busy === l.id} onClick={() => act(l.id, () => client.call(`/leave/${l.id}/cancel`, { method: 'POST', body: {} }), () => { r.reload(); onChange(); })}>
                  Cancel request
                </Btn>
              </div>
            )}
          </Card>
        );
      })}

      {d.holidays?.length > 0 && (
        <Card title={`Public holidays ${new Date().getUTCFullYear()}`}>
          <ul className="myhr-list compact">
            {d.holidays.map((h: Any) => (
              <li key={h.id}>
                <span>{h.name}</span>
                <span className="myhr-muted">{nice(h.day)}</span>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}

/* ── Payslips ───────────────────────────────────────────────────────────── */

function Payslips({ client }: { client: MyHrClient }) {
  const r = useLoad<Any[]>(client, '/payslips');
  const [open, setOpen] = useState<string | null>(null);
  if (!r.data) return <Loading error={r.error} />;
  if (r.data.length === 0) return <Empty>No payslips yet. They appear once a month&apos;s payroll is approved.</Empty>;
  return (
    <div className="myhr-stack">
      {r.data.map((p) => {
        const isOpen = open === p.id;
        return (
          <section key={p.id} className="myhr-card">
            <button type="button" className="myhr-slip-head" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : p.id)}>
              <span>
                <b>{p.period}</b>
                <small>{p.paidAt ? `Paid ${nice(p.paidAt)}${p.transferRef ? ` · ref ${p.transferRef}` : ''}` : 'Approved, not paid yet'}</small>
              </span>
              <b className="myhr-money">{naira(p.netKobo)}</b>
            </button>
            {isOpen && (
              <div className="myhr-slip">
                {[
                  ['Basic', p.basicKobo],
                  ['Housing', p.housingKobo],
                  ['Transport', p.transportKobo],
                  ['Other allowances', p.otherKobo],
                  ['Gross pay', p.grossKobo, true],
                  ['Pension (yours)', -p.pensionEeKobo],
                  ['NHF', -p.nhfKobo],
                  ['PAYE tax', -p.payeKobo],
                  ...(p.adjustments ?? []).map((a: Any) => [a.label, a.kobo]),
                  ['Net pay', p.netKobo, true],
                ].map(([label, kobo, strong]) => (
                  <div key={String(label)} className={`myhr-line${strong ? ' strong' : ''}`}>
                    <span>{label}</span>
                    <span className="myhr-money">{naira(Number(kobo) || 0)}</span>
                  </div>
                ))}
                <p className="myhr-muted small">AZM also pays {naira(p.pensionErKobo ?? 0)} into your pension this month.</p>
                <SlipActions client={client} slip={p} onChange={r.reload} />
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}

function SlipActions({ client, slip, onChange }: { client: MyHrClient; slip: Any; onChange: () => void }) {
  const { busy, error, act } = useAct();
  const [asking, setAsking] = useState(false);
  const [message, setMessage] = useState('');
  return (
    <div className="myhr-stack" style={{ marginTop: 10 }}>
      {error && <Note tone="no">{error}</Note>}
      <div className="myhr-row">
        <Btn primary busy={busy === 'pdf'} onClick={() => act('pdf', () => openBlob(client, `/payslips/${slip.id}/pdf`))}>Download PDF</Btn>
        {!asking && <Btn onClick={() => setAsking(true)}>Ask HR about this payslip</Btn>}
      </div>
      {asking && (
        <>
          <Field label="Your question"><textarea rows={3} value={message} onChange={(e) => setMessage(e.target.value)} placeholder="e.g. My overtime for the 14th isn’t on this payslip." /></Field>
          <div className="myhr-row">
            <Btn onClick={() => setAsking(false)}>Cancel</Btn>
            <Btn primary disabled={message.trim().length < 5} busy={busy === 'ask'} onClick={() => act('ask', () => client.call(`/payslips/${slip.id}/query`, { method: 'POST', body: { message } }), () => { setAsking(false); setMessage(''); onChange(); })}>Send to HR</Btn>
          </div>
        </>
      )}
      {(slip.queries ?? []).map((q: Any) => (
        <div key={q.id} className="myhr-card" style={{ padding: 10 }}>
          <p className="myhr-meta">You asked on {nice(q.createdAt)}: {q.message}</p>
          {q.answer ? <p className="myhr-body">HR: {q.answer}</p> : <p className="myhr-muted small">Waiting for HR’s answer.</p>}
        </div>
      ))}
    </div>
  );
}

/* ── Documents ──────────────────────────────────────────────────────────── */

async function openBlob(client: MyHrClient, path: string) {
  // Open the window first, in the click's own tick, or browsers block it.
  const w = typeof window !== 'undefined' ? window.open('', '_blank') : null;
  try {
    const blob = await client.file(path);
    const url = URL.createObjectURL(blob);
    if (w) w.location.href = url;
    else window.location.assign(url);
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  } catch (e) {
    w?.close();
    throw e;
  }
}

function Documents({ client, onChange }: { client: MyHrClient; onChange: () => void }) {
  const r = useLoad<Any[]>(client, '/documents');
  const sig = useLoad<Any>(client, '/signature');
  const [reading, setReading] = useState<string | null>(null);
  const [agree, setAgree] = useState(false);
  const { busy, error, act } = useAct();
  if (!r.data) return <Loading error={r.error} />;
  const waiting = r.data.filter((d) => d.requiresSignature && !d.signedAt);
  const rest = r.data.filter((d) => !(d.requiresSignature && !d.signedAt));
  const card = (doc: Any) => (
    <Card key={doc.id} accent={doc.requiresSignature && !doc.signedAt} title={doc.title} aside={doc.requiresSignature ? <Pill status={doc.signedAt ? 'DONE' : 'ASSIGNED'} /> : null}>
      <p className="myhr-meta">
        {DOC_KIND[doc.kind] ?? String(doc.kind).replace(/_/g, ' ').toLowerCase()} · added {nice(doc.createdAt)}
        {doc.expiresAt ? ` · expires ${nice(doc.expiresAt)}` : ''}
        {doc.signDueAt && !doc.signedAt ? ` · sign by ${nice(doc.signDueAt)}` : ''}
      </p>
      {doc.signedAt ? <p className="myhr-meta">Signed by {doc.signedName} on {nice(doc.signedAt)}</p> : null}
      {reading === doc.id ? (
        <div className="myhr-sign">
          {!sig.data?.hasSignature ? (
            <Note tone="info" title="Add your signature first">Go to My profile, draw or upload your signature once, then come back to sign.</Note>
          ) : (
            <>
              <p className="myhr-muted small">This signature will be placed on the document:</p>
              <img src={sig.data.dataUrl} alt="Your saved signature" style={{ maxHeight: 70, maxWidth: 260, background: '#fff', border: '1px solid rgba(0,0,102,.12)', borderRadius: 8, padding: 6 }} />
              <label className="myhr-check" style={{ display: 'flex', gap: 8, alignItems: 'flex-start', margin: '10px 0' }}>
                <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
                <span>I have read “{doc.title}” and I agree to sign it.</span>
              </label>
            </>
          )}
          <div className="myhr-row">
            <Btn onClick={() => setReading(null)}>Cancel</Btn>
            <Btn busy={busy === `open-${doc.id}`} onClick={() => act(`open-${doc.id}`, () => openBlob(client, `/documents/${doc.id}/file`))}>Open again</Btn>
            {sig.data?.hasSignature && (
              <Btn primary disabled={!agree} busy={busy === `sign-${doc.id}`} onClick={() => act(`sign-${doc.id}`, () => client.call(`/documents/${doc.id}/sign`, { method: 'POST', body: {} }), () => { setReading(null); r.reload(); onChange(); })}>
                Sign with my signature
              </Btn>
            )}
          </div>
        </div>
      ) : (
        <div className="myhr-row">
          <Btn busy={busy === `open-${doc.id}`} onClick={() => act(`open-${doc.id}`, () => openBlob(client, `/documents/${doc.id}/file`))}>Open</Btn>
          {doc.hasSignedCopy && <Btn busy={busy === `signed-${doc.id}`} onClick={() => act(`signed-${doc.id}`, () => openBlob(client, `/documents/${doc.id}/file?signed=1`))}>Signed copy</Btn>}
          {doc.requiresSignature && !doc.signedAt && (
            <Btn primary busy={busy === `read-${doc.id}`} onClick={() => act(`read-${doc.id}`, async () => { await openBlob(client, `/documents/${doc.id}/file`); setAgree(false); setReading(doc.id); })}>
              Read and sign
            </Btn>
          )}
        </div>
      )}
    </Card>
  );
  return (
    <div className="myhr-stack">
      {error && <Note tone="no">{error}</Note>}
      <AskedFor client={client} onChange={() => { r.reload(); onChange(); }} />
      {r.data.length === 0 && <Empty>No documents yet. HR adds contracts and letters here.</Empty>}
      {waiting.length > 0 && <h2 className="myhr-h2">To sign</h2>}
      {waiting.map(card)}
      {waiting.length > 0 && rest.length > 0 && <h2 className="myhr-h2">Your documents</h2>}
      {rest.map(card)}
    </div>
  );
}

function AskedFor({ client, onChange }: { client: MyHrClient; onChange: () => void }) {
  const r = useLoad<Any[]>(client, '/doc-requests');
  const { busy, error, act } = useAct();
  const open = (r.data ?? []).filter((x) => ['OPEN', 'REJECTED', 'SUBMITTED'].includes(x.status));
  if (open.length === 0) return null;
  const upload = (req: Any) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.pdf,.jpg,.jpeg,.png,.webp,.docx';
    input.onchange = async () => {
      const f = input.files?.[0];
      if (!f) return;
      await act(req.id, async () => client.call(`/doc-requests/${req.id}/upload`, { method: 'POST', body: { contentType: f.type, dataBase64: await toBase64(f) } }), () => { r.reload(); onChange(); });
    };
    input.click();
  };
  return (
    <>
      <h2 className="myhr-h2">HR has asked you for</h2>
      {error && <Note tone="no">{error}</Note>}
      {open.map((x) => (
        <Card key={x.id} accent={x.status !== 'SUBMITTED'} title={x.title} aside={<Pill status={x.status === 'SUBMITTED' ? 'PENDING_HR' : x.status === 'REJECTED' ? 'REJECTED' : 'ASSIGNED'} />}>
          {x.note && <p className="myhr-body">{x.note}</p>}
          <p className="myhr-meta">{x.dueAt ? `Please upload by ${nice(x.dueAt)}` : 'Please upload when you can'}{x.status === 'SUBMITTED' ? ' · uploaded, HR is checking it' : ''}</p>
          {x.status === 'REJECTED' && x.reviewNote && <Note tone="no" title="HR sent it back">{x.reviewNote}</Note>}
          {x.status !== 'SUBMITTED' && <div className="myhr-row"><Btn primary busy={busy === x.id} onClick={() => upload(x)}>Upload</Btn></div>}
        </Card>
      ))}
    </>
  );
}

const DOC_KIND: Record<string, string> = {
  OFFER_LETTER: 'Offer letter', CONTRACT: 'Contract', ID: 'ID', CERTIFICATE: 'Certificate', NDA: 'NDA', WARNING: 'Warning letter',
  RECEIPT: 'Receipt', CV: 'CV', ID_CARD: 'Staff ID card', COMPANY: 'Company document', OTHER: 'Other',
};

/* ── My profile: photo, ID, level, birthday, signature ───────────────────── */

function Avatar({ url, name, size = 40 }: { url?: string | null; name?: string | null; size?: number }) {
  const initials = (name ?? '?').split(/\s+/).filter(Boolean).slice(0, 2).map((x) => x[0]?.toUpperCase()).join('') || '?';
  return url ? (
    <img src={url} alt={name ? `${name}` : 'Profile photo'} width={size} height={size} style={{ width: size, height: size, borderRadius: '50%', objectFit: 'cover', border: '2px solid #fbac34' }} />
  ) : (
    <span aria-hidden style={{ width: size, height: size, borderRadius: '50%', background: '#000066', color: '#fbac34', display: 'inline-grid', placeItems: 'center', fontWeight: 800, fontSize: size / 2.6 }}>{initials}</span>
  );
}

function SignaturePad({ onSave, busy }: { onSave: (dataBase64: string) => void; busy: boolean }) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  const drawing = useRef(false);
  const [empty, setEmpty] = useState(true);
  const pos = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const c = ref.current!;
    const rect = c.getBoundingClientRect();
    return { x: ((e.clientX - rect.left) / rect.width) * c.width, y: ((e.clientY - rect.top) / rect.height) * c.height };
  };
  const start = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const ctx = ref.current?.getContext('2d');
    if (!ctx) return;
    ref.current!.setPointerCapture(e.pointerId);
    drawing.current = true;
    const p = pos(e);
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#0b0b33';
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
  };
  const move = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawing.current) return;
    const ctx = ref.current!.getContext('2d')!;
    const p = pos(e);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
    setEmpty(false);
  };
  const clear = () => {
    const c = ref.current;
    c?.getContext('2d')?.clearRect(0, 0, c.width, c.height);
    setEmpty(true);
  };
  return (
    <div>
      <canvas
        ref={ref}
        width={600}
        height={200}
        aria-label="Draw your signature"
        onPointerDown={start}
        onPointerMove={move}
        onPointerUp={() => (drawing.current = false)}
        onPointerLeave={() => (drawing.current = false)}
        style={{ width: '100%', maxWidth: 520, aspectRatio: '3 / 1', background: '#fff', border: '1.5px dashed rgba(0,0,102,.3)', borderRadius: 10, touchAction: 'none', cursor: 'crosshair' }}
      />
      <div className="myhr-row">
        <Btn onClick={clear}>Clear</Btn>
        <Btn primary disabled={empty} busy={busy} onClick={() => onSave(ref.current!.toDataURL('image/png').split(',')[1] ?? '')}>Save this signature</Btn>
      </div>
    </div>
  );
}

function MyAssets({ client }: { client: MyHrClient }) {
  const r = useLoad<Any[]>(client, '/assets');
  const { busy, error, act } = useAct();
  if (!r.data || r.data.length === 0) return null;
  return (
    <Card title="Company things you hold">
      {error && <Note tone="no">{error}</Note>}
      <ul className="myhr-list">
        {r.data.map((a) => (
          <li key={a.id}>
            <span><b>{a.description}</b> <span className="myhr-muted">· {a.kind} · tag {a.tag}{a.serial ? ` · serial ${a.serial}` : ''}</span></span>
            {a.acknowledgedAt ? (
              <span className="myhr-muted small">Confirmed {nice(a.acknowledgedAt)}</span>
            ) : (
              <Btn primary busy={busy === a.id} onClick={() => act(a.id, () => client.call(`/assets/${a.id}/acknowledge`, { method: 'POST', body: {} }), r.reload)}>I have this</Btn>
            )}
          </li>
        ))}
      </ul>
      <p className="myhr-muted small">Confirming records that you hold it. You hand everything back when you leave.</p>
    </Card>
  );
}

function Profile({ client, d, onChange, go }: { client: MyHrClient; d: Any; onChange: () => void; go: (s: Section) => void }) {
  const sig = useLoad<Any>(client, '/signature');
  const { busy, error, act } = useAct();
  const [dob, setDob] = useState('');
  const [mode, setMode] = useState<'draw' | 'upload'>('draw');
  const pickImage = (accept: string, max: number, run: (contentType: string, b64: string) => Promise<unknown>) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = accept;
    input.onchange = async () => {
      const f = input.files?.[0];
      if (!f) return;
      if (f.size > max) return act('x', () => Promise.reject(new Error(`That picture is too big (max ${Math.round(max / 1024 / 1024)} MB).`)));
      await act('upload', async () => run(f.type, await toBase64(f)));
    };
    input.click();
  };
  return (
    <div className="myhr-stack">
      {error && <Note tone="no">{error}</Note>}
      <Card title="Profile photo" aside={<span className="myhr-muted">Shown next to your name everywhere at Afrizonemart</span>}>
        <div className="myhr-row" style={{ alignItems: 'center' }}>
          <Avatar url={d.avatarUrl} name={d.name} size={88} />
          <Btn primary busy={busy === 'upload'} onClick={() => pickImage('image/png,image/jpeg,image/webp', 3 * 1024 * 1024, (ct, b64) => client.call('/avatar', { method: 'PUT', body: { contentType: ct, dataBase64: b64 } }).then(onChange))}>
            {d.avatarUrl ? 'Change photo' : 'Upload photo'}
          </Btn>
          {d.avatarUrl && <Btn busy={busy === 'rm'} onClick={() => act('rm', () => client.call('/avatar', { method: 'DELETE' }), onChange)}>Remove</Btn>}
        </div>
        <p className="myhr-muted small">A clear, recent photo of your face. JPG, PNG or WebP, under 3 MB.</p>
      </Card>

      <Card title="Your staff details">
        <dl className="myhr-dl">
          <dt>Staff ID</dt><dd>{d.employeeNo ?? 'Not set yet (HR adds it)'}</dd>
          <dt>Level</dt><dd>{d.level ?? 'Not set yet (HR adds it)'}</dd>
          <dt>Job title</dt><dd>{d.jobTitle ?? '—'}</dd>
          <dt>Department</dt><dd>{d.department ?? '—'}</dd>
          <dt>Date of birth</dt>
          <dd>
            {d.dateOfBirth ? (
              <>{nice(d.dateOfBirth)} <span className="myhr-muted small">(ask HR to correct it)</span></>
            ) : (
              <span className="myhr-row" style={{ margin: 0 }}>
                <input type="date" aria-label="Date of birth" value={dob} max={today()} onChange={(e) => setDob(e.target.value)} />
                <Btn primary disabled={!dob} busy={busy === 'dob'} onClick={() => act('dob', () => client.call('/file', { method: 'PATCH', body: { dateOfBirth: dob } }), onChange)}>Save</Btn>
              </span>
            )}
          </dd>
        </dl>
        <p className="myhr-muted small">Your birthday is used to celebrate you with the team. You can set it once; after that HR keeps it correct.</p>
      </Card>

      <Card title="Staff ID card" aside={d.idCard ? <Pill status="DONE" /> : undefined}>
        {d.idCard ? (
          <>
            <p className="myhr-meta">Designed by the brand team. Download it, print it and wear it at work.</p>
            <div className="myhr-row">
              <Btn primary busy={busy === 'id'} onClick={() => act('id', () => openBlob(client, `/documents/${d.idCard.id}/file`))}>Download my ID card</Btn>
            </div>
          </>
        ) : (
          <p className="myhr-meta">Your ID card will appear here once HR uploads it.</p>
        )}
      </Card>

      <MyAssets client={client} />

      <Card title="Your signature" aside={sig.data?.hasSignature ? <Pill status="DONE" /> : <Pill status="ASSIGNED" />}>
        <p className="myhr-meta">Saved once, then placed on every document you sign in My HR. Only you and HR can see it.</p>
        {sig.data?.hasSignature && <img src={sig.data.dataUrl} alt="Your saved signature" style={{ maxHeight: 90, maxWidth: 300, background: '#fff', border: '1px solid rgba(0,0,102,.12)', borderRadius: 8, padding: 8, display: 'block', marginBottom: 10 }} />}
        <div className="myhr-chips" role="radiogroup" aria-label="How to add your signature">
          <button type="button" role="radio" aria-checked={mode === 'draw'} className={mode === 'draw' ? 'on' : ''} onClick={() => setMode('draw')}>Draw it</button>
          <button type="button" role="radio" aria-checked={mode === 'upload'} className={mode === 'upload' ? 'on' : ''} onClick={() => setMode('upload')}>Upload a photo of it</button>
        </div>
        {mode === 'draw' ? (
          <SignaturePad busy={busy === 'sig'} onSave={(b64) => act('sig', () => client.call('/signature', { method: 'PUT', body: { contentType: 'image/png', dataBase64: b64 } }), () => { sig.reload(); onChange(); })} />
        ) : (
          <div className="myhr-row">
            <Btn primary busy={busy === 'upload'} onClick={() => pickImage('image/png,image/jpeg', 1024 * 1024, (ct, b64) => client.call('/signature', { method: 'PUT', body: { contentType: ct, dataBase64: b64 } }).then(() => { sig.reload(); onChange(); }))}>
              Choose image
            </Btn>
            <span className="myhr-muted small">Sign on white paper, take a clear photo, crop it close. PNG or JPG under 1 MB.</span>
          </div>
        )}
        {d.toSign > 0 && sig.data?.hasSignature && (
          <p className="myhr-meta">You have {d.toSign} document{d.toSign === 1 ? '' : 's'} to sign. <button type="button" className="myhr-link" onClick={() => go('docs')}>Sign now</button></p>
        )}
      </Card>
    </div>
  );
}

/* ── Claims ─────────────────────────────────────────────────────────────── */

const CLAIM_KINDS = [
  ['TRANSPORT', 'Transport'],
  ['PER_DIEM', 'Per diem'],
  ['ACCOMMODATION', 'Accommodation'],
  ['WELFARE', 'Welfare'],
  ['RELOCATION', 'Relocation'],
  ['OTHER', 'Other'],
] as const;

const RECEIPT_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
const MAX_RECEIPT = 6 * 1024 * 1024;

function toBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const fr = new FileReader();
    fr.onload = () => resolve(String(fr.result).split(',')[1] ?? '');
    fr.onerror = () => reject(new Error('Could not read that file'));
    fr.readAsDataURL(file);
  });
}

function Claims({ client }: { client: MyHrClient }) {
  const r = useLoad<Any[]>(client, '/claims');
  const [kind, setKind] = useState<string>('TRANSPORT');
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [receipts, setReceipts] = useState<{ id: string; name: string }[]>([]);
  const { busy, error, act, setError } = useAct();

  const addReceipt = (file: File | undefined) => {
    if (!file) return;
    if (!RECEIPT_TYPES.includes(file.type)) return setError('Receipts must be a photo (JPG, PNG, WebP) or a PDF.');
    if (file.size > MAX_RECEIPT) return setError('That file is over 6 MB. Take a smaller photo.');
    void act('upload', async () => {
      const doc = await client.call<Any>('/documents', {
        method: 'POST',
        body: { kind: 'RECEIPT', title: `Receipt ${today()}`, contentType: file.type, dataBase64: await toBase64(file) },
      });
      setReceipts((x) => [...x, { id: doc.id, name: file.name }]);
    });
  };

  return (
    <div className="myhr-stack">
      <Card title="New expense claim">
        <div className="myhr-chips" role="radiogroup" aria-label="Kind of claim">
          {CLAIM_KINDS.map(([k, l]) => (
            <button key={k} type="button" role="radio" aria-checked={kind === k} className={kind === k ? 'on' : ''} onClick={() => setKind(k)}>
              {l}
            </button>
          ))}
        </div>
        <div className="myhr-grid2">
          <Field label="What for">
            <input value={title} maxLength={160} onChange={(e) => setTitle(e.target.value)} placeholder="Transport to supplier visit, Kano" />
          </Field>
          <Field label="Amount (₦)">
            <input value={amount} inputMode="decimal" onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, ''))} placeholder="0.00" />
          </Field>
        </div>
        <div className="myhr-row start">
          <label className="myhr-btn">
            {busy === 'upload' ? 'Uploading…' : 'Add receipt'}
            <input type="file" accept={RECEIPT_TYPES.join(',')} hidden disabled={busy === 'upload'} onChange={(e) => { addReceipt(e.target.files?.[0]); e.target.value = ''; }} />
          </label>
          {receipts.map((x) => (
            <span key={x.id} className="myhr-pill info">
              {x.name}
            </span>
          ))}
        </div>
        {error && <Note tone="no">{error}</Note>}
        <div className="myhr-row">
          <Btn
            primary
            disabled={title.trim().length < 3 || !(Number(amount) > 0) || busy === 'upload'}
            busy={busy === 'send'}
            onClick={() =>
              act('send', () => client.call('/claims', { method: 'POST', body: { kind, title, amountKobo: Math.round(Number(amount) * 100), receiptIds: receipts.map((x) => x.id) } }), () => {
                setTitle('');
                setAmount('');
                setReceipts([]);
                r.reload();
              })
            }
          >
            Send claim
          </Btn>
        </div>
        <p className="myhr-muted small">Paid by bank transfer once your manager and HR approve.</p>
      </Card>

      <h2 className="myhr-h2">My claims</h2>
      {!r.data ? <Loading error={r.error} /> : r.data.length === 0 ? <Empty>No claims yet.</Empty> : null}
      {r.data?.map((c) => (
        <Card key={c.id} title={c.title} aside={<Pill status={c.status} />}>
          <p className="myhr-meta">
            <span className="myhr-money">{naira(c.amountKobo)}</span> · {nice(c.createdAt)}
            {c.paidRef ? ` · ref ${c.paidRef}` : ''}
          </p>
          {['PENDING_MANAGER', 'PENDING_HR'].includes(c.status) && (
            <div className="myhr-row">
              <Btn busy={busy === c.id} onClick={() => act(c.id, () => client.call(`/claims/${c.id}/cancel`, { method: 'POST', body: {} }), r.reload)}>
                Withdraw
              </Btn>
            </div>
          )}
        </Card>
      ))}
    </div>
  );
}

/* ── Reviews, queries, training, surveys ───────────────────────────────── */

function More({ client, onChange }: { client: MyHrClient; onChange: () => void }) {
  const queries = useLoad<Any[]>(client, '/queries');
  const reviews = useLoad<Any[]>(client, '/reviews');
  const training = useLoad<Any[]>(client, '/training');
  const surveys = useLoad<Any[]>(client, '/surveys');
  const celebrations = useLoad<Any[]>(client, '/celebrations');
  const [reply, setReply] = useState<Record<string, string>>({});
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [answers, setAnswers] = useState<Record<string, Record<string, string | number>>>({});
  const { busy, error, act } = useAct();
  const done = (fn: () => void) => () => { fn(); onChange(); };
  const party: Any[] = Array.isArray(celebrations.data) ? celebrations.data : [];

  return (
    <div className="myhr-stack">
      {error && <Note tone="no">{error}</Note>}

      <h2 className="myhr-h2">Queries</h2>
      {!queries.data ? <Loading error={queries.error} /> : queries.data.length === 0 ? <Empty>None.</Empty> : null}
      {queries.data?.map((q) => (
        <Card key={q.id} accent={!q.response && !q.closedAt} title={q.subject} aside={<span className="myhr-muted">{nice(q.createdAt)}</span>}>
          {q.responseDueAt && !q.response ? <p className="myhr-meta">Respond by {nice(q.responseDueAt)}</p> : null}
          <p className="myhr-body">{q.details}</p>
          {q.response ? (
            <p className="myhr-body quote">Your response: {q.response}</p>
          ) : !q.closedAt ? (
            <>
              <Field label="Your response">
                <textarea rows={4} value={reply[q.id] ?? ''} onChange={(e) => setReply({ ...reply, [q.id]: e.target.value })} />
              </Field>
              <div className="myhr-row">
                <Btn primary disabled={(reply[q.id] ?? '').trim().length < 10} busy={busy === q.id} onClick={() => act(q.id, () => client.call(`/queries/${q.id}/respond`, { method: 'POST', body: { response: reply[q.id] } }), done(queries.reload))}>
                  Send response
                </Btn>
              </div>
            </>
          ) : null}
          {q.closedAt ? <p className="myhr-meta">Outcome: {String(q.outcome ?? 'closed').replace(/_/g, ' ').toLowerCase()}</p> : null}
        </Card>
      ))}

      <h2 className="myhr-h2">Performance reviews</h2>
      {!reviews.data ? <Loading error={reviews.error} /> : reviews.data.length === 0 ? <Empty>No reviews open.</Empty> : null}
      {reviews.data?.map((rv) => (
        <Card key={rv.id} title={rv.cycleName} aside={<Pill status={rv.status} />}>
          {rv.status === 'SELF' && rv.cycleOpen ? (
            <>
              <Field label="How did the period go? What went well, what was hard, what do you need?">
                <textarea rows={5} value={notes[rv.id] ?? rv.selfNotes ?? ''} onChange={(e) => setNotes({ ...notes, [rv.id]: e.target.value })} />
              </Field>
              <div className="myhr-row">
                <Btn onClick={() => act(`save-${rv.id}`, () => client.call(`/reviews/${rv.id}`, { method: 'PUT', body: { goals: rv.goals ?? [], selfNotes: notes[rv.id] ?? rv.selfNotes ?? '', submit: false } }), reviews.reload)} busy={busy === `save-${rv.id}`}>
                  Save draft
                </Btn>
                <Btn primary busy={busy === rv.id} onClick={() => act(rv.id, () => client.call(`/reviews/${rv.id}`, { method: 'PUT', body: { goals: rv.goals ?? [], selfNotes: notes[rv.id] ?? rv.selfNotes ?? '', submit: true } }), done(reviews.reload))}>
                  Send to my manager
                </Btn>
              </div>
            </>
          ) : rv.status === 'DONE' ? (
            <p className="myhr-meta">
              Rating {rv.managerRating}/5{rv.managerNotes ? ` · ${rv.managerNotes}` : ''}
            </p>
          ) : (
            <p className="myhr-meta">With {rv.reviewerName ?? 'your manager'}.</p>
          )}
        </Card>
      ))}

      <h2 className="myhr-h2">Training</h2>
      {!training.data ? <Loading error={training.error} /> : training.data.length === 0 ? <Empty>Nothing assigned.</Empty> : null}
      {training.data?.map((t) => (
        <Card key={t.id} title={t.title} aside={<Pill status={t.status} />}>
          <p className="myhr-meta">
            {[t.provider, t.dueAt && `due ${nice(t.dueAt)}`, t.status === 'DONE' && `done ${nice(t.completedAt)}`].filter(Boolean).join(' · ') || ' '}
          </p>
          {t.status !== 'DONE' && (
            <div className="myhr-row">
              <Btn primary busy={busy === t.id} onClick={() => act(t.id, () => client.call(`/training/${t.id}/complete`, { method: 'POST', body: {} }), done(training.reload))}>
                I&apos;ve finished this
              </Btn>
            </div>
          )}
        </Card>
      ))}

      <h2 className="myhr-h2">Surveys</h2>
      <p className="myhr-muted small">Anonymous: your name isn&apos;t stored with your answers.</p>
      {!surveys.data ? <Loading error={surveys.error} /> : surveys.data.filter((x) => !x.answered).length === 0 ? <Empty>No surveys waiting.</Empty> : null}
      {surveys.data
        ?.filter((x) => !x.answered)
        .map((sv) => (
          <Card key={sv.id} title={sv.title}>
            {(sv.questions as Any[]).map((q) => (
              <div key={q.key} className="myhr-q">
                <p className="myhr-body">{q.text}</p>
                {q.type === 'SCALE' ? (
                  <div className="myhr-chips" role="radiogroup" aria-label={q.text}>
                    {[1, 2, 3, 4, 5].map((n) => (
                      <button key={n} type="button" role="radio" aria-checked={answers[sv.id]?.[q.key] === n} className={answers[sv.id]?.[q.key] === n ? 'on' : ''} onClick={() => setAnswers({ ...answers, [sv.id]: { ...answers[sv.id], [q.key]: n } })}>
                        {n}
                      </button>
                    ))}
                  </div>
                ) : (
                  <textarea rows={2} value={String(answers[sv.id]?.[q.key] ?? '')} onChange={(e) => setAnswers({ ...answers, [sv.id]: { ...answers[sv.id], [q.key]: e.target.value } })} />
                )}
              </div>
            ))}
            <div className="myhr-row">
              <Btn primary busy={busy === sv.id} onClick={() => act(sv.id, () => client.call(`/surveys/${sv.id}`, { method: 'POST', body: { answers: answers[sv.id] ?? {} } }), done(surveys.reload))}>
                Send answers
              </Btn>
            </div>
          </Card>
        ))}

      {party.length > 0 && (
        <>
          <h2 className="myhr-h2">Coming up</h2>
          <Card>
            <ul className="myhr-list compact">
              {party.map((c: Any, i: number) => (
                <li key={`${c.userId ?? c.name}-${i}`}>
                  <span>
                    {c.kind === 'ANNIVERSARY' ? '🎉' : '🎂'} {c.name}
                    {c.years ? ` · ${c.years} year${c.years === 1 ? '' : 's'} at AZM` : ''}
                  </span>
                  <span className="myhr-muted">{nice(c.date)}</span>
                </li>
              ))}
            </ul>
          </Card>
        </>
      )}
    </div>
  );
}

/* ── My team (managers) ─────────────────────────────────────────────────── */

function Team({ client }: { client: MyHrClient }) {
  const r = useLoad<Any>(client, '/team');
  const { busy, error, act } = useAct();
  const d = r.data;
  if (!d) return <Loading error={r.error} />;
  const decide = (kind: 'leave' | 'claims', id: string, approve: boolean) =>
    act(`${id}-${approve}`, () => client.call(`/team/${kind}/${id}/decide`, { method: 'POST', body: { approve } }), r.reload);

  return (
    <div className="myhr-stack">
      {error && <Note tone="no">{error}</Note>}
      <div className="myhr-tiles">
        <div className="myhr-tile">
          <span>People</span>
          <b>{d.people.length}</b>
          <small>report to you</small>
        </div>
        <div className="myhr-tile">
          <span>Leave to approve</span>
          <b>{d.leaveWaiting.length}</b>
        </div>
        <div className="myhr-tile">
          <span>Claims to approve</span>
          <b>{d.claimsWaiting.length}</b>
        </div>
      </div>

      <h2 className="myhr-h2">Leave to approve</h2>
      {d.leaveWaiting.length === 0 && <Empty>Nothing waiting.</Empty>}
      {d.leaveWaiting.map((l: Any) => (
        <Card key={l.id} title={`${l.name}: ${l.type}`}>
          <p className="myhr-meta">
            {nice(l.startDate)} → {nice(l.endDate)} · {l.days} day{l.days === 1 ? '' : 's'}
          </p>
          {l.reason ? <p className="myhr-body">{l.reason}</p> : null}
          <div className="myhr-row">
            <Btn busy={busy === `${l.id}-false`} onClick={() => decide('leave', l.id, false)}>
              Decline
            </Btn>
            <Btn primary busy={busy === `${l.id}-true`} onClick={() => decide('leave', l.id, true)}>
              Approve
            </Btn>
          </div>
        </Card>
      ))}

      <h2 className="myhr-h2">Claims to approve</h2>
      {d.claimsWaiting.length === 0 && <Empty>Nothing waiting.</Empty>}
      {d.claimsWaiting.map((c: Any) => (
        <Card key={c.id} title={`${c.name}: ${c.title}`}>
          <p className="myhr-meta">
            <span className="myhr-money">{naira(c.amountKobo)}</span> · {c.receiptIds?.length ?? 0} receipt(s)
          </p>
          <div className="myhr-row">
            <Btn busy={busy === `${c.id}-false`} onClick={() => decide('claims', c.id, false)}>
              Decline
            </Btn>
            <Btn primary busy={busy === `${c.id}-true`} onClick={() => decide('claims', c.id, true)}>
              Approve
            </Btn>
          </div>
        </Card>
      ))}

      <TeamOffline client={client} />

      <h2 className="myhr-h2">Off in the next 30 days</h2>
      {d.upcomingLeave.length === 0 ? (
        <Empty>Nobody.</Empty>
      ) : (
        <Card>
          <ul className="myhr-list compact">
            {d.upcomingLeave.map((l: Any) => (
              <li key={l.id}>
                <span>{l.name}</span>
                <span className="myhr-muted">
                  {nice(l.startDate)} → {nice(l.endDate)}
                </span>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {d.reviews.length > 0 && <h2 className="myhr-h2">Reviews to finish</h2>}
      {d.reviews.map((rv: Any) => (
        <ManagerReview key={rv.id} client={client} rv={rv} onDone={r.reload} />
      ))}
    </div>
  );
}

/* ── Requests: letters, bank/NIN, resignation, concerns ───────────────────── */

const LETTER_KINDS = [
  ['EMPLOYMENT', 'Employment confirmation'],
  ['REFERENCE', 'Reference letter'],
  ['BANK', 'Letter for a bank'],
  ['VISA', 'Letter for a visa / embassy'],
  ['OTHER', 'Something else'],
] as const;
const CONCERN_KINDS = [
  ['CONDUCT', 'Behaviour at work'],
  ['SAFETY', 'Safety'],
  ['PAY', 'Pay'],
  ['DISCRIMINATION', 'Unfair treatment'],
  ['FRAUD', 'Fraud or theft'],
  ['OTHER', 'Something else'],
] as const;

function Requests({ client }: { client: MyHrClient }) {
  const letters = useLoad<Any[]>(client, '/letters');
  const changes = useLoad<Any[]>(client, '/changes');
  const resign = useLoad<Any[]>(client, '/resignation');
  const { busy, error, act } = useAct();
  const [letter, setLetter] = useState<{ kind: string; purpose: string; addressee: string } | null>(null);
  const [change, setChange] = useState<Any | null>(null);
  const [leaving, setLeaving] = useState<{ lastDay: string; reason: string } | null>(null);
  const [concern, setConcern] = useState<{ category: string; message: string; anonymous: boolean } | null>(null);
  const [code, setCode] = useState<string | null>(null);
  const [lookup, setLookup] = useState('');
  const [found, setFound] = useState<Any | null>(null);
  const openResignation = (resign.data ?? []).find((x) => x.status === 'SUBMITTED');

  return (
    <div className="myhr-stack">
      {error && <Note tone="no">{error}</Note>}

      <Card title="Ask for a letter" aside={!letter && <button type="button" className="myhr-link" onClick={() => setLetter({ kind: 'EMPLOYMENT', purpose: '', addressee: '' })}>New request</button>}>
        <p className="myhr-meta">Employment confirmation, a reference, a letter for your bank or a visa. HR prepares it, signs it, and it appears in your Documents.</p>
        {letter && (
          <>
            <div className="myhr-chips" role="radiogroup" aria-label="Kind of letter">
              {LETTER_KINDS.map(([k, l]) => (
                <button key={k} type="button" role="radio" aria-checked={letter.kind === k} className={letter.kind === k ? 'on' : ''} onClick={() => setLetter({ ...letter, kind: k })}>{l}</button>
              ))}
            </div>
            <Field label="What it’s for"><input value={letter.purpose} onChange={(e) => setLetter({ ...letter, purpose: e.target.value })} placeholder="e.g. Opening a salary account at GTBank" /></Field>
            <Field label="Addressed to (optional)"><input value={letter.addressee} onChange={(e) => setLetter({ ...letter, addressee: e.target.value })} placeholder="e.g. The Branch Manager, GTBank Ikeja" /></Field>
            <div className="myhr-row">
              <Btn onClick={() => setLetter(null)}>Cancel</Btn>
              <Btn primary disabled={letter.purpose.trim().length < 5} busy={busy === 'letter'} onClick={() => act('letter', () => client.call('/letters', { method: 'POST', body: { kind: letter.kind, purpose: letter.purpose, addressee: letter.addressee || undefined } }), () => { setLetter(null); letters.reload(); })}>Send to HR</Btn>
            </div>
          </>
        )}
        {(letters.data ?? []).length > 0 && (
          <ul className="myhr-list compact">
            {letters.data!.map((l) => (
              <li key={l.id}><span>{l.label} · {nice(l.createdAt)}{l.hrNote ? ` · ${l.hrNote}` : ''}</span><Pill status={l.status === 'ISSUED' ? 'DONE' : l.status === 'DECLINED' ? 'REJECTED' : 'PENDING_HR'} /></li>
            ))}
          </ul>
        )}
      </Card>

      <Card title="Change your bank account or NIN" aside={!change && <button type="button" className="myhr-link" onClick={() => setChange({ kind: 'BANK' })}>Request a change</button>}>
        <p className="myhr-meta">For your protection, HR checks with you first and a second person approves before your pay goes to a new account.</p>
        {change && (
          <>
            <div className="myhr-chips" role="radiogroup" aria-label="What to change">
              {(['BANK', 'NIN'] as const).map((k) => (
                <button key={k} type="button" role="radio" aria-checked={change.kind === k} className={change.kind === k ? 'on' : ''} onClick={() => setChange({ kind: k })}>{k === 'BANK' ? 'Bank account' : 'NIN'}</button>
              ))}
            </div>
            {change.kind === 'BANK' ? (
              <div className="myhr-row">
                <Field label="Bank"><input value={change.bankName ?? ''} onChange={(e) => setChange({ ...change, bankName: e.target.value })} /></Field>
                <Field label="Account number"><input inputMode="numeric" maxLength={10} value={change.accountNumber ?? ''} onChange={(e) => setChange({ ...change, accountNumber: e.target.value.replace(/\D/g, '') })} /></Field>
                <Field label="Account name"><input value={change.accountName ?? ''} onChange={(e) => setChange({ ...change, accountName: e.target.value })} /></Field>
              </div>
            ) : (
              <Field label="NIN (11 digits)"><input inputMode="numeric" maxLength={11} value={change.nin ?? ''} onChange={(e) => setChange({ ...change, nin: e.target.value.replace(/\D/g, '') })} /></Field>
            )}
            <div className="myhr-row">
              <Btn onClick={() => setChange(null)}>Cancel</Btn>
              <Btn primary busy={busy === 'change'} onClick={() => act('change', () => client.call('/changes', { method: 'POST', body: change }), () => { setChange(null); changes.reload(); })}>Send to HR</Btn>
            </div>
          </>
        )}
        {(changes.data ?? []).length > 0 && (
          <ul className="myhr-list compact">
            {changes.data!.map((c) => (
              <li key={c.id}>
                <span>{c.kind === 'BANK' ? `${c.values?.bankName ?? ''} ${c.values?.accountNumber ?? ''}` : `NIN ${c.values?.nin ?? ''}`} · {nice(c.createdAt)}</span>
                <Pill status={c.status === 'APPROVED' ? 'APPROVED' : c.status === 'REJECTED' || c.status === 'WITHDRAWN' ? 'REJECTED' : 'PENDING_HR'} />
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card title="Raise a concern" aside={!concern && <button type="button" className="myhr-link" onClick={() => { setCode(null); setConcern({ category: 'CONDUCT', message: '', anonymous: true }); }}>Raise one</button>}>
        <p className="myhr-meta">Something wrong at work? Tell HR’s heads. You can stay anonymous: you get a code to read their reply.</p>
        {code && <Note tone="ok" title={`Your code: ${code}`}>Keep it. Enter it below later to read HR’s reply. We can’t show it to you again.</Note>}
        {concern && (
          <>
            <div className="myhr-chips" role="radiogroup" aria-label="Type of concern">
              {CONCERN_KINDS.map(([k, l]) => (
                <button key={k} type="button" role="radio" aria-checked={concern.category === k} className={concern.category === k ? 'on' : ''} onClick={() => setConcern({ ...concern, category: k })}>{l}</button>
              ))}
            </div>
            <Field label="What happened"><textarea rows={5} value={concern.message} onChange={(e) => setConcern({ ...concern, message: e.target.value })} /></Field>
            <label style={{ display: 'flex', gap: 8, alignItems: 'center', margin: '8px 0' }}>
              <input type="checkbox" checked={concern.anonymous} onChange={(e) => setConcern({ ...concern, anonymous: e.target.checked })} />
              <span>Keep me anonymous (HR won’t see who sent it)</span>
            </label>
            <div className="myhr-row">
              <Btn onClick={() => setConcern(null)}>Cancel</Btn>
              <Btn primary disabled={concern.message.trim().length < 10} busy={busy === 'concern'} onClick={() => act('concern', async () => { const r = await client.call<{ code: string }>('/concerns', { method: 'POST', body: concern }); setCode(r.code); setConcern(null); })}>Send</Btn>
            </div>
          </>
        )}
        <div className="myhr-row" style={{ alignItems: 'flex-end' }}>
          <Field label="Read a reply"><input value={lookup} onChange={(e) => setLookup(e.target.value.toUpperCase())} placeholder="Your code" /></Field>
          <Btn disabled={lookup.length < 6} busy={busy === 'lookup'} onClick={() => act('lookup', async () => setFound(await client.call(`/concerns/${encodeURIComponent(lookup)}`)))}>Check</Btn>
        </div>
        {found && <p className="myhr-body">{found.response ? `HR: ${found.response}` : 'HR has your concern and hasn’t replied yet.'} <span className="myhr-muted small">({String(found.status).replace('_', ' ').toLowerCase()})</span></p>}
      </Card>

      <Card title="Resign">
        {openResignation ? (
          <>
            <p className="myhr-meta">You told HR your last day is {nice(openResignation.lastDay)}. HR will contact you.</p>
            <div className="myhr-row"><Btn busy={busy === 'withdraw'} onClick={() => act('withdraw', () => client.call(`/resignation/${openResignation.id}/withdraw`, { method: 'POST', body: {} }), resign.reload)}>Withdraw my resignation</Btn></div>
          </>
        ) : leaving ? (
          <>
            <p className="myhr-meta">Please talk to your manager too. Your contract says how much notice you give.</p>
            <Field label="Your last day"><input type="date" min={today()} value={leaving.lastDay} onChange={(e) => setLeaving({ ...leaving, lastDay: e.target.value })} /></Field>
            <Field label="Anything you’d like HR to know (optional)"><textarea rows={3} value={leaving.reason} onChange={(e) => setLeaving({ ...leaving, reason: e.target.value })} /></Field>
            <div className="myhr-row">
              <Btn onClick={() => setLeaving(null)}>Cancel</Btn>
              <Btn primary disabled={!leaving.lastDay} busy={busy === 'resign'} onClick={() => act('resign', () => client.call('/resignation', { method: 'POST', body: { lastDay: leaving.lastDay, reason: leaving.reason || undefined } }), () => { setLeaving(null); resign.reload(); })}>Send my resignation</Btn>
            </div>
          </>
        ) : (
          <>
            <p className="myhr-meta">If you’ve decided to leave, tell HR here. HR confirms your last day and arranges handover and final pay.</p>
            <div className="myhr-row"><Btn onClick={() => setLeaving({ lastDay: '', reason: '' })}>I want to resign</Btn></div>
          </>
        )}
      </Card>
    </div>
  );
}

/* ── People: the staff directory ──────────────────────────────────────────── */

/** Who you report to: one card per department (main first), and what each person approves. */
function MyManagers({ d, go }: { d: Any; go: (s: Section) => void }) {
  const list: Any[] = d.managers ?? (d.managerName ? [{ role: 'MAIN', department: d.department, sharePct: 100, person: { name: d.managerName }, approves: '' }] : []);
  if (!list.length) return null;
  const label: Record<string, string> = { MAIN: 'Your manager', DEPARTMENT: 'Also your manager', SUPERVISOR: 'Your supervisor' };
  return (
    <Card title={list.length > 1 ? 'Who you report to' : 'Your manager'} aside={<button type="button" className="myhr-link" onClick={() => go('people')}>See the org chart</button>}>
      <ul className="myhr-mgrs">
        {list.map((m, i) => (
          <li key={i}>
            <Avatar url={m.person?.avatarUrl} name={m.person?.name ?? '?'} size={52} />
            <div style={{ minWidth: 0 }}>
              <span className="myhr-eyebrow">
                {label[m.role] ?? 'Manager'}
                {m.role !== 'SUPERVISOR' && list.length > 1 ? ` · ${m.department} · ${m.sharePct}% of your time` : m.role === 'MAIN' && m.department ? ` · ${m.department}` : ''}
              </span>
              {m.person ? (
                <>
                  <b style={{ display: 'block' }}>{m.person.name}</b>
                  <span className="myhr-muted small">
                    {m.person.jobTitle ?? ''}
                    {m.person.email ? (
                      <>
                        {m.person.jobTitle ? ' · ' : ''}
                        <a href={`mailto:${m.person.email}`}>{m.person.email}</a>
                      </>
                    ) : null}
                  </span>
                </>
              ) : (
                <b style={{ display: 'block' }}>No manager set yet: HR will add one</b>
              )}
              {m.approves && <p className="myhr-muted small" style={{ margin: '4px 0 0' }}>{m.approves}</p>}
            </div>
          </li>
        ))}
      </ul>
    </Card>
  );
}

function People({ client, me }: { client: MyHrClient; me?: string | null }) {
  const r = useLoad<Any[]>(client, '/directory');
  const [view, setView] = useState<'list' | 'chart'>('list');
  const [q, setQ] = useState('');
  const [dept, setDept] = useState('');
  if (!r.data) return <Loading error={r.error} />;
  const linesOf = (p: Any): Any[] => p.lines ?? [{ department: p.department, managerName: p.managerName }];
  const depts = Array.from(new Set(r.data.flatMap((p) => linesOf(p).map((l) => l.department)).filter(Boolean))).sort() as string[];
  const shown = r.data.filter((p) => (!dept || linesOf(p).some((l) => l.department === dept)) && (!q || `${p.name} ${p.jobTitle ?? ''} ${p.department ?? ''}`.toLowerCase().includes(q.toLowerCase())));
  return (
    <div className="myhr-stack">
      <div className="myhr-seg" role="tablist" aria-label="View">
        <button type="button" role="tab" aria-selected={view === 'list'} className={view === 'list' ? 'on' : ''} onClick={() => setView('list')}>Directory</button>
        <button type="button" role="tab" aria-selected={view === 'chart'} className={view === 'chart' ? 'on' : ''} onClick={() => setView('chart')}>Org chart</button>
      </div>
      {view === 'chart' ? (
        <OrgChart people={r.data} me={me} />
      ) : (
        <>
          <div className="myhr-row">
            <Field label="Search"><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name, job or team" /></Field>
            <Field label="Department">
              <select value={dept} onChange={(e) => setDept(e.target.value)}>
                <option value="">Everyone</option>
                {depts.map((x) => <option key={x}>{x}</option>)}
              </select>
            </Field>
          </div>
          <p className="myhr-muted small">{shown.length} of {r.data.length} people</p>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(240px, 100%), 1fr))', gap: 10 }}>
            {shown.map((p) => {
              const ls = linesOf(p).filter((l) => l.managerName);
              return (
                <div key={p.userId} className="myhr-card" style={{ display: 'flex', gap: 12, alignItems: 'center', padding: 12 }}>
                  <Avatar url={p.avatarUrl} name={p.name} size={48} />
                  <div style={{ minWidth: 0 }}>
                    <b style={{ display: 'block' }}>{p.name}{me && p.email === me ? ' (you)' : ''}</b>
                    <span className="myhr-muted small">{[p.jobTitle, p.department].filter(Boolean).join(' · ') || '—'}</span>
                    {ls.map((l, i) => (
                      <span key={i} className="myhr-muted small" style={{ display: 'block' }}>
                        Reports to {l.managerName}{ls.length > 1 ? ` (${l.department})` : ''}
                      </span>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}

/**
 * The organogram, built from each person's department lines. Top = people
 * with no manager. Someone in two departments shows under both managers; the
 * second place is tagged and doesn't repeat their own team. Opens on your
 * branch; everything can be expanded or closed.
 */
function OrgChart({ people, me }: { people: Any[]; me?: string | null }) {
  const [mode, setMode] = useState<'mine' | 'all' | 'none'>('mine');
  const byId = new Map<string, Any>(people.map((p) => [p.userId, p]));
  const lines = (p: Any): Any[] => p.lines ?? [{ department: p.department, managerId: p.managerId, isPrimary: true, sharePct: 100 }];
  const mainLine = (p: Any): Any => lines(p).find((l) => l.isPrimary) ?? lines(p)[0];
  const kids = new Map<string, { p: Any; l: Any }[]>();
  for (const p of people) {
    for (const l of lines(p)) {
      if (!l.managerId || !byId.has(l.managerId) || l.managerId === p.userId) continue;
      const xs = kids.get(l.managerId) ?? [];
      xs.push({ p, l });
      kids.set(l.managerId, xs);
    }
  }
  for (const xs of Array.from(kids.values())) xs.sort((a, b) => Number(b.l.isPrimary) - Number(a.l.isPrimary) || String(a.p.name).localeCompare(String(b.p.name)));
  const roots = people.filter((p) => {
    const m = mainLine(p)?.managerId;
    return !m || !byId.has(m) || m === p.userId;
  });
  const meP = me ? people.find((p) => p.email === me) : undefined;
  // My chain up to the top opens by default.
  const path = new Set<string>();
  for (let cur: Any = meP, guard = 0; cur && guard < 50; guard++) {
    path.add(cur.userId);
    const m = mainLine(cur)?.managerId;
    cur = m && !path.has(m) ? byId.get(m) : undefined;
  }
  const teamSize = (id: string, seen: Set<string> = new Set()): number => {
    if (seen.has(id)) return 0;
    seen.add(id);
    return (kids.get(id) ?? []).filter((k) => k.l.isPrimary).reduce((a, k) => a + 1 + teamSize(k.p.userId, seen), 0);
  };

  const node = (p: Any, l: Any | undefined, depth: number, trail: Set<string>): ReactNode => {
    const second = !!l && !l.isPrimary;
    const children = second || trail.has(p.userId) ? [] : kids.get(p.userId) ?? [];
    const isMe = meP?.userId === p.userId;
    const open = mode === 'all' || (mode === 'mine' && (depth === 0 || path.has(p.userId)));
    const size = children.length ? teamSize(p.userId) : 0;
    const card = (
      <span className={`myhr-org-card${isMe ? ' me' : ''}`} id={isMe && !second ? 'myhr-org-me' : undefined}>
        <Avatar url={p.avatarUrl} name={p.name} size={40} />
        <span style={{ minWidth: 0 }}>
          <b>{p.name}{isMe ? ' (you)' : ''}</b>
          <span className="myhr-muted small" style={{ display: 'block' }}>{[p.jobTitle, (l ?? mainLine(p))?.department].filter(Boolean).join(' · ') || '—'}</span>
          {second && <span className="myhr-org-tag">Second department · {l.sharePct}% here</span>}
          {size > 0 && <span className="myhr-muted small" style={{ display: 'block' }}>{size} in their team</span>}
        </span>
      </span>
    );
    const next = new Set(trail).add(p.userId);
    return (
      <li key={`${p.userId}-${l?.department ?? 'top'}`}>
        {children.length ? (
          <details open={open}>
            <summary>{card}</summary>
            <ul>{children.map((k) => node(k.p, k.l, depth + 1, next))}</ul>
          </details>
        ) : (
          card
        )}
      </li>
    );
  };

  return (
    <div className="myhr-stack">
      <div className="myhr-row start" style={{ gap: 8, flexWrap: 'wrap' }}>
        <Btn primary={mode === 'mine'} onClick={() => setMode('mine')}>My branch</Btn>
        <Btn primary={mode === 'all'} onClick={() => setMode('all')}>Open everything</Btn>
        <Btn primary={mode === 'none'} onClick={() => setMode('none')}>Close all</Btn>
        {meP && <Btn onClick={() => document.getElementById('myhr-org-me')?.scrollIntoView({ behavior: 'smooth', block: 'center' })}>Find me</Btn>}
      </div>
      <p className="myhr-muted small">Tap a person to open or close their team. Someone who works in two departments shows under both managers.</p>
      <div className="myhr-org" key={mode}>
        <ul>{roots.map((p) => node(p, undefined, 0, new Set()))}</ul>
      </div>
    </div>
  );
}

function TeamOffline({ client }: { client: MyHrClient }) {
  const r = useLoad<Any[]>(client, '/team/offline');
  const { busy, error, act } = useAct();
  if (!r.data || r.data.length === 0) return null;
  return (
    <>
      <h2 className="myhr-h2">Worked-offline hours to confirm</h2>
      {error && <Note tone="no">{error}</Note>}
      {r.data.map((c: Any) => (
        <Card key={c.id} title={`${c.name ?? 'Someone'}: ${(c.minutes / 60).toFixed(1)} h on ${nice(c.date)}`}>
          <p className="myhr-body">{c.reason}</p>
          <div className="myhr-row">
            <Btn busy={busy === `${c.id}-n`} onClick={() => act(`${c.id}-n`, () => client.call(`/team/offline/${c.id}/decide`, { method: 'POST', body: { approve: false } }), r.reload)}>Decline</Btn>
            <Btn primary busy={busy === `${c.id}-y`} onClick={() => act(`${c.id}-y`, () => client.call(`/team/offline/${c.id}/decide`, { method: 'POST', body: { approve: true } }), r.reload)}>Confirm hours</Btn>
          </div>
        </Card>
      ))}
    </>
  );
}

/* ── My workdays (Workday Ledger) ─────────────────────────────────────────── */

const DAY_TONE: Record<string, { label: string; bg: string }> = {
  PRESENT: { label: 'Full day', bg: '#2fa152' },
  LATE: { label: 'Late start', bg: '#fbac34' },
  PARTIAL: { label: 'Part day', bg: '#f6d79c' },
  ABSENT: { label: 'Absent', bg: '#c0392b' },
  LEAVE: { label: 'Leave', bg: '#2d5ba8' },
  HOLIDAY: { label: 'Holiday', bg: '#1f6f4a' },
  OFF: { label: 'Day off', bg: '#e5e3ee' },
  TODAY: { label: 'Today', bg: '#ffffff' },
  FUTURE: { label: '', bg: 'transparent' },
  BEFORE_START: { label: '', bg: 'transparent' },
};
const MODE_TEXT: Record<string, string> = {
  DESK: 'Your day counts the time you’re active in Afrizonemart admins, plus any clock-in, approved offsite hours and confirmed offline hours.',
  SITE: 'Clock in when you arrive at your site and out when you leave. Only time clocked in at your site counts (your location is checked once, at clock-in).',
  FIELD: 'Clock in when you start work, wherever you are, and out when you finish. Approved offsite hours also count.',
  FLEX: 'Your days count admin time and clock-ins, plus the estimate of each weekly-plan item you finish and your manager approves.',
};
const hm = (min: number) => `${Math.floor(min / 60)}h ${String(Math.round(min % 60)).padStart(2, '0')}m`;

function getPosition(): Promise<{ lat: number; lng: number } | null> {
  if (typeof navigator === 'undefined' || !navigator.geolocation) return Promise.resolve(null);
  return new Promise((resolve) =>
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude }),
      () => resolve(null),
      { enableHighAccuracy: true, timeout: 12_000, maximumAge: 60_000 },
    ),
  );
}

function Workdays({ client }: { client: MyHrClient }) {
  const clock = useLoad<Any>(client, '/clock');
  const days = useLoad<Any>(client, '/workdays');
  const { busy, error, act, setError } = useAct();
  const [claim, setClaim] = useState<{ date: string; hours: string; reason: string } | null>(null);
  const c = clock.data;
  const reload = () => { clock.reload(); days.reload(); };

  const press = async (action: 'in' | 'out') => {
    let pos: { lat: number; lng: number } | null = null;
    if (action === 'in') {
      pos = await getPosition();
      if (!pos && c?.needsLocation) return setError('Please allow location: your role clocks in at your work site.');
    }
    await act(action, () => client.call('/clock', { method: 'POST', body: { action, ...(pos ?? {}) } }), reload);
  };

  return (
    <div className="myhr-stack">
      {error && <Note tone="no">{error}</Note>}
      {!c ? (
        <Loading error={clock.error} />
      ) : (
        <Card accent title={c.clockedInAt ? 'You’re clocked in' : 'Not clocked in'} aside={c.site ? <span className="myhr-muted">Site: {c.site.name}</span> : undefined}>
          <p className="myhr-meta">
            {c.clockedInAt ? `Since ${new Date(c.clockedInAt).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}` : 'Clock in when you start work.'}
            {c.atSite === false ? ' · away from your site, so this time doesn’t count for Site mode' : ''}
            {c.today ? ` · today so far: ${hm(c.today.creditedMin)}` : ''}
          </p>
          <div className="myhr-row">
            {c.clockedInAt ? (
              <Btn primary busy={busy === 'out'} onClick={() => press('out')}>Clock out</Btn>
            ) : (
              <Btn primary busy={busy === 'in'} onClick={() => press('in')}>Clock in</Btn>
            )}
          </div>
          <p className="myhr-muted small">{MODE_TEXT[c.mode] ?? MODE_TEXT.DESK}</p>
        </Card>
      )}

      {!days.data ? (
        <Loading error={days.error} />
      ) : (
        <Card title="Last 30 days" aside={<span className="myhr-muted">A full day is {hm(days.data.presentMinutes)}</span>}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, margin: '6px 0 10px' }}>
            {days.data.days.map((x: Any) => (
              <span
                key={x.date}
                title={`${nice(x.date)}: ${DAY_TONE[x.status]?.label || x.status}${x.creditedMin ? ` · ${hm(x.creditedMin)}` : ''}${x.flags?.length ? ` · ${x.flags.join('; ')}` : ''}`}
                style={{ width: 18, height: 18, borderRadius: 4, background: DAY_TONE[x.status]?.bg ?? '#eee', border: x.status === 'TODAY' ? '2px solid #000066' : x.flags?.length ? '2px solid #c0392b' : '1px solid rgba(0,0,102,.08)' }}
              />
            ))}
          </div>
          <p className="myhr-muted small">
            {Object.entries(DAY_TONE).filter(([, v]) => v.label && v.label !== 'Today').map(([, v]) => v.label).join(' · ')}. Hover a day for the hours counted.
          </p>
          <ul className="myhr-list compact">
            {days.data.days.filter((x: Any) => x.status === 'PARTIAL' || x.status === 'ABSENT').slice(-6).reverse().map((x: Any) => (
              <li key={x.date}>
                <span>{nice(x.date)}: {DAY_TONE[x.status].label} ({hm(x.creditedMin)})</span>
                <button type="button" className="myhr-link" onClick={() => setClaim({ date: x.date, hours: '', reason: '' })}>I worked offline</button>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Card title="Worked offline?" aside={!claim && <button type="button" className="myhr-link" onClick={() => setClaim({ date: today(), hours: '', reason: '' })}>Add hours</button>}>
        <p className="myhr-meta">Meetings, calls, store visits: work the system can’t see. Your manager confirms it, then it counts. Within 14 days.</p>
        {claim && (
          <>
            <div className="myhr-row">
              <Field label="Day"><input type="date" value={claim.date} max={today()} onChange={(e) => setClaim({ ...claim, date: e.target.value })} /></Field>
              <Field label="Hours"><input type="number" min={0.25} max={12} step={0.25} value={claim.hours} onChange={(e) => setClaim({ ...claim, hours: e.target.value })} /></Field>
            </div>
            <Field label="What you did"><textarea rows={3} value={claim.reason} onChange={(e) => setClaim({ ...claim, reason: e.target.value })} /></Field>
            <div className="myhr-row">
              <Btn onClick={() => setClaim(null)}>Cancel</Btn>
              <Btn primary disabled={!claim.hours || claim.reason.trim().length < 5} busy={busy === 'claim'} onClick={() => act('claim', () => client.call('/workdays/offline', { method: 'POST', body: { date: claim.date, minutes: Math.round(Number(claim.hours) * 60), reason: claim.reason } }), () => { setClaim(null); days.reload(); })}>
                Send to my manager
              </Btn>
            </div>
          </>
        )}
        {days.data?.credits?.length > 0 && (
          <ul className="myhr-list compact">
            {days.data.credits.map((x: Any) => (
              <li key={x.id}>
                <span>{nice(x.date)} · {hm(x.minutes)}</span>
                <Pill status={x.status === 'PENDING' ? 'PENDING_MANAGER' : x.status} />
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}

function ManagerReview({ client, rv, onDone }: { client: MyHrClient; rv: Any; onDone: () => void }) {
  const [notes, setNotes] = useState(rv.managerNotes ?? '');
  const [rating, setRating] = useState<number>(rv.managerRating ?? 3);
  const { busy, error, act } = useAct();
  return (
    <Card title={`${rv.name} · ${rv.cycleName}`} aside={<Pill status={rv.status} />}>
      {rv.status === 'SELF' ? <p className="myhr-meta">Their self review isn&apos;t in yet. You can still write yours.</p> : null}
      {rv.selfNotes ? <p className="myhr-body quote">They wrote: {rv.selfNotes}</p> : null}
      <Field label="Your notes">
        <textarea rows={4} value={notes} onChange={(e) => setNotes(e.target.value)} />
      </Field>
      <p className="myhr-muted small">Overall rating: 1 is below expectations, 5 is outstanding.</p>
      <div className="myhr-chips" role="radiogroup" aria-label="Overall rating">
        {[1, 2, 3, 4, 5].map((n) => (
          <button key={n} type="button" role="radio" aria-checked={rating === n} className={rating === n ? 'on' : ''} onClick={() => setRating(n)}>
            {n}
          </button>
        ))}
      </div>
      {error && <Note tone="no">{error}</Note>}
      <div className="myhr-row">
        <Btn primary disabled={notes.trim().length < 3} busy={busy === 'done'} onClick={() => act('done', () => client.call(`/team/reviews/${rv.id}`, { method: 'PUT', body: { goals: rv.goals ?? [], managerNotes: notes, managerRating: rating, submit: true } }), onDone)}>
          Finish review
        </Btn>
      </div>
    </Card>
  );
}
