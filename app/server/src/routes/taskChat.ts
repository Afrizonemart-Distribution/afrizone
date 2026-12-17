import { Router, Response as ExpressResponse } from "express";
import { prisma } from "../prisma";
import { requireAuth, requireRole, AuthedRequest, verifyToken, isAdmin } from "../auth";
import { notifyWorker, notifyWorkers } from "../services/push";
import { putChatPhoto, getChatPhotoStream } from "../services/storage";
import { sniffFileType, isAllowedMime, IDENTITY_MIMES } from "../util/fileType";
import {
  LIVE_STATES,
  QUICK_REPLIES,
  READ_ONLY_DAYS,
  alertIfDue,
  awaitingStaff,
  chatState,
  cleanBody,
  contractFor,
  ensureChat,
  messageView,
  quickReply,
} from "../services/taskChat";

/**
 * Task chat routes. The rules live in services/taskChat.ts.
 *
 *   Partimer   /api/me/task-chats/:taskId            GET (?peek=1 leaves it unread), POST
 *   Staff      /api/task-chats                       GET list (?scope=waiting|open|all)
 *              /api/task-chats/summary               GET counts for the menu badge
 *              /api/task-chats/:taskId               GET threads on one task
 *              /api/task-chats/:taskId/announce      POST to everyone working on it
 *              /api/task-chats/:taskId/:workerId     GET, POST
 *   Photos     POST /api/task-chat/photos, GET /api/task-chat/photos/:messageId
 *              (outside Express, like the other R2 file routes: see src/index.ts)
 */

const STAFF = ["SUPER_ADMIN", "HR_ADMIN", "TASK_MANAGER"] as const;
const MESSAGE_PAGE = 300;
const MAX_PHOTO = 10 * 1024 * 1024;
const PHOTOS_PER_DAY = 40;

const messageInclude = { sender: { select: { name: true } } };

function readOnlyUntil(closedAt: Date | null): string | null {
  return closedAt ? new Date(new Date(closedAt).getTime() + READ_ONLY_DAYS * 86_400_000).toISOString() : null;
}

async function loadMessages(chatId: string) {
  const rows = await prisma.taskMessage.findMany({
    where: { chatId },
    orderBy: { createdAt: "desc" },
    take: MESSAGE_PAGE,
    include: messageInclude,
  });
  return rows.reverse().map(messageView);
}

/** Record a message and move the thread's clocks. */
async function postMessage(
  chat: { id: string; taskId: string; workerId: string },
  senderId: string,
  fromStaff: boolean,
  data: { kind: string; body: string; quickKey?: string | null; photoKey?: string | null },
  opts: { urgent?: boolean } = {}
) {
  const now = new Date();
  const [msg] = await prisma.$transaction([
    prisma.taskMessage.create({
      data: { chatId: chat.id, senderId, fromStaff, kind: data.kind, body: data.body, quickKey: data.quickKey ?? null, photoKey: data.photoKey ?? null },
      include: messageInclude,
    }),
    prisma.taskChat.update({
      where: { id: chat.id },
      data: fromStaff
        ? { lastMessageAt: now, lastStaffAt: now, staffReadAt: now, urgentAt: null }
        : { lastMessageAt: now, lastWorkerAt: now, workerReadAt: now, ...(opts.urgent ? { urgentAt: now } : {}) },
    }),
  ]);
  return msg;
}

async function tellWorker(workerId: string, taskId: string, taskTitle: string, body: string) {
  try {
    await notifyWorker(
      prisma as any,
      workerId,
      `Message about ${taskTitle}`.slice(0, 120),
      body.slice(0, 160) || "New message from the AZM team",
      { screen: "task-chat", id: taskId },
      "notifTasks"
    );
  } catch (e) {
    console.error("[task-chat] notify failed", e);
  }
}

// ── Partimer ────────────────────────────────────────────────────────────────

export const workerRouter = Router();

workerRouter.get("/:taskId", requireAuth, async (req: AuthedRequest, res: ExpressResponse) => {
  const workerId = req.user!.id;
  const taskId = String(req.params.taskId);
  const contract = await contractFor(prisma, taskId, workerId);
  if (!contract) return res.status(404).json({ error: "Task not found" });

  const chat = await ensureChat(prisma, taskId, workerId, contract.status);
  const state = chatState(contract.status, chat?.closedAt ?? null);
  if (!chat || state === "gone") {
    return res.json({ state, messages: [], unread: 0, quickReplies: QUICK_REPLIES, readOnlyUntil: null });
  }

  const unread = await prisma.taskMessage.count({
    where: { chatId: chat.id, fromStaff: true, ...(chat.workerReadAt ? { createdAt: { gt: chat.workerReadAt } } : {}) },
  });
  if (req.query.peek === "1") {
    return res.json({ state, unread, quickReplies: QUICK_REPLIES, readOnlyUntil: readOnlyUntil(chat.closedAt) });
  }
  const messages = await loadMessages(chat.id);
  if (unread > 0) await prisma.taskChat.update({ where: { id: chat.id }, data: { workerReadAt: new Date() } });
  res.json({ state, messages, unread: 0, quickReplies: QUICK_REPLIES, readOnlyUntil: readOnlyUntil(chat.closedAt) });
});

workerRouter.post("/:taskId", requireAuth, async (req: AuthedRequest, res: ExpressResponse) => {
  const workerId = req.user!.id;
  const taskId = String(req.params.taskId);
  const contract = await contractFor(prisma, taskId, workerId);
  if (!contract) return res.status(404).json({ error: "Task not found" });
  const chat = await ensureChat(prisma, taskId, workerId, contract.status);
  if (!chat || chatState(contract.status, chat.closedAt) !== "open") {
    return res.status(409).json({ error: "This task has ended, so its chat is closed. Use Support to report a problem." });
  }

  const quick = req.body?.quickKey ? quickReply(req.body.quickKey) : null;
  if (req.body?.quickKey && !quick) return res.status(400).json({ error: "Unknown quick message" });
  const typed = cleanBody(req.body?.body);
  const body = quick ? (typed ? `${quick.label}: ${typed}` : quick.label) : typed;
  if (!body) return res.status(400).json({ error: "Type a message" });

  const urgent = !!(quick && "urgent" in quick && quick.urgent);
  const msg = await postMessage(chat, workerId, false, { kind: quick ? "QUICK" : "TEXT", body, quickKey: quick?.key ?? null }, { urgent });
  if (urgent) await alertIfDue(prisma, chat.id).catch(() => false);
  res.status(201).json(messageView(msg));
});

// ── Staff ───────────────────────────────────────────────────────────────────

export const staffRouter = Router();
staffRouter.use(requireAuth, requireRole(...STAFF));

function threadRow(c: any) {
  const last = c.messages?.[0];
  return {
    id: c.id,
    taskId: c.taskId,
    taskTitle: c.task?.title ?? "",
    workerId: c.workerId,
    workerName: c.worker?.name ?? "Partimer",
    state: c.closedAt ? "ended" : "open",
    closedAt: c.closedAt,
    lastMessageAt: c.lastMessageAt,
    lastMessage: last ? { body: last.body || (last.photoKey ? "Photo" : ""), fromStaff: last.fromStaff } : null,
    unread: !!c.lastWorkerAt && (!c.staffReadAt || new Date(c.lastWorkerAt) > new Date(c.staffReadAt)),
    awaiting: awaitingStaff(c),
    urgent: !!c.urgentAt,
  };
}

const threadInclude = {
  task: { select: { title: true } },
  worker: { select: { name: true } },
  messages: { orderBy: { createdAt: "desc" as const }, take: 1 },
};

staffRouter.get("/", async (req: AuthedRequest, res: ExpressResponse) => {
  const scope = String(req.query.scope || "open");
  const where =
    scope === "all"
      ? {}
      : scope === "waiting"
        ? { closedAt: null, lastWorkerAt: { not: null } }
        : { closedAt: null };
  const rows = await prisma.taskChat.findMany({ where, orderBy: { lastMessageAt: "desc" }, take: 200, include: threadInclude });
  let list = rows.map(threadRow);
  if (scope === "waiting") list = list.filter((t) => t.awaiting);
  // Urgent first, then waiting on us, then newest.
  list.sort((a, b) => Number(b.urgent) - Number(a.urgent) || Number(b.awaiting) - Number(a.awaiting));
  res.json(list);
});

staffRouter.get("/summary", async (_req: AuthedRequest, res: ExpressResponse) => {
  const open = await prisma.taskChat.findMany({
    where: { closedAt: null, lastWorkerAt: { not: null } },
    select: { lastWorkerAt: true, lastStaffAt: true, staffReadAt: true, urgentAt: true },
  });
  res.json({
    unread: open.filter((c) => !c.staffReadAt || c.lastWorkerAt! > c.staffReadAt).length,
    awaiting: open.filter(awaitingStaff).length,
    urgent: open.filter((c) => c.urgentAt).length,
  });
});

staffRouter.get("/:taskId", async (req: AuthedRequest, res: ExpressResponse) => {
  const taskId = String(req.params.taskId);
  const task = await prisma.task.findUnique({ where: { id: taskId }, select: { id: true, title: true } });
  if (!task) return res.status(404).json({ error: "Task not found" });
  const [chats, live] = await Promise.all([
    prisma.taskChat.findMany({ where: { taskId }, orderBy: { lastMessageAt: "desc" }, include: threadInclude }),
    prisma.contract.findMany({
      where: { taskId, status: { in: LIVE_STATES } },
      select: { workerId: true, worker: { select: { name: true } } },
    }),
  ]);
  const threads = chats.map(threadRow);
  // Partimers working on it with no messages yet, so staff can start one.
  const have = new Set(threads.map((t) => t.workerId));
  const notStarted = live
    .filter((c) => !have.has(c.workerId))
    .map((c) => ({ workerId: c.workerId, workerName: c.worker?.name ?? "Partimer" }));
  res.json({ task, threads, notStarted, liveCount: live.length });
});

staffRouter.post("/:taskId/announce", async (req: AuthedRequest, res: ExpressResponse) => {
  const taskId = String(req.params.taskId);
  const body = cleanBody(req.body?.body);
  if (!body) return res.status(400).json({ error: "Type a message" });
  const task = await prisma.task.findUnique({ where: { id: taskId }, select: { title: true } });
  if (!task) return res.status(404).json({ error: "Task not found" });
  const live = await prisma.contract.findMany({ where: { taskId, status: { in: LIVE_STATES } }, select: { workerId: true, status: true } });
  const workerIds = Array.from(new Set(live.map((c) => c.workerId)));
  if (workerIds.length === 0) return res.status(409).json({ error: "Nobody is working on this task right now" });
  for (const c of live) {
    const chat = await ensureChat(prisma, taskId, c.workerId, c.status);
    if (chat) await postMessage(chat, req.user!.id, true, { kind: "ANNOUNCE", body });
  }
  try {
    await notifyWorkers(prisma as any, workerIds, `Message about ${task.title}`.slice(0, 120), body.slice(0, 160), { screen: "task-chat", id: taskId }, "notifTasks");
  } catch (e) {
    console.error("[task-chat] announce notify failed", e);
  }
  res.status(201).json({ sent: workerIds.length });
});

staffRouter.get("/:taskId/:workerId", async (req: AuthedRequest, res: ExpressResponse) => {
  const taskId = String(req.params.taskId);
  const workerId = String(req.params.workerId);
  const contract = await contractFor(prisma, taskId, workerId);
  if (!contract) return res.status(404).json({ error: "This Partimer has no work on this task" });
  const [task, worker] = await Promise.all([
    prisma.task.findUnique({ where: { id: taskId }, select: { id: true, title: true } }),
    prisma.user.findUnique({ where: { id: workerId }, select: { id: true, name: true, phone: true } }),
  ]);
  const chat = await ensureChat(prisma, taskId, workerId, contract.status);
  const canWrite = !!chat && chatState(contract.status, chat.closedAt) === "open";
  const messages = chat ? await loadMessages(chat.id) : [];
  if (chat) await prisma.taskChat.update({ where: { id: chat.id }, data: { staffReadAt: new Date() } });
  res.json({
    task,
    worker,
    contractStatus: contract.status,
    canWrite,
    closedAt: chat?.closedAt ?? null,
    urgent: !!chat?.urgentAt,
    messages,
  });
});

staffRouter.post("/:taskId/:workerId", async (req: AuthedRequest, res: ExpressResponse) => {
  const taskId = String(req.params.taskId);
  const workerId = String(req.params.workerId);
  const body = cleanBody(req.body?.body);
  if (!body) return res.status(400).json({ error: "Type a message" });
  const contract = await contractFor(prisma, taskId, workerId);
  if (!contract) return res.status(404).json({ error: "This Partimer has no work on this task" });
  const chat = await ensureChat(prisma, taskId, workerId, contract.status);
  if (!chat || chatState(contract.status, chat.closedAt) !== "open") {
    return res.status(409).json({ error: "The work on this task has ended, so the chat is closed" });
  }
  const msg = await postMessage(chat, req.user!.id, true, { kind: "TEXT", body });
  const task = await prisma.task.findUnique({ where: { id: taskId }, select: { title: true } });
  await tellWorker(workerId, taskId, task?.title ?? "your task", body);
  res.status(201).json(messageView(msg));
});

// ── Photos (outside Express) ────────────────────────────────────────────────

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

function bearer(request: Request): ReturnType<typeof verifyToken> | null {
  const header = request.headers.get("authorization") || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  if (!token) return null;
  try {
    return verifyToken(token);
  } catch {
    return null;
  }
}

/** POST /api/task-chat/photos: form fields taskId, file, and workerId when staff send one. */
export async function handleChatPhotoUpload(request: Request): Promise<Response> {
  const payload = bearer(request);
  if (!payload) return json(401, { error: "Invalid or expired token" });
  const staff = isAdmin(payload.role);

  const since = new Date(Date.now() - 86_400_000);
  const recent = await prisma.taskMessage.count({ where: { senderId: payload.sub, kind: "PHOTO", createdAt: { gte: since } } });
  if (recent >= PHOTOS_PER_DAY) return json(429, { error: "Too many photos today" });

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return json(400, { error: "Invalid form data" });
  }
  const taskId = form.get("taskId");
  const workerId = staff ? form.get("workerId") : payload.sub;
  if (typeof taskId !== "string" || typeof workerId !== "string") return json(400, { error: "taskId is required" });

  const contract = await contractFor(prisma, taskId, workerId);
  if (!contract) return json(404, { error: "Task not found" });
  const chat = await ensureChat(prisma, taskId, workerId, contract.status);
  if (!chat || chatState(contract.status, chat.closedAt) !== "open") return json(409, { error: "This chat is closed" });

  const file = form.get("file");
  if (!(file instanceof File)) return json(400, { error: "No photo attached" });
  if (file.size > MAX_PHOTO) return json(400, { error: "Photo too large (max 10 MB)" });
  const bytes = new Uint8Array(await file.arrayBuffer());
  const sniffed = sniffFileType(bytes);
  if (!sniffed || !IDENTITY_MIMES.includes(sniffed.mime)) return json(400, { error: "Send a photo (JPEG, PNG or WebP)" });

  const key = `${taskId}/${workerId}/${crypto.randomUUID()}${sniffed.ext}`;
  await putChatPhoto(key, bytes, sniffed.mime);
  const caption = cleanBody(form.get("caption"));
  const msg = await postMessage(chat, payload.sub, staff, { kind: "PHOTO", body: caption, photoKey: key });
  if (staff) {
    const task = await prisma.task.findUnique({ where: { id: taskId }, select: { title: true } });
    await tellWorker(workerId, taskId, task?.title ?? "your task", caption || "Sent you a photo");
  }
  return json(201, messageView(msg));
}

/** GET /api/task-chat/photos/:messageId: the Partimer in that thread, or staff. */
export async function handleChatPhotoGet(request: Request, messageId: string): Promise<Response> {
  const notFound = () => json(404, { error: "Not found" });
  if (!/^[a-z0-9]{10,40}$/i.test(messageId)) return notFound();
  const payload = bearer(request);
  if (!payload) return json(401, { error: "Invalid or expired token" });

  const msg = await prisma.taskMessage.findUnique({
    where: { id: messageId },
    select: { photoKey: true, chat: { select: { workerId: true } } },
  });
  if (!msg?.photoKey) return notFound();
  if (msg.chat.workerId !== payload.sub && !isAdmin(payload.role)) return notFound();

  const file = await getChatPhotoStream(msg.photoKey);
  if (!file) return notFound();
  const type = isAllowedMime(file.contentType) ? file.contentType! : "application/octet-stream";
  return new Response(file.body, {
    status: 200,
    headers: {
      "Content-Type": type,
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; sandbox",
      "X-Frame-Options": "DENY",
      "Cache-Control": "private, no-store",
    },
  });
}
