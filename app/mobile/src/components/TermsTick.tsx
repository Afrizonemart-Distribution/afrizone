import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Icon } from './Icon';
import { obColors } from '../onboarding/onboardingTheme';
import { openLegal } from '../lib/legal';

/**
 * The tick box that accepts the Part Time terms. Required at sign-up; the
 * server records the time and version (server/src/services/terms.ts).
 */
export function TermsTick({ checked, onChange }: { checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <View style={styles.row}>
      <Pressable
        onPress={() => onChange(!checked)}
        accessibilityRole="checkbox"
        accessibilityState={{ checked }}
        accessibilityLabel="I accept the Terms of Service, Privacy Policy and Payment Terms"
        hitSlop={8}
        style={[styles.box, checked && styles.boxOn]}
      >
        {checked ? <Icon name="check" size={15} color={obColors.white} strokeWidth={3} /> : null}
      </Pressable>
      <Text style={styles.text} onPress={() => onChange(!checked)}>
        I accept the{' '}
        <Text style={styles.link} onPress={() => openLegal('terms')}>Terms of Service</Text>,{' '}
        <Text style={styles.link} onPress={() => openLegal('privacy')}>Privacy Policy</Text>,{' '}
        <Text style={styles.link} onPress={() => openLegal('payments')}>Payment Terms</Text> and{' '}
        <Text style={styles.link} onPress={() => openLegal('conduct')}>Code of Conduct</Text>, and I am 18 or older.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  box: {
    width: 24,
    height: 24,
    borderRadius: 7,
    borderWidth: 2,
    borderColor: obColors.navy,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  boxOn: { backgroundColor: obColors.navy },
  text: { flex: 1, color: obColors.textMut, fontFamily: 'PlusJakartaSans_400Regular', fontSize: 13, lineHeight: 19 },
  link: { color: obColors.navy, fontFamily: 'PlusJakartaSans_700Bold', textDecorationLine: 'underline' },
});
