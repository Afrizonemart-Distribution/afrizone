/** Types mirroring app/API_CONTRACT.md. Money fields are whole-Naira integers. */

export type Role = 'SUPER_ADMIN' | 'TASK_MANAGER' | 'HR_ADMIN' | 'WORKER';
/** A tier key: the five built-ins plus any Afrizone adds (src/lib/tiers.ts). */
export type Tier = string;
export type KycStatus = 'PENDING' | 'VERIFIED' | 'TIER_APPROVED' | 'REJECTED';
export type PayModel = 'HOURLY' | 'FIXED' | 'PER_UNIT';
export type LocationType = 'PHYSICAL' | 'REMOTE';
export type TaskStatus = 'OPEN' | 'FILLED' | 'CLOSED' | 'ARCHIVED';
export type AppStatus = 'APPLIED' | 'APPROVED' | 'REJECTED';
export type TimesheetStatus = 'SUBMITTED' | 'APPROVED' | 'DISPUTED' | 'REWORK';
export type PaymentStatus = 'PENDING' | 'APPROVED' | 'RELEASED' | 'DISPUTED';
export type EmploymentType = 'FULL_TIME' | 'PART_TIME' | 'CONTRACT';
export type JobStatus = 'OPEN' | 'CLOSED';
// v3 (worker-facing)
export type ClockType = 'IN' | 'OUT';
export type WithdrawalStatus = 'REVIEW' | 'PROCESSING' | 'PAID' | 'FAILED';
/**
 * The WORK lifecycle for one worker on one task, not the signature state.
 *
 * Whether a contract has been signed is read from `signedAt`, never from here.
 * The two were the same field once and are not any more: how far the work has
 * got and whether somebody put their name to it are different questions, and a
 * signed contract used to be unable to say whether anyone had started.
 */
export type ContractStatus =
  | 'CLAIMED'
  | 'IN_PROGRESS'
  | 'SUBMITTED'
  | 'VERIFIED'
  | 'PAID'
  | 'CLOSED'
  | 'REWORK'
  | 'CANCELLED'
  | 'DISPUTED';

export type Verification = 'NOT_STARTED' | 'IN_REVIEW' | 'VERIFIED' | 'NEEDS_FIX';

export interface User {
  id: string;
  /** Workers who sign up via phone OTP may have a null name until KYC step 1. */
  name: string | null;
  /** Passwordless OTP workers may have no email until KYC step 1. */
  email: string | null;
  phone?: string | null;
  role: Role;
  tiers: Tier[];
  kycStatus: KycStatus;
  /** Reason for the latest REJECTED verdict (from Smile ID or an admin note), if any. */
  kycNote?: string | null;
  /**
   * NOT_STARTED is "Your account is not verified": the identity check is not
   * all handed in yet (server/src/services/kycRules.ts).
   */
  verification?: Verification;
  kycSubmittedAt?: string | null;
  dateOfBirth?: string | null;
  /** Only the last four digits of the NIN ever reach the app. */
  ninLast4?: string | null;
  location?: string | null;
  rating?: number | null;
  completedCount?: number;
  /** Earned from the work record (server/src/services/standing.ts); null for staff. */
  standing?: Standing | null;
  bankMasked?: string | null;
  bankCode?: string | null;
  bankName?: string | null;
  tin?: string | null;
  /** Whether the user has TOTP 2FA enabled. */
  totpEnabled?: boolean;
  accountType?: AccountType;
  /** False until the current Part Time terms are accepted (server/src/services/terms.ts). */
  termsCurrent?: boolean;
  currentTermsVersion?: string;
  notifTasks?: boolean;
  notifPay?: boolean;
  notifEmail?: boolean;
  /** Job alerts by channel (app notifications always come). */
  jobAlertEmail?: boolean;
  jobAlertSms?: boolean;
  jobAlertWhatsapp?: boolean;
  createdAt?: string;
}

/**
 * What kind of outside party this account is. Only INDIVIDUAL is left: store
 * and courier accounts were removed (2026-12-02).
 */
export type AccountType = 'INDIVIDUAL';

/** A question the task asks applicants (server: services/taskQuestions.ts). */
export interface TaskQuestion {
  id: string;
  label: string;
  type: 'TEXT' | 'LONG_TEXT' | 'NUMBER' | 'YES_NO' | 'CHOICE' | 'LINK';
  required: boolean;
  options?: string[];
}

/** A file staff attached to a task, e.g. the order invoice (server/src/routes/taskAttachments.ts). */
export interface TaskAttachment {
  id: string;
  filename: string;
  contentType: string;
  sizeBytes: number;
  url: string;
}

export type RouteOutcome = 'GOT_ALL' | 'GOT_SOME' | 'GOT_NONE';

/** A recorded route (server/src/services/routeTrips.ts). */
export interface RouteTrip {
  id: string;
  taskId: string;
  startedAt: string;
  finishedAt: string | null;
  outcome: RouteOutcome | null;
  outcomeNote: string | null;
  distanceM: number;
  pointCount: number;
  mockedCount: number;
  minutes?: number;
  live?: boolean;
  points?: { lat: number; lng: number; recordedAt: string }[];
  stops?: { lat: number; lng: number; arrivedAt: string; leftAt: string; minutes: number }[];
  task?: { id: string; title: string };
}

export interface Task {
  id: string;
  /** Only sent to staff and the Partimer accepted for the task. */
  attachments?: TaskAttachment[];
  /** Records the route from Start task to Finish. */
  trackRoute?: boolean;
  title: string;
  description: string;
  category: string;
  /** Older servers omit it; treat missing as none. */
  questions?: TaskQuestion[];
  /** What the work is checked against before it is paid. */
  acceptanceCriteria?: string[];
  /** PER_UNIT: what one unit is, and the most one person may hand in. */
  unitLabel?: string | null;
  maxUnits?: number | null;
  tier: Tier;
  payModel: PayModel;
  rate?: number | null;
  budget?: number | null;
  startDate?: string | null;
  endDate?: string | null;
  locationType: LocationType;
  address?: string | null;
  lat?: number | null;
  lng?: number | null;
  geofenceRadius?: number;
  /** People, lead included, who may take it as a crew. 0 or absent = solo. */
  crewMax?: number;
  slots: number;
  status: TaskStatus;
  deadline?: string | null;
  createdById?: string;
  createdAt?: string;
  // augmented by GET /api/tasks
  filledCount?: number;
  applicantCount?: number;
  requiresIdentityVerified?: boolean;
  /** One-line summary for cards. Display only - it decides nothing. */
  requirementsSummary?: string | null;
  requirements?: TaskRequirements;
  /**
   * This worker, this task, decided by the server.
   *
   * The app must not recompute any part of this. It used to check the tier and
   * KYC status itself, which is how a card can end up promising work the server
   * then refuses - and being told you qualify and then turned away is worse
   * than being told the truth up front.
   */
  eligibility?: Eligibility | null;
  // present on GET /api/tasks/:id
  applications?: Application[];
}

export interface TaskRequirements {
  requiresIdentityVerified: boolean;
  skills: { id: string; name: string }[];
  credentialTypes: { id: string; name: string }[];
  version: number;
}

export type BlockerCode =
  | 'TIER'
  | 'IDENTITY'
  | 'SKILL'
  | 'CREDENTIAL_MISSING'
  | 'CREDENTIAL_PENDING'
  | 'CREDENTIAL_EXPIRED';

export interface Blocker {
  code: BlockerCode;
  ref: string | null;
  /** Already written for a worker to read. Show it as-is; never re-word it here. */
  message: string;
  /** Where to send them to fix it. null means there is nothing they can do. */
  fix: 'skills' | 'credentials' | 'kyc' | null;
}

export interface Eligibility {
  eligible: boolean;
  blockers: Blocker[];
  /** What they already meet. Shown as ticks - being blocked is not the whole story. */
  met: string[];
  checks: number;
}

export interface TaskEligibility {
  taskId: string;
  requirements: TaskRequirements;
  eligibility: Eligibility;
}

export interface Application {
  id: string;
  taskId: string;
  workerId: string;
  pitch?: string | null;
  status: AppStatus;
  reason?: string | null;
  paymentId?: string | null;
  createdAt?: string;
  // task summary joined by GET /api/me/applications (v3) / client-side for "My Tasks"
  task?: Pick<
    Task,
    | 'id'
    | 'title'
    | 'category'
    | 'tier'
    | 'payModel'
    | 'rate'
    | 'budget'
    | 'status'
    | 'address'
    | 'locationType'
    | 'startDate'
    | 'endDate'
    | 'slots'
    | 'filledCount'
  >;
}

export interface Payment {
  id: string;
  workerId: string;
  taskId: string;
  gross: number;
  whtRate: number;
  whtAmount: number;
  net: number;
  status: PaymentStatus;
  createdAt?: string;
  task?: Pick<Task, 'id' | 'title'>;
}

/** Derived wallet returned by GET /api/workers/:id. */
export interface Wallet {
  pending: number;
  available: number;
  withdrawn: number;
}

export interface WorkerDetail extends User {
  wallet?: Wallet;
  applications?: Application[];
  payments?: Payment[];
}

/** POST /api/me/profile/cv/read: what the AI read from the CV. Nothing is saved yet. */
export interface CvDraft {
  headline: string;
  bio: string;
  experience: { title: string; company: string; location: string; startDate: string; endDate: string; description: string }[];
  education: { institution: string; qualification: string; field: string; startYear: number | null; endYear: number | null }[];
  skills: string[];
}

export interface CvImportResult {
  added: { experience: number; education: number };
  skipped: { section: string; index: number; error: string }[];
  profile: TalentProfile;
}

export type OpportunityType = 'ALL' | 'TASKS' | 'HOURLY';

/** One row of GET /api/opportunities. */
export interface Opportunity {
  kind: 'TASK';
  type: 'TASKS' | 'HOURLY';
  id: string;
  title: string;
  subtitle: string;
  payModel?: PayModel;
  rate?: number | null;
  budget?: number | null;
  unitLabel?: string | null;
  remote: boolean;
  location?: string | null;
  closesAt?: string | null;
  createdAt: string;
  applied: boolean;
  /** Matches what I said I'm open to on my profile. */
  forYou: boolean;
}

export interface OpportunityFeed {
  openTo: string[];
  items: Opportunity[];
}


/** POST /api/auth/otp/request → body {phone}. `devCode` only in sim/dev. */
export interface OtpRequestResponse {
  sent: boolean;
  devCode?: string;
}

/** POST /api/auth/otp/verify → body {phone, code}. */
export interface VerifyOtpResponse {
  token: string;
  user: User;
  isNewUser: boolean;
}

/* ------------------------------------------------------------------ *
 * Multi-method auth (AUTH_FLOW §A2 / §B): email+password, Google, 2FA,
 * password reset. Shapes mirror the web-admin contract exactly.
 * ------------------------------------------------------------------ */

/** A full authenticated session: JWT + user record (+ isNewUser on register/Google). */
export interface AuthSuccess {
  token: string;
  user: User;
  isNewUser?: boolean;
}

/** POST /api/auth/login returns this when the account has 2FA enabled. */
export interface TwoFactorRequired {
  requires2fa: true;
  /** short-lived (~5-min) 2FA challenge JWT: NOT a full session token */
  challenge: string;
}

/** /api/auth/login may return a full session OR a 2FA challenge. */
export type LoginResponse = AuthSuccess | TwoFactorRequired;

/** Type guard: did login return a 2FA challenge instead of a session? */
export function isTwoFactorRequired(r: LoginResponse): r is TwoFactorRequired {
  return (r as TwoFactorRequired).requires2fa === true;
}

/** POST /api/auth/2fa/setup: pending secret + provisioning material. */
export interface TwoFactorSetup {
  otpauthUrl: string;
  qrDataUrl: string;
  secret: string;
}

/** POST /api/auth/2fa/enable | disable. */
export interface TwoFactorStatus {
  enabled: boolean;
}

/** POST /api/auth/password/forgot: never enumerates accounts. */
export interface PasswordForgotResponse {
  sent: true;
  /** 'code': a 6-digit code was emailed (Partimers, and unknown emails). 'link': a staff account; the email has an admin-console link. */
  method?: 'code' | 'link';
  /** only present in sim/dev mode */
  devToken?: string;
  devCode?: string;
}

/** POST /api/auth/password/reset. */
export interface PasswordResetResponse {
  ok: true;
}

/**
 * Wallet transaction row: GET /api/me/transactions (v3).
 * Earnings + withdrawals merged newest-first.
 */
export interface Transaction {
  id: string;
  kind: 'earning' | 'withdrawal';
  title: string;
  amount: number;
  status: PaymentStatus | WithdrawalStatus;
  createdAt: string;
}

/** Full payment detail: GET /api/me/payments/:id */
export interface PaymentDetail {
  id: string;
  gross: number;
  whtRate: number;
  whtAmount: number;
  net: number;
  status: PaymentStatus;
  createdAt: string;
  task: Pick<Task, 'id' | 'title'>;
}

/** Worker's own timesheet: GET /api/me/timesheets */
export interface Timesheet {
  id: string;
  taskId: string;
  periodStart: string;
  periodEnd: string;
  hours: number;
  units?: number | null;
  acceptedUnits?: number | null;
  note?: string | null;
  /** Why it was sent back, or the reviewer's note on approval. */
  reviewNote?: string | null;
  status: TimesheetStatus;
  createdAt: string;
  task: Pick<Task, 'id' | 'title'>;
}

/** ClockEvent persisted by POST /api/clock (v3). */
export interface ClockEvent {
  id: string;
  workerId: string;
  taskId: string;
  type: ClockType;
  lat?: number | null;
  lng?: number | null;
  withinFence: boolean;
  note?: string | null;
  createdAt: string;
}

/** Response of POST /api/clock: reflects latest event for the task. */
export interface ClockResult {
  event: ClockEvent;
  clockedIn: boolean;
  elapsedSeconds: number;
}

/** Response of GET /api/me/clock/:taskId: for resuming the active screen. */
export interface ClockState {
  clockedIn: boolean;
  lastEventAt?: string | null;
  elapsedSeconds: number;
}

/** Withdrawal created by POST /api/wallet/withdraw (v3). */
export interface Withdrawal {
  id: string;
  workerId: string;
  amount: number;
  bankMasked: string;
  status: WithdrawalStatus;
  createdAt: string;
}

/** Contract: GET /api/me/contracts (v3), joined with a task summary. */
export interface Contract {
  id: string;
  status: ContractStatus;
  signedAt?: string | null;
  signerName?: string | null;
  task?: Pick<Task, 'id' | 'title'>;
}

/** Individual rating record: GET /api/me/ratings */
export interface Rating {
  id: string;
  taskId: string;
  score: number; // 1–5
  note?: string | null;
  createdAt: string;
  task: Pick<Task, 'id' | 'title'>;
}

export type DisputeStatus = 'OPEN' | 'RESOLVED' | 'CLOSED';
export type DisputeEntityType = 'PAYMENT' | 'TIMESHEET';

/** Dispute raised by a worker against a payment or timesheet. */
export interface Dispute {
  id: string;
  entityType: DisputeEntityType;
  entityId: string;
  reason: string;
  status: DisputeStatus;
  resolution?: string | null;
  createdAt: string;
  /** Entity summary joined server-side. */
  entity?: { title: string; gross?: number; net?: number } | null;
}

/** One section of the rendered contract document. */
export interface ContractSection {
  heading: string;
  body: string;
}

/** Full contract detail: GET /api/me/contracts/:id */
export interface ContractDetail {
  id: string;
  status: ContractStatus;
  signedAt?: string | null;
  signerName?: string | null;
  createdAt: string;
  task: Pick<Task, 'id' | 'title' | 'category' | 'tier'>;
  sections: ContractSection[];
}

/**
 * One entry in the worker's notification inbox: GET /api/me/notifications
 *
 * The inbox is the DURABLE record of everything the platform tells a worker.
 * Push is best-effort on top of it and silently fails for anyone who declined
 * the permission, so this - not the push - is what a worker can rely on.
 */
export interface Notification {
  id: string;
  title: string;
  body: string;
  /** Deep-link payload, e.g. `{ screen: 'wallet' }`. Null if none was sent. */
  data: { screen?: string } | null;
  read: boolean;
  readAt?: string | null;
  createdAt: string;
}

/** GET /api/me/notifications */
export interface NotificationPage {
  items: Notification[];
  unreadCount: number;
}

// ── Talent profile: skills and credentials ───────────────────────────────────

export interface Skill {
  id: string;
  name: string;
  slug: string;
  group: string;
  active: boolean;
}

/** One of the worker's declared skills, joined with its catalogue entry. */
export interface MySkill {
  skillId: string;
  slug: string;
  name: string;
  group: string;
  years: number | null;
  /** Retired from the catalogue but kept on this worker's profile. */
  retired: boolean;
}

export interface CredentialType {
  id: string;
  name: string;
  slug: string;
  reviewMode: 'ADMIN_REVIEW' | 'SELF_DECLARED';
  issuerMode: 'THIRD_PARTY' | 'AFRIZONE';
  requiresExpiry: boolean;
  requiresReference: boolean;
  requiresFile: boolean;
  issuerHint: string | null;
  active: boolean;
}

/**
 * `state` is what to show; `status` is only what happens to be stored.
 *
 * They differ in two cases the server derives against the clock rather than
 * storing: a verified credential past its expiry is EXPIRED, and a
 * self-declared one is SELF_DECLARED rather than pretending to await a review
 * that will never happen. Always render `state`.
 */
export type CredentialState =
  | 'PENDING'
  | 'VERIFIED'
  | 'EXPIRED'
  | 'REJECTED'
  | 'REVOKED'
  | 'SELF_DECLARED';

export interface Credential {
  id: string;
  title: string;
  issuer: string | null;
  referenceNumber: string | null;
  issuedAt: string | null;
  expiresAt: string | null;
  documentId: string | null;
  status: string;
  state: CredentialState;
  /** Whether Afrizone can currently rely on it. */
  valid: boolean;
  expiringSoon: boolean;
  rejectionReason: string | null;
  reviewedAt: string | null;
  createdAt: string;
  credentialType: CredentialType;
}

export interface CredentialInput {
  credentialTypeId: string;
  title?: string;
  issuer?: string;
  referenceNumber?: string;
  issuedAt?: string | null;
  expiresAt?: string | null;
  documentId?: string | null;
}

/** A step of a job that needs a photo (server: services/evidence.ts). */
export type EvidenceStage = 'CLOCK_IN' | 'CLOCK_OUT' | 'WORK';

/** One proof-of-work photo, as the server checked it on arrival. */
export interface Evidence {
  id: string;
  taskId: string;
  stage: EvidenceStage;
  stageLabel: string;
  /** Behind auth: fetch with the session token, never as a bare URL. */
  url: string;
  capturedAt: string | null;
  receivedAt: string;
  /** Already formatted: "40 m". Null when there was no site to measure from. */
  distance: string | null;
  /** Sentences, one per check that failed. Empty means every check passed. */
  flags: string[];
  flagged: boolean;
}

export interface EvidenceRequirement {
  stage: EvidenceStage;
  label: string;
  count: number;
  have: number;
  /** Whether this step also needs the other side of the handover to sign. */
  signature: boolean;
  /** Who signs, in words: "The customer". Null when no signature is needed. */
  signer: string | null;
  signed: boolean;
}

/** A signature taken on this phone at a handover, as the server checked it. */
export interface Signature {
  id: string;
  taskId: string;
  stage: EvidenceStage;
  signerName: string;
  /** SVG path data in a `width` x `height` box. */
  path: string;
  width: number;
  height: number;
  distance: string | null;
  flags: string[];
  flagged: boolean;
}

export interface EvidenceList {
  requirements: EvidenceRequirement[];
  evidence: Evidence[];
  signatures: Signature[];
}

/** Not a Tier: earned, never granted, and display only. */
export type StandingLevel = 'NEW' | 'BRONZE' | 'SILVER' | 'GOLD';

export interface Standing {
  level: StandingLevel;
  label: string;
  next: { level: StandingLevel; label: string; needs: string[] } | null;
  badges: { key: string; label: string }[];
}

/** GET /api/me/crew-invites (server services/crew.ts). */
export interface CrewInvite {
  id: string;
  status: 'INVITED' | 'ACCEPTED' | 'DECLINED';
  share: number;
  createdAt: string;
  lead: { name: string };
  task: {
    id: string;
    title: string;
    budget: number | null;
    startDate: string;
    endDate: string;
    address: string | null;
  };
}

export interface CrewProposal {
  leadShare: number;
  members: { phone: string; share: number }[];
}

/** GET /api/me/referral (server services/referrals.ts). */
export interface ReferralSummary {
  code: string;
  /** What a referral pays the referrer right now, in naira. 0 = off. */
  rewards: { taskerReward: number };
  /** Net of WHT, already in the wallet. */
  earned: number;
  referrals: {
    id: string;
    kind: 'TASKER';
    name: string;
    status: 'PENDING' | 'EARNED' | 'VOID';
    net: number | null;
    createdAt: string;
  }[];
  referredBy: { name: string } | null;
}

/* ── Talent Profile (server: services/talentProfile.ts) ─────────────────── */

export type OpenTo = 'TASKS' | 'HOURLY' | 'CONTRACT' | 'FULL_TIME';
export type ProfileVisibility = 'PRIVATE' | 'LINK';

export interface ProfileFile {
  id: string;
  name: string;
  url: string;
}

export interface WorkExperience {
  id: string;
  title: string;
  company: string;
  location: string | null;
  startDate: string;
  endDate: string | null;
  description: string | null;
}

export interface EducationEntry {
  id: string;
  institution: string;
  qualification: string;
  field: string | null;
  startYear: number | null;
  endYear: number | null;
}

export interface PortfolioEntry {
  id: string;
  title: string;
  description: string | null;
  url: string | null;
  file: ProfileFile | null;
}

export interface TalentProfile {
  id?: string;
  name: string;
  headline: string | null;
  bio: string | null;
  location: string | null;
  openTo: OpenTo[];
  memberSince: string;
  identityVerified: boolean;
  visibility?: ProfileVisibility;
  slug?: string | null;
  cv?: ProfileFile | null;
  /** Computed from released payments: cannot be typed in. */
  workRecord: {
    paidTasks: number;
    byCategory: { category: string; count: number }[];
    rating: number | null;
    ratingsCount: number;
  };
  experience: WorkExperience[];
  education: EducationEntry[];
  portfolio: PortfolioEntry[];
  skills: { name: string; group: string | null; years: number | null }[];
  credentials: {
    id: string;
    title: string;
    type: string;
    issuer: string | null;
    issuedAt: string | null;
    expiresAt: string | null;
    verified: boolean;
  }[];
}

export type ProfileSection = 'experience' | 'education' | 'portfolio';

/* ===== Sign-up and account checks (server: routes/verifyContact.ts) ===== */
export interface RegisterResult {
  verifyEmail: true;
  email: string;
  isNewUser: boolean;
  referral?: { referredBy: string } | { error: string } | null;
  /** Dev builds only. */
  devCode?: string;
}

export type CheckState = 'verified' | 'in_review' | 'added' | 'not_verified' | 'needs_fix';

export interface VerificationItem {
  key: 'email' | 'phone' | 'nin' | 'id' | 'selfie' | 'cv' | 'student';
  label: string;
  detail: string;
  state: CheckState;
}

export interface VerificationChecklist {
  review: 'NOT_STARTED' | 'IN_REVIEW' | 'VERIFIED' | 'NEEDS_FIX';
  note: string | null;
  items: VerificationItem[];
  allVerified: boolean;
  /** Everything is in and nothing is waiting on staff: show Send for checking. */
  canSubmit: boolean;
  doneCount: number;
}

/* ===== Task chat (server: services/taskChat.ts) ===== */
export type TaskChatState = 'open' | 'readonly' | 'gone';

export interface TaskChatMessage {
  id: string;
  fromStaff: boolean;
  kind: 'TEXT' | 'QUICK' | 'PHOTO' | 'ANNOUNCE';
  body: string;
  quickKey: string | null;
  urgent: boolean;
  /** Behind auth: send the bearer token with the image request. */
  photoUrl: string | null;
  /** "AZM team · Grace" on staff messages. */
  senderName: string | null;
  createdAt: string;
}

export interface TaskChatQuickReply {
  key: string;
  label: string;
  urgent?: boolean;
}

export interface TaskChat {
  state: TaskChatState;
  messages?: TaskChatMessage[];
  unread: number;
  quickReplies: TaskChatQuickReply[];
  /** When a read-only chat disappears from the app. */
  readOnlyUntil: string | null;
}
