import { describe, it, expect } from "vitest";
import { apiGet, apiPost } from "./http";
import { createUserWithToken, testPrisma } from "./helpers";

/** Puts files on record as if the app had uploaded them. */
/** The identity check needs a confirmed phone first (routes/verifyContact.ts). */
async function withPhone(userId: string) {
  await testPrisma().user.update({ where: { id: userId }, data: { phone: `+23480${String(Date.now()).slice(-8)}${Math.floor(Math.random() * 10)}`, phoneVerifiedAt: new Date() } });
}

async function handIn(userId: string, ...types: string[]) {
  for (const docType of types) {
    await testPrisma().kycDocument.create({
      data: { userId, docType, filename: `${docType}.jpg`, path: `/x/${docType}.jpg`, mimeType: "image/jpeg" },
    });
  }
}

const FULL = {
  tin: "12345678",
  bankMasked: "****1234",
  bankCode: "058",
  bankAccountNumber: "0123456789",
  bankName: "GTBank",
  tier: "REMOTE",
  idType: "IDENTITY_CARD",
  nin: "123 4567 8901",
  dateOfBirth: "2000-05-17",
};

describe("worker KYC submission", () => {
  it("is not verified until the whole check is handed in", async () => {
    const { token, user } = await createUserWithToken("WORKER");
    await withPhone(user.id);
    expect((await apiGet("/api/me", token)).body.verification).toBe("NOT_STARTED");

    // Each missing piece is named, and nothing is saved.
    expect((await apiPost("/api/me/kyc/submit", { ...FULL, nin: "1234" }, token)).body.field).toBe("nin");
    expect((await apiPost("/api/me/kyc/submit", { ...FULL, dateOfBirth: "2000-02-30" }, token)).body.field).toBe("dateOfBirth");
    expect((await apiPost("/api/me/kyc/submit", { ...FULL, idType: "SCHOOL_ID" }, token)).body.field).toBe("idType");
    expect((await apiPost("/api/me/kyc/submit", FULL, token)).body.field).toBe("ID");
    await handIn(user.id, "ID");
    expect((await apiPost("/api/me/kyc/submit", FULL, token)).body.field).toBe("SELFIE");
    await handIn(user.id, "SELFIE");
    const noCv = await apiPost("/api/me/kyc/submit", FULL, token);
    expect(noCv.status).toBe(400);
    expect(noCv.body.field).toBe("CV");
    expect((await testPrisma().user.findUnique({ where: { id: user.id } }))?.kycSubmittedAt).toBeNull();

    await handIn(user.id, "CV");
    const res = await apiPost("/api/me/kyc/submit", FULL, token);
    expect(res.status).toBe(200);
    expect(res.body.kycStatus).toBe("PENDING");
    expect(res.body.verification).toBe("IN_REVIEW");
    expect(res.body.tiers).toContain("REMOTE");
    expect(res.body.ninLast4).toBe("8901");
    expect(JSON.stringify(res.body)).not.toContain("12345678901");

    const stored = await testPrisma().user.findUnique({ where: { id: user.id } });
    expect(stored?.nin).toBe("12345678901");
    expect(stored?.kycSubmittedAt).not.toBeNull();
    expect(stored?.cvDocumentId).toBeTruthy();
    expect(stored?.tin).toBe("12345678");
  });

  it("refuses anyone under 18", async () => {
    const { token, user } = await createUserWithToken("WORKER");
    await withPhone(user.id);
    await handIn(user.id, "ID", "SELFIE", "CV");
    const year = new Date().getUTCFullYear() - 17;
    const res = await apiPost("/api/me/kyc/submit", { ...FULL, dateOfBirth: `${year}-01-01` }, token);
    expect(res.status).toBe(400);
    expect(res.body.field).toBe("dateOfBirth");
  });

  it("asks a student for proof of enrolment", async () => {
    const { token, user } = await createUserWithToken("WORKER");
    await withPhone(user.id);
    await handIn(user.id, "ID", "SELFIE", "CV");
    const res = await apiPost("/api/me/kyc/submit", { ...FULL, tier: "STUDENT" }, token);
    expect(res.status).toBe(400);
    expect(res.body.field).toBe("DOCS");
    await handIn(user.id, "DOCS");
    expect((await apiPost("/api/me/kyc/submit", { ...FULL, tier: "STUDENT" }, token)).status).toBe(200);
  });

  // Regression: `tier as Tier` was a compile-time cast only, so ANY string off
  // the request body was stored. This column is what applications.ts gates task
  // eligibility on, so an unchecked tier meant a worker could self-assert
  // whatever a task required and apply to it.
  it("rejects a tier that is not in the known tier list", async () => {
    const { token, user } = await createUserWithToken("WORKER");
    await withPhone(user.id);

    const res = await apiPost("/api/me/kyc/submit", { ...FULL, tier: "SOURCING_RIDER" }, token);

    expect(res.status).toBe(400);

    const stored = await testPrisma().user.findUnique({ where: { id: user.id } });
    expect(stored?.tiers ?? "").not.toContain("SOURCING_RIDER");
  });
});

describe("admin KYC decisions", () => {
  it("rejects a decision from a non-admin role", async () => {
    const { token: workerToken, user: worker } = await createUserWithToken("WORKER", {
      kycStatus: "PENDING",
    });
    const res = await apiPost(`/api/workers/${worker.id}/kyc`, { decision: "TIER_APPROVED" }, workerToken);
    expect(res.status).toBe(403);
  });

  it("rejects an invalid decision value", async () => {
    const { token: adminToken } = await createUserWithToken("SUPER_ADMIN");
    const { user: worker } = await createUserWithToken("WORKER", { kycStatus: "PENDING" });
    const res = await apiPost(`/api/workers/${worker.id}/kyc`, { decision: "MAYBE" }, adminToken);
    expect(res.status).toBe(400);
  });

  it("cannot verify someone who hasn't handed the check in", async () => {
    const { token: adminToken } = await createUserWithToken("SUPER_ADMIN");
    const { user: worker } = await createUserWithToken("WORKER", { kycStatus: "PENDING" });
    const res = await apiPost(`/api/workers/${worker.id}/kyc`, { decision: "TIER_APPROVED" }, adminToken);
    expect(res.status).toBe(409);
    expect((await testPrisma().user.findUnique({ where: { id: worker.id } }))?.kycStatus).toBe("PENDING");
  });

  it("sends a rejected Partimer back to hand in again", async () => {
    const { token: adminToken } = await createUserWithToken("SUPER_ADMIN");
    const { user: worker } = await createUserWithToken("WORKER", { kycStatus: "PENDING", kycSubmittedAt: new Date() });
    expect((await apiPost(`/api/workers/${worker.id}/kyc`, { decision: "REJECTED" }, adminToken)).status).toBe(200);
    expect((await testPrisma().user.findUnique({ where: { id: worker.id } }))?.kycSubmittedAt).toBeNull();
  });

  it("approves a worker's KYC as SUPER_ADMIN", async () => {
    const { token: adminToken } = await createUserWithToken("SUPER_ADMIN");
    const { user: worker } = await createUserWithToken("WORKER", { kycStatus: "PENDING", kycSubmittedAt: new Date() });

    const res = await apiPost(`/api/workers/${worker.id}/kyc`, { decision: "TIER_APPROVED" }, adminToken);
    expect(res.status).toBe(200);
    expect(res.body.kycStatus).toBe("TIER_APPROVED");

    const stored = await testPrisma().user.findUnique({ where: { id: worker.id } });
    expect(stored?.kycStatus).toBe("TIER_APPROVED");
  });
});

// "rejects a worker's KYC as HR_ADMIN" and "404s for a worker id that
// doesn't exist" live in test/kycDecisionHrAdmin.test.ts and
// test/kycDecisionNotFound.test.ts, not here - see the note in either for why.
