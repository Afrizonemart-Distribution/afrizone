import React, { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api, ApiError } from '../src/api/client';
import type { CheckState, VerificationChecklist, VerificationItem } from '../src/api/types';
import { AppBackHeader } from '../src/appui/AppUI';
import { Icon, IconName } from '../src/components/Icon';
import { ObButton } from '../src/onboarding/ObUI';
import { useAuth } from '../src/auth/AuthContext';
import { obColors, obRadii } from '../src/onboarding/onboardingTheme';

/**
 * Verify your account (server: GET /api/me/verification). Every check, each
 * green when done and red when not: email (done at sign-up), phone number
 * (a text code), then the identity check (NIN and date of birth, a photo of
 * an ID, a selfie and a CV), which staff or Smile ID review.
 *
 * Reached from the banner on Home and from Profile. Every part opens on its
 * own and saves when done, in any order (app/kyc/[part].tsx). Send for
 * checking appears once everything, the phone included, is in.
 */

const LOOK: Record<CheckState, { icon: IconName; color: string; bg: string; label: string }> = {
  verified: { icon: 'check', color: obColors.mgreenInk, bg: obColors.mgreenBg, label: 'Verified' },
  in_review: { icon: 'clock', color: obColors.amberInk, bg: obColors.orangeInkBg, label: 'Being checked' },
  added: { icon: 'clock', color: obColors.amberInk, bg: obColors.orangeInkBg, label: 'Added, not sent yet' },
  needs_fix: { icon: 'close', color: obColors.dangerInk, bg: obColors.dangerBg, label: 'Needs fixing' },
  not_verified: { icon: 'close', color: obColors.dangerInk, bg: obColors.dangerBg, label: 'Not verified' },
};

/** Where each row goes. */
const ROUTE: Record<string, string> = {
  phone: '/verify-phone',
  nin: '/kyc/identity',
  id: '/kyc/id',
  selfie: '/kyc/selfie',
  cv: '/kyc/cv',
  student: '/kyc/student',
};

export default function VerificationScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [data, setData] = useState<VerificationChecklist | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const { updateUser } = useAuth();

  const load = useCallback(async () => {
    try {
      setData(await api.getVerification());
      setError(null);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not load your checks');
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load])
  );

  async function sendForChecking() {
    setSending(true);
    setError(null);
    try {
      const u = await api.submitKyc({});
      await updateUser(u);
      await load();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not send it. Try again.');
    } finally {
      setSending(false);
    }
  }

  function open(item: VerificationItem) {
    if (item.state === 'verified' || item.state === 'in_review' || item.key === 'email') return;
    const to = ROUTE[item.key];
    if (to) router.push(to as never);
  }

  const missing = data?.items.find((i) => i.state === 'not_verified' && ROUTE[i.key]);
  const next = !data
    ? null
    : data.canSubmit
      ? {
          label: sending ? 'Sending…' : data.review === 'NEEDS_FIX' ? 'Send again for checking' : 'Send for checking',
          go: sendForChecking,
        }
      : missing
        ? { label: `Next: ${missing.label}`, go: () => open(missing) }
        : null;

  return (
    <View style={styles.root}>
      <ScrollView contentContainerStyle={{ paddingTop: insets.top + 16, paddingHorizontal: 18, paddingBottom: insets.bottom + 120 }}>
        <AppBackHeader title="Verify your account" onBack={() => router.back()} />

        {!data && !error ? <ActivityIndicator color={obColors.navy} style={{ marginTop: 40 }} /> : null}
        {error ? <Text style={styles.error}>{error}</Text> : null}

        {data ? (
          <>
            <View style={[styles.summary, data.allVerified ? styles.summaryOk : styles.summaryTodo]}>
              <View style={[styles.badge, { backgroundColor: data.allVerified ? obColors.mgreenBg : obColors.dangerBg }]}>
                <Icon name={data.allVerified ? 'shield' : 'alert'} size={22} color={data.allVerified ? obColors.mgreenInk : obColors.dangerInk} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.summaryTitle}>
                  {data.allVerified ? 'You are verified' : data.review === 'IN_REVIEW' ? 'We are checking your details' : 'Not verified yet'}
                </Text>
                <Text style={styles.summaryText}>
                  {data.allVerified
                    ? 'You can take paid tasks. Thank you.'
                    : data.review === 'IN_REVIEW'
                      ? 'This usually takes a working day. We will tell you when it is done.'
                      : 'Finish these checks to start taking paid tasks. It takes about 5 minutes.'}
                </Text>
                {data.review === 'NEEDS_FIX' && data.note ? <Text style={styles.note}>{data.note}</Text> : null}
              </View>
            </View>

            <View style={styles.list}>
              {data.items.map((item, i) => {
                const look = LOOK[item.state];
                const tappable = item.state !== 'verified' && item.state !== 'in_review' && item.key !== 'email' && !!ROUTE[item.key];
                return (
                  <Pressable
                    key={item.key}
                    onPress={() => open(item)}
                    disabled={!tappable}
                    style={({ pressed }) => [styles.row, i > 0 && styles.rowLine, pressed && tappable && { opacity: 0.85 }]}
                    accessibilityRole={tappable ? 'button' : undefined}
                    accessibilityLabel={`${item.label}: ${look.label}`}
                  >
                    <View style={[styles.dot, { backgroundColor: look.bg }]}>
                      <Icon name={look.icon} size={16} color={look.color} strokeWidth={2.5} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.label}>{item.label}</Text>
                      <Text style={styles.detail} numberOfLines={1}>
                        {item.detail}
                      </Text>
                    </View>
                    <Text style={[styles.state, { color: look.color }]}>{look.label}</Text>
                    {tappable ? <Icon name="chevron-right" size={18} color={obColors.textMut} /> : null}
                  </Pressable>
                );
              })}
            </View>
          </>
        ) : null}
      </ScrollView>

      {next ? (
        <View style={[styles.cta, { paddingBottom: insets.bottom + 12 }]}>
          {data && !data.canSubmit ? (
            <Text style={styles.progress}>
              {data.doneCount} of {data.items.length} done. Do them in any order; each one saves on its own.
            </Text>
          ) : null}
          <ObButton label={next.label} onPress={next.go} loading={sending} disabled={sending} />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: obColors.bg },
  error: { color: obColors.dangerInk, fontFamily: 'PlusJakartaSans_500Medium', fontSize: 16, marginTop: 20 },
  summary: { flexDirection: 'row', gap: 12, borderRadius: obRadii.card, padding: 16, borderWidth: 1, marginTop: 4 },
  summaryOk: { backgroundColor: obColors.white, borderColor: obColors.mgreen },
  summaryTodo: { backgroundColor: obColors.white, borderColor: obColors.line },
  badge: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  summaryTitle: { fontSize: 18, fontFamily: 'PlusJakartaSans_800ExtraBold', color: obColors.navy },
  summaryText: { fontSize: 14, lineHeight: 20, fontFamily: 'PlusJakartaSans_400Regular', color: obColors.textMut, marginTop: 2 },
  note: { fontSize: 14, lineHeight: 20, fontFamily: 'PlusJakartaSans_600SemiBold', color: obColors.dangerInk, marginTop: 6 },
  list: { backgroundColor: obColors.white, borderRadius: obRadii.card, borderWidth: 1, borderColor: obColors.line, marginTop: 14, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 14, minHeight: 64 },
  rowLine: { borderTopWidth: 1, borderTopColor: obColors.line },
  dot: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  label: { fontSize: 16, fontFamily: 'PlusJakartaSans_700Bold', color: obColors.navy },
  detail: { fontSize: 13, fontFamily: 'PlusJakartaSans_400Regular', color: obColors.textMut, marginTop: 1 },
  state: { fontSize: 13, fontFamily: 'PlusJakartaSans_700Bold' },
  progress: { fontSize: 13, lineHeight: 18, fontFamily: 'PlusJakartaSans_500Medium', color: obColors.textMut, marginBottom: 8, textAlign: 'center' },
  cta: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 18, paddingTop: 12, backgroundColor: obColors.bg, borderTopWidth: 1, borderTopColor: obColors.line },
});
