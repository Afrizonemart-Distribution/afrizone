import React, { useState } from 'react';
import { useRouter } from 'expo-router';
import { Banner } from '../../src/components/Feedback';
import { ObScreen, ObField, ObSuccessModal } from '../../src/onboarding/ObUI';
import { useAuth } from '../../src/auth/AuthContext';

const emailValid = (e: string) => /^\S+@\S+\.\S+$/.test(e.trim());

/**
 * Forgot password. A Partimer gets a 6-digit code by email and goes straight
 * to the reset screen to type it with the new password (server:
 * routes/verifyContact.ts sendResetCode). Staff get a link to the admin
 * console instead, so for them this only confirms the email went.
 *
 * The answer is the same whether or not the email has an account.
 */
export default function ForgotScreen() {
  const router = useRouter();
  const { passwordForgot } = useAuth();

  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [staffSent, setStaffSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit() {
    if (!emailValid(email) || busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await passwordForgot(email);
      if (res.method !== 'link') {
        // Unknown emails land here too, so nobody can tell which emails have accounts.
        router.replace({ pathname: '/(auth)/reset', params: { email: email.trim(), devCode: res.devCode ?? '' } });
      } else {
        setStaffSent(true);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not send a reset code.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <ObScreen
      onBack={() => router.back()}
      title="Forgot password"
      subtitle="Enter the email on your account. We'll send you a 6-digit code to set a new password."
      primaryLabel="Send code"
      onPrimary={onSubmit}
      primaryDisabled={!emailValid(email) || busy}
      primaryLoading={busy}
    >
      {error ? <Banner tone="danger" icon="alert" title="Couldn't continue" message={error} /> : null}

      <ObField label="Email" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoComplete="email" placeholder="you@email.com" autoFocus onSubmitEditing={onSubmit} returnKeyType="go" />

      <ObSuccessModal
        visible={staffSent}
        title="Check your email"
        message="This is a staff account, so we've emailed a link. Open it to reset your password on the admin console."
        actionLabel="Back to sign in"
        onAction={() => router.replace('/(auth)/login')}
        onClose={() => setStaffSent(false)}
      />
    </ObScreen>
  );
}
