import { describe, it, expect } from "vitest";
import { createUserWithToken, testPrisma } from "./helpers";
import { apiGet, apiPost } from "./http";
import { transitionContract } from "../src/services/contractState";
import { userActor } from "../src/util/audit";
import { chatState, dueForAlert, cleanBody, alertText } from "../src/services/taskChat";

const prisma = () => testPrisma();
let seq = 0;

async function setup(status = "CLAIMED") {
  seq += 1;
  const { user: admin, token: adminToken } = await createUserWithToken("TASK_MANAGER", { name: "Grace Ohain" });
  const { user: worker, token: workerToken } = await createUserWithToken("WORKER", { name: "Amaka Obi" });
  const { token: otherToken } = await createUserWithToken("WORKER");
  const task = await prisma().task.create({
    data: {
      title: `Chat test ${seq}`,
      description: "x",
      category: "Logistics",
      tier: "SOURCING",
      payModel: "HOURLY",
      rate: 1000,
      startDate: new Date(),
      endDate: new Date(Date.now() + 7 * 864e5),
      locationType: "PHYSICAL",
      slots: 2,
      status: "OPEN",
      deadline: new Date(Date.now() + 7 * 864e5),
      createdById: admin.id,
    },
  });
  const contract = await prisma().contract.create({ data: { taskId: task.id, workerId: worker.id, status } });
  return { admin, adminToken, worker, workerToken, otherToken, task, contract };
}

describe("task chat between a Partimer and staff", () => {
  it("lets the Partimer and staff talk while the work is live", async () => {
    const s = await setup();
    const sent = await apiPost(`/api/me/task-chats/${s.task.id}`, { body: "Gate is locked" }, s.workerToken);
    expect(sent.status).toBe(201);

    const list = await apiGet("/api/task-chats?scope=waiting", s.adminToken);
    const row = list.body.find((t: any) => t.taskId === s.task.id);
    expect(row).toMatchObject({ workerName: "Amaka Obi", awaiting: true, unread: true });

    const reply = await apiPost(`/api/task-chats/${s.task.id}/${s.worker.id}`, { body: "Calling the store now" }, s.adminToken);
    expect(reply.status).toBe(201);
    // Staff sign with the team name and a first name only.
    expect(reply.body.senderName).toBe("AZM team · Grace");

    const peek = await apiGet(`/api/me/task-chats/${s.task.id}?peek=1`, s.workerToken);
    expect(peek.body).toMatchObject({ state: "open", unread: 1 });
    const thread = await apiGet(`/api/me/task-chats/${s.task.id}`, s.workerToken);
    expect(thread.body.messages.map((m: any) => m.body)).toEqual(["Gate is locked", "Calling the store now"]);
    expect((await apiGet(`/api/me/task-chats/${s.task.id}?peek=1`, s.workerToken)).body.unread).toBe(0);
  });

  it("turns a quick button into a message and flags Need help now as urgent", async () => {
    const s = await setup("IN_PROGRESS");
    const res = await apiPost(`/api/me/task-chats/${s.task.id}`, { quickKey: "HELP_NOW", body: "Customer is shouting" }, s.workerToken);
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ kind: "QUICK", urgent: true, body: "Need help now: Customer is shouting" });
    const summary = await apiGet("/api/task-chats/summary", s.adminToken);
    expect(summary.body.urgent).toBeGreaterThanOrEqual(1);

    // A staff reply answers it.
    await apiPost(`/api/task-chats/${s.task.id}/${s.worker.id}`, { body: "On my way" }, s.adminToken);
    const chat = await prisma().taskChat.findFirstOrThrow({ where: { taskId: s.task.id } });
    expect(chat.urgentAt).toBeNull();
  });

  it("keeps other Partimers out", async () => {
    const s = await setup();
    expect((await apiGet(`/api/me/task-chats/${s.task.id}`, s.otherToken)).status).toBe(404);
    expect((await apiPost(`/api/me/task-chats/${s.task.id}`, { body: "hi" }, s.otherToken)).status).toBe(404);
    expect((await apiGet(`/api/task-chats/${s.task.id}`, s.workerToken)).status).toBe(403);
  });

  it("goes read-only when the work is approved, for both sides", async () => {
    const s = await setup("SUBMITTED");
    await apiPost(`/api/me/task-chats/${s.task.id}`, { body: "Done, photos sent" }, s.workerToken);
    const moved = await transitionContract(prisma(), s.contract.id, "VERIFIED", userActor(s.admin.id));
    expect(moved.ok).toBe(true);

    const thread = await apiGet(`/api/me/task-chats/${s.task.id}`, s.workerToken);
    expect(thread.body.state).toBe("readonly");
    expect(thread.body.messages).toHaveLength(1);
    expect(thread.body.readOnlyUntil).toBeTruthy();
    expect((await apiPost(`/api/me/task-chats/${s.task.id}`, { body: "one more thing" }, s.workerToken)).status).toBe(409);
    expect((await apiPost(`/api/task-chats/${s.task.id}/${s.worker.id}`, { body: "ok" }, s.adminToken)).status).toBe(409);
  });

  it("sends a staff announcement to everyone working on the task", async () => {
    const s = await setup();
    const { user: second } = await createUserWithToken("WORKER");
    await prisma().contract.create({ data: { taskId: s.task.id, workerId: second.id, status: "IN_PROGRESS" } });
    const res = await apiPost(`/api/task-chats/${s.task.id}/announce`, { body: "Pickup moved to 3pm" }, s.adminToken);
    expect(res.body).toEqual({ sent: 2 });
    const chats = await prisma().taskChat.findMany({ where: { taskId: s.task.id }, include: { messages: true } });
    expect(chats).toHaveLength(2);
    expect(chats.every((c) => c.messages[0].kind === "ANNOUNCE")).toBe(true);
    // Each Partimer has their own thread; one can't read the other's.
    const inbox = await prisma().notification.count({ where: { userId: second.id } });
    expect(inbox).toBe(1);
  });

  it("refuses an empty message and an unknown quick button", async () => {
    const s = await setup();
    expect((await apiPost(`/api/me/task-chats/${s.task.id}`, { body: "   " }, s.workerToken)).status).toBe(400);
    expect((await apiPost(`/api/me/task-chats/${s.task.id}`, { quickKey: "NOPE" }, s.workerToken)).status).toBe(400);
  });
});

describe("task chat rules", () => {
  const day = 86_400_000;
  it("is open while live, read-only for 7 days after, then gone", () => {
    const now = new Date("2026-12-20T12:00:00Z");
    expect(chatState("IN_PROGRESS", null, now)).toBe("open");
    expect(chatState("VERIFIED", new Date(now.getTime() - 2 * day), now)).toBe("readonly");
    expect(chatState("PAID", new Date(now.getTime() - 8 * day), now)).toBe("gone");
  });

  it("alerts staff for urgent messages at once and others after 10 minutes, once", () => {
    const now = new Date("2026-12-20T12:00:00Z");
    const ago = (m: number) => new Date(now.getTime() - m * 60_000);
    const base = { lastStaffAt: null, urgentAt: null, alertedAt: null, closedAt: null };
    expect(dueForAlert({ ...base, lastWorkerAt: ago(3) }, now)).toBe(false);
    expect(dueForAlert({ ...base, lastWorkerAt: ago(11) }, now)).toBe(true);
    expect(dueForAlert({ ...base, lastWorkerAt: ago(1), urgentAt: ago(1) }, now)).toBe(true);
    expect(dueForAlert({ ...base, lastWorkerAt: ago(11), alertedAt: ago(1) }, now)).toBe(false);
    expect(dueForAlert({ ...base, lastWorkerAt: ago(11), lastStaffAt: ago(5) }, now)).toBe(false);
  });

  it("cleans message text and escapes it for Telegram", () => {
    expect(cleanBody("  hi\u0000 there ")).toBe("hi there");
    const t = alertText({ urgent: true, workerName: "<b>x</b>", taskTitle: "A & B", lastMessage: "help", minutesWaiting: 1, link: "https://x" });
    expect(t).toContain("&lt;b&gt;x&lt;/b&gt;");
    expect(t).toContain("A &amp; B");
  });
});
