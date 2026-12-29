import React, { useEffect, useState } from 'react';
import {
  Award,
  Bell,
  Bookmark,
  Calendar,
  Camera,
  CheckCircle2,
  ClipboardList,
  ExternalLink,
  Inbox,
  LayoutDashboard,
  Medal,
  Plus,
  ShieldAlert,
  Sliders,
  TrendingUp,
  User,
  Users,
  Video,
} from 'lucide-react';
import {
  Achievement,
  AppRoute,
  ATHLETICS_DISCIPLINE_GROUPS,
  AthleteCompetitionRecord,
  AthleteGender,
  AthletePerformanceVideo,
  AthletePrivacyTier,
  AthleteProfile,
  AuthenticatedSession,
  CommunityPost,
  ContactRequestItem,
  NotificationItem,
  SafetyReportItem,
  SportsEvent,
  SupportedSport,
  ThemeMode,
  TrainingSessionLog,
  UserSettingsPreferences,
} from '../../types/khelvexa';
import { computeAgeAndGroup } from '../../services/authService';
import { compressImageFileToDataUrl, sanitizeExternalUrl } from '../../services/platformService';
import { buildCompressedAvatarPreview } from '../../services/storageService';
import { SportIcon, UserAvatar } from '../BrandMark';
import { CommunityView } from '../CommunityView';
import { SettingsWorkspace } from '../SettingsWorkspace';

export type AthleteDashTab =
  | 'dashboard'
  | 'profile'
  | 'achievements'
  | 'competitions'
  | 'performance'
  | 'training'
  | 'videos'
  | 'events'
  | 'community'
  | 'notifications'
  | 'settings';

interface AthleteDashboardProps {
  session: AuthenticatedSession;
  initialTab?: string;
  activeAthlete: AthleteProfile;
  events: SportsEvent[];
  savedEventIds: string[];
  posts: CommunityPost[];
  notifications: NotificationItem[];
  contactRequests: ContactRequestItem[];
  blockedUids: string[];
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
  onNavigate: (route: AppRoute) => void;
}

function PerformanceSvgChart({ points }: { points: AthleteProfile['performanceHistory'] }) {
  if (points.length === 0) {
    return (
      <div className="h-44 flex items-center justify-center text-xs text-[#4D5954] dark:text-[#9BA5A1]">
        Log your first performance metric to generate progression analytics.
      </div>
    );
  }
  const values = points.map((p) => p.value);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const width = 560;
  const height = 160;
  const padX = 28;
  const padY = 20;

  const coords = points.map((p, idx) => {
    const x =
      points.length === 1
        ? width / 2
        : padX + (idx / (points.length - 1)) * (width - padX * 2);
    const y = padY + (1 - (p.value - min) / span) * (height - padY * 2);
    return { x, y, p };
  });

  const polyline = coords.map((c) => `${c.x},${c.y}`).join(' ');
  const area = `${coords[0].x},${height - padY} ${polyline} ${coords[coords.length - 1].x},${height - padY}`;

  return (
    <div className="w-full overflow-x-auto">
      <svg viewBox={`0 0 ${width} ${height + 24}`} className="w-full min-w-[360px] h-48">
        <defs>
          <linearGradient id="kxaPerfArea" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#C6FF32" stopOpacity="0.35" />
            <stop offset="100%" stopColor="#C6FF32" stopOpacity="0.0" />
          </linearGradient>
        </defs>
        <polygon points={area} fill="url(#kxaPerfArea)" />
        <polyline
          fill="none"
          stroke="#A7D927"
          strokeWidth="3"
          strokeLinecap="round"
          strokeLinejoin="round"
          points={polyline}
        />
        {coords.map(({ x, y, p }) => (
          <g key={p.id}>
            <circle cx={x} cy={y} r="4.5" fill="#C6FF32" stroke="#080C0D" strokeWidth="2" />
            <text
              x={x}
              y={height + 16}
              textAnchor="middle"
              className="fill-[#4D5954] dark:fill-[#9BA5A1] text-[10px]"
            >
              {p.label}
            </text>
          </g>
        ))}
      </svg>
    </div>
  );
}

export function AthleteDashboard({
  session,
  initialTab = 'dashboard',
  activeAthlete,
  events,
  savedEventIds,
  posts,
  notifications,
  contactRequests,
  blockedUids,
  settings,
  onUpdateSettings,
  onSetTheme,
  onClearLocalCache,
  onExportUserData,
  onSessionUpdated,
  onLogPerformance,
  onAddTrainingLog,
  onAddAchievement,
  onAddCompetitionRecord,
  onAddPerformanceVideo,
  onUpdateProfile,
  onRespondContactRequest,
  onApplyEvent,
  onToggleSaveEvent,
  onInspectEvent,
  onMarkNotificationRead,
  onMarkAllNotificationsRead,
  onAddPost,
  onEditPost,
  onDeletePost,
  onToggleLike,
  onSharePost,
  onToggleBookmark,
  onAddComment,
  onReportTarget,
  onNavigate,
}: AthleteDashboardProps) {
  const allowedTabs: AthleteDashTab[] = [
    'dashboard',
    'profile',
    'achievements',
    'competitions',
    'performance',
    'training',
    'videos',
    'events',
    'community',
    'notifications',
    'settings',
  ];
  const [tab, setTab] = useState<AthleteDashTab>(
    allowedTabs.includes(initialTab as AthleteDashTab)
      ? (initialTab as AthleteDashTab)
      : 'dashboard'
  );

  // Performance form
  const [perfLabel, setPerfLabel] = useState('Apr');
  const [perfValue, setPerfValue] = useState('50.98');
  const [perfNote, setPerfNote] = useState('Evening Electronic Split Trial');

  // Training session form
  const [trnTitle, setTrnTitle] = useState('');
  const [trnFocus, setTrnFocus] = useState('');
  const [trnDuration, setTrnDuration] = useState('75');
  const [trnIntensity, setTrnIntensity] = useState<TrainingSessionLog['intensity']>('High');
  const [trnNotes, setTrnNotes] = useState('');

  // Achievement form
  const [achTitle, setAchTitle] = useState('');
  const [achLevel, setAchLevel] = useState<Achievement['level']>('State');
  const [achMedal, setAchMedal] = useState<Achievement['medal']>('Gold');
  const [achVenue, setAchVenue] = useState('');
  const [achCertRef, setAchCertRef] = useState('');

  // Competition log form
  const [compName, setCompName] = useState('');
  const [compDiscipline, setCompDiscipline] = useState<SupportedSport>(activeAthlete.sport);
  const [compVenue, setCompVenue] = useState('');
  const [compDate, setCompDate] = useState('');
  const [compResult, setCompResult] = useState('');
  const [compStanding, setCompStanding] = useState('');
  const [savingComp, setSavingComp] = useState(false);

  // Performance video form
  const [vidTitle, setVidTitle] = useState('');
  const [vidDiscipline, setVidDiscipline] = useState<SupportedSport>(activeAthlete.sport);
  const [vidUrl, setVidUrl] = useState('');
  const [vidNotes, setVidNotes] = useState('');
  const [vidError, setVidError] = useState<string | null>(null);
  const [savingVid, setSavingVid] = useState(false);

  // Profile & photo & privacy & guardian
  const [sportDraft, setSportDraft] = useState<SupportedSport>(activeAthlete.sport);
  const [playingPositionDraft, setPlayingPositionDraft] = useState(
    activeAthlete.playingPosition || session.playingPosition || ''
  );
  const [genderDraft, setGenderDraft] = useState<AthleteGender>(
    activeAthlete.gender || session.gender || 'Prefer not to say'
  );
  const [dobDraft, setDobDraft] = useState(activeAthlete.dateOfBirth || session.dateOfBirth || '');
  const [pbDraft, setPbDraft] = useState(activeAthlete.personalBest);
  const [cityDraft, setCityDraft] = useState(activeAthlete.city);
  const [stateDraft, setStateDraft] = useState(activeAthlete.state);
  const [clubDraft, setClubDraft] = useState(activeAthlete.club);
  const [bioDraft, setBioDraft] = useState(activeAthlete.bio);
  const [availDraft, setAvailDraft] = useState<AthleteProfile['availability']>(
    activeAthlete.availability
  );
  const [privacyDraft, setPrivacyDraft] = useState<AthletePrivacyTier>(activeAthlete.privacyTier);
  const [photoDraft, setPhotoDraft] = useState<string | undefined>(activeAthlete.avatarUrl);
  const [guardianName, setGuardianName] = useState(session.guardianName || '');
  const [guardianContact, setGuardianContact] = useState(session.guardianContact || '');
  const [guardianConsent, setGuardianConsent] = useState(
    activeAthlete.guardianConsentApproved || Boolean(session.guardianConsentVerified)
  );
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [profileSavedMsg, setProfileSavedMsg] = useState<string | null>(null);
  const [savingProfile, setSavingProfile] = useState(false);

  // Guardian approval name per pending minor contact request
  const [requestGuardianDraft, setRequestGuardianDraft] = useState<Record<string, string>>({});

  useEffect(() => {
    setSportDraft(activeAthlete.sport);
    setPlayingPositionDraft(activeAthlete.playingPosition || session.playingPosition || '');
    setGenderDraft(activeAthlete.gender || session.gender || 'Prefer not to say');
    setDobDraft(activeAthlete.dateOfBirth || session.dateOfBirth || '');
    setPbDraft(activeAthlete.personalBest);
    setCityDraft(activeAthlete.city);
    setStateDraft(activeAthlete.state);
    setClubDraft(activeAthlete.club);
    setBioDraft(activeAthlete.bio);
    setAvailDraft(activeAthlete.availability);
    setPrivacyDraft(activeAthlete.privacyTier);
    setPhotoDraft(activeAthlete.avatarUrl);
    setCompDiscipline(activeAthlete.sport);
    setVidDiscipline(activeAthlete.sport);
  }, [activeAthlete, session.dateOfBirth, session.gender, session.playingPosition]);

  const registeredEvents = events.filter((e) => e.registered);
  const savedEvents = events.filter((e) => savedEventIds.includes(e.id));
  const incomingRequests = contactRequests.filter(
    (cr) => cr.athleteUid === session.uid || cr.athleteUid === activeAthlete.id
  );
  const unreadNotifs = notifications.filter((n) => !n.read).length;

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setPhotoError(null);
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const preview = await buildCompressedAvatarPreview(file);
      const compressed = preview || (await compressImageFileToDataUrl(file));
      setPhotoDraft(compressed);
    } catch (err) {
      setPhotoError(err instanceof Error ? err.message : 'Unable to process photo.');
    }
  };

  const handleProfileSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileError(null);
    setProfileSavedMsg(null);
    if (dobDraft.trim()) {
      const dobCheck = computeAgeAndGroup(dobDraft.trim());
      if (!dobCheck.valid) {
        setProfileError(dobCheck.error || 'Athletes must be between 5 and 95 years old.');
        return;
      }
    }
    setSavingProfile(true);
    try {
      await onUpdateProfile({
        sport: sportDraft,
        playingPosition: playingPositionDraft.trim() || undefined,
        gender: genderDraft,
        dateOfBirth: dobDraft.trim() || undefined,
        personalBest: pbDraft.trim() || activeAthlete.personalBest,
        city: cityDraft.trim() || activeAthlete.city,
        state: stateDraft.trim() || activeAthlete.state,
        club: clubDraft.trim() || activeAthlete.club,
        availability: availDraft,
        bio: bioDraft.trim() || activeAthlete.bio,
        privacyTier: privacyDraft,
        photoUrl: photoDraft,
        guardianName: guardianName.trim() || undefined,
        guardianContact: guardianContact.trim() || undefined,
        guardianConsentGiven: guardianConsent,
      });
      setProfileSavedMsg('Digital Athlete Identity & DOB-computed age updated.');
    } catch (err) {
      setProfileError(err instanceof Error ? err.message : 'Unable to save Digital Athlete Identity.');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleTrainingSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!trnTitle.trim() || !trnFocus.trim()) return;
    onAddTrainingLog({
      sessionTitle: trnTitle.trim(),
      focusArea: trnFocus.trim(),
      durationMinutes: Math.max(10, Math.min(600, Number(trnDuration) || 60)),
      intensity: trnIntensity,
      notes: trnNotes.trim() || undefined,
    });
    setTrnTitle('');
    setTrnFocus('');
    setTrnNotes('');
  };

  const handlePerfSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const num = parseFloat(perfValue);
    if (Number.isNaN(num)) return;
    onLogPerformance({
      label: perfLabel.trim() || 'New',
      value: num,
      unit: activeAthlete.performanceHistory[0]?.unit ?? 'pts',
      eventNote: perfNote.trim() || 'Logged Training Trial',
    });
    setPerfNote('');
  };

  const handleAchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!achTitle.trim() || !achVenue.trim()) return;
    onAddAchievement({
      title: achTitle.trim(),
      level: achLevel,
      medal: achMedal,
      venue: achVenue.trim(),
      date: new Date().toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      }),
      certificateAttachmentRef: achCertRef.trim() || undefined,
    });
    setAchTitle('');
    setAchVenue('');
    setAchCertRef('');
  };

  const handleCompSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!compName.trim() || !compVenue.trim() || !compResult.trim()) return;
    setSavingComp(true);
    try {
      await onAddCompetitionRecord({
        competitionName: compName.trim(),
        discipline: compDiscipline,
        venue: compVenue.trim(),
        date:
          compDate.trim() ||
          new Date().toLocaleDateString('en-IN', {
            month: 'short',
            year: 'numeric',
          }),
        result: compResult.trim(),
        standing: compStanding.trim() || 'Participant',
      });
      setCompName('');
      setCompVenue('');
      setCompDate('');
      setCompResult('');
      setCompStanding('');
    } finally {
      setSavingComp(false);
    }
  };

  const handleVideoSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setVidError(null);
    const safeUrl = sanitizeExternalUrl(vidUrl);
    if (!vidTitle.trim() || !safeUrl) {
      setVidError('Please provide a video title and a valid https:// video link.');
      return;
    }
    setSavingVid(true);
    try {
      await onAddPerformanceVideo({
        title: vidTitle.trim(),
        discipline: vidDiscipline,
        videoUrl: safeUrl,
        notes: vidNotes.trim() || undefined,
      });
      setVidTitle('');
      setVidUrl('');
      setVidNotes('');
    } finally {
      setSavingVid(false);
    }
  };

  const navItems: Array<{
    id: AthleteDashTab;
    label: string;
    Icon: React.ComponentType<{ className?: string }>;
    badge?: number;
  }> = [
    { id: 'dashboard', label: 'Overview', Icon: LayoutDashboard },
    { id: 'profile', label: 'Digital ID & Photo', Icon: User },
    { id: 'achievements', label: 'Achievements & Vault', Icon: Award },
    { id: 'competitions', label: 'Competition Log', Icon: Medal },
    { id: 'performance', label: 'Performance Charts', Icon: TrendingUp },
    { id: 'training', label: 'Training History', Icon: ClipboardList },
    { id: 'videos', label: 'Performance Videos', Icon: Video },
    { id: 'events', label: 'Events & Saved', Icon: Calendar },
    { id: 'community', label: 'Community Feed', Icon: Users },
    { id: 'notifications', label: 'Notifications', Icon: Bell, badge: unreadNotifs },
    { id: 'settings', label: 'Privacy & Settings', Icon: Sliders },
  ];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      <aside className="lg:col-span-3 rounded-2xl border border-[#DCE3DC] dark:border-[#293332] bg-white dark:bg-[#151D1E] p-3 space-y-1">
        {navItems.map(({ id, label, Icon, badge }) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors text-left ${
              tab === id
                ? 'bg-[#C6FF32] text-[#080C0D] font-bold'
                : 'text-[#4D5954] dark:text-[#9BA5A1] hover:bg-[#F6F8F5] dark:hover:bg-[#101719] hover:text-[#111615] dark:hover:text-[#F5F7F4]'
            }`}
          >
            <span className="flex items-center gap-3">
              <Icon className="w-4 h-4 shrink-0" />
              <span>{label}</span>
            </span>
            {badge !== undefined && badge > 0 && (
              <span className="font-mono-tabular text-[11px] font-bold px-2 py-0.5 rounded-md bg-[#080C0D] text-[#C6FF32]">
                {badge}
              </span>
            )}
          </button>
        ))}
      </aside>

      <div className="lg:col-span-9 space-y-6">
        {tab === 'dashboard' && (
          <>
            {/* Welcome + Profile Completeness */}
            <div className="rounded-2xl border border-[#DCE3DC] dark:border-[#293332] bg-white dark:bg-[#151D1E] p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-4">
                <UserAvatar
                  src={photoDraft !== undefined ? photoDraft : activeAthlete.avatarUrl}
                  name={session.displayName}
                  className="w-16 h-16 rounded-2xl shrink-0"
                  textClassName="text-lg"
                />
                <div>
                  <div className="text-xs text-[#4D5954] dark:text-[#9BA5A1]">Welcome back,</div>
                  <h2 className="text-xl font-bold text-[#111615] dark:text-[#F5F7F4]">
                    {session.displayName}
                  </h2>
                  <div className="text-xs text-[#4D5954] dark:text-[#9BA5A1]">
                    {session.sport || activeAthlete.sport}
                    {activeAthlete.playingPosition ? ` · ${activeAthlete.playingPosition}` : ''} ·{' '}
                    {activeAthlete.age} yrs ({activeAthlete.ageGroup})
                    {activeAthlete.gender ? ` · ${activeAthlete.gender}` : ''} ·{' '}
                    {session.city || activeAthlete.city}, {session.state || activeAthlete.state}
                  </div>
                  <div className="flex flex-wrap items-center gap-2 mt-2 text-[11px]">
                    <span className="px-2 py-0.5 rounded-md border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] text-[#111615] dark:text-[#F5F7F4] font-medium">
                      Auth:{' '}
                      {session.authMethod === 'google'
                        ? 'Google Sign-In'
                        : session.authMethod === 'email_password'
                          ? 'Email & Password'
                          : 'Firebase Auth'}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-md border font-semibold ${
                        session.emailVerified
                          ? 'border-[#4A6B00]/40 bg-[#C6FF32]/15 text-[#4A6B00] dark:text-[#C6FF32]'
                          : 'border-amber-500/40 bg-amber-500/10 text-amber-600 dark:text-amber-300'
                      }`}
                    >
                      {session.emailVerified ? 'Email Verified' : 'Email Pending Verification'}
                    </span>
                    <span className="px-2 py-0.5 rounded-md border border-slate-400/40 bg-slate-500/10 text-[#4D5954] dark:text-[#D4DCD8] font-medium">
                      {session.phone ? `${session.phone} · ` : ''}Mobile Number – Not Verified
                    </span>
                  </div>
                </div>
              </div>

              <div className="w-full sm:w-64 p-3.5 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-[#111615] dark:text-[#F5F7F4]">
                    Profile Completion
                  </span>
                  <span className="font-mono-tabular font-bold text-[#4A6B00] dark:text-[#C6FF32]">
                    {activeAthlete.profileCompleteness}%
                  </span>
                </div>
                <div className="h-2 rounded-full bg-[#DCE3DC] dark:bg-[#293332] overflow-hidden">
                  <div
                    className="h-full bg-[#C6FF32]"
                    style={{ width: `${activeAthlete.profileCompleteness}%` }}
                  />
                </div>
                <div className="text-[11px] text-[#4D5954] dark:text-[#9BA5A1]">
                  Visibility: {activeAthlete.privacyTier}
                </div>
              </div>
            </div>

            {/* Key Metrics Row */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              <div className="p-4 rounded-2xl border border-[#DCE3DC] dark:border-[#293332] bg-white dark:bg-[#151D1E]">
                <div className="text-xs text-[#4D5954] dark:text-[#9BA5A1]">Achievements</div>
                <div className="font-mono-tabular text-2xl font-bold text-[#111615] dark:text-[#F5F7F4] mt-1">
                  {activeAthlete.achievementsCount}
                </div>
              </div>
              <div className="p-4 rounded-2xl border border-[#DCE3DC] dark:border-[#293332] bg-white dark:bg-[#151D1E]">
                <div className="text-xs text-[#4D5954] dark:text-[#9BA5A1]">Events Joined</div>
                <div className="font-mono-tabular text-2xl font-bold text-[#111615] dark:text-[#F5F7F4] mt-1">
                  {activeAthlete.eventsParticipated}
                </div>
              </div>
              <div className="p-4 rounded-2xl border border-[#DCE3DC] dark:border-[#293332] bg-white dark:bg-[#151D1E]">
                <div className="text-xs text-[#4D5954] dark:text-[#9BA5A1]">Performance Growth</div>
                <div className="font-mono-tabular text-2xl font-bold text-[#4A6B00] dark:text-[#C6FF32] mt-1">
                  {activeAthlete.performanceGrowth}
                </div>
              </div>
              <div className="p-4 rounded-2xl border border-[#DCE3DC] dark:border-[#293332] bg-white dark:bg-[#151D1E]">
                <div className="text-xs text-[#4D5954] dark:text-[#9BA5A1]">Certificates Vault</div>
                <div className="font-mono-tabular text-2xl font-bold text-[#111615] dark:text-[#F5F7F4] mt-1">
                  {activeAthlete.certificatesCount}
                </div>
              </div>
            </div>

            {/* Scout Contact Requests Consent Box */}
            {incomingRequests.length > 0 && (
              <div className="rounded-2xl border border-[#4A6B00]/50 dark:border-[#C6FF32]/50 bg-white dark:bg-[#151D1E] p-5 space-y-3">
                <div className="flex items-center gap-2 text-sm font-bold text-[#111615] dark:text-[#F5F7F4]">
                  <Inbox className="w-4 h-4 text-[#4A6B00] dark:text-[#C6FF32]" />
                  <span>Scout Contact &amp; Trial Requests ({incomingRequests.length})</span>
                </div>
                {incomingRequests.map((req) => (
                  <div
                    key={req.id}
                    className="p-4 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="text-sm font-bold text-[#111615] dark:text-[#F5F7F4]">
                          {req.scoutName}{' '}
                          <span className="text-xs font-normal text-[#4D5954] dark:text-[#9BA5A1]">
                            · {req.scoutOrganisation || 'Verified Scout'} · {req.purpose}
                          </span>
                        </div>
                        <p className="text-xs text-[#4D5954] dark:text-[#D4DCD8] mt-1">
                          {req.message}
                        </p>
                      </div>
                      <span className="font-mono-tabular text-xs font-bold text-[#4A6B00] dark:text-[#C6FF32]">
                        {req.status}
                      </span>
                    </div>

                    {req.status === 'PENDING_ATHLETE_CONSENT' && (
                      <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#DCE3DC] dark:border-[#293332]">
                        {activeAthlete.isMinor && (
                          <input
                            type="text"
                            value={requestGuardianDraft[req.id] ?? guardianName}
                            onChange={(e) =>
                              setRequestGuardianDraft((prev) => ({
                                ...prev,
                                [req.id]: e.target.value,
                              }))
                            }
                            placeholder="Parent / Guardian Full Name (Required for Minor Consent)"
                            className="flex-1 min-w-[220px] px-3 py-1.5 rounded-lg border border-[#DCE3DC] dark:border-[#293332] bg-white dark:bg-[#151D1E] text-xs"
                          />
                        )}
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              onRespondContactRequest(
                                req,
                                'ACCEPTED',
                                requestGuardianDraft[req.id] ?? guardianName
                              )
                            }
                            className="px-3 py-1.5 rounded-lg bg-[#C6FF32] text-[#080C0D] text-xs font-bold inline-flex items-center gap-1"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Accept Contact
                          </button>
                          <button
                            type="button"
                            onClick={() => onRespondContactRequest(req, 'REJECTED')}
                            className="px-3 py-1.5 rounded-lg border border-[#DCE3DC] dark:border-[#293332] text-xs font-semibold"
                          >
                            Decline
                          </button>
                          <button
                            type="button"
                            onClick={() => onRespondContactRequest(req, 'BLOCKED')}
                            className="px-3 py-1.5 rounded-lg border border-red-500/40 text-red-500 text-xs font-semibold"
                          >
                            Block Scout
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}

            {/* Performance Chart Preview + Upcoming Events */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div className="rounded-2xl border border-[#DCE3DC] dark:border-[#293332] bg-white dark:bg-[#151D1E] p-5">
                <div className="flex items-center justify-between mb-2">
                  <h3 className="text-sm font-bold text-[#111615] dark:text-[#F5F7F4]">
                    Performance Trend ({activeAthlete.personalBest})
                  </h3>
                  <button
                    type="button"
                    onClick={() => setTab('performance')}
                    className="text-xs font-semibold text-[#4A6B00] dark:text-[#C6FF32] hover:underline"
                  >
                    Log Split
                  </button>
                </div>
                <PerformanceSvgChart points={activeAthlete.performanceHistory} />
              </div>

              <div className="rounded-2xl border border-[#DCE3DC] dark:border-[#293332] bg-white dark:bg-[#151D1E] p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-[#111615] dark:text-[#F5F7F4]">
                    Recommended &amp; Saved Events
                  </h3>
                  <button
                    type="button"
                    onClick={() => onNavigate('events')}
                    className="text-xs font-semibold text-[#4A6B00] dark:text-[#C6FF32] hover:underline"
                  >
                    Browse Events
                  </button>
                </div>
                {events.filter((e) => e.moderationStatus === 'APPROVED' && e.isPublished !== false).length === 0 ? (
                  <div className="p-5 text-center rounded-xl border border-dashed border-[#DCE3DC] dark:border-[#293332] text-xs text-[#4D5954] dark:text-[#9BA5A1]">
                    No events available right now. Stay tuned for upcoming competitions!
                  </div>
                ) : (
                  events
                    .filter((e) => e.moderationStatus === 'APPROVED' && e.isPublished !== false)
                    .slice(0, 3)
                    .map((evt) => (
                      <div
                        key={evt.id}
                        className="p-3 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <div className="text-[11px] font-semibold text-[#4A6B00] dark:text-[#C6FF32]">
                            {evt.sport} · {evt.level}
                          </div>
                          <button
                            type="button"
                            onClick={() => onInspectEvent(evt)}
                            className="text-left text-sm font-bold text-[#111615] dark:text-[#F5F7F4] truncate block w-full hover:underline"
                          >
                            {evt.title}
                          </button>
                          <div className="text-xs text-[#4D5954] dark:text-[#9BA5A1] truncate">
                            {evt.dateRange} · {evt.state}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => onApplyEvent(evt)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap shrink-0 ${
                            evt.registered
                              ? 'border border-[#4A6B00] dark:border-[#C6FF32] text-[#4A6B00] dark:text-[#C6FF32]'
                              : 'bg-[#C6FF32] hover:bg-[#A7D927] text-[#080C0D]'
                          }`}
                        >
                          {evt.registered ? 'Registered' : 'Apply'}
                        </button>
                      </div>
                    ))
                )}
              </div>
            </div>
          </>
        )}

        {tab === 'profile' && (
          <div className="space-y-6">
            {/* Digital Athlete Identity Card */}
            <div className="rounded-2xl border border-[#4A6B00]/50 dark:border-[#C6FF32]/50 bg-[#101719] text-[#F5F7F4] p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
              <div className="flex items-center gap-4">
                <div className="relative">
                  <UserAvatar
                    src={photoDraft !== undefined ? photoDraft : activeAthlete.avatarUrl}
                    name={session.displayName}
                    className="w-20 h-20 rounded-2xl border border-[#C6FF32]/40 shrink-0"
                    textClassName="text-xl"
                  />
                  <label
                    title="Upload or change profile picture"
                    className="absolute -bottom-2 -right-2 p-1.5 rounded-lg bg-[#C6FF32] text-[#080C0D] cursor-pointer shadow-lg"
                  >
                    <Camera className="w-3.5 h-3.5" />
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handlePhotoUpload}
                      className="hidden"
                    />
                  </label>
                  {(photoDraft || activeAthlete.avatarUrl) && (
                    <button
                      type="button"
                      onClick={() => setPhotoDraft('')}
                      className="absolute -top-2 -right-2 px-1.5 py-0.5 rounded-md bg-[#151D1E] border border-[#293332] text-[10px] font-bold text-red-400 hover:text-red-300"
                    >
                      Remove
                    </button>
                  )}
                </div>
                <div>
                  <div className="text-[11px] font-mono-tabular tracking-widest text-[#C6FF32]">
                    KHELVEXA DIGITAL ATHLETE ID · KXA-{session.uid.slice(0, 8).toUpperCase()}
                  </div>
                  <h2 className="text-2xl font-bold mt-0.5">{session.displayName}</h2>
                  <div className="flex items-center gap-2 text-xs text-[#9BA5A1] mt-1">
                    <SportIcon sport={activeAthlete.sport} className="w-3.5 h-3.5 text-[#C6FF32]" />
                    <span>
                      {activeAthlete.discipline} · {activeAthlete.age} yrs ({activeAthlete.ageGroup})
                      {activeAthlete.gender ? ` · ${activeAthlete.gender}` : ''} · {activeAthlete.city},{' '}
                      {activeAthlete.state}
                    </span>
                  </div>
                </div>
              </div>
              <div className="text-left sm:text-right font-mono-tabular">
                <div className="text-[11px] text-[#9BA5A1]">Verified Personal Best</div>
                <div className="text-2xl font-bold text-[#C6FF32]">{activeAthlete.personalBest}</div>
                <div className="text-[11px] text-[#9BA5A1] mt-0.5">
                  {activeAthlete.achievementsCount} medals · {activeAthlete.certificatesCount} certs
                </div>
              </div>
            </div>

            {/* Verified Account & Contact Status Summary */}
            <div className="rounded-2xl border border-[#DCE3DC] dark:border-[#293332] bg-white dark:bg-[#151D1E] p-4 grid sm:grid-cols-3 gap-3 text-xs">
              <div className="p-3 rounded-xl bg-[#F6F8F5] dark:bg-[#101719] border border-[#DCE3DC] dark:border-[#293332]">
                <div className="text-[11px] text-[#4D5954] dark:text-[#9BA5A1]">Mobile Number</div>
                <div className="font-mono-tabular font-bold text-[#111615] dark:text-[#F5F7F4] mt-0.5">
                  {session.phone || 'Not provided'}
                </div>
                <div className="text-[11px] font-semibold text-amber-600 dark:text-amber-300 mt-1">
                  Mobile Number – Not Verified
                </div>
              </div>
              <div className="p-3 rounded-xl bg-[#F6F8F5] dark:bg-[#101719] border border-[#DCE3DC] dark:border-[#293332]">
                <div className="text-[11px] text-[#4D5954] dark:text-[#9BA5A1]">Email Account</div>
                <div className="font-semibold text-[#111615] dark:text-[#F5F7F4] mt-0.5 truncate">
                  {session.email || activeAthlete.email || 'Not provided'}
                </div>
                <div
                  className={`text-[11px] font-semibold mt-1 ${
                    session.emailVerified
                      ? 'text-[#4A6B00] dark:text-[#C6FF32]'
                      : 'text-amber-600 dark:text-amber-300'
                  }`}
                >
                  {session.emailVerified ? 'Verified via Firebase' : 'Email Pending Verification'}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-[#F6F8F5] dark:bg-[#101719] border border-[#DCE3DC] dark:border-[#293332]">
                <div className="text-[11px] text-[#4D5954] dark:text-[#9BA5A1]">Authentication &amp; Age</div>
                <div className="font-semibold text-[#111615] dark:text-[#F5F7F4] mt-0.5">
                  {session.authMethod === 'google'
                    ? 'Google Sign-In'
                    : session.authMethod === 'email_password'
                      ? 'Email & Password'
                      : 'Firebase Account'}
                </div>
                <div className="text-[11px] text-[#4D5954] dark:text-[#9BA5A1] mt-1">
                  Calculated Age: {activeAthlete.age} yrs ({activeAthlete.ageGroup})
                </div>
              </div>
            </div>
            {photoError && <p className="text-xs text-red-500 font-medium">{photoError}</p>}

            <form
              onSubmit={handleProfileSave}
              className="rounded-2xl border border-[#DCE3DC] dark:border-[#293332] bg-white dark:bg-[#151D1E] p-6 space-y-4"
            >
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#111615] dark:text-[#F5F7F4] mb-1">
                    Primary Athletics Discipline
                  </label>
                  <select
                    value={sportDraft}
                    onChange={(e) => setSportDraft(e.target.value as SupportedSport)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] text-sm"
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
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#111615] dark:text-[#F5F7F4] mb-1">
                    Sports Discipline / Playing Position
                  </label>
                  <input
                    type="text"
                    value={playingPositionDraft}
                    onChange={(e) => setPlayingPositionDraft(e.target.value)}
                    placeholder="e.g. Anchor Leg Sprinter, Track Finalist"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#111615] dark:text-[#F5F7F4] mb-1">
                    Gender
                  </label>
                  <select
                    value={genderDraft}
                    onChange={(e) => setGenderDraft(e.target.value as AthleteGender)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] text-sm"
                  >
                    <option value="Male">Male</option>
                    <option value="Female">Female</option>
                    <option value="Prefer not to say">Prefer not to say</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#111615] dark:text-[#F5F7F4] mb-1">
                    Date of Birth (
                    {dobDraft && computeAgeAndGroup(dobDraft).valid
                      ? `${computeAgeAndGroup(dobDraft).age} yrs · ${computeAgeAndGroup(dobDraft).ageGroup}`
                      : 'Ages 5–95'}
                    )
                  </label>
                  <input
                    type="date"
                    value={dobDraft}
                    onChange={(e) => setDobDraft(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#111615] dark:text-[#F5F7F4] mb-1">
                    Personal Best Mark
                  </label>
                  <input
                    type="text"
                    value={pbDraft}
                    onChange={(e) => setPbDraft(e.target.value)}
                    placeholder="e.g. 51.18 s / 7.82 m"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] text-sm font-mono-tabular"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#111615] dark:text-[#F5F7F4] mb-1">
                    City
                  </label>
                  <input
                    type="text"
                    value={cityDraft}
                    onChange={(e) => setCityDraft(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#111615] dark:text-[#F5F7F4] mb-1">
                    State
                  </label>
                  <input
                    type="text"
                    value={stateDraft}
                    onChange={(e) => setStateDraft(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#111615] dark:text-[#F5F7F4] mb-1">
                    Club / Academy (Optional)
                  </label>
                  <input
                    type="text"
                    value={clubDraft}
                    onChange={(e) => setClubDraft(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#111615] dark:text-[#F5F7F4] mb-1">
                    Trial Availability
                  </label>
                  <select
                    value={availDraft}
                    onChange={(e) =>
                      setAvailDraft(e.target.value as AthleteProfile['availability'])
                    }
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] text-sm"
                  >
                    <option value="Open for Trials">Open for Trials</option>
                    <option value="In Season">In Season</option>
                    <option value="National Camp">National Camp</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#111615] dark:text-[#F5F7F4] mb-1">
                  Athlete Bio &amp; Competitive Focus
                </label>
                <textarea
                  rows={3}
                  value={bioDraft}
                  onChange={(e) => setBioDraft(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] text-sm"
                />
              </div>

              {activeAthlete.isMinor && (
                <div className="p-4 rounded-xl border border-amber-500/40 bg-amber-500/10 space-y-3">
                  <div className="text-xs font-bold text-[#111615] dark:text-[#F5F7F4] flex items-center gap-1.5">
                    <ShieldAlert className="w-4 h-4 text-amber-500" />
                    Parent / Guardian Safeguard Details (Required for Athletes Under 18)
                  </div>
                  <div className="grid sm:grid-cols-2 gap-3">
                    <input
                      type="text"
                      value={guardianName}
                      onChange={(e) => setGuardianName(e.target.value)}
                      placeholder="Parent / Guardian Full Name"
                      className="px-3 py-2 rounded-lg border border-[#DCE3DC] dark:border-[#293332] bg-white dark:bg-[#151D1E] text-xs"
                    />
                    <input
                      type="text"
                      value={guardianContact}
                      onChange={(e) => setGuardianContact(e.target.value)}
                      placeholder="Guardian Phone / Email"
                      className="px-3 py-2 rounded-lg border border-[#DCE3DC] dark:border-[#293332] bg-white dark:bg-[#151D1E] text-xs"
                    />
                  </div>
                  <label className="flex items-center gap-2 text-xs text-[#111615] dark:text-[#F5F7F4]">
                    <input
                      type="checkbox"
                      checked={guardianConsent}
                      onChange={(e) => setGuardianConsent(e.target.checked)}
                      className="accent-[#C6FF32]"
                    />
                    Guardian consents to verified scout evaluation &amp; trial invitations
                  </label>
                </div>
              )}

              {profileError && (
                <p className="text-xs font-semibold text-red-500">{profileError}</p>
              )}
              {profileSavedMsg && (
                <p className="text-xs font-semibold text-[#4A6B00] dark:text-[#C6FF32]">
                  {profileSavedMsg}
                </p>
              )}

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={savingProfile}
                  className="px-5 py-2.5 rounded-lg bg-[#C6FF32] hover:bg-[#A7D927] text-[#080C0D] text-xs font-bold"
                >
                  {savingProfile ? 'Saving...' : 'Save Digital Identity'}
                </button>
              </div>
            </form>
          </div>
        )}

        {tab === 'achievements' && (
          <div className="space-y-5">
            <form
              onSubmit={handleAchSubmit}
              className="rounded-2xl border border-[#DCE3DC] dark:border-[#293332] bg-white dark:bg-[#151D1E] p-6 space-y-4"
            >
              <div className="text-sm font-bold text-[#111615] dark:text-[#F5F7F4]">
                Add Achievement &amp; Generate Verified Certificate Code
              </div>
              <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <input
                  type="text"
                  required
                  value={achTitle}
                  onChange={(e) => setAchTitle(e.target.value)}
                  placeholder="Championship / Meet Name"
                  className="px-3 py-2 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] text-xs"
                />
                <select
                  value={achLevel}
                  onChange={(e) => setAchLevel(e.target.value as Achievement['level'])}
                  className="px-3 py-2 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] text-xs"
                >
                  <option value="District">District</option>
                  <option value="State">State</option>
                  <option value="National">National</option>
                  <option value="International">International</option>
                </select>
                <select
                  value={achMedal}
                  onChange={(e) => setAchMedal(e.target.value as Achievement['medal'])}
                  className="px-3 py-2 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] text-xs"
                >
                  <option value="Gold">Gold</option>
                  <option value="Silver">Silver</option>
                  <option value="Bronze">Bronze</option>
                  <option value="Finalist">Finalist</option>
                  <option value="MVP">MVP</option>
                </select>
                <input
                  type="text"
                  required
                  value={achVenue}
                  onChange={(e) => setAchVenue(e.target.value)}
                  placeholder="Stadium & City"
                  className="px-3 py-2 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] text-xs"
                />
              </div>
              <input
                type="text"
                value={achCertRef}
                onChange={(e) => setAchCertRef(e.target.value)}
                placeholder="Supporting Certificate Reference / Result Sheet URL or File Name (Optional)"
                className="w-full px-3 py-2 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] text-xs"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#C6FF32] hover:bg-[#A7D927] text-[#080C0D] text-xs font-bold"
              >
                <Plus className="w-3.5 h-3.5" />
                Submit to Certificates Vault
              </button>
            </form>

            <div className="space-y-3">
              {activeAthlete.achievements.map((ach) => (
                <div
                  key={ach.id}
                  className="p-4 rounded-2xl border border-[#DCE3DC] dark:border-[#293332] bg-white dark:bg-[#151D1E] flex flex-wrap items-center justify-between gap-4"
                >
                  <div>
                    <div className="text-sm font-bold text-[#111615] dark:text-[#F5F7F4]">
                      {ach.title}
                    </div>
                    <div className="text-xs text-[#4D5954] dark:text-[#9BA5A1] mt-0.5">
                      {ach.level} · {ach.medal} · {ach.venue} · {ach.date}
                    </div>
                    {ach.certificateAttachmentRef && (
                      <div className="text-[11px] font-mono-tabular text-[#4A6B00] dark:text-[#C6FF32] mt-1">
                        Supporting Doc: {ach.certificateAttachmentRef}
                      </div>
                    )}
                  </div>
                  <div className="text-right">
                    <div className="text-xs font-semibold text-[#4A6B00] dark:text-[#C6FF32]">
                      {ach.verification} ({ach.aiConfidence}%)
                    </div>
                    <div className="font-mono-tabular text-[11px] text-[#4D5954] dark:text-[#9BA5A1]">
                      {ach.certificateCode}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {tab === 'competitions' && (
          <div className="space-y-5">
            <form
              onSubmit={handleCompSubmit}
              className="rounded-2xl border border-[#DCE3DC] dark:border-[#293332] bg-white dark:bg-[#151D1E] p-6 space-y-4"
            >
              <div className="text-sm font-bold text-[#111615] dark:text-[#F5F7F4]">
                Record Athletics Competition Participation
              </div>
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
                <input
                  type="text"
                  required
                  value={compName}
                  onChange={(e) => setCompName(e.target.value)}
                  placeholder="Meet / Competition Name *"
                  className="px-3 py-2 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] text-xs"
                />
                <select
                  value={compDiscipline}
                  onChange={(e) => setCompDiscipline(e.target.value as SupportedSport)}
                  className="px-3 py-2 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] text-xs"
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
                <input
                  type="text"
                  required
                  value={compVenue}
                  onChange={(e) => setCompVenue(e.target.value)}
                  placeholder="Stadium & City *"
                  className="px-3 py-2 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] text-xs"
                />
                <input
                  type="text"
                  value={compDate}
                  onChange={(e) => setCompDate(e.target.value)}
                  placeholder="Date (e.g. Mar 2026)"
                  className="px-3 py-2 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] text-xs"
                />
                <input
                  type="text"
                  required
                  value={compResult}
                  onChange={(e) => setCompResult(e.target.value)}
                  placeholder="Official Mark / Time (e.g. 51.18 s) *"
                  className="px-3 py-2 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] text-xs font-mono-tabular"
                />
                <input
                  type="text"
                  value={compStanding}
                  onChange={(e) => setCompStanding(e.target.value)}
                  placeholder="Standing (e.g. 1st Place / Finalist)"
                  className="px-3 py-2 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] text-xs"
                />
              </div>
              <button
                type="submit"
                disabled={savingComp}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#C6FF32] hover:bg-[#A7D927] text-[#080C0D] text-xs font-bold"
              >
                <Plus className="w-3.5 h-3.5" />
                {savingComp ? 'Saving...' : 'Save Competition Entry'}
              </button>
            </form>

            <div className="space-y-3">
              {(activeAthlete.competitionHistory ?? []).length === 0 ? (
                <div className="p-8 text-center rounded-2xl border border-dashed border-[#DCE3DC] dark:border-[#293332] text-xs text-[#4D5954] dark:text-[#9BA5A1]">
                  No competition entries logged yet.
                </div>
              ) : (
                (activeAthlete.competitionHistory ?? []).map((comp) => (
                  <div
                    key={comp.id}
                    className="p-4 rounded-2xl border border-[#DCE3DC] dark:border-[#293332] bg-white dark:bg-[#151D1E] flex flex-wrap items-center justify-between gap-4"
                  >
                    <div>
                      <div className="text-sm font-bold text-[#111615] dark:text-[#F5F7F4]">
                        {comp.competitionName}
                      </div>
                      <div className="text-xs text-[#4D5954] dark:text-[#9BA5A1] mt-0.5">
                        {comp.discipline} · {comp.venue} · {comp.date}
                      </div>
                    </div>
                    <div className="text-right font-mono-tabular">
                      <div className="text-sm font-bold text-[#4A6B00] dark:text-[#C6FF32]">
                        {comp.result}
                      </div>
                      <div className="text-[11px] text-[#4D5954] dark:text-[#9BA5A1]">
                        {comp.standing}
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {tab === 'performance' && (
          <div className="space-y-5">
            <div className="rounded-2xl border border-[#DCE3DC] dark:border-[#293332] bg-white dark:bg-[#151D1E] p-6">
              <h2 className="text-sm font-bold text-[#111615] dark:text-[#F5F7F4] mb-3">
                Season Progression Chart · {activeAthlete.discipline}
              </h2>
              <PerformanceSvgChart points={activeAthlete.performanceHistory} />
            </div>

            <form
              onSubmit={handlePerfSubmit}
              className="rounded-2xl border border-[#DCE3DC] dark:border-[#293332] bg-white dark:bg-[#151D1E] p-6 space-y-4"
            >
              <div className="text-sm font-bold text-[#111615] dark:text-[#F5F7F4]">
                Log New Performance Split / Benchmark
              </div>
              <div className="grid sm:grid-cols-3 gap-3">
                <input
                  type="text"
                  value={perfLabel}
                  onChange={(e) => setPerfLabel(e.target.value)}
                  placeholder="Month / Split Label"
                  className="px-3 py-2 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] text-xs"
                />
                <input
                  type="number"
                  step="0.01"
                  value={perfValue}
                  onChange={(e) => setPerfValue(e.target.value)}
                  placeholder="Value"
                  className="px-3 py-2 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] text-xs font-mono-tabular"
                />
                <input
                  type="text"
                  value={perfNote}
                  onChange={(e) => setPerfNote(e.target.value)}
                  placeholder="Trial / Meet Note"
                  className="px-3 py-2 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] text-xs"
                />
              </div>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#C6FF32] hover:bg-[#A7D927] text-[#080C0D] text-xs font-bold"
              >
                <TrendingUp className="w-3.5 h-3.5" />
                Log Performance Point
              </button>
            </form>

            <div className="rounded-2xl border border-[#DCE3DC] dark:border-[#293332] bg-white dark:bg-[#151D1E] p-6 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#DCE3DC] dark:border-[#293332] text-[#4D5954] dark:text-[#9BA5A1]">
                    <th className="py-2 pr-4">Period</th>
                    <th className="py-2 pr-4">Date</th>
                    <th className="py-2 pr-4">Event / Session</th>
                    <th className="py-2 text-right">Recorded Result</th>
                  </tr>
                </thead>
                <tbody>
                  {activeAthlete.performanceHistory.map((pt) => (
                    <tr
                      key={pt.id}
                      className="border-b last:border-b-0 border-[#DCE3DC] dark:border-[#293332]"
                    >
                      <td className="py-2.5 pr-4 font-semibold text-[#111615] dark:text-[#F5F7F4]">
                        {pt.label}
                      </td>
                      <td className="py-2.5 pr-4 text-[#4D5954] dark:text-[#9BA5A1]">{pt.date}</td>
                      <td className="py-2.5 pr-4 text-[#4D5954] dark:text-[#9BA5A1]">
                        {pt.eventNote}
                      </td>
                      <td className="py-2.5 text-right font-mono-tabular font-bold text-[#4A6B00] dark:text-[#C6FF32]">
                        {pt.value} {pt.unit}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {tab === 'training' && (
          <div className="space-y-5">
            <form
              onSubmit={handleTrainingSubmit}
              className="rounded-2xl border border-[#DCE3DC] dark:border-[#293332] bg-white dark:bg-[#151D1E] p-6 space-y-4"
            >
              <div className="text-sm font-bold text-[#111615] dark:text-[#F5F7F4]">
                Log Training Session
              </div>
              <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <input
                  type="text"
                  required
                  value={trnTitle}
                  onChange={(e) => setTrnTitle(e.target.value)}
                  placeholder="Session Title (e.g. 6x200m Tempo)"
                  className="px-3 py-2 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] text-xs"
                />
                <input
                  type="text"
                  required
                  value={trnFocus}
                  onChange={(e) => setTrnFocus(e.target.value)}
                  placeholder="Technical Focus Area"
                  className="px-3 py-2 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] text-xs"
                />
                <input
                  type="number"
                  min={10}
                  max={600}
                  value={trnDuration}
                  onChange={(e) => setTrnDuration(e.target.value)}
                  placeholder="Duration (min)"
                  className="px-3 py-2 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] text-xs font-mono-tabular"
                />
                <select
                  value={trnIntensity}
                  onChange={(e) => setTrnIntensity(e.target.value as TrainingSessionLog['intensity'])}
                  className="px-3 py-2 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] text-xs"
                >
                  <option value="Recovery">Recovery</option>
                  <option value="Moderate">Moderate</option>
                  <option value="High">High</option>
                  <option value="Peak Trial">Peak Trial</option>
                </select>
              </div>
              <input
                type="text"
                value={trnNotes}
                onChange={(e) => setTrnNotes(e.target.value)}
                placeholder="Coach feedback, split times, or recovery notes (Optional)"
                className="w-full px-3 py-2 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] text-xs"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#C6FF32] hover:bg-[#A7D927] text-[#080C0D] text-xs font-bold"
              >
                <Plus className="w-3.5 h-3.5" />
                Save Training Log
              </button>
            </form>

            <div className="space-y-3">
              {activeAthlete.trainingLogs.length === 0 ? (
                <div className="p-8 text-center rounded-2xl border border-dashed border-[#DCE3DC] dark:border-[#293332] text-xs text-[#4D5954] dark:text-[#9BA5A1]">
                  No training sessions logged yet.
                </div>
              ) : (
                activeAthlete.trainingLogs.map((log) => (
                  <div
                    key={log.id}
                    className="p-4 rounded-2xl border border-[#DCE3DC] dark:border-[#293332] bg-white dark:bg-[#151D1E] flex flex-wrap items-start justify-between gap-4"
                  >
                    <div>
                      <div className="text-sm font-bold text-[#111615] dark:text-[#F5F7F4]">
                        {log.sessionTitle}
                      </div>
                      <div className="text-xs text-[#4D5954] dark:text-[#9BA5A1] mt-0.5">
                        {log.focusArea} · {log.date}
                      </div>
                      {log.notes && (
                        <p className="text-xs text-[#111615] dark:text-[#D4DCD8] mt-1.5">
                          {log.notes}
                        </p>
                      )}
                    </div>
                    <div className="text-right font-mono-tabular">
                      <div className="text-xs font-bold text-[#4A6B00] dark:text-[#C6FF32]">
                        {log.durationMinutes} min
                      </div>
                      <div className="text-[11px] text-[#4D5954] dark:text-[#9BA5A1]">
                        {log.intensity}
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {tab === 'videos' && (
          <div className="space-y-5">
            <form
              onSubmit={handleVideoSubmit}
              className="rounded-2xl border border-[#DCE3DC] dark:border-[#293332] bg-white dark:bg-[#151D1E] p-6 space-y-4"
            >
              <div className="text-sm font-bold text-[#111615] dark:text-[#F5F7F4]">
                Add Athletics Performance &amp; Trial Video
              </div>
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
                <input
                  type="text"
                  required
                  value={vidTitle}
                  onChange={(e) => setVidTitle(e.target.value)}
                  placeholder="Video Title (e.g. 400m Electronic Time Trial) *"
                  className="px-3 py-2 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] text-xs"
                />
                <select
                  value={vidDiscipline}
                  onChange={(e) => setVidDiscipline(e.target.value as SupportedSport)}
                  className="px-3 py-2 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] text-xs"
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
                <input
                  type="url"
                  required
                  value={vidUrl}
                  onChange={(e) => setVidUrl(e.target.value)}
                  placeholder="Video URL (https://...) *"
                  className="px-3 py-2 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] text-xs"
                />
              </div>
              <input
                type="text"
                value={vidNotes}
                onChange={(e) => setVidNotes(e.target.value)}
                placeholder="Camera angle, split notes, or wind reading (Optional)"
                className="w-full px-3 py-2 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] text-xs"
              />
              {vidError && <p className="text-xs text-red-500 font-medium">{vidError}</p>}
              <button
                type="submit"
                disabled={savingVid}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#C6FF32] hover:bg-[#A7D927] text-[#080C0D] text-xs font-bold"
              >
                <Plus className="w-3.5 h-3.5" />
                {savingVid ? 'Saving...' : 'Add Performance Video'}
              </button>
            </form>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {(activeAthlete.performanceVideos ?? []).length === 0 ? (
                <div className="md:col-span-2 p-8 text-center rounded-2xl border border-dashed border-[#DCE3DC] dark:border-[#293332] text-xs text-[#4D5954] dark:text-[#9BA5A1]">
                  No performance videos attached yet. Verified scouts can inspect video clips directly
                  from your Digital Athlete ID.
                </div>
              ) : (
                (activeAthlete.performanceVideos ?? []).map((vid) => (
                  <div
                    key={vid.id}
                    className="p-4 rounded-2xl border border-[#DCE3DC] dark:border-[#293332] bg-white dark:bg-[#151D1E] space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-sm font-bold text-[#111615] dark:text-[#F5F7F4]">
                          {vid.title}
                        </div>
                        <div className="text-[11px] text-[#4D5954] dark:text-[#9BA5A1]">
                          {vid.discipline} · {vid.recordedAt}
                        </div>
                      </div>
                      <a
                        href={vid.videoUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#DCE3DC] dark:border-[#293332] text-[11px] font-semibold text-[#4A6B00] dark:text-[#C6FF32]"
                      >
                        <ExternalLink className="w-3 h-3" />
                        Watch
                      </a>
                    </div>
                    {/\.(mp4|webm|ogg)(\?.*)?$/i.test(vid.videoUrl) && (
                      <video
                        controls
                        preload="metadata"
                        src={vid.videoUrl}
                        className="w-full h-40 rounded-xl bg-black object-cover"
                      />
                    )}
                    {vid.notes && (
                      <p className="text-xs text-[#4D5954] dark:text-[#9BA5A1]">{vid.notes}</p>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {tab === 'events' && (
          <div className="space-y-6">
            <div className="rounded-2xl border border-[#DCE3DC] dark:border-[#293332] bg-white dark:bg-[#151D1E] p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-bold text-[#111615] dark:text-[#F5F7F4]">
                  Event Participation ({registeredEvents.length})
                </h2>
                <button
                  type="button"
                  onClick={() => onNavigate('events')}
                  className="text-xs font-semibold text-[#4A6B00] dark:text-[#C6FF32] hover:underline"
                >
                  Browse All Events
                </button>
              </div>
              {registeredEvents.length === 0 ? (
                <div className="p-6 text-center rounded-xl border border-dashed border-[#DCE3DC] dark:border-[#293332] text-xs text-[#4D5954] dark:text-[#9BA5A1]">
                  You have not registered for an upcoming event yet.
                </div>
              ) : (
                <div className="space-y-3">
                  {registeredEvents.map((evt) => (
                    <div
                      key={evt.id}
                      className="p-4 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] flex items-center justify-between gap-3"
                    >
                      <div>
                        <button
                          type="button"
                          onClick={() => onInspectEvent(evt)}
                          className="text-sm font-bold text-[#111615] dark:text-[#F5F7F4] hover:underline text-left"
                        >
                          {evt.title}
                        </button>
                        <div className="text-xs text-[#4D5954] dark:text-[#9BA5A1]">
                          {evt.sport} · {evt.dateRange} · {evt.location}
                        </div>
                      </div>
                      <span className="text-xs font-bold text-[#4A6B00] dark:text-[#C6FF32]">
                        Confirmed
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-2xl border border-[#DCE3DC] dark:border-[#293332] bg-white dark:bg-[#151D1E] p-6 space-y-4">
              <h2 className="text-lg font-bold text-[#111615] dark:text-[#F5F7F4]">
                Saved Events ({savedEvents.length})
              </h2>
              {savedEvents.length === 0 ? (
                <div className="p-6 text-center rounded-xl border border-dashed border-[#DCE3DC] dark:border-[#293332] text-xs text-[#4D5954] dark:text-[#9BA5A1]">
                  Save upcoming competitions and trials from the Events page to track registration deadlines here.
                </div>
              ) : (
                <div className="space-y-3">
                  {savedEvents.map((evt) => (
                    <div
                      key={evt.id}
                      className="p-4 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] flex flex-wrap items-center justify-between gap-3"
                    >
                      <div>
                        <div className="text-sm font-bold text-[#111615] dark:text-[#F5F7F4]">
                          {evt.title}
                        </div>
                        <div className="text-xs text-[#4D5954] dark:text-[#9BA5A1]">
                          Deadline: {evt.registrationDeadline || 'Open'} · {evt.location}
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onToggleSaveEvent(evt.id)}
                          className="p-2 rounded-lg border border-[#DCE3DC] dark:border-[#293332] text-[#4A6B00] dark:text-[#C6FF32]"
                        >
                          <Bookmark className="w-3.5 h-3.5 fill-current" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onApplyEvent(evt)}
                          className="px-3.5 py-1.5 rounded-lg bg-[#C6FF32] text-[#080C0D] text-xs font-bold"
                        >
                          {evt.registered ? 'Registered' : 'Apply Now'}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {tab === 'community' && (
          <CommunityView
            embedded
            posts={posts}
            activeAthlete={activeAthlete}
            events={events}
            session={session}
            blockedUids={blockedUids}
            onRequireAuth={() => {}}
            onAddPost={onAddPost}
            onEditPost={onEditPost}
            onDeletePost={onDeletePost}
            onToggleLike={onToggleLike}
            onSharePost={onSharePost}
            onToggleBookmark={onToggleBookmark}
            onAddComment={onAddComment}
            onReportTarget={onReportTarget}
          />
        )}

        {tab === 'notifications' && (
          <div className="rounded-2xl border border-[#DCE3DC] dark:border-[#293332] bg-white dark:bg-[#151D1E] p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-[#111615] dark:text-[#F5F7F4]">
                Notifications &amp; Alerts
              </h2>
              <button
                type="button"
                onClick={onMarkAllNotificationsRead}
                className="text-xs font-semibold text-[#4A6B00] dark:text-[#C6FF32] hover:underline"
              >
                Mark all read
              </button>
            </div>
            <div className="space-y-3">
              {notifications.map((n) => (
                <button
                  key={n.id}
                  type="button"
                  onClick={() => onMarkNotificationRead(n.id)}
                  className={`w-full text-left p-4 rounded-xl border transition-colors ${
                    n.read
                      ? 'border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719]'
                      : 'border-[#4A6B00] dark:border-[#C6FF32] bg-white dark:bg-[#151D1E]'
                  }`}
                >
                  <div className="flex items-center justify-between text-xs font-bold text-[#111615] dark:text-[#F5F7F4]">
                    <span>{n.title}</span>
                    <span className="font-normal text-[#4D5954] dark:text-[#9BA5A1]">
                      {n.timeAgo}
                    </span>
                  </div>
                  <p className="text-xs text-[#4D5954] dark:text-[#9BA5A1] mt-1">
                    {n.description}
                  </p>
                </button>
              ))}
            </div>
          </div>
        )}

        {tab === 'settings' && (
          <SettingsWorkspace
            session={session}
            settings={settings}
            onUpdateSettings={onUpdateSettings}
            onSetTheme={onSetTheme}
            onClearLocalCache={onClearLocalCache}
            onExportUserData={onExportUserData}
            onSessionUpdated={onSessionUpdated}
            onSyncAthletePrivacy={async (tier) => {
              setPrivacyDraft(tier);
              await onUpdateProfile({
                club: clubDraft,
                availability: availDraft,
                bio: bioDraft,
                privacyTier: tier,
                photoUrl: photoDraft,
                guardianName: guardianName || undefined,
                guardianContact: guardianContact || undefined,
                guardianConsentGiven: guardianConsent,
              });
            }}
          />
        )}
      </div>
    </div>
  );
}
