import React, { useEffect, useMemo, useState } from 'react';
import {
  Ban,
  CalendarCheck,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardList,
  Clock,
  CreditCard,
  ExternalLink,
  Eye,
  EyeOff,
  FileCheck2,
  HardDrive,
  HelpCircle,
  MessageSquareWarning,
  ServerCog,
  ShieldAlert,
  Sliders,
  Sparkles,
  Users,
  XCircle,
} from 'lucide-react';
import {
  AccountVerificationStatus,
  AdminUserSummary,
  AthleteProfile,
  AuditLogEntry,
  AuthenticatedSession,
  CommunityPost,
  PackagePricingConfig,
  PaymentRecordItem,
  SafetyReportItem,
  SportsEvent,
  ThemeMode,
  UserRole,
  UserSettingsPreferences,
  VerificationQueueItem,
} from '../../types/khelvexa';
import { auth } from '../../services/firebaseClient';
import { safeParseJsonResponse } from '../../services/authService';
import { UserAvatar } from '../BrandMark';
import { SettingsWorkspace } from '../SettingsWorkspace';

interface AdminDashboardProps {
  session: AuthenticatedSession;
  adminUid: string;
  athletes: AthleteProfile[];
  usersList: AdminUserSummary[];
  events: SportsEvent[];
  posts: CommunityPost[];
  verificationQueue: VerificationQueueItem[];
  safetyReports: SafetyReportItem[];
  payments: PaymentRecordItem[];
  auditLogs: AuditLogEntry[];
  packagePricing: PackagePricingConfig;
  settings: UserSettingsPreferences;
  onUpdateSettings: (next: UserSettingsPreferences) => Promise<void>;
  onSetTheme: (mode: ThemeMode) => void;
  onClearLocalCache: () => void;
  onExportUserData: () => void;
  onSessionUpdated?: (updated: AuthenticatedSession) => void;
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
}

type AdminTab =
  | 'verifications'
  | 'users'
  | 'events'
  | 'safety'
  | 'monetisation'
  | 'auditLogs'
  | 'settings';

export function AdminDashboard({
  session,
  athletes,
  usersList,
  events,
  posts,
  verificationQueue,
  safetyReports,
  payments,
  auditLogs,
  packagePricing,
  settings,
  onUpdateSettings,
  onSetTheme,
  onClearLocalCache,
  onExportUserData,
  onSessionUpdated,
  onUpdateVerificationStatus,
  onUpdateUserStatus,
  onModerateEvent,
  onModeratePost,
  onResolveReport,
  onSavePackagePricing,
  onUpdatePaymentStatus,
}: AdminDashboardProps) {
  const [tab, setTab] = useState<AdminTab>('verifications');
  const [expandedTicketId, setExpandedTicketId] = useState<string | null>(null);
  const [verificationRoleFilter, setVerificationRoleFilter] = useState<
    'ALL' | 'athlete' | 'scout' | 'organiser'
  >('ALL');
  const [verificationFilter, setVerificationFilter] = useState<'ALL' | VerificationQueueItem['status']>('ALL');
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});
  const [userSubFilter, setUserSubFilter] = useState<'all' | 'verifiedScouts' | 'athletes' | 'organisers' | 'flagged'>('all');
  const [basicDraft, setBasicDraft] = useState(String(packagePricing.basicPriceInr));
  const [featuredDraft, setFeaturedDraft] = useState(String(packagePricing.featuredPriceInr));
  const [sponsoredDraft, setSponsoredDraft] = useState(String(packagePricing.sponsoredPriceInr));
  const [savingPricing, setSavingPricing] = useState(false);
  const [provisioningLoading, setProvisioningLoading] = useState(false);
  const [provisioningResult, setProvisioningResult] = useState<string | null>(null);
  const [provisioningError, setProvisioningError] = useState<string | null>(null);
  const [eventStatusFilter, setEventStatusFilter] = useState<
    'ALL' | SportsEvent['moderationStatus']
  >('ALL');
  const [moderatingEventId, setModeratingEventId] = useState<string | null>(null);
  const [eventModError, setEventModError] = useState<string | null>(null);

  useEffect(() => {
    setBasicDraft(String(packagePricing.basicPriceInr));
    setFeaturedDraft(String(packagePricing.featuredPriceInr));
    setSponsoredDraft(String(packagePricing.sponsoredPriceInr));
  }, [packagePricing.basicPriceInr, packagePricing.featuredPriceInr, packagePricing.sponsoredPriceInr]);

  const metrics = useMemo(() => {
    const liveAthletesCount = usersList.filter((u) => u.role === 'athlete').length;
    const totalAthletes = Math.max(athletes.length, liveAthletesCount);

    const scouts = usersList.filter((u) => u.role === 'scout');
    const verifiedScouts = scouts.filter((s) => s.verificationStatus === 'APPROVED').length;
    const pendingScoutsFromQueue = verificationQueue.filter(
      (q) =>
        q.subjectRole === 'scout' &&
        (q.status === 'READY_FOR_ADMIN_CHECK' ||
          q.status === 'FLAGGED_FOR_ADMIN_REVIEW' ||
          q.status === 'Pending Review' ||
          q.status === 'Under Review' ||
          q.status === 'Additional Information Required' ||
          q.status === 'Needs Info')
    ).length;
    const pendingScouts = Math.max(
      scouts.filter(
        (s) =>
          s.verificationStatus === 'PENDING_VERIFICATION' ||
          s.verificationStatus === 'UNDER_REVIEW' ||
          s.verificationStatus === 'ADDITIONAL_INFO_REQUIRED'
      ).length,
      pendingScoutsFromQueue
    );

    const organisers = usersList.filter((u) => u.role === 'organiser');
    const pendingOrgFromQueue = verificationQueue.filter(
      (q) => q.subjectRole === 'organiser' && q.status === 'Pending Review'
    ).length;
    const pendingOrganisers = Math.max(
      organisers.filter((o) => o.verificationStatus === 'PENDING_VERIFICATION').length,
      pendingOrgFromQueue
    );

    const pendingEvents = events.filter((e) => e.moderationStatus === 'PENDING_APPROVAL').length;
    const openReports = safetyReports.filter((r) => r.status === 'OPEN').length;
    const verifiedRevenueInr = payments
      .filter((p) => p.status === 'VERIFIED')
      .reduce((acc, p) => acc + p.amountInr, 0);

    // Estimate stored media & document footprint in KB
    const mediaBytes =
      posts.reduce((acc, p) => acc + (p.imageUrl?.length || 0) + (p.content?.length || 0), 0) +
      events.reduce((acc, e) => acc + (e.imageUrl?.length || 0) + (e.description?.length || 0), 0) +
      athletes.reduce((acc, a) => acc + (a.avatarUrl?.length || 0) + (a.bio?.length || 0), 0);
    const storageKb = Math.max(42, Math.round(mediaBytes / 1024));

    return {
      totalAthletes,
      registeredScouts: scouts.length,
      verifiedScouts,
      pendingScouts,
      registeredOrganisers: organisers.length,
      pendingOrganisers,
      totalEvents: events.length,
      pendingEvents,
      openReports,
      verifiedRevenueInr,
      storageKb,
    };
  }, [athletes, usersList, events, posts, verificationQueue, safetyReports, payments]);

  const handleSavePricing = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPricing(true);
    try {
      await onSavePackagePricing({
        basicPriceInr: Math.max(0, Number(basicDraft) || 0),
        featuredPriceInr: Math.max(0, Number(featuredDraft) || 0),
        sponsoredPriceInr: Math.max(0, Number(sponsoredDraft) || 0),
      });
    } finally {
      setSavingPricing(false);
    }
  };

  const handleCheckProvisioning = async () => {
    setProvisioningLoading(true);
    setProvisioningError(null);
    try {
      const token = await auth.currentUser?.getIdToken(true);
      if (!token) {
        setProvisioningError('Firebase authentication token unavailable.');
        return;
      }
      let res = await fetch('/api/admin/provisioning-status', {
        method: 'GET',
        credentials: 'same-origin',
        headers: {
          Accept: 'application/json',
          Authorization: `Bearer ${token}`,
        },
      });
      if (res.status === 403) {
        res = await fetch('/api/admin/provisioning-status', {
          method: 'GET',
          credentials: 'same-origin',
          headers: {
            Accept: 'application/json',
            'X-Firebase-Auth': token,
          },
        });
      }
      const json = await safeParseJsonResponse<Record<string, unknown>>(
        res,
        '/api/admin/provisioning-status'
      );
      if (!res.ok) {
        setProvisioningError(String(json.error || 'Failed to read provisioning status.'));
      } else {
        setProvisioningResult(JSON.stringify(json, null, 2));
      }
    } catch (err) {
      setProvisioningError(err instanceof Error ? err.message : 'Provisioning check failed.');
    } finally {
      setProvisioningLoading(false);
    }
  };

  const filteredVerificationQueue = useMemo(() => {
    const byRole =
      verificationRoleFilter === 'ALL'
        ? verificationQueue
        : verificationQueue.filter((q) => (q.subjectRole || 'athlete') === verificationRoleFilter);
    if (verificationFilter === 'ALL') return byRole;
    if (verificationFilter === 'Additional Information Required') {
      return byRole.filter(
        (q) => q.status === 'Additional Information Required' || q.status === 'Needs Info'
      );
    }
    return byRole.filter((q) => q.status === verificationFilter);
  }, [verificationQueue, verificationRoleFilter, verificationFilter]);

  const filteredUsersList = useMemo(() => {
    if (userSubFilter === 'verifiedScouts') {
      return usersList.filter((u) => u.role === 'scout' && u.verificationStatus === 'APPROVED');
    }
    if (userSubFilter === 'athletes') {
      return usersList.filter((u) => u.role === 'athlete');
    }
    if (userSubFilter === 'organisers') {
      return usersList.filter((u) => u.role === 'organiser' || u.role === 'admin');
    }
    if (userSubFilter === 'flagged') {
      return usersList.filter(
        (u) =>
          u.verificationStatus === 'SUSPENDED' ||
          u.verificationStatus === 'REJECTED' ||
          u.verificationStatus === 'ADDITIONAL_INFO_REQUIRED'
      );
    }
    return usersList;
  }, [usersList, userSubFilter]);

  const orderedFilteredEvents = useMemo(() => {
    const rank = (s: SportsEvent['moderationStatus']) =>
      s === 'PENDING_APPROVAL' ? 0 : s === 'CHANGES_REQUESTED' ? 1 : s === 'APPROVED' ? 2 : 3;
    const list =
      eventStatusFilter === 'ALL'
        ? [...events]
        : events.filter((e) => e.moderationStatus === eventStatusFilter);
    return list.sort((a, b) => rank(a.moderationStatus) - rank(b.moderationStatus));
  }, [events, eventStatusFilter]);

  const handleEventModerationAction = async (params: {
    eventId: string;
    moderationStatus: SportsEvent['moderationStatus'];
    isFeatured: boolean;
    isSponsored: boolean;
  }) => {
    setEventModError(null);
    setModeratingEventId(params.eventId);
    try {
      await onModerateEvent(params);
    } catch (err) {
      setEventModError(
        err instanceof Error ? err.message : 'Unable to update event approval status.'
      );
    } finally {
      setModeratingEventId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Platform Metrics Overview Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5">
        <div className="p-4 rounded-2xl border border-[#DCE3DC] dark:border-[#293332] bg-white dark:bg-[#151D1E]">
          <div className="text-[11px] text-[#4D5954] dark:text-[#9BA5A1]">Total Athletes</div>
          <div className="font-mono-tabular text-2xl font-bold text-[#111615] dark:text-[#F5F7F4] mt-1">
            {metrics.totalAthletes}
          </div>
        </div>
        <div className="p-4 rounded-2xl border border-[#DCE3DC] dark:border-[#293332] bg-white dark:bg-[#151D1E]">
          <div className="text-[11px] text-[#4D5954] dark:text-[#9BA5A1]">
            Scouts (Verified / Pending)
          </div>
          <div className="font-mono-tabular text-2xl font-bold text-[#4A6B00] dark:text-[#C6FF32] mt-1">
            {metrics.verifiedScouts} / {metrics.pendingScouts}
          </div>
          <div className="text-[11px] text-[#4D5954] dark:text-[#9BA5A1]">
            {metrics.registeredScouts} registered
          </div>
        </div>
        <div className="p-4 rounded-2xl border border-[#DCE3DC] dark:border-[#293332] bg-white dark:bg-[#151D1E]">
          <div className="text-[11px] text-[#4D5954] dark:text-[#9BA5A1]">
            Organisers (Pending)
          </div>
          <div className="font-mono-tabular text-2xl font-bold text-[#111615] dark:text-[#F5F7F4] mt-1">
            {metrics.registeredOrganisers}{' '}
            <span className="text-sm text-amber-500">({metrics.pendingOrganisers} pending)</span>
          </div>
        </div>
        <div className="p-4 rounded-2xl border border-[#DCE3DC] dark:border-[#293332] bg-white dark:bg-[#151D1E]">
          <div className="text-[11px] text-[#4D5954] dark:text-[#9BA5A1]">
            Events (Pending Approval)
          </div>
          <div className="font-mono-tabular text-2xl font-bold text-[#111615] dark:text-[#F5F7F4] mt-1">
            {metrics.totalEvents}{' '}
            <span className="text-sm text-amber-500">({metrics.pendingEvents} pending)</span>
          </div>
        </div>
        <div className="p-4 rounded-2xl border border-[#DCE3DC] dark:border-[#293332] bg-white dark:bg-[#151D1E]">
          <div className="text-[11px] text-[#4D5954] dark:text-[#9BA5A1]">
            Reported Content · Revenue · Storage
          </div>
          <div className="font-mono-tabular text-lg font-bold text-[#4A6B00] dark:text-[#C6FF32] mt-1">
            ₹{metrics.verifiedRevenueInr.toLocaleString('en-IN')}
          </div>
          <div className="font-mono-tabular text-[11px] text-[#4D5954] dark:text-[#9BA5A1] flex items-center gap-2">
            <span>{metrics.openReports} open reports</span>
            <span>·</span>
            <span className="inline-flex items-center gap-0.5">
              <HardDrive className="w-3 h-3" />
              {metrics.storageKb} KB
            </span>
          </div>
        </div>
      </div>

      {/* Admin Tabs */}
      <div className="flex flex-wrap gap-2">
        {(
          [
            {
              id: 'verifications',
              label: `Applications (${
                verificationQueue.filter(
                  (q) =>
                    q.status === 'READY_FOR_ADMIN_CHECK' ||
                    q.status === 'FLAGGED_FOR_ADMIN_REVIEW' ||
                    q.status === 'Pending Review' ||
                    q.status === 'Under Review' ||
                    q.status === 'Additional Information Required' ||
                    q.status === 'Needs Info'
                ).length
              })`,
              Icon: FileCheck2,
            },
            { id: 'users', label: `Accounts (${usersList.length})`, Icon: Users },
            {
              id: 'events',
              label: `Event Approvals (${metrics.pendingEvents})`,
              Icon: CalendarCheck,
            },
            {
              id: 'safety',
              label: `Safety & Reports (${metrics.openReports})`,
              Icon: ShieldAlert,
            },
            { id: 'monetisation', label: 'Packages & Payments', Icon: CreditCard },
            { id: 'auditLogs', label: `Audit Logs (${auditLogs.length})`, Icon: ClipboardList },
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

      {/* Tab 1: Applications & AI-Assisted Verification Queue */}
      {tab === 'verifications' && (
        <div className="rounded-2xl border border-[#DCE3DC] dark:border-[#293332] bg-white dark:bg-[#151D1E] p-6 space-y-4">
          <div className="flex flex-col gap-3">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-[#111615] dark:text-[#F5F7F4]">
                  Athlete, Scout &amp; Event Organiser Verification Queue
                </h2>
                <p className="text-xs text-[#4D5954] dark:text-[#9BA5A1]">
                  Gemini AI screens submitted athletics evidence and document readability. Verified
                  badges are never auto-approved and require explicit Administrator action. Approving
                  an Event Organiser verifies their account; submitted events still require separate
                  approval in <strong>Event Approvals</strong> before appearing publicly.
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    { id: 'ALL', label: `All Queues (${verificationQueue.length})` },
                    {
                      id: 'athlete',
                      label: `Athletes (${verificationQueue.filter((q) => (q.subjectRole || 'athlete') === 'athlete').length})`,
                    },
                    {
                      id: 'scout',
                      label: `Scouts (${verificationQueue.filter((q) => q.subjectRole === 'scout').length})`,
                    },
                    {
                      id: 'organiser',
                      label: `Organisers (${verificationQueue.filter((q) => q.subjectRole === 'organiser').length})`,
                    },
                  ] as const
                ).map((rf) => (
                  <button
                    key={rf.id}
                    type="button"
                    onClick={() => setVerificationRoleFilter(rf.id)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors ${
                      verificationRoleFilter === rf.id
                        ? 'bg-[#111615] dark:bg-[#F5F7F4] text-white dark:text-[#080C0D] border-transparent'
                        : 'border-[#DCE3DC] dark:border-[#293332] text-[#4D5954] dark:text-[#9BA5A1]'
                    }`}
                  >
                    {rf.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  'ALL',
                  'READY_FOR_ADMIN_CHECK',
                  'FLAGGED_FOR_ADMIN_REVIEW',
                  'Pending Review',
                  'Under Review',
                  'Additional Information Required',
                  'Approved',
                  'Rejected',
                  'Suspended',
                ] as const
              ).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setVerificationFilter(f)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors ${
                    verificationFilter === f
                      ? 'bg-[#C6FF32] text-[#080C0D] border-[#C6FF32]'
                      : 'border-[#DCE3DC] dark:border-[#293332] text-[#4D5954] dark:text-[#9BA5A1]'
                  }`}
                >
                  {f === 'ALL' ? 'All Statuses' : f}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-3">
            {filteredVerificationQueue.length === 0 && (
              <p className="text-xs text-[#4D5954] dark:text-[#9BA5A1]">
                No applications match the selected verification status filter.
              </p>
            )}
            {filteredVerificationQueue.map((item) => {
              const isExpanded = expandedTicketId === item.id;
              const noteDraft = noteDrafts[item.id] ?? item.adminDecisionNote ?? '';
              return (
                <div
                  key={item.id}
                  className="rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex items-start gap-3">
                      <UserAvatar
                        src={item.applicantPhotoUrl}
                        name={item.athleteName}
                        className="w-11 h-11 rounded-xl shrink-0 border border-[#DCE3DC] dark:border-[#293332]"
                      />
                      <div className="space-y-0.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-bold text-sm text-[#111615] dark:text-[#F5F7F4]">
                            {item.athleteName}
                          </span>
                          <span className="text-[11px] uppercase font-bold text-[#4A6B00] dark:text-[#C6FF32]">
                            {item.subjectRole || 'athlete'}
                            {item.verificationPath ? ` (${item.verificationPath})` : ''} · {item.sport}
                          </span>
                          {item.aiMatchScore > 0 && (
                            <span className="font-mono-tabular text-[11px] px-2 py-0.5 rounded-md bg-white dark:bg-[#151D1E] border border-[#DCE3DC] dark:border-[#293332]">
                              AI Readiness: {item.aiMatchScore}%
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-[#111615] dark:text-[#F5F7F4]">
                          {item.claimTitle}
                          {item.designation ? ` · ${item.designation}` : ''}
                        </div>
                        <div className="font-mono-tabular text-[11px] text-[#4D5954] dark:text-[#9BA5A1]">
                          Ref: {item.documentHash}
                          {item.applicantEmail ? ` · ${item.applicantEmail}` : ''}
                          {item.applicantPhone ? ` · ${item.applicantPhone}` : ''} · Status:{' '}
                          <strong>{item.status}</strong>
                        </div>
                        {item.geographicalCoverage && (
                          <div className="text-[11px] text-[#4D5954] dark:text-[#9BA5A1]">
                            Coverage:{' '}
                            {Array.isArray(item.geographicalCoverage)
                              ? item.geographicalCoverage.join(', ')
                              : item.geographicalCoverage}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setExpandedTicketId(isExpanded ? null : item.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-[#DCE3DC] dark:border-[#293332] bg-white dark:bg-[#151D1E] text-xs font-semibold"
                      >
                        <Sparkles className="w-3.5 h-3.5 text-[#4A6B00] dark:text-[#C6FF32]" />
                        {isExpanded ? 'Hide Inspector' : 'Inspect Docs & AI'}
                        {isExpanded ? (
                          <ChevronUp className="w-3.5 h-3.5" />
                        ) : (
                          <ChevronDown className="w-3.5 h-3.5" />
                        )}
                      </button>

                      <button
                        type="button"
                        disabled={item.status === 'Approved'}
                        onClick={() =>
                          onUpdateVerificationStatus(item, 'Approved', noteDraft.trim() || undefined)
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-[#C6FF32] text-[#080C0D] text-xs font-bold disabled:opacity-45"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Approve
                      </button>

                      <button
                        type="button"
                        disabled={item.status === 'Under Review'}
                        onClick={() =>
                          onUpdateVerificationStatus(item, 'Under Review', noteDraft.trim() || undefined)
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-sky-500/40 text-sky-500 text-xs font-semibold disabled:opacity-45"
                      >
                        <Clock className="w-3.5 h-3.5" />
                        Under Review
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          onUpdateVerificationStatus(
                            item,
                            'Additional Information Required',
                            noteDraft.trim() ||
                              'Please upload clearer athletics credentials or authorisation documentation.'
                          )
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-amber-500/40 text-amber-500 text-xs font-semibold"
                      >
                        <HelpCircle className="w-3.5 h-3.5" />
                        Request Info
                      </button>

                      <button
                        type="button"
                        disabled={item.status === 'Rejected'}
                        onClick={() =>
                          onUpdateVerificationStatus(item, 'Rejected', noteDraft.trim() || undefined)
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-red-500/40 text-red-500 text-xs font-semibold disabled:opacity-45"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        Reject
                      </button>

                      <button
                        type="button"
                        disabled={item.status === 'Suspended'}
                        onClick={() =>
                          onUpdateVerificationStatus(item, 'Suspended', noteDraft.trim() || undefined)
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-red-600/40 text-red-600 text-xs font-semibold disabled:opacity-45"
                      >
                        <Ban className="w-3.5 h-3.5" />
                        Suspend
                      </button>
                    </div>
                  </div>

                  {isExpanded && (
                    <div className="pt-3 border-t border-[#DCE3DC] dark:border-[#293332] space-y-3 text-xs">
                      <div className="grid sm:grid-cols-2 gap-3">
                        <div className="p-3 rounded-lg bg-white dark:bg-[#151D1E] border border-[#DCE3DC] dark:border-[#293332] space-y-1">
                          <div className="font-bold text-[#111615] dark:text-[#F5F7F4]">
                            Experience, Designation &amp; Expertise
                          </div>
                          <p className="text-[#4D5954] dark:text-[#9BA5A1]">
                            {item.experienceSummary || 'Not specified'}
                            {item.organisationName ? ` (${item.organisationName})` : ''}
                          </p>
                          {Array.isArray(item.scoutingExpertise) && item.scoutingExpertise.length > 0 && (
                            <div className="flex flex-wrap gap-1 pt-1">
                              {item.scoutingExpertise.map((disc) => (
                                <span
                                  key={disc}
                                  className="px-2 py-0.5 rounded-md bg-[#C6FF32]/15 text-[#4A6B00] dark:text-[#C6FF32] font-semibold text-[11px]"
                                >
                                  {disc}
                                </span>
                              ))}
                            </div>
                          )}
                          {Array.isArray(item.achievements) && item.achievements.length > 0 && (
                            <div className="pt-1.5 space-y-1">
                              <div className="text-[10px] font-bold uppercase text-[#4D5954] dark:text-[#9BA5A1]">
                                Achievements
                              </div>
                              <div className="flex flex-wrap gap-1">
                                {item.achievements.map((ach) => (
                                  <span
                                    key={ach}
                                    className="px-2 py-0.5 rounded-md bg-sky-500/15 text-sky-600 dark:text-sky-300 font-semibold text-[11px]"
                                  >
                                    {ach}
                                  </span>
                                ))}
                              </div>
                            </div>
                          )}
                          {Array.isArray(item.certifications) && item.certifications.length > 0 && (
                            <div className="pt-1.5 space-y-1">
                              <div className="text-[10px] font-bold uppercase text-[#4D5954] dark:text-[#9BA5A1]">
                                Certifications
                              </div>
                              <div className="flex flex-wrap gap-1">
                                {item.certifications.map((cert) => (
                                  <span
                                    key={cert}
                                    className="px-2 py-0.5 rounded-md bg-amber-500/15 text-amber-700 dark:text-amber-300 font-semibold text-[11px]"
                                  >
                                    {cert}
                                  </span>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>

                        <div className="p-3 rounded-lg bg-white dark:bg-[#151D1E] border border-[#DCE3DC] dark:border-[#293332] space-y-1">
                          <div className="font-bold text-[#111615] dark:text-[#F5F7F4]">
                            Credentials &amp; Authorisation Evidence
                          </div>
                          <p className="text-[#4D5954] dark:text-[#9BA5A1]">
                            {item.professionalEvidence || 'Not specified'}
                          </p>
                          {item.authorisationLetterRef && (
                            <div className="text-[11px] font-mono-tabular text-[#4A6B00] dark:text-[#C6FF32]">
                              Authorisation Ref: {item.authorisationLetterRef}
                            </div>
                          )}
                          {item.supportingCredentials && (
                            <div className="text-[11px] text-[#4D5954] dark:text-[#9BA5A1]">
                              Supporting: {item.supportingCredentials}
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Private Document Viewer */}
                      {(item.privateDocumentDataUrl || item.documentUrl || item.documentAttachmentName) && (
                        <div className="p-3.5 rounded-lg bg-white dark:bg-[#151D1E] border border-[#DCE3DC] dark:border-[#293332] space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold text-[#111615] dark:text-[#F5F7F4] inline-flex items-center gap-1.5">
                              <Eye className="w-3.5 h-3.5 text-[#4A6B00] dark:text-[#C6FF32]" />
                              Private Uploaded Document Viewer
                            </span>
                            {item.documentAttachmentName && (
                              <span className="font-mono-tabular text-[11px] text-[#4D5954] dark:text-[#9BA5A1]">
                                {item.documentAttachmentName}
                                {item.documentMimeType ? ` (${item.documentMimeType})` : ''}
                              </span>
                            )}
                          </div>
                          {item.privateDocumentDataUrl && (
                            <img
                              src={item.privateDocumentDataUrl}
                              alt={`Verification document for ${item.athleteName}`}
                              loading="lazy"
                              decoding="async"
                              className="max-h-72 rounded-lg border border-[#DCE3DC] dark:border-[#293332] object-contain bg-[#F6F8F5] dark:bg-[#080C0D]"
                            />
                          )}
                          {item.documentUrl && (
                            <a
                              href={item.documentUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-[#4A6B00] dark:text-[#C6FF32] font-semibold hover:underline"
                            >
                              Open Submitted Document Reference <ExternalLink className="w-3 h-3" />
                            </a>
                          )}
                        </div>
                      )}

                      {(item.reconsiderationNote || item.additionalDocsNote || item.adminDecisionNote) && (
                        <div className="p-3 rounded-lg border border-[#4A6B00]/30 dark:border-[#C6FF32]/30 bg-[#C6FF32]/10 space-y-1">
                          <div className="font-bold text-[#4A6B00] dark:text-[#C6FF32]">
                            Review &amp; Applicant Notes
                          </div>
                          {item.additionalDocsNote && <div>{item.additionalDocsNote}</div>}
                          {item.reconsiderationNote && <div>Applicant Note: {item.reconsiderationNote}</div>}
                          {item.adminDecisionNote && (
                            <div>
                              <strong>Admin Note:</strong> {item.adminDecisionNote}
                              {item.reviewedByEmail ? ` (by ${item.reviewedByEmail})` : ''}
                            </div>
                          )}
                        </div>
                      )}

                      {/* Feedback Note Input */}
                      <div className="p-3 rounded-lg bg-white dark:bg-[#151D1E] border border-[#DCE3DC] dark:border-[#293332] space-y-2">
                        <label className="block font-bold text-[#111615] dark:text-[#F5F7F4]">
                          Administrator Review / Additional Information Note (Visible to Applicant)
                        </label>
                        <textarea
                          rows={2}
                          value={noteDraft}
                          onChange={(e) =>
                            setNoteDrafts((prev) => ({ ...prev, [item.id]: e.target.value }))
                          }
                          placeholder="e.g., Please upload an official athletics federation authorisation letter or clearer ID scan..."
                          className="w-full px-3 py-2 rounded-lg border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] text-xs"
                        />
                      </div>

                      {item.zeroStorageConfirmed && (
                        <div className="p-3.5 rounded-lg bg-white dark:bg-[#151D1E] border border-[#4A6B00]/30 dark:border-[#C6FF32]/30 space-y-2">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-bold text-[#4A6B00] dark:text-[#C6FF32]">
                              Zero-Storage In-Memory Pre-Check Report
                            </span>
                            <span className="font-mono-tabular text-[11px] font-bold px-2 py-0.5 rounded-md bg-[#C6FF32]/15 text-[#4A6B00] dark:text-[#C6FF32]">
                              0 bytes stored · {item.status}
                            </span>
                          </div>
                          {Array.isArray(item.consistencyChecks) && item.consistencyChecks.length > 0 && (
                            <div className="grid sm:grid-cols-2 gap-1.5">
                              {item.consistencyChecks.map((chk, idx) => (
                                <div
                                  key={`${chk.field}-${idx}`}
                                  className="px-2.5 py-1.5 rounded-md border border-[#DCE3DC] dark:border-[#293332] text-[11px]"
                                >
                                  <strong>{chk.field}:</strong>{' '}
                                  <span
                                    className={
                                      chk.status === 'MATCH'
                                        ? 'text-[#4A6B00] dark:text-[#C6FF32] font-bold'
                                        : chk.status === 'MISMATCH'
                                          ? 'text-red-500 font-bold'
                                          : 'text-amber-500 font-bold'
                                    }
                                  >
                                    {chk.status}
                                  </span>{' '}
                                  — {chk.note}
                                </div>
                              ))}
                            </div>
                          )}
                          {Array.isArray(item.suspiciousFlags) && item.suspiciousFlags.length > 0 && (
                            <div className="text-[11px] text-red-500">
                              <strong>Flags:</strong> {item.suspiciousFlags.join(' · ')}
                            </div>
                          )}
                        </div>
                      )}

                      {item.aiReport ? (
                        <div className="p-3.5 rounded-lg bg-white dark:bg-[#151D1E] border border-[#DCE3DC] dark:border-[#293332] space-y-2.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-bold text-[#4A6B00] dark:text-[#C6FF32]">
                              Gemini Structured Report ({item.aiReport.modelUsed})
                            </span>
                            <span className="font-mono-tabular font-semibold">
                              {item.aiReport.recommendation} · Risk: {item.aiReport.riskLevel} ·{' '}
                              {item.aiReport.documentReadable ? 'Readable' : 'Low Readability'}
                            </span>
                          </div>
                          {item.aiReport.readabilityAssessment && (
                            <p className="text-[11px] text-[#4D5954] dark:text-[#9BA5A1]">
                              <strong>Document Readability:</strong>{' '}
                              {item.aiReport.readabilityAssessment}
                            </p>
                          )}
                          <p className="text-[#111615] dark:text-[#F5F7F4]">
                            {item.aiReport.adminGuidanceSummary}
                          </p>
                          <div className="grid sm:grid-cols-2 gap-2">
                            <div>
                              <strong>Extracted Holder:</strong>{' '}
                              {item.aiReport.extractedDetails.holderNameExtracted}
                            </div>
                            <div>
                              <strong>Issuing / Org Body:</strong>{' '}
                              {item.aiReport.extractedDetails.issuingBodyOrOrganisation}
                            </div>
                          </div>
                          {item.aiReport.consistencyChecks.length > 0 && (
                            <div className="flex flex-wrap gap-1.5">
                              {item.aiReport.consistencyChecks.map((c, idx) => (
                                <span
                                  key={`${c.field}-${idx}`}
                                  className="px-2 py-1 rounded-md border border-[#DCE3DC] dark:border-[#293332] text-[11px]"
                                >
                                  {c.field}: <strong>{c.status}</strong>
                                </span>
                              ))}
                            </div>
                          )}
                          {item.aiReport.suspiciousFlags.length > 0 && (
                            <div className="text-red-500">
                              <strong>Suspicious Flags:</strong>{' '}
                              {item.aiReport.suspiciousFlags.join(' · ')}
                            </div>
                          )}
                          {item.aiReport.missingInformation.length > 0 && (
                            <div className="text-amber-500">
                              <strong>Missing Info:</strong>{' '}
                              {item.aiReport.missingInformation.join(' · ')}
                            </div>
                          )}
                          <div className="text-[11px] text-[#4D5954] dark:text-[#9BA5A1]">
                            {item.aiReport.externalAuthorityCheckNote} ·{' '}
                            {item.aiReport.authenticityDisclaimer}
                          </div>
                        </div>
                      ) : !item.zeroStorageConfirmed ? (
                        <div className="text-[#4D5954] dark:text-[#9BA5A1]">
                          No automated AI triage report attached to this legacy ticket. Perform manual
                          document &amp; reference verification before approving.
                        </div>
                      ) : null}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Tab 2: Account Governance, Verified Scout Directory & Athlete Management */}
      {tab === 'users' && (
        <div className="rounded-2xl border border-[#DCE3DC] dark:border-[#293332] bg-white dark:bg-[#151D1E] p-6 overflow-x-auto space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold text-[#111615] dark:text-[#F5F7F4]">
                Platform Account Directory &amp; Governance
              </h2>
              <p className="text-[11px] text-[#4D5954] dark:text-[#9BA5A1] mt-0.5">
                Starter Tier note: Account suspension and verified statuses are enforced immediately
                in Firestore Security Rules and session verification. Auth-level disable/delete and
                custom claims require upgrading to a Firebase project with Admin SDK IAM.
              </p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { id: 'all', label: `All Accounts (${usersList.length})` },
                  {
                    id: 'verifiedScouts',
                    label: `Verified Scouts (${
                      usersList.filter((u) => u.role === 'scout' && u.verificationStatus === 'APPROVED')
                        .length
                    })`,
                  },
                  {
                    id: 'athletes',
                    label: `Athletes (${usersList.filter((u) => u.role === 'athlete').length})`,
                  },
                  {
                    id: 'organisers',
                    label: `Organisers & Admins (${
                      usersList.filter((u) => u.role === 'organiser' || u.role === 'admin').length
                    })`,
                  },
                  {
                    id: 'flagged',
                    label: `Suspended / Restricted (${
                      usersList.filter(
                        (u) =>
                          u.verificationStatus === 'SUSPENDED' ||
                          u.verificationStatus === 'REJECTED' ||
                          u.verificationStatus === 'ADDITIONAL_INFO_REQUIRED'
                      ).length
                    })`,
                  },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setUserSubFilter(f.id)}
                  className={`px-3 py-1.5 rounded-lg text-[11px] font-bold border transition-colors ${
                    userSubFilter === f.id
                      ? 'bg-[#C6FF32] text-[#080C0D] border-[#C6FF32]'
                      : 'border-[#DCE3DC] dark:border-[#293332] text-[#4D5954] dark:text-[#9BA5A1]'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {filteredUsersList.length === 0 ? (
            <p className="text-xs text-[#4D5954] dark:text-[#9BA5A1]">
              No Firestore user documents match this filter yet. Accounts registered via Firebase
              Auth appear here automatically for verification or suspension.
            </p>
          ) : (
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#DCE3DC] dark:border-[#293332] text-[#4D5954] dark:text-[#9BA5A1]">
                  <th className="py-2 pr-4">Name &amp; Organisation</th>
                  <th className="py-2 pr-4">Role</th>
                  <th className="py-2 pr-4">Location &amp; Discipline</th>
                  <th className="py-2 pr-4">Status</th>
                  <th className="py-2 text-right">Governance</th>
                </tr>
              </thead>
              <tbody>
                {filteredUsersList.map((u) => (
                  <tr
                    key={u.uid}
                    className="border-b last:border-b-0 border-[#DCE3DC] dark:border-[#293332]"
                  >
                    <td className="py-3 pr-4">
                      <div className="font-bold text-[#111615] dark:text-[#F5F7F4]">
                        {u.displayName}{' '}
                        {u.isMinor && <span className="text-amber-500">(Minor)</span>}
                      </div>
                      {(u.organisationName || u.designation) && (
                        <div className="text-[11px] text-[#4D5954] dark:text-[#9BA5A1]">
                          {u.designation ? `${u.designation} · ` : ''}
                          {u.organisationName || ''}
                        </div>
                      )}
                    </td>
                    <td className="py-3 pr-4 uppercase font-semibold">{u.role}</td>
                    <td className="py-3 pr-4 text-[#4D5954] dark:text-[#9BA5A1]">
                      {u.sport || 'Track & Field'} · {u.city || 'India'}, {u.state || ''}
                    </td>
                    <td className="py-3 pr-4 font-mono-tabular font-semibold text-[#4A6B00] dark:text-[#C6FF32]">
                      {u.verificationStatus}
                    </td>
                    <td className="py-3 text-right space-x-2 whitespace-nowrap">
                      {u.role !== 'admin' &&
                        u.verificationStatus !== 'APPROVED' &&
                        !(u.role === 'athlete' && u.verificationStatus === 'ACTIVE') && (
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateUserStatus({
                                uid: u.uid,
                                role: u.role,
                                verificationStatus: u.role === 'athlete' ? 'ACTIVE' : 'APPROVED',
                              })
                            }
                            className="px-2.5 py-1.5 rounded-md bg-[#C6FF32] text-[#080C0D] font-bold"
                          >
                            Approve / Restore
                          </button>
                        )}
                      {u.role !== 'admin' && u.verificationStatus !== 'SUSPENDED' && (
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateUserStatus({
                              uid: u.uid,
                              role: u.role,
                              verificationStatus: 'SUSPENDED',
                            })
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-red-500/40 text-red-500 font-semibold"
                        >
                          <Ban className="w-3 h-3" />
                          Suspend
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {/* Tab 3: Athletics Event Moderation & Promotion Gate */}
      {tab === 'events' && (
        <div className="rounded-2xl border border-[#DCE3DC] dark:border-[#293332] bg-white dark:bg-[#151D1E] p-6 overflow-x-auto space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold text-[#111615] dark:text-[#F5F7F4]">
                Athletics Event Moderation &amp; Publishing Gate
              </h2>
              <p className="text-xs text-[#4D5954] dark:text-[#9BA5A1]">
                Events submitted by Organisers or Verified Scouts stay unpublished until approved
                here. Organiser account verification does not auto-publish events.
              </p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { id: 'ALL', label: `All Events (${events.length})` },
                  {
                    id: 'PENDING_APPROVAL',
                    label: `Pending (${events.filter((e) => e.moderationStatus === 'PENDING_APPROVAL').length})`,
                  },
                  {
                    id: 'APPROVED',
                    label: `Published (${events.filter((e) => e.moderationStatus === 'APPROVED' && e.isPublished !== false).length})`,
                  },
                  {
                    id: 'CHANGES_REQUESTED',
                    label: `Changes (${events.filter((e) => e.moderationStatus === 'CHANGES_REQUESTED').length})`,
                  },
                  {
                    id: 'REJECTED',
                    label: `Rejected (${events.filter((e) => e.moderationStatus === 'REJECTED').length})`,
                  },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setEventStatusFilter(f.id)}
                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold border transition-colors ${
                    eventStatusFilter === f.id
                      ? 'bg-[#C6FF32] text-[#080C0D] border-[#C6FF32]'
                      : 'border-[#DCE3DC] dark:border-[#293332] text-[#4D5954] dark:text-[#9BA5A1]'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {eventModError && (
            <div className="rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-xs font-semibold text-red-500">
              {eventModError}
            </div>
          )}

          {orderedFilteredEvents.length === 0 ? (
            <p className="text-xs text-[#4D5954] dark:text-[#9BA5A1]">
              No event submissions match this moderation filter.
            </p>
          ) : (
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#DCE3DC] dark:border-[#293332] text-[#4D5954] dark:text-[#9BA5A1]">
                  <th className="py-2 pr-4">Athletics Event</th>
                  <th className="py-2 pr-4">Package &amp; Payment</th>
                  <th className="py-2 pr-4">Moderation &amp; Visibility</th>
                  <th className="py-2 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {orderedFilteredEvents.map((evt) => {
                  const paidVerified =
                    evt.packageTier === 'basic' || evt.paymentStatus === 'PAID_VERIFIED';
                  const isLivePublic =
                    evt.moderationStatus === 'APPROVED' && evt.isPublished !== false;
                  const isBusyRow = moderatingEventId === evt.id;
                  return (
                    <tr
                      key={evt.id}
                      className="border-b last:border-b-0 border-[#DCE3DC] dark:border-[#293332]"
                    >
                      <td className="py-3 pr-4">
                        <div className="font-bold text-[#111615] dark:text-[#F5F7F4]">
                          {evt.title}
                        </div>
                        <div className="text-[11px] text-[#4D5954] dark:text-[#9BA5A1]">
                          {evt.organiserName}
                          {evt.organiserRole ? ` (${evt.organiserRole})` : ''} · {evt.sport}
                          {evt.ageGroup ? ` · ${evt.ageGroup}` : ''} · {evt.location}
                        </div>
                        {evt.eventType && (
                          <div className="text-[10px] text-[#4A6B00] dark:text-[#C6FF32] font-semibold">
                            {evt.eventType}
                          </div>
                        )}
                      </td>
                      <td className="py-3 pr-4 font-mono-tabular">
                        <span className="uppercase font-bold">{evt.packageTier}</span> ·{' '}
                        <span
                          className={
                            paidVerified ? 'text-[#4A6B00] dark:text-[#C6FF32]' : 'text-amber-500'
                          }
                        >
                          {evt.paymentStatus}
                        </span>
                      </td>
                      <td className="py-3 pr-4">
                        <div className="font-semibold text-[#111615] dark:text-[#F5F7F4]">
                          {evt.moderationStatus}
                        </div>
                        <div
                          className={`text-[11px] font-medium ${
                            isLivePublic
                              ? 'text-[#4A6B00] dark:text-[#C6FF32]'
                              : 'text-[#4D5954] dark:text-[#9BA5A1]'
                          }`}
                        >
                          {isLivePublic ? 'Published on Public Events' : 'Hidden from Public Events'}
                        </div>
                      </td>
                      <td className="py-3 text-right space-x-2 whitespace-nowrap">
                        <button
                          type="button"
                          disabled={isBusyRow || isLivePublic}
                          onClick={() =>
                            void handleEventModerationAction({
                              eventId: evt.id,
                              moderationStatus: 'APPROVED',
                              isFeatured:
                                evt.packageTier === 'featured' &&
                                evt.paymentStatus === 'PAID_VERIFIED',
                              isSponsored:
                                evt.packageTier === 'sponsored' &&
                                evt.paymentStatus === 'PAID_VERIFIED',
                            })
                          }
                          className="px-2.5 py-1.5 rounded-md bg-[#C6FF32] text-[#080C0D] font-bold disabled:opacity-45"
                        >
                          {isBusyRow
                            ? 'Updating...'
                            : isLivePublic
                              ? 'Published'
                              : `Approve & Publish${paidVerified && evt.packageTier !== 'basic' ? ' + Promote' : ''}`}
                        </button>
                        <button
                          type="button"
                          disabled={isBusyRow}
                          onClick={() =>
                            void handleEventModerationAction({
                              eventId: evt.id,
                              moderationStatus: 'CHANGES_REQUESTED',
                              isFeatured: false,
                              isSponsored: false,
                            })
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-amber-500/40 text-amber-500 font-semibold disabled:opacity-45"
                        >
                          <MessageSquareWarning className="w-3 h-3" />
                          Request Changes
                        </button>
                        <button
                          type="button"
                          disabled={isBusyRow || evt.moderationStatus === 'REJECTED'}
                          onClick={() =>
                            void handleEventModerationAction({
                              eventId: evt.id,
                              moderationStatus: 'REJECTED',
                              isFeatured: false,
                              isSponsored: false,
                            })
                          }
                          className="px-2.5 py-1.5 rounded-md border border-red-500/40 text-red-500 font-semibold disabled:opacity-45"
                        >
                          Reject
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      )}

      {/* Tab 4: Reported Content & Post Moderation */}
      {tab === 'safety' && (
        <div className="space-y-5">
          <div className="rounded-2xl border border-[#DCE3DC] dark:border-[#293332] bg-white dark:bg-[#151D1E] p-6 space-y-3">
            <h2 className="text-lg font-bold text-[#111615] dark:text-[#F5F7F4]">
              Safety Reports Queue ({safetyReports.length})
            </h2>
            {safetyReports.length === 0 ? (
              <p className="text-xs text-[#4D5954] dark:text-[#9BA5A1]">
                Zero open safety reports. Community posts and event reports appear here in real time.
              </p>
            ) : (
              safetyReports.map((rep) => (
                <div
                  key={rep.id}
                  className="p-4 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] flex flex-wrap items-center justify-between gap-3"
                >
                  <div>
                    <div className="text-xs font-bold text-red-500 uppercase">
                      {rep.targetType} report · {rep.reason}
                    </div>
                    <div className="text-sm font-bold text-[#111615] dark:text-[#F5F7F4] mt-0.5">
                      {rep.targetLabel}
                    </div>
                    {rep.details && (
                      <p className="text-xs text-[#4D5954] dark:text-[#9BA5A1] mt-0.5">
                        {rep.details}
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    {rep.targetType === 'post' && (
                      <button
                        type="button"
                        onClick={() => onModeratePost(rep.targetId, 'HIDDEN_BY_ADMIN')}
                        className="px-3 py-1.5 rounded-lg border border-red-500/40 text-red-500 text-xs font-bold inline-flex items-center gap-1"
                      >
                        <EyeOff className="w-3.5 h-3.5" />
                        Hide Post
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onResolveReport(rep.id, 'RESOLVED')}
                      className="px-3 py-1.5 rounded-lg bg-[#C6FF32] text-[#080C0D] text-xs font-bold"
                    >
                      Resolve
                    </button>
                    <button
                      type="button"
                      onClick={() => onResolveReport(rep.id, 'DISMISSED')}
                      className="px-3 py-1.5 rounded-lg border border-[#DCE3DC] dark:border-[#293332] text-xs font-semibold"
                    >
                      Dismiss
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="rounded-2xl border border-[#DCE3DC] dark:border-[#293332] bg-white dark:bg-[#151D1E] p-6 space-y-3">
            <h3 className="text-sm font-bold text-[#111615] dark:text-[#F5F7F4]">
              Community Feed Moderation ({posts.length} posts)
            </h3>
            {posts.slice(0, 8).map((p) => (
              <div
                key={p.id}
                className="p-3.5 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] flex items-center justify-between gap-3 text-xs"
              >
                <div className="min-w-0">
                  <div className="font-bold text-[#111615] dark:text-[#F5F7F4] truncate">
                    {p.authorName} · {p.authorSport} ({p.moderationStatus || 'ACTIVE'})
                  </div>
                  <div className="text-[#4D5954] dark:text-[#9BA5A1] truncate">{p.content}</div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    onModeratePost(
                      p.id,
                      p.moderationStatus === 'HIDDEN_BY_ADMIN' ? 'ACTIVE' : 'HIDDEN_BY_ADMIN'
                    )
                  }
                  className="px-3 py-1.5 rounded-lg border border-[#DCE3DC] dark:border-[#293332] font-semibold shrink-0"
                >
                  {p.moderationStatus === 'HIDDEN_BY_ADMIN' ? 'Restore Post' : 'Hide Post'}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Tab 5: Admin-Configurable Event Packages & Payment Analytics */}
      {tab === 'monetisation' && (
        <div className="space-y-6">
          <form
            onSubmit={handleSavePricing}
            className="rounded-2xl border border-[#DCE3DC] dark:border-[#293332] bg-white dark:bg-[#151D1E] p-6 space-y-4"
          >
            <div className="flex items-center gap-2">
              <Sliders className="w-4 h-4 text-[#4A6B00] dark:text-[#C6FF32]" />
              <h2 className="text-lg font-bold text-[#111615] dark:text-[#F5F7F4]">
                Configure Event Monetisation Package Pricing (INR)
              </h2>
            </div>

            <div className="grid sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold mb-1">Basic Listing (₹)</label>
                <input
                  type="number"
                  min={0}
                  value={basicDraft}
                  onChange={(e) => setBasicDraft(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] text-sm font-mono-tabular"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Featured Listing (₹)</label>
                <input
                  type="number"
                  min={0}
                  value={featuredDraft}
                  onChange={(e) => setFeaturedDraft(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] text-sm font-mono-tabular"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Sponsored Event (₹)</label>
                <input
                  type="number"
                  min={0}
                  value={sponsoredDraft}
                  onChange={(e) => setSponsoredDraft(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] text-sm font-mono-tabular"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={savingPricing}
              className="px-5 py-2.5 rounded-lg bg-[#C6FF32] hover:bg-[#A7D927] text-[#080C0D] text-xs font-bold"
            >
              {savingPricing ? 'Updating...' : 'Save Package Pricing'}
            </button>
          </form>

          <div className="rounded-2xl border border-[#DCE3DC] dark:border-[#293332] bg-white dark:bg-[#151D1E] p-6 overflow-x-auto space-y-3">
            <h3 className="text-sm font-bold text-[#111615] dark:text-[#F5F7F4]">
              Platform Razorpay Transactions &amp; Payment Verification
            </h3>
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#DCE3DC] dark:border-[#293332] text-[#4D5954] dark:text-[#9BA5A1]">
                  <th className="py-2 pr-4">Organiser</th>
                  <th className="py-2 pr-4">Event</th>
                  <th className="py-2 pr-4">Package</th>
                  <th className="py-2 pr-4">Razorpay Payment ID</th>
                  <th className="py-2 pr-4">Amount</th>
                  <th className="py-2 pr-4">Status</th>
                  <th className="py-2 text-right">Update</th>
                </tr>
              </thead>
              <tbody>
                {payments.map((pay) => (
                  <tr
                    key={pay.id}
                    className="border-b last:border-b-0 border-[#DCE3DC] dark:border-[#293332]"
                  >
                    <td className="py-3 pr-4 font-bold">{pay.organiserName}</td>
                    <td className="py-3 pr-4">{pay.eventTitle}</td>
                    <td className="py-3 pr-4 uppercase">{pay.packageTier}</td>
                    <td className="py-3 pr-4 font-mono-tabular text-[11px] text-[#4D5954] dark:text-[#9BA5A1]">
                      {pay.razorpayPaymentId}
                    </td>
                    <td className="py-3 pr-4 font-mono-tabular font-bold">
                      ₹{pay.amountInr.toLocaleString('en-IN')}
                    </td>
                    <td className="py-3 pr-4 font-semibold text-[#4A6B00] dark:text-[#C6FF32]">
                      {pay.status}
                    </td>
                    <td className="py-3 text-right space-x-1.5 whitespace-nowrap">
                      {(['VERIFIED', 'PENDING_ADMIN_REVIEW', 'REFUNDED'] as const).map((nextSt) => (
                        <button
                          key={nextSt}
                          type="button"
                          disabled={pay.status === nextSt}
                          onClick={() => void onUpdatePaymentStatus({ paymentId: pay.id, status: nextSt })}
                          className={`px-2 py-1 rounded text-[11px] font-bold disabled:opacity-40 ${
                            nextSt === 'VERIFIED'
                              ? 'bg-[#C6FF32] text-[#080C0D]'
                              : 'border border-[#DCE3DC] dark:border-[#293332] text-[#4D5954] dark:text-[#9BA5A1]'
                          }`}
                        >
                          {nextSt === 'VERIFIED'
                            ? 'Verify'
                            : nextSt === 'PENDING_ADMIN_REVIEW'
                              ? 'Review'
                              : 'Refund'}
                        </button>
                      ))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="rounded-2xl border border-[#DCE3DC] dark:border-[#293332] bg-white dark:bg-[#151D1E] p-6 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-[#111615] dark:text-[#F5F7F4] inline-flex items-center gap-2">
                  <ServerCog className="w-4 h-4 text-[#4A6B00] dark:text-[#C6FF32]" />
                  Firebase, Gemini AI &amp; Razorpay Provisioning Health Check
                </h3>
                <p className="text-xs text-[#4D5954] dark:text-[#9BA5A1]">
                  Inspect live backend connectivity, Starter Tier ID token verification, and IAM
                  capability boundaries.
                </p>
              </div>
              <button
                type="button"
                disabled={provisioningLoading}
                onClick={handleCheckProvisioning}
                className="px-4 py-2 rounded-lg bg-[#C6FF32] hover:bg-[#A7D927] text-[#080C0D] text-xs font-bold disabled:opacity-60"
              >
                {provisioningLoading ? 'Checking...' : 'Run Provisioning Health Check'}
              </button>
            </div>
            {provisioningError && (
              <div className="text-xs text-red-500 font-semibold">{provisioningError}</div>
            )}
            {provisioningResult && (
              <pre className="p-3 rounded-xl bg-[#F6F8F5] dark:bg-[#101719] border border-[#DCE3DC] dark:border-[#293332] text-[11px] font-mono-tabular overflow-x-auto text-[#111615] dark:text-[#F5F7F4]">
                {provisioningResult}
              </pre>
            )}
          </div>
        </div>
      )}
      {/* Tab 6: Immutable Admin Audit Logs */}
      {tab === 'auditLogs' && (
        <div className="rounded-2xl border border-[#DCE3DC] dark:border-[#293332] bg-white dark:bg-[#151D1E] p-6 space-y-4">
          <div>
            <h2 className="text-lg font-bold text-[#111615] dark:text-[#F5F7F4]">
              Platform Security &amp; Governance Audit Trail
            </h2>
            <p className="text-xs text-[#4D5954] dark:text-[#9BA5A1]">
              Immutable operational trail recording verifications, account status updates, event
              approvals, and user security actions.
            </p>
          </div>
          {auditLogs.length === 0 ? (
            <p className="text-xs text-[#4D5954] dark:text-[#9BA5A1]">
              No audit events recorded yet during this session. Actions in verifications, account
              governance, and settings append entries automatically.
            </p>
          ) : (
            <div className="space-y-2.5">
              {auditLogs.map((log) => (
                <div
                  key={log.id}
                  className="p-3.5 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] flex flex-wrap items-center justify-between gap-2 text-xs"
                >
                  <div>
                    <div className="font-bold text-[#111615] dark:text-[#F5F7F4]">
                      {log.action} · <span className="uppercase">{log.actorRole}</span>
                      {log.actorEmail ? (
                        <span className="font-normal text-[#4D5954] dark:text-[#9BA5A1]">
                          {' '}
                          ({log.actorEmail})
                        </span>
                      ) : null}
                    </div>
                    <div className="text-[#4D5954] dark:text-[#9BA5A1] mt-0.5">{log.summary}</div>
                  </div>
                  <div className="text-right font-mono-tabular text-[11px] text-[#4D5954] dark:text-[#9BA5A1]">
                    <div>
                      {log.targetType}: {log.targetId.slice(0, 12)}
                    </div>
                    <div>
                      UID: {log.actorUid.slice(0, 10)} · {log.createdAt}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Tab 7: Universal Settings */}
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
    </div>
  );
}
