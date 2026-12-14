import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, TextInput, StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';
import { AppPrimaryButton } from '../appui/AppUI';
import { ObChip } from '../onboarding/ObUI';
import { Banner } from './Feedback';
import { Icon } from './Icon';
import { obColors, obRadii } from '../onboarding/onboardingTheme';
import { api } from '../api/client';
import type { RouteOutcome, RouteTrip } from '../api/types';
import { finishRoute, flushRoute, isRecording, startRoute } from '../lib/routeTracker';
import { formatDistanceM } from '../lib/routeFormat';

const OUTCOMES: { key: RouteOutcome; label: string }[] = [
  { key: 'GOT_ALL', label: 'Got everything' },
  { key: 'GOT_SOME', label: 'Got some items' },
  { key: 'GOT_NONE', label: "Couldn't get anything" },
];

/**
 * Start task / Finish for a task with Track route on
 * (server/src/services/routeTrips.ts). Recording runs only in between.
 */
export function RouteCard({ taskId }: { taskId: string }) {
  const router = useRouter();
  const [trip, setTrip] = useState<RouteTrip | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [finishing, setFinishing] = useState(false);
  const [outcome, setOutcome] = useState<RouteOutcome | null>(null);
  const [note, setNote] = useState('');

  const load = useCallback(async () => {
    try {
      const trips = await api.routeTrips(taskId);
      setTrip(trips[0] ?? null);
    } catch {
      // Offline: keep what we had.
    } finally {
      setLoaded(true);
    }
  }, [taskId]);

  useEffect(() => {
    void load();
  }, [load]);

  // A trip open on the server but not recording here (the app was force-closed
  // or the phone restarted): start recording again rather than lose the route.
  useEffect(() => {
    if (!trip || trip.finishedAt) return;
    void isRecording().then((on) => {
      if (!on) void startRoute(taskId);
      else void flushRoute();
    });
    const t = setInterval(() => void load(), 60_000);
    return () => clearInterval(t);
  }, [trip?.id, trip?.finishedAt, taskId, load]);

  async function onStart() {
    setBusy(true);
    setError(null);
    try {
      const r = await startRoute(taskId);
      if (!r.ok) setError(r.reason);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not start. Try again.');
    } finally {
      setBusy(false);
    }
  }

  async function onFinish() {
    if (!outcome) return;
    if (outcome !== 'GOT_ALL' && !note.trim()) {
      setError("Tell us what you couldn't get, and why.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await finishRoute(outcome, note.trim() || undefined);
      setFinishing(false);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not finish. Check your signal and try again.');
    } finally {
      setBusy(false);
    }
  }

  if (!loaded) return null;
  const live = !!trip && !trip.finishedAt;

  return (
    <View style={styles.card}>
      <View style={styles.head}>
        <Icon name="navigation" size={16} color={obColors.navy} />
        <Text style={styles.title}>{live ? 'Recording your route' : trip ? 'Route recorded' : 'This task records your route'}</Text>
        {live ? <View style={styles.dot} /> : null}
      </View>

      {error ? <Banner tone="danger" icon="alert" title="Not yet" message={error} /> : null}

      {!trip ? (
        <>
          <Text style={styles.body}>
            When you tap Start task, we record where you go until you tap Finish, even with your phone locked.
            Nothing is recorded before or after. Admins use it to check the trip and your hours.
          </Text>
          <AppPrimaryButton label="Start task" icon="play" onPress={onStart} loading={busy} disabled={busy} />
        </>
      ) : live ? (
        <>
          <Text style={styles.body}>
            Started {new Date(trip.startedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
            {trip.distanceM ? ` · ${formatDistanceM(trip.distanceM)} so far` : ''}
          </Text>
          {!finishing ? (
            <AppPrimaryButton label="Finish" icon="stop" onPress={() => setFinishing(true)} />
          ) : (
            <View style={{ gap: 10 }}>
              <Text style={styles.label}>How did it go?</Text>
              <View style={styles.chips}>
                {OUTCOMES.map((o) => (
                  <ObChip key={o.key} label={o.label} selected={outcome === o.key} onPress={() => setOutcome(o.key)} />
                ))}
              </View>
              {outcome && outcome !== 'GOT_ALL' ? (
                <TextInput
                  style={styles.input}
                  value={note}
                  onChangeText={setNote}
                  placeholder="What couldn't you get, and why? (e.g. out of stock at Yaba and Tejuosho)"
                  placeholderTextColor={obColors.textMut}
                  multiline
                  maxLength={500}
                />
              ) : null}
              <AppPrimaryButton label="Finish and stop recording" onPress={onFinish} loading={busy} disabled={busy || !outcome} />
            </View>
          )}
        </>
      ) : (
        <>
          <Text style={styles.body}>
            {trip.minutes ?? 0} min · {formatDistanceM(trip.distanceM)} ·{' '}
            {OUTCOMES.find((o) => o.key === trip.outcome)?.label ?? ''}
          </Text>
          <AppPrimaryButton label="See my route" variant="outline" onPress={() => router.push(`/route/${trip.id}`)} />
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: obColors.white,
    borderWidth: 1,
    borderColor: obColors.line,
    borderRadius: obRadii.card,
    padding: 16,
    gap: 10,
    marginTop: 12,
  },
  head: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  title: { flex: 1, fontSize: 14.5, fontFamily: 'PlusJakartaSans_800ExtraBold', color: obColors.navy },
  dot: { width: 9, height: 9, borderRadius: 5, backgroundColor: '#D92D20' },
  body: { color: obColors.textMut, fontFamily: 'PlusJakartaSans_400Regular', fontSize: 13, lineHeight: 19 },
  label: { fontSize: 12, fontFamily: 'PlusJakartaSans_700Bold', color: obColors.textMut },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  input: {
    borderWidth: 1,
    borderColor: obColors.line,
    borderRadius: 12,
    padding: 12,
    minHeight: 80,
    color: obColors.text,
    fontFamily: 'PlusJakartaSans_400Regular', fontSize: 13.5,
    textAlignVertical: 'top',
  },
});
