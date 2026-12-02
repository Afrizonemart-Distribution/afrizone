// TS types mirroring API_CONTRACT.md entities & responses.

export type Role = 'SUPER_ADMIN' | 'TASK_MANAGER' | 'HR_ADMIN' | 'WORKER' | 'AZM_HR'

/** Part-Time staff roles a SUPER_ADMIN can hand out in Staff access. */
export type StaffRole = 'SUPER_ADMIN' | 'TASK_MANAGER' | 'HR_ADMIN'

export interface StaffMember {
  id: string
  name: string
  email: string
  role: StaffRole
  twoFactor: boolean
  /** Has set a password (or linked Google): false until they open their invite. */
  canSignIn: boolean
  createdAt: string
}
/** A tier key: the five built-ins plus any an admin adds (Settings > Tiers). */
export type Tier = string

export interface TierRow {
  key: string
  label: string
  description: string | null
  docLabel: string | null
  active: boolean
  sortOrder: number
}

export interface CountryRow {
  code: string
  name: string
  live: boolean
  sortOrder: number
}

export interface Places {
  countries: CountryRow[]
  /** States per country code, for the countries that have a list. */
  states: Record<string, string[]>
}
export type KycStatus = 'PENDING' | 'VERIFIED' | 'TIER_APPROVED' | 'REJECTED'
export type PayModel = 'HOURLY' | 'FIXED' | 'PER_UNIT'
export type LocationType = 'PHYSICAL' | 'REMOTE'
export type TaskStatus = 'OPEN' | 'FILLED' | 'CLOSED' | 'ARCHIVED'
export type AppStatus = 'APPLIED' | 'APPROVED' | 'REJECTED'
export type DisputeStatus = 'OPEN' | 'RESOLVED' | 'CLOSED'
export type DisputeEntityType = 'PAYMENT' | 'TIMESHEET'
export type TimesheetStatus = 'SUBMITTED' | 'APPROVED' | 'DISPUTED' | 'REWORK'
export type PaymentStatus = 'PENDING' | 'APPROVED' | 'RELEASED' | 'DISPUTED'

export interface User {
  id: string
  name: string
  email: string
  role: Role
  tiers: Tier[]
  kycStatus: KycStatus
  location?: string | null
  rating?: number | null
  completedCount: number
  bankMasked?: string | null
  createdAt?: string
  /** whether the admin account has TOTP 2FA enabled */
  totpEnabled?: boolean
  /** AfriZone account id when linked (Settings > Security). */
  afrizoneUserId?: string | null
}

/** What a task asks applicants (server: services/taskQuestions.ts). */
export type QuestionType = 'TEXT' | 'LONG_TEXT' | 'NUMBER' | 'YES_NO' | 'CHOICE' | 'LINK'
export interface TaskQuestion {
  id: string
  label: string
  type: QuestionType
  required: boolean
  options?: string[]
}
/** An applicant's answer, with the question's wording as they saw it. */
export interface ApplicationAnswer {
  id: string
  label: string
  type: QuestionType
  answer: string | number | boolean
}

/** Accounts sharing something one person should have (server: services/identityGuard.ts). */
export interface IdentityFlag {
  id: string
  kind: 'BANK' | 'ID_NUMBER' | 'DEVICE'
  label: string
  severity: 'HIGH' | 'LOW'
  status: 'OPEN' | 'CLEARED' | 'CONFIRMED'
  note?: string | null
  decidedAt?: string | null
  createdAt: string
  updatedAt: string
  holdsPayouts: boolean
  accounts: {
    id: string
    name: string
    email: string
    phone?: string | null
    kycStatus: string
    bankMasked?: string | null
    createdAt: string
    completedCount: number
  }[]
}

/** A large withdrawal waiting for the selfie check (server: routes/adminWithdrawals.ts). */
export interface WithdrawalCheck {
  id: string
  amount: number
  bankMasked: string
  status: string
  /** "afrizonemart" once sent through AfriZoneMart's Squad account. */
  provider: string | null
  /** Why the last attempt did not go through, if one did not. */
  failureReason: string | null
  /** Large withdrawals carry a selfie to compare before paying. */
  hasSelfie: boolean
  /** At or over the two-person line: one admin signs off, a different one pays. */
  needsTwo: boolean
  signedOffById: string | null
  signedOffBy: string | null
  createdAt: string
  worker: { id: string; name: string; kycStatus: string; bankMasked?: string | null }
  /** Why payouts are held on this account, when an identity case is open. */
  identityHold: string | null
  payoutSelfieUrl: string | null
  kycSelfieUrl: string | null
}

/** A saved task form. `payload` holds the form's fields. */
export interface TaskTemplate {
  id: string
  name: string
  payload: Partial<CreateTaskBody>
  createdBy: string | null
  createdAt: string
  updatedAt: string
}

export interface Task {
  id: string
  title: string
  description: string
  category: string
  questions?: TaskQuestion[]
  /** What the reviewer confirms before approving. */
  acceptanceCriteria?: string[]
  /** Photos of the finished work required at hand-in. */
  proofPhotos?: number
  /** PER_UNIT: what one unit is, and the most one person may hand in. */
  unitLabel?: string | null
  maxUnits?: number | null
  tier: Tier
  payModel: PayModel
  rate?: number | null
  budget?: number | null
  startDate: string
  endDate: string
  locationType: LocationType
  /** ISO country code, default NG. */
  country?: string
  /** State within the country; null for remote work. */
  state?: string | null
  address?: string | null
  lat?: number | null
  lng?: number | null
  geofenceRadius?: number
  /** People, lead included, who may take it as a crew. 0 = solo. */
  crewMax?: number
  slots: number
  status: TaskStatus
  deadline: string
  createdById?: string
  createdAt?: string
  // augmented by GET /api/tasks
  filledCount?: number
  applicantCount?: number
  requiresIdentityVerified?: boolean
  /**
   * Denormalised one-line summary for cards. Display only - it is never used to
   * decide anything, because a stale string on a card is harmless and a wrong
   * reason shown to a worker is not.
   */
  requirementsSummary?: string | null
  requirements?: TaskRequirements
  /** Always null for an admin: a verdict computed against an admin account is noise. */
  eligibility?: Eligibility | null
}

export interface TaskRequirements {
  requiresIdentityVerified: boolean
  skills: { id: string; name: string }[]
  credentialTypes: { id: string; name: string }[]
  version: number
}

export type BlockerCode =
  | 'TIER'
  | 'IDENTITY'
  | 'SKILL'
  | 'CREDENTIAL_MISSING'
  | 'CREDENTIAL_PENDING'
  | 'CREDENTIAL_EXPIRED'

export interface Blocker {
  code: BlockerCode
  ref: string | null
  /** Already worker-facing. Render it as-is; do not re-word it here. */
  message: string
  fix: 'skills' | 'credentials' | 'kyc' | null
}

export interface Eligibility {
  eligible: boolean
  blockers: Blocker[]
  met: string[]
  checks: number
}

/** What POST /api/tasks accepts, which is a Task plus the requirement ids. */
export interface CreateTaskBody extends Partial<Task> {
  skillIds?: string[]
  credentialTypeIds?: string[]
}

/**
 * The answer to "how many workers could actually take this?", asked while the
 * task is still being written.
 */
export interface QualifyingCount {
  total: number
  /** Workers in the chosen tier. The honest denominator for the requirements. */
  inTier: number
  qualifying: number
  blockedBy: { label: string; count: number }[]
}

export interface WorkerSummary {
  id: string
  name: string
  tiers?: Tier[]
  kycStatus?: KycStatus
  rating?: number | null
  standing?: Standing | null
}

/**
 * Earned from the work record, never granted - not a Tier. Display only: the
 * rankings do not read it. Derived by the server on every read.
 */
export type StandingLevel = 'NEW' | 'BRONZE' | 'SILVER' | 'GOLD'

export interface Standing {
  level: StandingLevel
  label: string
  next: { level: StandingLevel; label: string; needs: string[] } | null
  badges: { key: string; label: string }[]
}

export interface TaskSummary {
  id: string
  title: string
}

export interface Application {
  id: string
  taskId: string
  workerId: string
  pitch?: string | null
  answers?: ApplicationAnswer[]
  status: AppStatus
  reason?: string | null
  createdAt?: string
  /**
   * Set on pending applications: where this applicant stands among the others
   * for the same task, best first. Null when decided, or if ranking failed.
   */
  rank?: ApplicantRank | null
  /** Null when applying alone. Approvable only once `ready`. */
  crew?: {
    leadShare: number
    ready: boolean
    members: { workerId: string; name: string; share: number; status: 'INVITED' | 'ACCEPTED' | 'DECLINED' }[]
  } | null
  worker?: WorkerSummary
  task?: TaskSummary
}

export type ApplicantRank =
  | { eligible: true; position: number; score: number; reasons: string[] }
  | { eligible: false; position: null; score: null; reasons: string[] }

export interface Timesheet {
  id: string
  taskId: string
  workerId: string
  periodStart: string
  periodEnd: string
  hours: number
  /** PER_UNIT: units handed in, and how many the reviewer accepted. */
  units?: number | null
  acceptedUnits?: number | null
  /** The worker's note at hand-in; the reviewer's at approval or send-back. */
  note?: string | null
  reviewNote?: string | null
  status: TimesheetStatus
  gpsNote?: string | null
  createdAt?: string
  slaHoursLeft?: number
  /** Clock events in the period; `offline` ones carry the phone's time. Admin list only. */
  clock?: { events: number; offline: number; outsideFence: number }
  worker?: WorkerSummary
  task?: TaskSummary & {
    payModel?: PayModel
    rate?: number | null
    budget?: number | null
    unitLabel?: string | null
    acceptanceCriteria?: string[]
  }
}

/** What a reviewer sends when approving work (server: routes/timesheets.ts). */
export interface ApproveBody {
  /** Every acceptance check, as worded, confirmed. */
  checks?: string[]
  acceptedUnits?: number
  note?: string
}

export interface Payment {
  id: string
  workerId: string
  taskId: string
  gross: number
  whtRate: number
  whtAmount: number
  net: number
  status: PaymentStatus
  /** Who approved the work. A large payment needs somebody else to release it. */
  approvedById?: string | null
  createdAt?: string
  worker?: WorkerSummary
  task?: TaskSummary
}

export interface Worker {
  id: string
  name: string
  email: string
  tiers: Tier[]
  kycStatus: KycStatus
  completedCount: number
  rating?: number | null
  standing?: Standing | null
}

export interface WorkerDetail extends Worker {
  applications?: Application[]
}

export type KycDocType = 'ID' | 'SELFIE' | 'DOCS'

export interface KycDocument {
  id: string
  docType: KycDocType
  filename: string
  originalName: string
  mimeType: string
  url: string
  createdAt?: string
}

export interface SpendByCategory {
  label: string
  value: number
  tone?: string
}

export interface DashboardUrgent {
  type: string
  title: string
  sub: string
  count: number
}

export interface DashboardActivity {
  icon: string
  title: string
  sub: string
  ago: string
}

export interface DashboardStats {
  /** Countries switched on in Settings > Countries. */
  liveIn: string[]
  partimers: { total: number; verified: number; newThisMonth: number; workingNow: number }
  tasks: {
    open: number
    openSlots: number
    createdThisMonth: number
    filledThisMonth: number
    /** null until a task has been posted this month. */
    fillRate: number | null
    avgTimeToFillHours: number | null
  }
  money: { earnedThisMonth: number; committedThisMonth: number; paidOutThisMonth: number; owedToPartimers: number }
  spendByCategory: SpendByCategory[]
  attention: { type: string; count: number; title: string; sub: string; to: string }[]
  partimersByState: { state: string; count: number }[]
  tasksByState: { state: string; count: number }[]
  activity: DashboardActivity[]
}

/** Full authentication success: a JWT plus the user record. */
export interface AuthSuccess {
  token: string
  user: User
}

/** Returned by /auth/login when the account has 2FA enabled. */
export interface TwoFactorRequired {
  requires2fa: true
  /** short-lived (~5 min) 2FA challenge JWT: not a full session token */
  challenge: string
}

/** /auth/login may return a full session OR a 2FA challenge. */
export type LoginResponse = AuthSuccess | TwoFactorRequired

export function isTwoFactorRequired(r: LoginResponse): r is TwoFactorRequired {
  return (r as TwoFactorRequired).requires2fa === true
}

/** /auth/2fa/setup: pending secret + provisioning material. */
export interface TwoFactorSetup {
  otpauthUrl: string
  qrDataUrl: string
  secret: string
}

/** /auth/2fa/enable and /auth/2fa/disable. */
export interface TwoFactorStatus {
  enabled: boolean
}

/** /auth/password/forgot: never enumerates accounts. */
export interface PasswordForgotResponse {
  sent: true
  /** only present in sim/dev mode */
  devToken?: string
}

/** /auth/password/reset. */
export interface PasswordResetResponse {
  ok: true
}

export interface SearchResults {
  tasks: { id: string; title: string; status: TaskStatus; category: string }[]
  workers: { id: string; name: string; email: string; kycStatus: KycStatus }[]
}

export interface Dispute {
  id: string
  workerId: string
  entityType: DisputeEntityType
  entityId: string
  reason: string
  status: DisputeStatus
  resolution?: string | null
  createdAt?: string
  updatedAt?: string
  worker?: { id: string; name: string }
  entity?: { title: string; gross?: number; net?: number } | null
}

export interface ReleaseAllResponse {
  released: number
  totalNet: number
  /** Large payments this admin approved themselves, left for somebody else. */
  heldBack?: number
}

// ===== v2: Hiring, Reports, Settings =====

export type EmploymentType = 'FULL_TIME' | 'PART_TIME' | 'CONTRACT'
export type JobStatus = 'OPEN' | 'CLOSED'
export type Stage = 'SCREENING' | 'INTERVIEW' | 'OFFER' | 'HIRED' | 'REJECTED'

export interface Job {
  id: string
  title: string
  department: string
  location: string
  employmentType: EmploymentType
  salaryMin?: number | null
  salaryMax?: number | null
  description: string
  needsCv?: boolean
  needsCover?: boolean
  needsPortfolio?: boolean
  closingDate: string
  status: JobStatus
  createdById?: string
  createdAt?: string
  // augmented by GET /api/jobs
  candidateCount?: number
  /** The partner company AfriZone is hiring for; null = AfriZone itself. */
  partnerName?: string | null
  partnerAbout?: string | null
  /** When a job alert was last sent out. */
  alertedAt?: string | null
}

export type AlertAudience = 'MATCHING' | 'EVERYONE' | 'POOL' | 'TOP'
export type AlertChannel = 'PUSH' | 'EMAIL' | 'SMS' | 'WHATSAPP'

/** GET /api/jobs/:id/alerts */
export interface JobAlertInfo {
  audience: AlertAudience
  alertedAt: string | null
  preview: { people: number; channels: Record<AlertChannel, number> }
  /** channel -> status (PENDING | SENDING | SENT | FAILED | SKIPPED) -> count */
  sent: Partial<Record<AlertChannel, Record<string, number>>>
}

export interface JobSummary {
  id: string
  title: string
}

export interface Candidate {
  id: string
  jobId: string
  name: string
  email: string
  phone?: string | null
  stage: Stage
  cvNote?: string | null
  /** Their cover letter, when the job asked for one. */
  coverNote?: string | null
  rating?: number | null
  createdAt?: string
  updatedAt?: string
  /** Set when they applied from the app: their Hiring profile opens from it. */
  userId?: string | null
  profile?: { headline: string | null; hasCv: boolean; kycStatus: string } | null
  /** Partner jobs: when they agreed to share their profile, and when HR did. */
  shareConsentAt?: string | null
  sharedAt?: string | null
  /** AI shortlisting: a suggested fit with reasons. HR still decides. */
  ai?: { score: number; summary: string; strengths: string[]; gaps: string[]; scoredAt: string } | null
  job?: JobSummary & { partnerName?: string | null }
}

export interface TaxRate {
  id: string
  jurisdiction: string
  category: string
  whtRate: number
  vatRate: number
  active: boolean
}

export interface Category {
  id: string
  name: string
  tier: Tier
  defaultPayModel: PayModel
  active: boolean
}

export interface Template {
  key: string
  value: string
}

export interface HealthConfig {
  ready: boolean
  criticalIssues: string[]
  services: {
    paystack: { ok: boolean; mode: 'live' | 'simulated'; note: string }
    [key: string]: unknown
  }
}

export interface Funding {
  id: string
  amount: number
  status: 'PENDING' | 'SUCCESS' | 'FAILED'
  provider: 'paystack' | 'simulated' | null
  reference: string
  providerRef: string | null
  initiatedBy: string
  createdAt: string
  admin: { id: string; name: string }
  simulated?: boolean
  authorizationUrl?: string
}

/** A point in a rolling six-month series. `month` is the short label ("Jan");
 *  `monthStart` is the unambiguous calendar date (YYYY-MM-01) a time axis needs,
 *  since the window crosses a year boundary. */
interface MonthPoint {
  month: string
  monthStart: string
}

export interface ReportsSummary {
  spendByMonth: (MonthPoint & { spend: number })[]
  spendByCategory: { label: string; amount: number; pct: number }[]
  spendByDepartment: { label: string; amount: number }[]
  tax: { whtCollected: number; vatCollected: number; remittedToFirs: number }
  fillRateTrend: (MonthPoint & { rate: number })[]
  payrollEquivalent: {
    grossPaid: number
    totalWht: number
    netPaid: number
    workersPaid: number
  }
  topCategories: { label: string; tasks: number; spend: number }[]
}

// ── Talent profile: skills and credentials ───────────────────────────────────

export interface Skill {
  id: string
  name: string
  slug: string
  group: string
  active: boolean
  sortOrder: number
}

export type ReviewMode = 'ADMIN_REVIEW' | 'SELF_DECLARED'
export type IssuerMode = 'THIRD_PARTY' | 'AFRIZONE'

export interface CredentialType {
  id: string
  name: string
  slug: string
  reviewMode: ReviewMode
  issuerMode: IssuerMode
  requiresExpiry: boolean
  requiresReference: boolean
  requiresFile: boolean
  issuerHint: string | null
  active: boolean
  sortOrder: number
}

/**
 * `status` is what is stored; `state` is what to show.
 *
 * They differ for two cases the server derives rather than stores: a VERIFIED
 * credential past its expiry reads as EXPIRED, and a self-declared one reads
 * as SELF_DECLARED rather than pretending to be awaiting review. Render
 * `state`, never `status`.
 */
export type CredentialState =
  | 'PENDING'
  | 'VERIFIED'
  | 'EXPIRED'
  | 'REJECTED'
  | 'REVOKED'
  | 'SELF_DECLARED'

export interface Credential {
  id: string
  title: string
  issuer: string | null
  referenceNumber: string | null
  issuedAt: string | null
  expiresAt: string | null
  status: string
  state: CredentialState
  valid: boolean
  expiringSoon: boolean
  rejectionReason: string | null
  reviewedAt: string | null
  reviewedBy?: { id: string; name: string } | null
  createdAt: string
  credentialType: CredentialType
  worker?: {
    id: string
    name: string
    email: string
    phone: string | null
    kycStatus: string
    tiers: string[]
  }
  document?: {
    id: string
    filename: string
    mimeType: string | null
    originalName: string | null
  } | null
}

/** GET /api/credentials/:id — everything the reviewer needs on one screen. */
export interface CredentialDetail extends Credential {
  otherCredentials: Credential[]
  /**
   * Set when this reference number is already VERIFIED on a different worker -
   * the signature of a document being passed around. A warning for the
   * reviewer to weigh, never an automatic refusal.
   */
  duplicateOf: { workerId: string; workerName: string } | null
}

export type CredentialFilter = 'pending' | 'verified' | 'rejected' | 'revoked' | 'expiring'

export type RejectionReasonCode =
  | 'blurry'
  | 'expired'
  | 'name_mismatch'
  | 'wrong_type'
  | 'not_genuine'
  | 'other'

export interface CredentialCorrections {
  title?: string
  issuer?: string | null
  referenceNumber?: string | null
  issuedAt?: string | null
  expiresAt?: string | null
}

/* ===== AfriZoneMart integration (Blueprint §5) ===== */

export type MartEventStatus = 'PROCESSED' | 'DEFERRED' | 'IGNORED' | 'FAILED'

/** One fact Mart told us, and what we did about it. */
export interface MartEvent {
  id: string
  eventId: string
  type: string
  status: MartEventStatus
  taskId: string | null
  note: string | null
  occurredAt: string
  receivedAt: string
}

export interface MartEventsResponse {
  /** Tallied across every row, not the returned page - the deferred backlog is the number that matters and it is rarely on page one. */
  counts: Partial<Record<MartEventStatus, number>>
  events: MartEvent[]
}

/** What a generator will do with the next event of a given kind. */
export interface TaskRule {
  fee: number
  tier: string
  credentialSlug: string
  windowDays: number
  requiresIdentityVerified: boolean
}

export type TaskRules = Record<string, TaskRule>

/* ===== Proof of work (server: services/evidence.ts) ===== */
export interface EvidenceItem {
  id: string
  taskId: string
  workerId: string
  stage: string
  stageLabel: string
  /** Behind auth: load with fetchAuthedObjectUrl. */
  url: string
  lat: number | null
  lng: number | null
  accuracyMetres: number | null
  capturedAt: string | null
  receivedAt: string
  distanceMetres: number | null
  distance: string | null
  /** The server's sentences, one per failed check. AI suggestions start "AI:". */
  flags: string[]
  flagged: boolean
  /** The AI look at work and audit photos, once it has run: a suggestion, not a check. */
  ai?: 'OK' | 'DOUBT' | null
}

/** A signature taken at a handover, drawn from its SVG path data. */
export interface SignatureItem {
  id: string
  taskId: string
  workerId: string
  stage: string
  stageLabel: string
  signerName: string
  /** SVG path data, M/L/Q/C/Z and numbers only (the server refuses anything else). */
  path: string
  width: number
  height: number
  lat: number | null
  lng: number | null
  capturedAt: string | null
  receivedAt: string
  distance: string | null
  flags: string[]
  flagged: boolean
}

export interface EvidenceReview {
  requirements: { stage: string; count: number; label: string; signature?: boolean; signer?: string | null }[]
  evidence: EvidenceItem[]
  signatures?: SignatureItem[]
  flaggedCount: number
}

export interface MartRules {
  kinds: TaskRules
}

/* ===== Referrals (server: services/referrals.ts) ===== */
export interface AdminReferral {
  id: string
  kind: 'TASKER'
  status: 'PENDING' | 'EARNED' | 'VOID'
  gross: number
  net: number
  earnedAt: string | null
  createdAt: string
  referrer: { id: string; name: string }
  referred: { id: string | null; name: string }
}

export interface AdminReferrals {
  /** Reward in naira. 0 = off. */
  rewards: { taskerReward: number }
  paidOut: number
  referrals: AdminReferral[]
}

export interface TalentPool {
  id: string
  name: string
  note: string | null
  createdAt: string
  updatedAt: string
  memberCount: number
}

export interface TalentPoolMember {
  userId: string
  addedAt: string
  name: string
  email: string
  phone: string | null
  kycStatus: KycStatus
  rating: number | null
  standing: Standing | null
}

export interface TalentPoolDetail extends Omit<TalentPool, 'memberCount'> {
  members: TalentPoolMember[]
}
