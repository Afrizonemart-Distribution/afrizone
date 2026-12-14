/**
 * Design tokens for the worker mobile app. THE ONE PALETTE.
 *
 * 2026-12-14: moved to the AZM Part Time brand book v0.1 and the app UI kit
 * from the design canvas ("AZM Part Time App UI"): Shift Navy #000066, Loom
 * Green #2FC27A / Field Green #0B7A47, AZM Amber #FBAC34 / Amber Deep #A35F00,
 * Paper #F7F5EF, Plus Jakarta Sans. Buttons are flat amber (no gradient),
 * corners are even (the "Sunrise Cut" sharp corner is gone), green means
 * paid or done, amber means waiting, and the active tab carries the Shift's
 * lifted amber strip.
 *
 * Token NAMES did not change, only values, so every screen moved at once.
 * `obColors` in src/onboarding/onboardingTheme.ts is an alias map onto this
 * object, so each hex exists exactly once.
 *
 * Legibility rules still hold:
 *   - FILL-ONLY tokens (never small text on light): `clay`/`gold`, `money`
 *     (Loom Green, 2.11:1 on Paper), `amber`, `danger` is safe (6.6:1) but
 *     keep using `dangerInk` for type.
 *   - Their ink twins carry words: `moneyInk` (Field Green, 4.95:1 on Paper),
 *     `goldInk` (Amber Deep, 4.59:1 on Paper), `dangerInk`.
 *   - `textMuted` is Graphite #3B4257, the one secondary tone on light:
 *     9.16:1 on Paper.
 *   - Ink on amber is navy, never white.
 */

export const colors = {
  // Brand
  clay: '#FBAC34', // AZM Amber, the one accent colour
  gold: '#FBAC34', // same hex, kept as a separate name for existing call sites
  clayDeep: '#E8901A', // pressed amber
  navy: '#000066', // Shift Navy
  navyDeep: '#00004D', // pressed navy, and ink on amber
  forest: '#0B7A47', // Field Green: settled / paid out

  // Status language. Fills and icons unless the name ends in `Ink`.
  money: '#2FC27A', // Loom Green: paid / done. FILL+ICON ONLY
  indigo: '#0B1880', // info / in review (navy family). Safe as text
  amber: '#FBAC34', // waiting. FILL+ICON ONLY - type uses goldInk
  danger: '#B3261E', // errors / rejected
  pending: '#0B1880', // awaiting approval: navy family, like the kit's .pill.n

  // Ink twins: the readable versions of the fills above.
  moneyInk: '#0B7A47', // Field Green, 5.4:1 on white
  dangerInk: '#B3261E', // 6.6:1 on white
  goldInk: '#A35F00', // Amber Deep, 5.0:1 on white
  onGold: '#000066', // ink on an amber surface

  // Neutrals (brand book Paper + kit sand/line)
  bg: '#F7F5EF', // Paper, the page ground
  surfaceSand: '#EFECE2', // recessed well and icon tiles
  surface: '#FFFFFF', // card
  white: '#FFFFFF',
  line: '#E4E0D3', // hairline, decorative - never a state
  text: '#14143A', // primary ink
  textMuted: '#3B4257', // Graphite: the ONLY secondary tone on light (9.16:1 on Paper)
  onNavyMuted: '#B4B7D3', // secondary ink on navy grounds only
  scrim: 'rgba(10,10,40,0.45)', // behind sheets and modals
  moneyVeil: 'rgba(47,194,122,0.18)', // Loom Green on a dark ground

  // Tints (the kit's pill and notice grounds)
  claySoft: '#FCEFD9',
  amberSoft: '#FCEFD9',
  pendingSoft: '#E6E6F3',
  pendingInk: '#000066',
  pendingInkMuted: '#3B4257',
  pendingLine: '#D5D6EA', // decorative edge, never a state
  indigoSoft: '#E6E6F3',
  moneySoft: '#E2F2E9',
  forestSoft: '#E2F2E9',
  dangerSoft: '#FBEAEA',
  splashBg: '#000066', // splash is navy
} as const;


export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
} as const;

/**
 * The same shape as onboardingTheme.ts's `obRadii`, which every restyled
 * screen uses. These used to be tighter (card 16, button 12, cut 4) and gave
 * the few older components still on this set a different silhouette; on
 * 2026-10-09 the larger set was chosen for the whole app. Change the two
 * together.
 */
export const radii = {
  input: 14, // obRadii.field
  button: 16, // obRadii.btn
  card: 18, // obRadii.card
  sheet: 22,
  pill: 999, // obRadii.pill
  /** Was the "Sunrise Cut" sharp corner. The new brand uses even corners,
   * so this now equals `button`; kept so older call sites still compile. */
  cut: 16,
} as const;

/**
 * "Sunrise Cut" motif: a repeating chevron pattern echoing the angular
 * lines of the Africa+cart logo mark. Used sparingly as a thin section
 * divider or a low-opacity background watermark on brand moments only
 * (never behind dense data, per DESIGN_SPEC §7).
 */
export const motif = {
  watermarkOpacityDark: 0.12,
  watermarkOpacityLight: 0.05,
  dividerOpacityDark: 0.35,
  dividerOpacityLight: 0.5,
} as const;

export const shadow = {
  // The new kit is nearly flat: cards sit on a hairline (`line`) with only a
  // whisper of shadow (`0 1px 0 rgba(0,0,60,.03)` on the canvas). Android
  // elevation is kept low so cards don't grow a grey halo.
  card: {
    shadowColor: colors.navy,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 6,
    elevation: 1,
  },
  soft: {
    shadowColor: colors.navy,
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 3,
    elevation: 1,
  },
  tight: {
    shadowColor: colors.navy,
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.06,
    shadowRadius: 3,
    elevation: 1,
  },
} as const;

/**
 * Typography. Sizes/weights approximate the display/body split from §1.4;
 * Plus Jakarta Sans is applied via `fontFamily` below on brand-critical text. `tabular`
 * is used for money/timesheets.
 */
export const type = {
  // sizes from the §1.4 scale
  size: {
    xs: 12,
    sm: 13,
    base: 14,
    md: 16,
    lg: 18,
    xl: 20,
    xxl: 24,
    display: 30,
    displayLg: 38,
    hero: 48,
  },
  weight: {
    regular: '400' as const,
    medium: '500' as const,
    semibold: '600' as const,
    bold: '700' as const,
    extrabold: '800' as const,
  },
  lineHeight: 1.5,
} as const;

export const layout = {
  /** Minimum accessible touch target (§7). */
  hitTarget: 44,
  screenPadding: spacing.xl,
} as const;

/**
 * Plus Jakarta Sans (brand book v0.1: extrabold headings), loaded via
 * @expo-google-fonts/plus-jakarta-sans in app/_layout.tsx. Applied explicitly on the
 * highest-visibility shared/brand text (screen headers, logo, buttons)
 * rather than every style in the app, because React Native registers each static
 * weight as its own font family name, so a blanket global override isn't a
 * simple one-line change the way it is on web.
 */
export const fontFamily = {
  extrabold: 'PlusJakartaSans_800ExtraBold',
  bold: 'PlusJakartaSans_700Bold',
  semibold: 'PlusJakartaSans_600SemiBold',
  medium: 'PlusJakartaSans_500Medium',
  regular: 'PlusJakartaSans_400Regular',
  /** JetBrains Mono (brand book §11): references, IDs, bank details, codes. */
  mono: 'JetBrainsMono_500Medium',
} as const;

export type Theme = {
  colors: typeof colors;
  spacing: typeof spacing;
  radii: typeof radii;
  type: typeof type;
};

export const theme: Theme = { colors, spacing, radii, type };
