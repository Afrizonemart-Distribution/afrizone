import * as WebBrowser from 'expo-web-browser';

/**
 * The Part Time docs and policies live on the website (app/web-landing/legal)
 * so the app, the web portal and the public all read the same, current text.
 */
export const LEGAL_BASE = 'https://parttime.afrizonemart.com/legal';

export type LegalDoc = '' | 'how-it-works' | 'terms' | 'privacy' | 'payments' | 'conduct' | 'sourcing' | 'identity';

export function openLegal(doc: LegalDoc): void {
  void WebBrowser.openBrowserAsync(`${LEGAL_BASE}/${doc ? `${doc}/` : ''}`);
}
