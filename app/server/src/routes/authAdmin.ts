// Admin auth extras: TOTP 2FA, Google SSO, password forgot/reset.
// Mounted under /api/auth.
//
//   POST /api/auth/2fa/verify    { challenge, code }     -> { token, user }
//   POST /api/auth/2fa/setup     (auth)                  -> { otpauthUrl, qrDataUrl, secret }
//   POST /api/auth/2fa/enable    (auth) { code }         -> { enabled: true }
//   POST /api/auth/2fa/disable   (auth) { code }         -> { enabled: false }
//   POST /api/auth/google        { idToken }             -> { token, user }
//   POST /api/auth/password/forgot { email }             -> { sent: true, devToken? }
//   POST /api/auth/password/reset  { token, password }   -> { ok: true }
//
// Reset tokens are hashed (sha256) at rest, single-use, 30-min expiry. 2FA
// secrets are TOTP (RFC 6238). Dev bypass 000000 lives in services/totp.ts.

import { sendWelcomeIfDue } from "../services/partimerEmail";
import { twoFactorRequired } from "../services/twoFactorPolicy";
import { Router } from "express";
import crypto from "crypto";
import { prisma } from "../prisma";
import {
  AuthedRequest,
  requireAuth,
  signToken,
  verifyChallenge,
  signChallenge,
  publicUser,
  hashPassword,
  isAdmin,
  isConsoleRole,
  ACCOUNT_CLOSED,
} from "../auth";
import { Role, ROLES } from "../types";
import { totp } from "../services/totp";
import { google } from "../services/google";
import { devAuthShortcutsEnabled } from "../env";
import { email as mailer } from "../services/email";
import { userActor, writeAudit } from "../util/audit";

const router = Router();

const RESET_TTL_MS = 30 * 60 * 1000; // 30 minutes
// Fail closed - see src/env.ts. This gate controls whether a password-reset
// token is returned in the API response; with NODE_ENV unset on Workers the old
// `!== "production"` test handed that token to any caller who knew an admin's
// email address, which is an account takeover in two requests.
const isDev = devAuthShortcutsEnabled;

function sha256(s: string): string {
  return crypto.createHash("sha256").update(s).digest("hex");
}

// POST /api/auth/2fa/verify: exchange a 2FA challenge + TOTP code for a token.
router.post("/2fa/verify", async (req, res) => {
  const { challenge, code } = req.body || {};
  if (!challenge || !code) {
    return res.status(400).json({ error: "challenge and code are required" });
  }
  let userId: string;
  try {
    userId = verifyChallenge(String(challenge)).sub;
  } catch {
    return res.status(401).json({ error: "Invalid or expired challenge" });
  }
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user || !user.totpEnabled) {
    return res.status(401).json({ error: "Invalid or expired challenge" });
  }
  if (!totp.verify(user.totpSecret || "", String(code))) {
    return res.status(400).json({ error: "Invalid code" });
  }
  const token = signToken({ sub: user.id, role: user.role as Role, email: user.email });
  return res.json({ token, user: publicUser(user) });
});

// POST /api/auth/2fa/setup (auth): generate + store a PENDING secret, return QR.
router.post("/2fa/setup", requireAuth, async (req: AuthedRequest, res) => {
  const user = await prisma.user.findUnique({ where: { id: req.user!.id } });
  if (!user) return res.status(404).json({ error: "User not found" });

  // Re-keying an ALREADY-ENABLED authenticator must prove control of the
  // current one. Without this, anyone who reaches this endpoint can silently
  // replace a live secret with one they generated and then pass 2FA with it,
  // which turns 2FA into a formality rather than a second factor.
  if (user.totpEnabled) {
    const { code } = req.body || {};
    if (!code) {
      return res.status(400).json({ error: "Enter a code from your current authenticator to re-configure 2FA" });
    }
    if (!user.totpSecret || !totp.verify(user.totpSecret, String(code))) {
      return res.status(400).json({ error: "Invalid code" });
    }
  }

  const secret = totp.generateSecret();
  await prisma.user.update({ where: { id: user.id }, data: { totpSecret: secret } });

  const otpauthUrl = totp.otpauthUrl(secret, user.email);
  const qrDataUrl = await totp.qrDataUrl(otpauthUrl);
  return res.json({ otpauthUrl, qrDataUrl, secret });
});

// POST /api/auth/2fa/enable (auth): verify the pending secret, flip enabled on.
router.post("/2fa/enable", requireAuth, async (req: AuthedRequest, res) => {
  const { code } = req.body || {};
  if (!code) return res.status(400).json({ error: "code is required" });
  const user = await prisma.user.findUnique({ where: { id: req.user!.id } });
  if (!user) return res.status(404).json({ error: "User not found" });
  if (!user.totpSecret) {
    return res.status(400).json({ error: "Start 2FA setup first" });
  }
  if (!totp.verify(user.totpSecret, String(code))) {
    return res.status(400).json({ error: "Invalid code" });
  }
  await prisma.user.update({ where: { id: user.id }, data: { totpEnabled: true } });
  return res.json({ enabled: true });
});

// POST /api/auth/2fa/disable (auth): requires a current code.
router.post("/2fa/disable", requireAuth, async (req: AuthedRequest, res) => {
  const { code } = req.body || {};
  if (!code) return res.status(400).json({ error: "code is required" });
  const user = await prisma.user.findUnique({ where: { id: req.user!.id } });
  if (!user) return res.status(404).json({ error: "User not found" });
  if (!user.totpEnabled || !user.totpSecret) {
    return res.status(400).json({ error: "2FA is not enabled" });
  }
  if (!totp.verify(user.totpSecret, String(code))) {
    return res.status(400).json({ error: "Invalid code" });
  }
  await prisma.user.update({
    where: { id: user.id },
    data: { totpEnabled: false, totpSecret: null },
  });
  return res.json({ enabled: false });
});

// POST /api/auth/google: verify Google ID token.
//   context "admin" (default): invite-only, match an existing admin else 400.
//   context "worker": match by googleId/email, else auto-create a WORKER.
router.post("/google", async (req, res) => {
  if (!google.enabled) {
    return res.status(503).json({ error: "Google SSO not configured" });
  }
  const { idToken, context } = req.body || {};
  if (!idToken) return res.status(400).json({ error: "idToken is required" });
  const ctx = context === "worker" ? "worker" : "admin";

  let verified: { email: string; sub: string; name?: string };
  try {
    verified = await google.verifyIdToken(String(idToken));
  } catch {
    return res.status(400).json({ error: "Invalid Google token" });
  }

  // Match by googleId first, then by verified email.
  let user =
    (await prisma.user.findUnique({ where: { googleId: verified.sub } })) ||
    (await prisma.user.findUnique({ where: { email: verified.email } }));
  let isNewUser = false;
  if (user && !ROLES.includes(user.role as Role)) {
    return res.status(403).json({ error: ACCOUNT_CLOSED, code: "ACCOUNT_CLOSED" });
  }

  if (ctx === "admin") {
    // Invite-only: must already exist as an admin. Do NOT auto-create.
    // Allow-by-list. `user.role === "WORKER"` refused exactly one role and
    // admitted every other, so adding any new non-admin role (COURIER is on
    // the roadmap) would have let holders of it sign in to the admin console.
    if (!user || !isConsoleRole(user.role)) {
      return res.status(400).json({ error: "No admin account for this Google email" });
    }
  } else if (!user) {
    // Worker self-serve: auto-create a WORKER linked to this Google account.
    isNewUser = true;
    user = await prisma.user.create({
      data: {
        name: verified.name || "New Partimer", // placeholder when Google has no name
        email: verified.email,
        passwordHash: null,
        googleId: verified.sub,
        role: "WORKER",
        tiers: "",
        kycStatus: "PENDING",
        // Google has already confirmed this address.
        emailVerifiedAt: new Date(),
      },
    });
    await sendWelcomeIfDue(user.id);
  }

  // Link the googleId on first SSO sign-in (matched-by-email case).
  if (user.googleId !== verified.sub || !user.emailVerifiedAt) {
    user = await prisma.user.update({
      where: { id: user.id },
      // Signing in with Google proves the address, so it counts as confirmed.
      data: { googleId: verified.sub, emailVerifiedAt: user.emailVerifiedAt ?? new Date() },
    });
  }
  // Staff with TOTP on must pass it here too, exactly like password login:
  // without this, a staff member's Google account alone skipped their 2FA.
  if (isConsoleRole(user.role) && user.totpEnabled && (await twoFactorRequired())) {
    return res.json({ requires2fa: true, challenge: signChallenge(user.id) });
  }
  const token = signToken({ sub: user.id, role: user.role as Role, email: user.email });
  return res.json({ token, user: publicUser(user), isNewUser });
});

/**
 * The reset email. Staff reset on the admin console from a link; everyone else
 * pastes the code into the app's "Enter reset token" screen, which is what the
 * mobile forgot-password flow already offers.
 */
function resetEmail(to: string, role: string, token: string) {
  const minutes = Math.round(RESET_TTL_MS / 60000);
  const admin = (process.env.WEB_ADMIN_URL || "").replace(/\/+$/, "");
  const staff = role !== "WORKER" && !!admin;
  const link = `${admin}/reset-password?token=${token}`;
  const text = staff
    ? `Someone asked to reset the password on your Afrizone Part Time account.

Reset it here: ${link}

The link works once and expires in ${minutes} minutes. If this was not you, ignore this email and your password stays as it is.`
    : `Someone asked to reset the password on your Afrizone Part Time account.

In the app, tap "Enter reset token" and paste this code:

${token}

The code works once and expires in ${minutes} minutes. If this was not you, ignore this email and your password stays as it is.`;
  const body = staff
    ? `<p><a href="${link}">Reset your password</a></p>`
    : `<p>In the app, tap <b>Enter reset token</b> and paste this code:</p><p style="font-family:monospace;font-size:14px;word-break:break-all">${token}</p>`;
  const html = `<p>Someone asked to reset the password on your Afrizone Part Time account.</p>${body}<p>It works once and expires in ${minutes} minutes. If this was not you, ignore this email and your password stays as it is.</p>`;
  return { to, subject: "Reset your Afrizone Part Time password", text, html };
}

// POST /api/auth/password/forgot: no account enumeration.
router.post("/password/forgot", async (req, res) => {
  const { email } = req.body || {};
  if (!email) return res.status(400).json({ error: "email is required" });

  const user = await prisma.user.findUnique({ where: { email: String(email).toLowerCase() } });
  // Unknown emails answer like a Partimer's, so nobody can tell which emails have accounts.
  const payload: { sent: true; method: "code" | "link"; devToken?: string } = { sent: true, method: user && user.role !== "WORKER" ? "link" : "code" };

  // Partimers get a 6-digit code to type into the app (routes/verifyContact.ts);
  // staff keep the admin-console link below.
  if (user && user.role === "WORKER") {
    const { sendResetCode } = await import("./verifyContact");
    console.log(`[auth] password reset code requested for user ${user.id}`);
    const devCode = await sendResetCode(user);
    return res.json({ sent: true, method: "code", ...(devCode ? { devCode } : {}) });
  }

  if (user) {
    // See webhooks.ts for why this cast: worker-configuration.d.ts's global
    // `Buffer: any` shadows @types/node's real Buffer type, hiding the
    // encoding-aware toString() overload at compile time only.
    const rawToken = (crypto.randomBytes(32) as any).toString("hex");
    await prisma.passwordReset.create({
      data: {
        userId: user.id,
        tokenHash: sha256(rawToken),
        expiresAt: new Date(Date.now() + RESET_TTL_MS),
      },
    });
    // The token goes to the person by email and nowhere else. It used to be
    // written to the Worker log, where anyone who can read Cloudflare logs
    // could take over the account; only the user id is logged now.
    console.log(`[auth] password reset requested for user ${user.id}`);
    try {
      const went = await mailer.sendBatch([resetEmail(user.email, user.role, rawToken)]);
      if (!went) console.error("[auth] reset email not sent: RESEND_API_KEY is not set");
    } catch (e) {
      console.error(`[auth] reset email failed: ${e instanceof Error ? e.message : String(e)}`);
    }
    if (isDev()) payload.devToken = rawToken;
  }
  // Always the same response shape: never reveal whether the email exists.
  return res.json(payload);
});

// POST /api/auth/password/reset: validate token, set new password, single-use.
router.post("/password/reset", async (req, res) => {
  const { token, password } = req.body || {};
  // A Partimer's 6-digit code: {email, code, password}.
  if (req.body?.code && req.body?.email) {
    const email = String(req.body.email).trim().toLowerCase();
    const code = String(req.body.code).trim();
    if (String(password || "").length < 8) {
      return res.status(400).json({ error: "Password must be at least 8 characters" });
    }
    const user = await prisma.user.findUnique({ where: { email } });
    if (!user || user.role !== "WORKER") return res.status(400).json({ error: "That code is wrong or has expired. Ask for a new one." });
    const { checkCode, RESET_PURPOSE } = await import("./verifyContact");
    const check = await checkCode(email, RESET_PURPOSE, code);
    if (!check.ok) return res.status(check.status).json({ error: check.error });
    const passwordHash = await hashPassword(String(password));
    await prisma.user.update({
      where: { id: user.id },
      // The code came to this email, so the address is theirs.
      data: { passwordHash, emailVerifiedAt: user.emailVerifiedAt ?? new Date() },
    });
    await writeAudit(userActor(user.id), "auth.password.reset", "User", user.id, { via: "email_code" });
    return res.json({ ok: true });
  }
  if (!token || !password) {
    return res.status(400).json({ error: "token and password are required" });
  }
  if (String(password).length < 6) {
    return res.status(400).json({ error: "Password must be at least 6 characters" });
  }
  const reset = await prisma.passwordReset.findFirst({
    where: { tokenHash: sha256(String(token)), usedAt: null },
    orderBy: { createdAt: "desc" },
  });
  if (!reset || reset.expiresAt < new Date()) {
    return res.status(400).json({ error: "Invalid or expired token" });
  }
  const passwordHash = await hashPassword(String(password));
  await prisma.$transaction([
    prisma.user.update({ where: { id: reset.userId }, data: { passwordHash } }),
    prisma.passwordReset.update({ where: { id: reset.id }, data: { usedAt: new Date() } }),
  ]);
  return res.json({ ok: true });
});

export default router;
