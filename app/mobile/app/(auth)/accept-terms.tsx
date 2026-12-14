import React, { useState } from 'react';
import { Text } from 'react-native';
import { useRouter } from 'expo-router';
import { Banner } from '../../src/components/Feedback';
import { ObScreen } from '../../src/onboarding/ObUI';
import { obColors } from '../../src/onboarding/onboardingTheme';
import { useAuth } from '../../src/auth/AuthContext';
import { api } from '../../src/api/client';
import { TermsTick } from '../../src/components/TermsTick';
import { openLegal } from '../../src/lib/legal';
import { homeRouteFor } from '../../src/lib/accountType';

/**
 * Shown once to a Partimer who has not accepted the current Part Time terms:
 * everyone who joined before the sign-up tick box, on an old app build, or
 * before the terms last changed. AuthGate (app/_layout.tsx) sends them here.
 */
export default function AcceptTermsScreen() {
  const router = useRouter();
  const { user, updateUser, signOut } = useAuth();
  const [accepted, setAccepted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onAccept() {
    if (!accepted || busy || !user) return;
    setBusy(true);
    setError(null);
    try {
      const res = await api.acceptTerms(user.currentTermsVersion ?? '');
      await updateUser({ termsCurrent: true, currentTermsVersion: res.termsVersion });
      router.replace(homeRouteFor(user.accountType) as never);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save that. Try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <ObScreen
      eyebrow="Before you carry on"
      title="Our terms are published"
      subtitle="We've written down how Part Time works, how we use your data and how you get paid. Please read them and tick the box to keep using the app."
      primaryLabel="Accept and continue"
      onPrimary={onAccept}
      primaryDisabled={!accepted || busy}
      primaryLoading={busy}
      footnote={
        <Text style={{ color: obColors.textMut, fontFamily: 'PlusJakartaSans_400Regular', fontSize: 12.5, textAlign: 'center' }}>
          Not now?{' '}
          <Text style={{ color: obColors.navy, fontFamily: 'PlusJakartaSans_700Bold' }} onPress={() => void signOut()}>Sign out</Text>
        </Text>
      }
    >
      {error ? <Banner tone="danger" icon="alert" title="Not saved" message={error} /> : null}
      <Text style={{ color: obColors.navy, fontFamily: 'PlusJakartaSans_700Bold', fontSize: 14 }} onPress={() => openLegal('')}>
        Read all docs and policies
      </Text>
      <TermsTick checked={accepted} onChange={setAccepted} />
    </ObScreen>
  );
}
