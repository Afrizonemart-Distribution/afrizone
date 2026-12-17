/**
 * The portal's API client.
 *
 * Deliberately small and separate from web-admin's. The portal talks to a
 * handful of endpoints that outside parties are allowed to reach; the staff
 * console talks to dozens they are not. Sharing one client would mean shipping
 * the map of every admin endpoint to an outside party's browser, which is the thing this
 * whole application exists to avoid.
 */
import type { AccountType, AuthResponse, PublicProfile, User } from './types'

const TOKEN_KEY = 'afz_portal_token'
const API_BASE = `${import.meta.env.VITE_API_URL ?? ''}/api`

export function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY)
}
export function setToken(t: string): void {
  localStorage.setItem(TOKEN_KEY, t)
}
export function clearToken(): void {
  localStorage.removeItem(TOKEN_KEY)
}

export class ApiError extends Error {
  status: number
  body: unknown
  constructor(message: string, status: number, body: unknown = null) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.body = body
  }
}

async function request<T>(
  path: string,
  opts: { method?: string; body?: unknown; auth?: boolean; signal?: AbortSignal } = {},
): Promise<T> {
  const headers: Record<string, string> = {}
  const token = getToken()
  if (opts.auth !== false && token) headers.Authorization = `Bearer ${token}`
  if (opts.body !== undefined) headers['Content-Type'] = 'application/json'

  let res: Response
  try {
    res = await fetch(`${API_BASE}${path}`, {
      method: opts.method ?? 'GET',
      headers,
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
      signal: opts.signal,
    })
  } catch {
    throw new ApiError('Cannot reach Afrizone. Check your connection and try again.', 0)
  }

  const text = await res.text()
  let data: unknown = null
  if (text) {
    try {
      data = JSON.parse(text)
    } catch {
      data = text
    }
  }

  if (!res.ok) {
    const msg =
      data && typeof data === 'object' && 'error' in data
        ? String((data as { error: unknown }).error)
        : `Request failed (${res.status})`
    throw new ApiError(msg, res.status, data)
  }
  return data as T
}

export const api = {
  signIn: (email: string, password: string) =>
    request<AuthResponse>('/auth/login', {
      method: 'POST',
      body: { email, password },
      auth: false,
    }),

  /** accountType is always INDIVIDUAL now; the server ignores anything else. */
  /** Creates the account and emails a code. No session: confirm the email, then sign in. */
  register: (input: { name: string; email: string; password: string; country: string; city: string; acceptTerms: boolean }) =>
    request<{ verifyEmail: true; email: string; devCode?: string }>('/auth/register', {
      method: 'POST',
      // The sign-up tick box; the server refuses an account without it.
      body: { ...input, accountType: 'INDIVIDUAL' as AccountType },
      auth: false,
    }),

  /** A new code to confirm the email (server: routes/verifyContact.ts). */
  sendEmailCode: (email: string) =>
    request<{ sent: true }>('/auth/email/send', { method: 'POST', body: { email }, auth: false }),

  confirmEmail: (email: string, code: string) =>
    request<{ verified: true }>('/auth/email/verify', { method: 'POST', body: { email, code }, auth: false }),

  /** Countries for the sign-up form; only live ones can be chosen. */
  places: () => request<{ countries: { code: string; name: string; live: boolean }[] }>('/reference/places', { auth: false }),

  /** Continue with AfriZone: swap an AfriZone identity token for our session. */
  afrizoneSignIn: (identityToken: string) =>
    request<AuthResponse>('/auth/afrizone', {
      method: 'POST',
      body: { identityToken },
      auth: false,
    }),

  me: (signal?: AbortSignal) => request<{ user: User }>('/auth/me', { signal }),

  /** A shared Talent Profile. No auth: the server answers only for LINK profiles. */
  publicProfile: (slug: string, signal?: AbortSignal) =>
    request<PublicProfile>(`/public/profiles/${encodeURIComponent(slug)}`, { auth: false, signal }),
}
