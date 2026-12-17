import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as ImagePicker from 'expo-image-picker';
import { api, ApiError } from '../../src/api/client';
import { API_BASE_URL, SECURE_TOKEN_KEY } from '../../src/api/config';
import type { TaskChat, TaskChatMessage } from '../../src/api/types';
import { getItem } from '../../src/lib/storage';
import { AppBackHeader } from '../../src/appui/AppUI';
import { Icon } from '../../src/components/Icon';
import { obColors, obRadii } from '../../src/onboarding/onboardingTheme';

/**
 * Message the team: the chat with staff about one task (server:
 * services/taskChat.ts). Only reachable from the task itself, and only while
 * the work is live; afterwards it is read-only for 7 days, then gone.
 *
 * Layout after the 21st.dev "Bubble" thread (keyframery), rebuilt natively:
 * the team on the left, the Partimer on the right in navy, quick buttons in a
 * row above the composer.
 */

const ORIGIN = API_BASE_URL.replace(/\/api\/?$/, '');
const POLL_MS = 5000;

function time(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleTimeString('en-NG', { hour: 'numeric', minute: '2-digit' });
}

function day(iso: string): string {
  return new Date(iso).toLocaleDateString('en-NG', { weekday: 'short', day: 'numeric', month: 'short' });
}

export default function TaskChatScreen() {
  const { id, title } = useLocalSearchParams<{ id: string; title?: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [chat, setChat] = useState<TaskChat | null>(null);
  const [messages, setMessages] = useState<TaskChatMessage[]>([]);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const list = useRef<FlatList<TaskChatMessage>>(null);

  useEffect(() => {
    void getItem(SECURE_TOKEN_KEY).then(setToken);
  }, []);

  const load = useCallback(async () => {
    if (!id) return;
    try {
      const c = await api.getTaskChat(id);
      setChat(c);
      setMessages(c.messages ?? []);
      setError(null);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not load the chat');
    }
  }, [id]);

  // A new message from staff shows within a few seconds while the screen is open.
  useEffect(() => {
    void load();
    const t = setInterval(() => void load(), POLL_MS);
    return () => clearInterval(t);
  }, [load]);

  const open = chat?.state === 'open';

  async function send(msg: { body?: string; quickKey?: string }) {
    if (!id || sending) return;
    setSending(true);
    setError(null);
    try {
      const m = await api.sendTaskChat(id, msg);
      setMessages((prev) => [...prev, m]);
      setText('');
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Message not sent. Try again.');
    } finally {
      setSending(false);
    }
  }

  async function sendPhoto() {
    if (!id || sending) return;
    const cam = await ImagePicker.requestCameraPermissionsAsync();
    if (cam.status !== 'granted') {
      setError('Allow the camera in Settings to send a photo.');
      return;
    }
    const shot = await ImagePicker.launchCameraAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      quality: 0.6,
      allowsEditing: false,
      exif: false,
    });
    if (shot.canceled) return;
    const asset = shot.assets[0];
    setSending(true);
    setError(null);
    try {
      const m = await api.sendTaskChatPhoto(id, { uri: asset.uri, mimeType: asset.mimeType ?? 'image/jpeg' });
      setMessages((prev) => [...prev, m]);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Photo not sent. Try again.');
    } finally {
      setSending(false);
    }
  }

  const typed = text.trim();

  return (
    <KeyboardAvoidingView style={styles.root} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={{ paddingTop: insets.top + 16, paddingHorizontal: 18 }}>
        <AppBackHeader title="Message the team" onBack={() => router.back()} />
        {title ? (
          <Text style={styles.taskTitle} numberOfLines={1}>
            {title}
          </Text>
        ) : null}
      </View>

      {!chat && !error ? (
        <View style={styles.center}>
          <ActivityIndicator color={obColors.navy} />
        </View>
      ) : chat?.state === 'gone' ? (
        <View style={styles.center}>
          <Text style={styles.emptyTitle}>This chat has closed</Text>
          <Text style={styles.emptyText}>
            Chats close a week after the work on a task ends. For a problem with this task, go to Help & support.
          </Text>
        </View>
      ) : (
        <FlatList
          ref={list}
          data={messages}
          keyExtractor={(m) => m.id}
          contentContainerStyle={styles.thread}
          onContentSizeChange={() => list.current?.scrollToEnd({ animated: false })}
          ListHeaderComponent={
            <View style={styles.intro}>
              <Text style={styles.introText}>
                {open
                  ? 'Something wrong on the spot? Tell the team here. Use Need help now if you need someone straight away.'
                  : 'The work on this task has ended. You can read this chat until ' +
                    (chat?.readOnlyUntil ? day(chat.readOnlyUntil) : 'next week') +
                    '.'}
              </Text>
            </View>
          }
          renderItem={({ item, index }) => {
            const prev = messages[index - 1];
            const showDay = !prev || day(prev.createdAt) !== day(item.createdAt);
            return (
              <View>
                {showDay ? <Text style={styles.day}>{day(item.createdAt)}</Text> : null}
                <Bubble m={item} token={token} />
              </View>
            );
          }}
        />
      )}

      {error ? <Text style={styles.error}>{error}</Text> : null}

      {open ? (
        <View style={[styles.composer, { paddingBottom: insets.bottom + 10 }]}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
            {/* Need help now first, so it is never scrolled out of sight. */}
            {[...chat!.quickReplies].sort((a, b) => Number(!!b.urgent) - Number(!!a.urgent)).map((q) => (
              <Pressable
                key={q.key}
                disabled={sending}
                onPress={() => send({ quickKey: q.key, body: typed || undefined })}
                style={({ pressed }) => [styles.chip, q.urgent && styles.chipUrgent, pressed && { opacity: 0.8 }]}
                accessibilityRole="button"
                accessibilityLabel={q.urgent ? `${q.label}: alerts the team straight away` : q.label}
              >
                <Text style={[styles.chipText, q.urgent && styles.chipTextUrgent]}>{q.label}</Text>
              </Pressable>
            ))}
          </ScrollView>
          <View style={styles.inputRow}>
            <Pressable onPress={sendPhoto} disabled={sending} style={styles.iconBtn} accessibilityRole="button" accessibilityLabel="Send a photo">
              <Icon name="camera" size={22} color={obColors.navy} />
            </Pressable>
            <TextInput
              value={text}
              onChangeText={setText}
              placeholder="Type a message"
              placeholderTextColor={obColors.textMut}
              style={styles.input}
              multiline
              maxLength={2000}
              accessibilityLabel="Message"
            />
            <Pressable
              onPress={() => send({ body: typed })}
              disabled={!typed || sending}
              style={[styles.sendBtn, (!typed || sending) && { opacity: 0.4 }]}
              accessibilityRole="button"
              accessibilityLabel="Send"
            >
              {sending ? <ActivityIndicator color={obColors.navy} /> : <Icon name="send" size={20} color={obColors.navy} />}
            </Pressable>
          </View>
        </View>
      ) : (
        <View style={{ height: insets.bottom + 12 }} />
      )}
    </KeyboardAvoidingView>
  );
}

function Bubble({ m, token }: { m: TaskChatMessage; token: string | null }) {
  const mine = !m.fromStaff;
  return (
    <View style={[styles.row, mine ? styles.rowMine : styles.rowTheirs]}>
      {!mine && m.senderName ? (
        <Text style={styles.sender}>
          {m.senderName}
          {m.kind === 'ANNOUNCE' ? ' · to everyone on this task' : ''}
        </Text>
      ) : null}
      <View style={[styles.bubble, mine ? styles.mine : styles.theirs, m.urgent && styles.urgent]}>
        {m.photoUrl && token ? (
          <Image
            source={{ uri: `${ORIGIN}${m.photoUrl}`, headers: { Authorization: `Bearer ${token}` } }}
            style={styles.photo}
            resizeMode="cover"
            accessibilityLabel="Photo"
          />
        ) : null}
        {m.body ? <Text style={[styles.body, mine && styles.bodyMine]}>{m.body}</Text> : null}
      </View>
      <Text style={styles.time}>{time(m.createdAt)}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: obColors.bg },
  taskTitle: { fontSize: 13, fontFamily: 'PlusJakartaSans_600SemiBold', color: obColors.textMut, marginTop: -4, marginBottom: 8 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 28, gap: 8 },
  emptyTitle: { fontSize: 20, fontFamily: 'PlusJakartaSans_800ExtraBold', color: obColors.navy, textAlign: 'center' },
  emptyText: { fontSize: 16, lineHeight: 23, fontFamily: 'PlusJakartaSans_400Regular', color: obColors.textMut, textAlign: 'center' },
  thread: { paddingHorizontal: 16, paddingBottom: 16, gap: 4 },
  intro: { backgroundColor: obColors.sand, borderRadius: obRadii.field, padding: 14, marginBottom: 10 },
  introText: { fontSize: 14, lineHeight: 20, fontFamily: 'PlusJakartaSans_500Medium', color: obColors.textMut },
  day: { alignSelf: 'center', fontSize: 13, fontFamily: 'PlusJakartaSans_600SemiBold', color: obColors.textMut, marginVertical: 10 },
  row: { maxWidth: '82%', marginVertical: 3 },
  rowMine: { alignSelf: 'flex-end', alignItems: 'flex-end' },
  rowTheirs: { alignSelf: 'flex-start', alignItems: 'flex-start' },
  sender: { fontSize: 13, fontFamily: 'PlusJakartaSans_600SemiBold', color: obColors.textMut, marginBottom: 3, marginLeft: 4 },
  bubble: { borderRadius: 18, paddingHorizontal: 14, paddingVertical: 10, overflow: 'hidden' },
  mine: { backgroundColor: obColors.navy, borderBottomRightRadius: 6 },
  theirs: { backgroundColor: obColors.white, borderWidth: 1, borderColor: obColors.line, borderBottomLeftRadius: 6 },
  urgent: { backgroundColor: obColors.danger },
  body: { fontSize: 16, lineHeight: 22, fontFamily: 'PlusJakartaSans_400Regular', color: obColors.text },
  bodyMine: { color: obColors.white },
  photo: { width: 220, height: 220, borderRadius: 12, marginBottom: 6, backgroundColor: obColors.sand },
  time: { fontSize: 13, fontFamily: 'PlusJakartaSans_400Regular', color: obColors.textMut, marginTop: 2, marginHorizontal: 4 },
  error: { fontSize: 14, fontFamily: 'PlusJakartaSans_500Medium', color: obColors.dangerInk, paddingHorizontal: 18, paddingBottom: 6 },
  composer: { borderTopWidth: 1, borderTopColor: obColors.line, backgroundColor: obColors.white, paddingTop: 10 },
  chips: { paddingHorizontal: 12, gap: 8 },
  chip: { paddingHorizontal: 14, minHeight: 40, justifyContent: 'center', borderRadius: 999, borderWidth: 1, borderColor: obColors.line, backgroundColor: obColors.bg },
  chipUrgent: { backgroundColor: obColors.dangerBg, borderColor: obColors.danger },
  chipText: { fontSize: 14, fontFamily: 'PlusJakartaSans_600SemiBold', color: obColors.navy },
  chipTextUrgent: { color: obColors.dangerInk },
  inputRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, paddingHorizontal: 12, paddingTop: 10 },
  iconBtn: { width: 48, height: 48, borderRadius: obRadii.field, alignItems: 'center', justifyContent: 'center', backgroundColor: obColors.sand },
  input: {
    flex: 1,
    minHeight: 48,
    maxHeight: 120,
    borderRadius: obRadii.field,
    borderWidth: 1,
    borderColor: obColors.line,
    backgroundColor: obColors.bg,
    paddingHorizontal: 14,
    paddingTop: 12,
    paddingBottom: 12,
    fontSize: 16,
    fontFamily: 'PlusJakartaSans_400Regular',
    color: obColors.text,
  },
  sendBtn: { width: 48, height: 48, borderRadius: obRadii.field, alignItems: 'center', justifyContent: 'center', backgroundColor: obColors.gold },
});
