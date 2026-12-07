/**
 * My HR on the phone, part 2 (2026-12-04): the same features as the web My HR.
 *   Workdays  clock in/out (location for Site staff), last 30 days, worked offline
 *   Profile   photo, staff ID/level, ID card, birthday, signature (drawn), assets
 *   Requests  letters, bank/NIN change, concerns, resignation
 *   People    staff directory
 * plus the read-and-sign and payslip PDF/question helpers MyHr.tsx uses.
 * Everything goes through /api/staff/hr/* (the staff-workspace allow-list).
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Image, Linking, PanResponder, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import * as ImagePicker from 'expo-image-picker';
import * as Location from 'expo-location';
import { obColors } from '../onboarding/onboardingTheme';
import { staffCall, staffOpenFile } from '../lib/staff';

/* eslint-disable @typescript-eslint/no-explicit-any */
type Any = any;

const msg = (e: unknown, f: string) => (e instanceof Error ? e.message : f);
const nice = (d?: string | null) => (d ? new Date(d.length === 10 ? `${d}T00:00:00Z` : d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }) : '—');
const hm = (min: number) => `${Math.floor(min / 60)}h ${String(Math.round(min % 60)).padStart(2, '0')}m`;
const todayKey = () => new Date().toISOString().slice(0, 10);

function useLoad<T>(path: string) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(() => {
    setError(null);
    staffCall<T>(path).then(setData).catch((e) => setError(msg(e, 'Could not load')));
  }, [path]);
  useEffect(load, [load]);
  return { data, error, reload: load };
}

function Btn({ label, onPress, primary, disabled }: { label: string; onPress?: () => void; primary?: boolean; disabled?: boolean }) {
  return (
    <Pressable onPress={onPress} disabled={disabled} accessibilityRole="button" style={[s.small, primary && s.smallOn, disabled && { opacity: 0.5 }]}>
      <Text style={[s.smallText, primary && s.smallTextOn]}>{label}</Text>
    </Pressable>
  );
}

export function Avatar({ url, name, size = 44 }: { url?: string | null; name?: string | null; size?: number }) {
  const ini = (name ?? '?').split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join('') || '?';
  return url ? (
    <Image source={{ uri: url }} style={{ width: size, height: size, borderRadius: size / 2, borderWidth: 2, borderColor: obColors.gold }} accessibilityLabel={name ? `${name}` : 'Photo'} />
  ) : (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: obColors.navy, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ color: obColors.gold, fontWeight: '800', fontSize: size / 2.6 }}>{ini}</Text>
    </View>
  );
}

// ── Workdays ────────────────────────────────────────────────────────────────

const TONE: Record<string, [string, string]> = {
  PRESENT: ['Full day', '#2fa152'], LATE: ['Late start', '#fbac34'], PARTIAL: ['Part day', '#f6d79c'], ABSENT: ['Absent', '#c0392b'],
  LEAVE: ['Leave', '#2d5ba8'], HOLIDAY: ['Holiday', '#1f6f4a'], OFF: ['Day off', '#e5e3ee'], TODAY: ['Today', '#ffffff'], FUTURE: ['', 'transparent'], BEFORE_START: ['', 'transparent'],
};

export function Workdays() {
  const clock = useLoad<Any>('/hr/clock');
  const days = useLoad<Any>('/hr/workdays');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [claim, setClaim] = useState<{ date: string; hours: string; reason: string } | null>(null);
  const c = clock.data;

  const press = async (action: 'in' | 'out') => {
    setBusy(true);
    setError(null);
    try {
      let pos: { lat: number; lng: number } | null = null;
      if (action === 'in') {
        const perm = await Location.requestForegroundPermissionsAsync();
        if (perm.status === 'granted') {
          const p = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
          pos = { lat: p.coords.latitude, lng: p.coords.longitude };
        } else if (c?.needsLocation) {
          throw new Error('Please allow location: your role clocks in at your work site.');
        }
      }
      await staffCall('/hr/clock', { method: 'POST', body: { action, ...(pos ?? {}) } });
      clock.reload();
      days.reload();
    } catch (e) {
      setError(msg(e, 'That didn’t work'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <View>
      {error ? <Text style={s.err}>{error}</Text> : null}
      <View style={s.card}>
        <Text style={s.title}>{c?.clockedInAt ? 'You’re clocked in' : 'Not clocked in'}</Text>
        <Text style={s.meta}>
          {c?.clockedInAt ? `Since ${new Date(c.clockedInAt).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}` : 'Clock in when you start work.'}
          {c?.site ? ` · site: ${c.site.name}` : ''}
          {c?.atSite === false ? ' · away from your site (doesn’t count for Site mode)' : ''}
          {c?.today ? ` · today so far ${hm(c.today.creditedMin)}` : ''}
        </Text>
        {c && <Btn label={c.clockedInAt ? 'Clock out' : 'Clock in'} primary disabled={busy} onPress={() => press(c.clockedInAt ? 'out' : 'in')} />}
      </View>
      <View style={s.card}>
        <Text style={s.title}>Last 30 days</Text>
        {days.data && <Text style={s.meta}>A full day is {hm(days.data.presentMinutes)}</Text>}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 4, marginTop: 8 }}>
          {(days.data?.days ?? []).map((x: Any) => (
            <View key={x.date} accessibilityLabel={`${nice(x.date)} ${TONE[x.status]?.[0] ?? x.status}`} style={{ width: 18, height: 18, borderRadius: 4, backgroundColor: TONE[x.status]?.[1] ?? '#eee', borderWidth: x.status === 'TODAY' ? 2 : 1, borderColor: x.status === 'TODAY' ? obColors.navy : 'rgba(0,0,102,.1)' }} />
          ))}
        </View>
        <Text style={s.meta}>Green full day · amber late · light part day · red absent · blue leave</Text>
        {(days.data?.days ?? []).filter((x: Any) => x.status === 'PARTIAL' || x.status === 'ABSENT').slice(-4).reverse().map((x: Any) => (
          <Pressable key={x.date} onPress={() => setClaim({ date: x.date, hours: '', reason: '' })}>
            <Text style={s.link}>{nice(x.date)}: {TONE[x.status][0]} · I worked offline</Text>
          </Pressable>
        ))}
      </View>
      <View style={s.card}>
        <Text style={s.title}>Worked offline?</Text>
        <Text style={s.meta}>Meetings, calls, visits the system can’t see. Your manager confirms them. Within 14 days.</Text>
        {claim ? (
          <>
            <TextInput style={s.input} value={claim.date} onChangeText={(v) => setClaim({ ...claim, date: v })} placeholder="YYYY-MM-DD" placeholderTextColor={obColors.textMut} />
            <TextInput style={s.input} value={claim.hours} onChangeText={(v) => setClaim({ ...claim, hours: v })} keyboardType="decimal-pad" placeholder="Hours, e.g. 3.5" placeholderTextColor={obColors.textMut} />
            <TextInput style={[s.input, s.area]} multiline value={claim.reason} onChangeText={(v) => setClaim({ ...claim, reason: v })} placeholder="What you did" placeholderTextColor={obColors.textMut} />
            <View style={s.actions}>
              <Btn label="Cancel" onPress={() => setClaim(null)} />
              <Btn
                label="Send to my manager"
                primary
                disabled={!claim.hours || claim.reason.trim().length < 5}
                onPress={async () => {
                  try {
                    await staffCall('/hr/workdays/offline', { method: 'POST', body: { date: claim.date, minutes: Math.round(Number(claim.hours) * 60), reason: claim.reason } });
                    setClaim(null);
                    days.reload();
                  } catch (e) {
                    setError(msg(e, 'Could not send'));
                  }
                }}
              />
            </View>
          </>
        ) : (
          <Btn label="Add hours" onPress={() => setClaim({ date: todayKey(), hours: '', reason: '' })} />
        )}
        {(days.data?.credits ?? []).map((x: Any) => (
          <Text key={x.id} style={s.meta}>{nice(x.date)} · {hm(x.minutes)} · {x.status === 'PENDING' ? 'with your manager' : x.status.toLowerCase()}</Text>
        ))}
      </View>
    </View>
  );
}

// ── Signature pad ───────────────────────────────────────────────────────────

function SignaturePad({ onSave }: { onSave: (base64: string) => Promise<void> }) {
  const [paths, setPaths] = useState<string[]>([]);
  const current = useRef('');
  const svgRef = useRef<Any>(null);
  const [, force] = useState(0);
  const pan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderGrant: (e) => {
        current.current = `M${e.nativeEvent.locationX.toFixed(1)},${e.nativeEvent.locationY.toFixed(1)}`;
        force((n) => n + 1);
      },
      onPanResponderMove: (e) => {
        current.current += ` L${e.nativeEvent.locationX.toFixed(1)},${e.nativeEvent.locationY.toFixed(1)}`;
        force((n) => n + 1);
      },
      onPanResponderRelease: () => {
        const p = current.current;
        current.current = '';
        if (p) setPaths((xs) => [...xs, p]);
      },
    }),
  ).current;
  const [busy, setBusy] = useState(false);
  return (
    <View>
      <View {...pan.panHandlers} style={{ height: 150, backgroundColor: '#fff', borderWidth: 1.5, borderStyle: 'dashed', borderColor: 'rgba(0,0,102,.3)', borderRadius: 12, marginTop: 8 }}>
        <Svg ref={svgRef} width="100%" height="100%">
          {[...paths, current.current].filter(Boolean).map((d, i) => (
            <Path key={i} d={d} stroke="#0b0b33" strokeWidth={3} fill="none" strokeLinecap="round" strokeLinejoin="round" />
          ))}
        </Svg>
      </View>
      <View style={s.actions}>
        <Btn label="Clear" onPress={() => setPaths([])} />
        <Btn
          label="Save this signature"
          primary
          disabled={paths.length === 0 || busy}
          onPress={() => {
            setBusy(true);
            // react-native-svg renders the drawing to a PNG.
            svgRef.current?.toDataURL((b64: string) => {
              onSave(b64).finally(() => setBusy(false));
            });
          }}
        />
      </View>
    </View>
  );
}

// ── Profile ─────────────────────────────────────────────────────────────────

export function Profile({ d, onChange }: { d: Any; onChange: () => void }) {
  const sig = useLoad<Any>('/hr/signature');
  const assets = useLoad<Any[]>('/hr/assets');
  const [error, setError] = useState<string | null>(null);
  const [dob, setDob] = useState('');
  const run = async (fn: () => Promise<unknown>) => {
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(msg(e, 'That didn’t work'));
    }
  };
  const pick = async (path: string, after: () => void) => {
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], base64: true, quality: 0.7, allowsEditing: true, aspect: path === '/hr/avatar' ? [1, 1] : undefined });
    if (res.canceled || !res.assets[0]?.base64) return;
    const type = (res.assets[0].mimeType ?? 'image/jpeg') === 'image/png' ? 'image/png' : 'image/jpeg';
    await run(() => staffCall(path, { method: 'PUT', body: { contentType: type, dataBase64: res.assets[0].base64 } }).then(after));
  };
  return (
    <View>
      {error ? <Text style={s.err}>{error}</Text> : null}
      <View style={[s.card, { flexDirection: 'row', gap: 14, alignItems: 'center' }]}>
        <Avatar url={d.avatarUrl} name={d.name} size={72} />
        <View style={{ flex: 1 }}>
          <Text style={s.title}>{d.name}</Text>
          <Text style={s.meta}>Staff ID {d.employeeNo ?? '—'} · Level {d.level ?? '—'}</Text>
          <Btn label={d.avatarUrl ? 'Change photo' : 'Add a photo'} primary onPress={() => pick('/hr/avatar', onChange)} />
        </View>
      </View>
      <View style={s.card}>
        <Text style={s.title}>Date of birth</Text>
        {d.dateOfBirth ? (
          <Text style={s.meta}>{nice(d.dateOfBirth)} (ask HR to correct it)</Text>
        ) : (
          <>
            <TextInput style={s.input} value={dob} onChangeText={setDob} placeholder="YYYY-MM-DD" placeholderTextColor={obColors.textMut} />
            <Btn label="Save" primary disabled={!/^\d{4}-\d{2}-\d{2}$/.test(dob)} onPress={() => run(() => staffCall('/hr/file', { method: 'PATCH', body: { dateOfBirth: dob } }).then(onChange))} />
          </>
        )}
      </View>
      <View style={s.card}>
        <Text style={s.title}>Staff ID card</Text>
        {d.idCard ? (
          <Btn label="Download my ID card" primary onPress={() => run(() => staffOpenFile(`/hr/documents/${d.idCard.id}/file`, 'Afrizonemart staff ID.pdf'))} />
        ) : (
          <Text style={s.meta}>It appears here once HR makes it.</Text>
        )}
      </View>
      <View style={s.card}>
        <Text style={s.title}>Your signature</Text>
        <Text style={s.meta}>Saved once, used for every document you sign. Only you and HR see it.</Text>
        {sig.data?.dataUrl ? <Image source={{ uri: sig.data.dataUrl }} style={{ height: 70, width: 220, resizeMode: 'contain', backgroundColor: '#fff', marginTop: 8 }} accessibilityLabel="Your saved signature" /> : null}
        <SignaturePad onSave={(b64) => run(() => staffCall('/hr/signature', { method: 'PUT', body: { contentType: 'image/png', dataBase64: b64 } }).then(() => { sig.reload(); onChange(); }))} />
        <Btn label="Or upload a photo of it" onPress={() => pick('/hr/signature', () => { sig.reload(); onChange(); })} />
      </View>
      {(assets.data ?? []).length > 0 && (
        <View style={s.card}>
          <Text style={s.title}>Company things you hold</Text>
          {assets.data!.map((a) => (
            <View key={a.id} style={{ marginTop: 8 }}>
              <Text style={s.desc}>{a.description} · tag {a.tag}</Text>
              {a.acknowledgedAt ? <Text style={s.meta}>Confirmed {nice(a.acknowledgedAt)}</Text> : <Btn label="I have this" primary onPress={() => run(() => staffCall(`/hr/assets/${a.id}/acknowledge`, { method: 'POST', body: {} }).then(assets.reload))} />}
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

/** Read-and-sign with the saved signature (replaces typing your name). */
export function SignButton({ doc, onDone }: { doc: Any; onDone: () => void }) {
  const [agree, setAgree] = useState(false);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!open) return <Btn label="Read and sign" primary onPress={() => staffOpenFile(`/hr/documents/${doc.id}/file`, `${doc.title}.pdf`).then(() => setOpen(true)).catch((e) => setError(msg(e, 'Could not open it')))} />;
  return (
    <View style={{ marginTop: 10 }}>
      <Pressable onPress={() => setAgree(!agree)} accessibilityRole="checkbox" accessibilityState={{ checked: agree }} style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
        <View style={{ width: 22, height: 22, borderRadius: 6, borderWidth: 2, borderColor: obColors.navy, backgroundColor: agree ? obColors.navy : '#fff' }} />
        <Text style={s.desc}>I have read “{doc.title}” and agree to sign it.</Text>
      </Pressable>
      {error ? <Text style={s.err}>{error}</Text> : null}
      <View style={s.actions}>
        <Btn label="Cancel" onPress={() => setOpen(false)} />
        <Btn
          label="Sign with my signature"
          primary
          disabled={!agree}
          onPress={async () => {
            try {
              await staffCall(`/hr/documents/${doc.id}/sign`, { method: 'POST', body: {} });
              onDone();
            } catch (e) {
              setError(msg(e, 'Could not sign'));
            }
          }}
        />
      </View>
    </View>
  );
}

export function PayslipExtras({ slip, onChange }: { slip: Any; onChange: () => void }) {
  const [asking, setAsking] = useState(false);
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  return (
    <View>
      {error ? <Text style={s.err}>{error}</Text> : null}
      <View style={s.actions}>
        <Btn label="Download PDF" primary onPress={() => staffOpenFile(`/hr/payslips/${slip.id}/pdf`, `Afrizonemart payslip ${slip.period}.pdf`).catch((e) => setError(msg(e, 'Could not open it')))} />
        {!asking && <Btn label="Ask HR about it" onPress={() => setAsking(true)} />}
      </View>
      {asking && (
        <>
          <TextInput style={[s.input, s.area]} multiline value={text} onChangeText={setText} placeholder="Your question" placeholderTextColor={obColors.textMut} />
          <Btn label="Send to HR" primary disabled={text.trim().length < 5} onPress={async () => { try { await staffCall(`/hr/payslips/${slip.id}/query`, { method: 'POST', body: { message: text } }); setAsking(false); setText(''); onChange(); } catch (e) { setError(msg(e, 'Could not send')); } }} />
        </>
      )}
      {(slip.queries ?? []).map((q: Any) => <Text key={q.id} style={s.meta}>You asked: {q.message}{q.answer ? `\nHR: ${q.answer}` : '\nWaiting for HR'}</Text>)}
    </View>
  );
}

// ── Requests ────────────────────────────────────────────────────────────────

export function Requests() {
  const letters = useLoad<Any[]>('/hr/letters');
  const resign = useLoad<Any[]>('/hr/resignation');
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState<Any | null>(null);
  const [code, setCode] = useState<string | null>(null);
  const [lookup, setLookup] = useState('');
  const [reply, setReply] = useState<string | null>(null);
  const run = async (fn: () => Promise<unknown>) => { setError(null); try { await fn(); } catch (e) { setError(msg(e, 'That didn’t work')); } };
  const open = (resign.data ?? []).find((x) => x.status === 'SUBMITTED');
  return (
    <View>
      {error ? <Text style={s.err}>{error}</Text> : null}
      <View style={s.card}>
        <Text style={s.title}>Ask for a letter</Text>
        {form?.type === 'letter' ? (
          <>
            <View style={s.actions}>{(['EMPLOYMENT', 'REFERENCE', 'BANK', 'VISA', 'OTHER'] as const).map((k) => <Btn key={k} label={k.charAt(0) + k.slice(1).toLowerCase()} primary={form.kind === k} onPress={() => setForm({ ...form, kind: k })} />)}</View>
            <TextInput style={s.input} value={form.purpose} onChangeText={(v) => setForm({ ...form, purpose: v })} placeholder="What it’s for" placeholderTextColor={obColors.textMut} />
            <TextInput style={s.input} value={form.addressee} onChangeText={(v) => setForm({ ...form, addressee: v })} placeholder="Addressed to (optional)" placeholderTextColor={obColors.textMut} />
            <Btn label="Send to HR" primary disabled={(form.purpose ?? '').trim().length < 5} onPress={() => run(() => staffCall('/hr/letters', { method: 'POST', body: { kind: form.kind, purpose: form.purpose, addressee: form.addressee || undefined } }).then(() => { setForm(null); letters.reload(); }))} />
          </>
        ) : <Btn label="New request" onPress={() => setForm({ type: 'letter', kind: 'EMPLOYMENT', purpose: '', addressee: '' })} />}
        {(letters.data ?? []).map((l) => <Text key={l.id} style={s.meta}>{l.label} · {l.status.toLowerCase()}</Text>)}
      </View>
      <View style={s.card}>
        <Text style={s.title}>Change bank account or NIN</Text>
        <Text style={s.meta}>HR checks with you, then a second person approves.</Text>
        {form?.type === 'change' ? (
          <>
            <View style={s.actions}>{(['BANK', 'NIN'] as const).map((k) => <Btn key={k} label={k === 'BANK' ? 'Bank' : 'NIN'} primary={form.kind === k} onPress={() => setForm({ type: 'change', kind: k })} />)}</View>
            {form.kind === 'BANK' ? (
              <>
                <TextInput style={s.input} value={form.bankName ?? ''} onChangeText={(v) => setForm({ ...form, bankName: v })} placeholder="Bank" placeholderTextColor={obColors.textMut} />
                <TextInput style={s.input} value={form.accountNumber ?? ''} onChangeText={(v) => setForm({ ...form, accountNumber: v.replace(/\D/g, '') })} keyboardType="number-pad" maxLength={10} placeholder="Account number" placeholderTextColor={obColors.textMut} />
                <TextInput style={s.input} value={form.accountName ?? ''} onChangeText={(v) => setForm({ ...form, accountName: v })} placeholder="Account name" placeholderTextColor={obColors.textMut} />
              </>
            ) : (
              <TextInput style={s.input} value={form.nin ?? ''} onChangeText={(v) => setForm({ ...form, nin: v.replace(/\D/g, '') })} keyboardType="number-pad" maxLength={11} placeholder="NIN (11 digits)" placeholderTextColor={obColors.textMut} />
            )}
            <Btn label="Send to HR" primary onPress={() => run(() => { const { type: _t, ...body } = form; return staffCall('/hr/changes', { method: 'POST', body }).then(() => setForm(null)); })} />
          </>
        ) : <Btn label="Request a change" onPress={() => setForm({ type: 'change', kind: 'BANK' })} />}
      </View>
      <View style={s.card}>
        <Text style={s.title}>Raise a concern</Text>
        {code ? <Text style={s.desc}>Your code: {code}. Keep it to read HR’s reply.</Text> : null}
        {form?.type === 'concern' ? (
          <>
            <View style={s.actions}>{(['CONDUCT', 'SAFETY', 'PAY', 'DISCRIMINATION', 'FRAUD', 'OTHER'] as const).map((k) => <Btn key={k} label={k.charAt(0) + k.slice(1).toLowerCase()} primary={form.category === k} onPress={() => setForm({ ...form, category: k })} />)}</View>
            <TextInput style={[s.input, s.area]} multiline value={form.message} onChangeText={(v) => setForm({ ...form, message: v })} placeholder="What happened" placeholderTextColor={obColors.textMut} />
            <Pressable onPress={() => setForm({ ...form, anonymous: !form.anonymous })}><Text style={s.desc}>{form.anonymous ? '☑' : '☐'} Keep me anonymous</Text></Pressable>
            <Btn label="Send" primary disabled={(form.message ?? '').trim().length < 10} onPress={() => run(async () => { const r = await staffCall<{ code: string }>('/hr/concerns', { method: 'POST', body: { category: form.category, message: form.message, anonymous: form.anonymous } }); setCode(r.code); setForm(null); })} />
          </>
        ) : <Btn label="Raise one" onPress={() => { setCode(null); setForm({ type: 'concern', category: 'CONDUCT', message: '', anonymous: true }); }} />}
        <TextInput style={s.input} value={lookup} onChangeText={(v) => setLookup(v.toUpperCase())} placeholder="Read a reply: your code" placeholderTextColor={obColors.textMut} />
        <Btn label="Check" disabled={lookup.length < 6} onPress={() => run(async () => { const r = await staffCall<Any>(`/hr/concerns/${encodeURIComponent(lookup)}`); setReply(r.response ?? 'HR hasn’t replied yet.'); })} />
        {reply ? <Text style={s.desc}>{reply}</Text> : null}
      </View>
      <View style={s.card}>
        <Text style={s.title}>Resign</Text>
        {open ? (
          <>
            <Text style={s.meta}>Your last day: {nice(open.lastDay)}. HR will contact you.</Text>
            <Btn label="Withdraw" onPress={() => run(() => staffCall(`/hr/resignation/${open.id}/withdraw`, { method: 'POST', body: {} }).then(resign.reload))} />
          </>
        ) : form?.type === 'resign' ? (
          <>
            <TextInput style={s.input} value={form.lastDay} onChangeText={(v) => setForm({ ...form, lastDay: v })} placeholder="Last day YYYY-MM-DD" placeholderTextColor={obColors.textMut} />
            <TextInput style={[s.input, s.area]} multiline value={form.reason} onChangeText={(v) => setForm({ ...form, reason: v })} placeholder="Anything HR should know (optional)" placeholderTextColor={obColors.textMut} />
            <Btn label="Send my resignation" primary disabled={!/^\d{4}-\d{2}-\d{2}$/.test(form.lastDay)} onPress={() => run(() => staffCall('/hr/resignation', { method: 'POST', body: { lastDay: form.lastDay, reason: form.reason || undefined } }).then(() => { setForm(null); resign.reload(); }))} />
          </>
        ) : <Btn label="I want to resign" onPress={() => setForm({ type: 'resign', lastDay: '', reason: '' })} />}
      </View>
    </View>
  );
}

/** Who you report to: one card per department (main first) and what each person approves. */
export function Managers({ d, onChart }: { d: Any; onChart: () => void }) {
  const list: Any[] = d.managers ?? (d.managerName ? [{ role: 'MAIN', department: d.department, sharePct: 100, person: { name: d.managerName }, approves: '' }] : []);
  if (!list.length) return null;
  const label: Record<string, string> = { MAIN: 'YOUR MANAGER', DEPARTMENT: 'ALSO YOUR MANAGER', SUPERVISOR: 'YOUR SUPERVISOR' };
  return (
    <View style={s.card}>
      <Text style={s.title}>{list.length > 1 ? 'Who you report to' : 'Your manager'}</Text>
      {list.map((m, i) => (
        <View key={i} style={{ flexDirection: 'row', gap: 12, marginTop: 12, padding: 10, borderRadius: 14, borderWidth: 1, borderColor: i === 0 ? obColors.gold : obColors.line }}>
          <Avatar url={m.person?.avatarUrl} name={m.person?.name ?? '?'} size={46} />
          <View style={{ flex: 1 }}>
            <Text style={s.eyebrow}>
              {label[m.role] ?? 'MANAGER'}
              {m.role !== 'SUPERVISOR' && list.length > 1 ? ` · ${m.department} · ${m.sharePct}%` : ''}
            </Text>
            <Text style={s.title}>{m.person?.name ?? 'No manager set yet: HR will add one'}</Text>
            {m.person?.jobTitle ? <Text style={s.meta}>{m.person.jobTitle}</Text> : null}
            {m.person?.email ? (
              <Pressable onPress={() => Linking.openURL(`mailto:${m.person.email}`)} accessibilityRole="link">
                <Text style={s.link}>{m.person.email}</Text>
              </Pressable>
            ) : null}
            {m.approves ? <Text style={s.meta}>{m.approves}</Text> : null}
          </View>
        </View>
      ))}
      <Pressable onPress={onChart} accessibilityRole="button"><Text style={s.link}>See the org chart</Text></Pressable>
    </View>
  );
}

export function People({ me }: { me?: string | null }) {
  const r = useLoad<Any[]>('/hr/directory');
  const [q, setQ] = useState('');
  const [view, setView] = useState<'list' | 'chart'>('list');
  if (!r.data) return <Text style={s.muted}>{r.error ?? 'Loading…'}</Text>;
  const shown = r.data.filter((p) => !q || `${p.name} ${p.jobTitle ?? ''} ${p.department ?? ''}`.toLowerCase().includes(q.toLowerCase()));
  return (
    <View>
      <View style={s.actions}>
        <Btn label="Directory" primary={view === 'list'} onPress={() => setView('list')} />
        <Btn label="Org chart" primary={view === 'chart'} onPress={() => setView('chart')} />
      </View>
      {view === 'chart' ? (
        <OrgChart people={r.data} me={me} />
      ) : (
        <>
          <TextInput style={s.input} value={q} onChangeText={setQ} placeholder="Search name, job or team" placeholderTextColor={obColors.textMut} />
          {shown.map((p) => (
            <View key={p.userId} style={[s.card, { flexDirection: 'row', gap: 12, alignItems: 'center', marginTop: 8 }]}>
              <Avatar url={p.avatarUrl} name={p.name} />
              <View style={{ flex: 1 }}>
                <Text style={s.title}>{p.name}{me && p.email === me ? ' (you)' : ''}</Text>
                <Text style={s.meta}>{[p.jobTitle, p.department].filter(Boolean).join(' · ')}</Text>
                {(p.lines ?? []).filter((l: Any) => l.managerName).map((l: Any, i: number, xs: Any[]) => (
                  <Text key={i} style={s.meta}>Reports to {l.managerName}{xs.length > 1 ? ` (${l.department})` : ''}</Text>
                ))}
              </View>
            </View>
          ))}
        </>
      )}
    </View>
  );
}

/** Org chart as an indented tree: tap a person to open their team. Opens on your branch. */
function OrgChart({ people, me }: { people: Any[]; me?: string | null }) {
  const byId = new Map<string, Any>(people.map((p) => [p.userId, p]));
  const lines = (p: Any): Any[] => p.lines ?? [{ department: p.department, managerId: p.managerId, isPrimary: true, sharePct: 100 }];
  const mainLine = (p: Any): Any => lines(p).find((l) => l.isPrimary) ?? lines(p)[0];
  const kids = new Map<string, { p: Any; l: Any }[]>();
  for (const p of people) {
    for (const l of lines(p)) {
      if (!l.managerId || !byId.has(l.managerId) || l.managerId === p.userId) continue;
      kids.set(l.managerId, [...(kids.get(l.managerId) ?? []), { p, l }]);
    }
  }
  for (const xs of Array.from(kids.values())) xs.sort((a, b) => Number(b.l.isPrimary) - Number(a.l.isPrimary) || String(a.p.name).localeCompare(String(b.p.name)));
  const roots = people.filter((p) => {
    const m = mainLine(p)?.managerId;
    return !m || !byId.has(m) || m === p.userId;
  });
  const meP = me ? people.find((p) => p.email === me) : undefined;
  const initial = new Set<string>(roots.map((p) => p.userId));
  for (let cur: Any = meP, guard = 0; cur && guard < 50; guard++) {
    initial.add(cur.userId);
    const m = mainLine(cur)?.managerId;
    cur = m && !initial.has(m) ? byId.get(m) : undefined;
  }
  const [open, setOpen] = useState<Set<string>>(initial);
  const toggle = (id: string) => setOpen((xs) => {
    const n = new Set(xs);
    if (n.has(id)) n.delete(id);
    else n.add(id);
    return n;
  });
  const rows: React.ReactNode[] = [];
  const walk = (p: Any, l: Any | undefined, depth: number, trail: Set<string>) => {
    if (trail.has(p.userId) || depth > 12) return;
    const second = !!l && !l.isPrimary;
    const children = second ? [] : kids.get(p.userId) ?? [];
    const isOpen = open.has(p.userId);
    const isMe = meP?.userId === p.userId;
    rows.push(
      <Pressable
        key={`${p.userId}-${l?.department ?? 'top'}-${depth}`}
        onPress={() => children.length && toggle(p.userId)}
        accessibilityRole={children.length ? 'button' : undefined}
        accessibilityState={children.length ? { expanded: isOpen } : undefined}
        style={[s.orgRow, { marginLeft: depth * 18 }, isMe && { borderColor: obColors.gold, backgroundColor: '#fff4dc' }]}
      >
        <Avatar url={p.avatarUrl} name={p.name} size={36} />
        <View style={{ flex: 1 }}>
          <Text style={s.title}>{p.name}{isMe ? ' (you)' : ''}</Text>
          <Text style={s.meta}>{[p.jobTitle, (l ?? mainLine(p))?.department].filter(Boolean).join(' · ')}</Text>
          {second ? <Text style={s.tag}>Second department · {l.sharePct}%</Text> : null}
        </View>
        {children.length ? <Text style={s.meta}>{isOpen ? '▾' : '▸'} {children.length}</Text> : null}
      </Pressable>,
    );
    if (isOpen) {
      const next = new Set(trail).add(p.userId);
      for (const k of children) walk(k.p, k.l, depth + 1, next);
    }
  };
  for (const r of roots) walk(r, undefined, 0, new Set());
  return (
    <View>
      <Text style={s.meta}>Tap a person to open or close their team. Someone in two departments shows under both managers.</Text>
      {rows}
    </View>
  );
}

const s = StyleSheet.create({
  card: { backgroundColor: obColors.white, borderRadius: 20, borderWidth: 1, borderColor: obColors.line, padding: 16, marginBottom: 12 },
  title: { color: obColors.navy, fontSize: 15.5, fontWeight: '700', flexShrink: 1 },
  meta: { color: obColors.textMut, fontSize: 12.5, marginTop: 4 },
  desc: { color: obColors.text, fontSize: 14, marginTop: 6 },
  muted: { color: obColors.textMut, fontSize: 14, marginBottom: 10 },
  err: { color: obColors.dangerInk, fontSize: 13, marginTop: 8 },
  link: { color: obColors.goldDeep, fontWeight: '700', fontSize: 14, marginTop: 6 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 },
  small: { paddingHorizontal: 14, height: 38, justifyContent: 'center', alignSelf: 'flex-start', borderRadius: 12, borderWidth: 1, borderColor: obColors.line, backgroundColor: obColors.white, marginTop: 10 },
  smallOn: { backgroundColor: obColors.gold, borderColor: obColors.gold },
  smallText: { color: obColors.text, fontWeight: '700', fontSize: 14 },
  smallTextOn: { color: obColors.navy },
  input: { borderWidth: 1, borderColor: obColors.line, borderRadius: 12, height: 46, paddingHorizontal: 12, fontSize: 15, color: obColors.text, backgroundColor: obColors.white, marginTop: 8 },
  area: { height: 90, textAlignVertical: 'top', paddingTop: 10 },
  eyebrow: { fontSize: 10.5, fontWeight: '800', letterSpacing: 0.6, color: obColors.amberInk },
  orgRow: { flexDirection: 'row', gap: 10, alignItems: 'center', padding: 10, marginTop: 8, borderRadius: 14, borderWidth: 1, borderColor: obColors.line, backgroundColor: obColors.white },
  tag: { alignSelf: 'flex-start', marginTop: 4, fontSize: 11, fontWeight: '700', color: obColors.navy, backgroundColor: '#e8e8f6', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, overflow: 'hidden' },
});
