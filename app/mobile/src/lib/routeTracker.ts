import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';
import { api } from '../api/client';

/**
 * Route tracking (server/src/services/routeTrips.ts): records where the
 * Partimer goes between Start task and Finish, and never outside that.
 *
 * The phone takes a point every 30 s or 50 m, even locked or in another app;
 * Android shows a notification the whole time. Points wait in a queue here
 * and go up in batches, so a trip through a dead zone still arrives whole.
 *
 * This file must be imported once at startup (app/_layout.tsx) so the
 * background task is defined before Android wakes the app to deliver points.
 */
export const ROUTE_TASK = 'afrizone-route';
const QUEUE_KEY = 'route.queue.v1';
const TRIP_KEY = 'route.trip.v1';
const BATCH = 200;

type QueuedPoint = { lat: number; lng: number; accuracy: number | null; mocked: boolean; t: number };

async function readQueue(): Promise<QueuedPoint[]> {
  try {
    return JSON.parse((await AsyncStorage.getItem(QUEUE_KEY)) ?? '[]');
  } catch {
    return [];
  }
}

async function append(points: QueuedPoint[]): Promise<void> {
  const q = await readQueue();
  await AsyncStorage.setItem(QUEUE_KEY, JSON.stringify(q.concat(points)));
}

let flushing = false;
/** Sends what is queued. Safe to call any time; it does nothing offline. */
export async function flushRoute(): Promise<void> {
  if (flushing) return;
  const tripId = await AsyncStorage.getItem(TRIP_KEY);
  if (!tripId) return;
  flushing = true;
  try {
    for (;;) {
      const q = await readQueue();
      if (q.length === 0) return;
      const batch = q.slice(0, BATCH);
      await api.routePoints(tripId, batch); // throws offline: the queue stays
      const rest = (await readQueue()).slice(batch.length);
      await AsyncStorage.setItem(QUEUE_KEY, JSON.stringify(rest));
    }
  } catch {
    // Try again with the next point or on Finish.
  } finally {
    flushing = false;
  }
}

TaskManager.defineTask(ROUTE_TASK, async ({ data, error }) => {
  if (error || !data) return;
  const { locations } = data as { locations: Location.LocationObject[] };
  await append(
    locations.map((l) => ({
      lat: l.coords.latitude,
      lng: l.coords.longitude,
      accuracy: l.coords.accuracy ?? null,
      // Android says when a fake-GPS app supplied the fix.
      mocked: (l as { mocked?: boolean }).mocked === true,
      t: l.timestamp,
    }))
  );
  await flushRoute();
});

export type StartResult = { ok: true } | { ok: false; reason: string };

/** Asks for permission, opens the trip on the server and starts recording. */
export async function startRoute(taskId: string): Promise<StartResult> {
  const fg = await Location.requestForegroundPermissionsAsync();
  if (fg.status !== 'granted') {
    return { ok: false, reason: 'Allow location so we can record your route for this task.' };
  }
  const bg = await Location.requestBackgroundPermissionsAsync();
  if (bg.status !== 'granted') {
    return {
      ok: false,
      reason: 'Choose "Allow all the time" for location, so the route keeps recording while your phone is locked. It only records during this task.',
    };
  }
  const { trip } = await api.routeStart(taskId);
  await AsyncStorage.setItem(TRIP_KEY, trip.id);
  if (!(await Location.hasStartedLocationUpdatesAsync(ROUTE_TASK).catch(() => false))) {
    await Location.startLocationUpdatesAsync(ROUTE_TASK, {
      accuracy: Location.Accuracy.High,
      timeInterval: 30_000,
      distanceInterval: 50,
      deferredUpdatesInterval: 30_000,
      pausesUpdatesAutomatically: false,
      showsBackgroundLocationIndicator: true,
      activityType: Location.ActivityType.OtherNavigation,
      foregroundService: {
        notificationTitle: 'Recording your route',
        notificationBody: 'Only until you tap Finish on this task.',
        notificationColor: '#000066',
      },
    });
  }
  return { ok: true };
}

/** Stops recording, sends the last points, and closes the trip. */
export async function finishRoute(outcome: 'GOT_ALL' | 'GOT_SOME' | 'GOT_NONE', note?: string) {
  const tripId = await AsyncStorage.getItem(TRIP_KEY);
  if (await Location.hasStartedLocationUpdatesAsync(ROUTE_TASK).catch(() => false)) {
    await Location.stopLocationUpdatesAsync(ROUTE_TASK);
  }
  if (!tripId) return null;
  await flushRoute();
  const res = await api.routeFinish(tripId, outcome, note);
  // Points still unsent (offline) keep the trip id so they can follow later.
  if ((await readQueue()).length === 0) await AsyncStorage.removeItem(TRIP_KEY);
  return res.trip;
}

/** True while this phone is recording a route. */
export async function isRecording(): Promise<boolean> {
  return Location.hasStartedLocationUpdatesAsync(ROUTE_TASK).catch(() => false);
}
