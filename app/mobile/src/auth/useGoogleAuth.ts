import { useCallback, useEffect, useState } from 'react';
import { Platform } from 'react-native';
import * as WebBrowser from 'expo-web-browser';
import * as Google from 'expo-auth-session/providers/google';
import { GOOGLE_CLIENT_IDS } from '../api/config';

WebBrowser.maybeCompleteAuthSession();

export interface GoogleAuthHook {
  /** True when Google sign-in can be offered: otherwise gate the UI. */
  configured: boolean;
  /** True once the sign-in can start. */
  ready: boolean;
  /** Sign in with Google. Resolves with an ID token, or null if cancelled. Throws with a readable message. */
  promptGoogle: () => Promise<string | null>;
}

/**
 * Google sign-in.
 *
 * On a phone it uses the native Google Sign-In (Play Services' account
 * picker). The browser flow it replaced handed the result back through a
 * `work.afrizone.parttime:/oauthredirect` link the APK never registered, so the
 * browser fell through to google.com and the app never heard back.
 *
 * The native sign-in is checked by Google against the Android OAuth client
 * (package work.afrizone.parttime + the release keystore's SHA-1) and returns
 * an ID token issued to the WEB client id, which the server already accepts
 * (server: services/google.ts).
 *
 * On the web build (screenshots, previews) the browser flow is kept.
 */
const NATIVE = Platform.OS === 'android' || Platform.OS === 'ios';

let configuredNative = false;
function nativeModule() {
  // Loaded lazily: the native module doesn't exist on web.
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  return require('@react-native-google-signin/google-signin') as typeof import('@react-native-google-signin/google-signin');
}

async function nativeSignIn(webClientId: string, iosClientId?: string): Promise<string | null> {
  const { GoogleSignin, isErrorWithCode, statusCodes } = nativeModule();
  if (!configuredNative) {
    GoogleSignin.configure({ webClientId, iosClientId, scopes: ['email', 'profile'] });
    configuredNative = true;
  }
  try {
    await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
    // Always show the account picker, so a shared phone isn't stuck on one account.
    await GoogleSignin.signOut().catch(() => undefined);
    const res = await GoogleSignin.signIn();
    if (res.type !== 'success') return null;
    return res.data.idToken ?? null;
  } catch (e) {
    if (isErrorWithCode(e)) {
      if (e.code === statusCodes.SIGN_IN_CANCELLED || e.code === statusCodes.IN_PROGRESS) return null;
      if (e.code === statusCodes.PLAY_SERVICES_NOT_AVAILABLE) {
        throw new Error('Google Play services is missing or out of date on this phone. Update it, or sign in with email.');
      }
      // DEVELOPER_ERROR (10) means Google doesn't recognise this app's package and signing key.
      if (String(e.code) === '10' || /DEVELOPER_ERROR/i.test(String(e.message))) {
        throw new Error('Google sign-in isn’t set up for this version of the app yet. Sign in with email for now.');
      }
    }
    throw new Error('Google sign-in didn’t work. Try again, or sign in with email.');
  }
}

export function useGoogleAuth(): GoogleAuthHook {
  const { web, ios, android, expo } = GOOGLE_CLIENT_IDS;
  const configured = NATIVE ? !!web : !!(web || ios || android || expo);

  // The browser flow, for the web build only. Hooks can't be conditional, so it
  // is always set up and simply not used on a phone.
  const [request, response, promptAsync] = Google.useIdTokenAuthRequest({
    webClientId: web,
    iosClientId: ios,
    androidClientId: android,
    clientId: web ?? expo ?? ios ?? android ?? 'unconfigured',
  });

  const [resolver, setResolver] = useState<((token: string | null) => void) | null>(null);

  useEffect(() => {
    if (!resolver || !response) return;
    if (response.type === 'success') {
      resolver(response.params?.id_token ?? null);
    } else if (response.type === 'error' || response.type === 'cancel' || response.type === 'dismiss') {
      resolver(null);
    }
    setResolver(null);
  }, [response, resolver]);

  const promptGoogle = useCallback(async (): Promise<string | null> => {
    if (!configured) return null;
    if (NATIVE) return nativeSignIn(web!, ios);
    const result = await promptAsync();
    if (result.type === 'success') return result.params?.id_token ?? null;
    return null;
  }, [configured, promptAsync, web, ios]);

  return { configured, ready: NATIVE ? configured : !!request, promptGoogle };
}
