export type AppRoute =
  | 'home'
  | 'discover'
  | 'events'
  | 'community'
  | 'how-it-works'
  | 'about'
  | 'dashboard';

export type UserRole = 'athlete' | 'scout' | 'organiser' | 'admin';

export const BLOCKED_EMAIL_DOMAINS = new Set([
  'mil.com',
  'gmil.com',
  'gnail.com',
  'yaho.com',
  'outlok.com',
  'example.com',
]);

export function validateEmailDomain(email: string): { valid: boolean; error?: string } {
  const cleaned = email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleaned)) {
    return { valid: false, error: 'Please enter a valid email address.' };
  }
  const domain = cleaned.split('@')[1] || '';
  if (BLOCKED_EMAIL_DOMAINS.has(domain)) {
    return {
      valid: false,
      error: `Email domain "${domain}" looks like a typo or placeholder. Please enter a real email address (for example @gmail.com).`,
    };
  }
  return { valid: true };
}

export function toStringArray(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value
      .map((item) => (typeof item === 'string' ? item.trim() : String(item || '').trim()))
      .filter(Boolean);
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed) return [];
    if (trimmed.startsWith('[')) {
      try {
        const parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed)) {
          return parsed
            .map((item) => (typeof item === 'string' ? item.trim() : String(item || '').trim()))
            .filter(Boolean);
        }
      } catch {
        // fall through to comma split
      }
    }
    return trimmed
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean);
  }
  return [];
}

export const SUPPORTED_SPORTS = [
  '100m Sprint',
  '200m Sprint',
  '400m Sprint',
  '800m Middle-Distance',
  '1500m Middle-Distance',
  'Long-Distance Running',
  'Hurdles',
  '4×100m Relay',
  '4×400m Relay',
  'Other Relay Formats',
  'Long Jump',
  'High Jump',
  'Triple Jump',
  'Pole Vault',
  'Shot Put',
  'Discus Throw',
  'Javelin Throw',
  'Hammer Throw',
  'Race Walking',
  'Cross-Country Running',
] as const;

export type SupportedSport = (typeof SUPPORTED_SPORTS)[number];

export const ATHLETICS_DISCIPLINE_GROUPS: Array<{
  group: string;
  items: SupportedSport[];
}> = [
  {
    group: 'Sprint Events',
    items: ['100m Sprint', '200m Sprint', '400m Sprint'],
  },
  {
    group: 'Middle & Long Distance',
    items: [
      '800m Middle-Distance',
      '1500m Middle-Distance',
      'Long-Distance Running',
      'Race Walking',
      'Cross-Country Running',
    ],
  },
  {
    group: 'Hurdles & Relays',
    items: ['Hurdles', '4×100m Relay', '4×400m Relay', 'Other Relay Formats'],
  },
  {
    group: 'Jumping Events',
    items: ['Long Jump', 'High Jump', 'Triple Jump', 'Pole Vault'],
  },
  {
    group: 'Throwing Events',
    items: ['Shot Put', 'Discus Throw', 'Javelin Throw', 'Hammer Throw'],
  },
];

export const EVENT_FORMAT_CATEGORIES = [
  'Athletics Competitions',
  'Relay Competitions',
  'Track and Field Championships',
  'Athletics Trials',
  'Long Jump and High Jump Competitions',
  'Athletics Talent Identification Events',
  'Athletics Training Camps',
] as const;

export type EventFormatCategory = (typeof EVENT_FORMAT_CATEGORIES)[number];

export type AgeGroup = 'U-16' | 'U-19' | 'U-23' | 'Senior';
export type AthleteGender = 'Male' | 'Female' | 'Prefer not to say';
export type AthleteAuthMethod = 'google' | 'email_password';
export type EventGenderEligibility = 'All' | 'Male' | 'Female';
export type EventFormatMode = 'individual' | 'team';
export type ThemeMode = 'light' | 'dark' | 'system';
export type AthletePrivacyTier = 'Verified Scouts Only' | 'Public Athlete ID' | 'Private';
export type ScoutVerificationPath = 'independent' | 'organisation';

export type AccountVerificationStatus =
  | 'ACTIVE'
  | 'PENDING_VERIFICATION'
  | 'UNDER_REVIEW'
  | 'ADDITIONAL_INFO_REQUIRED'
  | 'APPROVED'
  | 'REJECTED'
  | 'SUSPENDED';

export type EventPackageTier = 'basic' | 'featured' | 'sponsored';

export interface PerformancePoint {
  id: string;
  label: string;
  date: string;
  value: number;
  unit: string;
  eventNote: string;
}

export interface TrainingSessionLog {
  id: string;
  sessionTitle: string;
  focusArea: string;
  durationMinutes: number;
  intensity: 'Recovery' | 'Moderate' | 'High' | 'Peak Trial';
  date: string;
  notes?: string;
}

export interface Achievement {
  id: string;
  title: string;
  sport: SupportedSport;
  level: 'District' | 'State' | 'National' | 'International';
  medal: 'Gold' | 'Silver' | 'Bronze' | 'Finalist' | 'MVP';
  date: string;
  venue: string;
  verification: 'AI-Verified' | 'Federation Official' | 'Pending Review';
  certificateCode: string;
  aiConfidence: number;
  certificateAttachmentRef?: string;
}

export interface AthleteCompetitionRecord {
  id: string;
  competitionName: string;
  discipline: SupportedSport;
  venue: string;
  date: string;
  result: string;
  standing: string;
}

export interface AthletePerformanceVideo {
  id: string;
  title: string;
  discipline: SupportedSport;
  videoUrl: string;
  recordedAt: string;
  notes?: string;
}

export interface AthleteProfile {
  id: string;
  name: string;
  sport: SupportedSport;
  discipline: string;
  playingPosition?: string;
  disciplines?: string[];
  gender?: AthleteGender;
  email?: string;
  emailVerified?: boolean;
  phoneVerified?: boolean;
  authMethod?: AthleteAuthMethod;
  registrationDate?: string;
  city: string;
  state: string;
  age: number;
  ageGroup: AgeGroup;
  dateOfBirth?: string;
  isMinor: boolean;
  guardianConsentApproved: boolean;
  privacyTier: AthletePrivacyTier;
  avatarUrl: string;
  coverType?: 'track' | 'sprinter' | 'field' | 'graphic';
  profileCompleteness: number;
  performanceGrowth: string;
  personalBest: string;
  achievementsCount: number;
  eventsParticipated: number;
  certificatesCount: number;
  verified: boolean;
  bio: string;
  club: string;
  clubId?: string;
  clubAffiliation?: string;
  availability: 'Open for Trials' | 'In Season' | 'National Camp';
  restrictedDiscovery?: boolean;
  performanceHistory: PerformancePoint[];
  trainingLogs: TrainingSessionLog[];
  achievements: Achievement[];
  competitionHistory?: AthleteCompetitionRecord[];
  performanceVideos?: AthletePerformanceVideo[];
}

export interface SportDisciplineItem {
  id: string;
  name: string;
  category: 'Track' | 'Jumps' | 'Throws' | 'Relays' | 'Road & Cross-Country' | 'Recognition';
  description: string;
  unitHint?: string;
  isActive: boolean;
  isPredefined: boolean;
  createdByUid?: string;
  createdAt: string;
}

export interface AthleteDisciplineTag {
  id: string;
  athleteUid: string;
  athleteName: string;
  disciplineId: string;
  disciplineName: string;
  sport: SupportedSport;
  tagLabel: string;
  rationale: string;
  status: 'ACTIVE' | 'REVOKED';
  assignedByUid: string;
  assignedByName: string;
  assignedAt: string;
  updatedAt?: string;
  revokeReason?: string;
}

export interface AthletePerformanceRecord {
  id: string;
  athleteUid: string;
  athleteName: string;
  sport: SupportedSport;
  disciplineName: string;
  metricName: string;
  metricValue: string;
  unit: string;
  eventOrMatchName: string;
  eventId?: string;
  matchId?: string;
  achievementDate: string;
  notes?: string;
  status: 'PUBLISHED' | 'REVOKED';
  verifiedByUid: string;
  verifiedByName: string;
  createdAt: string;
  updatedAt?: string;
}

export interface ClubProfile {
  id: string;
  ownerUid: string;
  clubName: string;
  sportFocus: SupportedSport;
  city: string;
  state: string;
  registrationCode: string;
  contactEmail?: string;
  contactPhone?: string;
  description: string;
  verificationStatus: AccountVerificationStatus;
  verifiedBadge: boolean;
  affiliatedAthleteIds: string[];
  createdAt: string;
  updatedAt?: string;
}

export interface TeamRecord {
  id: string;
  eventId: string;
  eventTitle: string;
  teamName: string;
  sport: SupportedSport;
  clubName?: string;
  memberUids: string[];
  memberNames: string[];
  createdByUid: string;
  createdAt: string;
}

export interface MatchFixture {
  id: string;
  eventId: string;
  eventTitle: string;
  title: string;
  sport: SupportedSport;
  eventFormat: EventFormatMode;
  roundLabel: string;
  scheduledDate: string;
  scheduledTime: string;
  venue: string;
  participantUids: string[];
  participantNames: string[];
  teamIds?: string[];
  teamNames?: string[];
  status: 'SCHEDULED' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED';
  notes?: string;
  createdByUid: string;
  createdAt: string;
  updatedAt?: string;
}

export interface MatchResultRecord {
  id: string;
  matchId: string;
  matchTitle: string;
  eventId: string;
  eventTitle: string;
  sport: SupportedSport;
  eventFormat: EventFormatMode;
  entries: Array<{
    participantId: string;
    participantName: string;
    rank: number;
    scoreOrMark: string;
    unit?: string;
    note?: string;
  }>;
  summary: string;
  publishedByUid: string;
  publishedByName: string;
  publishedAt: string;
}

export interface ScoutNoteItem {
  id: string;
  scoutUid: string;
  athleteUid: string;
  athleteName: string;
  note: string;
  rating?: number;
  updatedAt: string;
}

export interface PostComment {
  id: string;
  authorUid?: string;
  authorName: string;
  authorRole: string;
  text: string;
  createdAt: string;
}

export interface CommunityPost {
  id: string;
  authorId: string;
  authorName: string;
  authorRole: UserRole;
  authorSport: SupportedSport;
  authorCity: string;
  authorAvatar: string;
  authorVerified: boolean;
  postType:
    | 'Training Log'
    | 'Milestone'
    | 'Trial Update'
    | 'Achievement Share'
    | 'Event Participation'
    | 'Photo Update'
    | 'Training Video';
  content: string;
  metricHighlight?: string;
  mediaType?: 'none' | 'image' | 'video';
  imageUrl?: string;
  videoUrl?: string;
  linkedAchievementTitle?: string;
  linkedEventTitle?: string;
  createdAt: string;
  likes: number;
  sharesCount: number;
  likedByMe?: boolean;
  bookmarked?: boolean;
  moderationStatus?: 'ACTIVE' | 'HIDDEN_BY_ADMIN' | 'UNDER_REVIEW';
  comments: PostComment[];
}

export interface SportsEvent {
  id: string;
  organiserUid?: string;
  organiserName: string;
  organiserRole?: UserRole;
  title: string;
  sport: SupportedSport;
  discipline?: string;
  eventType?: EventFormatCategory;
  eventFormat?: EventFormatMode;
  level: 'District' | 'State' | 'National' | 'Combine';
  ageGroup?: AgeGroup | 'All Categories';
  minAge?: number;
  maxAge?: number;
  genderEligibility?: EventGenderEligibility;
  rules?: string;
  isPublished?: boolean;
  dateRange: string;
  startTime?: string;
  registrationDeadline?: string;
  location: string;
  state: string;
  entryFee: string;
  isPaid?: boolean;
  eligibility?: string;
  totalSpots: number;
  spotsLeft: number;
  imageUrl?: string;
  externalRegistrationUrl?: string;
  useBuiltInRegistration?: boolean;
  packageTier: EventPackageTier;
  packagePriceInr: number;
  paymentStatus: 'NOT_REQUIRED' | 'PENDING_PAYMENT' | 'PAID_VERIFIED' | 'FAILED';
  moderationStatus: 'PENDING_APPROVAL' | 'APPROVED' | 'REJECTED' | 'CHANGES_REQUESTED';
  isFeatured: boolean;
  isSponsored: boolean;
  razorpayOrderId?: string;
  razorpayPaymentId?: string;
  viewsCount?: number;
  registered?: boolean;
  verifiedEvent: boolean;
  description: string;
}

export interface EventRegistrationRecord {
  id: string;
  eventId: string;
  eventTitle: string;
  athleteUid: string;
  organiserUid: string;
  athleteName: string;
  sport: SupportedSport;
  city: string;
  status: 'Confirmed' | 'Shortlisted' | 'Checked In' | 'Rejected' | 'Withdrawn';
  createdAt: string;
}

export interface ContactRequestItem {
  id: string;
  scoutUid: string;
  scoutName: string;
  scoutOrganisation?: string;
  athleteUid: string;
  athleteName: string;
  sport: SupportedSport;
  purpose: 'Trial Invitation' | 'Academy Evaluation' | 'Scholarship Discussion';
  message: string;
  athleteIsMinor: boolean;
  guardianConsentConfirmed: boolean;
  guardianName?: string;
  status: 'PENDING_ATHLETE_CONSENT' | 'ACCEPTED' | 'REJECTED' | 'BLOCKED';
  createdAt: string;
}

export interface NotificationItem {
  id: string;
  recipientUid?: string;
  actorUid?: string;
  relatedId?: string;
  title: string;
  description: string;
  timeAgo: string;
  read: boolean;
  targetRoute: AppRoute;
  category:
    | 'achievement'
    | 'scout'
    | 'event'
    | 'system'
    | 'recognition'
    | 'match'
    | 'result';
}

export interface ScoutDocumentAttachment {
  fileName: string;
  mimeType: string;
  base64Data: string;
  sizeBytes?: number;
  previewDataUrl?: string;
}

export interface ScoutAiVerificationReport {
  modelUsed: string;
  analyzedAt: string;
  verificationPath: ScoutVerificationPath;
  recommendation: 'READY_FOR_ADMIN_CHECK' | 'NEEDS_MORE_INFO' | 'FLAGGED_FOR_ADMIN_REVIEW';
  riskLevel: 'LOW' | 'MEDIUM' | 'HIGH';
  readinessScore: number;
  documentReadable: boolean;
  readabilityAssessment: string;
  extractedDetails: {
    documentTypeDetected: string;
    holderNameExtracted: string;
    referenceIdentifier: string;
    issuingBodyOrOrganisation: string;
    sportDomainDetected: string;
  };
  consistencyChecks: Array<{
    field: string;
    status: 'MATCH' | 'PARTIAL' | 'MISMATCH' | 'MISSING';
    note: string;
  }>;
  missingInformation: string[];
  suspiciousFlags: string[];
  externalAuthorityCheckNote: string;
  professionalEvidenceAssessment: string;
  adminGuidanceSummary: string;
  requiresAdminApproval: boolean;
  autoApproveAllowed: boolean;
  authenticityDisclaimer: string;
}

export interface VerificationQueueItem {
  id: string;
  sourceCollection?: 'verification_requests' | 'verificationRequests' | 'verifications';
  subjectUid?: string;
  subjectRole: 'athlete' | 'scout' | 'organiser';
  applicantRole?: 'athlete' | 'scout';
  athleteName: string;
  applicantEmail?: string;
  applicantPhone?: string;
  applicantPhotoUrl?: string;
  designation?: string;
  verificationPath?: ScoutVerificationPath;
  sport: SupportedSport;
  scoutingExpertise?: string[];
  achievements?: string[];
  certifications?: string[];
  geographicalCoverage?: string | string[];
  claimTitle: string;
  submittedAt: string;
  documentHash: string;
  authorisationLetterRef?: string;
  supportingCredentials?: string;
  organisationName?: string;
  experienceSummary?: string;
  professionalEvidence?: string;
  documentUrl?: string;
  privateDocumentDataUrl?: string;
  documentAttachmentName?: string;
  documentMimeType?: string;
  aiMatchScore: number;
  aiReport?: ScoutAiVerificationReport;
  extractedDetails?: Record<string, unknown>;
  consistencyChecks?: Array<{ field: string; status: 'MATCH' | 'PARTIAL' | 'MISMATCH' | 'MISSING'; note: string }>;
  suspiciousFlags?: string[];
  zeroStorageConfirmed?: boolean;
  reconsiderationNote?: string;
  additionalDocsNote?: string;
  adminDecisionNote?: string;
  reviewedByUid?: string;
  reviewedByEmail?: string;
  status:
    | 'READY_FOR_ADMIN_CHECK'
    | 'FLAGGED_FOR_ADMIN_REVIEW'
    | 'pending'
    | 'Pending Review'
    | 'Under Review'
    | 'Additional Information Required'
    | 'Approved'
    | 'Rejected'
    | 'Suspended'
    | 'Needs Info'
    | 'Flagged';
}

export interface SafetyReportItem {
  id: string;
  reporterUid: string;
  targetType: 'post' | 'user' | 'event';
  targetId: string;
  targetLabel: string;
  reason: string;
  details?: string;
  status: 'OPEN' | 'RESOLVED' | 'DISMISSED';
  createdAt: string;
}

export interface SafetyBlockItem {
  id: string;
  blockerUid: string;
  blockedUid: string;
  blockedName: string;
  reason?: string;
  createdAt: string;
}

export interface PackagePricingConfig {
  basicPriceInr: number;
  featuredPriceInr: number;
  sponsoredPriceInr: number;
  updatedAt?: string;
}

export interface PaymentRecordItem {
  id: string;
  organiserUid: string;
  organiserName: string;
  eventId: string;
  eventTitle: string;
  packageTier: EventPackageTier;
  amountInr: number;
  currency: 'INR';
  razorpayOrderId: string;
  razorpayPaymentId: string;
  serverVerificationSignature: string;
  status: 'VERIFIED' | 'PENDING_ADMIN_REVIEW' | 'REFUNDED';
  createdAt: string;
}

export interface AdminUserSummary {
  uid: string;
  displayName: string;
  email?: string;
  phone?: string;
  role: UserRole;
  verificationStatus: AccountVerificationStatus;
  canPublishPaidEvents: boolean;
  sport?: string;
  city?: string;
  state?: string;
  gender?: AthleteGender;
  age?: number;
  dateOfBirth?: string;
  isMinor?: boolean;
  phoneVerified?: boolean;
  emailVerified?: boolean;
  organisationName?: string;
  designation?: string;
}

export interface AuditLogEntry {
  id: string;
  actorUid: string;
  actorEmail?: string;
  actorRole: UserRole;
  action: string;
  targetType:
    | 'verification'
    | 'user'
    | 'event'
    | 'post'
    | 'settings'
    | 'security'
    | 'recognition'
    | 'match'
    | 'club';
  targetId: string;
  summary: string;
  createdAt: string;
}

export interface UserSettingsPreferences {
  theme: ThemeMode;
  language: 'English (India)' | 'Hindi' | 'Kannada' | 'Tamil' | 'Marathi';
  accessibility: {
    reducedMotion: boolean;
    highContrast: boolean;
    fontScale: 'standard' | 'large';
  };
  privacy: {
    profileVisibility: AthletePrivacyTier;
    publicAthleteProfile: boolean;
    contactRequestPermission: 'verified_scouts_only' | 'everyone_verified' | 'nobody';
    dataSharingAnalytics: boolean;
  };
  notifications: {
    emailNotifications: boolean;
    inAppNotifications: boolean;
    eventUpdates: boolean;
    communityActivity: boolean;
    verificationUpdates: boolean;
  };
  sessionsInvalidatedAfter?: string;
  deletionRequestedAt?: string;
  deletionReason?: string;
}

export interface AuthenticatedSession {
  uid: string;
  email: string;
  emailVerified: boolean;
  phoneVerified?: boolean;
  authMethod?: AthleteAuthMethod;
  registrationDate?: string;
  displayName: string;
  role: UserRole;
  verificationStatus: AccountVerificationStatus;
  canPublishPaidEvents: boolean;
  sport?: SupportedSport;
  playingPosition?: string;
  disciplines?: string[];
  gender?: AthleteGender;
  city?: string;
  state?: string;
  phone?: string;
  dateOfBirth?: string;
  calculatedAge?: number;
  athleteCategory?: string;
  ageGroup?: AgeGroup;
  isMinor?: boolean;
  guardianConsentVerified?: boolean;
  guardianName?: string;
  guardianContact?: string;
  photoUrl?: string;
  bio?: string;
  clubAffiliation?: string;
  privacyTier?: AthletePrivacyTier;
  organisationName?: string;
  organiserCategory?: string;
  experienceSummary?: string;
  designation?: string;
  verificationPath?: ScoutVerificationPath;
  scoutingExpertise?: string[];
  achievements?: string[];
  certifications?: string[];
  geographicalCoverage?: string | string[];
  verified?: boolean;
  authorisationLetterRef?: string;
  supportingCredentials?: string;
  adminDecisionNote?: string;
  serverVerifiedAt?: string;
}

export interface AthleteRegistrationInput {
  fullName: string;
  email: string;
  phone: string;
  password?: string;
  authMethod?: AthleteAuthMethod;
  dateOfBirth: string;
  gender: AthleteGender;
  state: string;
  district?: string;
  city: string;
  sport: SupportedSport;
  playingPosition: string;
  athleteCategory?: string;
  club?: string;
  personalBest?: string;
  bio?: string;
  photoUrl?: string;
}

export interface ScoutRegistrationInput {
  fullName: string;
  email: string;
  phone: string;
  password: string;
  location: string;
  sportSpecialisation: SupportedSport;
  scoutingExpertise?: string[];
  achievements?: string[];
  certifications?: string[];
  verificationPath: ScoutVerificationPath;
  designation?: string;
  geographicalCoverage?: string | string[];
  experienceSummary: string;
  organisationName?: string;
  identityDocRef: string;
  authorisationLetterRef?: string;
  supportingCredentials?: string;
  professionalEvidence: string;
  applicantPhotoUrl?: string;
  documentAttachment?: ScoutDocumentAttachment;
  zeroStorageReport?: {
    status: 'READY_FOR_ADMIN_CHECK' | 'FLAGGED_FOR_ADMIN_REVIEW';
    applicantRole: 'athlete' | 'scout';
    extractedDetails: Record<string, unknown>;
    consistencyChecks: Array<{ field: string; status: 'MATCH' | 'PARTIAL' | 'MISMATCH' | 'MISSING'; note: string }>;
    suspiciousFlags: string[];
  };
}

export interface OrganiserRegistrationInput {
  fullName: string;
  email: string;
  phone: string;
  password: string;
  organisationName?: string;
  organiserCategory: string;
  location: string;
  identityDocRef: string;
  organisationProof?: string;
  experienceSummary: string;
}
