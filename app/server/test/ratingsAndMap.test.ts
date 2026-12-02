// Two-way ratings (Blueprint §9).
//
// The rating tests spend most of their effort on one thing: `Rating.workerId` is
// the worker in the engagement in BOTH directions, so a query that averages
// "ratings where workerId = X" now silently includes ratings X WROTE. That
// number is shown on a profile and used to rank people for work, and it going
// quietly wrong is much worse than it failing loudly.
import { describe, it, expect } from "vitest";
import { apiGet, apiPost } from "./http";
import { createUserWithToken, testPrisma } from "./helpers";

const prisma = () => testPrisma() as any;

let seq = 0;

async function makeTask(createdById: string) {
  seq += 1;
  return prisma().task.create({
    data: {
      title: `Rating task ${seq}`,
      description: "x",
      category: "Logistics",
      tier: "DISPATCH",
      payModel: "FIXED",
      budget: 10000,
      startDate: new Date(),
      endDate: new Date(Date.now() + 7 * 864e5),
      locationType: "PHYSICAL",
      slots: 1,
      status: "OPEN",
      deadline: new Date(Date.now() + 7 * 864e5),
      createdById,
    },
  });
}

/** A worker approved onto a task, with a contract at the given state. */
async function engagement(contractStatus = "PAID") {
  const admin = await createUserWithToken("SUPER_ADMIN");
  const worker = await createUserWithToken("WORKER");
  await prisma().user.update({ where: { id: worker.user.id }, data: { tiers: "DISPATCH" } });
  const task = await makeTask(admin.user.id);
  await prisma().application.create({
    data: { taskId: task.id, workerId: worker.user.id, status: "APPROVED" },
  });
  const contract = await prisma().contract.create({
    data: { taskId: task.id, workerId: worker.user.id, status: contractStatus },
  });
  return { admin, worker, task, contract };
}

describe("two-way ratings", () => {
  it("lets Afrizone rate the worker and the worker rate the job back", async () => {
    const { admin, worker, task } = await engagement();

    const ofWorker = await apiPost(
      `/api/workers/${worker.user.id}/rate`,
      { taskId: task.id, score: 5, note: "Reliable" },
      admin.token
    );
    expect(ofWorker.status).toBe(200);

    const ofExperience = await apiPost(
      "/api/me/ratings",
      { taskId: task.id, score: 4, note: "Clear brief" },
      worker.token
    );
    expect(ofExperience.status).toBe(201);

    // Both rows coexist on one engagement. The old unique constraint was
    // (workerId, taskId), which made the second a duplicate of the first - that
    // is the bug this feature had to remove.
    const rows = await prisma().rating.findMany({
      where: { taskId: task.id, workerId: worker.user.id },
    });
    expect(rows).toHaveLength(2);
    expect(rows.map((r: any) => r.direction).sort()).toEqual(["OF_EXPERIENCE", "OF_WORKER"]);
  });

  it("never lets a rating the worker WROTE change their own score", async () => {
    const { admin, worker, task } = await engagement();

    // ORDER MATTERS, and getting it wrong makes this test prove nothing.
    // Only the admin route recomputes the aggregate, so the worker's own rating
    // has to already be in the table when that recompute runs. Rating the
    // worker first and the job second leaves the average untouched simply
    // because nothing recalculated it - the test passes either way.
    await apiPost("/api/me/ratings", { taskId: task.id, score: 1 }, worker.token);
    await apiPost(`/api/workers/${worker.user.id}/rate`, { taskId: task.id, score: 5 }, admin.token);

    const after = await prisma().user.findUnique({ where: { id: worker.user.id } });
    // Unfiltered this averages (1, 5) to 3: the Partimer's opinion of the job
    // silently halving their own standing.
    expect(after.rating).toBe(5);
    // And completedCount counts jobs they were rated ON, not jobs they rated.
    expect(after.completedCount).toBe(1);
  });

  it("keeps the average right across several jobs", async () => {
    const admin = await createUserWithToken("SUPER_ADMIN");
    const worker = await createUserWithToken("WORKER");
    await prisma().user.update({ where: { id: worker.user.id }, data: { tiers: "DISPATCH" } });

    for (const [score, ownScore] of [
      [4, 1],
      [2, 1],
    ] as const) {
      const task = await makeTask(admin.user.id);
      await prisma().application.create({
        data: { taskId: task.id, workerId: worker.user.id, status: "APPROVED" },
      });
      await prisma().contract.create({
        data: { taskId: task.id, workerId: worker.user.id, status: "PAID" },
      });
      await apiPost("/api/me/ratings", { taskId: task.id, score: ownScore }, worker.token);
      await apiPost(`/api/workers/${worker.user.id}/rate`, { taskId: task.id, score }, admin.token);
    }

    const after = await prisma().user.findUnique({ where: { id: worker.user.id } });
    // (4 + 2) / 2 = 3. Unfiltered it would be (4 + 2 + 1 + 1) / 4 = 2.
    expect(after.rating).toBe(3);
    expect(after.completedCount).toBe(2);
  });

  it("shows a worker only the ratings of them, not the ones they wrote", async () => {
    const { admin, worker, task } = await engagement();
    await apiPost(`/api/workers/${worker.user.id}/rate`, { taskId: task.id, score: 5 }, admin.token);
    await apiPost("/api/me/ratings", { taskId: task.id, score: 2 }, worker.token);

    const mine = await apiGet("/api/me/ratings", worker.token);
    expect(mine.body).toHaveLength(1);
    expect(mine.body[0].score).toBe(5);
  });

  it("closes the engagement once both sides have rated", async () => {
    const { admin, worker, task, contract } = await engagement("PAID");

    await apiPost(`/api/workers/${worker.user.id}/rate`, { taskId: task.id, score: 5 }, admin.token);
    // One side is not "exchanged".
    let row = await prisma().contract.findUnique({ where: { id: contract.id } });
    expect(row.status).toBe("PAID");

    const res = await apiPost("/api/me/ratings", { taskId: task.id, score: 4 }, worker.token);
    expect(res.body.contractClosed).toBe(true);

    // Blueprint §4.2: Closed means "ratings exchanged". Closing is what the
    // second rating MEANS, not a button somebody has to remember.
    row = await prisma().contract.findUnique({ where: { id: contract.id } });
    expect(row.status).toBe("CLOSED");
  });

  it("will not close an engagement that has not been paid", async () => {
    const { admin, worker, task, contract } = await engagement("VERIFIED");
    await apiPost(`/api/workers/${worker.user.id}/rate`, { taskId: task.id, score: 5 }, admin.token);
    await apiPost("/api/me/ratings", { taskId: task.id, score: 5 }, worker.token);

    // Money is still outstanding. Calling this finished would hide an unpaid
    // worker behind a tidy status.
    const row = await prisma().contract.findUnique({ where: { id: contract.id } });
    expect(row.status).toBe("VERIFIED");
  });

  it("refuses a rating for work that has not been approved yet", async () => {
    const { worker, task } = await engagement("IN_PROGRESS");
    const res = await apiPost("/api/me/ratings", { taskId: task.id, score: 5 }, worker.token);
    expect(res.status).toBe(400);
    // Rating a job on the morning you started it is not feedback about the job.
    expect(res.body.error).toContain("approved");
  });

  it("refuses a rating from somebody who was never given the task", async () => {
    const { task } = await engagement();
    const outsider = await createUserWithToken("WORKER");
    const res = await apiPost("/api/me/ratings", { taskId: task.id, score: 5 }, outsider.token);
    // Otherwise anyone could rate any job they had merely seen.
    expect([403, 404]).toContain(res.status);
  });

  it("lets a rating be changed rather than duplicated", async () => {
    const { worker, task } = await engagement();
    await apiPost("/api/me/ratings", { taskId: task.id, score: 2 }, worker.token);
    await apiPost("/api/me/ratings", { taskId: task.id, score: 5 }, worker.token);
    const rows = await prisma().rating.findMany({
      where: { taskId: task.id, direction: "OF_EXPERIENCE" },
    });
    expect(rows).toHaveLength(1);
    expect(rows[0].score).toBe(5);
  });

  it("rejects a score outside 1-5", async () => {
    const { worker, task } = await engagement();
    for (const bad of [0, 6, 2.5, -1, "five"]) {
      const res = await apiPost("/api/me/ratings", { taskId: task.id, score: bad }, worker.token);
      expect(res.status).toBe(400);
    }
  });
});
