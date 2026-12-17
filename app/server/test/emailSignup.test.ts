import { describe, it, expect } from "vitest";
import { apiGet, apiPost } from "./http";
import { createUserWithToken, testPrisma } from "./helpers";
import { toE164 } from "../src/routes/verifyContact";

const prisma = () => testPrisma();
let n = 0;
const fresh = () => `signup-${Date.now()}-${++n}@example.com`;

function signup(email: string, extra: Record<string, unknown> = {}) {
  return apiPost("/api/auth/register", {
    name: "Amaka Obi",
    email,
    password: "correct horse",
    country: "NG",
    city: "Kano",
    acceptTerms: true,
    ...extra,
  });
}

describe("sign up with email, confirm it, then sign in", () => {
  it("creates the account without signing in, and emails a code", async () => {
    const email = fresh();
    const res = await signup(email);
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ verifyEmail: true, email });
    expect(res.body.token).toBeUndefined();
    expect(res.body.devCode).toMatch(/^\d{6}$/);
    const user = await prisma().user.findUniqueOrThrow({ where: { email } });
    expect(user).toMatchObject({ country: "NG", location: "Kano", emailVerifiedAt: null });
  });

  it("refuses to sign in until the email is confirmed, and sends a new code", async () => {
    const email = fresh();
    await signup(email);
    const login = await apiPost("/api/auth/login", { email, password: "correct horse" });
    expect(login.status).toBe(403);
    expect(login.body).toMatchObject({ code: "EMAIL_UNVERIFIED", email });
    expect(login.body.devCode).toMatch(/^\d{6}$/);
  });

  it("confirms the email with the code, then signs in", async () => {
    const email = fresh();
    const res = await signup(email);
    expect((await apiPost("/api/auth/email/verify", { email, code: "000000" })).status).toBe(400);
    const ok = await apiPost("/api/auth/email/verify", { email, code: res.body.devCode });
    expect(ok.body).toEqual({ verified: true });
    const login = await apiPost("/api/auth/login", { email, password: "correct horse" });
    expect(login.status).toBe(200);
    expect(login.body.token).toBeTruthy();
  });

  it("asks for a live country and a city", async () => {
    expect((await signup(fresh(), { city: "" })).body.field).toBe("city");
    expect((await signup(fresh(), { country: "ZZ" })).body.field).toBe("country");
  });

  it("answers the same for an unknown email when a code is asked for", async () => {
    const res = await apiPost("/api/auth/email/send", { email: fresh() });
    expect(res.body).toEqual({ sent: true });
  });
});

describe("phone number inside the identity check", () => {
  it("confirms a number with a text code and puts it on the account", async () => {
    const { user, token } = await createUserWithToken("WORKER");
    const sent = await apiPost("/api/me/phone/send", { phone: "0803 555 0101" }, token);
    expect(sent.status).toBe(200);
    expect(sent.body.phone).toBe("+2348035550101");
    const ok = await apiPost("/api/me/phone/verify", { phone: "+2348035550101", code: sent.body.devCode }, token);
    expect(ok.body).toMatchObject({ verified: true, phoneLast4: "0101" });
    const after = await prisma().user.findUniqueOrThrow({ where: { id: user.id } });
    expect(after.phone).toBe("+2348035550101");
    expect(after.phoneVerifiedAt).toBeTruthy();
  });

  it("won't take a number that's on someone else's account", async () => {
    const { user: other } = await createUserWithToken("WORKER");
    await prisma().user.update({ where: { id: other.id }, data: { phone: "+2348035550202", phoneVerifiedAt: new Date() } });
    const { token } = await createUserWithToken("WORKER");
    expect((await apiPost("/api/me/phone/send", { phone: "08035550202" }, token)).status).toBe(409);
  });

  it("shows the checklist with email green and the rest red for a new account", async () => {
    const { user, token } = await createUserWithToken("WORKER");
    await prisma().user.update({ where: { id: user.id }, data: { emailVerifiedAt: new Date() } });
    const res = await apiGet("/api/me/verification", token);
    const states = Object.fromEntries(res.body.items.map((i: any) => [i.key, i.state]));
    expect(states).toEqual({ email: "verified", phone: "not_verified", nin: "not_verified", id: "not_verified", selfie: "not_verified", cv: "not_verified" });
    expect(res.body.allVerified).toBe(false);
  });

  it("won't send the identity check without a confirmed phone", async () => {
    const { token } = await createUserWithToken("WORKER");
    const res = await apiPost("/api/me/kyc/submit", { nin: "12345678901", dateOfBirth: "1995-01-01", idType: "NIN_SLIP" }, token);
    expect(res.status).toBe(400);
    expect(res.body.field).toBe("phone");
  });

  it("reads Nigerian numbers however they're typed", () => {
    expect(toE164("08031234567")).toBe("+2348031234567");
    expect(toE164("2348031234567")).toBe("+2348031234567");
    expect(toE164("+234 803 123 4567")).toBe("+2348031234567");
  });
});

describe("the identity check, one part at a time", () => {
  async function handIn(userId: string, ...types: string[]) {
    for (const docType of types) {
      await prisma().kycDocument.create({ data: { userId, docType, filename: `${docType}.jpg`, path: `/x/${docType}.jpg`, mimeType: "image/jpeg" } });
    }
  }
  const states = async (token: string) =>
    Object.fromEntries((await apiGet("/api/me/verification", token)).body.items.map((i: any) => [i.key, i.state]));

  it("saves the NIN without the phone, and each part shows as added", async () => {
    const { user, token } = await createUserWithToken("WORKER");
    await prisma().user.update({ where: { id: user.id }, data: { emailVerifiedAt: new Date() } });

    const saved = await apiPost("/api/me/kyc/identity", { nin: "123 4567 8901", dateOfBirth: "1996-04-02", state: "Kano" }, token);
    expect(saved.status).toBe(200);
    expect(saved.body.ninLast4).toBe("8901");
    expect((await states(token)).nin).toBe("added");
    expect((await states(token)).phone).toBe("not_verified");

    // An ID photo counts once its kind is saved too.
    await handIn(user.id, "ID");
    expect((await states(token)).id).toBe("not_verified");
    expect((await apiPost("/api/me/kyc/id-type", { idType: "VOTER_ID" }, token)).status).toBe(200);
    expect((await states(token)).id).toBe("added");
  });

  it("refuses an under-18 date of birth and an unknown ID type", async () => {
    const { token } = await createUserWithToken("WORKER");
    expect((await apiPost("/api/me/kyc/identity", { nin: "12345678901", dateOfBirth: "2015-01-01" }, token)).body.field).toBe("dateOfBirth");
    expect((await apiPost("/api/me/kyc/id-type", { idType: "LIBRARY_CARD" }, token)).body.field).toBe("idType");
  });

  it("offers Send for checking only when every part is in, then sends the saved parts", async () => {
    const { user, token } = await createUserWithToken("WORKER");
    await prisma().user.update({ where: { id: user.id }, data: { emailVerifiedAt: new Date() } });
    await apiPost("/api/me/kyc/identity", { nin: "22345678901", dateOfBirth: "1995-01-01" }, token);
    await apiPost("/api/me/kyc/id-type", { idType: "PASSPORT" }, token);
    await handIn(user.id, "ID", "SELFIE", "CV");

    let list = (await apiGet("/api/me/verification", token)).body;
    expect(list.canSubmit).toBe(false); // the phone is still missing
    expect(list.doneCount).toBe(5);

    await prisma().user.update({ where: { id: user.id }, data: { phone: "+2348035559911", phoneVerifiedAt: new Date() } });
    list = (await apiGet("/api/me/verification", token)).body;
    expect(list.canSubmit).toBe(true);

    // Nothing in the body: the saved NIN, date of birth and ID type are used.
    const sent = await apiPost("/api/me/kyc/submit", {}, token);
    expect(sent.status).toBe(200);
    list = (await apiGet("/api/me/verification", token)).body;
    expect(list.review).toBe("IN_REVIEW");
    expect(list.canSubmit).toBe(false);
    expect(Object.values(await states(token)).filter((s) => s === "in_review").length).toBe(4);
  });
});
