import {
  browserLocalPersistence,
  browserSessionPersistence,
  createUserWithEmailAndPassword,
  deleteUser,
  EmailAuthProvider,
  linkWithCredential,
  multiFactor,
  reauthenticateWithCredential,
  reload,
  sendEmailVerification,
  sendPasswordResetEmail,
  setPersistence,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updatePassword,
  updateProfile,
  User,
  verifyBeforeUpdateEmail,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import {
  AccountVerificationStatus,
  AdminUserSummary,
  AgeGroup,
  AthleteAuthMethod,
  AthleteGender,
  AthletePrivacyTier,
  AthleteRegistrationInput,
  AuthenticatedSession,
  OrganiserRegistrationInput,
  ScoutAiVerificationReport,
  ScoutDocumentAttachment,
  ScoutRegistrationInput,
  ScoutVerificationPath,
  SupportedSport,
  toStringArray,
  UserRole,
  UserSettingsPreferences,
  validateEmailDomain,
  VerificationQueueItem,
} from '../types/khelvexa';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from './firebaseClient';

export const DEFAULT_USER_SETTINGS: UserSettingsPreferences = {
  theme: 'dark',
  language: 'English (India)',
  accessibility: {
    reducedMotion: false,
    highContrast: false,
    fontScale: 'standard',
  },
  privacy: {
    profileVisibility: 'Verified Scouts Only',
    publicAthleteProfile: false,
    contactRequestPermission: 'verified_scouts_only',
    dataSharingAnalytics: true,
  },
  notifications: {
    emailNotifications: true,
    inAppNotifications: true,
    eventUpdates: true,
    communityActivity: true,
    verificationUpdates: true,
  },
};

const SETTINGS_STORAGE_PREFIX = 'khelvexa_user_settings_';

export function computeAgeAndGroup(dobString?: string): {
  age: number;
  ageGroup: AgeGroup;
  isMinor: boolean;
  valid: boolean;
  error?: string;
} {
  if (!dobString || !/^\d{4}-\d{2}-\d{2}$/.test(dobString.trim())) {
    return {
      age: 20,
      ageGroup: 'U-23',
      isMinor: false,
      valid: false,
      error: 'Please enter a valid Date of Birth.',
    };
  }
  const [yStr, mStr, dStr] = dobString.trim().split('-');
  const year = Number(yStr);
  const month = Number(mStr);
  const day = Number(dStr);
  const dob = new Date(Date.UTC(year, month - 1, day));
  if (
    Number.isNaN(dob.getTime()) ||
    dob.getUTCFullYear() !== year ||
    dob.getUTCMonth() !== month - 1 ||
    dob.getUTCDate() !== day
  ) {
    return {
      age: 20,
      ageGroup: 'U-23',
      isMinor: false,
      valid: false,
      error: 'Invalid calendar date provided for Date of Birth.',
    };
  }
  const now = new Date();
  const todayUtc = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  if (dob.getTime() > todayUtc.getTime()) {
    return {
      age: 0,
      ageGroup: 'U-16',
      isMinor: true,
      valid: false,
      error: 'Date of Birth cannot be in the future.',
    };
  }
  let age = todayUtc.getUTCFullYear() - year;
  const m = todayUtc.getUTCMonth() - (month - 1);
  if (m < 0 || (m === 0 && todayUtc.getUTCDate() < day)) {
    age--;
  }
  if (age < 5 || age > 95) {
    return {
      age,
      ageGroup: age < 16 ? 'U-16' : 'Senior',
      isMinor: age < 18,
      valid: false,
      error:
        age < 5
          ? `Minimum athlete registration age is 5 years (calculated: ${age}).`
          : `Calculated age (${age}) exceeds the 95-year maximum limit.`,
    };
  }
  const ageGroup: AgeGroup =
    age < 16 ? 'U-16' : age < 19 ? 'U-19' : age < 23 ? 'U-23' : 'Senior';
  return { age, ageGroup, isMinor: age < 18, valid: true };
}

export function normalizePhoneE164(raw: string): string {
  const cleaned = raw.trim().replace(/[\s\-().]/g, '');
  if (!cleaned) return '';
  if (cleaned.startsWith('+91')) {
    return /^\+91[6-9]\d{9}$/.test(cleaned) ? cleaned : '';
  }
  if (cleaned.startsWith('+')) {
    return /^\+[1-9]\d{7,14}$/.test(cleaned) ? cleaned : '';
  }
  const digits = cleaned.replace(/\D/g, '');
  if (digits.length === 10 && /^[6-9]\d{9}$/.test(digits)) {
    return `+91${digits}`;
  }
  if (digits.length === 11 && /^0[6-9]\d{9}$/.test(digits)) {
    return `+91${digits.slice(1)}`;
  }
  if (digits.length === 12 && /^91[6-9]\d{9}$/.test(digits)) {
    return `+${digits}`;
  }
  return '';
}

export async function computePhoneHashClient(normalizedPhone: string): Promise<string> {
  if (typeof window !== 'undefined' && window.crypto?.subtle) {
    const encoded = new TextEncoder().encode(normalizedPhone);
    const digest = await window.crypto.subtle.digest('SHA-256', encoded);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  const res = await fetch(`/api/athletes/phone-hash?phone=${encodeURIComponent(normalizedPhone)}`, {
    headers: { Accept: 'application/json' },
  });
  const data = await safeParseJsonResponse<{ phoneHash?: string; error?: string }>(
    res,
    '/api/athletes/phone-hash'
  );
  if (!res.ok || !data.phoneHash) {
    throw new Error(data.error || 'Unable to verify phone uniqueness.');
  }
  return data.phoneHash;
}

export async function validateAthleteDobOnServer(dateOfBirth: string): Promise<{
  age: number;
  ageGroup: AgeGroup;
  isMinor: boolean;
  dateOfBirth: string;
}> {
  const trimmed = dateOfBirth.trim();
  const localCheck = computeAgeAndGroup(trimmed);
  if (!localCheck.valid) {
    throw new Error(localCheck.error || 'Invalid Date of Birth.');
  }
  const res = await fetch(
    `/api/athletes/validate-dob?dateOfBirth=${encodeURIComponent(trimmed)}`,
    {
      method: 'GET',
      credentials: 'same-origin',
      headers: { Accept: 'application/json' },
    }
  );
  const data = await safeParseJsonResponse<{
    valid?: boolean;
    age?: number;
    ageGroup?: AgeGroup;
    isMinor?: boolean;
    dateOfBirth?: string;
    error?: string;
  }>(res, '/api/athletes/validate-dob');
  if (!res.ok || !data.valid || typeof data.age !== 'number' || !data.ageGroup) {
    throw new Error(data.error || 'Backend Date of Birth validation failed.');
  }
  return {
    age: data.age,
    ageGroup: data.ageGroup,
    isMinor: Boolean(data.isMinor),
    dateOfBirth: data.dateOfBirth || trimmed,
  };
}

export async function validateAthleteRegistrationOnServer(params: {
  fullName: string;
  authMethod: AthleteAuthMethod;
  email: string;
  phone: string;
  dateOfBirth: string;
  gender: AthleteGender;
  sport: SupportedSport;
  playingPosition: string;
  city: string;
  state: string;
  bio?: string;
}): Promise<{
  fullName: string;
  email: string;
  authMethod: AthleteAuthMethod;
  normalizedPhone: string;
  phoneHash: string;
  phoneVerified: false;
  dateOfBirth: string;
  age: number;
  ageGroup: AgeGroup;
  isMinor: boolean;
  ageAttestation?: string;
}> {
  const fullName = params.fullName.trim();
  const email = params.email.trim().toLowerCase();
  const normalizedPhone = normalizePhoneE164(params.phone.trim());
  const playingPosition = params.playingPosition.trim();
  const city = params.city.trim();
  const state = params.state.trim();
  const bio = (params.bio || '').trim();

  if (fullName.length < 2 || fullName.length > 80) {
    throw new Error('Full name must be between 2 and 80 characters.');
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error('Please enter a valid email address.');
  }
  if (!normalizedPhone) {
    throw new Error(
      'Enter a valid 10-digit Indian mobile number starting with 6–9 (e.g. 9876543210) or full E.164 format (+91...).'
    );
  }
  if (playingPosition.length < 2) {
    throw new Error('Please specify your sports discipline or playing position.');
  }
  if (city.length < 2 || state.length < 2) {
    throw new Error('City and State must each be at least 2 characters.');
  }
  if (bio.length > 500) {
    throw new Error('Bio must be 500 characters or fewer.');
  }
  const localDob = computeAgeAndGroup(params.dateOfBirth);
  if (!localDob.valid) {
    throw new Error(localDob.error || 'Invalid Date of Birth.');
  }

  const res = await fetch('/api/athletes/validate-registration', {
    method: 'POST',
    credentials: 'same-origin',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({
      fullName,
      authMethod: params.authMethod,
      email,
      phone: normalizedPhone,
      dateOfBirth: params.dateOfBirth.trim(),
      gender: params.gender,
      sport: params.sport,
      playingPosition,
      city,
      state,
      ...(bio ? { bio } : {}),
    }),
  });

  const data = await safeParseJsonResponse<{
    valid?: boolean;
    error?: string;
    fullName?: string;
    email?: string;
    authMethod?: AthleteAuthMethod;
    normalizedPhone?: string;
    phoneHash?: string;
    dateOfBirth?: string;
    age?: number;
    ageGroup?: AgeGroup;
    isMinor?: boolean;
    ageAttestation?: string;
  }>(res, '/api/athletes/validate-registration');

  if (!res.ok || !data.valid || !data.normalizedPhone || !data.phoneHash || typeof data.age !== 'number' || !data.ageGroup) {
    throw new Error(data.error || 'Server registration validation failed.');
  }

  return {
    fullName: data.fullName || fullName,
    email: data.email || email,
    authMethod: data.authMethod || params.authMethod,
    normalizedPhone: data.normalizedPhone,
    phoneHash: data.phoneHash,
    phoneVerified: false,
    dateOfBirth: data.dateOfBirth || params.dateOfBirth.trim(),
    age: data.age,
    ageGroup: data.ageGroup,
    isMinor: Boolean(data.isMinor),
    ageAttestation: data.ageAttestation,
  };
}

interface VerifySessionResponse {
  valid: boolean;
  uid: string;
  email: string | null;
  emailVerified: boolean;
  isBootstrappedAdmin: boolean;
  role?: UserRole;
  signInProvider?: string;
  verifiedAt: string;
  error?: string;
}

let interactiveAuthDepth = 0;
let googleAthleteOnboardingActive = false;

export function isInteractiveAuthInProgress(): boolean {
  return interactiveAuthDepth > 0 || googleAthleteOnboardingActive;
}

async function explainHtml403Error(
  res: Response,
  rawText: string,
  endpointLabel: string
): Promise<never> {
  const currentUser = auth.currentUser;
  let tokenEmail: string | null = null;
  let tokenEmailVerified: boolean | null = null;
  let tokenSignInProvider: string | null = null;

  if (currentUser) {
    try {
      const tokenResult = await currentUser.getIdTokenResult();
      if (typeof tokenResult.claims.email === 'string' && tokenResult.claims.email.trim()) {
        tokenEmail = tokenResult.claims.email.trim();
      }
      if (typeof tokenResult.claims.email_verified === 'boolean') {
        tokenEmailVerified = tokenResult.claims.email_verified;
      }
      if (tokenResult.signInProvider) {
        tokenSignInProvider = tokenResult.signInProvider;
      }
    } catch {
      // Ignore client token claim inspection errors
    }
  }

  const signedInEmail = currentUser?.email?.trim() || null;
  const providerEmail =
    currentUser?.providerData?.find((p) => p?.email)?.email?.trim() || null;
  const effectiveEmail = tokenEmail || signedInEmail || providerEmail;
  const isEmailVerified =
    tokenEmailVerified !== null ? tokenEmailVerified : Boolean(currentUser?.emailVerified);
  const backendHeader = res.headers.get('X-Khelvexa-Backend');

  if (effectiveEmail && !isEmailVerified) {
    throw new Error(
      `Access denied (HTTP 403): Email address ${effectiveEmail} is not marked verified in Google / Firebase Authentication.`
    );
  }
  if (tokenSignInProvider && tokenSignInProvider !== 'google.com') {
    throw new Error(
      `Access denied (HTTP 403): Administrator authentication requires Firebase Google Sign-In (active provider: ${tokenSignInProvider}).`
    );
  }

  let healthProbeSummary = 'unreachable';
  if (endpointLabel !== '/api/health') {
    try {
      const healthRes = await fetch('/api/health', {
        method: 'GET',
        credentials: 'same-origin',
        headers: { Accept: 'application/json' },
      });
      const healthBackend = healthRes.headers.get('X-Khelvexa-Backend');
      const healthBody = await healthRes.text();
      if (healthRes.ok && healthBody.trim().startsWith('{')) {
        healthProbeSummary = `reachable (${healthRes.status}, backend=${healthBackend || 'proxied'})`;
      } else {
        healthProbeSummary = `blocked (HTTP ${healthRes.status}, content=${healthBody.trim().startsWith('<') ? 'HTML' : 'non-JSON'})`;
      }
    } catch (probeErr) {
      healthProbeSummary = `failed (${probeErr instanceof Error ? probeErr.message : 'network error'})`;
    }
  }

  if (healthProbeSummary.startsWith('blocked') || healthProbeSummary.startsWith('failed')) {
    throw new Error(
      `Preview proxy blocked /api requests before reaching the backend (${endpointLabel}: HTTP 403 HTML; /api/health: ${healthProbeSummary}). Hard-refresh the preview (Ctrl+Shift+R) or open the app URL in a standalone browser tab to establish the preview session cookie.`
    );
  }

  if (rawText.includes('403 Forbidden')) {
    throw new Error(
      'Access denied. Administrator privileges required.'
    );
  }

  throw new Error(
    `API endpoint ${endpointLabel} returned an HTML page instead of JSON (HTTP ${res.status}). Please refresh the page or verify backend API routing.`
  );
}

async function parseJsonOrDetectHtml403<T>(
  res: Response,
  endpointLabel: string
): Promise<{ html403: true; rawText: string } | { html403: false; data: T }> {
  const rawText = await res.text();
  const trimmed = rawText.trim();
  if (!trimmed) {
    throw new Error(
      `Empty response from ${endpointLabel} (HTTP ${res.status}). Ensure the Khelvexa API server is running.`
    );
  }
  if (trimmed.startsWith('<')) {
    if (res.status === 403 && trimmed.includes('403 Forbidden')) {
      return { html403: true, rawText };
    }
    throw new Error(
      `API endpoint ${endpointLabel} returned an HTML page instead of JSON (HTTP ${res.status}). Please refresh the page or verify backend API routing.`
    );
  }
  try {
    return { html403: false, data: JSON.parse(trimmed) as T };
  } catch {
    throw new Error(
      `API endpoint ${endpointLabel} returned invalid JSON (HTTP ${res.status}).`
    );
  }
}

export async function safeParseJsonResponse<T>(
  res: Response,
  endpointLabel: string
): Promise<T> {
  const parsed = await parseJsonOrDetectHtml403<T>(res, endpointLabel);
  if (parsed.html403) {
    return await explainHtml403Error(res, parsed.rawText, endpointLabel);
  }
  return parsed.data;
}

export function formatFirebaseAuthError(error: unknown): string {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code: unknown }).code)
      : '';
  const rawMessage = error instanceof Error ? error.message : String(error);
  let message = rawMessage;
  if (rawMessage.startsWith('{') && rawMessage.includes('"authInfo"')) {
    try {
      const parsed = JSON.parse(rawMessage) as { error?: string };
      if (parsed.error) {
        message = `Database permission check failed: ${parsed.error}`;
      }
    } catch {
      // Keep raw message if not valid JSON
    }
  }

  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Invalid email or password. Please check your credentials and try again.';
    case 'auth/email-already-in-use':
      return 'An account with this email already exists. Please log in instead.';
    case 'auth/weak-password':
      return 'Password must be at least 6 characters long.';
    case 'auth/invalid-email':
      return 'Please enter a valid email address.';
    case 'auth/requires-recent-login':
      return 'For security, please re-enter your current password before updating sensitive credentials.';
    case 'auth/too-many-requests':
      return 'Verification link already sent. Please check your inbox/spam or wait 2 minutes before trying again.';
    case 'auth/popup-closed-by-user':
      return 'Sign-in window was closed before completing authentication.';
    case 'auth/popup-blocked':
      return 'Google Sign-In popup was blocked by your browser. Please allow popups for this site and try again.';
    case 'auth/cancelled-popup-request':
      return 'Another sign-in popup is already open. Please complete or close it and try again.';
    case 'auth/unauthorized-domain':
      return 'This domain is not authorized for Google Sign-In in Firebase Authentication.';
    case 'auth/account-exists-with-different-credential':
      return 'An account already exists with this email using a different sign-in provider.';
    case 'auth/network-request-failed':
      return 'Network error while contacting Firebase Authentication. Please check your connection and try again.';
    case 'auth/operation-not-allowed':
      return 'This sign-in method (Email/Password or Google Sign-In) is not enabled in Firebase Authentication -> Sign-in method.';
    case 'auth/credential-already-in-use':
      return 'This email credential is already linked to another Khelvexa account.';
    default:
      return message || 'Authentication failed. Please try again.';
  }
}

function parseLocationParts(location: string): { city: string; state: string } {
  const parts = location
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const rawCity = parts[0] || location.trim();
  const rawState = parts[1] || 'India';
  return {
    city: (rawCity.length >= 2 ? rawCity : 'India').slice(0, 60),
    state: (rawState.length >= 2 ? rawState : 'India').slice(0, 60),
  };
}

function normalizeDisplayName(rawName: string | null | undefined, email?: string | null): string {
  const candidate = (rawName || email?.split('@')[0] || 'Khelvexa User').trim();
  return (candidate.length >= 2 ? candidate : 'Khelvexa User').slice(0, 80);
}

async function appendAuditLog(params: {
  actorUid: string;
  actorEmail?: string;
  actorRole: UserRole;
  action: string;
  targetType: 'verification' | 'user' | 'event' | 'post' | 'settings' | 'security';
  targetId: string;
  summary: string;
}): Promise<void> {
  const logId = `aud_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  try {
    await setDoc(doc(db, 'auditLogs', logId), {
      actorUid: params.actorUid,
      ...(params.actorEmail ? { actorEmail: params.actorEmail.slice(0, 160) } : {}),
      actorRole: params.actorRole,
      action: params.action.slice(0, 80),
      targetType: params.targetType,
      targetId: params.targetId.slice(0, 128),
      summary: params.summary.slice(0, 300),
      createdAt: serverTimestamp(),
    });
  } catch {
    // Non-fatal so primary workflow always succeeds cleanly
  }
}

export async function analyzeScoutApplicationWithGemini(payload: {
  applicantName: string;
  verificationPath: ScoutVerificationPath;
  location: string;
  sportSpecialisation: SupportedSport;
  scoutingExpertise?: SupportedSport[];
  designation?: string;
  geographicalCoverage?: string;
  experienceSummary: string;
  organisationName?: string;
  identityDocRef: string;
  authorisationLetterRef?: string;
  supportingCredentials?: string;
  professionalEvidence: string;
  additionalNotes?: string;
  document?: ScoutDocumentAttachment;
}): Promise<{ report: ScoutAiVerificationReport | null; warning?: string }> {
  if (!auth.currentUser) {
    return { report: null, warning: 'Sign in required before running AI triage.' };
  }
  try {
    const idToken = await auth.currentUser.getIdToken();
    const res = await fetch('/api/verification/analyze-scout', {
      method: 'POST',
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'X-Firebase-Auth': idToken,
      },
      body: JSON.stringify({ ...payload, idToken }),
    });
    const data = await safeParseJsonResponse<ScoutAiVerificationReport & { error?: string }>(
      res,
      '/api/verification/analyze-scout'
    );
    if (!res.ok) {
      return {
        report: null,
        warning:
          data.error ||
          'AI triage service was unavailable. Your application has been queued for direct human administrator review.',
      };
    }
    return { report: data };
  } catch (err) {
    return {
      report: null,
      warning:
        err instanceof Error
          ? err.message
          : 'Unable to reach AI verification triage service. Queued for direct admin review.',
    };
  }
}

async function verifyIdTokenWithServer(
  user: User,
  expectedRole?: UserRole
): Promise<VerifySessionResponse> {
  const idToken = await user.getIdToken(true);

  const postRes = await fetch('/api/auth/verify-session', {
    method: 'POST',
    credentials: 'same-origin',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({ expectedRole }),
  });

  const postParsed = await parseJsonOrDetectHtml403<VerifySessionResponse>(
    postRes,
    '/api/auth/verify-session'
  );

  if (!postParsed.html403) {
    if (!postRes.ok || !postParsed.data.valid) {
      throw new Error(postParsed.data.error || 'Server-side role verification failed.');
    }
    return postParsed.data;
  }

  // If POST /api/auth/verify-session received an HTML 403 (either proxy interception of POST
  // or nginx error_page 403 masking), verify via the bodyless GET endpoint with Bearer auth
  // (never placing tokens in URL query parameters).
  const getEndpoint =
    expectedRole === 'admin' ? '/api/admin/session-check' : '/api/auth/session-check';

  const getBearerRes = await fetch(getEndpoint, {
    method: 'GET',
    credentials: 'same-origin',
    headers: {
      Accept: 'application/json',
      Authorization: `Bearer ${idToken}`,
      ...(expectedRole ? { 'X-Expected-Role': expectedRole } : {}),
    },
  });

  const getBearerParsed = await parseJsonOrDetectHtml403<VerifySessionResponse>(
    getBearerRes,
    getEndpoint
  );

  if (!getBearerParsed.html403) {
    if (!getBearerRes.ok || !getBearerParsed.data.valid) {
      throw new Error(getBearerParsed.data.error || 'Server-side role verification failed.');
    }
    return getBearerParsed.data;
  }

  // Final server-verified attempt using custom header in case Authorization: Bearer is stripped
  const getCustomRes = await fetch(getEndpoint, {
    method: 'GET',
    credentials: 'same-origin',
    headers: {
      Accept: 'application/json',
      'X-Firebase-Auth': idToken,
      ...(expectedRole ? { 'X-Expected-Role': expectedRole } : {}),
    },
  });

  const getCustomParsed = await parseJsonOrDetectHtml403<VerifySessionResponse>(
    getCustomRes,
    getEndpoint
  );

  if (!getCustomParsed.html403) {
    if (!getCustomRes.ok || !getCustomParsed.data.valid) {
      throw new Error(getCustomParsed.data.error || 'Server-side role verification failed.');
    }
    return getCustomParsed.data;
  }

  return await explainHtml403Error(postRes, postParsed.rawText, '/api/auth/verify-session');
}

async function loadFirestoreSessionProfile(
  user: User,
  serverCheck: VerifySessionResponse
): Promise<AuthenticatedSession> {
  const userPath = `users/${user.uid}`;
  let accountData: Record<string, unknown> | null = null;
  let privateData: Record<string, unknown> | null = null;

  try {
    const snap = await getDoc(doc(db, 'users', user.uid));
    if (snap.exists()) {
      accountData = snap.data() as Record<string, unknown>;
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, userPath);
  }

  try {
    const privSnap = await getDoc(doc(db, 'users', user.uid, 'private', 'profile'));
    if (privSnap.exists()) {
      privateData = privSnap.data() as Record<string, unknown>;
    }
  } catch {
    // Private doc may not exist yet for bootstrapped admin
  }

  const hasAdminRecord = Boolean(serverCheck.isBootstrappedAdmin);
  if (hasAdminRecord) {
    try {
      const adminRef = doc(db, 'admins', user.uid);
      const adminSnap = await getDoc(adminRef);
      if (!adminSnap.exists() && user.email) {
        await setDoc(adminRef, {
          uid: user.uid,
          email: user.email,
          grantedAt: serverTimestamp(),
        });
      }
    } catch {
      // Bootstrapped admin rules allow email match even if doc creation is deferred
    }
  }

  let athleteData: Record<string, unknown> | null = null;
  if (accountData?.role === 'athlete' && !hasAdminRecord) {
    try {
      const athSnap = await getDoc(doc(db, 'athletes', user.uid));
      if (athSnap.exists()) {
        athleteData = athSnap.data() as Record<string, unknown>;
      }
    } catch {
      // Athlete identity doc may not exist yet
    }
  }

  let scoutData: Record<string, unknown> | null = null;
  let verData: Record<string, unknown> | null = null;
  if ((accountData?.role === 'scout' || accountData?.role === 'organiser') && !hasAdminRecord) {
    if (accountData?.role === 'scout') {
      try {
        const spSnap = await getDoc(doc(db, 'scoutProfiles', user.uid));
        if (spSnap.exists()) {
          scoutData = spSnap.data() as Record<string, unknown>;
        }
      } catch {
        // Optional scout profile
      }
    }
    try {
      const verSnap = await getDoc(doc(db, 'verificationRequests', user.uid));
      if (verSnap.exists()) {
        verData = verSnap.data() as Record<string, unknown>;
      }
    } catch {
      // Optional verification ticket
    }
  }

  if (!hasAdminRecord && !accountData) {
    throw new Error('Profile registration is incomplete. Please finish completing your registration details.');
  }

  const role: UserRole = hasAdminRecord
    ? 'admin'
    : ((accountData?.role as UserRole | undefined) ?? 'athlete');

  const verificationStatus: AccountVerificationStatus = hasAdminRecord
    ? 'APPROVED'
    : ((accountData?.verificationStatus as AccountVerificationStatus | undefined) ?? 'ACTIVE');

  const scoutingExpertise = toStringArray(
    accountData?.scoutingExpertise ??
      scoutData?.scoutingExpertise ??
      privateData?.scoutingExpertise ??
      privateData?.scoutingExpertiseJson ??
      scoutData?.scoutingExpertiseJson
  );
  const achievements = toStringArray(
    accountData?.achievements ?? scoutData?.achievements ?? privateData?.achievements
  );
  const certifications = toStringArray(
    accountData?.certifications ?? scoutData?.certifications ?? privateData?.certifications
  );
  const geoRaw =
    accountData?.geographicalCoverage ??
    scoutData?.geographicalCoverage ??
    privateData?.geographicalCoverage;
  const geographicalCoverage = Array.isArray(geoRaw)
    ? toStringArray(geoRaw)
    : geoRaw
      ? String(geoRaw)
      : undefined;

  const visibleEmail = (user.email ?? String(privateData?.email || '')).trim();
  const phoneVerified = Boolean(
    privateData?.phoneVerified === true || athleteData?.phoneVerified === true
  );
  const authMethod: AthleteAuthMethod | undefined =
    (accountData?.authMethod as AthleteAuthMethod | undefined) ||
    (privateData?.authMethod as AthleteAuthMethod | undefined) ||
    (athleteData?.authMethod as AthleteAuthMethod | undefined) ||
    (serverCheck.signInProvider === 'google.com'
      ? 'google'
      : serverCheck.signInProvider === 'password'
        ? 'email_password'
        : undefined);
  const dobString = (privateData?.dateOfBirth || athleteData?.dateOfBirth) as string | undefined;
  const ageMeta = dobString && computeAgeAndGroup(dobString).valid ? computeAgeAndGroup(dobString) : null;

  return {
    uid: user.uid,
    email: visibleEmail,
    emailVerified: Boolean(visibleEmail && (serverCheck.emailVerified || user.emailVerified)),
    phoneVerified,
    authMethod,
    registrationDate:
      typeof privateData?.registrationDate === 'string'
        ? privateData.registrationDate
        : undefined,
    displayName:
      (accountData?.displayName as string | undefined) ||
      user.displayName ||
      (visibleEmail ? visibleEmail.split('@')[0] : '') ||
      'Khelvexa User',
    role,
    verificationStatus,
    canPublishPaidEvents: hasAdminRecord
      ? true
      : Boolean(accountData?.canPublishPaidEvents),
    sport: accountData?.sport as SupportedSport | undefined,
    playingPosition:
      (athleteData?.playingPosition as string | undefined) ||
      (privateData?.playingPosition as string | undefined),
    gender:
      (athleteData?.gender as AthleteGender | undefined) ||
      (privateData?.gender as AthleteGender | undefined),
    city: accountData?.city as string | undefined,
    state: accountData?.state as string | undefined,
    phone: (privateData?.phone as string | undefined) || undefined,
    dateOfBirth: dobString,
    calculatedAge: ageMeta?.age ?? (athleteData?.age ? Number(athleteData.age) : undefined),
    athleteCategory: privateData?.athleteCategory as string | undefined,
    ageGroup:
      (accountData?.ageGroup as AgeGroup | undefined) ??
      (athleteData?.ageGroup as AgeGroup | undefined) ??
      ageMeta?.ageGroup,
    isMinor: Boolean(accountData?.isMinor ?? athleteData?.isMinor ?? ageMeta?.isMinor),
    guardianConsentVerified: Boolean(
      accountData?.guardianConsentVerified ?? privateData?.guardianConsentGiven
    ),
    guardianName: privateData?.guardianName as string | undefined,
    guardianContact: privateData?.guardianContact as string | undefined,
    photoUrl:
      (athleteData?.photoUrl as string | undefined) ||
      (scoutData?.photoUrl as string | undefined) ||
      (privateData?.applicantPhotoUrl as string | undefined),
    bio: athleteData?.bio as string | undefined,
    clubAffiliation: athleteData?.club as string | undefined,
    privacyTier: athleteData?.privacyTier as AthletePrivacyTier | undefined,
    organisationName:
      (privateData?.organisationName as string | undefined) ||
      (scoutData?.organisationName as string | undefined),
    organiserCategory: privateData?.organiserCategory as string | undefined,
    experienceSummary: privateData?.experienceSummary as string | undefined,
    designation:
      (privateData?.designation as string | undefined) ||
      (scoutData?.designation as string | undefined),
    verificationPath: privateData?.verificationPath as ScoutVerificationPath | undefined,
    scoutingExpertise: scoutingExpertise.length > 0 ? scoutingExpertise : undefined,
    achievements: achievements.length > 0 ? achievements : undefined,
    certifications: certifications.length > 0 ? certifications : undefined,
    geographicalCoverage,
    verified: Boolean(accountData?.verified ?? athleteData?.verified ?? scoutData?.verifiedBadge),
    authorisationLetterRef: privateData?.authorisationLetterRef as string | undefined,
    supportingCredentials: privateData?.supportingCredentials as string | undefined,
    adminDecisionNote: verData?.adminDecisionNote ? String(verData.adminDecisionNote) : undefined,
    serverVerifiedAt: serverCheck.verifiedAt,
  };
}

export async function resolveCurrentUserSession(
  user: User,
  expectedRole?: UserRole
): Promise<AuthenticatedSession> {
  // Run token verification and Firestore profile reads in parallel to eliminate login waterfall
  const [serverCheck, preUserSnap, prePrivSnap] = await Promise.all([
    verifyIdTokenWithServer(user, expectedRole),
    getDoc(doc(db, 'users', user.uid)).catch(() => null),
    getDoc(doc(db, 'users', user.uid, 'private', 'profile')).catch(() => null),
  ]);
  void preUserSnap;
  void prePrivSnap;
  const session = await loadFirestoreSessionProfile(user, serverCheck);

  if (session.verificationStatus === 'SUSPENDED') {
    await signOut(auth);
    throw new Error(
      'This account has been suspended by a Khelvexa Administrator for safety or policy review.'
    );
  }

  if (expectedRole && session.role !== expectedRole) {
    await signOut(auth);
    throw new Error(
      `This account is registered as "${session.role}". Please sign in through the ${session.role.toUpperCase()} portal.`
    );
  }

  try {
    if (typeof window !== 'undefined' && !localStorage.getItem('khelvexa_session_issued_at')) {
      localStorage.setItem('khelvexa_session_issued_at', new Date().toISOString());
    }
  } catch {
    // Ignore localStorage restrictions
  }

  return session;
}

export async function signInWithRoleEmailPassword(params: {
  email: string;
  password: string;
  rememberSession: boolean;
  expectedRole: UserRole;
}): Promise<AuthenticatedSession> {
  if (params.expectedRole === 'admin') {
    throw new Error(
      'Administrator login uses Firebase Google Sign-In only. Please click "Sign in with Google as Administrator".'
    );
  }
  const loginEmail = params.email.trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(loginEmail)) {
    throw new Error('Please enter a valid email address.');
  }

  interactiveAuthDepth += 1;
  try {
    await setPersistence(
      auth,
      params.rememberSession ? browserLocalPersistence : browserSessionPersistence
    );
    const cred = await signInWithEmailAndPassword(auth, loginEmail, params.password);
    return await resolveCurrentUserSession(cred.user, params.expectedRole);
  } catch (error) {
    throw new Error(formatFirebaseAuthError(error));
  } finally {
    interactiveAuthDepth = Math.max(0, interactiveAuthDepth - 1);
  }
}

export async function signInWithRoleGoogle(params: {
  rememberSession: boolean;
  expectedRole: UserRole;
}): Promise<AuthenticatedSession> {
  interactiveAuthDepth += 1;
  try {
    await setPersistence(
      auth,
      params.rememberSession ? browserLocalPersistence : browserSessionPersistence
    );
    const cred = await signInWithPopup(auth, googleProvider);
    const user = cred.user;

    let serverCheck: VerifySessionResponse;
    try {
      serverCheck = await verifyIdTokenWithServer(user, params.expectedRole);
    } catch (verifyErr) {
      await signOut(auth).catch(() => undefined);
      throw verifyErr;
    }

    if (params.expectedRole === 'admin') {
      if (!serverCheck.isBootstrappedAdmin) {
        await signOut(auth).catch(() => undefined);
        throw new Error('Access denied. Administrator privileges required.');
      }
      const adminSession = await loadFirestoreSessionProfile(user, serverCheck);
      await appendAuditLog({
        actorUid: user.uid,
        actorEmail: user.email || undefined,
        actorRole: 'admin',
        action: 'ADMIN_GOOGLE_LOGIN',
        targetType: 'security',
        targetId: user.uid,
        summary:
          'Authorized administrator authenticated via Firebase Google Sign-In and server token verification.',
      });
      try {
        if (typeof window !== 'undefined') {
          localStorage.setItem('khelvexa_session_issued_at', new Date().toISOString());
        }
      } catch {
        // Ignore localStorage restrictions
      }
      return adminSession;
    }

    const userRef = doc(db, 'users', user.uid);
    const existingSnap = await getDoc(userRef);

    if (!existingSnap.exists()) {

      const initialVerificationStatus: AccountVerificationStatus =
        params.expectedRole === 'athlete' ? 'ACTIVE' : 'PENDING_VERIFICATION';
      const safeName = normalizeDisplayName(user.displayName, user.email);

      try {
        await setDoc(userRef, {
          uid: user.uid,
          role: params.expectedRole,
          verificationStatus: initialVerificationStatus,
          canPublishPaidEvents: false,
          displayName: safeName,
          sport: '100m Sprint',
          city: 'Bengaluru',
          state: 'Karnataka',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        await setDoc(doc(db, 'users', user.uid, 'private', 'profile'), {
          uid: user.uid,
          email: user.email || 'user@khelvexa.in',
          phone: 'Not provided',
          ...(params.expectedRole === 'scout' ? { verificationPath: 'independent' } : {}),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        if (params.expectedRole === 'athlete') {
          const athPayload = {
            uid: user.uid,
            name: safeName,
            sport: '100m Sprint',
            category: 'Independent Athlete',
            discipline: '100m Sprint · Independent Athlete',
            city: 'Bengaluru',
            state: 'Karnataka',
            club: 'Independent Athlete',
            availability: 'Open for Trials',
            personalBest: 'Baseline Logged',
            bio: 'Independent 100m Sprint track & field athlete on Khelvexa.',
            verified: false,
            restrictedDiscovery: false,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          };
          await setDoc(doc(db, 'athletes', user.uid), athPayload);
          await setDoc(doc(db, 'athleteProfiles', user.uid), athPayload);
        }
        if (params.expectedRole === 'scout') {
          await setDoc(doc(db, 'scoutProfiles', user.uid), {
            uid: user.uid,
            displayName: safeName,
            verificationPath: 'independent',
            sportSpecialisation: '100m Sprint',
            city: 'Bengaluru',
            state: 'Karnataka',
            organisationName: 'Independent Athletics Scout',
            verificationStatus: 'PENDING_VERIFICATION',
            verifiedBadge: false,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
        if (params.expectedRole === 'organiser') {
          await setDoc(doc(db, 'organiserProfiles', user.uid), {
            uid: user.uid,
            displayName: safeName,
            organisationName: 'Independent Organiser',
            organiserCategory: 'Independent Sporting Club',
            city: 'Bengaluru',
            state: 'Karnataka',
            verificationStatus: 'PENDING_VERIFICATION',
            canPublishPaidEvents: false,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
        if (params.expectedRole === 'scout' || params.expectedRole === 'organiser') {
          const verPayload = {
            subjectUid: user.uid,
            subjectName: safeName,
            subjectRole: params.expectedRole,
            applicantEmail: (user.email || '').slice(0, 160),
            ...(params.expectedRole === 'scout' ? { verificationPath: 'independent' } : {}),
            sport: '100m Sprint',
            claimTitle:
              params.expectedRole === 'scout'
                ? 'Scout Verification Application'
                : 'Event Organiser Verification Application',
            documentHash: `KXA-${user.uid.slice(0, 8).toUpperCase()}`,
            status: 'Pending Review',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          };
          await setDoc(doc(db, 'verifications', user.uid), verPayload);
          await setDoc(doc(db, 'verificationRequests', user.uid), verPayload);
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `users/${user.uid}`);
      }
    }

    return await resolveCurrentUserSession(user, params.expectedRole);
  } catch (error) {
    throw new Error(formatFirebaseAuthError(error));
  } finally {
    interactiveAuthDepth = Math.max(0, interactiveAuthDepth - 1);
  }
}

export interface GoogleAthleteOnboardingPayload {
  uid: string;
  email: string;
  displayName: string;
  photoUrl?: string;
  emailVerified: boolean;
}

export type AthleteGoogleSignInOutcome =
  | { status: 'authenticated'; session: AuthenticatedSession }
  | { status: 'needs_onboarding'; googleUser: GoogleAthleteOnboardingPayload };

export async function initiateAthleteGoogleSignIn(params: {
  rememberSession: boolean;
}): Promise<AthleteGoogleSignInOutcome> {
  interactiveAuthDepth += 1;
  try {
    await setPersistence(
      auth,
      params.rememberSession ? browserLocalPersistence : browserSessionPersistence
    );
    const cred = await signInWithPopup(auth, googleProvider);
    const user = cred.user;

    try {
      await verifyIdTokenWithServer(user, 'athlete');
    } catch (verifyErr) {
      await signOut(auth).catch(() => undefined);
      throw verifyErr;
    }

    const userSnap = await getDoc(doc(db, 'users', user.uid));
    if (userSnap.exists()) {
      const session = await resolveCurrentUserSession(user, 'athlete');
      return { status: 'authenticated', session };
    }

    const email = (user.email || '').trim();
    if (!email) {
      await signOut(auth).catch(() => undefined);
      throw new Error('Your Google account did not share a verified email address.');
    }

    googleAthleteOnboardingActive = true;
    return {
      status: 'needs_onboarding',
      googleUser: {
        uid: user.uid,
        email,
        displayName: normalizeDisplayName(user.displayName, email),
        photoUrl: user.photoURL || undefined,
        emailVerified: Boolean(user.emailVerified),
      },
    };
  } catch (error) {
    throw new Error(formatFirebaseAuthError(error));
  } finally {
    interactiveAuthDepth = Math.max(0, interactiveAuthDepth - 1);
  }
}

export async function cancelIncompleteGoogleAthleteOnboarding(): Promise<void> {
  googleAthleteOnboardingActive = false;
  await signOut(auth).catch(() => undefined);
}

async function persistAthleteProfileTransaction(params: {
  user: User;
  authMethod: AthleteAuthMethod;
  emailVerified: boolean;
  input: AthleteRegistrationInput;
  validated: Awaited<ReturnType<typeof validateAthleteRegistrationOnServer>>;
}): Promise<void> {
  const { user, authMethod, emailVerified, input, validated } = params;
  const playingPosition = input.playingPosition.trim();
  const city = input.city.trim();
  const state = input.state.trim();
  const district = (input.district || city).trim();
  const categoryLabel = (input.athleteCategory || 'Independent Athlete').trim();
  const registrationDateIso = new Date().toISOString();
  const bioText =
    (input.bio || '').trim().slice(0, 500) ||
    `Independent ${input.sport} athlete (${playingPosition}) from ${city}, ${district}, ${state}.`;
  const safePhoto =
    input.photoUrl && input.photoUrl.length <= 180000 ? input.photoUrl : undefined;

  const phoneRegRef = doc(db, 'phoneRegistry', validated.phoneHash);
  const userRef = doc(db, 'users', user.uid);
  const privateRef = doc(db, 'users', user.uid, 'private', 'profile');
  const athleteRef = doc(db, 'athletes', user.uid);
  const athleteProfileRef = doc(db, 'athleteProfiles', user.uid);

  await runTransaction(db, async (tx) => {
    const existingPhoneSnap = await tx.get(phoneRegRef);
    if (existingPhoneSnap.exists() && existingPhoneSnap.data()?.uid !== user.uid) {
      throw new Error('DUPLICATE_PHONE_NUMBER');
    }

    const existingUserSnap = await tx.get(userRef);
    if (existingUserSnap.exists()) {
      throw new Error('ACCOUNT_ALREADY_EXISTS');
    }

    tx.set(phoneRegRef, {
      uid: user.uid,
      phoneHash: validated.phoneHash,
      createdAt: serverTimestamp(),
    });

    tx.set(userRef, {
      uid: user.uid,
      role: 'athlete',
      verificationStatus: 'ACTIVE',
      canPublishPaidEvents: false,
      authMethod,
      displayName: validated.fullName.slice(0, 80),
      sport: input.sport,
      city: city.slice(0, 60),
      state: state.slice(0, 60),
      ageGroup: validated.ageGroup,
      isMinor: validated.isMinor,
      guardianConsentVerified: !validated.isMinor,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    tx.set(privateRef, {
      uid: user.uid,
      email: validated.email.slice(0, 160),
      phone: validated.normalizedPhone.slice(0, 24),
      phoneVerified: false,
      authMethod,
      registrationDate: registrationDateIso,
      dateOfBirth: validated.dateOfBirth,
      gender: input.gender,
      playingPosition: playingPosition.slice(0, 120),
      district: district.slice(0, 80),
      athleteCategory: categoryLabel.slice(0, 40),
      guardianConsentGiven: !validated.isMinor,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const athPayload = {
      uid: user.uid,
      name: validated.fullName.slice(0, 80),
      sport: input.sport,
      category: categoryLabel.slice(0, 40),
      discipline: `${input.sport} · ${playingPosition}`.slice(0, 100),
      playingPosition: playingPosition.slice(0, 120),
      gender: input.gender,
      authMethod,
      phoneVerified: false,
      emailVerified,
      city: city.slice(0, 60),
      state: state.slice(0, 60),
      age: validated.age,
      ageGroup: validated.ageGroup,
      dateOfBirth: validated.dateOfBirth,
      isMinor: validated.isMinor,
      guardianConsentApproved: !validated.isMinor,
      privacyTier: 'Verified Scouts Only',
      ...(safePhoto ? { photoUrl: safePhoto } : {}),
      club: input.club?.trim().slice(0, 100) || 'Independent Athlete',
      availability: 'Open for Trials',
      personalBest: input.personalBest?.trim().slice(0, 60) || 'Baseline Logged',
      bio: bioText,
      verified: emailVerified,
      restrictedDiscovery: validated.isMinor,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    tx.set(athleteRef, athPayload);
    tx.set(athleteProfileRef, athPayload);
  });
}

export async function completeGoogleAthleteRegistration(
  input: AthleteRegistrationInput
): Promise<AuthenticatedSession> {
  const user = auth.currentUser;
  if (!user || !user.email) {
    throw new Error('Please sign in with Google first before completing your athlete profile.');
  }

  const validated = await validateAthleteRegistrationOnServer({
    fullName: input.fullName,
    authMethod: 'google',
    email: user.email,
    phone: input.phone,
    dateOfBirth: input.dateOfBirth,
    gender: input.gender,
    sport: input.sport,
    playingPosition: input.playingPosition,
    city: input.city,
    state: input.state,
    bio: input.bio,
  });

  interactiveAuthDepth += 1;
  try {
    if (validated.fullName && user.displayName !== validated.fullName) {
      await updateProfile(user, { displayName: validated.fullName }).catch(() => undefined);
    }

    try {
      await persistAthleteProfileTransaction({
        user,
        authMethod: 'google',
        emailVerified: Boolean(user.emailVerified),
        input,
        validated,
      });
    } catch (err) {
      if (err instanceof Error && err.message === 'DUPLICATE_PHONE_NUMBER') {
        throw new Error(
          'This mobile number is already registered with another athlete account. Please enter a different mobile number.'
        );
      }
      if (err instanceof Error && err.message === 'ACCOUNT_ALREADY_EXISTS') {
        googleAthleteOnboardingActive = false;
        return await resolveCurrentUserSession(user, 'athlete');
      }
      handleFirestoreError(err, OperationType.CREATE, `users/${user.uid}`);
    }

    googleAthleteOnboardingActive = false;

    const welcomeNotifId = `ntf_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    await setDoc(doc(db, 'notifications', welcomeNotifId), {
      recipientUid: user.uid,
      actorUid: user.uid,
      relatedId: user.uid,
      title: 'Welcome to Khelvexa Athletics',
      description: `Google profile linked (${validated.email}). Mobile number ${validated.normalizedPhone} saved (Mobile Number – Not Verified).`,
      category: 'system',
      targetRoute: 'dashboard',
      read: false,
      createdAt: serverTimestamp(),
    }).catch(() => undefined);

    await appendAuditLog({
      actorUid: user.uid,
      actorEmail: validated.email,
      actorRole: 'athlete',
      action: 'ATHLETE_REGISTERED',
      targetType: 'user',
      targetId: user.uid,
      summary: `Registered athlete via Google Sign-In (${input.sport}, ${input.playingPosition}, ${input.city}, ${input.state}, age ${validated.age}).`,
    });

    return await resolveCurrentUserSession(user, 'athlete');
  } catch (error) {
    throw new Error(formatFirebaseAuthError(error));
  } finally {
    interactiveAuthDepth = Math.max(0, interactiveAuthDepth - 1);
  }
}

export async function registerAthleteWithEmailPassword(
  input: AthleteRegistrationInput
): Promise<AuthenticatedSession> {
  const password = input.password || '';
  if (password.length < 6) {
    throw new Error('Password must be at least 6 characters long.');
  }

  const validated = await validateAthleteRegistrationOnServer({
    fullName: input.fullName,
    authMethod: 'email_password',
    email: input.email,
    phone: input.phone,
    dateOfBirth: input.dateOfBirth,
    gender: input.gender,
    sport: input.sport,
    playingPosition: input.playingPosition,
    city: input.city,
    state: input.state,
    bio: input.bio,
  });

  interactiveAuthDepth += 1;
  try {
    await setPersistence(auth, browserLocalPersistence);
    const cred = await createUserWithEmailAndPassword(auth, validated.email, password);
    const user = cred.user;

    try {
      await updateProfile(user, { displayName: validated.fullName });
      await persistAthleteProfileTransaction({
        user,
        authMethod: 'email_password',
        emailVerified: false,
        input,
        validated,
      });
    } catch (txErr) {
      // Roll back the orphaned Firebase Auth user if mobile number uniqueness or Firestore setup fails
      await deleteUser(user).catch(() => signOut(auth).catch(() => undefined));
      if (txErr instanceof Error && txErr.message === 'DUPLICATE_PHONE_NUMBER') {
        throw new Error('This mobile number is already registered with another athlete account.');
      }
      if (txErr instanceof Error && txErr.message === 'ACCOUNT_ALREADY_EXISTS') {
        throw new Error('An athlete account already exists for this email. Please Sign In instead.');
      }
      handleFirestoreError(txErr, OperationType.CREATE, `users/${user.uid}`);
    }

    await sendEmailVerification(user).catch(() => undefined);

    const welcomeNotifId = `ntf_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    await setDoc(doc(db, 'notifications', welcomeNotifId), {
      recipientUid: user.uid,
      actorUid: user.uid,
      relatedId: user.uid,
      title: 'Verify Your Email Address',
      description: `Verification link sent to ${validated.email}. Mobile number ${validated.normalizedPhone} saved (Mobile Number – Not Verified).`,
      category: 'system',
      targetRoute: 'dashboard',
      read: false,
      createdAt: serverTimestamp(),
    }).catch(() => undefined);

    await appendAuditLog({
      actorUid: user.uid,
      actorEmail: validated.email,
      actorRole: 'athlete',
      action: 'ATHLETE_REGISTERED',
      targetType: 'user',
      targetId: user.uid,
      summary: `Registered athlete via Email & Password (${input.sport}, ${input.playingPosition}, ${input.city}, ${input.state}, age ${validated.age}).`,
    });

    return await resolveCurrentUserSession(user, 'athlete');
  } catch (error) {
    throw new Error(formatFirebaseAuthError(error));
  } finally {
    interactiveAuthDepth = Math.max(0, interactiveAuthDepth - 1);
  }
}

export const registerAthleteAccount = registerAthleteWithEmailPassword;

export async function registerScoutAccount(
  input: ScoutRegistrationInput
): Promise<AuthenticatedSession> {
  const fullName = input.fullName.trim();
  const phone = input.phone.trim();
  if (fullName.length < 2) {
    throw new Error('Full name must be at least 2 characters.');
  }
  if (phone.length < 6) {
    throw new Error('Please enter a valid phone number (at least 6 characters).');
  }
  if (input.location.trim().length < 2) {
    throw new Error('Please enter your city and state.');
  }
  if (input.verificationPath === 'organisation' && !(input.organisationName && input.organisationName.trim().length >= 2)) {
    throw new Error('Organisation-affiliated scouts must specify their organisation or academy name.');
  }

  const emailCheck = validateEmailDomain(input.email);
  if (!emailCheck.valid) {
    throw new Error(emailCheck.error || 'Please enter a valid email address.');
  }

  interactiveAuthDepth += 1;
  try {
    await setPersistence(auth, browserLocalPersistence);
    const cred = await createUserWithEmailAndPassword(
      auth,
      input.email.trim(),
      input.password
    );
    const user = cred.user;
    await updateProfile(user, { displayName: fullName });
    await sendEmailVerification(user).catch(() => undefined);

    const { city, state } = parseLocationParts(input.location);
    const orgLabel = (
      input.organisationName?.trim() ||
      (input.verificationPath === 'independent' ? 'Independent Athletics Scout' : 'Affiliated Athletics Body')
    ).slice(0, 120);
    const expertiseList = toStringArray(input.scoutingExpertise);
    const normalizedExpertise =
      expertiseList.length > 0 ? expertiseList.slice(0, 20) : [input.sportSpecialisation];
    const achievementsList = toStringArray(input.achievements).slice(0, 20);
    const certificationsList = toStringArray(input.certifications).slice(0, 20);
    const geoCoverageList = toStringArray(input.geographicalCoverage).slice(0, 20);
    const geoCoverageLabel = geoCoverageList.join(', ').slice(0, 200);
    const expertiseJson = JSON.stringify(normalizedExpertise).slice(0, 950);
    const safePhoto =
      input.applicantPhotoUrl && input.applicantPhotoUrl.length <= 180000
        ? input.applicantPhotoUrl
        : undefined;

    // Zero-storage Verify-and-Discard: build lightweight (~1 KB) JSON report only (0 file bytes stored)
    const zeroReport = input.zeroStorageReport || {
      status: 'READY_FOR_ADMIN_CHECK' as const,
      applicantRole: 'scout' as const,
      extractedDetails: {
        fileName: input.documentAttachment?.fileName?.slice(0, 120) || 'metadata-only',
        mimeType: input.documentAttachment?.mimeType?.slice(0, 60) || 'text/plain',
        byteSizeDiscarded: input.documentAttachment?.sizeBytes || 0,
        holderNameExtracted: 'Manual admin check required',
        dobExtracted: 'N/A',
        organisationRef: orgLabel,
        identityDocRef: input.identityDocRef.trim().slice(0, 120),
      },
      consistencyChecks: [
        {
          field: 'Profile & Document Metadata',
          status: 'PARTIAL' as const,
          note: 'Zero-storage metadata queued for human administrator review.',
        },
      ],
      suspiciousFlags: [] as string[],
    };

    try {
      await setDoc(doc(db, 'users', user.uid), {
        uid: user.uid,
        role: 'scout',
        verificationStatus: 'PENDING_VERIFICATION',
        verified: false,
        canPublishPaidEvents: false,
        displayName: fullName.slice(0, 80),
        sport: input.sportSpecialisation,
        scoutingExpertise: normalizedExpertise,
        ...(achievementsList.length > 0 ? { achievements: achievementsList } : {}),
        ...(certificationsList.length > 0 ? { certifications: certificationsList } : {}),
        ...(geoCoverageList.length > 0 ? { geographicalCoverage: geoCoverageList } : {}),
        city,
        state,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      await setDoc(doc(db, 'users', user.uid, 'private', 'profile'), {
        uid: user.uid,
        email: input.email.trim(),
        phone: phone.slice(0, 24),
        verificationPath: input.verificationPath,
        organisationName: orgLabel,
        ...(input.designation ? { designation: input.designation.trim().slice(0, 120) } : {}),
        scoutingExpertiseJson: expertiseJson,
        scoutingExpertise: normalizedExpertise,
        ...(achievementsList.length > 0 ? { achievements: achievementsList } : {}),
        ...(certificationsList.length > 0 ? { certifications: certificationsList } : {}),
        ...(geoCoverageList.length > 0 ? { geographicalCoverage: geoCoverageList } : {}),
        ...(input.authorisationLetterRef
          ? { authorisationLetterRef: input.authorisationLetterRef.trim().slice(0, 200) }
          : {}),
        ...(input.supportingCredentials
          ? { supportingCredentials: input.supportingCredentials.trim().slice(0, 400) }
          : {}),
        ...(safePhoto ? { applicantPhotoUrl: safePhoto } : {}),
        experienceSummary: input.experienceSummary.trim().slice(0, 500),
        identityDocRef: input.identityDocRef.trim().slice(0, 200),
        professionalEvidence: input.professionalEvidence.trim().slice(0, 400),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      await setDoc(doc(db, 'scoutProfiles', user.uid), {
        uid: user.uid,
        displayName: fullName.slice(0, 80),
        verificationPath: input.verificationPath,
        sportSpecialisation: input.sportSpecialisation,
        scoutingExpertiseJson: expertiseJson,
        scoutingExpertise: normalizedExpertise,
        ...(achievementsList.length > 0 ? { achievements: achievementsList } : {}),
        ...(certificationsList.length > 0 ? { certifications: certificationsList } : {}),
        ...(input.designation ? { designation: input.designation.trim().slice(0, 120) } : {}),
        ...(geoCoverageList.length > 0 ? { geographicalCoverage: geoCoverageList } : {}),
        ...(safePhoto ? { photoUrl: safePhoto } : {}),
        city,
        state,
        organisationName: orgLabel,
        verificationStatus: 'PENDING_VERIFICATION',
        verifiedBadge: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      // Write lightweight (~1 KB) zero-storage verification report to canonical verification_requests collection
      await setDoc(doc(db, 'verification_requests', user.uid), {
        subjectUid: user.uid,
        applicantName: fullName.slice(0, 100),
        applicantRole: 'scout',
        status: zeroReport.status,
        verificationPath: input.verificationPath,
        sportSpecialisation: input.sportSpecialisation,
        organisationName: orgLabel,
        location: input.location.trim().slice(0, 140),
        ...(input.designation ? { designation: input.designation.trim().slice(0, 120) } : {}),
        identityDocRef: input.identityDocRef.trim().slice(0, 200),
        ...(input.authorisationLetterRef
          ? { authorisationLetterRef: input.authorisationLetterRef.trim().slice(0, 200) }
          : {}),
        scoutingExpertise: normalizedExpertise,
        ...(achievementsList.length > 0 ? { achievements: achievementsList } : {}),
        ...(certificationsList.length > 0 ? { certifications: certificationsList } : {}),
        ...(geoCoverageList.length > 0 ? { geographicalCoverage: geoCoverageList } : {}),
        ...(input.supportingCredentials
          ? { supportingCredentials: input.supportingCredentials.trim().slice(0, 400) }
          : {}),
        experienceSummary: input.experienceSummary.trim().slice(0, 600),
        professionalEvidence: input.professionalEvidence.trim().slice(0, 600),
        extractedDetails: zeroReport.extractedDetails,
        consistencyChecks: zeroReport.consistencyChecks.slice(0, 16),
        suspiciousFlags: zeroReport.suspiciousFlags.slice(0, 16),
        zeroStorageConfirmed: true,
        rawFileBytesStored: 0,
        submittedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      // Mirror lightweight metadata (no base64/binary files) to legacy verification collections
      const verPayload = {
        subjectUid: user.uid,
        subjectName: fullName.slice(0, 80),
        subjectRole: 'scout',
        verificationPath: input.verificationPath,
        applicantEmail: input.email.trim().slice(0, 160),
        applicantPhone: phone.slice(0, 24),
        ...(input.designation ? { designation: input.designation.trim().slice(0, 120) } : {}),
        scoutingExpertiseJson: expertiseJson,
        ...(geoCoverageLabel ? { geographicalCoverage: geoCoverageLabel } : {}),
        ...(input.authorisationLetterRef
          ? { authorisationLetterRef: input.authorisationLetterRef.trim().slice(0, 200) }
          : {}),
        ...(input.supportingCredentials
          ? { supportingCredentials: input.supportingCredentials.trim().slice(0, 400) }
          : {}),
        organisationName: orgLabel,
        experienceSummary: input.experienceSummary.trim().slice(0, 600),
        professionalEvidence: input.professionalEvidence.trim().slice(0, 600),
        sport: input.sportSpecialisation,
        claimTitle: `Scout (${input.verificationPath === 'organisation' ? 'Organisation' : 'Independent'}) · ${orgLabel}`.slice(0, 140),
        documentHash: input.identityDocRef.trim().slice(0, 64),
        status: 'Pending Review',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      await Promise.all([
        setDoc(doc(db, 'verifications', user.uid), verPayload).catch(() => undefined),
        setDoc(doc(db, 'verificationRequests', user.uid), verPayload).catch(() => undefined),
      ]);

      await appendAuditLog({
        actorUid: user.uid,
        actorEmail: input.email.trim(),
        actorRole: 'scout',
        action: 'SCOUT_VERIFICATION_SUBMITTED',
        targetType: 'verification',
        targetId: user.uid,
        summary: `Scout application submitted (${input.verificationPath}, zero-storage report: ${zeroReport.status}).`,
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `users/${user.uid}`);
    }

    return await resolveCurrentUserSession(user, 'scout');
  } catch (error) {
    throw new Error(formatFirebaseAuthError(error));
  } finally {
    interactiveAuthDepth = Math.max(0, interactiveAuthDepth - 1);
  }
}

export async function registerOrganiserAccount(
  input: OrganiserRegistrationInput
): Promise<AuthenticatedSession> {
  const fullName = input.fullName.trim();
  const phone = input.phone.trim();
  if (fullName.length < 2) {
    throw new Error('Full name must be at least 2 characters.');
  }
  if (phone.length < 6) {
    throw new Error('Please enter a valid phone number (at least 6 characters).');
  }
  if (input.location.trim().length < 2) {
    throw new Error('Please enter your city and state.');
  }

  interactiveAuthDepth += 1;
  try {
    await setPersistence(auth, browserLocalPersistence);
    const cred = await createUserWithEmailAndPassword(
      auth,
      input.email.trim(),
      input.password
    );
    const user = cred.user;
    await updateProfile(user, { displayName: fullName });
    await sendEmailVerification(user);

    const { city, state } = parseLocationParts(input.location);
    const orgLabel = (input.organisationName?.trim() || 'Independent Organiser').slice(0, 120);

    try {
      await setDoc(doc(db, 'users', user.uid), {
        uid: user.uid,
        role: 'organiser',
        verificationStatus: 'PENDING_VERIFICATION',
        canPublishPaidEvents: false,
        displayName: fullName.slice(0, 80),
        city,
        state,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      await setDoc(doc(db, 'users', user.uid, 'private', 'profile'), {
        uid: user.uid,
        email: input.email.trim(),
        phone: phone.slice(0, 24),
        organisationName: orgLabel,
        organiserCategory: input.organiserCategory.trim().slice(0, 60),
        experienceSummary: input.experienceSummary.trim().slice(0, 500),
        identityDocRef: input.identityDocRef.trim().slice(0, 200),
        organisationProof: (input.organisationProof?.trim() || 'Not provided').slice(0, 400),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      await setDoc(doc(db, 'organiserProfiles', user.uid), {
        uid: user.uid,
        displayName: fullName.slice(0, 80),
        organisationName: orgLabel,
        organiserCategory: input.organiserCategory.trim().slice(0, 60),
        city,
        state,
        verificationStatus: 'PENDING_VERIFICATION',
        canPublishPaidEvents: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      const verPayload = {
        subjectUid: user.uid,
        subjectName: fullName.slice(0, 80),
        subjectRole: 'organiser',
        applicantEmail: input.email.trim().slice(0, 160),
        applicantPhone: phone.slice(0, 24),
        organisationName: orgLabel,
        experienceSummary: input.experienceSummary.trim().slice(0, 600),
        professionalEvidence: (input.organisationProof?.trim() || 'Not provided').slice(0, 600),
        sport: '100m Sprint',
        claimTitle: `Event Organiser · ${orgLabel}`.slice(0, 140),
        documentHash: input.identityDocRef.trim().slice(0, 64),
        status: 'Pending Review',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      await setDoc(doc(db, 'verifications', user.uid), verPayload);
      await setDoc(doc(db, 'verificationRequests', user.uid), verPayload);
      await appendAuditLog({
        actorUid: user.uid,
        actorEmail: input.email.trim(),
        actorRole: 'organiser',
        action: 'ORGANISER_VERIFICATION_SUBMITTED',
        targetType: 'verification',
        targetId: user.uid,
        summary: `Event organiser verification queued for ${orgLabel}.`,
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `users/${user.uid}`);
    }

    return await resolveCurrentUserSession(user, 'organiser');
  } catch (error) {
    throw new Error(formatFirebaseAuthError(error));
  } finally {
    interactiveAuthDepth = Math.max(0, interactiveAuthDepth - 1);
  }
}

function hydrateVerificationTicket(
  id: string,
  data: Record<string, unknown>,
  sourceCollection: VerificationQueueItem['sourceCollection'] = 'verificationRequests'
): VerificationQueueItem {
  let aiReport: ScoutAiVerificationReport | undefined;
  if (typeof data.aiReportJson === 'string') {
    try {
      aiReport = JSON.parse(data.aiReportJson) as ScoutAiVerificationReport;
    } catch {
      aiReport = undefined;
    }
  }
  const scoutingExpertise = toStringArray(
    data.scoutingExpertise ?? data.scoutingExpertiseJson
  );
  const achievements = toStringArray(data.achievements);
  const certifications = toStringArray(data.certifications);
  const geoRaw = data.geographicalCoverage;
  const geographicalCoverage = Array.isArray(geoRaw)
    ? toStringArray(geoRaw)
    : geoRaw
      ? String(geoRaw)
      : undefined;
  const applicantRole =
    data.applicantRole === 'athlete' || data.applicantRole === 'scout'
      ? data.applicantRole
      : data.subjectRole === 'athlete'
        ? 'athlete'
        : data.subjectRole === 'scout'
          ? 'scout'
          : undefined;
  const subjectRole: VerificationQueueItem['subjectRole'] =
    (data.subjectRole as VerificationQueueItem['subjectRole']) ??
    applicantRole ??
    'scout';
  const rawName = String(data.applicantName ?? data.subjectName ?? 'Applicant');
  const rawSport = String(data.sport ?? data.sportSpecialisation ?? '100m Sprint');
  const extractedDetails =
    data.extractedDetails && typeof data.extractedDetails === 'object'
      ? (data.extractedDetails as Record<string, unknown>)
      : undefined;
  const consistencyChecks = Array.isArray(data.consistencyChecks)
    ? (data.consistencyChecks as VerificationQueueItem['consistencyChecks'])
    : undefined;
  const suspiciousFlags = toStringArray(data.suspiciousFlags);

  return {
    id,
    sourceCollection,
    subjectUid: String(data.subjectUid ?? id),
    subjectRole,
    applicantRole,
    verificationPath: data.verificationPath as ScoutVerificationPath | undefined,
    applicantEmail: data.applicantEmail ? String(data.applicantEmail) : undefined,
    applicantPhone: data.applicantPhone ? String(data.applicantPhone) : undefined,
    applicantPhotoUrl: data.applicantPhotoUrl ? String(data.applicantPhotoUrl) : undefined,
    designation: data.designation ? String(data.designation) : undefined,
    scoutingExpertise: scoutingExpertise.length > 0 ? scoutingExpertise : undefined,
    achievements: achievements.length > 0 ? achievements : undefined,
    certifications: certifications.length > 0 ? certifications : undefined,
    geographicalCoverage,
    authorisationLetterRef: data.authorisationLetterRef
      ? String(data.authorisationLetterRef)
      : undefined,
    supportingCredentials: data.supportingCredentials
      ? String(data.supportingCredentials)
      : undefined,
    organisationName: data.organisationName ? String(data.organisationName) : undefined,
    experienceSummary: data.experienceSummary ? String(data.experienceSummary) : undefined,
    professionalEvidence: data.professionalEvidence ? String(data.professionalEvidence) : undefined,
    documentUrl: data.documentUrl ? String(data.documentUrl) : undefined,
    privateDocumentDataUrl: data.privateDocumentDataUrl
      ? String(data.privateDocumentDataUrl)
      : undefined,
    documentAttachmentName: data.documentAttachmentName
      ? String(data.documentAttachmentName)
      : extractedDetails?.fileName
        ? String(extractedDetails.fileName)
        : undefined,
    documentMimeType: data.documentMimeType
      ? String(data.documentMimeType)
      : extractedDetails?.mimeType
        ? String(extractedDetails.mimeType)
        : undefined,
    athleteName: rawName,
    sport: rawSport as SupportedSport,
    claimTitle: String(
      data.claimTitle ??
        (applicantRole === 'athlete'
          ? 'Athlete Zero-Storage Identity Verification'
          : `Scout Verification (${data.organisationName ? String(data.organisationName) : 'Independent'})`)
    ),
    submittedAt: 'Live Firestore',
    documentHash: String(data.documentHash ?? data.identityDocRef ?? 'ZERO-STORAGE-REPORT'),
    aiMatchScore: Number(data.aiReadinessScore ?? aiReport?.readinessScore ?? 0),
    aiReport,
    extractedDetails,
    consistencyChecks,
    suspiciousFlags: suspiciousFlags.length > 0 ? suspiciousFlags : undefined,
    zeroStorageConfirmed: Boolean(data.zeroStorageConfirmed),
    reconsiderationNote: data.reconsiderationNote ? String(data.reconsiderationNote) : undefined,
    additionalDocsNote: data.additionalDocsNote ? String(data.additionalDocsNote) : undefined,
    adminDecisionNote: data.adminDecisionNote ? String(data.adminDecisionNote) : undefined,
    reviewedByUid: data.reviewedByUid ? String(data.reviewedByUid) : undefined,
    reviewedByEmail: data.reviewedByEmail ? String(data.reviewedByEmail) : undefined,
    status: (data.status as VerificationQueueItem['status']) ?? 'READY_FOR_ADMIN_CHECK',
  };
}

export async function fetchMyScoutVerificationTicket(
  uid: string
): Promise<VerificationQueueItem | null> {
  try {
    let snap = await getDoc(doc(db, 'verificationRequests', uid));
    if (!snap.exists()) {
      snap = await getDoc(doc(db, 'verifications', uid));
    }
    if (!snap.exists()) return null;
    return hydrateVerificationTicket(snap.id, snap.data() as Record<string, unknown>);
  } catch {
    return null;
  }
}

export async function submitScoutReconsideration(params: {
  session: AuthenticatedSession;
  reconsiderationNote: string;
  updatedEvidence: string;
  updatedDocRef: string;
  documentUrl?: string;
  documentAttachment?: ScoutDocumentAttachment;
}): Promise<{ ticket: VerificationQueueItem | null; aiWarning?: string }> {
  const analysis = await analyzeScoutApplicationWithGemini({
    applicantName: params.session.displayName,
    verificationPath: params.session.verificationPath || 'independent',
    location: `${params.session.city || 'India'}, ${params.session.state || 'India'}`,
    sportSpecialisation: params.session.sport || '100m Sprint',
    scoutingExpertise: params.session.scoutingExpertise as SupportedSport[] | undefined,
    designation: params.session.designation,
    geographicalCoverage: Array.isArray(params.session.geographicalCoverage)
      ? params.session.geographicalCoverage.join(', ')
      : params.session.geographicalCoverage,
    experienceSummary: params.session.experienceSummary || 'Athletics scouting credentials',
    organisationName: params.session.organisationName || 'Independent Athletics Scout',
    identityDocRef: params.updatedDocRef.trim(),
    authorisationLetterRef: params.session.authorisationLetterRef,
    supportingCredentials: params.session.supportingCredentials,
    professionalEvidence: params.updatedEvidence.trim(),
    additionalNotes: params.reconsiderationNote.trim(),
    document: params.documentAttachment,
  });

  const aiReportJson = analysis.report
    ? JSON.stringify(analysis.report).slice(0, 15500)
    : undefined;

  const safeDocPreview =
    params.documentAttachment?.previewDataUrl &&
    params.documentAttachment.previewDataUrl.length <= 180000
      ? params.documentAttachment.previewDataUrl
      : undefined;

  const updates: Record<string, unknown> = {
    documentHash: params.updatedDocRef.trim().slice(0, 64),
    professionalEvidence: params.updatedEvidence.trim().slice(0, 600),
    reconsiderationNote: params.reconsiderationNote.trim().slice(0, 800),
    additionalDocsNote: params.documentAttachment
      ? `Attached ${params.documentAttachment.fileName} (${params.documentAttachment.mimeType})`.slice(0, 400)
      : 'Updated textual evidence submitted for review',
    ...(params.documentUrl ? { documentUrl: params.documentUrl.slice(0, 500) } : {}),
    ...(safeDocPreview ? { privateDocumentDataUrl: safeDocPreview } : {}),
    ...(params.documentAttachment?.fileName
      ? { documentAttachmentName: params.documentAttachment.fileName.slice(0, 160) }
      : {}),
    ...(params.documentAttachment?.mimeType
      ? { documentMimeType: params.documentAttachment.mimeType.slice(0, 80) }
      : {}),
    ...(analysis.report ? { aiReadinessScore: analysis.report.readinessScore } : {}),
    ...(aiReportJson ? { aiReportJson } : {}),
    status: 'Pending Review',
    updatedAt: serverTimestamp(),
  };

  for (const colName of ['verificationRequests', 'verifications'] as const) {
    try {
      const ref = doc(db, colName, params.session.uid);
      const snap = await getDoc(ref);
      if (snap.exists()) {
        await updateDoc(ref, updates);
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `${colName}/${params.session.uid}`);
    }
  }

  await appendAuditLog({
    actorUid: params.session.uid,
    actorEmail: params.session.email,
    actorRole: 'scout',
    action: 'SCOUT_RECONSIDERATION_SUBMITTED',
    targetType: 'verification',
    targetId: params.session.uid,
    summary: `Submitted additional verification evidence & reconsideration request. AI triage: ${analysis.report ? analysis.report.recommendation : 'manual check queued'}.`,
  });

  const ticket = await fetchMyScoutVerificationTicket(params.session.uid);
  return { ticket, aiWarning: analysis.warning };
}

export async function sendPasswordReset(email: string): Promise<void> {
  try {
    await sendPasswordResetEmail(auth, email.trim());
  } catch (error) {
    throw new Error(formatFirebaseAuthError(error));
  }
}

export async function resendVerificationEmail(): Promise<void> {
  if (!auth.currentUser) {
    throw new Error('No signed-in user found.');
  }
  try {
    await sendEmailVerification(auth.currentUser);
  } catch (error) {
    throw new Error(formatFirebaseAuthError(error));
  }
}

export async function refreshVerificationStatus(): Promise<AuthenticatedSession | null> {
  if (!auth.currentUser) return null;
  await reload(auth.currentUser);
  return await resolveCurrentUserSession(auth.currentUser);
}

export async function verifyAdminSessionOnServer(): Promise<{
  authorized: boolean;
  error?: string;
  starterTierCapabilities?: {
    idTokenVerification: boolean;
    firestoreRulesEnforcement: boolean;
    adminSdkIamManagement: boolean;
    tokenRevocationCheck: boolean;
  };
}> {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    return { authorized: false, error: 'No active authenticated Firebase session.' };
  }
  type AdminCheckPayload = {
    authorized?: boolean;
    error?: string;
    starterTierCapabilities?: {
      idTokenVerification: boolean;
      firestoreRulesEnforcement: boolean;
      adminSdkIamManagement: boolean;
      tokenRevocationCheck: boolean;
    };
  };
  try {
    const idToken = await currentUser.getIdToken(true);

    const attempts: Array<() => Promise<Response>> = [
      () =>
        fetch('/api/admin/session-check', {
          method: 'GET',
          credentials: 'same-origin',
          headers: {
            Accept: 'application/json',
            Authorization: `Bearer ${idToken}`,
          },
        }),
      () =>
        fetch('/api/admin/session-check', {
          method: 'GET',
          credentials: 'same-origin',
          headers: {
            Accept: 'application/json',
            'X-Firebase-Auth': idToken,
          },
        }),
      () =>
        fetch('/api/admin/session-check', {
          method: 'POST',
          credentials: 'same-origin',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
            'X-Firebase-Auth': idToken,
          },
          body: JSON.stringify({ idToken }),
        }),
    ];

    let lastRes: Response | null = null;
    let lastHtml = '';
    for (const runAttempt of attempts) {
      const res = await runAttempt();
      const parsed = await parseJsonOrDetectHtml403<AdminCheckPayload>(
        res,
        '/api/admin/session-check'
      );
      if (!parsed.html403) {
        if (!res.ok || !parsed.data.authorized) {
          return {
            authorized: false,
            error: parsed.data.error || 'Server-side administrator authorization failed.',
          };
        }
        return {
          authorized: true,
          starterTierCapabilities: parsed.data.starterTierCapabilities,
        };
      }
      lastRes = res;
      lastHtml = parsed.rawText;
    }

    if (lastRes) {
      await explainHtml403Error(lastRes, lastHtml, '/api/admin/session-check');
    }
    return {
      authorized: false,
      error: 'Server-side administrator authorization failed.',
    };
  } catch (err) {
    return {
      authorized: false,
      error: err instanceof Error ? err.message : 'Unable to reach server authorization check.',
    };
  }
}

export async function logoutAccount(): Promise<void> {
  try {
    if (typeof window !== 'undefined') {
      localStorage.removeItem('khelvexa_session_issued_at');
    }
  } catch {
    // Ignore localStorage restrictions
  }
  await signOut(auth);
}

/* ==================== SETTINGS & ACCOUNT SECURITY ==================== */

export async function loadUserSettings(uid: string): Promise<UserSettingsPreferences> {
  try {
    const snap = await getDoc(doc(db, 'users', uid, 'private', 'settings'));
    if (snap.exists()) {
      const data = snap.data() as Record<string, unknown>;
      if (typeof data.settingsJson === 'string') {
        const parsed = JSON.parse(data.settingsJson) as Partial<UserSettingsPreferences>;
        return {
          ...DEFAULT_USER_SETTINGS,
          ...parsed,
          accessibility: {
            ...DEFAULT_USER_SETTINGS.accessibility,
            ...(parsed.accessibility ?? {}),
          },
          privacy: {
            ...DEFAULT_USER_SETTINGS.privacy,
            ...(parsed.privacy ?? {}),
          },
          notifications: {
            ...DEFAULT_USER_SETTINGS.notifications,
            ...(parsed.notifications ?? {}),
          },
        };
      }
    }
  } catch {
    // Fallback cleanly to localStorage mirror
  }

  try {
    const raw = localStorage.getItem(`${SETTINGS_STORAGE_PREFIX}${uid}`);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<UserSettingsPreferences>;
      return {
        ...DEFAULT_USER_SETTINGS,
        ...parsed,
        accessibility: {
          ...DEFAULT_USER_SETTINGS.accessibility,
          ...(parsed.accessibility ?? {}),
        },
        privacy: {
          ...DEFAULT_USER_SETTINGS.privacy,
          ...(parsed.privacy ?? {}),
        },
        notifications: {
          ...DEFAULT_USER_SETTINGS.notifications,
          ...(parsed.notifications ?? {}),
        },
      };
    }
  } catch {
    // Ignore localStorage parse error
  }

  return DEFAULT_USER_SETTINGS;
}

export async function saveUserSettings(
  uid: string,
  role: UserRole,
  settings: UserSettingsPreferences
): Promise<void> {
  try {
    localStorage.setItem(`${SETTINGS_STORAGE_PREFIX}${uid}`, JSON.stringify(settings));
  } catch {
    // Ignore storage quota issues
  }

  try {
    await setDoc(doc(db, 'users', uid, 'private', 'settings'), {
      uid,
      theme: settings.theme,
      language: settings.language,
      settingsJson: JSON.stringify(settings).slice(0, 7800),
      ...(settings.sessionsInvalidatedAfter
        ? { sessionsInvalidatedAfter: settings.sessionsInvalidatedAfter }
        : {}),
      ...(settings.deletionRequestedAt
        ? { deletionRequestedAt: settings.deletionRequestedAt }
        : {}),
      updatedAt: serverTimestamp(),
    });
    await appendAuditLog({
      actorUid: uid,
      actorRole: role,
      action: 'SETTINGS_UPDATED',
      targetType: 'settings',
      targetId: uid,
      summary: `Updated account preferences (theme: ${settings.theme}, language: ${settings.language}).`,
    });
  } catch {
    // Local cache preserves UX if user email is not verified or offline
  }
}

export async function changeAccountPassword(params: {
  currentPassword: string;
  newPassword: string;
  role: UserRole;
}): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.email) {
    throw new Error('Password updates require an active email/password account.');
  }
  const hasPasswordProvider = user.providerData.some((p) => p.providerId === 'password');
  if (!hasPasswordProvider) {
    throw new Error('This account uses Google Sign-In. Manage your password in Google Account settings.');
  }
  if (params.newPassword.length < 6) {
    throw new Error('New password must be at least 6 characters.');
  }
  try {
    const credential = EmailAuthProvider.credential(user.email, params.currentPassword);
    await reauthenticateWithCredential(user, credential);
    await updatePassword(user, params.newPassword);
    await appendAuditLog({
      actorUid: user.uid,
      actorRole: params.role,
      action: 'PASSWORD_CHANGED',
      targetType: 'security',
      targetId: user.uid,
      summary: 'User reauthenticated and rotated account password.',
    });
  } catch (error) {
    throw new Error(formatFirebaseAuthError(error));
  }
}

export async function requestEmailAddressChange(params: {
  currentPassword: string;
  newEmail: string;
  role: UserRole;
}): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.email) {
    throw new Error('Active authenticated session required.');
  }
  const emailCheck = validateEmailDomain(params.newEmail);
  if (!emailCheck.valid) {
    throw new Error(emailCheck.error || 'Please enter a valid email address.');
  }
  try {
    const hasPasswordProvider = user.providerData.some((p) => p.providerId === 'password');
    if (hasPasswordProvider && params.currentPassword) {
      const credential = EmailAuthProvider.credential(user.email, params.currentPassword);
      await reauthenticateWithCredential(user, credential);
    }
    await verifyBeforeUpdateEmail(user, params.newEmail.trim());
    await appendAuditLog({
      actorUid: user.uid,
      actorRole: params.role,
      action: 'EMAIL_CHANGE_VERIFICATION_SENT',
      targetType: 'security',
      targetId: user.uid,
      summary: `Verification link dispatched to update login email to ${params.newEmail.trim()}.`,
    });
  } catch (error) {
    const code =
      typeof error === 'object' && error !== null && 'code' in error
        ? String((error as { code: unknown }).code)
        : '';
    if (code === 'auth/requires-recent-login') {
      throw new Error('REQUIRES_RECENT_LOGIN');
    }
    throw new Error(formatFirebaseAuthError(error));
  }
}

export async function updateUserProfileDetails(params: {
  session: AuthenticatedSession;
  fullName: string;
  phone: string;
  dateOfBirth?: string;
  sport?: SupportedSport;
  playingPosition?: string;
  achievements?: string[];
  city: string;
  state: string;
  bio?: string;
}): Promise<AuthenticatedSession> {
  const user = auth.currentUser;
  if (!user) throw new Error('You must be signed in to update your profile.');

  const fullName = params.fullName.trim();
  const city = params.city.trim();
  const state = params.state.trim();
  if (fullName.length < 2 || fullName.length > 80) {
    throw new Error('Full name must be between 2 and 80 characters.');
  }
  if (city.length < 2 || state.length < 2) {
    throw new Error('City and State are required.');
  }

  // Server-side phone normalization & hash validation
  const phoneRes = await fetch('/api/athletes/phone-hash', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ phone: params.phone }),
  });
  const phoneJson = await safeParseJsonResponse<{
    valid?: boolean;
    normalizedPhone?: string;
    error?: string;
  }>(phoneRes, '/api/athletes/phone-hash');
  if (!phoneRes.ok || !phoneJson.valid || !phoneJson.normalizedPhone) {
    throw new Error(phoneJson.error || 'Please enter a valid mobile number.');
  }

  let dobResult: {
    dateOfBirth?: string;
    age?: number;
    ageGroup?: AgeGroup;
    isMinor?: boolean;
  } = {};
  if (params.dateOfBirth && params.dateOfBirth.trim()) {
    const dobRes = await fetch('/api/athletes/validate-dob', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ dateOfBirth: params.dateOfBirth.trim() }),
    });
    const dobJson = await safeParseJsonResponse<{
      valid?: boolean;
      dateOfBirth?: string;
      age?: number;
      ageGroup?: AgeGroup;
      isMinor?: boolean;
      error?: string;
    }>(dobRes, '/api/athletes/validate-dob');
    if (!dobRes.ok || !dobJson.valid) {
      throw new Error(dobJson.error || 'Invalid Date of Birth.');
    }
    dobResult = dobJson;
  }

  const achievements = toStringArray(params.achievements).slice(0, 20);
  const bio = (params.bio || '').trim().slice(0, 500);
  const playingPosition = (params.playingPosition || '').trim().slice(0, 120);

  await updateProfile(user, { displayName: fullName }).catch(() => undefined);

  await updateDoc(doc(db, 'users', user.uid), {
    displayName: fullName,
    ...(params.sport ? { sport: params.sport } : {}),
    city,
    state,
    ...(dobResult.ageGroup ? { ageGroup: dobResult.ageGroup } : {}),
    ...(typeof dobResult.isMinor === 'boolean' ? { isMinor: dobResult.isMinor } : {}),
    ...(achievements.length > 0 ? { achievements } : {}),
    updatedAt: serverTimestamp(),
  });

  await updateDoc(doc(db, 'users', user.uid, 'private', 'profile'), {
    phone: phoneJson.normalizedPhone,
    ...(dobResult.dateOfBirth ? { dateOfBirth: dobResult.dateOfBirth } : {}),
    ...(playingPosition ? { playingPosition } : {}),
    ...(achievements.length > 0 ? { achievements } : {}),
    updatedAt: serverTimestamp(),
  }).catch(() => undefined);

  if (params.session.role === 'athlete') {
    await updateDoc(doc(db, 'athletes', user.uid), {
      name: fullName,
      ...(params.sport ? { sport: params.sport } : {}),
      ...(playingPosition ? { playingPosition, discipline: playingPosition } : {}),
      city,
      state,
      ...(dobResult.dateOfBirth ? { dateOfBirth: dobResult.dateOfBirth } : {}),
      ...(typeof dobResult.age === 'number' ? { age: dobResult.age } : {}),
      ...(dobResult.ageGroup ? { ageGroup: dobResult.ageGroup } : {}),
      ...(typeof dobResult.isMinor === 'boolean' ? { isMinor: dobResult.isMinor } : {}),
      ...(bio ? { bio } : {}),
      updatedAt: serverTimestamp(),
    }).catch(() => undefined);
  }

  return await resolveCurrentUserSession(user, params.session.role);
}

export async function submitZeroStorageVerificationReport(params: {
  session: AuthenticatedSession;
  applicantRole: 'athlete' | 'scout';
  report: {
    status: 'READY_FOR_ADMIN_CHECK' | 'FLAGGED_FOR_ADMIN_REVIEW';
    extractedDetails: Record<string, unknown>;
    consistencyChecks: Array<{ field: string; status: 'MATCH' | 'PARTIAL' | 'MISMATCH' | 'MISSING'; note: string }>;
    suspiciousFlags: string[];
  };
  identityDocRef?: string;
}): Promise<void> {
  const user = auth.currentUser;
  if (!user) throw new Error('Sign in required to submit verification report.');
  const reqId = `${user.uid}_${params.applicantRole}`;
  const ref = doc(db, 'verification_requests', reqId);
  const existing = await getDoc(ref).catch(() => null);
  const payload = {
    subjectUid: user.uid,
    applicantName: (params.session.displayName || 'Applicant').slice(0, 100),
    applicantRole: params.applicantRole,
    status: params.report.status,
    ...(params.session.sport ? { sportSpecialisation: params.session.sport } : {}),
    ...(params.session.organisationName
      ? { organisationName: params.session.organisationName.slice(0, 140) }
      : {}),
    location: [params.session.city, params.session.state].filter(Boolean).join(', ').slice(0, 140),
    ...(params.identityDocRef ? { identityDocRef: params.identityDocRef.trim().slice(0, 200) } : {}),
    ...(params.session.scoutingExpertise?.length
      ? { scoutingExpertise: toStringArray(params.session.scoutingExpertise).slice(0, 20) }
      : {}),
    ...(params.session.achievements?.length
      ? { achievements: toStringArray(params.session.achievements).slice(0, 20) }
      : {}),
    ...(params.session.certifications?.length
      ? { certifications: toStringArray(params.session.certifications).slice(0, 20) }
      : {}),
    extractedDetails: params.report.extractedDetails,
    consistencyChecks: params.report.consistencyChecks.slice(0, 16),
    suspiciousFlags: params.report.suspiciousFlags.slice(0, 16),
    zeroStorageConfirmed: true,
    rawFileBytesStored: 0,
    updatedAt: serverTimestamp(),
  };

  if (existing && existing.exists()) {
    await updateDoc(ref, payload);
  } else {
    await setDoc(ref, { ...payload, submittedAt: serverTimestamp() });
  }
}

export function getAccountSecuritySnapshot(): {
  providers: string[];
  hasPasswordProvider: boolean;
  enrolledMfaCount: number;
  mfaFactors: Array<{ uid: string; factorId: string; displayName?: string }>;
  creationTime?: string;
  lastSignInTime?: string;
} {
  const user = auth.currentUser;
  if (!user) {
    return {
      providers: [],
      hasPasswordProvider: false,
      enrolledMfaCount: 0,
      mfaFactors: [],
    };
  }
  let mfaFactors: Array<{ uid: string; factorId: string; displayName?: string }> = [];
  try {
    mfaFactors = multiFactor(user).enrolledFactors.map((f) => ({
      uid: f.uid,
      factorId: f.factorId,
      displayName: f.displayName ?? undefined,
    }));
  } catch {
    mfaFactors = [];
  }
  const providers = user.providerData.map((p) => p.providerId);
  return {
    providers,
    hasPasswordProvider: providers.includes('password'),
    enrolledMfaCount: mfaFactors.length,
    mfaFactors,
    creationTime: user.metadata.creationTime,
    lastSignInTime: user.metadata.lastSignInTime,
  };
}

export async function invalidateOtherSessionsInProfile(
  uid: string,
  role: UserRole,
  currentSettings: UserSettingsPreferences
): Promise<UserSettingsPreferences> {
  const nowIso = new Date().toISOString();
  const nextSettings: UserSettingsPreferences = {
    ...currentSettings,
    sessionsInvalidatedAfter: nowIso,
  };
  await saveUserSettings(uid, role, nextSettings);
  await appendAuditLog({
    actorUid: uid,
    actorRole: role,
    action: 'OTHER_SESSIONS_REVOKED_MARKER',
    targetType: 'security',
    targetId: uid,
    summary: `Recorded session invalidation timestamp (${nowIso}). Note: IAM refresh token revocation requires upgraded Firebase Admin IAM.`,
  });
  return nextSettings;
}

export async function requestAccountDeletion(
  uid: string,
  role: UserRole,
  reason: string,
  currentSettings: UserSettingsPreferences
): Promise<UserSettingsPreferences> {
  const nowIso = new Date().toISOString();
  const nextSettings: UserSettingsPreferences = {
    ...currentSettings,
    deletionRequestedAt: nowIso,
    deletionReason: reason.trim().slice(0, 240) || 'User requested account deletion',
  };
  await saveUserSettings(uid, role, nextSettings);
  await appendAuditLog({
    actorUid: uid,
    actorRole: role,
    action: 'ACCOUNT_DELETION_REQUESTED',
    targetType: 'user',
    targetId: uid,
    summary: `Account deletion request logged (${nextSettings.deletionReason}).`,
  });
  return nextSettings;
}

/* ==================== ADMIN QUEUE & GOVERNANCE ==================== */

export async function fetchAdminVerificationTickets(): Promise<VerificationQueueItem[]> {
  try {
    const [zeroSnap, reqSnap, legacySnap] = await Promise.all([
      getDocs(query(collection(db, 'verification_requests'), limit(25))).catch(() => null),
      getDocs(query(collection(db, 'verificationRequests'), limit(25))).catch(() => null),
      getDocs(query(collection(db, 'verifications'), limit(25))).catch(() => null),
    ]);
    const byId = new Map<string, VerificationQueueItem>();
    legacySnap?.docs.forEach((d) => {
      byId.set(d.id, hydrateVerificationTicket(d.id, d.data() as Record<string, unknown>, 'verifications'));
    });
    reqSnap?.docs.forEach((d) => {
      byId.set(d.id, hydrateVerificationTicket(d.id, d.data() as Record<string, unknown>, 'verificationRequests'));
    });
    zeroSnap?.docs.forEach((d) => {
      byId.set(d.id, hydrateVerificationTicket(d.id, d.data() as Record<string, unknown>, 'verification_requests'));
    });
    return Array.from(byId.values());
  } catch {
    return [];
  }
}

export async function adminDecisionOnVerification(params: {
  adminUid?: string;
  adminEmail?: string;
  verificationId: string;
  subjectUid?: string;
  subjectRole?: 'athlete' | 'scout' | 'organiser';
  decision:
    | 'Approved'
    | 'Under Review'
    | 'Additional Information Required'
    | 'Rejected'
    | 'Suspended'
    | 'Flagged'
    | 'Needs Info';
  adminDecisionNote?: string;
}): Promise<void> {
  try {
    const noteTrimmed = params.adminDecisionNote?.trim().slice(0, 600);
    const zeroStatus =
      params.decision === 'Approved'
        ? 'APPROVED'
        : params.decision === 'Rejected' || params.decision === 'Suspended'
          ? 'REJECTED'
          : params.decision === 'Under Review'
            ? 'UNDER_REVIEW'
            : 'ADDITIONAL_INFO_REQUIRED';

    const zeroRef = doc(db, 'verification_requests', params.verificationId);
    const zeroSnap = await getDoc(zeroRef).catch(() => null);
    if (zeroSnap?.exists()) {
      await updateDoc(zeroRef, {
        status: zeroStatus,
        ...(noteTrimmed !== undefined ? { adminDecisionNote: noteTrimmed.slice(0, 500) } : {}),
        ...(params.adminUid ? { reviewedByUid: params.adminUid } : {}),
        reviewedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    for (const colName of ['verifications', 'verificationRequests'] as const) {
      const ref = doc(db, colName, params.verificationId);
      const snap = await getDoc(ref).catch(() => null);
      if (snap?.exists()) {
        await updateDoc(ref, {
          status: params.decision,
          ...(noteTrimmed !== undefined ? { adminDecisionNote: noteTrimmed } : {}),
          ...(params.adminUid ? { reviewedByUid: params.adminUid } : {}),
          ...(params.adminEmail ? { reviewedByEmail: params.adminEmail.slice(0, 160) } : {}),
          updatedAt: serverTimestamp(),
        });
      }
    }

    if (params.subjectUid) {
      if (params.subjectRole === 'athlete') {
        await updateDoc(doc(db, 'users', params.subjectUid), {
          verified: params.decision === 'Approved',
          updatedAt: serverTimestamp(),
        }).catch(() => undefined);
        await updateDoc(doc(db, 'athletes', params.subjectUid), {
          verified: params.decision === 'Approved',
          updatedAt: serverTimestamp(),
        }).catch(() => undefined);
      }

      if (params.subjectRole === 'scout' || params.subjectRole === 'organiser') {
        const nextAccountStatus: AccountVerificationStatus =
          params.decision === 'Approved'
            ? 'APPROVED'
            : params.decision === 'Under Review'
              ? 'UNDER_REVIEW'
              : params.decision === 'Additional Information Required' || params.decision === 'Needs Info'
                ? 'ADDITIONAL_INFO_REQUIRED'
                : params.decision === 'Suspended'
                  ? 'SUSPENDED'
                  : 'REJECTED';

        await updateDoc(doc(db, 'users', params.subjectUid), {
          verificationStatus: nextAccountStatus,
          verified: params.decision === 'Approved',
          canPublishPaidEvents:
            params.subjectRole === 'organiser' && params.decision === 'Approved',
          updatedAt: serverTimestamp(),
        });

        if (params.subjectRole === 'scout') {
          const spRef = doc(db, 'scoutProfiles', params.subjectUid);
          const spSnap = await getDoc(spRef);
          if (spSnap.exists()) {
            await updateDoc(spRef, {
              verificationStatus: nextAccountStatus,
              verifiedBadge: params.decision === 'Approved',
              updatedAt: serverTimestamp(),
            });
          }
        }

        if (params.subjectRole === 'organiser') {
          const opRef = doc(db, 'organiserProfiles', params.subjectUid);
          const opSnap = await getDoc(opRef);
          if (opSnap.exists()) {
            await updateDoc(opRef, {
              verificationStatus: nextAccountStatus,
              canPublishPaidEvents: params.decision === 'Approved',
              updatedAt: serverTimestamp(),
            });
          }
        }
      }
    }

    if (params.adminUid) {
      await appendAuditLog({
        actorUid: params.adminUid,
        actorEmail: params.adminEmail,
        actorRole: 'admin',
        action: `VERIFICATION_${params.decision.toUpperCase().replace(/\s+/g, '_')}`,
        targetType: 'verification',
        targetId: params.verificationId,
        summary: `Administrator set verification ${params.verificationId} (${params.subjectRole || 'applicant'}) to ${params.decision}${noteTrimmed ? ` — "${noteTrimmed.slice(0, 90)}"` : ''}.`,
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `verification_requests/${params.verificationId}`);
  }
}

export async function fetchAdminUsersList(): Promise<AdminUserSummary[]> {
  try {
    const [usersSnap, scoutsSnap, organisersSnap, athletesSnap] = await Promise.all([
      getDocs(query(collection(db, 'users'), limit(25))),
      getDocs(query(collection(db, 'scoutProfiles'), limit(25))).catch(() => null),
      getDocs(query(collection(db, 'organiserProfiles'), limit(25))).catch(() => null),
      getDocs(query(collection(db, 'athletes'), limit(25))).catch(() => null),
    ]);
    const scoutMeta = new Map<string, { org?: string; desig?: string }>();
    scoutsSnap?.docs.forEach((d) => {
      const sd = d.data() as Record<string, unknown>;
      scoutMeta.set(d.id, {
        org: sd.organisationName ? String(sd.organisationName) : undefined,
        desig: sd.designation ? String(sd.designation) : undefined,
      });
    });
    const orgMeta = new Map<string, string>();
    organisersSnap?.docs.forEach((d) => {
      const od = d.data() as Record<string, unknown>;
      if (od.organisationName) orgMeta.set(d.id, String(od.organisationName));
    });
    const athMeta = new Map<
      string,
      {
        age?: number;
        dob?: string;
        gender?: AthleteGender;
        phoneVerified?: boolean;
        emailVerified?: boolean;
      }
    >();
    athletesSnap?.docs.forEach((d) => {
      const ad = d.data() as Record<string, unknown>;
      athMeta.set(d.id, {
        age: typeof ad.age === 'number' ? ad.age : undefined,
        dob: ad.dateOfBirth ? String(ad.dateOfBirth) : undefined,
        gender: ad.gender as AthleteGender | undefined,
        phoneVerified: Boolean(ad.phoneVerified),
        emailVerified: Boolean(ad.emailVerified),
      });
    });

    return usersSnap.docs.map((d) => {
      const data = d.data() as Record<string, unknown>;
      const uid = String(data.uid ?? d.id);
      const sm = scoutMeta.get(uid);
      const am = athMeta.get(uid);
      return {
        uid,
        displayName: String(data.displayName ?? 'Khelvexa User'),
        role: (data.role as UserRole) ?? 'athlete',
        verificationStatus:
          (data.verificationStatus as AccountVerificationStatus) ?? 'ACTIVE',
        canPublishPaidEvents: Boolean(data.canPublishPaidEvents),
        sport: data.sport ? String(data.sport) : undefined,
        city: data.city ? String(data.city) : undefined,
        state: data.state ? String(data.state) : undefined,
        gender: am?.gender,
        age: am?.age,
        dateOfBirth: am?.dob,
        isMinor: Boolean(data.isMinor),
        phoneVerified: am?.phoneVerified,
        emailVerified: am?.emailVerified,
        organisationName: sm?.org ?? orgMeta.get(uid),
        designation: sm?.desig,
      };
    });
  } catch {
    return [];
  }
}

export async function adminUpdateUserStatus(params: {
  adminUid?: string;
  adminEmail?: string;
  uid: string;
  role: UserRole;
  verificationStatus: AccountVerificationStatus;
  canPublishPaidEvents?: boolean;
}): Promise<void> {
  try {
    const canPaid =
      params.canPublishPaidEvents ??
      (params.role === 'organiser' && params.verificationStatus === 'APPROVED');

    await updateDoc(doc(db, 'users', params.uid), {
      verificationStatus: params.verificationStatus,
      canPublishPaidEvents: canPaid,
      updatedAt: serverTimestamp(),
    });

    if (params.role === 'scout' && params.verificationStatus !== 'ACTIVE') {
      const spRef = doc(db, 'scoutProfiles', params.uid);
      const spSnap = await getDoc(spRef);
      if (spSnap.exists()) {
        await updateDoc(spRef, {
          verificationStatus: params.verificationStatus,
          verifiedBadge: params.verificationStatus === 'APPROVED',
          updatedAt: serverTimestamp(),
        });
      }
    }

    if (params.role === 'organiser' && params.verificationStatus !== 'ACTIVE') {
      const opRef = doc(db, 'organiserProfiles', params.uid);
      const opSnap = await getDoc(opRef);
      if (opSnap.exists()) {
        await updateDoc(opRef, {
          verificationStatus: params.verificationStatus,
          canPublishPaidEvents: canPaid,
          updatedAt: serverTimestamp(),
        });
      }
    }

    if (params.adminUid) {
      await appendAuditLog({
        actorUid: params.adminUid,
        actorEmail: params.adminEmail,
        actorRole: 'admin',
        action: 'USER_STATUS_UPDATED',
        targetType: 'user',
        targetId: params.uid,
        summary: `Administrator set ${params.role} account ${params.uid} to ${params.verificationStatus}.`,
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${params.uid}`);
  }
}
