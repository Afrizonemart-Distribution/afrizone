import React, { useCallback, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { api } from '../api/client';
import type { TaskChatState } from '../api/types';
import { Icon } from './Icon';
import { obColors, obRadii } from '../onboarding/onboardingTheme';

/**
 * The way into the task chat (app/task-chat/[id].tsx). Shown only to the
 * Partimer on the task, and only while the chat is open or still readable:
 * there is no chat screen anywhere else in the app.
 */
export function TaskChatButton({ taskId, title }: { taskId: string; title?: string }) {
  const router = useRouter();
  const [state, setState] = useState<TaskChatState | null>(null);
  const [unread, setUnread] = useState(0);

  // Re-checked every time the screen comes back into view, so the unread
  // count clears after reading the chat.
  useFocusEffect(
    useCallback(() => {
      let live = true;
      api
        .getTaskChat(taskId, { peek: true })
        .then((c) => {
          if (!live) return;
          setState(c.state);
          setUnread(c.unread);
        })
        .catch(() => live && setState(null));
      return () => {
        live = false;
      };
    }, [taskId])
  );

  if (!state || state === 'gone') return null;
  const open = state === 'open';

  return (
    <Pressable
      onPress={() => router.push({ pathname: '/task-chat/[id]', params: { id: taskId, title: title ?? '' } })}
      style={({ pressed }) => [styles.card, pressed && { opacity: 0.85 }]}
      accessibilityRole="button"
      accessibilityLabel={unread ? `Message the team, ${unread} new` : 'Message the team'}
    >
      <View style={styles.icon}>
        <Icon name="message" size={20} color={obColors.navy} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={styles.title}>{open ? 'Message the team' : 'Chat with the team'}</Text>
        <Text style={styles.sub}>{open ? 'A problem on the spot? We reply here.' : 'Closed. You can still read it for a week.'}</Text>
      </View>
      {unread > 0 ? (
        <View style={styles.badge}>
          <Text style={styles.badgeText}>{unread > 9 ? '9+' : unread}</Text>
        </View>
      ) : (
        <Icon name="chevron-right" size={20} color={obColors.textMut} />
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: obColors.white,
    borderWidth: 1,
    borderColor: obColors.line,
    borderRadius: obRadii.card,
    padding: 14,
    marginTop: 12,
  },
  icon: { width: 40, height: 40, borderRadius: 12, backgroundColor: obColors.sand, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 16, fontFamily: 'PlusJakartaSans_700Bold', color: obColors.navy },
  sub: { fontSize: 13, lineHeight: 18, fontFamily: 'PlusJakartaSans_400Regular', color: obColors.textMut, marginTop: 2 },
  badge: { minWidth: 26, height: 26, borderRadius: 13, paddingHorizontal: 7, backgroundColor: obColors.gold, alignItems: 'center', justifyContent: 'center' },
  badgeText: { fontSize: 13, fontFamily: 'PlusJakartaSans_800ExtraBold', color: obColors.navy },
});
