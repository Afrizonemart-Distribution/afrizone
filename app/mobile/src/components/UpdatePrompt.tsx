import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Linking, Modal, Platform, StyleSheet, Text, View } from 'react-native';
import * as Application from 'expo-application';
import { API_BASE_URL } from '../api/config';
import { getItem, setItem } from '../lib/storage';
import { ObButton } from '../onboarding/ObUI';
import { obColors, obRadii } from '../onboarding/onboardingTheme';

/**
 * "Update available" for the Android app while it is handed out from the
 * website rather than Google Play, so nothing else tells people a new APK
 * exists.
 *
 * Small changes (screens, text, fixes) don't come through here: those arrive
 * as EAS Updates and apply on their own the next time the app opens. This is
 * for a new APK, which Android has to install.
 *
 * The server's GET /api/app/android names the newest build (release script:
 * app/server/scripts/release-apk.sh). Below minVersionCode the prompt can't be
 * dismissed, because that build no longer works with the server.
 */

interface Latest {
  versionCode: number;
  versionName: string;
  minVersionCode: number;
  notes: string;
  url: string;
}

const CHECK_EVERY_MS = 6 * 60 * 60 * 1000;
const ASK_AGAIN_MS = 3 * 24 * 60 * 60 * 1000;
const SNOOZE_KEY = 'afrizone.updateSnooze';

/** This install's Android versionCode, or null where there isn't one (web, Expo Go). */
function installedVersionCode(): number | null {
  const n = Number(Application.nativeBuildVersion);
  return Number.isInteger(n) && n > 0 ? n : null;
}

export default function UpdatePrompt() {
  const [latest, setLatest] = useState<Latest | null>(null);
  const [mustUpdate, setMustUpdate] = useState(false);
  const lastCheck = useRef(0);

  const check = useCallback(async () => {
    if (Platform.OS !== 'android') return;
    const mine = installedVersionCode();
    if (mine == null) return;
    if (Date.now() - lastCheck.current < CHECK_EVERY_MS) return;
    lastCheck.current = Date.now();
    try {
      const res = await fetch(`${API_BASE_URL}/app/android`, { headers: { Accept: 'application/json' } });
      if (!res.ok) return;
      const l = (await res.json()) as Latest;
      if (!l || typeof l.versionCode !== 'number' || mine >= l.versionCode) return;
      const blocked = mine < (l.minVersionCode || 1);
      if (!blocked) {
        // "Later" holds the same version off for a few days.
        const snooze = await getItem(SNOOZE_KEY);
        if (snooze) {
          const [code, at] = snooze.split(':').map(Number);
          if (code === l.versionCode && Date.now() - at < ASK_AGAIN_MS) return;
        }
      }
      setMustUpdate(blocked);
      setLatest(l);
    } catch {
      // Offline or the server is down: ask again next time.
      lastCheck.current = 0;
    }
  }, []);

  useEffect(() => {
    check();
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') check();
    });
    return () => sub.remove();
  }, [check]);

  const later = useCallback(async () => {
    if (latest) await setItem(SNOOZE_KEY, `${latest.versionCode}:${Date.now()}`);
    setLatest(null);
  }, [latest]);

  const update = useCallback(() => {
    if (latest) Linking.openURL(latest.url).catch(() => undefined);
  }, [latest]);

  if (!latest) return null;

  return (
    <Modal visible transparent animationType="fade" onRequestClose={mustUpdate ? () => undefined : later}>
      <View style={styles.backdrop}>
        <View style={styles.card} accessibilityViewIsModal>
          <Text style={styles.title}>{mustUpdate ? 'Please update the app' : 'Update available'}</Text>
          <Text style={styles.message}>
            {mustUpdate
              ? 'This version of AZM Part Time has stopped working. Download the new one to carry on.'
              : `Version ${latest.versionName} is ready.`}
            {latest.notes ? ` ${latest.notes}` : ''}
          </Text>
          <Text style={styles.small}>It installs over this one. You stay signed in and keep your work.</Text>
          <View style={styles.actions}>
            <ObButton label="Download update" onPress={update} />
            {mustUpdate ? null : <ObButton label="Later" variant="outline" onPress={later} />}
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: obColors.scrim, alignItems: 'center', justifyContent: 'center', padding: 24 },
  card: {
    width: '100%',
    maxWidth: 360,
    backgroundColor: obColors.white,
    borderRadius: obRadii.card,
    padding: 24,
    gap: 10,
  },
  title: { fontSize: 20, fontFamily: 'PlusJakartaSans_800ExtraBold', color: obColors.navy },
  message: { fontSize: 16, lineHeight: 23, fontFamily: 'PlusJakartaSans_400Regular', color: obColors.text },
  small: { fontSize: 13, lineHeight: 18, fontFamily: 'PlusJakartaSans_500Medium', color: obColors.textMut },
  actions: { gap: 10, marginTop: 8 },
});
