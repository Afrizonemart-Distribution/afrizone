import { View, ActivityIndicator, StyleSheet } from 'react-native';
import Logo from './Logo';
import { colors } from '../theme';

/**
 * Full-screen splash shown while the session and fonts load: navy ground,
 * the Shift and the AZM parttime wordmark, as on the design canvas.
 */
export default function Splash() {
  return (
    <View style={styles.root} accessibilityLabel="Loading AZM Part Time" accessibilityRole="progressbar">
      <View style={styles.inner}>
        <Logo size={60} tone="dark" tagline overlap />
        <ActivityIndicator color={colors.gold} size="large" style={{ marginTop: 28 }} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.navy, alignItems: 'center', justifyContent: 'center' },
  inner: { alignItems: 'center' },
});
