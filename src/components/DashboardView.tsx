import React, { Suspense, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Loader2,
  Lock,
  LogOut,
  Mail,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import {
  AccountVerificationStatus,
  Achievement,
  AdminUserSummary,
  AppRoute,
  AthleteCompetitionRecord,
  AthleteGender,
  AthletePerformanceVideo,
  AthletePrivacyTier,
  AthleteProfile,
  AuditLogEntry,
  AuthenticatedSession,
  CommunityPost,
  ContactRequestItem,
  EventRegistrationRecord,
  NotificationItem,
  PackagePricingConfig,
  PaymentRecordItem,
  SafetyReportItem,
  SportsEvent,
  SupportedSport,
  ThemeMode,
  TrainingSessionLog,
  UserRole,
  UserSettingsPreferences,
  VerificationQueueItem,
} from '../types/khelvexa';
import { verifyAdminSessionOnServer } from '../services/authService';

const AthleteDashboard = React.lazy(() =>
  import('./dashboards/AthleteDashboard').then((m) => ({ default: m.AthleteDashboard }))
);
const ScoutDashboard = React.lazy(() =>
  import('./dashboards/ScoutDashboard').then((m) => ({ default: m.ScoutDashboard }))
);
const OrganiserDashboard = React.lazy(() =>
  import('./dashboards/OrganiserDashboard').then((m) => ({ default: m.OrganiserDashboard }))
);
const AdminDashboard = React.lazy(() =>
  import('./dashboards/AdminDashboard').then((m) => ({ default: m.AdminDashboard }))
);

function DashboardLoadingFallback() {
  return (
    <div className="rounded-2xl border border-[#DCE3DC] dark:border-[#293332] bg-white dark:bg-[#151D1E] p-12 text-center space-y-2">
      <Loader2 className="w-6 h-6 animate-spin mx-auto text-[#4A6B00] dark:text-[#C6FF32]" />
      <div className="text-xs font-semibold text-[#4D5954] dark:text-[#9BA5A1]">
        Loading workspace...
      </div>
    </div>
  );
}

interface DashboardViewProps {
  routeGroupRole: UserRole;
  session: AuthenticatedSession | null;
  onOpenAuthForRole: () => void;
  onLogout: () => void;
  onResendVerification: () => Promise<void>;
  onRefreshVerification: () => Promise<void>;
  initialTab?: string;
  activeAthlete: AthleteProfile;
  athletes: AthleteProfile[];
  usersList: AdminUserSummary[];
  events: SportsEvent[];
  savedEventIds: string[];
  eventRegistrations: EventRegistrationRecord[];
  posts: CommunityPost[];
  notifications: NotificationItem[];
  shortlistedIds: string[];
  contactRequests: ContactRequestItem[];
  safetyReports: SafetyReportItem[];
  blockedUids: string[];
  payments: PaymentRecordItem[];
  auditLogs: AuditLogEntry[];
  packagePricing: PackagePricingConfig;
  razorpayConfigured: boolean;
  verificationQueue: VerificationQueueItem[];
  scoutVerificationTicket: VerificationQueueItem | null;
  onScoutTicketUpdated: (ticket: VerificationQueueItem) => void;
  settings: UserSettingsPreferences;
  onUpdateSettings: (next: UserSettingsPreferences) => Promise<void>;
  onSetTheme: (mode: ThemeMode) => void;
  onClearLocalCache: () => void;
  onExportUserData: () => void;
  onSessionUpdated?: (updated: AuthenticatedSession) => void;
  onLogPerformance: (payload: {
    label: string;
    value: number;
    unit: string;
    eventNote: string;
  }) => void;
  onAddTrainingLog: (payload: Omit<TrainingSessionLog, 'id' | 'date'>) => void;
  onAddAchievement: (payload: {
    title: string;
    level: Achievement['level'];
    medal: Achievement['medal'];
    venue: string;
    date: string;
    certificateAttachmentRef?: string;
  }) => void;
  onAddCompetitionRecord: (payload: Omit<AthleteCompetitionRecord, 'id'>) => Promise<void>;
  onAddPerformanceVideo: (payload: Omit<AthletePerformanceVideo, 'id' | 'recordedAt'>) => Promise<void>;
  onUpdateProfile: (payload: {
    sport?: SupportedSport;
    playingPosition?: string;
    gender?: AthleteGender;
    dateOfBirth?: string;
    personalBest?: string;
    city?: string;
    state?: string;
    club: string;
    availability: AthleteProfile['availability'];
    bio: string;
    privacyTier: AthletePrivacyTier;
    photoUrl?: string;
    guardianName?: string;
    guardianContact?: string;
    guardianConsentGiven?: boolean;
  }) => Promise<void>;
  onRespondContactRequest: (
    request: ContactRequestItem,
    decision: 'ACCEPTED' | 'REJECTED' | 'BLOCKED',
    guardianName?: string
  ) => Promise<void>;
  onApplyEvent: (event: SportsEvent) => void;
  onToggleSaveEvent: (eventId: string) => void;
  onInspectEvent: (event: SportsEvent) => void;
  onCreateEvent: (event: SportsEvent, paymentRecord?: PaymentRecordItem) => Promise<void>;
  onUpdateEvent: (event: SportsEvent) => Promise<void>;
  onUpdateRegistrationStatus: (
    regId: string,
    status: EventRegistrationRecord['status']
  ) => void;
  onToggleShortlist: (athleteId: string) => void;
  onInspectAthlete: (athlete: AthleteProfile) => void;
  onOpenContactRequest: (athlete: AthleteProfile) => void;
  onMarkNotificationRead: (id: string) => void;
  onMarkAllNotificationsRead: () => void;
  onAddPost: (payload: {
    postType: CommunityPost['postType'];
    sport: SupportedSport;
    content: string;
    metricHighlight?: string;
    mediaType: 'none' | 'image' | 'video';
    mediaUrl?: string;
    linkedAchievementTitle?: string;
    linkedEventTitle?: string;
  }) => void;
  onEditPost: (
    postId: string,
    updates: {
      postType: CommunityPost['postType'];
      authorSport: SupportedSport;
      content: string;
      metricHighlight?: string;
    }
  ) => void;
  onDeletePost: (postId: string) => void;
  onToggleLike: (postId: string) => void;
  onSharePost: (postId: string) => void;
  onToggleBookmark: (postId: string) => void;
  onAddComment: (postId: string, text: string) => void;
  onReportTarget: (target: {
    targetType: SafetyReportItem['targetType'];
    targetId: string;
    targetLabel: string;
    authorUid?: string;
  }) => void;
  onUpdateVerificationStatus: (
    item: VerificationQueueItem,
    status: VerificationQueueItem['status'],
    adminDecisionNote?: string
  ) => void;
  onUpdateUserStatus: (params: {
    uid: string;
    role: UserRole;
    verificationStatus: AccountVerificationStatus;
  }) => Promise<void>;
  onModerateEvent: (params: {
    eventId: string;
    moderationStatus: SportsEvent['moderationStatus'];
    isFeatured: boolean;
    isSponsored: boolean;
  }) => Promise<void>;
  onModeratePost: (postId: string, moderationStatus: 'ACTIVE' | 'HIDDEN_BY_ADMIN') => Promise<void>;
  onResolveReport: (reportId: string, status: 'RESOLVED' | 'DISMISSED') => Promise<void>;
  onSavePackagePricing: (config: PackagePricingConfig) => Promise<void>;
  onUpdatePaymentStatus: (params: {
    paymentId: string;
    status: PaymentRecordItem['status'];
  }) => Promise<void>;
  onNavigate: (route: AppRoute) => void;
  onOpenAuthorizedWorkspace: () => void;
}

export function DashboardView(props: DashboardViewProps) {
  const {
    routeGroupRole,
    session,
    onOpenAuthForRole,
    onLogout,
    onResendVerification,
    onRefreshVerification,
    onOpenAuthorizedWorkspace,
  } = props;

  const [verificationBusy, setVerificationBusy] = useState(false);
  const [verificationMsg, setVerificationMsg] = useState<string | null>(null);
  const [resendCooldownSec, setResendCooldownSec] = useState(0);
  const [adminCheckNonce, setAdminCheckNonce] = useState(0);
  const [adminServerCheck, setAdminServerCheck] = useState<{
    status: 'idle' | 'checking' | 'authorized' | 'denied';
    error?: string;
  }>({ status: 'idle' });

  useEffect(() => {
    if (resendCooldownSec <= 0) return;
    const t = window.setTimeout(() => setResendCooldownSec((v) => Math.max(0, v - 1)), 1000);
    return () => window.clearTimeout(t);
  }, [resendCooldownSec]);

  useEffect(() => {
    if (routeGroupRole !== 'admin' || session?.role !== 'admin') {
      setAdminServerCheck({ status: 'idle' });
      return;
    }

    let cancelled = false;
    setAdminServerCheck({ status: 'checking' });

    void verifyAdminSessionOnServer().then((result) => {
      if (cancelled) return;
      if (result.authorized) {
        setAdminServerCheck({ status: 'authorized' });
      } else {
        setAdminServerCheck({
          status: 'denied',
          error: result.error || 'Server-side administrator authorization failed.',
        });
      }
    });

    return () => {
      cancelled = true;
    };
  }, [routeGroupRole, session?.uid, session?.role, adminCheckNonce]);

  // 1) Must be signed in
  if (!session) {
    return (
      <div className="max-w-xl mx-auto px-4 py-20 text-center space-y-5">
        <div className="w-14 h-14 mx-auto rounded-2xl border border-[#4A6B00]/30 dark:border-[#C6FF32]/30 bg-white dark:bg-[#151D1E] flex items-center justify-center text-[#4A6B00] dark:text-[#C6FF32]">
          <Lock className="w-6 h-6" />
        </div>
        <div className="space-y-2">
          <p className="text-xs font-bold tracking-[0.18em] text-[#4A6B00] dark:text-[#C6FF32]">
            PROTECTED ROUTE · /{routeGroupRole}/*
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-extrabold text-[#111615] dark:text-[#F5F7F4]">
            AUTHENTICATION REQUIRED
          </h1>
          <p className="text-sm text-[#4D5954] dark:text-[#9BA5A1]">
            Please sign in through the {routeGroupRole.toUpperCase()} portal to access this
            protected workspace.
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenAuthForRole}
          className="px-6 py-3 rounded-xl bg-[#C6FF32] hover:bg-[#A7D927] text-[#080C0D] text-xs font-bold tracking-wide"
        >
          Open Account Selection &amp; Sign In
        </button>
      </div>
    );
  }

  // 2) Role mismatch check
  if (session.role !== routeGroupRole) {
    return (
      <div className="max-w-xl mx-auto px-4 py-20 text-center space-y-5">
        <div className="w-14 h-14 mx-auto rounded-2xl border border-red-500/40 bg-red-500/10 flex items-center justify-center text-red-500">
          <ShieldCheck className="w-6 h-6" />
        </div>
        <div className="space-y-2">
          <p className="text-xs font-bold tracking-[0.18em] text-red-500">
            ACCESS RESTRICTED · /{routeGroupRole}/*
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-extrabold text-[#111615] dark:text-[#F5F7F4]">
            ROLE PERMISSION MISMATCH
          </h1>
          <p className="text-sm text-[#4D5954] dark:text-[#9BA5A1]">
            Your authenticated account role is <strong className="uppercase">{session.role}</strong>
            . You do not have permission to access{' '}
            <span className="font-mono-tabular">/{routeGroupRole}/*</span>.
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenAuthorizedWorkspace}
          className="px-6 py-3 rounded-xl bg-[#C6FF32] hover:bg-[#A7D927] text-[#080C0D] text-xs font-bold tracking-wide capitalize"
        >
          Go to My {session.role} Workspace
        </button>
      </div>
    );
  }

  const handleResend = async () => {
    if (resendCooldownSec > 0) return;
    setVerificationBusy(true);
    setVerificationMsg(null);
    try {
      await onResendVerification();
      setResendCooldownSec(60);
      setVerificationMsg(`Verification link resent to ${session.email}. Check your inbox or spam folder.`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to send email.';
      if (msg.toLowerCase().includes('already sent')) {
        setResendCooldownSec(60);
      }
      setVerificationMsg(msg);
    } finally {
      setVerificationBusy(false);
    }
  };

  const handleRefresh = async () => {
    setVerificationBusy(true);
    setVerificationMsg(null);
    try {
      await onRefreshVerification();
      setVerificationMsg('Checked latest email verification status.');
    } finally {
      setVerificationBusy(false);
    }
  };

  return (
    <div className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 py-8 pb-24 md:pb-16">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-6 mb-6 border-b border-[#DCE3DC] dark:border-[#293332]">
        <div>
          <p className="text-xs font-bold tracking-[0.18em] text-[#4A6B00] dark:text-[#C6FF32]">
            PROTECTED WORKSPACE · /{session.role.toUpperCase()}/*
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-[#111615] dark:text-[#F5F7F4] mt-1">
            {session.role === 'athlete' && 'ATHLETE PERFORMANCE & IDENTITY HUB'}
            {session.role === 'scout' && 'SCOUT TALENT DISCOVERY CONSOLE'}
            {session.role === 'organiser' && 'EVENT ORGANISER OPERATIONS'}
            {session.role === 'admin' && 'ADMINISTRATOR PLATFORM CONSOLE'}
          </h1>
          <div className="text-xs text-[#4D5954] dark:text-[#9BA5A1] mt-1">
            Signed in as <strong className="text-[#111615] dark:text-[#F5F7F4]">{session.email}</strong> ·
            Account Status:{' '}
            <span className="font-mono-tabular font-semibold text-[#4A6B00] dark:text-[#C6FF32]">
              {session.verificationStatus}
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={onLogout}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-[#DCE3DC] dark:border-[#293332] bg-white dark:bg-[#151D1E] hover:border-red-500/60 text-xs font-semibold text-[#111615] dark:text-[#F5F7F4] whitespace-nowrap shrink-0"
        >
          <LogOut className="w-4 h-4 text-red-500" />
          Log Out
        </button>
      </div>

      {!session.emailVerified && (
        <div className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 sm:p-5 mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
            <div>
              <div className="text-sm font-bold text-[#111615] dark:text-[#F5F7F4]">
                Verify Your Email Address ({session.email})
              </div>
              <p className="text-xs text-[#4D5954] dark:text-[#9BA5A1] mt-0.5">
                Click the verification link sent to your inbox to unlock full cloud persistence and
                role privileges.
              </p>
              {verificationMsg && (
                <p className="text-xs font-semibold text-[#4A6B00] dark:text-[#C6FF32] mt-1">
                  {verificationMsg}
                </p>
              )}
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={verificationBusy || resendCooldownSec > 0}
              onClick={handleResend}
              className="px-3.5 py-2 rounded-lg border border-[#DCE3DC] dark:border-[#293332] bg-white dark:bg-[#151D1E] text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
            >
              <Mail className="w-3.5 h-3.5" />
              {resendCooldownSec > 0 ? `Resend in ${resendCooldownSec}s` : 'Resend Verification Email'}
            </button>
            <button
              type="button"
              disabled={verificationBusy}
              onClick={handleRefresh}
              className="px-3.5 py-2 rounded-lg bg-[#C6FF32] text-[#080C0D] text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-50"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              I Have Verified My Email
            </button>
          </div>
        </div>
      )}

      {session.role === 'athlete' && (
        <Suspense fallback={<DashboardLoadingFallback />}>
        <AthleteDashboard
          session={session}
          initialTab={props.initialTab}
          activeAthlete={props.activeAthlete}
          events={props.events}
          savedEventIds={props.savedEventIds}
          posts={props.posts}
          notifications={props.notifications}
          contactRequests={props.contactRequests}
          blockedUids={props.blockedUids}
          settings={props.settings}
          onUpdateSettings={props.onUpdateSettings}
          onSetTheme={props.onSetTheme}
          onClearLocalCache={props.onClearLocalCache}
          onExportUserData={props.onExportUserData}
          onSessionUpdated={props.onSessionUpdated}
          onLogPerformance={props.onLogPerformance}
          onAddTrainingLog={props.onAddTrainingLog}
          onAddAchievement={props.onAddAchievement}
          onAddCompetitionRecord={props.onAddCompetitionRecord}
          onAddPerformanceVideo={props.onAddPerformanceVideo}
          onUpdateProfile={props.onUpdateProfile}
          onRespondContactRequest={props.onRespondContactRequest}
          onApplyEvent={props.onApplyEvent}
          onToggleSaveEvent={props.onToggleSaveEvent}
          onInspectEvent={props.onInspectEvent}
          onMarkNotificationRead={props.onMarkNotificationRead}
          onMarkAllNotificationsRead={props.onMarkAllNotificationsRead}
          onAddPost={props.onAddPost}
          onEditPost={props.onEditPost}
          onDeletePost={props.onDeletePost}
          onToggleLike={props.onToggleLike}
          onSharePost={props.onSharePost}
          onToggleBookmark={props.onToggleBookmark}
          onAddComment={props.onAddComment}
          onReportTarget={props.onReportTarget}
          onNavigate={props.onNavigate}
        />
        </Suspense>
      )}

      {session.role === 'scout' && (
        <Suspense fallback={<DashboardLoadingFallback />}>
        <ScoutDashboard
          session={session}
          initialTab={props.initialTab}
          athletes={props.athletes}
          events={props.events}
          shortlistedIds={props.shortlistedIds}
          contactRequests={props.contactRequests}
          notifications={props.notifications}
          verificationTicket={props.scoutVerificationTicket}
          onVerificationTicketUpdated={props.onScoutTicketUpdated}
          settings={props.settings}
          onUpdateSettings={props.onUpdateSettings}
          onSetTheme={props.onSetTheme}
          onClearLocalCache={props.onClearLocalCache}
          onExportUserData={props.onExportUserData}
          onSessionUpdated={props.onSessionUpdated}
          onToggleShortlist={props.onToggleShortlist}
          onInspectAthlete={props.onInspectAthlete}
          onOpenContactRequest={props.onOpenContactRequest}
          onCreateEvent={props.onCreateEvent}
          onMarkNotificationRead={props.onMarkNotificationRead}
        />
        </Suspense>
      )}

      {session.role === 'organiser' && (
        <Suspense fallback={<DashboardLoadingFallback />}>
        <OrganiserDashboard
          session={session}
          events={props.events}
          registrations={props.eventRegistrations}
          payments={props.payments}
          packagePricing={props.packagePricing}
          razorpayConfigured={props.razorpayConfigured}
          settings={props.settings}
          onUpdateSettings={props.onUpdateSettings}
          onSetTheme={props.onSetTheme}
          onClearLocalCache={props.onClearLocalCache}
          onExportUserData={props.onExportUserData}
          onSessionUpdated={props.onSessionUpdated}
          onCreateEvent={props.onCreateEvent}
          onUpdateEvent={props.onUpdateEvent}
          onUpdateRegistrationStatus={props.onUpdateRegistrationStatus}
        />
        </Suspense>
      )}

      {session.role === 'admin' && adminServerCheck.status === 'checking' && (
        <div className="rounded-2xl border border-[#DCE3DC] dark:border-[#293332] bg-white dark:bg-[#151D1E] p-10 text-center space-y-3">
          <Loader2 className="w-6 h-6 animate-spin mx-auto text-[#4A6B00] dark:text-[#C6FF32]" />
          <div className="text-sm font-bold text-[#111615] dark:text-[#F5F7F4]">
            Verifying Administrator Authorization on Server...
          </div>
          <p className="text-xs text-[#4D5954] dark:text-[#9BA5A1]">
            Confirming Firebase ID token and verified administrator permissions via{' '}
            <span className="font-mono-tabular">/api/admin/session-check</span>.
          </p>
        </div>
      )}

      {session.role === 'admin' && adminServerCheck.status === 'denied' && (
        <div className="rounded-2xl border border-red-500/40 bg-red-500/10 p-8 text-center space-y-4">
          <ShieldCheck className="w-8 h-8 text-red-500 mx-auto" />
          <div className="space-y-1">
            <h2 className="text-lg font-bold text-[#111615] dark:text-[#F5F7F4]">
              Administrator Server Authorization Failed
            </h2>
            <p className="text-xs text-red-600 dark:text-red-400">
              {adminServerCheck.error ||
                'Your session could not be verified as an authorized administrator.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => setAdminCheckNonce((n) => n + 1)}
              className="px-4 py-2 rounded-lg border border-[#DCE3DC] dark:border-[#293332] bg-white dark:bg-[#151D1E] text-xs font-semibold"
            >
              Retry Server Verification
            </button>
            <button
              type="button"
              onClick={onLogout}
              className="px-4 py-2 rounded-lg bg-[#C6FF32] text-[#080C0D] text-xs font-bold"
            >
              Sign Out Securely
            </button>
          </div>
        </div>
      )}

      {session.role === 'admin' && adminServerCheck.status === 'authorized' && (
        <Suspense fallback={<DashboardLoadingFallback />}>
        <AdminDashboard
          session={session}
          adminUid={session.uid}
          athletes={props.athletes}
          usersList={props.usersList}
          events={props.events}
          posts={props.posts}
          verificationQueue={props.verificationQueue}
          safetyReports={props.safetyReports}
          payments={props.payments}
          auditLogs={props.auditLogs}
          packagePricing={props.packagePricing}
          settings={props.settings}
          onUpdateSettings={props.onUpdateSettings}
          onSetTheme={props.onSetTheme}
          onClearLocalCache={props.onClearLocalCache}
          onExportUserData={props.onExportUserData}
          onSessionUpdated={props.onSessionUpdated}
          onUpdateVerificationStatus={props.onUpdateVerificationStatus}
          onUpdateUserStatus={props.onUpdateUserStatus}
          onModerateEvent={props.onModerateEvent}
          onModeratePost={props.onModeratePost}
          onResolveReport={props.onResolveReport}
          onSavePackagePricing={props.onSavePackagePricing}
          onUpdatePaymentStatus={props.onUpdatePaymentStatus}
        />
        </Suspense>
      )}
    </div>
  );
}
