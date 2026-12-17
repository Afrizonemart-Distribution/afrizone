import React from 'react';
import { Text, StyleSheet, TextStyle, Platform } from 'react-native';
import { colors, type } from '../theme';
import { formatNaira } from '../lib/format';

interface MoneyTextProps {
  amount: number | null | undefined;
  size?: number;
  color?: string;
  weight?: TextStyle['fontWeight'];
  style?: TextStyle;
  /** Prefix with +/- (for transaction rows). */
  signed?: 'in' | 'out';
}

/**
 * Tabular money rendering in ₦, whole-Naira integers. Uses tabular figures so
 * balances align (§1.4). RN exposes this via `fontVariant: ['tabular-nums']`.
 */
export function MoneyText({
  amount,
  size = type.size.md,
  color = colors.text,
  weight = '700',
  style,
  signed,
}: MoneyTextProps) {
  const prefix = signed === 'in' ? '+' : signed === 'out' ? '−' : '';
  return (
    <Text
      style={[styles.money, { fontFamily: faceFor(weight), fontSize: size, color }, style]}
      accessibilityRole="text"
    >
      {prefix}
      {formatNaira(amount)}
    </Text>
  );
}

/** Static Plus Jakarta Sans face for a weight: custom fonts ship one file per
 * weight, so `fontWeight` alone does not pick the face on Android. */
function faceFor(w: TextStyle['fontWeight']): string {
  const n = w === 'bold' ? 700 : w === 'normal' || w == null ? 400 : Number(w) || 400;
  if (n >= 800) return 'PlusJakartaSans_800ExtraBold';
  if (n >= 700) return 'PlusJakartaSans_700Bold';
  if (n >= 600) return 'PlusJakartaSans_600SemiBold';
  if (n >= 500) return 'PlusJakartaSans_500Medium';
  return 'PlusJakartaSans_400Regular';
}

const styles = StyleSheet.create({
  money: {
    // tabular-nums keeps digit columns aligned across rows
    fontVariant: Platform.OS === 'web' ? undefined : (['tabular-nums'] as const),
  },
});
