import React, { useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';
import { KycUploadStep } from '../../src/components/KycUpload';
import { ObScreen, ObChip } from '../../src/onboarding/ObUI';
import { obColors } from '../../src/onboarding/onboardingTheme';
import { useOnboarding } from '../../src/onboarding/OnboardingContext';
import { ID_TYPES, TIERS, STUDENT_PROOF } from '../../src/lib/kyc';
import { IdentityFields, identityFieldsOk } from '../../src/components/IdentityFields';

/**
 * Onboarding screen 07, "Upload your ID" - folding in what used to be
 * app/(auth)/kyc.tsx's separate 'docs' step (the tier-specific supporting
 * document), since both are "upload a document" and the tier was already
 * chosen on the previous screen.
 */
export default function IdUploadScreen() {
  const router = useRouter();
  const { state, update } = useOnboarding();
  const [idType, setIdType] = useState<string | null>(state.idType);
  const [idDocId, setIdDocId] = useState<string | null>(state.idDocId);
  const [docsDocId, setDocsDocId] = useState<string | null>(state.docsDocId);
  const [cvDocId, setCvDocId] = useState<string | null>(state.cvDocId);
  const [dob, setDob] = useState(state.dob);
  const [nin, setNin] = useState(state.nin);

  const selectedTier = TIERS.find((t) => t.key === state.tier);
  // Everyone: date of birth, NIN, one ID, a CV. Students also prove enrolment.
  const isStudent = state.tier === 'STUDENT';
  const canContinue =
    identityFieldsOk(dob, nin) && !!idDocId && !!idType && !!cvDocId && (!isStudent || !!docsDocId);

  function onContinue() {
    if (!canContinue) return;
    update({ idType, idDocId, docsDocId, cvDocId, dob, nin });
    router.push('/(auth)/selfie');
  }

  return (
    <ObScreen
      onBack={() => router.back()}
      eyebrow="Identity · 2 of 3"
      title="Prove who you are"
      primaryLabel="Continue"
      onPrimary={onContinue}
      primaryDisabled={!canContinue}
    >
      <IdentityFields dob={dob} onDob={setDob} nin={nin} onNin={setNin} />

      <View style={{ gap: 8 }}>
        <Text style={styles.label}>Which ID are you uploading?</Text>
        <View style={styles.chipRow}>
          {ID_TYPES.map((t) => (
            <ObChip key={t.key} label={t.label} selected={idType === t.key} onPress={() => setIdType(t.key)} />
          ))}
        </View>
      </View>

      <KycUploadStep
        icon="id"
        title="Your ID document"
        sub="NIN slip or card, voter's card, driver's licence or passport photo page. All four corners visible, text readable."
        docType="ID"
        docId={idDocId}
        onUploaded={setIdDocId}
      />

      <KycUploadStep
        icon="id"
        title="Your CV"
        sub="Everyone needs one, even a short one: your name, contacts, school and any work you have done."
        docType="CV"
        allowPdf
        docId={cvDocId}
        onUploaded={setCvDocId}
      />

      <KycUploadStep
        icon="id"
        title={isStudent ? 'Proof that you are a student' : 'Anything else for your work (optional)'}
        sub={isStudent ? STUDENT_PROOF : selectedTier?.docLabel ?? 'A certificate or anything that shows your experience.'}
        docType="DOCS"
        allowPdf
        docId={docsDocId}
        onUploaded={setDocsDocId}
      />
    </ObScreen>
  );
}

const styles = StyleSheet.create({
  label: { fontSize: 13, fontFamily: 'PlusJakartaSans_700Bold', color: obColors.textMut },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
});
