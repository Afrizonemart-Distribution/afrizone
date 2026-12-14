import { describe, it, expect } from "vitest";
import { apiGet, apiPost } from "./http";
import { createUserWithToken, testPrisma } from "./helpers";
import { TERMS_VERSION } from "../src/services/terms";

describe("accepting the Part Time terms", () => {
  it("will not create an email account without the tick box", async () => {
    const base = { name: "No Tick", email: `notick-${Date.now()}@afrizone.work`, password: "password123" };
    for (const acceptTerms of [undefined, false, "true", 1]) {
      const res = await apiPost("/api/auth/register", { ...base, acceptTerms });
      expect(res.status).toBe(400);
    }
    expect(await testPrisma().user.count({ where: { email: base.email } })).toBe(0);
  });

  it("records when and which version an email sign-up accepted", async () => {
    const res = await apiPost("/api/auth/register", {
      acceptTerms: true,
      name: "Ticked Box",
      email: `ticked-${Date.now()}@afrizone.work`,
      password: "password123",
    });
    expect(res.status).toBe(200);
    expect(res.body.user.termsCurrent).toBe(true);
    expect(res.body.user.termsVersion).toBe(TERMS_VERSION);
    expect(res.body.user.termsAcceptedAt).toBeTruthy();
  });

  it("lets a phone sign-up from an old app through, then asks in the app", async () => {
    const phone = `+234809${String(Date.now()).slice(-7)}`;
    const reqRes = await apiPost("/api/auth/otp/request", { phone });
    const old = await apiPost("/api/auth/otp/verify", { phone, code: reqRes.body.devCode });
    expect(old.status).toBe(200);
    expect(old.body.user.termsCurrent).toBe(false);

    const token = old.body.token;
    expect((await apiGet("/api/me", token)).body.termsCurrent).toBe(false);
    expect((await apiPost("/api/me/accept-terms", { version: "0.9" }, token)).status).toBe(409);
    const ok = await apiPost("/api/me/accept-terms", { version: TERMS_VERSION }, token);
    expect(ok.status).toBe(200);
    expect((await apiGet("/api/me", token)).body.termsCurrent).toBe(true);
    expect(await testPrisma().auditLog.count({ where: { action: "terms.accepted", entityId: old.body.user.id } })).toBe(1);
  });

  it("records the tick box on a new phone sign-up that sends it", async () => {
    const phone = `+234808${String(Date.now()).slice(-7)}`;
    const reqRes = await apiPost("/api/auth/otp/request", { phone });
    const res = await apiPost("/api/auth/otp/verify", { phone, code: reqRes.body.devCode, acceptTerms: true });
    expect(res.body.isNewUser).toBe(true);
    expect(res.body.user.termsCurrent).toBe(true);
  });

  it("needs a signed-in user to accept", async () => {
    expect((await apiPost("/api/me/accept-terms", { version: TERMS_VERSION })).status).toBe(401);
    const { token } = await createUserWithToken("WORKER");
    expect((await apiPost("/api/me/accept-terms", { version: TERMS_VERSION }, token)).status).toBe(200);
  });
});
