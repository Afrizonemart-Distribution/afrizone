import { View, Text, ActivityIndicator, StyleSheet } from 'react-native';
import Logo from './Logo';
import { colors } from '../theme';

/**
 * Full-screen splash shown while the session and fonts load: Shift Navy,
 * the stacked lockup (brand book §08), and the primary tagline at the foot of
 * the screen, well outside the logo's clear space (§15: never inside it).
 * The tagline uses the system font on purpose: this screen also shows while
 * Plus Jakarta Sans is still loading.
 */
export default function Splash() {
  return (
    <View style={styles.root} accessibilityLabel="Loading AZM Part Time" accessibilityRole="progressbar">
      <View style={styles.center}>
        <Logo size={42} layout="stacked" ground="dark" />
        <ActivityIndicator color={colors.gold} size="large" style={{ marginTop: 48 }} />
      </View>
      <Text style={styles.tagline}>Work that fits your day.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.navy, alignItems: 'center', justifyContent: 'center', paddingBottom: 56 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  tagline: { color: colors.onNavyMuted, fontSize: 16, fontWeight: '500' },
});
