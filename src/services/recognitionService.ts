import {
  collection,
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
} from 'firebase/firestore';
import {
  AccountVerificationStatus,
  AdminUserSummary,
  AppRoute,
  AthleteDisciplineTag,
  AthletePerformanceRecord,
  AthleteProfile,
  AuthenticatedSession,
  ClubProfile,
  EventRegistrationRecord,
  MatchFixture,
  MatchResultRecord,
  NotificationItem,
  ScoutNoteItem,
  SportDisciplineItem,
  SportsEvent,
  TeamRecord,
} from '../types/khelvexa';
import { db, handleFirestoreError, OperationType } from './firebaseClient';
import { recordAuditLog } from './platformService';

function makeId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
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
  if (typeof ts === 'string' && ts.trim()) return ts;
  return 'Just now';
}

function tsToMillis(ts: unknown): number {
  if (
    ts &&
    typeof ts === 'object' &&
    'toMillis' in ts &&
    typeof (ts as { toMillis: () => number }).toMillis === 'function'
  ) {
    return (ts as { toMillis: () => number }).toMillis();
  }
  return 0;
}

export const PREDEFINED_ATHLETICS_DISCIPLINES: Array<Omit<SportDisciplineItem, 'createdAt'>> = [
  {
    id: 'disc-sprint-100',
    name: '100m Sprint Specialist',
    category: 'Track',
    description: 'Verified explosive start, drive phase, and top-end 100m track velocity.',
    unitHint: 's',
    isActive: true,
    isPredefined: true,
  },
  {
    id: 'disc-sprint-200-400',
    name: '200m & 400m Speed Endurance',
    category: 'Track',
    description: 'Sustained anaerobic speed curve across 200m bends and 400m single-lap races.',
    unitHint: 's',
    isActive: true,
    isPredefined: true,
  },
  {
    id: 'disc-distance',
    name: 'Middle & Long Distance Pacing',
    category: 'Track',
    description: 'Verified aerobic threshold and tactical kick across 800m to 10,000m track events.',
    unitHint: 'min:s',
    isActive: true,
    isPredefined: true,
  },
  {
    id: 'disc-hurdles',
    name: 'Hurdles Rhythm Technician',
    category: 'Track',
    description: 'Lead-leg clearance efficiency and three-step stride cadence over hurdle barriers.',
    unitHint: 's',
    isActive: true,
    isPredefined: true,
  },
  {
    id: 'disc-relay',
    name: 'Relay Baton Exchange Specialist',
    category: 'Relays',
    description: 'Clean visual/blind handover execution and acceleration zone timing in 4×100m & 4×400m.',
    unitHint: 's',
    isActive: true,
    isPredefined: true,
  },
  {
    id: 'disc-jumps',
    name: 'Horizontal & Vertical Jumper',
    category: 'Jumps',
    description: 'Approach runway accuracy, takeoff impulse, and flight mechanics in Jump & Vault events.',
    unitHint: 'm',
    isActive: true,
    isPredefined: true,
  },
  {
    id: 'disc-throws',
    name: 'Throws Power & Release Specialist',
    category: 'Throws',
    description: 'Rotational torque and release trajectory across Shot Put, Discus, Javelin & Hammer.',
    unitHint: 'm',
    isActive: true,
    isPredefined: true,
  },
  {
    id: 'disc-road',
    name: 'Race Walk & Cross-Country Endurance',
    category: 'Road & Cross-Country',
    description: 'Verified gait compliance and multi-terrain endurance stamina.',
    unitHint: 'min:s',
    isActive: true,
    isPredefined: true,
  },
  {
    id: 'disc-tag-prospect',
    name: 'Khelvexa Rising Athletics Prospect',
    category: 'Recognition',
    description: 'Official Administrator recognition for standout grassroots trial progression.',
    unitHint: 'pts',
    isActive: true,
    isPredefined: true,
  },
  {
    id: 'disc-tag-qualifier',
    name: 'State & National Trial Qualifier',
    category: 'Recognition',
    description: 'Awarded to athletes meeting verified Khelvexa championship qualifying standards.',
    unitHint: 'mark',
    isActive: true,
    isPredefined: true,
  },
];

/* ==================== REAL-TIME FIRESTORE NOTIFICATIONS ==================== */

export async function createFirestoreNotification(params: {
  recipientUid: string;
  actorUid: string;
  relatedId?: string;
  title: string;
  description: string;
  category: NotificationItem['category'];
  targetRoute?: AppRoute;
}): Promise<void> {
  if (!params.recipientUid || !params.actorUid) return;
  const id = makeId('ntf');
  try {
    await setDoc(doc(db, 'notifications', id), {
      recipientUid: params.recipientUid,
      actorUid: params.actorUid,
      ...(params.relatedId ? { relatedId: params.relatedId.slice(0, 128) } : {}),
      title: params.title.slice(0, 100),
      description: params.description.slice(0, 300),
      category: params.category,
      targetRoute: params.targetRoute || 'dashboard',
      read: false,
      createdAt: serverTimestamp(),
    });
  } catch {
    // Non-fatal so primary workflow continues
  }
}

export function subscribeUserNotifications(
  uid: string,
  onUpdate: (items: NotificationItem[]) => void
): () => void {
  const q = query(collection(db, 'notifications'), where('recipientUid', '==', uid), limit(50));
  return onSnapshot(
    q,
    (snap) => {
      const sorted = [...snap.docs].sort(
        (a, b) => tsToMillis(b.data().createdAt) - tsToMillis(a.data().createdAt)
      );
      const mapped: NotificationItem[] = sorted.map((d) => {
        const data = d.data() as Record<string, unknown>;
        return {
          id: d.id,
          recipientUid: String(data.recipientUid ?? uid),
          actorUid: data.actorUid ? String(data.actorUid) : undefined,
          relatedId: data.relatedId ? String(data.relatedId) : undefined,
          title: String(data.title ?? 'Khelvexa Update'),
          description: String(data.description ?? ''),
          timeAgo: formatTs(data.createdAt),
          read: Boolean(data.read),
          targetRoute: (data.targetRoute as AppRoute) || 'dashboard',
          category: (data.category as NotificationItem['category']) || 'system',
        };
      });
      onUpdate(mapped);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, 'notifications');
    }
  );
}

export async function markNotificationReadInFirestore(notificationId: string): Promise<void> {
  try {
    const ref = doc(db, 'notifications', notificationId);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, { read: true });
    }
  } catch {
    // Safe ignore for non-Firestore sample notifications
  }
}

export async function markAllNotificationsReadInFirestore(
  notifications: NotificationItem[]
): Promise<void> {
  const unread = notifications.filter((n) => !n.read && n.id.startsWith('ntf_'));
  await Promise.all(unread.map((n) => markNotificationReadInFirestore(n.id)));
}

/* ==================== DISCIPLINES & ATHLETE RECOGNITION SYSTEM ==================== */

export async function seedPredefinedDisciplinesIfNeeded(adminUid: string): Promise<void> {
  try {
    const snap = await getDocs(query(collection(db, 'disciplines'), limit(2)));
    if (!snap.empty) return;
    await Promise.all(
      PREDEFINED_ATHLETICS_DISCIPLINES.map((d) =>
        setDoc(doc(db, 'disciplines', d.id), {
          ...d,
          createdByUid: adminUid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      )
    );
  } catch {
    // Non-fatal
  }
}

export async function adminSaveDiscipline(
  adminSession: AuthenticatedSession,
  payload: Omit<SportDisciplineItem, 'createdAt' | 'createdByUid'>
): Promise<SportDisciplineItem> {
  if (adminSession.role !== 'admin') {
    throw new Error('Only Administrators can manage official recognition disciplines.');
  }
  const id = payload.id || makeId('disc');
  const existing = await getDoc(doc(db, 'disciplines', id));
  const record = {
    name: payload.name.trim().slice(0, 80),
    category: payload.category,
    description: payload.description.trim().slice(0, 300),
    unitHint: (payload.unitHint || 'pts').trim().slice(0, 20),
    isActive: payload.isActive,
    isPredefined: Boolean(payload.isPredefined),
    createdByUid: adminSession.uid,
    updatedAt: serverTimestamp(),
  };
  try {
    if (existing.exists()) {
      await updateDoc(doc(db, 'disciplines', id), record);
    } else {
      await setDoc(doc(db, 'disciplines', id), {
        ...record,
        createdAt: serverTimestamp(),
      });
    }
    await recordAuditLog({
      actorUid: adminSession.uid,
      actorEmail: adminSession.email,
      actorRole: 'admin',
      action: existing.exists() ? 'DISCIPLINE_UPDATED' : 'DISCIPLINE_CREATED',
      targetType: 'recognition',
      targetId: id,
      summary: `${existing.exists() ? 'Updated' : 'Created'} recognition discipline "${record.name}" (${record.category}).`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `disciplines/${id}`);
  }

  return {
    id,
    name: record.name,
    category: record.category,
    description: record.description,
    unitHint: record.unitHint,
    isActive: record.isActive,
    isPredefined: record.isPredefined,
    createdByUid: adminSession.uid,
    createdAt: 'Just now',
  };
}

async function assertTargetIsAthlete(
  athleteUid: string,
  usersList: AdminUserSummary[],
  athletes: AthleteProfile[]
): Promise<{ uid: string; name: string }> {
  const userMatch = usersList.find((u) => u.uid === athleteUid);
  if (userMatch) {
    if (userMatch.role !== 'athlete') {
      throw new Error(
        `Invalid target: "${userMatch.displayName}" holds role "${userMatch.role}". Only Athletes can receive Discipline Tags and Official Performance Records.`
      );
    }
    return { uid: userMatch.uid, name: userMatch.displayName };
  }
  const userSnap = await getDoc(doc(db, 'users', athleteUid));
  if (userSnap.exists()) {
    const data = userSnap.data() as Record<string, unknown>;
    if (data.role !== 'athlete') {
      throw new Error(
        `Invalid target role "${String(data.role)}". Tags and official records apply exclusively to Athletes.`
      );
    }
    return { uid: athleteUid, name: String(data.displayName || 'Athlete') };
  }
  const ath = athletes.find((a) => a.id === athleteUid);
  if (ath) {
    return { uid: ath.id, name: ath.name };
  }
  throw new Error('Selected athlete account could not be verified.');
}

export async function adminAssignDisciplineTag(params: {
  adminSession: AuthenticatedSession;
  athleteUid: string;
  usersList: AdminUserSummary[];
  athletes: AthleteProfile[];
  disciplineId: string;
  disciplineName: string;
  sport: AthleteDisciplineTag['sport'];
  tagLabel: string;
  rationale: string;
}): Promise<AthleteDisciplineTag> {
  if (params.adminSession.role !== 'admin') {
    throw new Error('Only Administrators can assign Athlete Discipline Tags.');
  }
  const target = await assertTargetIsAthlete(params.athleteUid, params.usersList, params.athletes);
  const id = makeId('dtag');
  const tagLabel = params.tagLabel.trim().slice(0, 80);
  const rationale = params.rationale.trim().slice(0, 300);

  try {
    await setDoc(doc(db, 'athleteDisciplineTags', id), {
      athleteUid: target.uid,
      athleteName: target.name.slice(0, 80),
      disciplineId: params.disciplineId,
      disciplineName: params.disciplineName.slice(0, 80),
      sport: params.sport,
      tagLabel,
      rationale,
      status: 'ACTIVE',
      assignedByUid: params.adminSession.uid,
      assignedByName: params.adminSession.displayName.slice(0, 80),
      assignedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await createFirestoreNotification({
      recipientUid: target.uid,
      actorUid: params.adminSession.uid,
      relatedId: id,
      title: 'Official Sports Discipline Tag Awarded',
      description: `Khelvexa Admin awarded you "${tagLabel}" (${params.disciplineName}).`,
      category: 'recognition',
      targetRoute: 'dashboard',
    });

    await recordAuditLog({
      actorUid: params.adminSession.uid,
      actorEmail: params.adminSession.email,
      actorRole: 'admin',
      action: 'ATHLETE_TAG_ASSIGNED',
      targetType: 'recognition',
      targetId: target.uid,
      summary: `Awarded tag "${tagLabel}" (${params.disciplineName}) to athlete ${target.name}.`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `athleteDisciplineTags/${id}`);
  }

  return {
    id,
    athleteUid: target.uid,
    athleteName: target.name,
    disciplineId: params.disciplineId,
    disciplineName: params.disciplineName,
    sport: params.sport,
    tagLabel,
    rationale,
    status: 'ACTIVE',
    assignedByUid: params.adminSession.uid,
    assignedByName: params.adminSession.displayName,
    assignedAt: 'Just now',
  };
}

export async function adminUpdateOrRevokeDisciplineTag(params: {
  adminSession: AuthenticatedSession;
  tag: AthleteDisciplineTag;
  status: 'ACTIVE' | 'REVOKED';
  tagLabel?: string;
  rationale?: string;
  revokeReason?: string;
}): Promise<void> {
  if (params.adminSession.role !== 'admin') {
    throw new Error('Only Administrators can update or revoke Discipline Tags.');
  }
  try {
    const ref = doc(db, 'athleteDisciplineTags', params.tag.id);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, {
        status: params.status,
        ...(params.tagLabel ? { tagLabel: params.tagLabel.trim().slice(0, 80) } : {}),
        ...(params.rationale ? { rationale: params.rationale.trim().slice(0, 300) } : {}),
        ...(params.revokeReason ? { revokeReason: params.revokeReason.trim().slice(0, 200) } : {}),
        updatedAt: serverTimestamp(),
      });
    }
    await createFirestoreNotification({
      recipientUid: params.tag.athleteUid,
      actorUid: params.adminSession.uid,
      relatedId: params.tag.id,
      title:
        params.status === 'REVOKED'
          ? 'Discipline Tag Revoked'
          : 'Discipline Tag Updated',
      description:
        params.status === 'REVOKED'
          ? `Your "${params.tag.tagLabel}" tag was revoked by Khelvexa Admin.`
          : `Your "${params.tagLabel || params.tag.tagLabel}" tag details were updated.`,
      category: 'recognition',
      targetRoute: 'dashboard',
    });
    await recordAuditLog({
      actorUid: params.adminSession.uid,
      actorEmail: params.adminSession.email,
      actorRole: 'admin',
      action: params.status === 'REVOKED' ? 'ATHLETE_TAG_REVOKED' : 'ATHLETE_TAG_UPDATED',
      targetType: 'recognition',
      targetId: params.tag.id,
      summary: `${params.status === 'REVOKED' ? 'Revoked' : 'Updated'} tag "${params.tag.tagLabel}" on athlete ${params.tag.athleteName}.`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `athleteDisciplineTags/${params.tag.id}`);
  }
}

export async function adminPublishPerformanceRecord(params: {
  adminSession: AuthenticatedSession;
  athleteUid: string;
  usersList: AdminUserSummary[];
  athletes: AthleteProfile[];
  sport: AthletePerformanceRecord['sport'];
  disciplineName: string;
  metricName: string;
  metricValue: string;
  unit: string;
  eventOrMatchName: string;
  eventId?: string;
  matchId?: string;
  achievementDate: string;
  notes?: string;
}): Promise<AthletePerformanceRecord> {
  if (params.adminSession.role !== 'admin') {
    throw new Error('Only Administrators can publish Official Performance Records.');
  }
  const target = await assertTargetIsAthlete(params.athleteUid, params.usersList, params.athletes);
  const id = makeId('rec');

  try {
    await setDoc(doc(db, 'athletePerformanceRecords', id), {
      athleteUid: target.uid,
      athleteName: target.name.slice(0, 80),
      sport: params.sport,
      disciplineName: params.disciplineName.trim().slice(0, 80),
      metricName: params.metricName.trim().slice(0, 80),
      metricValue: params.metricValue.trim().slice(0, 40),
      unit: params.unit.trim().slice(0, 20),
      eventOrMatchName: params.eventOrMatchName.trim().slice(0, 140),
      ...(params.eventId ? { eventId: params.eventId } : {}),
      ...(params.matchId ? { matchId: params.matchId } : {}),
      achievementDate: params.achievementDate.trim().slice(0, 40),
      ...(params.notes ? { notes: params.notes.trim().slice(0, 300) } : {}),
      status: 'PUBLISHED',
      verifiedByUid: params.adminSession.uid,
      verifiedByName: params.adminSession.displayName.slice(0, 80),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await createFirestoreNotification({
      recipientUid: target.uid,
      actorUid: params.adminSession.uid,
      relatedId: id,
      title: 'Official Performance Record Published',
      description: `${params.metricName}: ${params.metricValue} ${params.unit} (${params.eventOrMatchName}) verified on your Digital ID.`,
      category: 'recognition',
      targetRoute: 'dashboard',
    });

    await recordAuditLog({
      actorUid: params.adminSession.uid,
      actorEmail: params.adminSession.email,
      actorRole: 'admin',
      action: 'OFFICIAL_RECORD_PUBLISHED',
      targetType: 'recognition',
      targetId: target.uid,
      summary: `Published official record ${params.metricName} (${params.metricValue} ${params.unit}) for ${target.name}.`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `athletePerformanceRecords/${id}`);
  }

  return {
    id,
    athleteUid: target.uid,
    athleteName: target.name,
    sport: params.sport,
    disciplineName: params.disciplineName,
    metricName: params.metricName,
    metricValue: params.metricValue,
    unit: params.unit,
    eventOrMatchName: params.eventOrMatchName,
    eventId: params.eventId,
    matchId: params.matchId,
    achievementDate: params.achievementDate,
    notes: params.notes,
    status: 'PUBLISHED',
    verifiedByUid: params.adminSession.uid,
    verifiedByName: params.adminSession.displayName,
    createdAt: 'Just now',
  };
}

export async function adminRevokePerformanceRecord(
  adminSession: AuthenticatedSession,
  record: AthletePerformanceRecord,
  nextStatus: 'PUBLISHED' | 'REVOKED'
): Promise<void> {
  if (adminSession.role !== 'admin') {
    throw new Error('Only Administrators can modify Official Performance Records.');
  }
  try {
    const ref = doc(db, 'athletePerformanceRecords', record.id);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, {
        status: nextStatus,
        updatedAt: serverTimestamp(),
      });
    }
    await createFirestoreNotification({
      recipientUid: record.athleteUid,
      actorUid: adminSession.uid,
      relatedId: record.id,
      title:
        nextStatus === 'REVOKED'
          ? 'Official Performance Record Revoked'
          : 'Official Performance Record Restored',
      description: `${record.metricName} (${record.metricValue} ${record.unit}) status changed to ${nextStatus}.`,
      category: 'recognition',
      targetRoute: 'dashboard',
    });
    await recordAuditLog({
      actorUid: adminSession.uid,
      actorEmail: adminSession.email,
      actorRole: 'admin',
      action: nextStatus === 'REVOKED' ? 'OFFICIAL_RECORD_REVOKED' : 'OFFICIAL_RECORD_RESTORED',
      targetType: 'recognition',
      targetId: record.id,
      summary: `${nextStatus} official performance record "${record.metricName}" for ${record.athleteName}.`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `athletePerformanceRecords/${record.id}`);
  }
}

/* ==================== ELIGIBILITY, EVENTS, CLUBS, TEAMS, MATCHES & RESULTS ==================== */

export function checkAthleteEventEligibility(params: {
  session: AuthenticatedSession | null;
  athlete?: AthleteProfile;
  event: SportsEvent;
  registrations: EventRegistrationRecord[];
}): { eligible: boolean; alreadyRegistered: boolean; reason?: string } {
  const { session, athlete, event, registrations } = params;
  if (!session) {
    return { eligible: true, alreadyRegistered: false };
  }
  if (session.role !== 'athlete') {
    return {
      eligible: false,
      alreadyRegistered: false,
      reason: 'Only registered Athlete accounts can enter competitions.',
    };
  }
  const activeReg = registrations.find(
    (r) =>
      r.eventId === event.id &&
      r.athleteUid === session.uid &&
      r.status !== 'Withdrawn' &&
      r.status !== 'Rejected'
  );
  if (activeReg || event.registered) {
    return {
      eligible: false,
      alreadyRegistered: true,
      reason: 'You are already registered for this event.',
    };
  }
  if (event.moderationStatus !== 'APPROVED' || event.isPublished === false) {
    return {
      eligible: false,
      alreadyRegistered: false,
      reason: 'This event is not currently open for athlete registration.',
    };
  }
  if (event.spotsLeft <= 0) {
    return {
      eligible: false,
      alreadyRegistered: false,
      reason: 'All participant spots for this event are currently filled.',
    };
  }

  const athleteAge = session.calculatedAge ?? athlete?.age;
  if (typeof event.minAge === 'number' && typeof athleteAge === 'number' && athleteAge < event.minAge) {
    return {
      eligible: false,
      alreadyRegistered: false,
      reason: `Minimum eligible age is ${event.minAge} yrs (your verified age: ${athleteAge} yrs).`,
    };
  }
  if (typeof event.maxAge === 'number' && typeof athleteAge === 'number' && athleteAge > event.maxAge) {
    return {
      eligible: false,
      alreadyRegistered: false,
      reason: `Maximum eligible age is ${event.maxAge} yrs (your verified age: ${athleteAge} yrs).`,
    };
  }

  const athleteAgeGroup = session.ageGroup ?? athlete?.ageGroup;
  if (
    event.ageGroup &&
    event.ageGroup !== 'All Categories' &&
    athleteAgeGroup &&
    event.ageGroup !== athleteAgeGroup &&
    typeof event.minAge !== 'number'
  ) {
    return {
      eligible: false,
      alreadyRegistered: false,
      reason: `This event is restricted to ${event.ageGroup} (your category: ${athleteAgeGroup}).`,
    };
  }

  const genderReq = event.genderEligibility || 'All';
  const athleteGender = session.gender ?? athlete?.gender;
  if (
    genderReq !== 'All' &&
    athleteGender &&
    athleteGender !== 'Prefer not to say' &&
    athleteGender !== genderReq
  ) {
    return {
      eligible: false,
      alreadyRegistered: false,
      reason: `This division is open to ${genderReq} athletes only.`,
    };
  }

  return { eligible: true, alreadyRegistered: false };
}

export async function withdrawEventRegistrationInFirestore(
  session: AuthenticatedSession,
  event: SportsEvent
): Promise<void> {
  const regDocId = `${event.id}_${session.uid}`;
  try {
    const regRef = doc(db, 'eventRegistrations', regDocId);
    const regSnap = await getDoc(regRef);
    if (regSnap.exists()) {
      await updateDoc(regRef, { status: 'Withdrawn' });
    }
    const subRef = doc(db, 'events', event.id, 'registrations', session.uid);
    const subSnap = await getDoc(subRef);
    if (subSnap.exists()) {
      await updateDoc(subRef, { status: 'Withdrawn' });
    }
    const evtRef = doc(db, 'events', event.id);
    const evtSnap = await getDoc(evtRef);
    if (evtSnap.exists()) {
      const data = evtSnap.data() as Record<string, unknown>;
      const total = Number(data.totalSpots ?? event.totalSpots);
      const left = Number(data.spotsLeft ?? event.spotsLeft);
      await updateDoc(evtRef, {
        spotsLeft: Math.min(total, left + 1),
        updatedAt: serverTimestamp(),
      });
    }
    await createFirestoreNotification({
      recipientUid: session.uid,
      actorUid: session.uid,
      relatedId: event.id,
      title: 'Event Registration Withdrawn',
      description: `Your entry for "${event.title}" has been withdrawn cleanly.`,
      category: 'event',
      targetRoute: 'events',
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `eventRegistrations/${regDocId}`);
  }
}

export async function updateRegistrationStatusInFirestore(
  actorSession: AuthenticatedSession,
  reg: EventRegistrationRecord,
  nextStatus: EventRegistrationRecord['status']
): Promise<void> {
  const regDocId = `${reg.eventId}_${reg.athleteUid}`;
  try {
    const ref = doc(db, 'eventRegistrations', regDocId);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, { status: nextStatus });
    }
    const subRef = doc(db, 'events', reg.eventId, 'registrations', reg.athleteUid);
    const subSnap = await getDoc(subRef);
    if (subSnap.exists()) {
      await updateDoc(subRef, { status: nextStatus });
    }
    await createFirestoreNotification({
      recipientUid: reg.athleteUid,
      actorUid: actorSession.uid,
      relatedId: reg.eventId,
      title: `Event Entry ${nextStatus}`,
      description: `Your registration status for "${reg.eventTitle}" was updated to ${nextStatus}.`,
      category: 'event',
      targetRoute: 'dashboard',
    });
  } catch {
    // Non-fatal fallback for seed rows
  }
}

export async function saveClubProfileInFirestore(
  session: AuthenticatedSession,
  payload: {
    clubName: string;
    sportFocus: ClubProfile['sportFocus'];
    city: string;
    state: string;
    registrationCode: string;
    contactEmail?: string;
    contactPhone?: string;
    description: string;
  }
): Promise<ClubProfile> {
  const clubId = session.uid;
  const ref = doc(db, 'clubs', clubId);
  const snap = await getDoc(ref);
  const existingData = snap.exists() ? (snap.data() as Record<string, unknown>) : null;
  const verificationStatus: AccountVerificationStatus =
    (existingData?.verificationStatus as AccountVerificationStatus) ||
    session.verificationStatus ||
    'PENDING_VERIFICATION';
  const verifiedBadge = Boolean(existingData?.verifiedBadge ?? verificationStatus === 'APPROVED');
  const affiliatedAthleteIds: string[] = Array.isArray(existingData?.affiliatedAthleteIds)
    ? (existingData!.affiliatedAthleteIds as string[])
    : [];

  try {
    const docPayload = {
      ownerUid: session.uid,
      clubName: payload.clubName.trim().slice(0, 120),
      sportFocus: payload.sportFocus,
      city: payload.city.trim().slice(0, 60),
      state: payload.state.trim().slice(0, 60),
      registrationCode: payload.registrationCode.trim().slice(0, 60),
      ...(payload.contactEmail ? { contactEmail: payload.contactEmail.trim().slice(0, 160) } : {}),
      ...(payload.contactPhone ? { contactPhone: payload.contactPhone.trim().slice(0, 24) } : {}),
      description: payload.description.trim().slice(0, 500),
      verificationStatus,
      verifiedBadge,
      affiliatedAthleteIds: affiliatedAthleteIds.slice(0, 50),
      updatedAt: serverTimestamp(),
    };
    if (snap.exists()) {
      await updateDoc(ref, docPayload);
    } else {
      await setDoc(ref, {
        ...docPayload,
        createdAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `clubs/${clubId}`);
  }

  return {
    id: clubId,
    ownerUid: session.uid,
    clubName: payload.clubName.trim(),
    sportFocus: payload.sportFocus,
    city: payload.city.trim(),
    state: payload.state.trim(),
    registrationCode: payload.registrationCode.trim(),
    contactEmail: payload.contactEmail?.trim(),
    contactPhone: payload.contactPhone?.trim(),
    description: payload.description.trim(),
    verificationStatus,
    verifiedBadge,
    affiliatedAthleteIds,
    createdAt: 'Just now',
  };
}

export async function adminVerifyClubInFirestore(
  adminSession: AuthenticatedSession,
  club: ClubProfile,
  status: AccountVerificationStatus
): Promise<void> {
  if (adminSession.role !== 'admin') {
    throw new Error('Only Administrators can verify Sports Clubs.');
  }
  const verifiedBadge = status === 'APPROVED';
  try {
    await updateDoc(doc(db, 'clubs', club.id), {
      verificationStatus: status,
      verifiedBadge,
      updatedAt: serverTimestamp(),
    });
    await createFirestoreNotification({
      recipientUid: club.ownerUid,
      actorUid: adminSession.uid,
      relatedId: club.id,
      title: `Sports Club Status: ${status}`,
      description: `Your club "${club.clubName}" verification status is now ${status}.`,
      category: 'system',
      targetRoute: 'dashboard',
    });
    await recordAuditLog({
      actorUid: adminSession.uid,
      actorEmail: adminSession.email,
      actorRole: 'admin',
      action: `CLUB_${status}`,
      targetType: 'club',
      targetId: club.id,
      summary: `Club "${club.clubName}" updated to ${status}.`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `clubs/${club.id}`);
  }
}

export async function createOrUpdateTeamInFirestore(
  session: AuthenticatedSession,
  team: Omit<TeamRecord, 'id' | 'createdByUid' | 'createdAt'> & { id?: string }
): Promise<TeamRecord> {
  const id = team.id || makeId('team');
  const memberUids = team.memberUids.slice(0, 30);
  const memberNames = team.memberNames.slice(0, 30);
  try {
    await setDoc(doc(db, 'teams', id), {
      eventId: team.eventId,
      eventTitle: team.eventTitle.slice(0, 140),
      teamName: team.teamName.trim().slice(0, 100),
      sport: team.sport,
      ...(team.clubName ? { clubName: team.clubName.trim().slice(0, 100) } : {}),
      memberUids,
      memberNames,
      createdByUid: session.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `teams/${id}`);
  }
  return {
    id,
    eventId: team.eventId,
    eventTitle: team.eventTitle,
    teamName: team.teamName.trim(),
    sport: team.sport,
    clubName: team.clubName,
    memberUids,
    memberNames,
    createdByUid: session.uid,
    createdAt: 'Just now',
  };
}

export async function adminSaveMatchFixtureInFirestore(
  adminSession: AuthenticatedSession,
  fixture: Omit<MatchFixture, 'id' | 'createdByUid' | 'createdAt'> & { id?: string }
): Promise<MatchFixture> {
  if (adminSession.role !== 'admin') {
    throw new Error('Only Administrators can schedule official Khelvexa matches and heats.');
  }
  const id = fixture.id || makeId('mat');
  const ref = doc(db, 'matches', id);
  const snap = await getDoc(ref);
  const participantUids = fixture.participantUids.slice(0, 40);
  const participantNames = fixture.participantNames.slice(0, 40);

  const payload = {
    eventId: fixture.eventId,
    eventTitle: fixture.eventTitle.slice(0, 140),
    title: fixture.title.trim().slice(0, 120),
    sport: fixture.sport,
    eventFormat: fixture.eventFormat,
    roundLabel: fixture.roundLabel.trim().slice(0, 60),
    scheduledDate: fixture.scheduledDate.trim().slice(0, 40),
    scheduledTime: fixture.scheduledTime.trim().slice(0, 40),
    venue: fixture.venue.trim().slice(0, 140),
    participantUids,
    participantNames,
    ...(fixture.teamIds?.length ? { teamIds: fixture.teamIds.slice(0, 20) } : {}),
    ...(fixture.teamNames?.length ? { teamNames: fixture.teamNames.slice(0, 20) } : {}),
    status: fixture.status,
    ...(fixture.notes ? { notes: fixture.notes.trim().slice(0, 300) } : {}),
    createdByUid: adminSession.uid,
    updatedAt: serverTimestamp(),
  };

  try {
    if (snap.exists()) {
      await updateDoc(ref, payload);
    } else {
      await setDoc(ref, { ...payload, createdAt: serverTimestamp() });
    }

    await Promise.all(
      participantUids.map((uid) =>
        createFirestoreNotification({
          recipientUid: uid,
          actorUid: adminSession.uid,
          relatedId: id,
          title: snap.exists() ? 'Match / Heat Schedule Updated' : 'Match / Heat Fixture Scheduled',
          description: `${payload.title} (${payload.roundLabel}) · ${payload.scheduledDate} ${payload.scheduledTime} at ${payload.venue}.`,
          category: 'match',
          targetRoute: 'dashboard',
        })
      )
    );

    await recordAuditLog({
      actorUid: adminSession.uid,
      actorEmail: adminSession.email,
      actorRole: 'admin',
      action: snap.exists() ? 'MATCH_UPDATED' : 'MATCH_SCHEDULED',
      targetType: 'match',
      targetId: id,
      summary: `${snap.exists() ? 'Updated' : 'Scheduled'} fixture "${payload.title}" (${payload.eventFormat}) for ${payload.eventTitle}.`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `matches/${id}`);
  }

  return {
    id,
    ...fixture,
    participantUids,
    participantNames,
    createdByUid: adminSession.uid,
    createdAt: 'Just now',
  };
}

export async function adminPublishMatchResultInFirestore(
  adminSession: AuthenticatedSession,
  result: Omit<MatchResultRecord, 'id' | 'publishedByUid' | 'publishedByName' | 'publishedAt'>
): Promise<MatchResultRecord> {
  if (adminSession.role !== 'admin') {
    throw new Error('Only Administrators can publish official match & competition results.');
  }
  const id = makeId('res');
  const entries = result.entries.slice(0, 40);
  try {
    await setDoc(doc(db, 'matchResults', id), {
      matchId: result.matchId,
      matchTitle: result.matchTitle.slice(0, 120),
      eventId: result.eventId,
      eventTitle: result.eventTitle.slice(0, 140),
      sport: result.sport,
      eventFormat: result.eventFormat,
      entries,
      summary: result.summary.trim().slice(0, 400),
      publishedByUid: adminSession.uid,
      publishedByName: adminSession.displayName.slice(0, 80),
      publishedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const matchRef = doc(db, 'matches', result.matchId);
    const matchSnap = await getDoc(matchRef);
    const notifyUids = new Set<string>();
    if (matchSnap.exists()) {
      const mData = matchSnap.data() as Record<string, unknown>;
      if (Array.isArray(mData.participantUids)) {
        for (const u of mData.participantUids) {
          if (typeof u === 'string') notifyUids.add(u);
        }
      }
      await updateDoc(matchRef, {
        status: 'COMPLETED',
        updatedAt: serverTimestamp(),
      });
    }
    for (const entry of entries) {
      if (entry.participantId && !entry.participantId.startsWith('team_')) {
        notifyUids.add(entry.participantId);
      }
    }

    await Promise.all(
      Array.from(notifyUids).map((uid) =>
        createFirestoreNotification({
          recipientUid: uid,
          actorUid: adminSession.uid,
          relatedId: id,
          title: 'Official Competition Result Published',
          description: `Results published for ${result.matchTitle} (${result.eventTitle}): ${result.summary.slice(0, 120)}`,
          category: 'result',
          targetRoute: 'dashboard',
        })
      )
    );

    await recordAuditLog({
      actorUid: adminSession.uid,
      actorEmail: adminSession.email,
      actorRole: 'admin',
      action: 'MATCH_RESULT_PUBLISHED',
      targetType: 'match',
      targetId: id,
      summary: `Published official results for "${result.matchTitle}" (${entries.length} placements).`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `matchResults/${id}`);
  }

  return {
    id,
    ...result,
    entries,
    publishedByUid: adminSession.uid,
    publishedByName: adminSession.displayName,
    publishedAt: 'Just now',
  };
}

export async function saveScoutNoteInFirestore(
  session: AuthenticatedSession,
  payload: {
    athleteUid: string;
    athleteName: string;
    note: string;
    rating?: number;
  }
): Promise<ScoutNoteItem> {
  if (session.role !== 'scout' && session.role !== 'admin') {
    throw new Error('Only Scouts or Administrators can save scouting evaluation notes.');
  }
  const ref = doc(db, 'users', session.uid, 'scoutNotes', payload.athleteUid);
  const safeNote = payload.note.trim().slice(0, 600);
  const safeRating =
    typeof payload.rating === 'number' ? Math.max(1, Math.min(5, Math.round(payload.rating))) : 4;
  try {
    await setDoc(ref, {
      scoutUid: session.uid,
      athleteUid: payload.athleteUid,
      athleteName: payload.athleteName.slice(0, 80),
      note: safeNote,
      rating: safeRating,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${session.uid}/scoutNotes/${payload.athleteUid}`);
  }
  return {
    id: payload.athleteUid,
    scoutUid: session.uid,
    athleteUid: payload.athleteUid,
    athleteName: payload.athleteName,
    note: safeNote,
    rating: safeRating,
    updatedAt: 'Just now',
  };
}

/* ==================== FETCH RECOGNITION & OPERATIONS DATA ==================== */

export async function fetchAllRecognitionAndOperationsData(session: AuthenticatedSession): Promise<{
  disciplines: SportDisciplineItem[];
  disciplineTags: AthleteDisciplineTag[];
  performanceRecords: AthletePerformanceRecord[];
  clubs: ClubProfile[];
  teams: TeamRecord[];
  matches: MatchFixture[];
  matchResults: MatchResultRecord[];
  registrations: EventRegistrationRecord[];
  scoutNotes: ScoutNoteItem[];
}> {
  const out = {
    disciplines: [] as SportDisciplineItem[],
    disciplineTags: [] as AthleteDisciplineTag[],
    performanceRecords: [] as AthletePerformanceRecord[],
    clubs: [] as ClubProfile[],
    teams: [] as TeamRecord[],
    matches: [] as MatchFixture[],
    matchResults: [] as MatchResultRecord[],
    registrations: [] as EventRegistrationRecord[],
    scoutNotes: [] as ScoutNoteItem[],
  };

  try {
    const discSnap = await getDocs(collection(db, 'disciplines'));
    if (!discSnap.empty) {
      out.disciplines = discSnap.docs.map((d) => {
        const data = d.data() as Record<string, unknown>;
        return {
          id: d.id,
          name: String(data.name ?? ''),
          category: (data.category as SportDisciplineItem['category']) ?? 'Track',
          description: String(data.description ?? ''),
          unitHint: data.unitHint ? String(data.unitHint) : undefined,
          isActive: Boolean(data.isActive ?? true),
          isPredefined: Boolean(data.isPredefined ?? false),
          createdByUid: data.createdByUid ? String(data.createdByUid) : undefined,
          createdAt: formatTs(data.createdAt),
        };
      });
    } else {
      out.disciplines = PREDEFINED_ATHLETICS_DISCIPLINES.map((d) => ({
        ...d,
        createdAt: 'Predefined',
      }));
    }
  } catch {
    out.disciplines = PREDEFINED_ATHLETICS_DISCIPLINES.map((d) => ({
      ...d,
      createdAt: 'Predefined',
    }));
  }

  try {
    const tagsSnap = await getDocs(query(collection(db, 'athleteDisciplineTags'), limit(100)));
    out.disciplineTags = tagsSnap.docs.map((d) => {
      const data = d.data() as Record<string, unknown>;
      return {
        id: d.id,
        athleteUid: String(data.athleteUid ?? ''),
        athleteName: String(data.athleteName ?? ''),
        disciplineId: String(data.disciplineId ?? ''),
        disciplineName: String(data.disciplineName ?? ''),
        sport: (data.sport as AthleteDisciplineTag['sport']) ?? '100m Sprint',
        tagLabel: String(data.tagLabel ?? ''),
        rationale: String(data.rationale ?? ''),
        status: (data.status as AthleteDisciplineTag['status']) ?? 'ACTIVE',
        assignedByUid: String(data.assignedByUid ?? ''),
        assignedByName: String(data.assignedByName ?? 'Khelvexa Admin'),
        assignedAt: formatTs(data.assignedAt),
        revokeReason: data.revokeReason ? String(data.revokeReason) : undefined,
      };
    });
  } catch {
    // Non-fatal
  }

  try {
    const recSnap = await getDocs(query(collection(db, 'athletePerformanceRecords'), limit(100)));
    out.performanceRecords = recSnap.docs.map((d) => {
      const data = d.data() as Record<string, unknown>;
      return {
        id: d.id,
        athleteUid: String(data.athleteUid ?? ''),
        athleteName: String(data.athleteName ?? ''),
        sport: (data.sport as AthletePerformanceRecord['sport']) ?? '100m Sprint',
        disciplineName: String(data.disciplineName ?? ''),
        metricName: String(data.metricName ?? ''),
        metricValue: String(data.metricValue ?? ''),
        unit: String(data.unit ?? ''),
        eventOrMatchName: String(data.eventOrMatchName ?? ''),
        eventId: data.eventId ? String(data.eventId) : undefined,
        matchId: data.matchId ? String(data.matchId) : undefined,
        achievementDate: String(data.achievementDate ?? ''),
        notes: data.notes ? String(data.notes) : undefined,
        status: (data.status as AthletePerformanceRecord['status']) ?? 'PUBLISHED',
        verifiedByUid: String(data.verifiedByUid ?? ''),
        verifiedByName: String(data.verifiedByName ?? 'Khelvexa Admin'),
        createdAt: formatTs(data.createdAt),
      };
    });
  } catch {
    // Non-fatal
  }

  try {
    const clubSnap = await getDocs(query(collection(db, 'clubs'), limit(50)));
    out.clubs = clubSnap.docs.map((d) => {
      const data = d.data() as Record<string, unknown>;
      return {
        id: d.id,
        ownerUid: String(data.ownerUid ?? d.id),
        clubName: String(data.clubName ?? ''),
        sportFocus: (data.sportFocus as ClubProfile['sportFocus']) ?? '100m Sprint',
        city: String(data.city ?? ''),
        state: String(data.state ?? ''),
        registrationCode: String(data.registrationCode ?? ''),
        contactEmail: data.contactEmail ? String(data.contactEmail) : undefined,
        contactPhone: data.contactPhone ? String(data.contactPhone) : undefined,
        description: String(data.description ?? ''),
        verificationStatus:
          (data.verificationStatus as AccountVerificationStatus) ?? 'PENDING_VERIFICATION',
        verifiedBadge: Boolean(data.verifiedBadge),
        affiliatedAthleteIds: Array.isArray(data.affiliatedAthleteIds)
          ? (data.affiliatedAthleteIds as string[])
          : [],
        createdAt: formatTs(data.createdAt),
      };
    });
  } catch {
    // Non-fatal
  }

  try {
    const teamSnap = await getDocs(query(collection(db, 'teams'), limit(60)));
    out.teams = teamSnap.docs.map((d) => {
      const data = d.data() as Record<string, unknown>;
      return {
        id: d.id,
        eventId: String(data.eventId ?? ''),
        eventTitle: String(data.eventTitle ?? ''),
        teamName: String(data.teamName ?? ''),
        sport: (data.sport as TeamRecord['sport']) ?? '4×100m Relay',
        clubName: data.clubName ? String(data.clubName) : undefined,
        memberUids: Array.isArray(data.memberUids) ? (data.memberUids as string[]) : [],
        memberNames: Array.isArray(data.memberNames) ? (data.memberNames as string[]) : [],
        createdByUid: String(data.createdByUid ?? ''),
        createdAt: formatTs(data.createdAt),
      };
    });
  } catch {
    // Non-fatal
  }

  try {
    const matSnap = await getDocs(query(collection(db, 'matches'), limit(80)));
    out.matches = matSnap.docs.map((d) => {
      const data = d.data() as Record<string, unknown>;
      return {
        id: d.id,
        eventId: String(data.eventId ?? ''),
        eventTitle: String(data.eventTitle ?? ''),
        title: String(data.title ?? ''),
        sport: (data.sport as MatchFixture['sport']) ?? '100m Sprint',
        eventFormat: (data.eventFormat as MatchFixture['eventFormat']) ?? 'individual',
        roundLabel: String(data.roundLabel ?? 'Heat 1'),
        scheduledDate: String(data.scheduledDate ?? ''),
        scheduledTime: String(data.scheduledTime ?? ''),
        venue: String(data.venue ?? ''),
        participantUids: Array.isArray(data.participantUids) ? (data.participantUids as string[]) : [],
        participantNames: Array.isArray(data.participantNames)
          ? (data.participantNames as string[])
          : [],
        teamIds: Array.isArray(data.teamIds) ? (data.teamIds as string[]) : undefined,
        teamNames: Array.isArray(data.teamNames) ? (data.teamNames as string[]) : undefined,
        status: (data.status as MatchFixture['status']) ?? 'SCHEDULED',
        notes: data.notes ? String(data.notes) : undefined,
        createdByUid: String(data.createdByUid ?? ''),
        createdAt: formatTs(data.createdAt),
      };
    });
  } catch {
    // Non-fatal
  }

  try {
    const resSnap = await getDocs(query(collection(db, 'matchResults'), limit(80)));
    out.matchResults = resSnap.docs.map((d) => {
      const data = d.data() as Record<string, unknown>;
      return {
        id: d.id,
        matchId: String(data.matchId ?? ''),
        matchTitle: String(data.matchTitle ?? ''),
        eventId: String(data.eventId ?? ''),
        eventTitle: String(data.eventTitle ?? ''),
        sport: (data.sport as MatchResultRecord['sport']) ?? '100m Sprint',
        eventFormat: (data.eventFormat as MatchResultRecord['eventFormat']) ?? 'individual',
        entries: Array.isArray(data.entries)
          ? (data.entries as MatchResultRecord['entries'])
          : [],
        summary: String(data.summary ?? ''),
        publishedByUid: String(data.publishedByUid ?? ''),
        publishedByName: String(data.publishedByName ?? 'Khelvexa Admin'),
        publishedAt: formatTs(data.publishedAt),
      };
    });
  } catch {
    // Non-fatal
  }

  try {
    const regQuery =
      session.role === 'admin'
        ? query(collection(db, 'eventRegistrations'), limit(150))
        : session.role === 'organiser' || session.role === 'scout'
          ? query(
              collection(db, 'eventRegistrations'),
              where('organiserUid', '==', session.uid),
              limit(100)
            )
          : query(
              collection(db, 'eventRegistrations'),
              where('athleteUid', '==', session.uid),
              limit(60)
            );
    const regSnap = await getDocs(regQuery);
    out.registrations = regSnap.docs.map((d) => {
      const data = d.data() as Record<string, unknown>;
      return {
        id: d.id,
        eventId: String(data.eventId ?? d.id.split('_')[0] ?? ''),
        eventTitle: String(data.eventTitle ?? 'Khelvexa Athletics Event'),
        athleteUid: String(data.athleteUid ?? ''),
        organiserUid: String(data.organiserUid ?? ''),
        athleteName: String(data.athleteName ?? 'Athlete'),
        sport: (data.sport as EventRegistrationRecord['sport']) ?? '100m Sprint',
        city: String(data.city ?? 'India'),
        status: (data.status as EventRegistrationRecord['status']) ?? 'Confirmed',
        createdAt: formatTs(data.createdAt),
      };
    });
  } catch {
    // Non-fatal
  }

  if (session.role === 'scout' || session.role === 'admin') {
    try {
      const notesSnap = await getDocs(
        query(collection(db, 'users', session.uid, 'scoutNotes'), limit(80))
      );
      out.scoutNotes = notesSnap.docs.map((d) => {
        const data = d.data() as Record<string, unknown>;
        return {
          id: d.id,
          scoutUid: String(data.scoutUid ?? session.uid),
          athleteUid: String(data.athleteUid ?? d.id),
          athleteName: String(data.athleteName ?? ''),
          note: String(data.note ?? ''),
          rating: typeof data.rating === 'number' ? data.rating : 4,
          updatedAt: formatTs(data.updatedAt),
        };
      });
    } catch {
      // Non-fatal
    }
  }

  return out;
}
