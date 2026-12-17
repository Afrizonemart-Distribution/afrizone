import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { api } from '../../src/api/client';
import { Banner } from '../../src/components/Feedback';
import { CodeInput } from '../../src/components/CodeInput';
import { ObScreen } from '../../src/onboarding/ObUI';
import { obColors } from '../../src/onboarding/onboardingTheme';

const RESEND_AFTER_S = 45;

/**
 * Confirm your email: the 6-digit code from the sign-up email (server:
 * routes/verifyContact.ts). Once it's right they go to Sign in, with the
 * email filled in. Reached after sign-up, and from Sign in when the email
 * hasn't been confirmed yet.
 */
export default function VerifyEmailScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ email: string; devCode?: string }>();
  const email = String(params.email ?? '');
  const [code, setCode] = useState(params.devCode ? String(params.devCode) : '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [wait, setWait] = useState(RESEND_AFTER_S);

  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  async function confirm(value = code) {
    if (value.length !== 6 || busy) return;
    setBusy(true);
    setError(null);
    try {
      await api.confirmEmail(email, value);
      router.replace({ pathname: '/(auth)/login', params: { email, confirmed: '1' } });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'That code didn’t work.');
      setCode('');
    } finally {
      setBusy(false);
    }
  }

  async function resend() {
    if (wait > 0) return;
    setError(null);
    try {
      const r = await api.sendEmailCode(email);
      if (r.devCode) setCode(r.devCode);
      setNote('We sent a new code. Check your inbox and spam folder.');
      setWait(RESEND_AFTER_S);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not send a new code.');
    }
  }

  return (
    <ObScreen
      onBack={() => router.replace('/(auth)/login')}
      title="Check your email"
      subtitle={`We sent a 6-digit code to ${email}. Enter it to finish creating your account.`}
      primaryLabel="Confirm email"
      onPrimary={() => confirm()}
      primaryDisabled={code.length !== 6 || busy}
      primaryLoading={busy}
      footnote={
        <Text style={styles.foot}>
          No email?{' '}
          {wait > 0 ? (
            <Text style={styles.wait}>Send again in {wait}s</Text>
          ) : (
            <Text style={styles.link} onPress={resend}>
              Send it again
            </Text>
          )}
        </Text>
      }
    >
      {error ? <Banner tone="danger" icon="alert" title="Not confirmed" message={error} /> : null}
      {note && !error ? <Banner tone="indigo" icon="mail" title="Code sent" message={note} /> : null}
      <View style={{ marginTop: 8 }}>
        <CodeInput value={code} onChange={setCode} onComplete={(c) => confirm(c)} disabled={busy} error={!!error} autoFocus />
      </View>
      <Text style={styles.hint}>The code works for 30 minutes. Look in your spam folder if it isn&apos;t in your inbox.</Text>
    </ObScreen>
  );
}

const styles = StyleSheet.create({
  foot: { color: obColors.textMut, fontFamily: 'PlusJakartaSans_400Regular', fontSize: 14, textAlign: 'center' },
  wait: { color: obColors.textMut, fontFamily: 'PlusJakartaSans_600SemiBold' },
  link: { color: obColors.goldDeep, fontFamily: 'PlusJakartaSans_700Bold' },
  hint: { color: obColors.textMut, fontFamily: 'PlusJakartaSans_400Regular', fontSize: 13, lineHeight: 19 },
});
