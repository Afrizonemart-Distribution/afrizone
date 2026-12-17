/**
 * Task chat: how a Partimer reaches the staff running their task while the
 * work is happening, and only then. There is no general chat: a thread
 * belongs to one Partimer on one task.
 *
 *   open       the Partimer's contract is live (CLAIMED, IN_PROGRESS,
 *              SUBMITTED, REWORK): both sides can write.
 *   read-only  the work ended (approved, paid, closed, cancelled, disputed)
 *              less than 7 days ago: the Partimer can read, nobody writes.
 *   gone       older than that: the app no longer shows it. Staff keep every
 *              thread; it is the record if a payment is ever disputed.
 *
 * Staff are never left not knowing: a "Need help now" message, or any
 * Partimer message left unanswered for 10 minutes, goes to the Part Time
 * staff Telegram group (PARTTIME_TELEGRAM_BOT_TOKEN + PARTTIME_TELEGRAM_CHAT_ID;
 * nothing is sent while either is unset).
 */

export const LIVE_STATES = ["CLAIMED", "IN_PROGRESS", "SUBMITTED", "REWORK"];
export const READ_ONLY_DAYS = 7;
export const UNANSWERED_MINUTES = 10;
export const MAX_BODY = 2000;

export const QUICK_REPLIES = [
  { key: "ARRIVED", label: "I've arrived" },
  { key: "CANT_FIND", label: "Can't find the place" },
  { key: "NOT_AVAILABLE", label: "Item not available" },
  { key: "CUSTOMER_AWAY", label: "Customer not around" },
  { key: "HELP_NOW", label: "Need help now", urgent: true },
] as const;

export type QuickKey = (typeof QUICK_REPLIES)[number]["key"];

export function quickReply(key: unknown) {
  return QUICK_REPLIES.find((q) => q.key === key) ?? null;
}

export type ChatState = "open" | "readonly" | "gone";

/** Where a thread stands, from the contract and when the work ended. */
export function chatState(contractStatus: string | null, closedAt: Date | null, now = new Date()): ChatState {
  if (contractStatus && LIVE_STATES.includes(contractStatus) && !closedAt) return "open";
  if (!closedAt) return contractStatus ? "readonly" : "gone";
  const age = now.getTime() - new Date(closedAt).getTime();
  return age < READ_ONLY_DAYS * 86_400_000 ? "readonly" : "gone";
}

/** Strip control characters and trim; empty after that means nothing to send. */
export function cleanBody(raw: unknown): string {
  if (typeof raw !== "string") return "";
  return raw
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
    .trim()
    .slice(0, MAX_BODY);
}

/** Has this thread got a Partimer message no staff member has answered? */
export function awaitingStaff(c: { lastWorkerAt: Date | null; lastStaffAt: Date | null }): boolean {
  if (!c.lastWorkerAt) return false;
  return !c.lastStaffAt || new Date(c.lastWorkerAt).getTime() > new Date(c.lastStaffAt).getTime();
}

/** Due a Telegram alert: urgent and unanswered, or unanswered for 10 minutes, and not already alerted for it. */
export function dueForAlert(
  c: { lastWorkerAt: Date | null; lastStaffAt: Date | null; urgentAt: Date | null; alertedAt: Date | null; closedAt: Date | null },
  now = new Date()
): boolean {
  if (c.closedAt || !awaitingStaff(c)) return false;
  const last = new Date(c.lastWorkerAt!).getTime();
  if (c.alertedAt && new Date(c.alertedAt).getTime() >= last) return false;
  if (c.urgentAt) return true;
  return now.getTime() - last >= UNANSWERED_MINUTES * 60_000;
}

/** The latest contract for this Partimer on this task, or null if they never had one. */
export async function contractFor(prisma: any, taskId: string, workerId: string) {
  return prisma.contract.findFirst({
    where: { taskId, workerId },
    orderBy: { createdAt: "desc" },
    select: { id: true, status: true },
  });
}

/**
 * Find or start the thread. Also records the end of the work the first time
 * it is noticed, for contracts that ended by a path that doesn't go through
 * transitionContract.
 */
export async function ensureChat(prisma: any, taskId: string, workerId: string, contractStatus: string | null) {
  let chat = await prisma.taskChat.findUnique({ where: { taskId_workerId: { taskId, workerId } } });
  if (!chat) {
    if (!contractStatus || !LIVE_STATES.includes(contractStatus)) return null;
    chat = await prisma.taskChat.upsert({
      where: { taskId_workerId: { taskId, workerId } },
      create: { taskId, workerId },
      update: {},
    });
  }
  if (!chat.closedAt && (!contractStatus || !LIVE_STATES.includes(contractStatus))) {
    chat = await prisma.taskChat.update({ where: { id: chat.id }, data: { closedAt: new Date() } });
  }
  return chat;
}

/** What one message looks like to either side. Photos go through the authenticated file route. */
export function messageView(m: {
  id: string;
  fromStaff: boolean;
  kind: string;
  body: string;
  quickKey: string | null;
  photoKey: string | null;
  createdAt: Date;
  sender?: { name: string | null } | null;
}) {
  return {
    id: m.id,
    fromStaff: m.fromStaff,
    kind: m.kind,
    body: m.body,
    quickKey: m.quickKey,
    urgent: m.quickKey === "HELP_NOW",
    photoUrl: m.photoKey ? `/api/task-chat/photos/${m.id}` : null,
    // Staff sign as "AZM team · first name"; never a surname or phone number.
    senderName: m.fromStaff ? `AZM team${m.sender?.name ? ` · ${m.sender.name.split(" ")[0]}` : ""}` : null,
    createdAt: m.createdAt,
  };
}

// ── Telegram ────────────────────────────────────────────────────────────────

function telegramConfig(): { token: string; chatId: string } | null {
  const token = process.env.PARTTIME_TELEGRAM_BOT_TOKEN || "";
  const chatId = process.env.PARTTIME_TELEGRAM_CHAT_ID || "";
  return token && chatId ? { token, chatId } : null;
}

function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

export function alertText(a: {
  urgent: boolean;
  workerName: string;
  taskTitle: string;
  lastMessage: string;
  minutesWaiting: number;
  link: string;
}): string {
  const head = a.urgent
    ? `🆘 <b>Need help now</b>: ${escapeHtml(a.workerName)}`
    : `💬 <b>No reply for ${a.minutesWaiting} min</b>: ${escapeHtml(a.workerName)}`;
  return [
    head,
    `Task: ${escapeHtml(a.taskTitle)}`,
    a.lastMessage ? `“${escapeHtml(a.lastMessage.slice(0, 300))}”` : "",
    `<a href="${a.link}">Open the chat</a>`,
  ]
    .filter(Boolean)
    .join("\n");
}

export async function sendTelegram(text: string): Promise<boolean> {
  const cfg = telegramConfig();
  if (!cfg) return false;
  try {
    const res = await fetch(`https://api.telegram.org/bot${cfg.token}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: cfg.chatId, text, parse_mode: "HTML", disable_web_page_preview: true }),
    });
    return res.ok;
  } catch (e) {
    console.error("[task-chat] telegram failed", e);
    return false;
  }
}

const ADMIN_URL = () => (process.env.WEB_ADMIN_URL || "https://admin.parttime.afrizonemart.com").replace(/\/$/, "");

/** Alert one thread now, if it is due, and mark it alerted. */
export async function alertIfDue(prisma: any, chatId: string, now = new Date()): Promise<boolean> {
  const chat = await prisma.taskChat.findUnique({
    where: { id: chatId },
    include: {
      task: { select: { id: true, title: true } },
      worker: { select: { name: true } },
      messages: { where: { fromStaff: false }, orderBy: { createdAt: "desc" }, take: 1 },
    },
  });
  if (!chat || !dueForAlert(chat, now)) return false;
  if (!telegramConfig()) return false;
  const last = chat.messages[0];
  const sent = await sendTelegram(
    alertText({
      urgent: !!chat.urgentAt,
      workerName: chat.worker?.name || "A Partimer",
      taskTitle: chat.task.title,
      lastMessage: last ? last.body || (last.photoKey ? "[photo]" : "") : "",
      minutesWaiting: Math.max(1, Math.round((now.getTime() - new Date(chat.lastWorkerAt).getTime()) / 60_000)),
      link: `${ADMIN_URL()}/messages?task=${chat.taskId}&worker=${chat.workerId}`,
    })
  );
  if (sent) await prisma.taskChat.update({ where: { id: chat.id }, data: { alertedAt: now } });
  return sent;
}

/** Once a minute: every open thread waiting on staff for 10 minutes or more. */
export async function alertUnanswered(prisma: any, now = new Date()): Promise<number> {
  if (!telegramConfig()) return 0;
  const cutoff = new Date(now.getTime() - UNANSWERED_MINUTES * 60_000);
  const waiting = await prisma.taskChat.findMany({
    where: { closedAt: null, lastWorkerAt: { not: null, lte: cutoff } },
    select: { id: true, lastWorkerAt: true, lastStaffAt: true, urgentAt: true, alertedAt: true, closedAt: true },
    take: 50,
  });
  let n = 0;
  for (const c of waiting) {
    if (dueForAlert(c, now) && (await alertIfDue(prisma, c.id, now))) n++;
  }
  return n;
}
