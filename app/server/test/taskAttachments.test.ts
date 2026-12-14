// Files staff attach to a task (routes/taskAttachments.ts), such as the
// invoice of an order a Partimer is sent to source.
//
//   ONLY TASK MANAGERS MAY ATTACH OR REMOVE ONE.
//   ONLY STAFF AND THE ACCEPTED PARTIMER MAY SEE ONE: an invoice can carry the
//   customer's name and address, so applicants and other workers get a 404.
//   THE BYTES DECIDE THE TYPE: photos and PDFs only.
import { describe, it, expect } from "vitest";
import { SELF } from "cloudflare:test";
import { apiDelete, apiGet } from "./http";
import { createUserWithToken, testPrisma } from "./helpers";

const prisma = () => testPrisma() as any;

// A one-pixel PNG.
const PNG = Uint8Array.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
  0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01, 0x08, 0x06, 0x00, 0x00, 0x00, 0x1f, 0x15, 0xc4,
  0x89, 0x00, 0x00, 0x00, 0x0a, 0x49, 0x44, 0x41, 0x54, 0x78, 0x9c, 0x63, 0x00, 0x01, 0x00, 0x00,
  0x05, 0x00, 0x01, 0x0d, 0x0a, 0x2d, 0xb4, 0x00, 0x00, 0x00, 0x00, 0x49, 0x45, 0x4e, 0x44, 0xae,
  0x42, 0x60, 0x82,
]);
const PDF = new TextEncoder().encode("%PDF-1.4\n%invoice\n");

async function upload(token: string, taskId: string, bytes: Uint8Array, name = "invoice.png") {
  const form = new FormData();
  form.set("file", new File([bytes], name));
  const res = await SELF.fetch(`http://local.test/api/tasks/${taskId}/attachments`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
    body: form,
  });
  return { status: res.status, body: (await res.json().catch(() => undefined)) as any };
}

async function fetchFile(url: string, token: string) {
  return SELF.fetch(`http://local.test${url}`, { headers: { Authorization: `Bearer ${token}` } });
}

let seq = 0;
async function sourcingTask() {
  seq += 1;
  const admin = await createUserWithToken("SUPER_ADMIN");
  const task = await prisma().task.create({
    data: {
      title: `Source order ${seq}-${Date.now()}`,
      description: "Find the product in Kano, buy it and deliver it",
      category: "Sourcing",
      tier: "SOURCING",
      payModel: "FIXED",
      budget: 5000,
      startDate: new Date(),
      endDate: new Date(Date.now() + 3 * 864e5),
      locationType: "PHYSICAL",
      state: "Kano",
      slots: 1,
      status: "OPEN",
      deadline: new Date(Date.now() + 3 * 864e5),
      createdById: admin.user.id,
    },
  });
  return { admin, task };
}

describe("attaching an invoice", () => {
  it("lets a task manager attach a photo and a PDF", async () => {
    const { task } = await sourcingTask();
    const manager = await createUserWithToken("TASK_MANAGER");

    const img = await upload(manager.token, task.id, PNG, "C:\\fakepath\\order-1042.png");
    expect(img.status).toBe(201);
    expect(img.body.contentType).toBe("image/png");
    expect(img.body.filename).toBe("order-1042.png");

    const pdf = await upload(manager.token, task.id, PDF, "invoice.pdf");
    expect(pdf.status).toBe(201);
    expect(pdf.body.contentType).toBe("application/pdf");

    const detail = await apiGet(`/api/tasks/${task.id}`, manager.token);
    expect(detail.body.attachmentCount).toBe(2);
    expect(detail.body.attachments.map((a: any) => a.filename)).toEqual(["order-1042.png", "invoice.pdf"]);
  });

  it("refuses anything that is not a photo or a PDF", async () => {
    const { admin, task } = await sourcingTask();
    const res = await upload(admin.token, task.id, new TextEncoder().encode("<svg onload=alert(1)>"), "x.svg");
    expect(res.status).toBe(400);
  });

  it("refuses workers and HR admins", async () => {
    const { task } = await sourcingTask();
    const worker = await createUserWithToken("WORKER");
    const hr = await createUserWithToken("HR_ADMIN");
    expect((await upload(worker.token, task.id, PNG)).status).toBe(403);
    expect((await upload(hr.token, task.id, PNG)).status).toBe(403);
  });

  it("404s an unknown task", async () => {
    const { admin } = await sourcingTask();
    expect((await upload(admin.token, "cnotarealtask0000000", PNG)).status).toBe(404);
  });
});

describe("who sees it", () => {
  it("shows it to the accepted Partimer only", async () => {
    const { admin, task } = await sourcingTask();
    const sent = await upload(admin.token, task.id, PNG);

    const accepted = await createUserWithToken("WORKER");
    const applicant = await createUserWithToken("WORKER");
    const stranger = await createUserWithToken("WORKER");
    await prisma().application.create({ data: { taskId: task.id, workerId: accepted.user.id, status: "APPROVED" } });
    await prisma().application.create({ data: { taskId: task.id, workerId: applicant.user.id, status: "PENDING" } });

    // Staff and the accepted Partimer can open the file.
    expect((await fetchFile(sent.body.url, admin.token)).status).toBe(200);
    const ok = await fetchFile(sent.body.url, accepted.token);
    expect(ok.status).toBe(200);
    expect(ok.headers.get("content-type")).toBe("image/png");

    // An applicant and a stranger get a 404.
    expect((await fetchFile(sent.body.url, applicant.token)).status).toBe(404);
    expect((await fetchFile(sent.body.url, stranger.token)).status).toBe(404);

    // The task detail lists the file for the accepted Partimer. Others see only the count.
    const mine = await apiGet(`/api/tasks/${task.id}`, accepted.token);
    expect(mine.body.attachments).toHaveLength(1);
    const theirs = await apiGet(`/api/tasks/${task.id}`, applicant.token);
    expect(theirs.body.attachments).toEqual([]);
    expect(theirs.body.attachmentCount).toBe(1);
  });
});

describe("removing it", () => {
  it("lets a task manager remove a file, and nobody else", async () => {
    const { admin, task } = await sourcingTask();
    const sent = await upload(admin.token, task.id, PNG);
    const worker = await createUserWithToken("WORKER");

    expect((await apiDelete(`/api/tasks/${task.id}/attachments/${sent.body.id}`, worker.token)).status).toBe(403);
    expect((await apiDelete(`/api/tasks/${task.id}/attachments/${sent.body.id}`, admin.token)).status).toBe(204);
    expect((await fetchFile(sent.body.url, admin.token)).status).toBe(404);
  });
});
