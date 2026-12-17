import React, { useEffect, useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import { API_BASE_URL, SECURE_TOKEN_KEY } from '../api/config';
import { getItem } from '../lib/storage';
import { Icon } from './Icon';
import { obColors, obRadii } from '../onboarding/onboardingTheme';
import type { TaskAttachment } from '../api/types';

const ORIGIN = API_BASE_URL.replace(/\/api\/?$/, '');

/**
 * Files staff attached to the task, such as the invoice of the order to source
 * (server/src/routes/taskAttachments.ts). The server only sends them to the
 * Partimer accepted for the task. Photos show inline; a PDF opens in whatever
 * the phone uses for PDFs.
 */
export function TaskFiles({ files }: { files: TaskAttachment[] }) {
  const [token, setToken] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    void getItem(SECURE_TOKEN_KEY).then(setToken);
  }, []);
  if (files.length === 0) return null;

  async function open(f: TaskAttachment) {
    if (!token) return;
    setBusy(f.id);
    setError(null);
    try {
      const safe = f.filename.replace(/[^\w.-]+/g, '_');
      const target = `${FileSystem.cacheDirectory}task-${f.id}-${safe}`;
      const r = await FileSystem.downloadAsync(`${ORIGIN}${f.url}`, target, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (r.status !== 200) throw new Error('Could not open the file');
      await Sharing.shareAsync(r.uri, { mimeType: f.contentType, dialogTitle: f.filename });
    } catch {
      setError('Could not open the file. Check your signal and try again.');
    } finally {
      setBusy(null);
    }
  }

  return (
    <View style={styles.card}>
      <View style={styles.head}>
        <Icon name="briefcase" size={16} color={obColors.navy} />
        <Text style={styles.title}>Order invoice</Text>
      </View>
      <Text style={styles.sub}>Buy exactly what is on it. It may show the customer's details: use them only for this task.</Text>
      {files.map((f) =>
        f.contentType.startsWith('image/') && token ? (
          <Pressable key={f.id} onPress={() => void open(f)} accessibilityRole="button" accessibilityLabel={`Open ${f.filename}`}>
            <Image
              source={{ uri: `${ORIGIN}${f.url}`, headers: { Authorization: `Bearer ${token}` } }}
              style={styles.image}
              resizeMode="contain"
            />
          </Pressable>
        ) : (
          <Pressable
            key={f.id}
            style={styles.row}
            onPress={() => void open(f)}
            accessibilityRole="button"
            accessibilityLabel={`Open ${f.filename}`}
          >
            <Icon name="list" size={16} color={obColors.navy} />
            <Text style={styles.name} numberOfLines={1}>{f.filename}</Text>
            <Text style={styles.open}>{busy === f.id ? 'Opening…' : 'Open'}</Text>
          </Pressable>
        )
      )}
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: obColors.white,
    borderWidth: 1,
    borderColor: obColors.line,
    borderRadius: obRadii.card,
    padding: 16,
    gap: 10,
    marginTop: 12,
  },
  head: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  title: { fontSize: 16, fontFamily: 'PlusJakartaSans_800ExtraBold', color: obColors.navy },
  sub: { color: obColors.textMut, fontSize: 13, lineHeight: 18, fontFamily: 'PlusJakartaSans_400Regular' },
  image: { width: '100%', height: 320, borderRadius: 12, backgroundColor: obColors.bg },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, paddingHorizontal: 12, borderRadius: 12, borderWidth: 1, borderColor: obColors.line },
  name: { flex: 1, color: obColors.text, fontSize: 16, fontFamily: 'PlusJakartaSans_500Medium' },
  open: { color: obColors.navy, fontFamily: 'PlusJakartaSans_700Bold', fontSize: 16 },
  error: { color: obColors.dangerInk, fontSize: 13, fontFamily: 'PlusJakartaSans_500Medium' },
});
