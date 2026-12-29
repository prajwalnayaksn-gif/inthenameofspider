import { DEFAULT_PACKAGE_PRICING } from '../data/khelvexaData';
import {
  AdminUserSummary,
  AthleteProfile,
  AuditLogEntry,
  CommunityPost,
  ContactRequestItem,
  EventRegistrationRecord,
  NotificationItem,
  PackagePricingConfig,
  PaymentRecordItem,
  SafetyBlockItem,
  SafetyReportItem,
  SportsEvent,
  ThemeMode,
  UserRole,
  VerificationQueueItem,
} from '../types/khelvexa';

export const FIRESTORE_COLLECTIONS = {
  users: 'users',
  athletes: 'athletes',
  athleteProfiles: 'athleteProfiles',
  scoutProfiles: 'scoutProfiles',
  organiserProfiles: 'organiserProfiles',
  achievements: 'achievements',
  performanceLogs: 'performanceLogs',
  trainingLogs: 'trainingLogs',
  events: 'events',
  eventRegistrations: 'eventRegistrations',
  posts: 'posts',
  comments: 'comments',
  notifications: 'notifications',
  verifications: 'verifications',
  verificationRequests: 'verificationRequests',
  zeroStorageVerificationRequests: 'verification_requests',
  contactRequests: 'contactRequests',
  safetyReports: 'safetyReports',
  reports: 'reports',
  safetyBlocks: 'safetyBlocks',
  packages: 'packages',
  payments: 'payments',
  auditLogs: 'auditLogs',
} as const;

export interface KhelvexaAppState {
  theme: ThemeMode;
  role: UserRole;
  isAuthenticated: boolean;
  activeAthleteId: string;
  athletes: AthleteProfile[];
  posts: CommunityPost[];
  events: SportsEvent[];
  savedEventIds: string[];
  eventRegistrations: EventRegistrationRecord[];
  notifications: NotificationItem[];
  verificationQueue: VerificationQueueItem[];
  shortlistedIds: string[];
  contactRequests: ContactRequestItem[];
  safetyReports: SafetyReportItem[];
  safetyBlocks: SafetyBlockItem[];
  payments: PaymentRecordItem[];
  packagePricing: PackagePricingConfig;
  adminUsers: AdminUserSummary[];
  auditLogs: AuditLogEntry[];
}

const STORAGE_KEY = 'khelvexa_platform_state_v4';
const LEGACY_STORAGE_KEY = 'khelvexa_platform_state_v3';

export const DEFAULT_APP_STATE: KhelvexaAppState = {
  theme: 'dark',
  role: 'athlete',
  isAuthenticated: false,
  activeAthleteId: '',
  athletes: [],
  posts: [],
  events: [],
  savedEventIds: [],
  eventRegistrations: [],
  notifications: [],
  verificationQueue: [],
  shortlistedIds: [],
  contactRequests: [],
  safetyReports: [],
  safetyBlocks: [],
  payments: [],
  packagePricing: DEFAULT_PACKAGE_PRICING,
  adminUsers: [],
  auditLogs: [],
};

export function loadKhelvexaState(): KhelvexaAppState {
  try {
    // Clear legacy cached demo state from previous versions
    localStorage.removeItem(LEGACY_STORAGE_KEY);
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_APP_STATE;
    const parsed = JSON.parse(raw) as Partial<KhelvexaAppState>;

    return {
      ...DEFAULT_APP_STATE,
      theme: parsed.theme ?? 'dark',
      role: parsed.role ?? 'athlete',
      shortlistedIds: Array.isArray(parsed.shortlistedIds) ? parsed.shortlistedIds : [],
      packagePricing: parsed.packagePricing ?? DEFAULT_PACKAGE_PRICING,
      // Always hydrate entities from live Firestore — never fall back to seeded mock arrays
      athletes: [],
      posts: [],
      events: [],
      savedEventIds: [],
      eventRegistrations: [],
      notifications: [],
      verificationQueue: [],
      contactRequests: [],
      safetyReports: [],
      safetyBlocks: [],
      payments: [],
      adminUsers: [],
      auditLogs: [],
    };
  } catch {
    return DEFAULT_APP_STATE;
  }
}

export function saveKhelvexaState(state: KhelvexaAppState): void {
  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        theme: state.theme,
        role: state.role,
        shortlistedIds: state.shortlistedIds,
        packagePricing: state.packagePricing,
      })
    );
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function clearKhelvexaLocalCache(): void {
  try {
    localStorage.removeItem(STORAGE_KEY);
    localStorage.removeItem(LEGACY_STORAGE_KEY);
  } catch {
    // Ignore storage restriction errors
  }
}
