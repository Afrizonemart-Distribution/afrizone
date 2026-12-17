import React, { useState } from 'react';
import { Text, View, StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';
import { GoogleButton } from '../../src/components/GoogleButton';
import { Banner } from '../../src/components/Feedback';
import { CountryPicker } from '../../src/components/CountryPicker';
import { TermsTick } from '../../src/components/TermsTick';
import { ObScreen, ObField, ObPasswordField } from '../../src/onboarding/ObUI';
import { obColors } from '../../src/onboarding/onboardingTheme';
import { useAuth } from '../../src/auth/AuthContext';

const MIN_PASSWORD = 8;
const emailValid = (e: string) => /^\S+@\S+\.\S+$/.test(e.trim());

/**
 * Sign-up, kept short: name, email, password, country and city. The account is
 * created and a code is emailed (server: routes/verifyContact.ts). They
 * confirm the email on the next screen, then sign in. Everything else (phone,
 * NIN, ID, selfie, CV) is the identity check, done from the banner on Home.
 *
 * Google sign-up skips the email code: Google has already confirmed the address.
 */
export default function RegisterScreen() {
  const router = useRouter();
  const { register } = useAuth();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [country, setCountry] = useState('NG');
  const [city, setCity] = useState('');
  const [terms, setTerms] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const nameOk = name.trim().length >= 2;
  const emailOk = emailValid(email);
  const passOk = password.length >= MIN_PASSWORD;
  const cityOk = city.trim().length >= 2;
  const canSubmit = nameOk && emailOk && passOk && cityOk && terms;

  async function onSubmit() {
    if (!canSubmit || busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await register({ name, email, password, country, city });
      router.replace({ pathname: '/(auth)/verify-email', params: { email: res.email, devCode: res.devCode ?? '' } });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not create your account.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <ObScreen
      onBack={() => router.back()}
      title="Create your account"
      subtitle="It takes a minute. You'll confirm your identity later, from the app."
      primaryLabel="Create account"
      onPrimary={onSubmit}
      primaryDisabled={!canSubmit || busy}
      primaryLoading={busy}
      footnote={
        <Text style={styles.footnoteText}>
          Have an account?{' '}
          <Text style={styles.footnoteLink} onPress={() => router.replace('/(auth)/login')}>
            Sign in
          </Text>
        </Text>
      }
    >
      {error ? <Banner tone="danger" icon="alert" title="Couldn't sign up" message={error} /> : null}

      <ObField label="Full name" value={name} onChangeText={setName} autoCapitalize="words" autoComplete="name" placeholder="Amaka Obi" autoFocus />
      <ObField label="Email" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoComplete="email" placeholder="you@email.com" />
      <ObPasswordField
        label="Password"
        value={password}
        onChangeText={setPassword}
        placeholder="Create a password"
        hint={`At least ${MIN_PASSWORD} characters.`}
      />
      <CountryPicker value={country} onChange={setCountry} />
      <ObField label="City" value={city} onChangeText={setCity} autoCapitalize="words" autoComplete="postal-address-locality" placeholder="Kano" onSubmitEditing={onSubmit} returnKeyType="go" />
      <TermsTick checked={terms} onChange={setTerms} />

      <View style={styles.dividerRow}>
        <View style={styles.dividerLine} />
        <Text style={styles.dividerText}>or</Text>
        <View style={styles.dividerLine} />
      </View>
      <GoogleButton onSuccess={() => router.replace('/(tabs)/home')} onError={setError} />
    </ObScreen>
  );
}

const styles = StyleSheet.create({
  dividerRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  dividerLine: { flex: 1, height: 1, backgroundColor: obColors.line },
  dividerText: { color: obColors.textMut, fontFamily: 'PlusJakartaSans_400Regular', fontSize: 13 },
  footnoteText: { color: obColors.textMut, fontFamily: 'PlusJakartaSans_400Regular', fontSize: 13, textAlign: 'center' },
  footnoteLink: { color: obColors.goldDeep, fontFamily: 'PlusJakartaSans_700Bold' },
});
