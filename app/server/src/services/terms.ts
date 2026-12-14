/**
 * The Part Time terms a Partimer accepts with a tick box at sign-up: the Terms
 * of Service, Privacy Policy, Payment Terms and Code of Conduct, published at
 * parttime.afrizonemart.com/legal (app/web-landing/legal).
 *
 * Bump TERMS_VERSION when any of them changes in a way people must agree to
 * again. Everyone whose accepted version differs is then asked to accept the
 * new one in the app before they carry on.
 */
export const TERMS_VERSION = "1.1";
export const TERMS_URL = "https://parttime.afrizonemart.com/legal/";

/** The columns to set when someone ticks the box. */
export function acceptedNow() {
  return { termsAcceptedAt: new Date(), termsVersion: TERMS_VERSION };
}

/** True only for a literal `true`: a missing or truthy-looking value is not consent. */
export function ticked(body: unknown): boolean {
  return (body as { acceptTerms?: unknown } | null)?.acceptTerms === true;
}
