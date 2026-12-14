// Mart events (Blueprint §5).
//
// Since 2026-12-14 no event creates a task: every task is created by hand.
// Events are still accepted, signed and logged (as IGNORED), and a retry is
// still free, so Mart's sender keeps working.
import { describe, it, expect, beforeAll } from "vitest";
import crypto from "crypto";
import { SELF } from "cloudflare:test";
import { apiGet } from "./http";
import { createUserWithToken, testPrisma } from "./helpers";
import { decodePayload, intakeMartEvent, verifyMartSignature } from "../src/services/martEvents";

const prisma = () => testPrisma() as any;

const SECRET = "local-dev-mart-inbound-secret";

// Task.createdById is a required foreign key, so a generated task still needs a
// person to attribute it to - work the platform created is attributed to a real
// admin rather than dead-ending at "the system". Production always has one
// (the seed creates it), so the fixture reflects that rather than each test
// remembering.
beforeAll(async () => {
  await createUserWithToken("SUPER_ADMIN");
});

let seq = 0;
function evt(type: string, data: Record<string, unknown>, id?: string) {
  seq += 1;
  return {
    eventId: id ?? `evt_${seq}_${Date.now()}`,
    type,
    occurredAt: new Date().toISOString(),
    data,
  };
}

/** Post a signed event through the real worker handler. */
async function postSigned(body: unknown, opts: { secret?: string; skewSeconds?: number } = {}) {
  const raw = JSON.stringify(body);
  const ts = String(Math.floor(Date.now() / 1000) + (opts.skewSeconds ?? 0));
  const sig = crypto
    .createHmac("sha256", opts.secret ?? SECRET)
    .update(`${ts}.${raw}`)
    .digest("hex");
  const res = await SELF.fetch("http://local.test/api/integrations/mart/events", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Afz-Timestamp": ts,
      "X-Afz-Signature": sig,
    },
    body: raw,
  });
  return { status: res.status, body: (await res.json().catch(() => undefined)) as any };
}

describe("the signature", () => {
  const body = '{"eventId":"e1"}';
  const ts = String(Math.floor(Date.now() / 1000));
  const good = crypto.createHmac("sha256", SECRET).update(`${ts}.${body}`).digest("hex");

  it("accepts a correctly signed request", () => {
    expect(verifyMartSignature(body, ts, good, SECRET).ok).toBe(true);
  });

  it("refuses a body that was changed after signing", () => {
    expect(verifyMartSignature('{"eventId":"e2"}', ts, good, SECRET).ok).toBe(false);
  });

  it("refuses a timestamp that was changed after signing", () => {
    // The timestamp is INSIDE the signed string. If it were merely sent
    // alongside, moving it would cost an attacker nothing and the replay window
    // would be decorative.
    const moved = String(Number(ts) - 30);
    expect(verifyMartSignature(body, moved, good, SECRET).ok).toBe(false);
  });

  it("refuses a replay from outside the window", () => {
    const old = String(Math.floor(Date.now() / 1000) - 600);
    const sig = crypto.createHmac("sha256", SECRET).update(`${old}.${body}`).digest("hex");
    // Correctly signed, but six minutes ago. Paystack's own scheme has no
    // timestamp and is replayable forever; we control both ends here.
    expect(verifyMartSignature(body, old, sig, SECRET).ok).toBe(false);
  });

  it("refuses when the integration is not configured", () => {
    // No secret must never mean "let everything through".
    expect(verifyMartSignature(body, ts, good, undefined).ok).toBe(false);
  });

  it("refuses a missing signature outright", () => {
    expect(verifyMartSignature(body, ts, undefined, SECRET).ok).toBe(false);
    expect(verifyMartSignature(body, undefined, good, SECRET).ok).toBe(false);
  });
});

describe("the endpoint", () => {
  it("rejects an unsigned request with 401", async () => {
    const res = await SELF.fetch("http://local.test/api/integrations/mart/events", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(evt("stock.low", { sku: "X" })),
    });
    expect(res.status).toBe(401);
  });

  it("rejects a request signed with the wrong secret", async () => {
    const res = await postSigned(evt("stock.low", { sku: "X" }), { secret: "not-the-secret" });
    expect(res.status).toBe(401);
  });

  it("rejects a stale request", async () => {
    const res = await postSigned(evt("stock.low", { sku: "X" }), { skewSeconds: -600 });
    expect(res.status).toBe(401);
  });

  it("rejects an unknown event type", async () => {
    const res = await postSigned(evt("customer.angry", {}));
    expect(res.status).toBe(400);
  });

  it("rejects an event with no id", async () => {
    const res = await postSigned({ type: "stock.low", data: { sku: "X" } });
    expect(res.status).toBe(400);
    expect(res.body.error).toContain("eventId");
  });
});

describe("events never create a task", () => {
  it("logs stock.low and listing.needs_media as IGNORED, with no task", async () => {
    const before = await prisma().task.count();
    for (const e of [
      evt("stock.low", { sku: `SKU-${Date.now()}`, productName: "Peak Milk 400g", region: "lagos-mainland" }),
      evt("listing.needs_media", { listingId: `LST-${Date.now()}`, productName: "Indomie Chicken 70g" }),
    ]) {
      const res = await postSigned(e);
      expect(res.status).toBe(202);
      expect(res.body.status).toBe("IGNORED");
      expect(res.body.taskId).toBeNull();
      const row = await prisma().martEvent.findUnique({ where: { eventId: e.eventId } });
      expect(row.status).toBe("IGNORED");
    }
    expect(await prisma().task.count()).toBe(before);
  });
});

describe("event types that went with stores and deliveries", () => {
  it("refuses store.applied and order.confirmed as unknown types", async () => {
    for (const type of ["store.applied", "order.confirmed"]) {
      const res = await postSigned(evt(type, { martOrderId: `AZM-${Date.now()}` }));
      expect(res.status).toBe(400);
      expect(res.body.error).toMatch(/type must be one of/);
    }
  });
});

describe("a retry is free", () => {
  it("answers 200 and logs the event once", async () => {
    const e = evt("stock.low", { sku: `SKU-RETRY-${Date.now()}`, productName: "Retried Item" });

    const first = await postSigned(e);
    // The SAME eventId - Mart retrying after a timeout.
    const retry = await postSigned(e);

    expect(first.status).toBe(202);
    expect(retry.status).toBe(200);
    expect(retry.body.duplicate).toBe(true);

    const rows = await prisma().martEvent.findMany({ where: { eventId: e.eventId } });
    expect(rows).toHaveLength(1);
  });
});

describe("what an operator can see", () => {
  it("lists events with a tally of what happened to them", async () => {
    const admin = await createUserWithToken("SUPER_ADMIN");
    await postSigned(evt("stock.low", { sku: `SKU-TALLY-${Date.now()}`, productName: "Tallied" }));

    const res = await apiGet("/api/admin/mart/events", admin.token);
    expect(res.status).toBe(200);
    expect(res.body.counts.IGNORED).toBeGreaterThanOrEqual(1);
    expect(res.body.events.length).toBeGreaterThan(0);
  });

  it("no longer serves generation rules", async () => {
    const admin = await createUserWithToken("SUPER_ADMIN");
    expect((await apiGet("/api/admin/mart/rules", admin.token)).status).toBe(404);
  });

  it("keeps the operations screen away from workers", async () => {
    const worker = await createUserWithToken("WORKER");
    expect((await apiGet("/api/admin/mart/events", worker.token)).status).toBe(403);
  });
});
