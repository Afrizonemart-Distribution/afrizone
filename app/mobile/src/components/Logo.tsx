import React from 'react';
import { View, Image, StyleSheet } from 'react-native';
import Svg, { Defs, ClipPath, Circle, Rect, G } from 'react-native-svg';
import { colors } from '../theme';

/**
 * AZM Part Time logo, per the Part Time brand book v0.1.
 *
 * Symbol "The Shift": a disc of radius R cut into three strips 1/φ wide with
 * gaps of 1/(2φ⁴); the middle strip is lifted by φ⁻². Colours depend on the
 * ground (book §10):
 *   - dark (Shift Navy): Loom Green dial strips, AZM Amber shift
 *   - light (Paper/white): Field Green dial strips, Amber Deep shift
 * Below 40px the micro symbol is used: the gap doubles to φ⁻⁴ and the strips
 * narrow to match, keeping the lift (book §07).
 *
 * The wordmark is drawn, never typed (book §06, §15): assets/wordmark.png is
 * the master artwork cut from the book as a white alpha mask, tinted here.
 */

type Ground = 'dark' | 'light';

// Units: R = 100. The symbol spans x -100..100, y -138.2 (top of the lifted
// strip) .. 100 (bottom of the dial).
const VIEW_W = 200;
const VIEW_H = 238.2;
const LIFT = 38.2; // 100·φ⁻²

// Full symbol: strips 61.8 wide (100/φ), gaps 7.3 (100/(2φ⁴)).
const FULL = { strip: 61.8, cut: 38.2 };
// Micro symbol: gaps 14.59 (100·φ⁻⁴), strips (200 − 2·14.59)/3 = 56.94.
const MICRO = { strip: 56.94, cut: 43.06 };

// The wordmark artwork's own aspect (assets/wordmark.png, 1200 x 195).
const WORDMARK = require('../../assets/wordmark.png');
const WORD_ASPECT = 1200 / 195;

function palette(ground: Ground) {
  return ground === 'dark'
    ? { dial: colors.money, shift: colors.gold } // Loom Green, AZM Amber
    : { dial: colors.forest, shift: colors.goldInk }; // Field Green, Amber Deep
}

/**
 * The symbol on its own. `size` is its height in px.
 */
export function LogoMark({ size = 40, ground = 'dark' }: { size?: number; ground?: Ground }) {
  const g = size < 40 ? MICRO : FULL;
  const half = g.strip / 2;
  const { dial, shift } = palette(ground);
  const width = Math.round((size * VIEW_W) / VIEW_H);
  // Unique clip ids per instance: several logos can be on one screen.
  const id = React.useId().replace(/:/g, '');
  return (
    <Svg
      width={width}
      height={size}
      viewBox={`-100 -138.2 ${VIEW_W} ${VIEW_H}`}
      accessibilityElementsHidden
      importantForAccessibility="no"
    >
      <Defs>
        <ClipPath id={`d${id}`}>
          <Circle cx={0} cy={0} r={100} />
        </ClipPath>
        <ClipPath id={`u${id}`}>
          <Circle cx={0} cy={-LIFT} r={100} />
        </ClipPath>
      </Defs>
      <G clipPath={`url(#d${id})`}>
        <Rect x={-100} y={-100} width={100 - g.cut} height={200} fill={dial} />
        <Rect x={g.cut} y={-100} width={100 - g.cut} height={200} fill={dial} />
      </G>
      <G clipPath={`url(#u${id})`}>
        <Rect x={-half} y={-100 - LIFT} width={g.strip} height={200} fill={shift} />
      </G>
    </Svg>
  );
}

/** The drawn wordmark. `height` is the artwork's full height, dot to descender. */
export function Wordmark({ height = 24, ground = 'dark' }: { height?: number; ground?: Ground }) {
  return (
    <Image
      source={WORDMARK}
      style={{ height, width: Math.round(height * WORD_ASPECT), tintColor: ground === 'dark' ? colors.bg : colors.navy }}
      resizeMode="contain"
      accessibilityIgnoresInvertColors
    />
  );
}

/**
 * Lockups (book §08).
 * - horizontal (default): the symbol matches the wordmark's full height plus
 *   1.5% overshoot; the gap between them is the symbol's radius.
 * - stacked: symbol above the wordmark, gap R. For splash screens.
 * `size` is the wordmark height.
 */
export default function Logo({
  size = 28,
  ground = 'dark',
  layout = 'horizontal',
}: {
  size?: number;
  ground?: Ground;
  layout?: 'horizontal' | 'stacked';
}) {
  const markH = layout === 'stacked' ? Math.round(size * 1.2) : Math.round(size * 1.015);
  const R = (markH / VIEW_H) * 100;
  return (
    <View
      style={layout === 'stacked' ? [styles.stacked, { gap: R }] : [styles.row, { gap: R }]}
      accessibilityLabel="AZM Part Time"
      accessibilityRole="image"
    >
      <LogoMark size={markH} ground={ground} />
      <Wordmark height={size} ground={ground} />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  stacked: { alignItems: 'center' },
});
