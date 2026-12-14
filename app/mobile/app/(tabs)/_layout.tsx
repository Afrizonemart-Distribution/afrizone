import React from 'react';
import { View, StyleSheet } from 'react-native';
import { Tabs } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon, IconName } from '../../src/components/Icon';
import { obColors } from '../../src/onboarding/onboardingTheme';
import { useAuth } from '../../src/auth/AuthContext';

/**
 * The kit's `.tabbar`: a white strip under a hairline. The active tab carries
 * the Shift's lifted strip: a small amber block standing up from the top
 * edge, the same move as the logo's middle strip.
 */
function tabIcon(name: IconName) {
  return ({ color, focused }: { color: string; focused: boolean }) => (
    <View style={iconStyles.wrap}>
      <View style={[iconStyles.ind, focused && iconStyles.indActive]} />
      <Icon name={name} size={20} color={color} strokeWidth={1.9} />
    </View>
  );
}

const iconStyles = StyleSheet.create({
  wrap: { width: 40, height: 26, alignItems: 'center', justifyContent: 'flex-start', paddingTop: 5 },
  // Absolute so it never takes height from the label (see the height note in
  // TabsLayout). It reaches up into the bar's 8px top padding.
  ind: {
    position: 'absolute',
    top: -8,
    width: 10,
    height: 10,
    borderRadius: 3,
    backgroundColor: 'transparent',
  },
  indActive: { backgroundColor: obColors.gold },
});

export default function TabsLayout() {
  // Bottom tabs normally add the safe-area inset themselves, but overriding
  // `height` opts out of that. Without this the Android gesture bar sits on top
  // of the labels: on a Pixel 8 it struck straight through "Wallet".
  const insets = useSafeAreaInsets();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        // Navy tints the active icon and label (17:1); the amber strip above
        // the icon is the "you are here" mark, as on the kit.
        tabBarActiveTintColor: obColors.navy,
        tabBarInactiveTintColor: obColors.textMut,
        tabBarStyle: {
          backgroundColor: obColors.white,
          // The prototype's hairline, not the lifted/shadowed bar this had
          // before - nothing else in the restyled app carries that shadow now.
          borderTopWidth: 1,
          borderTopColor: obColors.line,
          height: 78 + insets.bottom,
          paddingBottom: 10 + insets.bottom,
          paddingTop: 8,
        },
        // This pre-existed the polish pass, not something it introduced: the
        // icon+label column (tabBarStyle.height minus its padding) landed
        // exactly at the label's minimum content height with zero slack. RN
        // Web's numberOfLines={1} implements the clamp via `overflow: hidden`,
        // and per the flexbox spec `min-height: auto` does NOT protect a flex
        // item once overflow isn't `visible` - so the moment the column was a
        // pixel short (font metrics vary slightly by platform/browser),
        // flexbox shrank the label toward 0 instead of just clipping its tail,
        // truncating it to a few-pixel sliver. Fix is height budget, not the
        // label style: `70` (was 64) + a smaller icon wrap gives the column
        // real slack instead of an exact, fragile fit. Still true after the
        // restyle, with more room than before: the 26px wrap (3px bar + 2px +
        // a 20px icon) plus a 14px label line is 40px inside a 52px content
        // box, where it used to be 42. Keep the explicit lineHeight.
        tabBarLabelStyle: { fontSize: 13, lineHeight: 17, fontFamily: 'PlusJakartaSans_700Bold' },
      }}
    >
      <Tabs.Screen name="home" options={{ title: 'Home', tabBarIcon: tabIcon('home') }} />
      <Tabs.Screen name="tasks" options={{ title: 'My Tasks', tabBarIcon: tabIcon('list') }} />
      <Tabs.Screen name="wallet" options={{ title: 'Wallet', tabBarIcon: tabIcon('wallet') }} />
      <Tabs.Screen name="jobs" options={{ title: 'Find work', tabBarIcon: tabIcon('briefcase'),  }} />
      <Tabs.Screen name="profile" options={{ title: 'Profile', tabBarIcon: tabIcon('user') }} />
    </Tabs>
  );
}
