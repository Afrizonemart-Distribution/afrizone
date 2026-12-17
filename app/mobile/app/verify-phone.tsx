import React, { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api } from '../src/api/client';
import { useAuth } from '../src/auth/AuthContext';
import { AppBackHeader } from '../src/appui/AppUI';
import { Banner } from '../src/components/Feedback';
import { CodeInput } from '../src/components/CodeInput';
import { ObButton, ObField } from '../src/onboarding/ObUI';
import { obColors } from '../src/onboarding/onboardingTheme';

const RESEND_AFTER_S = 45;

/**
 * Confirm your phone number, the first part of the identity check (server:
 * POST /api/me/phone/send and /verify). The number goes on the account once
 * the text code is right. Nigerian numbers can be typed with or without the
 * leading 0.
 */
export default function VerifyPhoneScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { updateUser } = useAuth();
  const [phone, setPhone] = useState('');
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [wait, setWait] = useState(0);

  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  const digits = phone.replace(/\D/g, '');
  const phoneOk = /^0?[789][01]\d{8}$/.test(digits);

  async function send() {
    if (!phoneOk || busy) return;
    setBusy(true);
    setError(null);
    try {
      const r = await api.sendPhoneCode(digits.startsWith('0') ? digits : `0${digits}`);
      setSentTo(r.phone);
      setCode(r.devCode ?? '');
      setWait(RESEND_AFTER_S);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not send a code.');
    } finally {
      setBusy(false);
    }
  }

  async function confirm(value = code) {
    if (!sentTo || value.length !== 6 || busy) return;
    setBusy(true);
    setError(null);
    try {
      await api.confirmPhone(sentTo, value);
      await updateUser({ phone: sentTo } as never);
      router.back();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'That code didn’t work.');
      setCode('');
    } finally {
      setBusy(false);
    }
  }

  return (
    <ScrollView
      style={styles.root}
      contentContainerStyle={{ paddingTop: insets.top + 16, paddingHorizontal: 18, paddingBottom: insets.bottom + 40, gap: 16 }}
      keyboardShouldPersistTaps="handled"
    >
      <AppBackHeader title="Your phone number" onBack={() => router.back()} />
      {error ? <Banner tone="danger" icon="alert" title="Not confirmed" message={error} /> : null}

      {!sentTo ? (
        <>
          <Text style={styles.lead}>We&apos;ll text you a 6-digit code to confirm this number is yours. Use the number you&apos;ll carry while you work.</Text>
          <ObField
            label="Mobile number"
            value={phone}
            onChangeText={(t) => setPhone(t.replace(/[^\d\s]/g, '').slice(0, 14))}
            keyboardType="phone-pad"
            autoComplete="tel"
            placeholder="0803 000 0001"
            autoFocus
            leftAdorn={<Text style={styles.prefix}>🇳🇬 +234</Text>}
          />
          <ObButton label="Text me a code" onPress={send} loading={busy} disabled={!phoneOk || busy} />
        </>
      ) : (
        <>
          <Text style={styles.lead}>Enter the code we texted to {sentTo}.</Text>
          <CodeInput value={code} onChange={setCode} onComplete={(c) => confirm(c)} disabled={busy} error={!!error} autoFocus />
          <ObButton label="Confirm number" onPress={() => confirm()} loading={busy} disabled={code.length !== 6 || busy} />
          <View style={styles.row}>
            <Text
              style={styles.link}
              onPress={() => {
                setSentTo(null);
                setCode('');
                setError(null);
              }}
            >
              Change number
            </Text>
            {wait > 0 ? <Text style={styles.wait}>Send again in {wait}s</Text> : <Text style={styles.link} onPress={send}>Send again</Text>}
          </View>
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: obColors.bg },
  lead: { fontSize: 16, lineHeight: 23, fontFamily: 'PlusJakartaSans_400Regular', color: obColors.textMut },
  prefix: { fontSize: 14, fontFamily: 'PlusJakartaSans_700Bold', color: obColors.navy, borderRightWidth: 1, borderRightColor: obColors.line, paddingRight: 8 },
  row: { flexDirection: 'row', justifyContent: 'space-between' },
  link: { fontSize: 14, fontFamily: 'PlusJakartaSans_700Bold', color: obColors.goldDeep },
  wait: { fontSize: 14, fontFamily: 'PlusJakartaSans_500Medium', color: obColors.textMut },
});
