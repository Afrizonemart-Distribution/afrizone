import React, { useState } from 'react';
import { Text, View, StyleSheet } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { GoogleButton } from '../../src/components/GoogleButton';
import { Banner } from '../../src/components/Feedback';
import { ObScreen, ObField, ObPasswordField, ObButton } from '../../src/onboarding/ObUI';
import { obColors } from '../../src/onboarding/onboardingTheme';
import { useAuth } from '../../src/auth/AuthContext';

const emailValid = (e: string) => /^\S+@\S+\.\S+$/.test(e.trim());

/**
 * Sign in: email and password, Google, or AfriZone. A Partimer whose email
 * isn't confirmed yet is sent to the code screen (a fresh code is already on
 * its way). Phone numbers aren't a way in any more: they're confirmed inside
 * the identity check, after sign-in.
 *
 * After sign-in everyone goes to Home, where a banner leads to the identity
 * check until it's done.
 */
export default function LoginScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ email?: string; confirmed?: string }>();
  const { loginPassword } = useAuth();

  const [email, setEmail] = useState(params.email ? String(params.email) : '');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const confirmed = params.confirmed === '1';

  const canSignIn = emailValid(email) && password.length > 0;

  async function onSignIn() {
    if (!canSignIn || busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await loginPassword(email, password);
      if (res.kind === '2fa') {
        router.push({ pathname: '/(auth)/twofactor', params: { challenge: res.challenge } });
      } else if (res.kind === 'verify-email') {
        router.push({ pathname: '/(auth)/verify-email', params: { email: res.email, devCode: res.devCode ?? '' } });
      } else {
        router.replace('/(tabs)/home');
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not sign in.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <ObScreen
      onBack={() => router.back()}
      title="Sign in"
      subtitle="Welcome back. Sign in to find work near you."
      primaryLabel="Sign in"
      onPrimary={onSignIn}
      primaryDisabled={!canSignIn || busy}
      primaryLoading={busy}
      footnote={
        <Text style={styles.footnoteText}>
          Don&apos;t have an account?{' '}
          <Text style={styles.footnoteLink} onPress={() => router.push('/(auth)/register')}>
            Create account
          </Text>
        </Text>
      }
    >
      {confirmed && !error ? (
        <Banner tone="money" icon="check-circle" title="Email confirmed" message="Your account is ready. Sign in to carry on." />
      ) : null}
      {error ? <Banner tone="danger" icon="alert" title="Couldn't sign in" message={error} /> : null}

      <ObField label="Email" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoComplete="email" placeholder="you@email.com" />
      <ObPasswordField label="Password" value={password} onChangeText={setPassword} placeholder="Your password" autoComplete="password" onSubmitEditing={onSignIn} returnKeyType="go" autoFocus={confirmed} />
      <Text style={styles.forgotText} onPress={() => router.push('/(auth)/forgot')}>
        Forgot password?
      </Text>

      <View style={styles.dividerRow}>
        <View style={styles.dividerLine} />
        <Text style={styles.dividerText}>Or sign in with</Text>
        <View style={styles.dividerLine} />
      </View>

      <GoogleButton onSuccess={() => router.replace('/(tabs)/home')} onError={setError} />
      <ObButton label="Continue with AfriZone" variant="outline" onPress={() => router.push('/(auth)/afrizone')} />

      <Text style={styles.forgotText} onPress={() => router.push('/(auth)/staff')}>
        AZM staff? Open your workspace
      </Text>
    </ObScreen>
  );
}

const styles = StyleSheet.create({
  dividerRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  dividerLine: { flex: 1, height: 1, backgroundColor: obColors.line },
  dividerText: { color: obColors.textMut, fontFamily: 'PlusJakartaSans_400Regular', fontSize: 13 },
  forgotText: { color: obColors.goldDeep, fontSize: 13, fontFamily: 'PlusJakartaSans_700Bold', alignSelf: 'flex-end' },
  footnoteText: { color: obColors.textMut, fontFamily: 'PlusJakartaSans_400Regular', fontSize: 13, textAlign: 'center' },
  footnoteLink: { color: obColors.goldDeep, fontFamily: 'PlusJakartaSans_700Bold' },
});
