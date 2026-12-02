/**
 * Account-type copy and routing, in one place.
 *
 * Every account is INDIVIDUAL now: store and courier accounts were removed
 * from Part Time (2026-12-02). readAccountType() still accepts whatever a route
 * param holds, so an old link with ?accountType=STORE lands on an ordinary
 * sign-up rather than an error.
 */
import type { AccountType } from '../api/types';

/** A route param, of whatever shape expo-router hands over, as a real type. */
export function readAccountType(_raw: unknown): AccountType {
  return 'INDIVIDUAL';
}

export const ACCOUNT_COPY: Record<
  AccountType,
  { label: string; registerTitle: string; registerSubtitle: string }
> = {
  INDIVIDUAL: {
    label: 'Individual',
    registerTitle: 'Create Account',
    registerSubtitle: "Join AfriZone PartTime as a Partimer. You'll verify your identity (KYC) right after.",
  },
};

/** Where an account belongs after sign-in. */
export function homeRouteFor(_accountType: AccountType | undefined): string {
  return '/(tabs)/home';
}
