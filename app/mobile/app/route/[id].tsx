import React, { useMemo } from 'react';
import { View, Text, StyleSheet, ScrollView, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import Svg, { Circle, Polyline } from 'react-native-svg';
import { AppBackHeader, AppLoadingCards } from '../../src/appui/AppUI';
import { Banner } from '../../src/components/Feedback';
import { obColors, obRadii } from '../../src/onboarding/onboardingTheme';
import { api } from '../../src/api/client';
import { useAsync } from '../../src/lib/useAsync';
import { formatDistanceM } from '../../src/lib/routeFormat';
import type { RouteTrip } from '../../src/api/types';

const OUTCOME_LABEL: Record<string, string> = {
  GOT_ALL: 'Got everything',
  GOT_SOME: 'Got some items',
  GOT_NONE: "Couldn't get anything",
};

function time(iso: string) {
  return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

/**
 * A Partimer's own recorded route (server/src/services/routeTrips.ts): the
 * path drawn to scale, where they stopped and for how long. No map tiles, so
 * it opens on a weak connection.
 */
export default function RouteScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const q = useAsync<RouteTrip | null>((signal) => (id ? api.routeTrip(id, signal) : Promise.resolve(null)), [id]);
  const trip = q.data;

  const size = Math.min(width - 36, 520);
  const drawing = useMemo(() => {
    const pts = trip?.points ?? [];
    if (pts.length < 2) return null;
    const lats = pts.map((p) => p.lat);
    const lngs = pts.map((p) => p.lng);
    const [minLat, maxLat, minLng, maxLng] = [Math.min(...lats), Math.max(...lats), Math.min(...lngs), Math.max(...lngs)];
    // Keep the shape true: one scale for both axes (longitude shrinks with latitude).
    const kx = Math.cos(((minLat + maxLat) / 2) * (Math.PI / 180));
    const span = Math.max((maxLng - minLng) * kx, maxLat - minLat, 1e-5);
    const pad = 18;
    const s = (size - pad * 2) / span;
    const xy = (lat: number, lng: number) => [pad + (lng - minLng) * kx * s, size - pad - (lat - minLat) * s] as const;
    return {
      line: pts.map((p) => xy(p.lat, p.lng).join(',')).join(' '),
      start: xy(pts[0].lat, pts[0].lng),
      end: xy(pts[pts.length - 1].lat, pts[pts.length - 1].lng),
      stops: (trip?.stops ?? []).map((st) => xy(st.lat, st.lng)),
    };
  }, [trip, size]);

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: obColors.bg }}
      contentContainerStyle={{ paddingTop: insets.top + 16, paddingHorizontal: 18, paddingBottom: insets.bottom + 40, gap: 14 }}
    >
      <AppBackHeader title="My route" onBack={() => router.back()} />
      {q.error ? <Banner tone="danger" icon="alert" title="Couldn't load the route" message={q.error} /> : null}
      {q.loading && !trip ? <AppLoadingCards count={2} /> : null}
      {trip ? (
        <>
          <View style={styles.card}>
            <Text style={styles.title}>{trip.task?.title ?? 'Task'}</Text>
            <Text style={styles.meta}>
              {time(trip.startedAt)}
              {trip.finishedAt ? ` – ${time(trip.finishedAt)}` : ' · still recording'} · {trip.minutes ?? 0} min ·{' '}
              {formatDistanceM(trip.distanceM)}
            </Text>
            {trip.outcome ? <Text style={styles.meta}>{OUTCOME_LABEL[trip.outcome]}{trip.outcomeNote ? `: ${trip.outcomeNote}` : ''}</Text> : null}
          </View>

          <View style={[styles.card, { alignItems: 'center' }]}>
            {drawing ? (
              <Svg width={size} height={size}>
                <Polyline points={drawing.line} fill="none" stroke={obColors.navy} strokeWidth={3} strokeLinejoin="round" strokeLinecap="round" />
                {drawing.stops.map(([x, y], i) => (
                  <Circle key={i} cx={x} cy={y} r={7} fill="#FBAC34" stroke="#fff" strokeWidth={2} />
                ))}
                <Circle cx={drawing.start[0]} cy={drawing.start[1]} r={7} fill="#1E7B4F" stroke="#fff" strokeWidth={2} />
                <Circle cx={drawing.end[0]} cy={drawing.end[1]} r={7} fill="#B42318" stroke="#fff" strokeWidth={2} />
              </Svg>
            ) : (
              <Text style={styles.meta}>Not enough points to draw a route yet.</Text>
            )}
            <View style={styles.legend}>
              <Legend color="#1E7B4F" label="Start" />
              <Legend color="#FBAC34" label="Stops" />
              <Legend color="#B42318" label="Finish" />
            </View>
          </View>

          {(trip.stops ?? []).length ? (
            <View style={styles.card}>
              <Text style={styles.title}>Where you stopped</Text>
              {(trip.stops ?? []).map((st, i) => (
                <Text key={i} style={styles.meta}>
                  {time(st.arrivedAt)} – {time(st.leftAt)} · {st.minutes} min
                </Text>
              ))}
            </View>
          ) : null}
        </>
      ) : null}
    </ScrollView>
  );
}

function Legend({ color, label }: { color: string; label: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: color }} />
      <Text style={styles.meta}>{label}</Text>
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
    gap: 6,
  },
  title: { fontSize: 15, fontFamily: 'PlusJakartaSans_800ExtraBold', color: obColors.navy },
  meta: { color: obColors.textMut, fontFamily: 'PlusJakartaSans_400Regular', fontSize: 13, lineHeight: 19 },
  legend: { flexDirection: 'row', gap: 16, marginTop: 8 },
});
