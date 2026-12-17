import React, { useEffect, useRef, useState } from 'react';
import { Stack, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import * as Notifications from 'expo-notifications';
import * as Linking from 'expo-linking';
import {
  useFonts,
  PlusJakartaSans_400Regular,
  PlusJakartaSans_500Medium,
  PlusJakartaSans_600SemiBold,
  PlusJakartaSans_700Bold,
  PlusJakartaSans_800ExtraBold,
} from '@expo-google-fonts/plus-jakarta-sans';
import { JetBrainsMono_500Medium } from '@expo-google-fonts/jetbrains-mono';
import { AuthProvider, useAuth } from '../src/auth/AuthContext';
import { registerDevice } from '../src/lib/device';
// Defines the background route task before Android delivers points to it.
import '../src/lib/routeTracker';
import { homeRouteFor } from '../src/lib/accountType';
import { obColors } from '../src/onboarding/onboardingTheme';
import Splash from '../src/components/Splash';
import {
  configureNotificationHandler,
  registerPushToken,
  subscribeToTokenRefresh,
} from '../src/lib/notifications';
import { OutboxSync } from '../src/components/OfflineStatus';
import UpdatePrompt from '../src/components/UpdatePrompt';

// Configure foreground notification display before any component mounts.
configureNotificationHandler();

/**
 * Listens for notification taps and routes to the relevant screen.
 * data.screen: "tasks" | "wallet" | "home" | "task" (+ data.id) | "task-chat" (+ data.id) | "kyc" | "disputes" | "crew"
 */
function NotificationHandler() {
  const router = useRouter();
  const { user } = useAuth();
  const responseListener = useRef<Notifications.Subscription | null>(null);
  const tokenRegistered = useRef(false);

  // Register push token once per login session.
  useEffect(() => {
    if (!user || tokenRegistered.current) return;
    tokenRegistered.current = true;
    void registerPushToken();
    void registerDevice();
  }, [user]);

  // Reset flag on logout so it re-registers on next login.
  useEffect(() => {
    if (!user) tokenRegistered.current = false;
  }, [user]);

  // Re-upload token whenever the app comes to foreground (tokens can rotate).
  useEffect(() => {
    if (!user) return;
    return subscribeToTokenRefresh();
  }, [user]);

  // Handle notification taps (works from background and killed state).
  useEffect(() => {
    responseListener.current = Notifications.addNotificationResponseReceivedListener(
      (response) => {
        const data = response.notification.request.content.data as Record<string, unknown>;
        const screen = data?.screen as string | undefined;
        const id = data?.id as string | undefined;

        if (!screen) return;

        switch (screen) {
          case 'tasks':
            router.push('/(tabs)/tasks');
            break;
          case 'wallet':
            router.push('/(tabs)/wallet');
            break;
          case 'task':
            if (id) router.push(`/task/${id}`);
            break;
          case 'kyc':
            router.push('/verification');
            break;
          case 'disputes':
            router.push('/disputes');
            break;
          // A message from staff in a task chat.
          case 'task-chat':
            if (id) router.push(`/task-chat/${id}`);
            break;
          // "You have been asked to join a crew" - answered on its own screen.
          case 'crew':
            router.push('/crew');
            break;
          default:
            router.push('/(tabs)/home');
        }
      }
    );

    return () => {
      responseListener.current?.remove();
    };
  }, [router]);

  return null;
}

/**
 * Handles password-reset deep links of the form:
 *   afrizone:///reset?token=<jwt>
 * The reset screen already reads params.token, so we just navigate there.
 */
function DeepLinkHandler() {
  const router = useRouter();
  const url = Linking.useURL();

  useEffect(() => {
    if (!url) return;
    const { path, queryParams } = Linking.parse(url);
    const token = queryParams?.token;
    if (
      typeof token === 'string' &&
      token.length > 0 &&
      (path === 'reset' || (typeof path === 'string' && path.endsWith('/reset')))
    ) {
      router.push({ pathname: '/(auth)/reset', params: { token } });
    }
  }, [url, router]);

  return null;
}

/**
 * Auth gate: shows the branded splash on boot, then routes. Signed-out users
 * land on the WELCOME carousel (the front door → Sign in); signed-in users go
 * to the tabs. The splash is held for a short minimum so it's actually visible.
 */
function AuthGate({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  const segments = useSegments();
  const router = useRouter();

  // Keep the splash up for a beat so it's perceptible (not a sub-second flash).
  const [minTimeUp, setMinTimeUp] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setMinTimeUp(true), 1100);
    return () => clearTimeout(t);
  }, []);

  const booting = loading || !minTimeUp;

  useEffect(() => {
    if (booting) return;
    const inAuthGroup = segments[0] === '(auth)';
    // Authenticated users may still need the KYC stepper, so don't bounce them
    // off (auth)/kyc.
    // expo-router's typed `segments` tuple is only as wide as its route
    // manifest can statically prove; widen it here since we're just doing a
    // runtime string comparison on whatever segment happens to be present.
    const onKyc = inAuthGroup && (segments as string[])[1] === 'kyc';
    // The staff workspace is for AfriZone staff, signed in to Part Time or not.
    const onStaff = inAuthGroup && (segments as string[])[1] === 'staff';
    // A Partimer who has not accepted the current terms is asked once, before
    // anything else. `=== false` so an older server that never sends the
    // field doesn't lock everyone out.
    const onAcceptTerms = inAuthGroup && (segments as string[])[1] === 'accept-terms';
    const needsTerms = !!user && user.role === 'WORKER' && user.termsCurrent === false;
    if (needsTerms && !onAcceptTerms) {
      router.replace('/(auth)/accept-terms' as never);
    } else if (!user && !inAuthGroup) {
      // Front door for signed-out users → welcome carousel (→ Sign in).
      router.replace('/(auth)/welcome');
    } else if (user && inAuthGroup && !onKyc && !onStaff && !(onAcceptTerms && needsTerms)) {
      // Decided by the account type the SERVER returned, never by whatever was
      // tapped on the front-door picker. Someone who chose the wrong card there
      // lands where their account actually belongs rather than being stranded
      // or told off about it.
      router.replace(homeRouteFor(user.accountType) as never);
    }
  }, [user, booting, segments, router]);

  if (booting) {
    return <Splash />;
  }
  return <>{children}</>;
}

export default function RootLayout() {
  const [fontsLoaded] = useFonts({
    PlusJakartaSans_400Regular,
    PlusJakartaSans_500Medium,
    PlusJakartaSans_600SemiBold,
    PlusJakartaSans_700Bold,
    PlusJakartaSans_800ExtraBold,
    JetBrainsMono_500Medium,
  });

  if (!fontsLoaded) {
    return <Splash />;
  }

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <AuthProvider>
          <StatusBar style="dark" />
          <NotificationHandler />
          <OutboxSync />
          <DeepLinkHandler />
          <UpdatePrompt />
          <AuthGate>
            <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: obColors.bg } }}>
              <Stack.Screen name="(auth)" />
              <Stack.Screen name="(tabs)" />
              <Stack.Screen
                name="task/[id]"
                options={{ presentation: 'card' }}
              />
              <Stack.Screen name="active/[id]" />
              <Stack.Screen name="route/[id]" options={{ presentation: 'card' }} />
              <Stack.Screen name="security" />
              <Stack.Screen name="support" options={{ presentation: 'card' }} />
              <Stack.Screen name="contract/[id]" options={{ presentation: 'card' }} />
              <Stack.Screen name="disputes" options={{ presentation: 'card' }} />
              <Stack.Screen name="ratings" options={{ presentation: 'card' }} />
              <Stack.Screen name="timesheets" options={{ presentation: 'card' }} />
              <Stack.Screen name="payment/[id]" options={{ presentation: 'card' }} />
              <Stack.Screen name="verification" options={{ presentation: 'card' }} />
              <Stack.Screen name="verify-phone" options={{ presentation: 'card' }} />
              <Stack.Screen name="kyc/[part]" options={{ presentation: 'card' }} />
              <Stack.Screen name="task-chat/[id]" options={{ presentation: 'card' }} />
            </Stack>
          </AuthGate>
        </AuthProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
