/**
 * Shapes the portal reads. Mirrors the server's own types for the endpoints an
 * outside party may reach - nothing more.
 */

/** What kind of outside party an account is. A separate axis from staff role. */
export type AccountType = 'INDIVIDUAL'

export interface User {
  id: string
  name: string
  email: string
  phone?: string | null
  role: string
  accountType?: AccountType
  kycStatus?: string
}

export interface AuthResponse {
  token?: string
  user?: User
  isNewUser?: boolean
  /** Staff accounts with 2FA get a challenge instead of a session. */
  requires2fa?: boolean
  challenge?: string
}

/** GET /api/public/profiles/:slug: the public cut of a Talent Profile. */
export interface PublicProfile {
  name: string
  headline: string | null
  bio: string | null
  location: string | null
  openTo: string[]
  memberSince: string
  identityVerified: boolean
  workRecord: {
    paidTasks: number
    byCategory: { category: string; count: number }[]
    rating: number | null
    ratingsCount: number
  }
  experience: {
    id: string
    title: string
    company: string
    location: string | null
    startDate: string
    endDate: string | null
    description: string | null
  }[]
  education: {
    id: string
    institution: string
    qualification: string
    field: string | null
    startYear: number | null
    endYear: number | null
  }[]
  portfolio: { id: string; title: string; description: string | null; url: string | null }[]
  skills: { name: string; group: string | null; years: number | null }[]
  credentials: {
    id: string
    title: string
    type: string
    issuer: string | null
    issuedAt: string | null
    expiresAt: string | null
    verified: boolean
  }[]
}
