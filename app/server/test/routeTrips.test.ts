import { describe, it, expect } from "vitest";
import { apiGet, apiPost } from "./http";
import { createUserWithToken, testPrisma } from "./helpers";

async function assignedTask(workerId: string, trackRoute = true) {
  const admin = await createUserWithToken("SUPER_ADMIN");
  const task = await testPrisma().task.create({
    data: {
      title: "Source an order, Yaba",
      description: "Find the items on the invoice and deliver them",
      category: "Sourcing",
      tier: "SOURCING",
      payModel: "FIXED",
      budget: 5000,
      startDate: new Date(),
      endDate: new Date(Date.now() + 86400000),
      deadline: new Date(Date.now() + 86400000),
      locationType: "PHYSICAL",
      status: "OPEN",
      slots: 1,
      createdById: admin.user.id,
      trackRoute,
    },
  });
  await testPrisma().application.create({ data: { taskId: task.id, workerId, status: "APPROVED" } });
  return { task, admin };
}

const now = Date.now();
const pt = (minsAgo: number, lat: number, extra: Record<string, unknown> = {}) => ({ lat, lng: 3.35, accuracy: 10, t: now - minsAgo * 60000, ...extra });

describe("route tracking", () => {
  it("records a trip from Start to Finish, for the worker and admins only", async () => {
    const w = await createUserWithToken("WORKER");
    const { task, admin } = await assignedTask(w.user.id);

    const start = await apiPost("/api/route/start", { taskId: task.id }, w.token);
    expect(start.status).toBe(201);
    const tripId = start.body.trip.id;
    // A second Start carries on the same trip.
    expect((await apiPost("/api/route/start", { taskId: task.id }, w.token)).body.trip.id).toBe(tripId);
    expect((await apiGet("/api/route/active", w.token)).body.trip.id).toBe(tripId);

    const sent = await apiPost(`/api/route/${tripId}/points`, { points: [pt(0, 6.5), pt(0, 6.5), { lat: 999, lng: 0, t: now }] }, w.token);
    expect(sent.body.saved).toBe(1);
    await apiPost(`/api/route/${tripId}/points`, { points: [{ lat: 6.505, lng: 3.35, accuracy: 10, t: now + 60000, mocked: true }] }, w.token);

    // Someone else's points are refused.
    const other = await createUserWithToken("WORKER");
    expect((await apiPost(`/api/route/${tripId}/points`, { points: [pt(0, 6.6)] }, other.token)).status).toBe(404);
    expect((await apiGet(`/api/route/${tripId}`, other.token)).status).toBe(404);

    // Got nothing needs a reason.
    expect((await apiPost(`/api/route/${tripId}/finish`, { outcome: "GOT_NONE" }, w.token)).status).toBe(400);
    const fin = await apiPost(`/api/route/${tripId}/finish`, { outcome: "GOT_SOME", note: "No Indomie 70g in Yaba market" }, w.token);
    expect(fin.status).toBe(200);
    expect(fin.body.trip.finishedAt).toBeTruthy();
    expect(fin.body.trip.mockedCount).toBe(1);
    expect(fin.body.trip.distanceM).toBeGreaterThan(500);

    const seen = await apiGet(`/api/route/${tripId}`, admin.token);
    expect(seen.status).toBe(200);
    expect(seen.body.points).toHaveLength(2);
    expect(seen.body.live).toBe(false);
    expect((await apiGet(`/api/route?taskId=${task.id}`, admin.token)).body).toHaveLength(1);
    expect((await apiGet(`/api/route/active`, w.token)).body.trip).toBeNull();
  });

  it("refuses tasks without Track route, and people not on the task", async () => {
    const w = await createUserWithToken("WORKER");
    const { task } = await assignedTask(w.user.id, false);
    expect((await apiPost("/api/route/start", { taskId: task.id }, w.token)).status).toBe(400);
    const stranger = await createUserWithToken("WORKER");
    const { task: tracked } = await assignedTask(w.user.id);
    expect((await apiPost("/api/route/start", { taskId: tracked.id }, stranger.token)).status).toBe(403);
  });
});
