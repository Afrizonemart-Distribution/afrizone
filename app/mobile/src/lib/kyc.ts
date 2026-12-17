import type { Tier } from '../api/types';

/**
 * Nigeria document keywords Smile ID's Document Verification recognises
 * (server/src/services/smileIdentity.ts -> NG_ID_TYPES). Only used when Smile
 * ID is configured server-side; harmless to always collect otherwise.
 *
 * Shared by the first-time onboarding flow (app/(auth)/id-upload.tsx) and the
 * standalone re-verification wizard (app/(auth)/kyc.tsx) - one list, not two
 * that can drift.
 */
export const ID_TYPES: { key: string; label: string }[] = [
  { key: 'IDENTITY_CARD', label: 'NIN slip or card' },
  { key: 'VOTER_ID', label: "Voter's card" },
  { key: 'DRIVERS_LICENSE', label: "Driver's licence" },
  { key: 'PASSPORT', label: 'International passport' },
];

/** What students upload (server: services/kycRules.ts). */
export const STUDENT_PROOF = 'Admission or acceptance letter, school ID, or a letter from your school';

/** 11 digits, spaces allowed while typing. */
export function ninOk(raw: string): boolean {
  return /^\d{11}$/.test(raw.replace(/\s/g, ''));
}

/** Types "17052000" as "17/05/2000" while the person keys it in. */
export function formatDobInput(raw: string): string {
  const d = raw.replace(/\D/g, '').slice(0, 8);
  if (d.length <= 2) return d;
  if (d.length <= 4) return `${d.slice(0, 2)}/${d.slice(2)}`;
  return `${d.slice(0, 2)}/${d.slice(2, 4)}/${d.slice(4)}`;
}

/** "DD/MM/YYYY" -> "YYYY-MM-DD" for the server, or null if it is not a real date. */
export function dobToIso(text: string): string | null {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(text.trim());
  if (!m) return null;
  const [d, mo, y] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const date = new Date(Date.UTC(y, mo - 1, d));
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== mo - 1 || date.getUTCDate() !== d) return null;
  if (y < 1900 || date > new Date()) return null;
  return `${m[3]}-${m[2]}-${m[1]}`;
}

/** Whole years old on today's date. */
export function ageFromIso(iso: string): number {
  const [y, mo, d] = iso.split('-').map(Number);
  const now = new Date();
  let age = now.getUTCFullYear() - y;
  if (now.getUTCMonth() + 1 < mo || (now.getUTCMonth() + 1 === mo && now.getUTCDate() < d)) age -= 1;
  return age;
}

export const TIERS: { key: Tier; blurb: string; docLabel: string }[] = [
  { key: 'STUDENT', blurb: 'Campus tasks, surveys, promo.', docLabel: STUDENT_PROOF },
  { key: 'SOURCING', blurb: 'Find an order\'s items near you and deliver them.', docLabel: 'CV' },
  { key: 'REMOTE', blurb: 'Online data, support, freelance.', docLabel: 'Portfolio / CV (optional)' },
  { key: 'PROMO', blurb: 'Activations & field marketing.', docLabel: 'Reference / past activation' },
  { key: 'TRADE', blurb: 'Skilled trades.', docLabel: 'Trade certification' },
];
