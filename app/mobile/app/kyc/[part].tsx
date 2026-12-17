import React, { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api } from '../../src/api/client';
import { useAuth } from '../../src/auth/AuthContext';
import { AppBackHeader } from '../../src/appui/AppUI';
import { Banner } from '../../src/components/Feedback';
import { IdentityFields, identityFieldsOk } from '../../src/components/IdentityFields';
import { KycUploadStep } from '../../src/components/KycUpload';
import { StatePicker } from '../../src/components/StatePicker';
import { ID_TYPES, STUDENT_PROOF, dobToIso } from '../../src/lib/kyc';
import { ObButton, ObChip } from '../../src/onboarding/ObUI';
import { obColors } from '../../src/onboarding/onboardingTheme';

/**
 * One part of the identity check, on its own (server: routes/me.ts
 * /kyc/identity, /kyc/id-type and /kyc/documents). Each part saves when it's
 * done, in any order, so a Partimer can do what they have the details for now
 * and come back for the rest. Sending it all for checking happens on the
 * Verify your account screen, once everything is in.
 *
 *   /kyc/identity  NIN, date of birth and the state they live in
 *   /kyc/id        which ID, then a photo of it
 *   /kyc/selfie    a selfie
 *   /kyc/cv        a CV (photo or PDF)
 *   /kyc/student   proof of enrolment, for students
 */

type Part = 'identity' | 'id' | 'selfie' | 'cv' | 'student';

const TITLES: Record<Part, string> = {
  identity: 'NIN and date of birth',
  id: 'Photo of your ID',
  selfie: 'Selfie',
  cv: 'Your CV',
  student: "Proof you're a student",
};

export default function KycPartScreen() {
  const { part: raw } = useLocalSearchParams<{ part: string }>();
  const part = (['identity', 'id', 'selfie', 'cv', 'student'].includes(String(raw)) ? raw : 'identity') as Part;
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user } = useAuth();

  const [nin, setNin] = useState('');
  const [dob, setDob] = useState('');
  const [homeState, setHomeState] = useState<string | null>((user as { state?: string | null } | null)?.state ?? null);
  const [idType, setIdType] = useState<string | null>((user as { idType?: string | null } | null)?.idType ?? null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function saveIdentity() {
    const iso = dobToIso(dob);
    if (!iso || busy) return;
    setBusy(true);
    setError(null);
    try {
      await api.saveKycIdentity({ nin: nin.replace(/\D/g, ''), dateOfBirth: iso, ...(homeState ? { state: homeState } : {}) });
      router.back();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save.');
    } finally {
      setBusy(false);
    }
  }

  async function uploadedId() {
    if (!idType) return;
    try {
      await api.saveKycIdType(idType);
      router.back();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Photo saved, but the ID type was not. Try again.');
    }
  }

  return (
    <ScrollView
      style={styles.root}
      contentContainerStyle={{ paddingTop: insets.top + 16, paddingHorizontal: 18, paddingBottom: insets.bottom + 40, gap: 16 }}
      keyboardShouldPersistTaps="handled"
    >
      <AppBackHeader title={TITLES[part]} onBack={() => router.back()} />
      {error ? <Banner tone="danger" icon="alert" title="Not saved" message={error} /> : null}

      {part === 'identity' ? (
        <>
          <Text style={styles.lead}>We check these against the national records. Only the last 4 digits of your NIN are ever shown in the app.</Text>
          <IdentityFields dob={dob} onDob={setDob} nin={nin} onNin={setNin} />
          <StatePicker value={homeState} onChange={setHomeState} />
          <ObButton label="Save" onPress={saveIdentity} loading={busy} disabled={!identityFieldsOk(dob, nin) || !homeState || busy} />
        </>
      ) : null}

      {part === 'id' ? (
        <>
          <Text style={styles.lead}>Which ID are you using? Then take a clear photo of it, with all four corners showing.</Text>
          <View style={styles.chips}>
            {ID_TYPES.map((t) => (
              <ObChip key={t.key} label={t.label} selected={idType === t.key} onPress={() => setIdType(t.key)} />
            ))}
          </View>
          {idType ? (
            <KycUploadStep
              icon="id"
              title="Photo of your ID"
              sub="Flat, in good light, nothing covering it."
              docType="ID"
              docId={null}
              onUploaded={uploadedId}
            />
          ) : null}
        </>
      ) : null}

      {part === 'selfie' ? (
        <>
          <Text style={styles.lead}>Face the camera in good light, without glasses or a hat. We match it to the photo on your ID.</Text>
          <KycUploadStep icon="camera" title="Take a selfie" sub="Just your face, looking straight ahead." docType="SELFIE" preferCamera docId={null} onUploaded={() => router.back()} />
        </>
      ) : null}

      {part === 'cv' ? (
        <>
          <Text style={styles.lead}>A short one is fine: where you have worked or studied, and what you are good at. A photo of a printed CV works too.</Text>
          <KycUploadStep icon="id" title="Upload your CV" sub="PDF or a photo." docType="CV" allowPdf docId={null} onUploaded={() => router.back()} />
        </>
      ) : null}

      {part === 'student' ? (
        <>
          <Text style={styles.lead}>{STUDENT_PROOF}.</Text>
          <KycUploadStep icon="id" title="Proof of enrolment" sub="PDF or a photo." docType="DOCS" allowPdf docId={null} onUploaded={() => router.back()} />
        </>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: obColors.bg },
  lead: { fontSize: 16, lineHeight: 23, fontFamily: 'PlusJakartaSans_400Regular', color: obColors.textMut },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
