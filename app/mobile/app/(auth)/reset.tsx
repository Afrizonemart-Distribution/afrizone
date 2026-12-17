import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { api } from '../../src/api/client';
import { Banner } from '../../src/components/Feedback';
import { CodeInput } from '../../src/components/CodeInput';
import { ObScreen, ObField, ObPasswordField, ObSuccessModal } from '../../src/onboarding/ObUI';
import { obColors } from '../../src/onboarding/onboardingTheme';
import { useAuth } from '../../src/auth/AuthContext';

const MIN_PASSWORD = 8;
const RESEND_AFTER_S = 45;

/**
 * Set a new password.
 *
 *   From Forgot password (?email=): the 6-digit code from the email and the
 *   new password, on one screen (server: POST /api/auth/password/reset
 *   {email, code, password}).
 *   From an old reset email's link (?token=): the long token, as before.
 *
 * Then back to Sign in.
 */
export default function ResetScreen() {
  const router = useRouter();
  const { passwordReset } = useAuth();
  const params = useLocalSearchParams<{ token?: string; email?: string; devCode?: string }>();
  const email = typeof params.email === 'string' ? params.email : '';
  const codeMode = !!email;

  const [code, setCode] = useState(typeof params.devCode === 'string' ? params.devCode : '');
  const [token, setToken] = useState(typeof params.token === 'string' ? params.token : '');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [wait, setWait] = useState(codeMode ? RESEND_AFTER_S : 0);

  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  const passOk = password.length >= MIN_PASSWORD;
  const matchOk = confirm.length > 0 && confirm === password;
  const canSubmit = (codeMode ? code.length === 6 : token.trim().length > 0) && passOk && matchOk;

  async function onSubmit() {
    if (!canSubmit || busy) return;
    setBusy(true);
    setError(null);
    try {
      if (codeMode) await api.passwordResetWithCode(email, code, password);
      else await passwordReset(token, password);
      setDone(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not reset your password.');
    } finally {
      setBusy(false);
    }
  }

  async function resend() {
    if (wait > 0) return;
    setError(null);
    try {
      const r = await api.passwordForgot(email);
      if (r.devCode) setCode(r.devCode);
      setNote('We sent a new code. Check your inbox and spam folder.');
      setWait(RESEND_AFTER_S);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not send a new code.');
    }
  }

  return (
    <ObScreen
      onBack={() => router.back()}
      title="Set a new password"
      subtitle={
        codeMode
          ? `If ${email} has an account, we've sent it a 6-digit code. Enter it with your new password.`
          : 'Paste the reset token from your email, then choose a new password.'
      }
      primaryLabel="Save new password"
      onPrimary={onSubmit}
      primaryDisabled={!canSubmit || busy}
      primaryLoading={busy}
      footnote={
        codeMode ? (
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
        ) : undefined
      }
    >
      {error ? <Banner tone="danger" icon="alert" title="Couldn't reset" message={error} /> : null}
      {note && !error ? <Banner tone="indigo" icon="mail" title="Code sent" message={note} /> : null}

      {codeMode ? (
        <View style={{ gap: 6 }}>
          <Text style={styles.label}>Code from the email</Text>
          <CodeInput value={code} onChange={setCode} disabled={busy} error={!!error} autoFocus />
        </View>
      ) : (
        <ObField label="Reset token" value={token} onChangeText={setToken} autoCapitalize="none" autoCorrect={false} placeholder="Paste your token" />
      )}
      <ObPasswordField label="New password" value={password} onChangeText={setPassword} placeholder="Enter new password" hint={`At least ${MIN_PASSWORD} characters.`} />
      <ObPasswordField
        label="Re-enter password"
        value={confirm}
        onChangeText={setConfirm}
        placeholder="Re-enter password"
        error={confirm.length > 0 && !matchOk ? "Passwords don't match." : undefined}
        onSubmitEditing={onSubmit}
        returnKeyType="go"
      />

      <ObSuccessModal
        visible={done}
        title="Password changed"
        message="Your new password is set. Sign in with it now."
        actionLabel="Sign in"
        onAction={() => router.replace({ pathname: '/(auth)/login', params: codeMode ? { email } : {} })}
      />
    </ObScreen>
  );
}

const styles = StyleSheet.create({
  label: { fontSize: 13, fontFamily: 'PlusJakartaSans_600SemiBold', color: obColors.navy },
  foot: { color: obColors.textMut, fontFamily: 'PlusJakartaSans_400Regular', fontSize: 14, textAlign: 'center' },
  wait: { color: obColors.textMut, fontFamily: 'PlusJakartaSans_600SemiBold' },
  link: { color: obColors.goldDeep, fontFamily: 'PlusJakartaSans_700Bold' },
});
