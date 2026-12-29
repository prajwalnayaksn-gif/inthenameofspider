import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  Bookmark,
  Calendar,
  CheckCircle2,
  Eye,
  FileCheck2,
  Loader2,
  Lock,
  MapPin,
  Plus,
  Search,
  Send,
  ShieldCheck,
  Sliders,
  Sparkles,
  Upload,
  UserCheck,
} from 'lucide-react';
import {
  AccountVerificationStatus,
  AgeGroup,
  ATHLETICS_DISCIPLINE_GROUPS,
  AthleteProfile,
  AuthenticatedSession,
  ContactRequestItem,
  EVENT_FORMAT_CATEGORIES,
  EventFormatCategory,
  NotificationItem,
  PaymentRecordItem,
  SportsEvent,
  SUPPORTED_SPORTS,
  SupportedSport,
  ThemeMode,
  UserSettingsPreferences,
  VerificationQueueItem,
} from '../../types/khelvexa';
import {
  submitScoutReconsideration,
  submitZeroStorageVerificationReport,
} from '../../services/authService';
import { auth } from '../../services/firebaseClient';
import {
  runVerifyAndDiscardPrecheck,
  ZeroStorageVerificationReport,
} from '../../services/storageService';
import { UserAvatar } from '../BrandMark';
import { SettingsWorkspace } from '../SettingsWorkspace';

interface ScoutDashboardProps {
  session: AuthenticatedSession;
  initialTab?: string;
  athletes: AthleteProfile[];
  events: SportsEvent[];
  shortlistedIds: string[];
  contactRequests: ContactRequestItem[];
  notifications: NotificationItem[];
  verificationTicket: VerificationQueueItem | null;
  onVerificationTicketUpdated: (ticket: VerificationQueueItem) => void;
  settings: UserSettingsPreferences;
  onUpdateSettings: (next: UserSettingsPreferences) => Promise<void>;
  onSetTheme: (mode: ThemeMode) => void;
  onClearLocalCache: () => void;
  onExportUserData: () => void;
  onSessionUpdated?: (updated: AuthenticatedSession) => void;
  onToggleShortlist: (athleteId: string) => void;
  onInspectAthlete: (athlete: AthleteProfile) => void;
  onOpenContactRequest: (athlete: AthleteProfile) => void;
  onCreateEvent: (event: SportsEvent, paymentRecord?: PaymentRecordItem) => Promise<void>;
  onMarkNotificationRead: (id: string) => void;
}

type ScoutTab =
  | 'search'
  | 'shortlist'
  | 'requests'
  | 'events'
  | 'notifications'
  | 'verification'
  | 'settings';

function formatVerificationStatusLabel(status: AccountVerificationStatus): {
  label: string;
  toneClass: string;
} {
  switch (status) {
    case 'APPROVED':
      return { label: 'Approved', toneClass: 'text-[#4A6B00] dark:text-[#C6FF32]' };
    case 'UNDER_REVIEW':
      return { label: 'Under Review', toneClass: 'text-sky-500' };
    case 'ADDITIONAL_INFO_REQUIRED':
      return { label: 'Additional Information Required', toneClass: 'text-amber-500' };
    case 'REJECTED':
      return { label: 'Rejected', toneClass: 'text-red-500' };
    case 'SUSPENDED':
      return { label: 'Suspended', toneClass: 'text-red-600' };
    default:
      return { label: 'Pending Review', toneClass: 'text-amber-500' };
  }
}

export function ScoutDashboard({
  session,
  initialTab,
  athletes,
  events,
  shortlistedIds,
  contactRequests,
  notifications,
  verificationTicket,
  onVerificationTicketUpdated,
  settings,
  onUpdateSettings,
  onSetTheme,
  onClearLocalCache,
  onExportUserData,
  onSessionUpdated,
  onToggleShortlist,
  onInspectAthlete,
  onOpenContactRequest,
  onCreateEvent,
  onMarkNotificationRead,
}: ScoutDashboardProps) {
  const isScoutApproved = session.verificationStatus === 'APPROVED';

  const allowedScoutTabs: ScoutTab[] = [
    'search',
    'shortlist',
    'requests',
    'events',
    'notifications',
    'verification',
    'settings',
  ];
  const [tab, setTab] = useState<ScoutTab>(
    initialTab && allowedScoutTabs.includes(initialTab as ScoutTab)
      ? (initialTab as ScoutTab)
      : isScoutApproved
        ? 'search'
        : 'verification'
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [sportFilter, setSportFilter] = useState<'All' | SupportedSport>('All');
  const [stateFilter, setStateFilter] = useState<'All' | string>('All');
  const [ageGroupFilter, setAgeGroupFilter] = useState<'All' | AgeGroup>('All');
  const [perfFilter, setPerfFilter] = useState('');

  // Scout Athletics Event Publishing form
  const [evtTitle, setEvtTitle] = useState('');
  const [evtSport, setEvtSport] = useState<SupportedSport>(session.sport || '100m Sprint');
  const [evtFormat, setEvtFormat] = useState<EventFormatCategory>(
    'Athletics Talent Identification Events'
  );
  const [evtLevel, setEvtLevel] = useState<SportsEvent['level']>('State');
  const [evtAgeGroup, setEvtAgeGroup] = useState<AgeGroup | 'All Categories'>('All Categories');
  const [evtDate, setEvtDate] = useState('16 – 17 May 2026');
  const [evtDeadline, setEvtDeadline] = useState('10 May 2026');
  const [evtLocation, setEvtLocation] = useState('');
  const [evtState, setEvtState] = useState(session.state || 'Karnataka');
  const [evtEligibility, setEvtEligibility] = useState('');
  const [evtDescription, setEvtDescription] = useState('');
  const [evtBusy, setEvtBusy] = useState(false);
  const [evtMessage, setEvtMessage] = useState<string | null>(null);

  // Reconsideration / Additional Document state
  const [reconNote, setReconNote] = useState('');
  const [reconDocRef, setReconDocRef] = useState(verificationTicket?.documentHash || '');
  const [reconEvidence, setReconEvidence] = useState(
    verificationTicket?.professionalEvidence || ''
  );
  const [reconZeroReport, setReconZeroReport] = useState<ZeroStorageVerificationReport | null>(
    null
  );
  const [reconBusy, setReconBusy] = useState(false);
  const [reconFeedback, setReconFeedback] = useState<string | null>(null);
  const [reconError, setReconError] = useState<string | null>(null);

  useEffect(() => {
    if (verificationTicket) {
      setReconDocRef((prev) => prev || verificationTicket.documentHash);
      setReconEvidence((prev) => prev || verificationTicket.professionalEvidence || '');
    }
  }, [verificationTicket]);

  const uniqueStates = useMemo(
    () => Array.from(new Set(athletes.map((a) => a.state))).sort(),
    [athletes]
  );

  const filteredAthletes = useMemo(() => {
    return athletes.filter((ath) => {
      if (ath.privacyTier === 'Private') return false;
      const q = searchQuery.toLowerCase().trim();
      const pq = perfFilter.toLowerCase().trim();
      const matchQ =
        !q ||
        ath.name.toLowerCase().includes(q) ||
        ath.city.toLowerCase().includes(q) ||
        ath.state.toLowerCase().includes(q) ||
        ath.discipline.toLowerCase().includes(q);
      const matchSport = sportFilter === 'All' || ath.sport === sportFilter;
      const matchState = stateFilter === 'All' || ath.state === stateFilter;
      const matchAge = ageGroupFilter === 'All' || ath.ageGroup === ageGroupFilter;
      const matchPerf =
        !pq ||
        ath.personalBest.toLowerCase().includes(pq) ||
        ath.performanceGrowth.toLowerCase().includes(pq);
      return matchQ && matchSport && matchState && matchAge && matchPerf;
    });
  }, [athletes, searchQuery, sportFilter, stateFilter, ageGroupFilter, perfFilter]);

  const shortlistedAthletes = athletes.filter((a) => shortlistedIds.includes(a.id));
  const myRequests = contactRequests.filter((cr) => cr.scoutUid === session.uid);

  const handleReconFilePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setReconError(null);
    const file = e.target.files?.[0];
    if (!file) {
      setReconZeroReport(null);
      return;
    }
    try {
      const idToken = await auth.currentUser?.getIdToken().catch(() => null);
      const report = await runVerifyAndDiscardPrecheck({
        file,
        applicantRole: 'scout',
        fullName: session.displayName,
        dateOfBirth: session.dateOfBirth,
        organisationName: session.organisationName,
        identityDocRef: reconDocRef.trim() || undefined,
        idToken,
      });
      setReconZeroReport(report);
      setReconFeedback(
        `In-memory check completed (${report.status}). Raw file discarded immediately — 0 bytes stored.`
      );
    } catch (err) {
      setReconZeroReport(null);
      setReconError(err instanceof Error ? err.message : 'Unable to check file in memory.');
    } finally {
      e.target.value = '';
    }
  };

  const handleReconsiderationSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setReconError(null);
    setReconFeedback(null);
    if (!reconDocRef.trim() || !reconEvidence.trim() || !reconNote.trim()) {
      setReconError(
        'Please complete the document reference, updated professional evidence, and reconsideration explanation.'
      );
      return;
    }

    setReconBusy(true);
    try {
      if (reconZeroReport) {
        await submitZeroStorageVerificationReport({
          session,
          applicantRole: 'scout',
          report: {
            status: reconZeroReport.status,
            extractedDetails: reconZeroReport.extractedDetails,
            consistencyChecks: reconZeroReport.consistencyChecks,
            suspiciousFlags: reconZeroReport.suspiciousFlags,
          },
          identityDocRef: reconDocRef.trim(),
        });
      }

      const result = await submitScoutReconsideration({
        session,
        reconsiderationNote: reconNote,
        updatedEvidence: reconEvidence,
        updatedDocRef: reconDocRef,
      });

      if (result.ticket) {
        onVerificationTicketUpdated(result.ticket);
      }
      setReconNote('');
      setReconZeroReport(null);
      setReconFeedback(
        [
          'Reconsideration and lightweight verification report submitted for Administrator review (0 bytes of files stored).',
          result.aiWarning || '',
        ]
          .filter(Boolean)
          .join(' ')
      );
    } catch (err) {
      setReconError(
        err instanceof Error ? err.message : 'Failed to submit reconsideration request.'
      );
    } finally {
      setReconBusy(false);
    }
  };

  const aiReport = verificationTicket?.aiReport;
  const statusMeta = formatVerificationStatusLabel(session.verificationStatus);
  const adminDecisionNote = verificationTicket?.adminDecisionNote || session.adminDecisionNote;
  const mySubmittedEvents = events.filter((e) => e.organiserUid === session.uid);

  const handleScoutCreateEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isScoutApproved || !evtTitle.trim() || !evtLocation.trim()) return;
    setEvtBusy(true);
    setEvtMessage(null);
    try {
      const eventId = `evt_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const newEvt: SportsEvent = {
        id: eventId,
        organiserUid: session.uid,
        organiserRole: 'scout',
        organiserName: session.organisationName || session.displayName,
        title: evtTitle.trim(),
        sport: evtSport,
        eventType: evtFormat,
        level: evtLevel,
        ageGroup: evtAgeGroup,
        dateRange: evtDate.trim(),
        startTime: '06:30 AM IST',
        registrationDeadline: evtDeadline.trim(),
        location: evtLocation.trim(),
        state: evtState.trim(),
        entryFee: 'Free (Verified Profile)',
        isPaid: false,
        eligibility: evtEligibility.trim() || 'Open to verified athletics profiles',
        totalSpots: 120,
        spotsLeft: 120,
        useBuiltInRegistration: true,
        packageTier: 'basic',
        packagePriceInr: 0,
        paymentStatus: 'NOT_REQUIRED',
        moderationStatus: 'PENDING_APPROVAL',
        isFeatured: false,
        isSponsored: false,
        viewsCount: 1,
        registered: false,
        verifiedEvent: false,
        description:
          evtDescription.trim() ||
          'Athletics scouting trial and performance assessment submitted by a verified Khelvexa scout.',
      };
      await onCreateEvent(newEvt);
      setEvtTitle('');
      setEvtLocation('');
      setEvtEligibility('');
      setEvtDescription('');
      setEvtMessage('Athletics event submitted for Administrator approval.');
    } catch (err) {
      setEvtMessage(err instanceof Error ? err.message : 'Unable to submit athletics event.');
    } finally {
      setEvtBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Scout Identity Card & Verified Badge */}
      <div className="rounded-2xl border border-[#DCE3DC] dark:border-[#293332] bg-white dark:bg-[#151D1E] p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-4">
          <UserAvatar
            src={session.photoUrl}
            name={session.displayName}
            className="w-16 h-16 rounded-2xl border border-[#C6FF32]/40 shrink-0"
            textClassName="text-lg"
          />
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-xl font-bold text-[#111615] dark:text-[#F5F7F4]">
                {session.displayName}
              </h2>
              {isScoutApproved ? (
                <span className="inline-flex items-center gap-1 text-xs font-bold text-[#4A6B00] dark:text-[#C6FF32]">
                  <ShieldCheck className="w-4 h-4" />
                  Verified Scout · {statusMeta.label}
                </span>
              ) : (
                <span className={`inline-flex items-center gap-1 text-xs font-bold ${statusMeta.toneClass}`}>
                  <Lock className="w-3.5 h-3.5" />
                  {statusMeta.label}
                </span>
              )}
            </div>
            <div className="text-xs text-[#4D5954] dark:text-[#9BA5A1]">
              {session.designation ? `${session.designation} · ` : ''}
              {session.verificationPath === 'organisation'
                ? 'Organisation-Affiliated Scout'
                : 'Independent Talent Scout'}{' '}
              · {session.organisationName || 'Independent'} · Specialisation:{' '}
              {session.sport || '100m Sprint'} · Coverage:{' '}
              {session.geographicalCoverage || `${session.city || 'India'}, ${session.state || 'India'}`}
            </div>
            {session.scoutingExpertise && session.scoutingExpertise.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {session.scoutingExpertise.map((sp) => (
                  <span
                    key={sp}
                    className="px-2 py-0.5 rounded-md bg-[#F6F8F5] dark:bg-[#101719] border border-[#DCE3DC] dark:border-[#293332] text-[11px] font-medium text-[#111615] dark:text-[#D4DCD8]"
                  >
                    {sp}
                  </span>
                ))}
              </div>
            )}
            {session.experienceSummary && (
              <p className="text-xs text-[#4D5954] dark:text-[#9BA5A1] max-w-2xl">
                {session.experienceSummary}
              </p>
            )}
          </div>
        </div>

        <div className="grid grid-cols-3 gap-3 text-center shrink-0">
          <div className="p-3 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719]">
            <div className="font-mono-tabular text-lg font-bold text-[#4A6B00] dark:text-[#C6FF32]">
              {shortlistedAthletes.length}
            </div>
            <div className="text-[11px] text-[#4D5954] dark:text-[#9BA5A1]">Shortlisted</div>
          </div>
          <div className="p-3 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719]">
            <div className="font-mono-tabular text-lg font-bold text-[#111615] dark:text-[#F5F7F4]">
              {myRequests.length}
            </div>
            <div className="text-[11px] text-[#4D5954] dark:text-[#9BA5A1]">Requests</div>
          </div>
          <div className="p-3 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719]">
            <div className="font-mono-tabular text-lg font-bold text-[#111615] dark:text-[#F5F7F4]">
              {isScoutApproved ? athletes.length : 0}
            </div>
            <div className="text-[11px] text-[#4D5954] dark:text-[#9BA5A1]">Discoverable</div>
          </div>
        </div>
      </div>

      {/* Admin Feedback Note Banner if present */}
      {adminDecisionNote && (
        <div className="rounded-2xl border border-[#4A6B00]/40 dark:border-[#C6FF32]/40 bg-[#C6FF32]/10 p-4 text-xs">
          <strong className="text-[#4A6B00] dark:text-[#C6FF32]">
            Administrator Review Note ({statusMeta.label}):
          </strong>{' '}
          <span className="text-[#111615] dark:text-[#F5F7F4]">{adminDecisionNote}</span>
        </div>
      )}

      {/* Scout Tabs (Verification & Settings always accessible) */}
      <div className="flex flex-wrap gap-2">
        {(
          [
            { id: 'search', label: 'India-Wide Discovery', Icon: Search },
            {
              id: 'shortlist',
              label: `Shortlisted (${shortlistedAthletes.length})`,
              Icon: Bookmark,
            },
            {
              id: 'requests',
              label: `Contact Requests (${myRequests.length})`,
              Icon: UserCheck,
            },
            {
              id: 'events',
              label: `Publish Athletics Events (${mySubmittedEvents.length})`,
              Icon: Calendar,
            },
            { id: 'notifications', label: 'Notifications', Icon: Bell },
            {
              id: 'verification',
              label: 'Verification & AI Triage',
              Icon: FileCheck2,
            },
            { id: 'settings', label: 'Settings', Icon: Sliders },
          ] as const
        ).map(({ id, label, Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-colors ${
              tab === id
                ? 'bg-[#C6FF32] text-[#080C0D]'
                : 'border border-[#DCE3DC] dark:border-[#293332] bg-white dark:bg-[#151D1E] text-[#4D5954] dark:text-[#9BA5A1]'
            }`}
          >
            <Icon className="w-3.5 h-3.5" />
            {label}
          </button>
        ))}
      </div>

      {/* Discovery / Shortlist / Requests / Events / Notifications Gate When Not Approved */}
      {!isScoutApproved &&
        tab !== 'verification' &&
        tab !== 'settings' && (
          <div className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-6 space-y-3">
            <div className="flex items-center gap-2.5 text-amber-500">
              <Lock className="w-5 h-5" />
              <h3 className="text-lg font-bold text-[#111615] dark:text-[#F5F7F4]">
                Scout Talent Discovery &amp; Event Publishing Locked ({statusMeta.label})
              </h3>
            </div>
            <p className="text-sm text-[#4D5954] dark:text-[#9BA5A1] leading-relaxed">
              To protect athlete privacy and youth safety across India, full athletics talent search,
              minor athlete profiles, shortlisting, athletics trial publishing, and consent-gated
              contact requests unlock only after an Administrator sets your account to Approved.
            </p>
            <button
              type="button"
              onClick={() => setTab('verification')}
              className="px-4 py-2 rounded-xl bg-[#C6FF32] text-[#080C0D] text-xs font-bold"
            >
              View AI Verification Triage &amp; Submit Documents
            </button>
          </div>
        )}

      {/* VERIFICATION & AI TRIAGE TAB */}
      {tab === 'verification' && (
        <div className="space-y-5">
          <div className="rounded-2xl border border-[#DCE3DC] dark:border-[#293332] bg-white dark:bg-[#151D1E] p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-[#111615] dark:text-[#F5F7F4] flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-[#4A6B00] dark:text-[#C6FF32]" />
                  AI-Assisted Verification Triage Status
                </h3>
                <p className="text-xs text-[#4D5954] dark:text-[#9BA5A1] mt-0.5">
                  Path:{' '}
                  <strong className="capitalize">
                    {verificationTicket?.verificationPath || session.verificationPath || 'independent'}
                  </strong>{' '}
                  · Current Ticket Status:{' '}
                  <strong className="text-[#4A6B00] dark:text-[#C6FF32]">
                    {verificationTicket?.status || session.verificationStatus}
                  </strong>
                </p>
              </div>
              {verificationTicket && (
                <div className="text-right font-mono-tabular">
                  <div className="text-[11px] text-[#4D5954] dark:text-[#9BA5A1]">
                    Application Readiness
                  </div>
                  <div className="text-xl font-bold text-[#4A6B00] dark:text-[#C6FF32]">
                    {verificationTicket.aiMatchScore}%
                  </div>
                </div>
              )}
            </div>

            {aiReport ? (
              <div className="space-y-4 pt-3 border-t border-[#DCE3DC] dark:border-[#293332]">
                <div className="grid sm:grid-cols-4 gap-3 text-xs">
                  <div className="p-3 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719]">
                    <div className="text-[#4D5954] dark:text-[#9BA5A1]">AI Triage Recommendation</div>
                    <div className="font-bold text-[#111615] dark:text-[#F5F7F4] mt-0.5">
                      {aiReport.recommendation.replace(/_/g, ' ')}
                    </div>
                  </div>
                  <div className="p-3 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719]">
                    <div className="text-[#4D5954] dark:text-[#9BA5A1]">Risk Signal</div>
                    <div className="font-bold text-[#111615] dark:text-[#F5F7F4] mt-0.5">
                      {aiReport.riskLevel}
                    </div>
                  </div>
                  <div className="p-3 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719]">
                    <div className="text-[#4D5954] dark:text-[#9BA5A1]">Document Readability</div>
                    <div className="font-bold text-[#111615] dark:text-[#F5F7F4] mt-0.5">
                      {aiReport.documentReadable ? 'Readable' : 'Low / Unclear'}
                    </div>
                    <div className="text-[11px] text-[#4D5954] dark:text-[#9BA5A1] mt-0.5">
                      {aiReport.readabilityAssessment}
                    </div>
                  </div>
                  <div className="p-3 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719]">
                    <div className="text-[#4D5954] dark:text-[#9BA5A1]">Document Detected</div>
                    <div className="font-bold text-[#111615] dark:text-[#F5F7F4] mt-0.5">
                      {aiReport.extractedDetails.documentTypeDetected}
                    </div>
                  </div>
                </div>

                {(verificationTicket?.authorisationLetterRef ||
                  session.authorisationLetterRef ||
                  verificationTicket?.supportingCredentials ||
                  session.supportingCredentials) && (
                  <div className="grid sm:grid-cols-2 gap-3 text-xs">
                    <div className="p-3 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719]">
                      <div className="text-[#4D5954] dark:text-[#9BA5A1]">
                        Authorisation Letter / Org ID
                      </div>
                      <div className="font-semibold text-[#111615] dark:text-[#F5F7F4] mt-0.5">
                        {verificationTicket?.authorisationLetterRef ||
                          session.authorisationLetterRef ||
                          'Not provided'}
                      </div>
                    </div>
                    <div className="p-3 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719]">
                      <div className="text-[#4D5954] dark:text-[#9BA5A1]">
                        Supporting Athletics Credentials
                      </div>
                      <div className="font-semibold text-[#111615] dark:text-[#F5F7F4] mt-0.5">
                        {verificationTicket?.supportingCredentials ||
                          session.supportingCredentials ||
                          'Not provided'}
                      </div>
                    </div>
                  </div>
                )}

                {aiReport.consistencyChecks.length > 0 && (
                  <div className="space-y-2">
                    <div className="text-xs font-bold text-[#111615] dark:text-[#F5F7F4]">
                      Submitted vs. Extracted Consistency Checks
                    </div>
                    <div className="grid sm:grid-cols-2 gap-2">
                      {aiReport.consistencyChecks.map((chk, idx) => (
                        <div
                          key={`${chk.field}-${idx}`}
                          className="p-2.5 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] text-xs"
                        >
                          <div className="flex items-center justify-between font-bold">
                            <span>{chk.field}</span>
                            <span
                              className={
                                chk.status === 'MATCH'
                                  ? 'text-[#4A6B00] dark:text-[#C6FF32]'
                                  : 'text-amber-500'
                              }
                            >
                              {chk.status}
                            </span>
                          </div>
                          <div className="text-[11px] text-[#4D5954] dark:text-[#9BA5A1] mt-0.5">
                            {chk.note}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {(aiReport.missingInformation.length > 0 || aiReport.suspiciousFlags.length > 0) && (
                  <div className="p-3.5 rounded-xl border border-amber-500/40 bg-amber-500/10 text-xs space-y-1.5">
                    {aiReport.missingInformation.length > 0 && (
                      <div>
                        <strong className="text-amber-500">Missing / Incomplete Details:</strong>{' '}
                        {aiReport.missingInformation.join(' · ')}
                      </div>
                    )}
                    {aiReport.suspiciousFlags.length > 0 && (
                      <div>
                        <strong className="text-red-500">Flagged for Admin Review:</strong>{' '}
                        {aiReport.suspiciousFlags.join(' · ')}
                      </div>
                    )}
                  </div>
                )}

                <div className="p-3.5 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] text-[11px] text-[#4D5954] dark:text-[#9BA5A1] space-y-1">
                  <div>
                    <strong className="text-[#111615] dark:text-[#F5F7F4]">
                      External Verification Note:
                    </strong>{' '}
                    {aiReport.externalAuthorityCheckNote}
                  </div>
                  <div>
                    <strong className="text-[#111615] dark:text-[#F5F7F4]">
                      Authenticity Governance:
                    </strong>{' '}
                    {aiReport.authenticityDisclaimer}
                  </div>
                </div>
              </div>
            ) : (
              <p className="text-xs text-[#4D5954] dark:text-[#9BA5A1]">
                Your application is queued in our verification ledger for Administrator review. You
                can attach updated documents or request reconsideration below.
              </p>
            )}
          </div>

          {!isScoutApproved && (
            <form
              onSubmit={handleReconsiderationSubmit}
              className="rounded-2xl border border-[#DCE3DC] dark:border-[#293332] bg-white dark:bg-[#151D1E] p-6 space-y-4"
            >
              <div>
                <h3 className="text-sm font-bold text-[#111615] dark:text-[#F5F7F4]">
                  Request Reconsideration / Provide Additional Documents
                </h3>
                <p className="text-xs text-[#4D5954] dark:text-[#9BA5A1] mt-0.5">
                  Re-runs structured Gemini triage and routes your updated evidence directly to an
                  Administrator.
                </p>
              </div>

              <div className="grid sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  required
                  value={reconDocRef}
                  onChange={(e) => setReconDocRef(e.target.value)}
                  placeholder="Updated Identity Document Reference *"
                  className="px-3.5 py-2.5 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] text-xs"
                />
                <label className="cursor-pointer flex items-center justify-between px-3.5 py-2.5 rounded-xl border border-dashed border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] text-xs">
                  <span className="truncate text-[#4D5954] dark:text-[#9BA5A1]">
                    {reconZeroReport
                      ? `Pre-checked: ${reconZeroReport.extractedDetails.fileName} (0 bytes stored)`
                      : 'Verify Supporting Document In-Memory (JPG, PNG, WebP, PDF)'}
                  </span>
                  <Upload className="w-4 h-4 text-[#4A6B00] dark:text-[#C6FF32] shrink-0" />
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp,application/pdf"
                    onChange={handleReconFilePick}
                    className="hidden"
                  />
                </label>
              </div>

              <textarea
                rows={2}
                required
                value={reconEvidence}
                onChange={(e) => setReconEvidence(e.target.value)}
                placeholder="Updated Federation / Organisation Reference or Accreditation Evidence *"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] text-xs"
              />

              <textarea
                rows={2}
                required
                value={reconNote}
                onChange={(e) => setReconNote(e.target.value)}
                placeholder="Explain clarifications or new supporting documents for Administrator review *"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] text-xs"
              />

              {reconError && (
                <p className="text-xs text-red-500 flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  {reconError}
                </p>
              )}
              {reconFeedback && (
                <p className="text-xs text-[#4A6B00] dark:text-[#C6FF32] flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  {reconFeedback}
                </p>
              )}

              <button
                type="submit"
                disabled={reconBusy}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#C6FF32] hover:bg-[#A7D927] disabled:opacity-60 text-[#080C0D] text-xs font-bold"
              >
                {reconBusy && <Loader2 className="w-4 h-4 animate-spin" />}
                Submit Additional Documents &amp; Request Reconsideration
              </button>
            </form>
          )}
        </div>
      )}

      {/* SETTINGS TAB */}
      {tab === 'settings' && (
        <SettingsWorkspace
          session={session}
          settings={settings}
          onUpdateSettings={onUpdateSettings}
          onSetTheme={onSetTheme}
          onClearLocalCache={onClearLocalCache}
          onExportUserData={onExportUserData}
          onSessionUpdated={onSessionUpdated}
        />
      )}

      {/* APPROVED SCOUT WORKFLOWS */}
      {isScoutApproved && tab === 'search' && (
        <div className="space-y-5">
          <div className="rounded-2xl border border-[#DCE3DC] dark:border-[#293332] bg-white dark:bg-[#151D1E] p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3">
            <div className="lg:col-span-4 relative">
              <Search className="w-4 h-4 text-[#4D5954] dark:text-[#9BA5A1] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search athlete name, city, or discipline..."
                className="w-full pl-9 pr-3 py-2 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] text-xs"
              />
            </div>
            <select
              value={sportFilter}
              onChange={(e) => setSportFilter(e.target.value as 'All' | SupportedSport)}
              className="lg:col-span-2 px-3 py-2 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] text-xs"
            >
              <option value="All">All {SUPPORTED_SPORTS.length} Disciplines</option>
              {ATHLETICS_DISCIPLINE_GROUPS.map((grp) => (
                <optgroup key={grp.group} label={grp.group}>
                  {grp.items.map((item) => (
                    <option key={item} value={item}>
                      {item}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
            <select
              value={stateFilter}
              onChange={(e) => setStateFilter(e.target.value)}
              className="lg:col-span-2 px-3 py-2 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] text-xs"
            >
              <option value="All">All States (India)</option>
              {uniqueStates.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
            <select
              value={ageGroupFilter}
              onChange={(e) => setAgeGroupFilter(e.target.value as 'All' | AgeGroup)}
              className="lg:col-span-2 px-3 py-2 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] text-xs"
            >
              <option value="All">All Age Groups</option>
              <option value="U-16">U-16</option>
              <option value="U-19">U-19</option>
              <option value="U-23">U-23</option>
              <option value="Senior">Senior</option>
            </select>
            <input
              type="text"
              value={perfFilter}
              onChange={(e) => setPerfFilter(e.target.value)}
              placeholder="Performance filter (e.g. 51.24, +18%)"
              className="lg:col-span-2 px-3 py-2 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] text-xs font-mono-tabular"
            />
          </div>

          <div className="rounded-2xl border border-[#DCE3DC] dark:border-[#293332] bg-white dark:bg-[#151D1E] p-5 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#DCE3DC] dark:border-[#293332] text-[#4D5954] dark:text-[#9BA5A1]">
                  <th className="py-2.5 pr-4">Athlete</th>
                  <th className="py-2.5 pr-4">Sport &amp; Age</th>
                  <th className="py-2.5 pr-4">Location</th>
                  <th className="py-2.5 pr-4">Personal Best</th>
                  <th className="py-2.5 pr-4">Growth</th>
                  <th className="py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredAthletes.map((ath) => {
                  const isShortlisted = shortlistedIds.includes(ath.id);
                  const existingReq = myRequests.find((r) => r.athleteUid === ath.id);
                  return (
                    <tr
                      key={ath.id}
                      className="border-b last:border-b-0 border-[#DCE3DC] dark:border-[#293332]"
                    >
                      <td className="py-3 pr-4">
                        <div className="flex items-center gap-2.5">
                          <UserAvatar
                            src={ath.avatarUrl}
                            name={ath.name}
                            className="w-8 h-8 rounded-lg shrink-0"
                            textClassName="text-xs"
                          />
                          <div>
                            <div className="font-bold text-[#111615] dark:text-[#F5F7F4]">
                              {ath.name}
                            </div>
                            <div className="text-[11px] text-[#4D5954] dark:text-[#9BA5A1]">
                              {ath.isMinor ? 'Youth Safeguard' : ath.privacyTier}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 pr-4 text-[#4D5954] dark:text-[#9BA5A1]">
                        {ath.sport} · {ath.ageGroup}
                      </td>
                      <td className="py-3 pr-4 text-[#4D5954] dark:text-[#9BA5A1]">
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="w-3 h-3" />
                          {ath.city}, {ath.state}
                        </span>
                      </td>
                      <td className="py-3 pr-4 font-mono-tabular font-semibold text-[#4A6B00] dark:text-[#C6FF32]">
                        {ath.personalBest}
                      </td>
                      <td className="py-3 pr-4 font-mono-tabular text-[#111615] dark:text-[#F5F7F4]">
                        {ath.performanceGrowth}
                      </td>
                      <td className="py-3 text-right space-x-1.5 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => onInspectAthlete(ath)}
                          className="px-2.5 py-1.5 rounded-md border border-[#DCE3DC] dark:border-[#293332] font-semibold"
                        >
                          <Eye className="w-3.5 h-3.5 inline mr-1" />
                          ID
                        </button>
                        <button
                          type="button"
                          onClick={() => onToggleShortlist(ath.id)}
                          className="px-2.5 py-1.5 rounded-md border border-[#DCE3DC] dark:border-[#293332] font-semibold"
                        >
                          {isShortlisted ? 'Shortlisted' : 'Shortlist'}
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenContactRequest(ath)}
                          className="px-3 py-1.5 rounded-md bg-[#C6FF32] hover:bg-[#A7D927] text-[#080C0D] font-bold inline-flex items-center gap-1"
                        >
                          <Send className="w-3 h-3" />
                          {existingReq ? existingReq.status.split('_')[0] : 'Request Contact'}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {isScoutApproved && tab === 'shortlist' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {shortlistedAthletes.length === 0 ? (
            <div className="md:col-span-2 p-8 text-center rounded-2xl border border-dashed border-[#DCE3DC] dark:border-[#293332] text-xs text-[#4D5954] dark:text-[#9BA5A1]">
              No athletes shortlisted yet.
            </div>
          ) : (
            shortlistedAthletes.map((ath) => (
              <div
                key={ath.id}
                className="p-5 rounded-2xl border border-[#DCE3DC] dark:border-[#293332] bg-white dark:bg-[#151D1E] flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3">
                  <UserAvatar
                    src={ath.avatarUrl}
                    name={ath.name}
                    className="w-12 h-12 rounded-xl shrink-0"
                  />
                  <div>
                    <div className="text-sm font-bold text-[#111615] dark:text-[#F5F7F4]">
                      {ath.name}
                    </div>
                    <div className="text-xs text-[#4D5954] dark:text-[#9BA5A1]">
                      {ath.sport} · {ath.city}, {ath.state} · {ath.personalBest}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onOpenContactRequest(ath)}
                    className="px-3 py-1.5 rounded-lg bg-[#C6FF32] text-[#080C0D] text-xs font-bold"
                  >
                    Contact
                  </button>
                  <button
                    type="button"
                    onClick={() => onToggleShortlist(ath.id)}
                    className="px-2.5 py-1.5 rounded-lg border border-[#DCE3DC] dark:border-[#293332] text-xs"
                  >
                    Remove
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {isScoutApproved && tab === 'requests' && (
        <div className="rounded-2xl border border-[#DCE3DC] dark:border-[#293332] bg-white dark:bg-[#151D1E] p-6 space-y-3">
          <h3 className="text-sm font-bold text-[#111615] dark:text-[#F5F7F4]">
            Consent-Gated Outreach History
          </h3>
          {myRequests.length === 0 ? (
            <p className="text-xs text-[#4D5954] dark:text-[#9BA5A1]">
              You haven&apos;t sent any contact requests yet. Select an athlete from Discovery to
              send a trial or academy invitation.
            </p>
          ) : (
            myRequests.map((req) => (
              <div
                key={req.id}
                className="p-4 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] flex flex-wrap items-center justify-between gap-3"
              >
                <div>
                  <div className="text-sm font-bold text-[#111615] dark:text-[#F5F7F4]">
                    {req.athleteName} · {req.purpose}
                  </div>
                  <p className="text-xs text-[#4D5954] dark:text-[#9BA5A1] mt-0.5">
                    {req.message}
                  </p>
                </div>
                <div className="text-right font-mono-tabular text-xs font-bold text-[#4A6B00] dark:text-[#C6FF32]">
                  {req.status}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {isScoutApproved && tab === 'events' && (
        <div className="space-y-5">
          <form
            onSubmit={handleScoutCreateEvent}
            className="rounded-2xl border border-[#DCE3DC] dark:border-[#293332] bg-white dark:bg-[#151D1E] p-6 space-y-4"
          >
            <div>
              <h3 className="text-base font-bold text-[#111615] dark:text-[#F5F7F4]">
                Publish Athletics Trial or Talent Identification Event
              </h3>
              <p className="text-xs text-[#4D5954] dark:text-[#9BA5A1] mt-0.5">
                Verified scouts can publish free athletics competitions, combines, and talent ID
                events for Administrator moderation approval.
              </p>
            </div>
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
              <input
                type="text"
                required
                value={evtTitle}
                onChange={(e) => setEvtTitle(e.target.value)}
                placeholder="Athletics Event Title *"
                className="px-3.5 py-2.5 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] text-xs"
              />
              <select
                value={evtSport}
                onChange={(e) => setEvtSport(e.target.value as SupportedSport)}
                className="px-3.5 py-2.5 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] text-xs"
              >
                {ATHLETICS_DISCIPLINE_GROUPS.map((grp) => (
                  <optgroup key={grp.group} label={grp.group}>
                    {grp.items.map((item) => (
                      <option key={item} value={item}>
                        {item}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
              <select
                value={evtFormat}
                onChange={(e) => setEvtFormat(e.target.value as EventFormatCategory)}
                className="px-3.5 py-2.5 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] text-xs"
              >
                {EVENT_FORMAT_CATEGORIES.map((fmt) => (
                  <option key={fmt} value={fmt}>
                    {fmt}
                  </option>
                ))}
              </select>
              <select
                value={evtLevel}
                onChange={(e) => setEvtLevel(e.target.value as SportsEvent['level'])}
                className="px-3.5 py-2.5 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] text-xs"
              >
                <option value="District">District</option>
                <option value="State">State</option>
                <option value="National">National</option>
                <option value="Combine">Combine</option>
              </select>
              <select
                value={evtAgeGroup}
                onChange={(e) => setEvtAgeGroup(e.target.value as AgeGroup | 'All Categories')}
                className="px-3.5 py-2.5 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] text-xs"
              >
                <option value="All Categories">All Age Categories</option>
                <option value="U-16">U-16</option>
                <option value="U-19">U-19</option>
                <option value="U-23">U-23</option>
                <option value="Senior">Senior</option>
              </select>
              <input
                type="text"
                required
                value={evtLocation}
                onChange={(e) => setEvtLocation(e.target.value)}
                placeholder="Stadium & City *"
                className="px-3.5 py-2.5 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] text-xs"
              />
              <input
                type="text"
                required
                value={evtState}
                onChange={(e) => setEvtState(e.target.value)}
                placeholder="State *"
                className="px-3.5 py-2.5 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] text-xs"
              />
              <input
                type="text"
                required
                value={evtDate}
                onChange={(e) => setEvtDate(e.target.value)}
                placeholder="Date Range (e.g. 16 – 17 May 2026) *"
                className="px-3.5 py-2.5 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] text-xs"
              />
              <input
                type="text"
                value={evtDeadline}
                onChange={(e) => setEvtDeadline(e.target.value)}
                placeholder="Registration Deadline"
                className="px-3.5 py-2.5 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] text-xs"
              />
            </div>
            <div className="grid sm:grid-cols-2 gap-3">
              <input
                type="text"
                value={evtEligibility}
                onChange={(e) => setEvtEligibility(e.target.value)}
                placeholder="Eligibility (qualifying standards, age proof)"
                className="px-3.5 py-2.5 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] text-xs"
              />
              <input
                type="text"
                value={evtDescription}
                onChange={(e) => setEvtDescription(e.target.value)}
                placeholder="Athletics schedule, electronic timing & trial details"
                className="px-3.5 py-2.5 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] text-xs"
              />
            </div>
            {evtMessage && (
              <p className="text-xs font-semibold text-[#4A6B00] dark:text-[#C6FF32]">
                {evtMessage}
              </p>
            )}
            <button
              type="submit"
              disabled={evtBusy}
              className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-lg bg-[#C6FF32] hover:bg-[#A7D927] text-[#080C0D] text-xs font-bold"
            >
              <Plus className="w-3.5 h-3.5" />
              {evtBusy ? 'Submitting...' : 'Submit Athletics Event for Admin Approval'}
            </button>
          </form>

          <div className="rounded-2xl border border-[#DCE3DC] dark:border-[#293332] bg-white dark:bg-[#151D1E] p-6 space-y-3">
            <h3 className="text-sm font-bold text-[#111615] dark:text-[#F5F7F4]">
              My Submitted Athletics Events ({mySubmittedEvents.length})
            </h3>
            {mySubmittedEvents.length === 0 ? (
              <p className="text-xs text-[#4D5954] dark:text-[#9BA5A1]">
                You haven&apos;t published any scouting trials or athletics meets yet.
              </p>
            ) : (
              mySubmittedEvents.map((ev) => (
                <div
                  key={ev.id}
                  className="p-4 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] flex flex-wrap items-center justify-between gap-3"
                >
                  <div>
                    <div className="text-sm font-bold text-[#111615] dark:text-[#F5F7F4]">
                      {ev.title}
                    </div>
                    <div className="text-xs text-[#4D5954] dark:text-[#9BA5A1]">
                      {ev.sport} · {ev.eventType} · {ev.ageGroup || 'All Categories'} · {ev.dateRange} ·{' '}
                      {ev.location}
                    </div>
                  </div>
                  <span className="font-mono-tabular text-xs font-bold text-[#4A6B00] dark:text-[#C6FF32]">
                    {ev.moderationStatus}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {isScoutApproved && tab === 'notifications' && (
        <div className="rounded-2xl border border-[#DCE3DC] dark:border-[#293332] bg-white dark:bg-[#151D1E] p-6 space-y-3">
          {notifications.map((n) => (
            <button
              key={n.id}
              type="button"
              onClick={() => onMarkNotificationRead(n.id)}
              className="w-full text-left p-4 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] flex items-center justify-between gap-3"
            >
              <div>
                <div className="text-xs font-bold text-[#111615] dark:text-[#F5F7F4]">
                  {n.title}
                </div>
                <div className="text-xs text-[#4D5954] dark:text-[#9BA5A1] mt-0.5">
                  {n.description}
                </div>
              </div>
              <CheckCircle2
                className={`w-4 h-4 shrink-0 ${
                  n.read ? 'text-[#4D5954]' : 'text-[#4A6B00] dark:text-[#C6FF32]'
                }`}
              />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
