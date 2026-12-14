import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import Svg, { Defs, ClipPath, Circle, Rect, G } from 'react-native-svg';
import { colors, fontFamily } from '../theme';

type Tone = 'dark' | 'light';

interface LogoProps {
  size?: number;
  wordmark?: boolean;
  tagline?: boolean;
  /** dark = white wordmark (for navy grounds, default); light = navy wordmark. */
  tone?: Tone;
  /** Stack the mark above the wordmark, centred (splash and welcome). */
  overlap?: boolean;
}

// The Shift's own box: viewBox -104 -142 208 246.
const MARK_ASPECT = 208 / 246;

/**
 * "The Shift", the AZM Part Time symbol (brand book v0.1): a disc cut into
 * three strips 1/φ wide with gaps of 1/(2φ⁴); the middle strip is lifted by
 * φ⁻². Outer strips are Loom Green and Field Green, the lifted strip is AZM
 * Amber. Same geometry as app/web-landing/favicon.svg.
 */
export function LogoMark({ size = 38 }: { size?: number; markTone?: 'full' | 'reversed' }) {
  const height = Math.round(size / MARK_ASPECT);
  return (
    <Svg width={size} height={height} viewBox="-104 -142 208 246" accessibilityElementsHidden importantForAccessibility="no">
      <Defs>
        <ClipPath id="shiftDisc">
          <Circle cx={0} cy={0} r={100} />
        </ClipPath>
        <ClipPath id="shiftUp">
          <Circle cx={0} cy={-38.2} r={100} />
        </ClipPath>
      </Defs>
      <G clipPath="url(#shiftDisc)">
        <Rect x={-100} y={-100} width={61.8} height={200} fill={colors.money} />
        <Rect x={38.2} y={-100} width={61.8} height={200} fill={colors.forest} />
      </G>
      <G clipPath="url(#shiftUp)">
        <Rect x={-30.9} y={-138.2} width={61.8} height={200} fill={colors.gold} />
      </G>
    </Svg>
  );
}

/**
 * Lockup: the Shift plus the "AZM parttime" wordmark. AZM is set heavier and
 * in caps for the trademark; "parttime" is one lowercase word.
 */
export default function Logo({
  size = 38,
  wordmark = true,
  tagline = false,
  tone = 'dark',
  overlap = false,
}: LogoProps) {
  const ink = tone === 'dark' ? colors.white : colors.navy;
  const muted = tone === 'dark' ? colors.onNavyMuted : colors.textMuted;
  const wordSize = Math.round(size * 0.5);

  return (
    <View
      style={[styles.row, overlap && styles.stack]}
      accessibilityLabel="AZM Part Time"
      accessibilityRole="image"
    >
      <LogoMark size={overlap ? size * 1.4 : size} />
      {wordmark && (
        <View style={overlap ? styles.wordsCenter : undefined}>
          <Text style={[styles.word, { color: ink, fontSize: wordSize }]}>
            <Text style={styles.azm}>AZM </Text>
            <Text style={styles.part}>parttime</Text>
          </Text>
          {tagline && (
            <Text style={[styles.tag, { color: muted }, overlap && { textAlign: 'center' }]}>
              Work that fits your day.
            </Text>
          )}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  stack: { flexDirection: 'column', gap: 14 },
  wordsCenter: { alignItems: 'center' },
  word: { letterSpacing: -0.4 },
  azm: { fontFamily: fontFamily.extrabold },
  part: { fontFamily: fontFamily.semibold },
  tag: { fontFamily: fontFamily.medium, fontSize: 13, marginTop: 6 },
});
