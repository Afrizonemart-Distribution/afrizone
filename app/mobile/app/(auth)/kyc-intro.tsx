import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';
import { Icon } from '../../src/components/Icon';
import { ObScreen } from '../../src/onboarding/ObUI';
import { obColors } from '../../src/onboarding/onboardingTheme';

const REQUIREMENTS = [
  'Your date of birth and 11-digit NIN',
  'A photo of one ID: NIN slip or card, voter\'s card, driver\'s licence or international passport',
  'A quick selfie',
  'Your CV (everyone needs one)',
  'Students: proof of enrolment, like an admission letter or school ID',
];

/**
 * Onboarding screen 06, "Verify your identity".
 */
export default function KycIntroScreen() {
  const router = useRouter();

  return (
    <ObScreen
      onBack={() => router.back()}
      eyebrow="Trust & safety"
      title="Verify your identity"
      subtitle="This unlocks tasks and keeps the people you work for safe. Takes about 5 minutes."
      primaryLabel="Start verification"
      onPrimary={() => router.push('/(auth)/choose-tier')}
    >
      <View style={styles.list}>
        {REQUIREMENTS.map((r) => (
          <View key={r} style={styles.row}>
            <Icon name="check-circle" size={15} color={obColors.mgreen} />
            <Text style={styles.rowText}>{r}</Text>
          </View>
        ))}
      </View>
    </ObScreen>
  );
}

const styles = StyleSheet.create({
  list: { gap: 12 },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  rowText: { color: obColors.text, fontFamily: 'PlusJakartaSans_400Regular', fontSize: 16, flex: 1, lineHeight: 23 },
});
