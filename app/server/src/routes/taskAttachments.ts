/**
 * Files attached to a task by staff, such as the invoice of the order a
 * Partimer is sent to source in a state we do not cover.
 *
 * UPLOAD AND FILE READS ARE HANDLED BEFORE EXPRESS, as evidence photos and KYC
 * documents are (routes/evidence.ts has the reasons). Delete is ordinary JSON
 * and sits on the router below.
 *
 * WHO MAY SEE ONE: staff who manage tasks, and a Partimer once they are
 * accepted for the task (an APPROVED application). Not applicants and not other
 * workers: an invoice can carry the customer's name and address. Refusals are
 * 404s, so a guessed id does not confirm a file exists.
 */
import { Router, Response as ExpressResponse } from "express";
import { prisma } from "../prisma";
import { requireAuth, requireRole, AuthedRequest, verifyToken, isAdmin } from "../auth";
import { putTaskFile, getTaskFileStream, deleteTaskFile } from "../services/storage";
import { sniffFileType, isAllowedMime, DOCUMENT_MIMES } from "../util/fileType";
import { writeAudit, userActor } from "../util/audit";

const MAX_FILE_SIZE = 10 * 1024 * 1024;
export const MAX_FILES_PER_TASK = 10;
/** Who may attach and remove files: the same roles that create and edit tasks. */
const MANAGER_ROLES = ["SUPER_ADMIN", "TASK_MANAGER"];

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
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

/** The role as the database has it now, not as the token remembers it (see requireRole). */
async function currentRole(userId: string): Promise<string | null> {
  const row = await prisma.user.findUnique({ where: { id: userId }, select: { role: true } });
  return row?.role ?? null;
}

export function attachmentView(a: {
  id: string;
  filename: string;
  contentType: string;
  sizeBytes: number;
  createdAt: Date;
}) {
  return {
    id: a.id,
    filename: a.filename,
    contentType: a.contentType,
    sizeBytes: a.sizeBytes,
    createdAt: a.createdAt,
    url: `/api/task-files/${a.id}`,
  };
}

/** May this user open this task's files? Staff always; a worker once accepted. */
export async function canSeeTaskFiles(userId: string, role: string | null | undefined, taskId: string) {
  if (isAdmin(role)) return true;
  const approved = await prisma.application.findFirst({
    where: { taskId, workerId: userId, status: "APPROVED" },
    select: { id: true },
  });
  return !!approved;
}

/** A clean display name: no path, no control characters, at most 120 characters. */
function cleanName(raw: string): string {
  const base = raw.split(/[\\/]/).pop() || "file";
  const clean = base.replace(/[\u0000-\u001f\u007f]/g, "").trim();
  return (clean || "file").slice(0, 120);
}

/**
 * POST /api/tasks/:id/attachments -> attach a file to a task.
 * multipart/form-data: file. JPEG, PNG, WebP or PDF, up to 10 MB, 10 per task.
 */
export async function handleTaskAttachmentUpload(request: Request, taskId: string): Promise<Response> {
  const payload = bearer(request);
  if (!payload) return json(401, { error: "Invalid or expired token" });
  const role = await currentRole(payload.sub);
  if (!role || !MANAGER_ROLES.includes(role)) return json(403, { error: "Insufficient permissions" });

  const task = await prisma.task.findUnique({ where: { id: taskId }, select: { id: true } });
  if (!task) return json(404, { error: "Task not found" });

  const existing = await prisma.taskAttachment.count({ where: { taskId } });
  if (existing >= MAX_FILES_PER_TASK) {
    return json(400, { error: `A task can have at most ${MAX_FILES_PER_TASK} files` });
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return json(400, { error: "Invalid form data" });
  }
  const file = form.get("file");
  if (!(file instanceof File)) return json(400, { error: "No file attached" });
  if (file.size > MAX_FILE_SIZE) return json(400, { error: "File too large (max 10 MB)" });

  const bytes = new Uint8Array(await file.arrayBuffer());
  // The bytes decide the type, never the browser's label.
  const sniffed = sniffFileType(bytes);
  if (!sniffed || !DOCUMENT_MIMES.includes(sniffed.mime)) {
    return json(400, { error: "Send a photo or PDF (JPEG, PNG, WebP or PDF)" });
  }

  const objectKey = `${taskId}/${crypto.randomUUID()}${sniffed.ext}`;
  await putTaskFile(objectKey, bytes.buffer as ArrayBuffer, sniffed.mime);

  const row = await prisma.taskAttachment.create({
    data: {
      taskId,
      uploadedById: payload.sub,
      objectKey,
      filename: cleanName(file.name || `file${sniffed.ext}`),
      contentType: sniffed.mime,
      sizeBytes: bytes.byteLength,
    },
  });
  await writeAudit(userActor(payload.sub), "task.attachment.added", "Task", taskId, {
    attachmentId: row.id,
    filename: row.filename,
  });

  return json(201, attachmentView(row));
}

/** GET /api/task-files/:id -> the file itself, to staff or the accepted Partimer. */
export async function handleTaskFileGet(request: Request, id: string): Promise<Response> {
  const notFound = () => json(404, { error: "Not found" });
  if (!/^[a-z0-9]{10,40}$/i.test(id)) return notFound();

  const payload = bearer(request);
  if (!payload) return json(401, { error: "Invalid or expired token" });

  const row = await prisma.taskAttachment.findUnique({ where: { id } });
  if (!row) return notFound();
  const role = await currentRole(payload.sub);
  if (!(await canSeeTaskFiles(payload.sub, role, row.taskId))) return notFound();

  const file = await getTaskFileStream(row.objectKey);
  if (!file) return notFound();

  const type = isAllowedMime(file.contentType) ? file.contentType : "application/octet-stream";
  return new Response(file.body, {
    status: 200,
    headers: {
      "Content-Type": type,
      "Content-Disposition": `inline; filename="${row.filename.replace(/["\\]/g, "")}"`,
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; sandbox",
      "X-Frame-Options": "DENY",
      "Cache-Control": "private, no-store",
    },
  });
}

const router = Router({ mergeParams: true });

/** DELETE /api/tasks/:id/attachments/:attachmentId -> remove a file. */
router.delete(
  "/:attachmentId",
  requireAuth,
  requireRole("SUPER_ADMIN", "TASK_MANAGER"),
  async (req: AuthedRequest, res: ExpressResponse) => {
    const row = await prisma.taskAttachment.findUnique({ where: { id: req.params.attachmentId } });
    if (!row || row.taskId !== req.params.id) return res.status(404).json({ error: "Not found" });
    await prisma.taskAttachment.delete({ where: { id: row.id } });
    await deleteTaskFile(row.objectKey).catch(() => {});
    await writeAudit(userActor(req.user!.id), "task.attachment.removed", "Task", row.taskId, {
      attachmentId: row.id,
      filename: row.filename,
    });
    res.status(204).end();
  }
);

export default router;
