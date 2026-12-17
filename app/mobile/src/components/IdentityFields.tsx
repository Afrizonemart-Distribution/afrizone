import React from 'react';
import { View } from 'react-native';
import { ObField } from '../onboarding/ObUI';
import { ageFromIso, dobToIso, formatDobInput, ninOk } from '../lib/kyc';

/**
 * Date of birth and NIN: both mandatory for the identity check
 * (server/src/services/kycRules.ts). Shared by onboarding and the
 * re-verification wizard.
 */
export function IdentityFields({
  dob,
  onDob,
  nin,
  onNin,
}: {
  dob: string;
  onDob: (v: string) => void;
  nin: string;
  onNin: (v: string) => void;
}) {
  const iso = dobToIso(dob);
  const dobHint =
    dob.length === 10 && !iso
      ? 'That is not a real date. Use DD/MM/YYYY.'
      : iso && ageFromIso(iso) < 18
        ? 'You must be 18 or older to work on Part Time.'
        : 'As it appears on your ID.';
  const ninDigits = nin.replace(/\s/g, '');
  return (
    <View style={{ gap: 14 }}>
      <ObField
        label="Date of birth"
        value={dob}
        onChangeText={(t) => onDob(formatDobInput(t))}
        placeholder="DD/MM/YYYY"
        keyboardType="number-pad"
        maxLength={10}
        hint={dobHint}
      />
      <ObField
        label="NIN (National Identification Number)"
        value={nin}
        onChangeText={(t) => onNin(t.replace(/[^\d\s]/g, '').slice(0, 13))}
        placeholder="11 digits"
        keyboardType="number-pad"
        maxLength={13}
        hint={
          ninDigits.length > 0 && !ninOk(nin)
            ? `${ninDigits.length} of 11 digits`
            : 'On your NIN slip or card. Dial *346# to get it if you have lost it.'
        }
      />
    </View>
  );
}

/** Both fields filled in correctly, and 18 or older. */
export function identityFieldsOk(dob: string, nin: string): boolean {
  const iso = dobToIso(dob);
  return !!iso && ageFromIso(iso) >= 18 && ninOk(nin);
}
