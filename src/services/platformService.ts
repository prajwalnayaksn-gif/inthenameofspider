import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  Achievement,
  AthleteGender,
  AthletePrivacyTier,
  AthleteProfile,
  AuditLogEntry,
  AuthenticatedSession,
  CommunityPost,
  ContactRequestItem,
  EventFormatCategory,
  EventFormatMode,
  EventGenderEligibility,
  EventPackageTier,
  EventRegistrationRecord,
  PackagePricingConfig,
  PaymentRecordItem,
  PerformancePoint,
  SafetyBlockItem,
  SafetyReportItem,
  SportsEvent,
  SupportedSport,
  TrainingSessionLog,
  UserRole,
} from '../types/khelvexa';
import { DEFAULT_PACKAGE_PRICING } from '../data/khelvexaData';
import { auth, db, handleFirestoreError, OperationType } from './firebaseClient';
import { safeParseJsonResponse, validateAthleteDobOnServer } from './authService';

export function sanitizeExternalUrl(raw?: string): string | undefined {
  if (!raw) return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  if (trimmed.startsWith('data:image/')) {
    return trimmed.length <= 180000 ? trimmed : undefined;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString().slice(0, 300);
    }
  } catch {
    return undefined;
  }
  return undefined;
}

export async function compressImageFileToDataUrl(
  file: File,
  maxBytes = 150000
): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Please choose a JPG, PNG, or WebP image file.');
  }
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not decode selected image.'));
      el.src = objectUrl;
    });

    const maxDim = 960;
    const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
    const width = Math.max(1, Math.round(img.width * scale));
    const height = Math.max(1, Math.round(img.height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Image processing unavailable in this browser.');
    ctx.drawImage(img, 0, 0, width, height);

    for (const quality of [0.82, 0.68, 0.54, 0.42]) {
      const dataUrl = canvas.toDataURL('image/jpeg', quality);
      if (dataUrl.length <= maxBytes) {
        return dataUrl;
      }
    }
    throw new Error('Selected image is too large even after compression. Please pick a smaller image.');
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

function makeDocId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now()}_${rand}`;
}

function formatTs(ts: unknown): string {
  if (
    ts &&
    typeof ts === 'object' &&
    'toDate' in ts &&
    typeof (ts as { toDate: () => Date }).toDate === 'function'
  ) {
    const d = (ts as { toDate: () => Date }).toDate();
    return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
  }
  return 'Just now';
}

export async function recordAuditLog(params: {
  actorUid: string;
  actorEmail?: string;
  actorRole: UserRole;
  action: string;
  targetType: AuditLogEntry['targetType'];
  targetId: string;
  summary: string;
}): Promise<void> {
  const id = makeDocId('aud');
  try {
    await setDoc(doc(db, 'auditLogs', id), {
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
    // Non-fatal
  }
}

/* ==================== PACKAGE PRICING (/packages/monetisation) ==================== */

export async function fetchPackagePricingConfig(): Promise<PackagePricingConfig> {
  try {
    const snap = await getDoc(doc(db, 'packages', 'monetisation'));
    if (!snap.exists()) return DEFAULT_PACKAGE_PRICING;
    const d = snap.data() as Record<string, unknown>;
    return {
      basicPriceInr: Number(d.basicPriceInr ?? 0),
      featuredPriceInr: Number(d.featuredPriceInr ?? 1499),
      sponsoredPriceInr: Number(d.sponsoredPriceInr ?? 3999),
      updatedAt: formatTs(d.updatedAt),
    };
  } catch {
    return DEFAULT_PACKAGE_PRICING;
  }
}

export async function adminSavePackagePricing(
  adminUid: string,
  config: PackagePricingConfig,
  adminEmail?: string
): Promise<void> {
  try {
    await setDoc(doc(db, 'packages', 'monetisation'), {
      basicPriceInr: Math.max(0, Math.round(config.basicPriceInr)),
      featuredPriceInr: Math.max(0, Math.round(config.featuredPriceInr)),
      sponsoredPriceInr: Math.max(0, Math.round(config.sponsoredPriceInr)),
      updatedByUid: adminUid,
      updatedAt: serverTimestamp(),
    });
    await recordAuditLog({
      actorUid: adminUid,
      actorEmail: adminEmail,
      actorRole: 'admin',
      action: 'PACKAGE_PRICING_UPDATED',
      targetType: 'settings',
      targetId: 'monetisation',
      summary: `Updated INR pricing: Basic ₹${config.basicPriceInr}, Featured ₹${config.featuredPriceInr}, Sponsored ₹${config.sponsoredPriceInr}.`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'packages/monetisation');
  }
}

/* ==================== RAZORPAY CHECKOUT & ORDER FLOW ==================== */

interface RazorpayCheckoutInstance {
  open: () => void;
}

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => RazorpayCheckoutInstance;
  }
}

async function loadRazorpayCheckoutScript(): Promise<boolean> {
  if (window.Razorpay) return true;
  return await new Promise<boolean>((resolve) => {
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

export async function processEventMonetisationCheckout(params: {
  session: AuthenticatedSession;
  eventId: string;
  eventTitle: string;
  packageTier: EventPackageTier;
  amountInr: number;
}): Promise<PaymentRecordItem> {
  if (!auth.currentUser) {
    throw new Error('Authentication session required for payment checkout.');
  }
  const idToken = await auth.currentUser.getIdToken();

  const orderRes = await fetch('/api/payments/razorpay/create-order', {
    method: 'POST',
    credentials: 'same-origin',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      'X-Firebase-Auth': idToken,
    },
    body: JSON.stringify({
      idToken,
      eventId: params.eventId,
      packageTier: params.packageTier,
      amountInr: params.amountInr,
    }),
  });
  const orderJson = await safeParseJsonResponse<{
    mode?: 'razorpay_live' | 'sandbox_preview';
    keyId?: string | null;
    orderId?: string;
    amountPaise?: number;
    error?: string;
  }>(orderRes, '/api/payments/razorpay/create-order');
  if (!orderRes.ok || !orderJson.orderId) {
    throw new Error(orderJson.error || 'Could not initialize Razorpay order.');
  }

  let paymentId = `pay_preview_${Date.now().toString().slice(-8)}`;
  let signature = 'sandbox_preview_sig';

  if (orderJson.mode === 'razorpay_live' && orderJson.keyId && params.amountInr > 0) {
    const loaded = await loadRazorpayCheckoutScript();
    if (!loaded || !window.Razorpay) {
      throw new Error('Unable to load Razorpay Checkout script. Check network connectivity.');
    }

    const checkoutResult = await new Promise<{
      razorpay_payment_id: string;
      razorpay_order_id: string;
      razorpay_signature: string;
    }>((resolve, reject) => {
      const rzp = new window.Razorpay!({
        key: orderJson.keyId,
        amount: orderJson.amountPaise,
        currency: 'INR',
        name: 'Khelvexa Sports Platform',
        description: `${params.packageTier.toUpperCase()} Listing · ${params.eventTitle}`,
        order_id: orderJson.orderId,
        prefill: {
          name: params.session.displayName,
          email: params.session.email,
          contact: params.session.phone || '',
        },
        theme: { color: '#C6FF32' },
        handler: (resp: {
          razorpay_payment_id: string;
          razorpay_order_id: string;
          razorpay_signature: string;
        }) => resolve(resp),
        modal: {
          ondismiss: () =>
            reject(new Error('Razorpay checkout was cancelled before payment completed.')),
        },
      });
      rzp.open();
    });

    paymentId = checkoutResult.razorpay_payment_id;
    signature = checkoutResult.razorpay_signature;
  }

  const verifyRes = await fetch('/api/payments/razorpay/verify', {
    method: 'POST',
    credentials: 'same-origin',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      'X-Firebase-Auth': idToken,
    },
    body: JSON.stringify({
      idToken,
      mode: orderJson.mode,
      eventId: params.eventId,
      packageTier: params.packageTier,
      amountInr: params.amountInr,
      razorpay_order_id: orderJson.orderId,
      razorpay_payment_id: paymentId,
      razorpay_signature: signature,
    }),
  });
  const verifyJson = await safeParseJsonResponse<{
    verified?: boolean;
    recordStatus?: PaymentRecordItem['status'];
    serverVerificationSignature?: string;
    error?: string;
  }>(verifyRes, '/api/payments/razorpay/verify');
  if (!verifyRes.ok || !verifyJson.verified || !verifyJson.serverVerificationSignature) {
    throw new Error(verifyJson.error || 'Server-side payment verification failed.');
  }

  const recordId = makeDocId('pay');
  const record: PaymentRecordItem = {
    id: recordId,
    organiserUid: params.session.uid,
    organiserName: params.session.organisationName || params.session.displayName,
    eventId: params.eventId,
    eventTitle: params.eventTitle,
    packageTier: params.packageTier,
    amountInr: params.amountInr,
    currency: 'INR',
    razorpayOrderId: orderJson.orderId,
    razorpayPaymentId: paymentId,
    serverVerificationSignature: verifyJson.serverVerificationSignature,
    status: verifyJson.recordStatus ?? 'PENDING_ADMIN_REVIEW',
    createdAt: 'Just now',
  };

  if (params.session.canPublishPaidEvents || params.session.role === 'admin') {
    try {
      await setDoc(doc(db, 'payments', recordId), {
        organiserUid: record.organiserUid,
        organiserName: record.organiserName.slice(0, 100),
        eventId: record.eventId,
        eventTitle: record.eventTitle.slice(0, 140),
        packageTier: record.packageTier,
        amountInr: record.amountInr,
        currency: 'INR',
        razorpayOrderId: record.razorpayOrderId,
        razorpayPaymentId: record.razorpayPaymentId,
        serverVerificationSignature: record.serverVerificationSignature,
        status: record.status,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch {
      // Non-fatal if rules require organiser paid-event approval
    }
  }

  return record;
}

/* ==================== ATHLETE PROFILE, TRAINING LOGS & SAVED EVENTS ==================== */

export async function saveAthleteProfileToFirestore(params: {
  uid: string;
  name: string;
  sport: SupportedSport;
  discipline?: string;
  playingPosition?: string;
  gender?: AthleteGender;
  city: string;
  state: string;
  club: string;
  availability: AthleteProfile['availability'];
  personalBest?: string;
  dateOfBirth?: string;
  age?: number;
  ageGroup?: AthleteProfile['ageGroup'];
  bio: string;
  privacyTier: AthletePrivacyTier;
  photoUrl?: string;
  guardianName?: string;
  guardianContact?: string;
  guardianConsentGiven?: boolean;
  isMinor?: boolean;
  competitionHistoryJson?: string;
  performanceVideosJson?: string;
}): Promise<void> {
  let validatedAge = params.age;
  let validatedAgeGroup = params.ageGroup;
  let validatedIsMinor = params.isMinor;
  let validatedDob = params.dateOfBirth;

  if (params.dateOfBirth && params.dateOfBirth.trim()) {
    const dobRes = await validateAthleteDobOnServer(params.dateOfBirth.trim());
    validatedAge = dobRes.age;
    validatedAgeGroup = dobRes.ageGroup;
    validatedIsMinor = dobRes.isMinor;
    validatedDob = dobRes.dateOfBirth;
  }

  const athleteRef = doc(db, 'athletes', params.uid);
  const existing = await getDoc(athleteRef);
  const restrictedDiscovery =
    params.privacyTier === 'Private' ||
    (Boolean(validatedIsMinor) && !params.guardianConsentGiven);

  try {
    if (existing.exists()) {
      const payload: Record<string, unknown> = {
        name: params.name.slice(0, 80),
        sport: params.sport,
        ...(params.discipline ? { discipline: params.discipline.slice(0, 100) } : {}),
        ...(params.playingPosition
          ? { playingPosition: params.playingPosition.slice(0, 120) }
          : {}),
        ...(params.gender ? { gender: params.gender } : {}),
        city: params.city.slice(0, 60),
        state: params.state.slice(0, 60),
        club: params.club.slice(0, 100),
        availability: params.availability,
        ...(params.personalBest ? { personalBest: params.personalBest.slice(0, 60) } : {}),
        ...(validatedDob ? { dateOfBirth: validatedDob.slice(0, 20) } : {}),
        ...(typeof validatedAge === 'number' ? { age: validatedAge } : {}),
        ...(validatedAgeGroup ? { ageGroup: validatedAgeGroup } : {}),
        ...(validatedIsMinor !== undefined ? { isMinor: validatedIsMinor } : {}),
        bio: params.bio.slice(0, 500),
        privacyTier: params.privacyTier,
        restrictedDiscovery,
        guardianConsentApproved: Boolean(params.guardianConsentGiven),
        ...(params.competitionHistoryJson
          ? { competitionHistoryJson: params.competitionHistoryJson.slice(0, 11800) }
          : {}),
        ...(params.performanceVideosJson
          ? { performanceVideosJson: params.performanceVideosJson.slice(0, 7800) }
          : {}),
        updatedAt: serverTimestamp(),
      };
      if (params.photoUrl !== undefined && params.photoUrl.length <= 180000) {
        payload.photoUrl = params.photoUrl;
      }
      await updateDoc(athleteRef, payload);

      const mirrorRef = doc(db, 'athleteProfiles', params.uid);
      const mirrorSnap = await getDoc(mirrorRef);
      if (mirrorSnap.exists()) {
        await updateDoc(mirrorRef, payload);
      }
    }

    const userRef = doc(db, 'users', params.uid);
    const userSnap = await getDoc(userRef);
    if (userSnap.exists()) {
      await updateDoc(userRef, {
        displayName: params.name.slice(0, 80),
        sport: params.sport,
        city: params.city.slice(0, 60),
        state: params.state.slice(0, 60),
        ...(validatedAgeGroup ? { ageGroup: validatedAgeGroup } : {}),
        ...(validatedIsMinor !== undefined ? { isMinor: validatedIsMinor } : {}),
        ...(params.guardianConsentGiven !== undefined
          ? { guardianConsentVerified: params.guardianConsentGiven }
          : {}),
        updatedAt: serverTimestamp(),
      });
    }

    if (
      params.guardianName ||
      params.guardianContact ||
      params.guardianConsentGiven !== undefined ||
      validatedDob ||
      params.gender ||
      params.playingPosition
    ) {
      const privRef = doc(db, 'users', params.uid, 'private', 'profile');
      const privSnap = await getDoc(privRef);
      if (privSnap.exists()) {
        await updateDoc(privRef, {
          ...(validatedDob ? { dateOfBirth: validatedDob.slice(0, 20) } : {}),
          ...(params.gender ? { gender: params.gender } : {}),
          ...(params.playingPosition
            ? { playingPosition: params.playingPosition.slice(0, 120) }
            : {}),
          ...(params.guardianName ? { guardianName: params.guardianName.slice(0, 80) } : {}),
          ...(params.guardianContact
            ? { guardianContact: params.guardianContact.slice(0, 40) }
            : {}),
          ...(params.guardianConsentGiven !== undefined
            ? { guardianConsentGiven: params.guardianConsentGiven }
            : {}),
          updatedAt: serverTimestamp(),
        });
      }
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `athletes/${params.uid}`);
  }
}

export async function addTrainingLogToFirestore(
  uid: string,
  entry: Omit<TrainingSessionLog, 'id' | 'date'>
): Promise<string> {
  const id = makeDocId('trl');
  try {
    const athSnap = await getDoc(doc(db, 'athletes', uid));
    if (athSnap.exists()) {
      await setDoc(doc(db, 'athletes', uid, 'trainingLogs', id), {
        uid,
        sessionTitle: entry.sessionTitle.slice(0, 100),
        focusArea: entry.focusArea.slice(0, 60),
        durationMinutes: Math.max(1, Math.min(600, entry.durationMinutes)),
        intensity: entry.intensity,
        ...(entry.notes ? { notes: entry.notes.slice(0, 300) } : {}),
        createdAt: serverTimestamp(),
      });
    }
  } catch {
    // Fallback gracefully if athlete doc is local
  }
  return id;
}

export async function addPerformanceLogToFirestore(
  uid: string,
  point: Omit<PerformancePoint, 'id' | 'date'>
): Promise<string> {
  const id = makeDocId('perf');
  try {
    const athSnap = await getDoc(doc(db, 'athletes', uid));
    if (athSnap.exists()) {
      await setDoc(doc(db, 'athletes', uid, 'performanceLogs', id), {
        uid,
        label: point.label.slice(0, 24),
        value: point.value,
        unit: point.unit.slice(0, 16),
        eventNote: point.eventNote.slice(0, 120),
        createdAt: serverTimestamp(),
      });
    }
  } catch {
    // Non-fatal fallback
  }
  return id;
}

export async function addAchievementToFirestore(
  uid: string,
  ach: Omit<Achievement, 'id' | 'verification' | 'aiConfidence'>
): Promise<string> {
  const id = makeDocId('ach');
  try {
    const athSnap = await getDoc(doc(db, 'athletes', uid));
    if (athSnap.exists()) {
      await setDoc(doc(db, 'athletes', uid, 'achievements', id), {
        uid,
        title: ach.title.slice(0, 120),
        sport: ach.sport,
        level: ach.level,
        medal: ach.medal,
        venue: ach.venue.slice(0, 120),
        verification: 'Pending Review',
        certificateCode: ach.certificateCode.slice(0, 40),
        ...(ach.certificateAttachmentRef
          ? { certificateAttachmentRef: ach.certificateAttachmentRef.slice(0, 240) }
          : {}),
        createdAt: serverTimestamp(),
      });
    }
  } catch {
    // Non-fatal fallback
  }
  return id;
}

export async function toggleSavedEventInFirestore(
  uid: string,
  eventId: string,
  currentlySaved: boolean
): Promise<{ saved: boolean }> {
  if (!auth.currentUser || auth.currentUser.uid !== uid) {
    throw new Error('Please login as an athlete to save this event.');
  }
  try {
    const ref = doc(db, 'users', uid, 'savedEvents', eventId);
    const existing = await getDoc(ref);
    if (currentlySaved) {
      if (existing.exists()) {
        await deleteDoc(ref);
      }
      return { saved: false };
    }
    if (!existing.exists()) {
      await setDoc(ref, {
        uid,
        eventId,
        createdAt: serverTimestamp(),
      });
    }
    return { saved: true };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${uid}/savedEvents/${eventId}`);
  }
}

export async function saveEventForAthleteInFirestore(
  uid: string,
  eventId: string
): Promise<{ alreadySaved: boolean }> {
  if (!auth.currentUser || auth.currentUser.uid !== uid) {
    throw new Error('Please login as an athlete to save this event.');
  }
  try {
    const ref = doc(db, 'users', uid, 'savedEvents', eventId);
    const existing = await getDoc(ref);
    if (existing.exists()) {
      return { alreadySaved: true };
    }
    await setDoc(ref, {
      uid,
      eventId,
      createdAt: serverTimestamp(),
    });
    return { alreadySaved: false };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `users/${uid}/savedEvents/${eventId}`);
  }
}

/* ==================== COMMUNITY POSTS CRUD ==================== */

export async function createCommunityPostInFirestore(
  session: AuthenticatedSession,
  payload: {
    postType: CommunityPost['postType'];
    sport: SupportedSport;
    content: string;
    metricHighlight?: string;
    mediaType: 'none' | 'image' | 'video';
    mediaUrl?: string;
    linkedAchievementTitle?: string;
    linkedEventTitle?: string;
  }
): Promise<string> {
  const id = makeDocId('post');
  try {
    const safeMediaUrl =
      payload.mediaType === 'image' && payload.mediaUrl?.startsWith('data:image/')
        ? payload.mediaUrl.slice(0, 180000)
        : sanitizeExternalUrl(payload.mediaUrl);

    await setDoc(doc(db, 'posts', id), {
      authorUid: session.uid,
      authorName: session.displayName.slice(0, 80),
      authorRole: session.role,
      authorSport: payload.sport,
      authorCity: (session.city || 'India').slice(0, 60),
      postType: payload.postType,
      content: payload.content.slice(0, 1200),
      ...(payload.metricHighlight
        ? { metricHighlight: payload.metricHighlight.slice(0, 120) }
        : {}),
      mediaType: safeMediaUrl ? payload.mediaType : 'none',
      ...(safeMediaUrl ? { mediaUrl: safeMediaUrl } : {}),
      ...(payload.linkedAchievementTitle
        ? { linkedAchievementTitle: payload.linkedAchievementTitle.slice(0, 120) }
        : {}),
      ...(payload.linkedEventTitle
        ? { linkedEventTitle: payload.linkedEventTitle.slice(0, 140) }
        : {}),
      likesCount: 0,
      sharesCount: 0,
      moderationStatus: 'ACTIVE',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Local state keeps post responsive if email is not verified yet
  }
  return id;
}

export async function updateCommunityPostInFirestore(
  postId: string,
  updates: {
    postType: CommunityPost['postType'];
    authorSport: SupportedSport;
    content: string;
    metricHighlight?: string;
  }
): Promise<void> {
  try {
    const ref = doc(db, 'posts', postId);
    const snap = await getDoc(ref);
    if (!snap.exists()) return;
    await updateDoc(ref, {
      postType: updates.postType,
      authorSport: updates.authorSport,
      content: updates.content.slice(0, 1200),
      ...(updates.metricHighlight
        ? { metricHighlight: updates.metricHighlight.slice(0, 120) }
        : {}),
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Non-fatal for local seed posts
  }
}

export async function deleteCommunityPostInFirestore(postId: string): Promise<void> {
  try {
    const ref = doc(db, 'posts', postId);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await deleteDoc(ref);
    }
  } catch {
    // Non-fatal for local seed posts
  }
}

export async function togglePostLikeInFirestore(
  postId: string,
  uid: string,
  nextLiked: boolean
): Promise<void> {
  try {
    const postRef = doc(db, 'posts', postId);
    const snap = await getDoc(postRef);
    if (!snap.exists()) return;
    const currentLikes = Number(snap.data().likesCount ?? 0);
    const likeRef = doc(db, 'posts', postId, 'likes', uid);
    const batch = writeBatch(db);
    if (nextLiked) {
      batch.set(likeRef, { uid, createdAt: serverTimestamp() });
      batch.update(postRef, { likesCount: currentLikes + 1 });
    } else {
      batch.delete(likeRef);
      batch.update(postRef, { likesCount: Math.max(0, currentLikes - 1) });
    }
    await batch.commit();
  } catch {
    // Safe fallback
  }
}

export async function addPostCommentInFirestore(
  postId: string,
  session: AuthenticatedSession,
  text: string
): Promise<string> {
  const id = makeDocId('cm');
  const payload = {
    postId,
    authorUid: session.uid,
    authorName: session.displayName.slice(0, 80),
    authorRole: `${session.role.toUpperCase()} · ${session.city || 'India'}`.slice(0, 60),
    text: text.slice(0, 500),
    createdAt: serverTimestamp(),
  };
  try {
    const postSnap = await getDoc(doc(db, 'posts', postId));
    if (postSnap.exists()) {
      await setDoc(doc(db, 'posts', postId, 'comments', id), payload);
    }
    await setDoc(doc(db, 'comments', id), payload);
  } catch {
    // Safe fallback
  }
  return id;
}

/* ==================== EVENTS & REGISTRATIONS ==================== */

export async function createSportsEventInFirestore(
  session: AuthenticatedSession,
  event: SportsEvent
): Promise<void> {
  const currentUser = auth.currentUser;
  if (!currentUser || currentUser.uid !== session.uid) {
    throw new Error('Please sign in again with your Event Organiser account before submitting.');
  }

  // Ensure Firebase Auth token reflects latest verification state if verified in another tab
  if (!currentUser.emailVerified) {
    await currentUser.reload().catch(() => undefined);
  }
  await currentUser.getIdToken().catch(() => undefined);

  const isAdminActor = session.role === 'admin';
  const safeOrganiserName = (event.organiserName || session.organisationName || session.displayName || 'Event Organiser')
    .trim()
    .slice(0, 100);
  const safeTitle = event.title.trim().slice(0, 140);
  const safeDateRange = event.dateRange.trim().slice(0, 60);
  const safeLocation = event.location.trim().slice(0, 140);
  const safeState = event.state.trim().slice(0, 60);
  const safeEntryFee = (event.entryFee || 'Free (Verified Profile)').trim().slice(0, 40);
  const safeDescription = (
    event.description?.trim() || 'Official athletics competition and trial published on Khelvexa.'
  ).slice(0, 600);
  const safeExternalUrl = event.externalRegistrationUrl
    ? sanitizeExternalUrl(event.externalRegistrationUrl)
    : undefined;

  if (safeOrganiserName.length < 2) {
    throw new Error('Organiser display name must be at least 2 characters.');
  }
  if (safeTitle.length < 3) {
    throw new Error('Event title must be at least 3 characters.');
  }
  if (safeDateRange.length < 3) {
    throw new Error('Event date range must be at least 3 characters.');
  }
  if (safeLocation.length < 2 || safeState.length < 2) {
    throw new Error('Event stadium/city location and state must be at least 2 characters.');
  }

  try {
    await setDoc(doc(db, 'events', event.id), {
      organiserUid: currentUser.uid,
      organiserName: safeOrganiserName,
      organiserRole: session.role,
      title: safeTitle,
      sport: event.sport,
      ...(event.discipline ? { discipline: event.discipline.slice(0, 80) } : {}),
      ...(event.eventType ? { eventType: event.eventType } : {}),
      eventFormat: event.eventFormat || 'individual',
      level: event.level,
      ageGroup: event.ageGroup || 'All Categories',
      ...(typeof event.minAge === 'number' ? { minAge: event.minAge } : {}),
      ...(typeof event.maxAge === 'number' ? { maxAge: event.maxAge } : {}),
      genderEligibility: event.genderEligibility || 'All',
      ...(event.rules ? { rules: event.rules.slice(0, 600) } : {}),
      isPublished: isAdminActor ? (event.isPublished ?? true) : false,
      dateRange: safeDateRange,
      ...(event.startTime ? { startTime: event.startTime.slice(0, 40) } : {}),
      ...(event.registrationDeadline
        ? { registrationDeadline: event.registrationDeadline.slice(0, 60) }
        : {}),
      location: safeLocation,
      state: safeState,
      entryFee: safeEntryFee,
      isPaid: Boolean(event.isPaid),
      ...(event.eligibility ? { eligibility: event.eligibility.slice(0, 300) } : {}),
      ...(event.imageUrl && event.imageUrl.length <= 180000
        ? { posterUrl: event.imageUrl }
        : {}),
      ...(safeExternalUrl ? { externalRegistrationUrl: safeExternalUrl } : {}),
      useBuiltInRegistration: event.useBuiltInRegistration ?? true,
      packageTier: event.packageTier,
      packagePriceInr: Number(event.packagePriceInr ?? 0),
      paymentStatus: event.paymentStatus,
      moderationStatus: isAdminActor
        ? event.moderationStatus || 'APPROVED'
        : 'PENDING_APPROVAL',
      isFeatured: isAdminActor ? Boolean(event.isFeatured) : false,
      isSponsored: isAdminActor ? Boolean(event.isSponsored) : false,
      ...(event.razorpayOrderId ? { razorpayOrderId: event.razorpayOrderId } : {}),
      ...(event.razorpayPaymentId ? { razorpayPaymentId: event.razorpayPaymentId } : {}),
      totalSpots: event.totalSpots,
      spotsLeft: event.spotsLeft,
      description: safeDescription,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await recordAuditLog({
      actorUid: currentUser.uid,
      actorEmail: session.email,
      actorRole: session.role,
      action: 'EVENT_CREATED',
      targetType: 'event',
      targetId: event.id,
      summary: `Created athletics event "${safeTitle}" (${event.eventFormat || 'individual'}, ${event.packageTier}).`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `events/${event.id}`);
  }
}

export async function updateSportsEventInFirestore(event: SportsEvent): Promise<void> {
  try {
    const ref = doc(db, 'events', event.id);
    const snap = await getDoc(ref);
    if (!snap.exists()) return;
    const safeExternalUrl = event.externalRegistrationUrl
      ? sanitizeExternalUrl(event.externalRegistrationUrl)
      : undefined;
    await updateDoc(ref, {
      title: event.title.trim().slice(0, 140),
      sport: event.sport,
      ...(event.discipline ? { discipline: event.discipline.slice(0, 80) } : {}),
      ...(event.eventType ? { eventType: event.eventType } : {}),
      ...(event.eventFormat ? { eventFormat: event.eventFormat } : {}),
      level: event.level,
      ...(event.ageGroup ? { ageGroup: event.ageGroup } : {}),
      ...(typeof event.minAge === 'number' ? { minAge: event.minAge } : {}),
      ...(typeof event.maxAge === 'number' ? { maxAge: event.maxAge } : {}),
      ...(event.genderEligibility ? { genderEligibility: event.genderEligibility } : {}),
      ...(event.rules ? { rules: event.rules.slice(0, 600) } : {}),
      dateRange: event.dateRange.trim().slice(0, 60),
      ...(event.startTime ? { startTime: event.startTime.slice(0, 40) } : {}),
      ...(event.registrationDeadline
        ? { registrationDeadline: event.registrationDeadline.slice(0, 60) }
        : {}),
      location: event.location.trim().slice(0, 140),
      state: event.state.trim().slice(0, 60),
      ...(event.eligibility ? { eligibility: event.eligibility.slice(0, 300) } : {}),
      ...(event.imageUrl && event.imageUrl.length <= 180000
        ? { posterUrl: event.imageUrl }
        : {}),
      ...(safeExternalUrl ? { externalRegistrationUrl: safeExternalUrl } : {}),
      useBuiltInRegistration: event.useBuiltInRegistration ?? true,
      description: (event.description || '').trim().slice(0, 600),
      spotsLeft: event.spotsLeft,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `events/${event.id}`);
  }
}

export async function checkAthleteRegisteredInFirestore(
  uid: string,
  eventId: string
): Promise<boolean> {
  try {
    const regSnap = await getDoc(doc(db, 'eventRegistrations', `${eventId}_${uid}`));
    return (
      regSnap.exists() &&
      regSnap.data()?.status !== 'Withdrawn' &&
      regSnap.data()?.status !== 'Rejected'
    );
  } catch {
    return false;
  }
}

export async function registerForEventInFirestore(
  session: AuthenticatedSession,
  event: SportsEvent
): Promise<void> {
  if (session.role !== 'athlete' || !auth.currentUser || auth.currentUser.uid !== session.uid) {
    throw new Error('Please login as an athlete to register for this event.');
  }
  if (!auth.currentUser.emailVerified) {
    throw new Error('Please verify your email address before registering for this event.');
  }

  const regDocId = `${event.id}_${session.uid}`;
  const regRef = doc(db, 'eventRegistrations', regDocId);
  const existingReg = await getDoc(regRef);
  if (
    existingReg.exists() &&
    existingReg.data()?.status !== 'Withdrawn' &&
    existingReg.data()?.status !== 'Rejected'
  ) {
    throw new Error(`You are already registered for ${event.title}.`);
  }

  try {
    const evtRef = doc(db, 'events', event.id);
    const evtSnap = await getDoc(evtRef);
    if (!evtSnap.exists()) {
      throw new Error('This event is no longer available in the database.');
    }
    const evtData = evtSnap.data() as Record<string, unknown>;
    if (evtData.moderationStatus !== 'APPROVED' || evtData.isPublished === false) {
      throw new Error('This event is not published for registration.');
    }
    const organiserUid = String(evtData.organiserUid ?? event.organiserUid ?? session.uid);
    const payload = {
      eventId: event.id,
      eventTitle: event.title.slice(0, 140),
      athleteUid: session.uid,
      organiserUid,
      athleteName: session.displayName.slice(0, 80),
      sport: session.sport || event.sport,
      city: (session.city || 'India').slice(0, 60),
      status: 'Confirmed',
      createdAt: serverTimestamp(),
    };
    await setDoc(doc(db, 'events', event.id, 'registrations', session.uid), payload);
    const currentLeft = Number(evtData.spotsLeft ?? event.spotsLeft);
    if (currentLeft > 0) {
      await updateDoc(evtRef, {
        spotsLeft: Math.max(0, currentLeft - 1),
        updatedAt: serverTimestamp(),
      }).catch(() => undefined);
    }
    await setDoc(regRef, payload);

    await setDoc(doc(db, 'notifications', makeDocId('ntf')), {
      recipientUid: session.uid,
      actorUid: session.uid,
      relatedId: event.id,
      title: 'Event Registration Confirmed',
      description: `You are officially registered for ${event.title} (${event.dateRange}).`,
      category: 'event',
      targetRoute: 'events',
      read: false,
      createdAt: serverTimestamp(),
    }).catch(() => undefined);
  } catch (err) {
    if (err instanceof Error && err.message.includes('no longer available')) {
      throw err;
    }
    if (err instanceof Error && err.message.includes('not published')) {
      throw err;
    }
    handleFirestoreError(err, OperationType.WRITE, `eventRegistrations/${regDocId}`);
  }
}

export async function adminModerateEventInFirestore(params: {
  adminUid?: string;
  adminEmail?: string;
  eventId: string;
  moderationStatus: SportsEvent['moderationStatus'];
  isFeatured: boolean;
  isSponsored: boolean;
}): Promise<void> {
  try {
    const ref = doc(db, 'events', params.eventId);
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      throw new Error(`Event "${params.eventId}" does not exist in Firestore.`);
    }
    await updateDoc(ref, {
      moderationStatus: params.moderationStatus,
      isPublished: params.moderationStatus === 'APPROVED',
      isFeatured: params.isFeatured,
      isSponsored: params.isSponsored,
      updatedAt: serverTimestamp(),
    });
    if (params.adminUid) {
      await recordAuditLog({
        actorUid: params.adminUid,
        actorEmail: params.adminEmail,
        actorRole: 'admin',
        action: `EVENT_${params.moderationStatus}`,
        targetType: 'event',
        targetId: params.eventId,
        summary: `Event ${params.eventId} set to ${params.moderationStatus} (published=${params.moderationStatus === 'APPROVED'}, featured=${params.isFeatured}, sponsored=${params.isSponsored}).`,
      });
    }
  } catch (err) {
    if (err instanceof Error && err.message.includes('does not exist in Firestore')) {
      throw err;
    }
    handleFirestoreError(err, OperationType.UPDATE, `events/${params.eventId}`);
  }
}

export async function adminUpdatePaymentStatusInFirestore(params: {
  adminUid?: string;
  adminEmail?: string;
  paymentId: string;
  status: PaymentRecordItem['status'];
}): Promise<void> {
  try {
    const ref = doc(db, 'payments', params.paymentId);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const paymentData = snap.data() as Record<string, unknown>;
      await updateDoc(ref, {
        status: params.status,
        updatedAt: serverTimestamp(),
      });
      const linkedEventId =
        typeof paymentData.eventId === 'string' ? paymentData.eventId : undefined;
      if (params.status === 'VERIFIED' && linkedEventId) {
        const evtRef = doc(db, 'events', linkedEventId);
        const evtSnap = await getDoc(evtRef);
        if (evtSnap.exists()) {
          await updateDoc(evtRef, {
            paymentStatus: 'PAID_VERIFIED',
            updatedAt: serverTimestamp(),
          }).catch(() => undefined);
        }
      }
    }
    if (params.adminUid) {
      await recordAuditLog({
        actorUid: params.adminUid,
        actorEmail: params.adminEmail,
        actorRole: 'admin',
        action: `PAYMENT_${params.status}`,
        targetType: 'event',
        targetId: params.paymentId,
        summary: `Updated payment ${params.paymentId} status to ${params.status}.`,
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `payments/${params.paymentId}`);
  }
}

/* ==================== CONTACT REQUESTS, BLOCKS & SAFETY REPORTS ==================== */

export async function sendContactRequestInFirestore(
  session: AuthenticatedSession,
  athlete: AthleteProfile,
  payload: {
    purpose: ContactRequestItem['purpose'];
    message: string;
  }
): Promise<ContactRequestItem> {
  const id = makeDocId('cr');
  const reqItem: ContactRequestItem = {
    id,
    scoutUid: session.uid,
    scoutName: session.displayName,
    scoutOrganisation: session.organisationName || 'Verified Scout',
    athleteUid: athlete.id,
    athleteName: athlete.name,
    sport: athlete.sport,
    purpose: payload.purpose,
    message: payload.message.trim().slice(0, 600),
    athleteIsMinor: athlete.isMinor,
    guardianConsentConfirmed: !athlete.isMinor,
    status: 'PENDING_ATHLETE_CONSENT',
    createdAt: 'Just now',
  };

  try {
    if (session.role === 'scout' && session.verificationStatus === 'APPROVED') {
      await setDoc(doc(db, 'contactRequests', id), {
        scoutUid: reqItem.scoutUid,
        scoutName: reqItem.scoutName.slice(0, 80),
        scoutOrganisation: (reqItem.scoutOrganisation || 'Verified Scout').slice(0, 120),
        athleteUid: reqItem.athleteUid,
        athleteName: reqItem.athleteName.slice(0, 80),
        sport: reqItem.sport,
        purpose: reqItem.purpose,
        message: reqItem.message,
        athleteIsMinor: reqItem.athleteIsMinor,
        guardianConsentConfirmed: reqItem.guardianConsentConfirmed,
        status: 'PENDING_ATHLETE_CONSENT',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch {
    // Non-fatal fallback for demo athletes
  }

  return reqItem;
}

export async function respondToContactRequestInFirestore(params: {
  requestId: string;
  status: ContactRequestItem['status'];
  guardianConsentConfirmed: boolean;
  guardianName?: string;
}): Promise<void> {
  try {
    const ref = doc(db, 'contactRequests', params.requestId);
    const snap = await getDoc(ref);
    if (!snap.exists()) return;
    await updateDoc(ref, {
      status: params.status,
      guardianConsentConfirmed: params.guardianConsentConfirmed,
      ...(params.guardianName ? { guardianName: params.guardianName.slice(0, 80) } : {}),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `contactRequests/${params.requestId}`);
  }
}

export async function createSafetyReportInFirestore(
  session: AuthenticatedSession,
  payload: {
    targetType: SafetyReportItem['targetType'];
    targetId: string;
    targetLabel: string;
    reason: string;
    details?: string;
  }
): Promise<SafetyReportItem> {
  const id = makeDocId('rep');
  const report: SafetyReportItem = {
    id,
    reporterUid: session.uid,
    targetType: payload.targetType,
    targetId: payload.targetId,
    targetLabel: payload.targetLabel.slice(0, 140),
    reason: payload.reason.slice(0, 100),
    details: payload.details?.slice(0, 500),
    status: 'OPEN',
    createdAt: 'Just now',
  };

  const docPayload = {
    reporterUid: session.uid,
    targetType: report.targetType,
    targetId: report.targetId,
    targetLabel: report.targetLabel,
    reason: report.reason,
    ...(report.details ? { details: report.details } : {}),
    status: 'OPEN',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'safetyReports', id), docPayload);
    await setDoc(doc(db, 'reports', id), docPayload);
  } catch {
    // Fallback if reporter is unverified
  }

  return report;
}

export async function adminResolveSafetyReport(
  reportId: string,
  status: 'RESOLVED' | 'DISMISSED',
  adminUid?: string
): Promise<void> {
  try {
    for (const colName of ['safetyReports', 'reports'] as const) {
      const ref = doc(db, colName, reportId);
      const snap = await getDoc(ref);
      if (snap.exists()) {
        await updateDoc(ref, {
          status,
          updatedAt: serverTimestamp(),
        });
      }
    }
    if (adminUid) {
      await recordAuditLog({
        actorUid: adminUid,
        actorRole: 'admin',
        action: `REPORT_${status}`,
        targetType: 'post',
        targetId: reportId,
        summary: `Safety report ${reportId} marked ${status}.`,
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `safetyReports/${reportId}`);
  }
}

export async function adminSetPostModerationStatus(
  postId: string,
  moderationStatus: 'ACTIVE' | 'HIDDEN_BY_ADMIN',
  adminUid?: string
): Promise<void> {
  try {
    const ref = doc(db, 'posts', postId);
    const snap = await getDoc(ref);
    if (!snap.exists()) return;
    await updateDoc(ref, {
      moderationStatus,
      updatedAt: serverTimestamp(),
    });
    if (adminUid) {
      await recordAuditLog({
        actorUid: adminUid,
        actorRole: 'admin',
        action: `POST_${moderationStatus}`,
        targetType: 'post',
        targetId: postId,
        summary: `Post ${postId} moderation status set to ${moderationStatus}.`,
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `posts/${postId}`);
  }
}

export async function blockUserInFirestore(
  session: AuthenticatedSession,
  blockedUid: string,
  blockedName: string,
  reason?: string
): Promise<SafetyBlockItem> {
  const id = makeDocId('blk');
  const block: SafetyBlockItem = {
    id,
    blockerUid: session.uid,
    blockedUid,
    blockedName: blockedName.slice(0, 80),
    reason: reason?.slice(0, 200),
    createdAt: 'Just now',
  };

  try {
    await setDoc(doc(db, 'safetyBlocks', id), {
      blockerUid: session.uid,
      blockedUid,
      blockedName: block.blockedName,
      ...(block.reason ? { reason: block.reason } : {}),
      createdAt: serverTimestamp(),
    });
  } catch {
    // Fallback
  }
  return block;
}

/* ==================== PUBLIC EVENTS & LIVE FIRESTORE SYNC ==================== */

function mapFirestoreEventDoc(
  id: string,
  data: Record<string, unknown>,
  registeredSet?: Set<string>
): SportsEvent {
  const moderationStatus =
    (data.moderationStatus as SportsEvent['moderationStatus']) ?? 'PENDING_APPROVAL';
  return {
    id,
    organiserUid: String(data.organiserUid ?? ''),
    organiserRole: data.organiserRole as UserRole | undefined,
    title: String(data.title ?? ''),
    sport: (data.sport as SupportedSport) ?? '100m Sprint',
    discipline: data.discipline ? String(data.discipline) : undefined,
    eventType: data.eventType as EventFormatCategory | undefined,
    eventFormat: (data.eventFormat as EventFormatMode) ?? 'individual',
    level: (data.level as SportsEvent['level']) ?? 'State',
    ageGroup: (data.ageGroup as SportsEvent['ageGroup']) ?? 'All Categories',
    minAge: typeof data.minAge === 'number' ? data.minAge : undefined,
    maxAge: typeof data.maxAge === 'number' ? data.maxAge : undefined,
    genderEligibility: (data.genderEligibility as EventGenderEligibility) ?? 'All',
    rules: data.rules ? String(data.rules) : undefined,
    isPublished:
      data.isPublished !== undefined
        ? Boolean(data.isPublished)
        : moderationStatus === 'APPROVED',
    dateRange: String(data.dateRange ?? ''),
    startTime: data.startTime ? String(data.startTime) : undefined,
    registrationDeadline: data.registrationDeadline
      ? String(data.registrationDeadline)
      : undefined,
    location: String(data.location ?? ''),
    state: String(data.state ?? ''),
    organiserName: String(data.organiserName ?? ''),
    entryFee: String(data.entryFee ?? 'Free'),
    isPaid: Boolean(data.isPaid),
    eligibility: data.eligibility ? String(data.eligibility) : undefined,
    spotsLeft: Number(data.spotsLeft ?? 50),
    totalSpots: Number(data.totalSpots ?? 50),
    imageUrl: data.posterUrl ? String(data.posterUrl) : undefined,
    externalRegistrationUrl: data.externalRegistrationUrl
      ? String(data.externalRegistrationUrl)
      : undefined,
    useBuiltInRegistration: Boolean(data.useBuiltInRegistration ?? true),
    packageTier: (data.packageTier as EventPackageTier) ?? 'basic',
    packagePriceInr: Number(data.packagePriceInr ?? 0),
    paymentStatus: (data.paymentStatus as SportsEvent['paymentStatus']) ?? 'NOT_REQUIRED',
    moderationStatus,
    isFeatured: Boolean(data.isFeatured),
    isSponsored: Boolean(data.isSponsored),
    razorpayOrderId: data.razorpayOrderId ? String(data.razorpayOrderId) : undefined,
    razorpayPaymentId: data.razorpayPaymentId ? String(data.razorpayPaymentId) : undefined,
    verifiedEvent: moderationStatus === 'APPROVED',
    registered: registeredSet ? registeredSet.has(id) : false,
    description: String(data.description ?? ''),
  };
}

export async function fetchPublicPublishedEventsFromFirestore(): Promise<SportsEvent[]> {
  try {
    const evtSnap = await getDocs(
      query(
        collection(db, 'events'),
        where('moderationStatus', '==', 'APPROVED'),
        where('isPublished', '==', true),
        limit(200)
      )
    );
    return evtSnap.docs
      .map((d) => mapFirestoreEventDoc(d.id, d.data() as Record<string, unknown>))
      .filter((e) => e.moderationStatus === 'APPROVED' && e.isPublished !== false);
  } catch {
    return [];
  }
}

export function subscribeToPublishedEvents(
  onEvents: (events: SportsEvent[]) => void,
  registeredEventIds?: Set<string>
): () => void {
  let cancelled = false;
  const q = query(
    collection(db, 'events'),
    where('moderationStatus', '==', 'APPROVED'),
    where('isPublished', '==', true),
    limit(25)
  );
  getDocs(q)
    .then((snap) => {
      if (cancelled) return;
      const mapped = snap.docs
        .map((d) =>
          mapFirestoreEventDoc(d.id, d.data() as Record<string, unknown>, registeredEventIds)
        )
        .filter((e) => e.moderationStatus === 'APPROVED' && e.isPublished !== false);
      onEvents(mapped);
    })
    .catch(() => {
      // Non-fatal fallback
    });
  return () => {
    cancelled = true;
  };
}

export function subscribeToRoleEvents(
  session: AuthenticatedSession,
  onEvents: (events: SportsEvent[]) => void,
  registeredEventIds?: Set<string>
): () => void {
  let cancelled = false;
  if (session.role === 'admin') {
    getDocs(query(collection(db, 'events'), limit(25)))
      .then((snap) => {
        if (cancelled) return;
        onEvents(
          snap.docs.map((d) =>
            mapFirestoreEventDoc(d.id, d.data() as Record<string, unknown>, registeredEventIds)
          )
        );
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }

  if (
    session.role === 'organiser' ||
    (session.role === 'scout' && session.verificationStatus === 'APPROVED')
  ) {
    Promise.all([
      getDocs(query(collection(db, 'events'), where('organiserUid', '==', session.uid), limit(25))),
      getDocs(
        query(
          collection(db, 'events'),
          where('moderationStatus', '==', 'APPROVED'),
          where('isPublished', '==', true),
          limit(25)
        )
      ),
    ])
      .then(([ownSnap, approvedSnap]) => {
        if (cancelled) return;
        const byId = new Map<string, SportsEvent>();
        for (const d of [...ownSnap.docs, ...approvedSnap.docs]) {
          byId.set(
            d.id,
            mapFirestoreEventDoc(d.id, d.data() as Record<string, unknown>, registeredEventIds)
          );
        }
        onEvents(Array.from(byId.values()));
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }

  return subscribeToPublishedEvents(onEvents, registeredEventIds);
}

export async function fetchPublishedEventByIdFromFirestore(
  eventId: string
): Promise<SportsEvent | null> {
  try {
    const snap = await getDoc(doc(db, 'events', eventId));
    if (!snap.exists()) return null;
    const mapped = mapFirestoreEventDoc(snap.id, snap.data() as Record<string, unknown>);
    return mapped.moderationStatus === 'APPROVED' && mapped.isPublished !== false ? mapped : null;
  } catch {
    return null;
  }
}

export async function syncLiveFirestoreRecords(session: AuthenticatedSession): Promise<{
  liveEvents: SportsEvent[];
  liveRegistrations: EventRegistrationRecord[];
  livePosts: CommunityPost[];
  liveAthletes: AthleteProfile[];
  liveContactRequests: ContactRequestItem[];
  liveReports: SafetyReportItem[];
  livePayments: PaymentRecordItem[];
  liveAuditLogs: AuditLogEntry[];
  savedEventIds: string[];
}> {
  const result = {
    liveEvents: [] as SportsEvent[],
    liveRegistrations: [] as EventRegistrationRecord[],
    livePosts: [] as CommunityPost[],
    liveAthletes: [] as AthleteProfile[],
    liveContactRequests: [] as ContactRequestItem[],
    liveReports: [] as SafetyReportItem[],
    livePayments: [] as PaymentRecordItem[],
    liveAuditLogs: [] as AuditLogEntry[],
    savedEventIds: [] as string[],
  };

  const registeredEventIds = new Set<string>();
  try {
    const regQuery =
      session.role === 'admin'
        ? query(collection(db, 'eventRegistrations'), limit(25))
        : session.role === 'organiser'
          ? query(collection(db, 'eventRegistrations'), where('organiserUid', '==', session.uid), limit(25))
          : query(collection(db, 'eventRegistrations'), where('athleteUid', '==', session.uid), limit(25));
    const regSnap = await getDocs(regQuery);
    result.liveRegistrations = regSnap.docs.map((d) => {
      const data = d.data() as Record<string, unknown>;
      const eventId = String(data.eventId ?? '');
      const status = (data.status as EventRegistrationRecord['status']) ?? 'Confirmed';
      if (
        String(data.athleteUid ?? '') === session.uid &&
        status !== 'Withdrawn' &&
        eventId
      ) {
        registeredEventIds.add(eventId);
      }
      return {
        id: d.id,
        eventId,
        eventTitle: String(data.eventTitle ?? ''),
        athleteUid: String(data.athleteUid ?? ''),
        organiserUid: String(data.organiserUid ?? ''),
        athleteName: String(data.athleteName ?? ''),
        sport: (data.sport as SupportedSport) ?? '100m Sprint',
        city: String(data.city ?? 'India'),
        status,
        createdAt: formatTs(data.createdAt),
      };
    });
  } catch {
    // Non-fatal
  }

  try {
    if (session.role === 'admin') {
      const evtSnap = await getDocs(query(collection(db, 'events'), limit(25)));
      result.liveEvents = evtSnap.docs.map((d) =>
        mapFirestoreEventDoc(d.id, d.data() as Record<string, unknown>, registeredEventIds)
      );
    } else if (
      session.role === 'organiser' ||
      (session.role === 'scout' && session.verificationStatus === 'APPROVED')
    ) {
      const [ownSnap, approvedSnap] = await Promise.all([
        getDocs(query(collection(db, 'events'), where('organiserUid', '==', session.uid), limit(25))),
        getDocs(
          query(
            collection(db, 'events'),
            where('moderationStatus', '==', 'APPROVED'),
            where('isPublished', '==', true),
            limit(25)
          )
        ),
      ]);
      const byId = new Map<string, SportsEvent>();
      for (const d of [...ownSnap.docs, ...approvedSnap.docs]) {
        byId.set(
          d.id,
          mapFirestoreEventDoc(d.id, d.data() as Record<string, unknown>, registeredEventIds)
        );
      }
      result.liveEvents = Array.from(byId.values());
    } else {
      const evtSnap = await getDocs(
        query(
          collection(db, 'events'),
          where('moderationStatus', '==', 'APPROVED'),
          where('isPublished', '==', true),
          limit(25)
        )
      );
      result.liveEvents = evtSnap.docs
        .map((d) =>
          mapFirestoreEventDoc(d.id, d.data() as Record<string, unknown>, registeredEventIds)
        )
        .filter((e) => e.moderationStatus === 'APPROVED' && e.isPublished !== false);
    }
  } catch {
    // Non-fatal
  }

  try {
    const postsQuery =
      session.role === 'admin'
        ? collection(db, 'posts')
        : query(collection(db, 'posts'), where('moderationStatus', '==', 'ACTIVE'));
    const postSnap = await getDocs(postsQuery);
    result.livePosts = postSnap.docs.map((d) => {
      const data = d.data() as Record<string, unknown>;
      const mediaType = (data.mediaType as 'none' | 'image' | 'video') ?? 'none';
      const mediaUrl = data.mediaUrl ? String(data.mediaUrl) : undefined;
      return {
        id: d.id,
        authorId: String(data.authorUid ?? ''),
        authorName: String(data.authorName ?? 'Athlete'),
        authorRole: (data.authorRole as UserRole) ?? 'athlete',
        authorSport: (data.authorSport as SupportedSport) ?? '100m Sprint',
        authorCity: String(data.authorCity ?? 'India'),
        authorAvatar: '',
        authorVerified: true,
        postType: (data.postType as CommunityPost['postType']) ?? 'Training Log',
        content: String(data.content ?? ''),
        metricHighlight: data.metricHighlight ? String(data.metricHighlight) : undefined,
        mediaType,
        imageUrl: mediaType === 'image' ? mediaUrl : undefined,
        videoUrl: mediaType === 'video' ? mediaUrl : undefined,
        linkedAchievementTitle: data.linkedAchievementTitle
          ? String(data.linkedAchievementTitle)
          : undefined,
        linkedEventTitle: data.linkedEventTitle ? String(data.linkedEventTitle) : undefined,
        createdAt: formatTs(data.createdAt),
        likes: Number(data.likesCount ?? 0),
        sharesCount: Number(data.sharesCount ?? 0),
        moderationStatus:
          (data.moderationStatus as CommunityPost['moderationStatus']) ?? 'ACTIVE',
        comments: [],
      };
    });
  } catch {
    // Non-fatal
  }

  if (session.role === 'athlete') {
    try {
      const savedSnap = await getDocs(collection(db, 'users', session.uid, 'savedEvents'));
      result.savedEventIds = savedSnap.docs.map((d) => d.id);
    } catch {
      // Non-fatal
    }
  }

  try {
    const crQuery =
      session.role === 'admin'
        ? collection(db, 'contactRequests')
        : session.role === 'scout'
          ? query(collection(db, 'contactRequests'), where('scoutUid', '==', session.uid))
          : query(collection(db, 'contactRequests'), where('athleteUid', '==', session.uid));
    const crSnap = await getDocs(crQuery);
    result.liveContactRequests = crSnap.docs.map((d) => {
      const data = d.data() as Record<string, unknown>;
      return {
        id: d.id,
        scoutUid: String(data.scoutUid ?? ''),
        scoutName: String(data.scoutName ?? ''),
        scoutOrganisation: data.scoutOrganisation ? String(data.scoutOrganisation) : undefined,
        athleteUid: String(data.athleteUid ?? ''),
        athleteName: String(data.athleteName ?? ''),
        sport: (data.sport as SupportedSport) ?? '100m Sprint',
        purpose: (data.purpose as ContactRequestItem['purpose']) ?? 'Trial Invitation',
        message: String(data.message ?? ''),
        athleteIsMinor: Boolean(data.athleteIsMinor),
        guardianConsentConfirmed: Boolean(data.guardianConsentConfirmed),
        guardianName: data.guardianName ? String(data.guardianName) : undefined,
        status: (data.status as ContactRequestItem['status']) ?? 'PENDING_ATHLETE_CONSENT',
        createdAt: formatTs(data.createdAt),
      };
    });
  } catch {
    // Non-fatal
  }

  if (session.role === 'admin') {
    try {
      const repSnap = await getDocs(collection(db, 'safetyReports'));
      result.liveReports = repSnap.docs.map((d) => {
        const data = d.data() as Record<string, unknown>;
        return {
          id: d.id,
          reporterUid: String(data.reporterUid ?? ''),
          targetType: (data.targetType as SafetyReportItem['targetType']) ?? 'post',
          targetId: String(data.targetId ?? ''),
          targetLabel: String(data.targetLabel ?? ''),
          reason: String(data.reason ?? ''),
          details: data.details ? String(data.details) : undefined,
          status: (data.status as SafetyReportItem['status']) ?? 'OPEN',
          createdAt: formatTs(data.createdAt),
        };
      });
    } catch {
      // Non-fatal
    }

    try {
      const audSnap = await getDocs(collection(db, 'auditLogs'));
      result.liveAuditLogs = audSnap.docs.map((d) => {
        const data = d.data() as Record<string, unknown>;
        return {
          id: d.id,
          actorUid: String(data.actorUid ?? ''),
          actorEmail: data.actorEmail ? String(data.actorEmail) : undefined,
          actorRole: (data.actorRole as UserRole) ?? 'athlete',
          action: String(data.action ?? ''),
          targetType: (data.targetType as AuditLogEntry['targetType']) ?? 'security',
          targetId: String(data.targetId ?? ''),
          summary: String(data.summary ?? ''),
          createdAt: formatTs(data.createdAt),
        };
      });
    } catch {
      // Non-fatal
    }
  }

  if (session.role === 'admin' || session.role === 'organiser') {
    try {
      const payQuery =
        session.role === 'admin'
          ? collection(db, 'payments')
          : query(collection(db, 'payments'), where('organiserUid', '==', session.uid));
      const paySnap = await getDocs(payQuery);
      result.livePayments = paySnap.docs.map((d) => {
        const data = d.data() as Record<string, unknown>;
        return {
          id: d.id,
          organiserUid: String(data.organiserUid ?? ''),
          organiserName: String(data.organiserName ?? ''),
          eventId: String(data.eventId ?? ''),
          eventTitle: String(data.eventTitle ?? ''),
          packageTier: (data.packageTier as EventPackageTier) ?? 'basic',
          amountInr: Number(data.amountInr ?? 0),
          currency: 'INR',
          razorpayOrderId: String(data.razorpayOrderId ?? ''),
          razorpayPaymentId: String(data.razorpayPaymentId ?? ''),
          serverVerificationSignature: String(data.serverVerificationSignature ?? ''),
          status: (data.status as PaymentRecordItem['status']) ?? 'PENDING_ADMIN_REVIEW',
          createdAt: formatTs(data.createdAt),
        };
      });
    } catch {
      // Non-fatal
    }
  }

  return result;
}
