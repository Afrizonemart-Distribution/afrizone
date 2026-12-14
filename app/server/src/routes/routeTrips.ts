import { Router, Response } from "express";
import { prisma } from "../prisma";
import { requireAuth, AuthedRequest, isAdmin } from "../auth";
import { requireAssignedTask } from "../util/assignment";
import { writeAudit, userActor } from "../util/audit";
import { OUTCOMES, MAX_BATCH, cleanPoint, routeDistance, findStops, type Outcome, type Pt } from "../services/routeTrips";

/**
 * Route tracking (services/routeTrips.ts). Mounted at /api/route.
 *
 *   POST /start            {taskId}                 Partimer taps Start task
 *   POST /:id/points       {points:[{lat,lng,accuracy?,mocked?,t}]}
 *   POST /:id/finish       {outcome, note?}         Partimer taps Finish
 *   GET  /active                                    the Partimer's open trip, to resume
 *   GET  /?taskId=                                  trips on a task (admins; a Partimer sees their own)
 *   GET  /:id                                       one trip, its points and stops
 */
const router = Router();

function summary(trip: { startedAt: Date; finishedAt: Date | null; lastAt: Date | null }) {
  const end = trip.finishedAt ?? trip.lastAt ?? trip.startedAt;
  return { minutes: Math.max(0, Math.round((end.getTime() - trip.startedAt.getTime()) / 60000)) };
}

router.post("/start", requireAuth, async (req: AuthedRequest, res: Response) => {
  const workerId = req.user!.id;
  const assignment = await requireAssignedTask(workerId, req.body?.taskId);
  if (!assignment.ok) return res.status(assignment.status).json({ error: assignment.error });
  const { task } = assignment;
  if (!task.trackRoute) return res.status(400).json({ error: "This task doesn't record a route" });

  // Tapping Start twice, or after the app restarted, carries on the same trip.
  const open = await prisma.routeTrip.findFirst({ where: { taskId: task.id, workerId, finishedAt: null } });
  if (open) return res.json({ trip: open, resumed: true });

  const trip = await prisma.routeTrip.create({ data: { taskId: task.id, workerId } });
  await writeAudit(userActor(workerId), "route.started", "RouteTrip", trip.id, { taskId: task.id });
  res.status(201).json({ trip, resumed: false });
});

router.get("/active", requireAuth, async (req: AuthedRequest, res: Response) => {
  const trip = await prisma.routeTrip.findFirst({
    where: { workerId: req.user!.id, finishedAt: null },
    orderBy: { startedAt: "desc" },
    include: { task: { select: { id: true, title: true } } },
  });
  res.json({ trip });
});

router.post("/:id/points", requireAuth, async (req: AuthedRequest, res: Response) => {
  const trip = await prisma.routeTrip.findUnique({ where: { id: req.params.id } });
  if (!trip || trip.workerId !== req.user!.id) return res.status(404).json({ error: "Trip not found" });

  const raw = Array.isArray(req.body?.points) ? req.body.points : [];
  if (raw.length > MAX_BATCH) return res.status(400).json({ error: `Send at most ${MAX_BATCH} points at a time` });

  // Only points taken while the trip ran. A phone that was offline sends its
  // queue after Finish, so the finish time is the limit, not "now".
  const from = trip.startedAt.getTime() - 60_000;
  const to = trip.finishedAt ? trip.finishedAt.getTime() + 60_000 : Infinity;
  const pts = raw
    .map((p: unknown) => cleanPoint(p))
    .filter((p: Pt | null): p is Pt => !!p && p.recordedAt.getTime() >= from && p.recordedAt.getTime() <= to);

  let saved = 0;
  for (const p of pts) {
    try {
      await prisma.routePoint.create({
        data: { tripId: trip.id, lat: p.lat, lng: p.lng, accuracyM: p.accuracyM ?? null, mocked: !!p.mocked, recordedAt: p.recordedAt },
      });
      saved += 1;
    } catch {
      // Already have it: the phone resent a batch after a timeout.
    }
  }
  if (saved > 0) await refreshTrip(trip.id);
  res.json({ received: raw.length, saved });
});

router.post("/:id/finish", requireAuth, async (req: AuthedRequest, res: Response) => {
  const trip = await prisma.routeTrip.findUnique({ where: { id: req.params.id } });
  if (!trip || trip.workerId !== req.user!.id) return res.status(404).json({ error: "Trip not found" });
  if (trip.finishedAt) return res.json({ trip });
  const outcome = req.body?.outcome as Outcome;
  if (!OUTCOMES.includes(outcome)) {
    return res.status(400).json({ error: "Say whether you got everything, some items or nothing" });
  }
  const note = typeof req.body?.note === "string" ? req.body.note.trim().slice(0, 500) || null : null;
  if (outcome !== "GOT_ALL" && !note) {
    return res.status(400).json({ error: "Tell us what you couldn't get, and why" });
  }
  await prisma.routeTrip.update({
    where: { id: trip.id },
    data: { finishedAt: new Date(), outcome, outcomeNote: note },
  });
  const done = await refreshTrip(trip.id);
  await writeAudit(userActor(req.user!.id), "route.finished", "RouteTrip", trip.id, { outcome });
  res.json({ trip: done });
});

router.get("/", requireAuth, async (req: AuthedRequest, res: Response) => {
  const taskId = typeof req.query.taskId === "string" ? req.query.taskId : undefined;
  const admin = isAdmin(req.user!.role);
  if (!admin && !taskId) return res.status(400).json({ error: "taskId is required" });
  const trips = await prisma.routeTrip.findMany({
    where: { ...(taskId ? { taskId } : {}), ...(admin ? {} : { workerId: req.user!.id }) },
    orderBy: { startedAt: "desc" },
    take: 200,
    include: { worker: { select: { id: true, name: true } }, task: { select: { id: true, title: true } } },
  });
  res.json(trips.map((t) => ({ ...t, ...summary(t), live: !t.finishedAt })));
});

router.get("/:id", requireAuth, async (req: AuthedRequest, res: Response) => {
  const trip = await prisma.routeTrip.findUnique({
    where: { id: req.params.id },
    include: {
      worker: { select: { id: true, name: true } },
      task: { select: { id: true, title: true, address: true, lat: true, lng: true } },
      points: { orderBy: { recordedAt: "asc" }, select: { lat: true, lng: true, accuracyM: true, mocked: true, recordedAt: true } },
    },
  });
  if (!trip || (trip.workerId !== req.user!.id && !isAdmin(req.user!.role))) {
    return res.status(404).json({ error: "Trip not found" });
  }
  const { jumps } = routeDistance(trip.points);
  res.json({ ...trip, ...summary(trip), live: !trip.finishedAt, jumps, stops: findStops(trip.points) });
});

/** Recomputes the running totals from the stored points. */
async function refreshTrip(id: string) {
  const points = await prisma.routePoint.findMany({
    where: { tripId: id },
    orderBy: { recordedAt: "asc" },
    select: { lat: true, lng: true, accuracyM: true, mocked: true, recordedAt: true },
  });
  const last = points[points.length - 1];
  return prisma.routeTrip.update({
    where: { id },
    data: {
      distanceM: routeDistance(points).metres,
      pointCount: points.length,
      mockedCount: points.filter((p) => p.mocked).length,
      lastLat: last?.lat ?? null,
      lastLng: last?.lng ?? null,
      lastAt: last?.recordedAt ?? null,
    },
  });
}

export default router;
