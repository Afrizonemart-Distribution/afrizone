// Opportunities: the one feed of tasks and hourly work. Jobs (hiring) left
// Part Time on 2026-12-14; type=JOBS from older app builds returns nothing.
import { describe, it, expect } from "vitest";
import { apiGet, apiPost } from "./http";
import { createUserWithToken, testPrisma } from "./helpers";

const prisma = () => testPrisma() as any;

describe("opportunities", () => {
  it("lists tasks and hourly work in one feed, marking what the worker is open to", async () => {
    const admin = await createUserWithToken("SUPER_ADMIN");
    const w = await createUserWithToken("WORKER", { kycStatus: "VERIFIED" });
    await prisma().user.update({ where: { id: w.user.id }, data: { openTo: "HOURLY" } });
    const deadline = new Date(Date.now() + 864e5).toISOString();
    const base = { description: "x", category: "Feed", tier: "REMOTE", deadline };
    const hourly = await apiPost("/api/tasks", { ...base, title: `Hourly ${Date.now()}`, payModel: "HOURLY", rate: 2000 }, admin.token);
    const quick = await apiPost(
      "/api/tasks",
      { ...base, title: `Quick ${Date.now()}`, payModel: "PER_UNIT", rate: 100, unitLabel: "photo" },
      admin.token
    );

    const all = await apiGet("/api/opportunities", w.token);
    expect(all.status).toBe(200);
    expect(all.body.openTo).toEqual(["HOURLY"]);
    const ids = all.body.items.map((i: any) => i.id);
    expect(ids).toEqual(expect.arrayContaining([hourly.body.id, quick.body.id]));
    expect(all.body.items.every((i: any) => i.kind === "TASK")).toBe(true);
    expect(all.body.items.find((i: any) => i.id === hourly.body.id).forYou).toBe(true);
    expect(all.body.items.find((i: any) => i.id === quick.body.id).forYou).toBe(false);

    const onlyHourly = await apiGet("/api/opportunities?type=HOURLY", w.token);
    expect(onlyHourly.body.items.every((i: any) => i.type === "HOURLY")).toBe(true);

    const jobs = await apiGet("/api/opportunities?type=JOBS", w.token);
    expect(jobs.status).toBe(200);
    expect(jobs.body.items).toEqual([]);
  });

  it("no longer offers the hiring routes", async () => {
    const w = await createUserWithToken("WORKER");
    const hr = await createUserWithToken("HR_ADMIN");
    expect((await apiGet("/api/opportunities/my-jobs", w.token)).status).toBe(404);
    expect((await apiGet("/api/jobs", hr.token)).status).toBe(404);
    expect((await apiGet("/api/talent-pools", hr.token)).status).toBe(404);
    expect((await apiGet("/api/admin/my-hr/me", hr.token)).status).toBe(404);
  });
});
