import React from 'react';
import {
  Pressable,
  Text,
  StyleSheet,
  ActivityIndicator,
  View,
  StyleProp,
  ViewStyle,
} from 'react-native';
import { colors, radii, layout, type, fontFamily } from '../theme';
import { Icon, IconName } from './Icon';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'premium';

interface ButtonProps {
  label: string;
  onPress?: () => void;
  variant?: Variant;
  disabled?: boolean;
  loading?: boolean;
  icon?: IconName;
  full?: boolean;
  // StyleProp, not a bare ViewStyle: callers pass arrays (e.g. a base +
  // pill-shape override) fairly often, and RN's own components accept this
  // shape natively - widening this to match is just following that
  // convention rather than making every call site flatten first.
  style?: StyleProp<ViewStyle>;
}

export function Button({
  label,
  onPress,
  variant = 'primary',
  disabled,
  loading,
  icon,
  full = true,
  style,
}: ButtonProps) {
  const isDisabled = disabled || loading;
  const v = VARIANTS[variant];

  return (
    <Pressable
      onPress={onPress}
      disabled={isDisabled}
      accessibilityRole="button"
      accessibilityState={{ disabled: !!isDisabled, busy: !!loading }}
      accessibilityLabel={label}
      style={({ pressed }) => [
        styles.base,
        { backgroundColor: v.bg, borderColor: v.border },
        full && styles.full,
        pressed && !isDisabled && styles.pressed,
        isDisabled && styles.disabled,
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={v.fg} />
      ) : (
        <View style={styles.content}>
          {icon && <Icon name={icon} size={18} color={v.fg} />}
          <Text style={[styles.label, { color: v.fg }]}>{label}</Text>
        </View>
      )}
    </Pressable>
  );
}

/**
 * `primary` and `premium` label on `onGold`, not white: the gradient runs
 * #FBAC34 to #C98518, where white measures 1.90:1 and 3.06:1. This is the same
 * correction web-admin's .btn-primary carries.
 *
 * `ghost` has no fill, so its label sits on the page and uses the ink variant.
 * The raw gold was 1.90:1 there.
 */
const VARIANTS: Record<Variant, { bg: string; fg: string; border: string }> = {
  primary: { bg: colors.gold, fg: colors.onGold, border: colors.gold },
  secondary: { bg: colors.surface, fg: colors.text, border: colors.line },
  ghost: { bg: 'transparent', fg: colors.goldInk, border: 'transparent' },
  danger: { bg: colors.danger, fg: colors.white, border: colors.danger },
  premium: { bg: colors.gold, fg: colors.onGold, border: colors.gold },
};

const styles = StyleSheet.create({
  base: {
    minHeight: layout.hitTarget,
    paddingHorizontal: 18,
    // "Sunrise Cut": sharp top-right corner, rounded elsewhere. Matches Card.
    borderRadius: radii.button,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  full: { alignSelf: 'stretch' },
  content: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  label: { fontSize: type.size.md, fontFamily: fontFamily.extrabold },
  pressed: { opacity: 0.85 },
  disabled: { opacity: 0.45 },
});
