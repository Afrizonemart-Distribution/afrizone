/**
 * Route tracking (decided by Magnus 2026-12-14).
 *
 * A task with Track route on records the Partimer's route from the moment
 * they tap Start task until they tap Finish, and never outside that.
 * Admins (super admins and admins) can watch it live and replay it; the
 * Partimer can see their own. It does not change pay: it is there so whoever
 * approves the work can see the trip really happened, and how long it took.
 *
 * The customer sees nothing from here: the storefront's own Track my order
 * and the team cover them.
 */
import { haversineMetres } from "../util/geo";

export const OUTCOMES = ["GOT_ALL", "GOT_SOME", "GOT_NONE"] as const;
export type Outcome = (typeof OUTCOMES)[number];

/** Points older than this are deleted (the trip summary stays). */
export const ROUTE_KEEP_DAYS = 90;

/** Most points one request may carry (the phone sends its queue in batches). */
export const MAX_BATCH = 500;

/** A fix worse than this is kept but not counted towards distance. */
const MAX_ACCURACY_M = 100;
/** Faster than this between two fixes is a GPS jump, not travel (~180 km/h). */
const MAX_SPEED_MPS = 50;

/** A stop: stayed within this radius for at least this long. */
const STOP_RADIUS_M = 75;
const STOP_MIN_MS = 3 * 60 * 1000;

export interface Pt {
  lat: number;
  lng: number;
  accuracyM?: number | null;
  mocked?: boolean;
  recordedAt: Date;
}

/** Distance along the route, ignoring poor fixes and impossible jumps. */
export function routeDistance(points: Pt[]): { metres: number; jumps: number } {
  let metres = 0;
  let jumps = 0;
  let prev: Pt | null = null;
  for (const p of points) {
    if (p.accuracyM != null && p.accuracyM > MAX_ACCURACY_M) continue;
    if (prev) {
      const d = haversineMetres(prev.lat, prev.lng, p.lat, p.lng);
      const secs = Math.max(1, (p.recordedAt.getTime() - prev.recordedAt.getTime()) / 1000);
      if (d / secs > MAX_SPEED_MPS) {
        jumps += 1;
        continue; // keep `prev`: the jump point is the odd one out
      }
      metres += d;
    }
    prev = p;
  }
  return { metres: Math.round(metres), jumps };
}

export interface Stop {
  lat: number;
  lng: number;
  arrivedAt: Date;
  leftAt: Date;
  minutes: number;
}

/** Places they stayed a while: the market, the shop, the customer's door. */
export function findStops(points: Pt[]): Stop[] {
  const stops: Stop[] = [];
  let i = 0;
  while (i < points.length) {
    const anchor = points[i];
    let j = i + 1;
    while (j < points.length && haversineMetres(anchor.lat, anchor.lng, points[j].lat, points[j].lng) <= STOP_RADIUS_M) j++;
    const last = points[j - 1];
    const ms = last.recordedAt.getTime() - anchor.recordedAt.getTime();
    if (ms >= STOP_MIN_MS) {
      const group = points.slice(i, j);
      stops.push({
        lat: group.reduce((a, p) => a + p.lat, 0) / group.length,
        lng: group.reduce((a, p) => a + p.lng, 0) / group.length,
        arrivedAt: anchor.recordedAt,
        leftAt: last.recordedAt,
        minutes: Math.round(ms / 60000),
      });
      i = j;
    } else {
      i += 1;
    }
  }
  return stops;
}

/** Turns one point off the request body into a clean point, or null. */
export function cleanPoint(raw: unknown, now = new Date()): Pt | null {
  const r = raw as Record<string, unknown> | null;
  if (!r) return null;
  const lat = Number(r.lat);
  const lng = Number(r.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
  const t = new Date(typeof r.t === "number" || typeof r.t === "string" ? (r.t as number | string) : NaN);
  // A phone clock a little ahead is fine; a point from the future is not.
  if (Number.isNaN(t.getTime()) || t.getTime() > now.getTime() + 5 * 60 * 1000) return null;
  const acc = Number(r.accuracy);
  return {
    lat,
    lng,
    accuracyM: Number.isFinite(acc) && acc >= 0 ? acc : null,
    mocked: r.mocked === true,
    recordedAt: t,
  };
}

/**
 * Deletes route points older than ROUTE_KEEP_DAYS (the Privacy Policy's
 * promise). The trip row and its totals stay, so hours and distance remain on
 * record. Trips still running are never touched.
 */
export async function purgeOldRoutePoints(db: {
  routePoint: { deleteMany: (a: unknown) => Promise<{ count: number }> };
}): Promise<number> {
  const cutoff = new Date(Date.now() - ROUTE_KEEP_DAYS * 24 * 60 * 60 * 1000);
  const r = await db.routePoint.deleteMany({
    where: { recordedAt: { lt: cutoff }, trip: { finishedAt: { not: null } } },
  });
  return r.count;
}
