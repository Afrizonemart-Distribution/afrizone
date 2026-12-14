import { api, ApiError } from '../api/client';
import type { User } from '../api/types';
import type { OnboardingState } from './OnboardingContext';
import { dobToIso } from '../lib/kyc';

export type SubmitOutcome = {
  status: 'PENDING' | 'VERIFIED' | 'REJECTED';
  note: string | null;
};

/**
 * POST /api/me/kyc/submit, from onboarding's final step (selfie.tsx) - one
 * call site for the request + user-cache update, mirroring app/(auth)/kyc.tsx's own
 * submit(). Bank/TIN are deliberately not collected during onboarding (both
 * are optional here, same as on the server) - added later from Profile.
 */
export async function submitOnboarding(
  state: OnboardingState,
  updateUser: (patch: Partial<User>) => Promise<void>,
): Promise<SubmitOutcome> {
  const result = await api.submitKyc({
    tier: state.tier ?? undefined,
    idType: state.idType ?? undefined,
    nin: state.nin.replace(/\s/g, ''),
    dateOfBirth: dobToIso(state.dob) ?? undefined,
  });
  await updateUser({
    kycStatus: result.kycStatus,
    kycNote: result.kycNote ?? null,
    verification: result.verification,
    tiers: state.tier ? [state.tier] : [],
  });
  const status = result.kycStatus === 'REJECTED' || result.kycStatus === 'VERIFIED' ? result.kycStatus : 'PENDING';
  return { status, note: result.kycNote ?? null };
}

export { ApiError };
