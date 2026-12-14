/**
 * What a Partimer must hand in before staff can verify them (decided by
 * Magnus 2026-12-14):
 *
 * - date of birth (18 or over) and their 11-digit NIN
 * - a photo of one ID: NIN slip or card, voter's card, driver's licence or
 *   international passport
 * - a selfie
 * - a CV (everyone)
 * - proof of enrolment if they chose Student work: an admission or
 *   acceptance letter, school ID, or a letter from the school
 *
 * They can sign up and look around without any of it. Until it is all in,
 * the app says "Your account is not verified", and staff cannot approve them.
 */

export const MIN_AGE = 18;

/** Returns the 11 digits, or null if it is not a NIN. */
export function cleanNin(raw: unknown): string | null {
  const digits = String(raw ?? "").replace(/[\s-]/g, "");
  return /^\d{11}$/.test(digits) ? digits : null;
}

/** "YYYY-MM-DD" -> a UTC date, or null if it is not a real calendar date. */
export function parseDob(raw: unknown): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(raw ?? "").trim());
  if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const date = new Date(Date.UTC(y, mo - 1, d));
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== mo - 1 || date.getUTCDate() !== d) return null;
  return date;
}

export function ageOn(dob: Date, now = new Date()): number {
  let age = now.getUTCFullYear() - dob.getUTCFullYear();
  const beforeBirthday =
    now.getUTCMonth() < dob.getUTCMonth() ||
    (now.getUTCMonth() === dob.getUTCMonth() && now.getUTCDate() < dob.getUTCDate());
  if (beforeBirthday) age -= 1;
  return age;
}

/** Only the last four digits ever leave the server for the Partimer's own screens. */
export function ninLast4(nin: string | null | undefined): string | null {
  return nin ? nin.slice(-4) : null;
}

/**
 * Where someone is, in the words the app shows:
 * NOT_STARTED  "Your account is not verified" - not everything handed in yet
 * IN_REVIEW    handed in, waiting on staff (or the automatic check)
 * VERIFIED     cleared to work
 * NEEDS_FIX    rejected; they fix it and hand in again
 */
export type Verification = "NOT_STARTED" | "IN_REVIEW" | "VERIFIED" | "NEEDS_FIX";

export function verificationOf(u: { kycStatus: string; kycSubmittedAt?: Date | null }): Verification {
  if (u.kycStatus === "VERIFIED" || u.kycStatus === "TIER_APPROVED") return "VERIFIED";
  if (u.kycStatus === "REJECTED") return "NEEDS_FIX";
  return u.kycSubmittedAt ? "IN_REVIEW" : "NOT_STARTED";
}
