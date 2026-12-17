import { Router, Response } from "express";
import { prisma } from "../prisma";
import { requireAuth, AuthedRequest } from "../auth";
import { email as mailer, isRealEmail } from "../services/email";
import { renderPartimerEmail, sendWelcomeIfDue } from "../services/partimerEmail";
import { sms } from "../services/sms";
import { verificationOf } from "../services/kycRules";
import { devAuthShortcutsEnabled } from "../env";
import { MAX_ATTEMPTS, digestsEqual, generateOtpCode, hashCode, newSalt, normalisePhone } from "./authOtp";

/**
 * Confirming the two ways we reach a Partimer.
 *
 *   Email  at sign-up. POST /api/auth/register sends a 6-digit code; the
 *          Partimer enters it, then signs in. A WORKER can't sign in with a
 *          password until it's done (auth.ts login answers EMAIL_UNVERIFIED and
 *          sends a fresh code).
 *   Phone  inside the identity check, after sign-in. A text code to the number
 *          they give; the identity check can't be sent until it's done.
 *
 * Codes reuse the OtpCode table: `phone` holds the email address or phone
 * number the code was sent to, `purpose` says which.
 *
 * GET /api/me/verification is the checklist the app shows, each item green
 * (done) or red (not yet).
 */

export const authRouter = Router();
export const meRouter = Router();

const EMAIL_PURPOSE = "verify_email";
const PHONE_PURPOSE = "verify_phone";
const EMAIL_TTL_MS = 30 * 60 * 1000;
const PHONE_TTL_MS = 10 * 60 * 1000;
const WINDOW_MS = 60 * 60 * 1000;
const MAX_SENDS = 5;
const isDev = devAuthShortcutsEnabled;

/** A Nigerian number however it was typed, as +234…; anything else as given. */
export function toE164(raw: unknown): string {
  const s = normalisePhone(String(raw ?? ""));
  const digits = s.replace(/\D/g, "");
  if (/^0\d{10}$/.test(digits)) return `+234${digits.slice(1)}`;
  if (/^234\d{10}$/.test(digits)) return `+${digits}`;
  return s.startsWith("+") ? `+${digits}` : `+${digits}`;
}

export async function recentSends(target: string, purpose: string): Promise<number> {
  return prisma.otpCode.count({ where: { phone: target, purpose, createdAt: { gte: new Date(Date.now() - WINDOW_MS) } } });
}

export async function issueCode(target: string, purpose: string, ttlMs: number): Promise<string> {
  const code = generateOtpCode();
  const salt = newSalt();
  await prisma.otpCode.create({
    data: { phone: target, purpose, codeSalt: salt, codeHash: hashCode(code, salt, target, purpose), expiresAt: new Date(Date.now() + ttlMs) },
  });
  return code;
}

export type CheckResult = { ok: true } | { ok: false; status: 400 | 429; error: string };

export async function checkCode(target: string, purpose: string, code: string): Promise<CheckResult> {
  const otp = await prisma.otpCode.findFirst({
    where: { phone: target, purpose, consumedAt: null },
    orderBy: { createdAt: "desc" },
  });
  if (!otp || otp.expiresAt < new Date()) return { ok: false, status: 400, error: "That code is wrong or has expired. Ask for a new one." };
  if (otp.attempts >= MAX_ATTEMPTS) return { ok: false, status: 429, error: "Too many tries. Ask for a new code." };
  if (!digestsEqual(otp.codeHash, hashCode(code, otp.codeSalt ?? "", target, purpose))) {
    await prisma.otpCode.update({ where: { id: otp.id }, data: { attempts: otp.attempts + 1 } });
    return { ok: false, status: 400, error: "That code is wrong or has expired. Ask for a new one." };
  }
  await prisma.otpCode.update({ where: { id: otp.id }, data: { consumedAt: new Date() } });
  return { ok: true };
}

export const RESET_PURPOSE = "reset_password";
const RESET_TTL_MS = 30 * 60 * 1000;

/**
 * A Partimer's password reset: a 6-digit code by email, typed into the app
 * with the new password (POST /api/auth/password/reset {email, code, password}).
 * Staff keep the admin-console link (routes/authAdmin.ts). Quietly does
 * nothing for an unknown or rate-limited address. Returns the code only where
 * dev shortcuts are on.
 */
export async function sendResetCode(user: { id: string; name: string; email: string }): Promise<string | null> {
  const address = user.email.trim().toLowerCase();
  if ((await recentSends(address, RESET_PURPOSE)) >= MAX_SENDS) return null;
  const code = await issueCode(address, RESET_PURPOSE, RESET_TTL_MS);
  const subject = `${code} is your AZM Part Time reset code`;
  const { text, html } = renderPartimerEmail(user.name, {
    subject,
    heading: "Reset your password",
    paragraphs: [
      `Your code is ${code}.`,
      "Enter it in the app with your new password. It works for 30 minutes, once.",
      "If you didn't ask to reset your password, ignore this email. Your password stays as it is.",
    ],
  });
  try {
    const went = await mailer.sendBatch([{ to: user.email, subject, text, html }]);
    if (!went) console.error("[reset] code not sent: RESEND_API_KEY is not set");
  } catch (e) {
    console.error(`[reset] code email failed for user ${user.id}: ${e instanceof Error ? e.message : String(e)}`);
  }
  return isDev() ? code : null;
}

/**
 * Send the sign-up code to an unconfirmed Partimer's email. Quietly does
 * nothing for an unknown, already-confirmed or rate-limited address: callers
 * answer the same either way, so nobody can test which emails have accounts.
 * Returns the code only where dev shortcuts are on, for tests.
 */
export async function sendEmailCode(emailRaw: string): Promise<string | null> {
  const address = String(emailRaw || "").trim().toLowerCase();
  const user = await prisma.user.findUnique({ where: { email: address } });
  if (!user || user.role !== "WORKER" || user.emailVerifiedAt || !isRealEmail(user.email)) return null;
  if ((await recentSends(address, EMAIL_PURPOSE)) >= MAX_SENDS) return null;
  const code = await issueCode(address, EMAIL_PURPOSE, EMAIL_TTL_MS);
  const minutes = Math.round(EMAIL_TTL_MS / 60000);
  const { text, html } = renderPartimerEmail(user.name, {
    subject: `${code} is your AZM Part Time code`,
    heading: "Confirm your email",
    paragraphs: [
      `Your code is ${code}.`,
      `Enter it in the app to finish creating your account. It works for ${minutes} minutes.`,
      "If you didn't sign up for AZM Part Time, you can ignore this email.",
    ],
  });
  try {
    const went = await mailer.sendBatch([{ to: user.email, subject: `${code} is your AZM Part Time code`, text, html }]);
    if (!went) console.error("[verify] email code not sent: RESEND_API_KEY is not set");
  } catch (e) {
    console.error(`[verify] email code failed for user ${user.id}: ${e instanceof Error ? e.message : String(e)}`);
  }
  return isDev() ? code : null;
}

// POST /api/auth/email/send {email}: a new sign-up code. Same answer whatever happened.
authRouter.post("/email/send", async (req, res) => {
  const email = String(req.body?.email || "").trim().toLowerCase();
  if (!/^\S+@\S+\.\S+$/.test(email)) return res.status(400).json({ error: "Please enter a valid email address" });
  const devCode = await sendEmailCode(email);
  res.json({ sent: true, ...(devCode ? { devCode } : {}) });
});

// POST /api/auth/email/verify {email, code}: confirms the email. The Partimer signs in next.
authRouter.post("/email/verify", async (req, res) => {
  const email = String(req.body?.email || "").trim().toLowerCase();
  const code = String(req.body?.code || "").trim();
  if (!email || !/^\d{6}$/.test(code)) return res.status(400).json({ error: "Enter the 6-digit code from the email" });
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user) return res.status(400).json({ error: "That code is wrong or has expired. Ask for a new one." });
  if (user.emailVerifiedAt) return res.json({ verified: true });
  const check = await checkCode(email, EMAIL_PURPOSE, code);
  if (!check.ok) return res.status(check.status).json({ error: check.error });
  await prisma.user.update({ where: { id: user.id }, data: { emailVerifiedAt: new Date() } });
  // The welcome email waits until we know the address is theirs.
  await sendWelcomeIfDue(user.id);
  res.json({ verified: true });
});

// POST /api/me/phone/send {phone}: a text code to the number they want on their account.
meRouter.post("/phone/send", requireAuth, async (req: AuthedRequest, res: Response) => {
  const phone = toE164(req.body?.phone);
  if (!/^\+\d{10,15}$/.test(phone)) return res.status(400).json({ error: "Enter a valid phone number" });
  const taken = await prisma.user.findFirst({ where: { phone, id: { not: req.user!.id } }, select: { id: true } });
  if (taken) return res.status(409).json({ error: "That number is already on another account. Use a different number, or contact support." });
  if ((await recentSends(phone, PHONE_PURPOSE)) >= MAX_SENDS) {
    return res.status(429).json({ error: "Too many codes. Try again in an hour." });
  }
  const code = await issueCode(phone, PHONE_PURPOSE, PHONE_TTL_MS);
  try {
    await sms.sendOtp(phone, code);
  } catch (e) {
    console.error("[verify] phone code not sent:", e instanceof Error ? e.message : e);
    return res.status(502).json({ error: "We couldn't send a text to that number. Check it and try again.", code: "SMS_FAILED" });
  }
  res.json({ sent: true, phone, ...(isDev() && !sms.enabled ? { devCode: code } : {}) });
});

// POST /api/me/phone/verify {phone, code}: puts the confirmed number on the account.
meRouter.post("/phone/verify", requireAuth, async (req: AuthedRequest, res: Response) => {
  const phone = toE164(req.body?.phone);
  const code = String(req.body?.code || "").trim();
  if (!/^\d{6}$/.test(code)) return res.status(400).json({ error: "Enter the 6-digit code from the text" });
  const check = await checkCode(phone, PHONE_PURPOSE, code);
  if (!check.ok) return res.status(check.status).json({ error: check.error });
  const taken = await prisma.user.findFirst({ where: { phone, id: { not: req.user!.id } }, select: { id: true } });
  if (taken) return res.status(409).json({ error: "That number is already on another account." });
  await prisma.user.update({ where: { id: req.user!.id }, data: { phone, phoneVerifiedAt: new Date() } });
  res.json({ verified: true, phoneLast4: phone.slice(-4) });
});

export type CheckState = "verified" | "in_review" | "added" | "not_verified" | "needs_fix";

/**
 * GET /api/me/verification: what the app's "Verify your account" screen
 * shows. Each item is verified (green), added or in review (amber: done,
 * waiting for the check), or not done / needs fixing (red).
 */
meRouter.get("/verification", requireAuth, async (req: AuthedRequest, res: Response) => {
  const user = await prisma.user.findUnique({ where: { id: req.user!.id } });
  if (!user) return res.status(404).json({ error: "User not found" });
  const docs = await prisma.kycDocument.findMany({
    where: { userId: user.id, docType: { in: ["ID", "SELFIE", "CV", "DOCS"] } },
    select: { docType: true },
  });
  const has = (t: string) => docs.some((d) => d.docType === t);
  const review = verificationOf(user);
  // Each part of the identity check. A decision on the whole check colours
  // every part; before that, a part is 'added' (done, not yet sent for
  // checking) or 'in_review' (sent, waiting for us).
  const part = (done: boolean): CheckState =>
    review === "VERIFIED" ? "verified"
      : !done ? "not_verified"
      : review === "NEEDS_FIX" ? "needs_fix"
      : review === "IN_REVIEW" ? "in_review"
      : "added";

  const items = [
    { key: "email", label: "Email address", detail: user.email, state: (user.emailVerifiedAt ? "verified" : "not_verified") as CheckState },
    {
      key: "phone",
      label: "Phone number",
      detail: user.phone && user.phoneVerifiedAt ? `Ends in ${user.phone.slice(-4)}` : "Confirm it with a text code",
      state: (user.phone && user.phoneVerifiedAt ? "verified" : "not_verified") as CheckState,
    },
    { key: "nin", label: "NIN and date of birth", detail: user.nin ? `NIN ending ${user.nin.slice(-4)}` : "Your 11-digit NIN", state: part(!!user.nin && !!user.dateOfBirth) },
    {
      key: "id",
      label: "Photo of your ID",
      detail: "National ID, voter's card, passport or driver's licence",
      // The kind of ID is saved with the photo; an older upload without it counts once sent.
      state: part(has("ID") && (!!user.idType || review !== "NOT_STARTED")),
    },
    { key: "selfie", label: "Selfie", detail: "Matched to the photo on your ID", state: part(has("SELFIE")) },
    { key: "cv", label: "CV", detail: "A short one is fine", state: part(has("CV") || !!user.cvDocumentId) },
  ];
  // Students also show they're enrolled (same rule as POST /me/kyc/submit).
  if (String(user.tiers || "").split(",").includes("STUDENT")) {
    items.push({ key: "student", label: "Proof you're a student", detail: "Admission letter, school ID or a letter from your school", state: part(has("DOCS")) });
  }
  const done = (i: { state: CheckState }) => i.state !== "not_verified";
  // Everything in, nothing waiting on us: the Partimer can send it for checking.
  const canSubmit = (review === "NOT_STARTED" || review === "NEEDS_FIX") && items.every(done);
  res.json({
    review,
    note: user.kycNote,
    items,
    allVerified: items.every((i) => i.state === "verified"),
    canSubmit,
    doneCount: items.filter(done).length,
  });
});
