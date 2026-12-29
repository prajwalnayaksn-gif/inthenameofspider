import React, { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import { onAuthStateChanged } from 'firebase/auth';
import { CheckCircle2 } from 'lucide-react';
import {
  clearKhelvexaLocalCache,
  KhelvexaAppState,
  loadKhelvexaState,
  saveKhelvexaState,
} from './services/khelvexaRepository';
import { auth } from './services/firebaseClient';
import {
  adminDecisionOnVerification,
  adminUpdateUserStatus,
  computeAgeAndGroup,
  DEFAULT_USER_SETTINGS,
  fetchAdminUsersList,
  fetchAdminVerificationTickets,
  fetchMyScoutVerificationTicket,
  isInteractiveAuthInProgress,
  loadUserSettings,
  logoutAccount,
  refreshVerificationStatus,
  resendVerificationEmail,
  resolveCurrentUserSession,
  safeParseJsonResponse,
  saveUserSettings,
  validateAthleteDobOnServer,
} from './services/authService';
import {
  addAchievementToFirestore,
  addPerformanceLogToFirestore,
  addPostCommentInFirestore,
  addTrainingLogToFirestore,
  adminModerateEventInFirestore,
  adminResolveSafetyReport,
  adminSavePackagePricing,
  adminSetPostModerationStatus,
  adminUpdatePaymentStatusInFirestore,
  blockUserInFirestore,
  checkAthleteRegisteredInFirestore,
  createCommunityPostInFirestore,
  createSafetyReportInFirestore,
  createSportsEventInFirestore,
  deleteCommunityPostInFirestore,
  fetchPackagePricingConfig,
  fetchPublicPublishedEventsFromFirestore,
  fetchPublishedEventByIdFromFirestore,
  registerForEventInFirestore,
  respondToContactRequestInFirestore,
  saveAthleteProfileToFirestore,
  saveEventForAthleteInFirestore,
  sendContactRequestInFirestore,
  subscribeToPublishedEvents,
  subscribeToRoleEvents,
  syncLiveFirestoreRecords,
  togglePostLikeInFirestore,
  toggleSavedEventInFirestore,
  updateCommunityPostInFirestore,
  updateSportsEventInFirestore,
} from './services/platformService';
import {
  AccountVerificationStatus,
  Achievement,
  AppRoute,
  AthleteCompetitionRecord,
  AthleteGender,
  AthletePerformanceVideo,
  AthletePrivacyTier,
  AthleteProfile,
  AuthenticatedSession,
  CommunityPost,
  ContactRequestItem,
  EventRegistrationRecord,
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
} from './types/khelvexa';
import { Navbar } from './components/Navbar';
import { HeroSection } from './components/HeroSection';
import { LandingSections } from './components/LandingSections';
import { CommunityView } from './components/CommunityView';
import { DiscoverView } from './components/DiscoverView';
import { EventsView } from './components/EventsView';
import { AboutView, HowItWorksView } from './components/InfoViews';
import {
  AthleteInspectorModal,
  ContactRequestModal,
  EventDetailsModal,
  NotificationsDrawer,
  SafetyReportModal,
} from './components/Modals';
import { OfflineIndicator } from './components/PWAComponents';

const DashboardView = React.lazy(() =>
  import('./components/DashboardView').then((m) => ({ default: m.DashboardView }))
);
const AuthExperience = React.lazy(() =>
  import('./components/AuthExperience').then((m) => ({ default: m.AuthExperience }))
);

const EMPTY_ATHLETE_FALLBACK: AthleteProfile = {
  id: '',
  name: 'Your Athlete Profile',
  sport: '100m Sprint',
  discipline: 'Track & Field',
  city: 'India',
  state: 'India',
  age: 0,
  ageGroup: 'Senior',
  isMinor: false,
  guardianConsentApproved: false,
  privacyTier: 'Verified Scouts Only',
  avatarUrl: '',
  coverType: 'track',
  profileCompleteness: 0,
  performanceGrowth: '0%',
  personalBest: '—',
  achievementsCount: 0,
  eventsParticipated: 0,
  certificatesCount: 0,
  verified: false,
  bio: 'Create your athlete profile to start tracking personal bests, medals, and competitions.',
  club: 'Independent Athlete',
  availability: 'Open for Trials',
  performanceHistory: [],
  trainingLogs: [],
  achievements: [],
  competitionHistory: [],
  performanceVideos: [],
};

function parsePathToRoute(pathname: string): {
  route: AppRoute;
  protectedRole: UserRole | null;
} {
  if (pathname.startsWith('/athlete')) return { route: 'dashboard', protectedRole: 'athlete' };
  if (pathname.startsWith('/scout')) return { route: 'dashboard', protectedRole: 'scout' };
  if (pathname.startsWith('/organiser')) return { route: 'dashboard', protectedRole: 'organiser' };
  if (pathname.startsWith('/admin')) return { route: 'dashboard', protectedRole: 'admin' };
  if (pathname.startsWith('/community')) return { route: 'community', protectedRole: null };
  if (pathname.startsWith('/discover')) return { route: 'discover', protectedRole: null };
  if (pathname.startsWith('/events')) return { route: 'events', protectedRole: null };
  if (pathname.startsWith('/how-it-works')) return { route: 'how-it-works', protectedRole: null };
  if (pathname.startsWith('/about')) return { route: 'about', protectedRole: null };
  return { route: 'home', protectedRole: null };
}

function routeToPath(route: AppRoute, protectedRole?: UserRole | null): string {
  if (route === 'dashboard') {
    const r = protectedRole || 'athlete';
    return `/${r}/dashboard`;
  }
  return route === 'home' ? '/' : `/${route}`;
}

function getCurrentRouteString(): string {
  if (typeof window === 'undefined') return '/';
  const rawHash = window.location.hash.replace(/^#/, '');
  if (rawHash.startsWith('/')) return rawHash;
  return '/';
}

export default function App() {
  const [state, setState] = useState<KhelvexaAppState>(() => loadKhelvexaState());
  const initialParsed = parsePathToRoute(getCurrentRouteString());

  const [route, setRoute] = useState<AppRoute>(initialParsed.route);
  const [protectedRouteRole, setProtectedRouteRole] = useState<UserRole>(
    initialParsed.protectedRole ?? 'athlete'
  );
  const [dashboardTab, setDashboardTab] = useState<string>('dashboard');
  const [discoverSportFilter, setDiscoverSportFilter] = useState<'All' | SupportedSport>('All');

  const [session, setSession] = useState<AuthenticatedSession | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [razorpayConfigured, setRazorpayConfigured] = useState(false);
  const [userSettings, setUserSettings] = useState<UserSettingsPreferences>(DEFAULT_USER_SETTINGS);
  const [scoutTicket, setScoutTicket] = useState<VerificationQueueItem | null>(null);

  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authInitialStage, setAuthInitialStage] = useState<
    'select' | 'athlete-login' | 'athlete-register'
  >('select');
  const [authLockAthlete, setAuthLockAthlete] = useState(false);
  const [authPromptMessage, setAuthPromptMessage] = useState<string | null>(null);
  const pendingEventActionRef = useRef<{
    eventId: string;
    action: 'save' | 'register';
  } | null>(null);

  const [inspectedAthlete, setInspectedAthlete] = useState<AthleteProfile | null>(null);
  const [inspectedEvent, setInspectedEvent] = useState<SportsEvent | null>(null);
  const [contactTargetAthlete, setContactTargetAthlete] = useState<AthleteProfile | null>(null);
  const [safetyReportTarget, setSafetyReportTarget] = useState<{
    targetType: SafetyReportItem['targetType'];
    targetId: string;
    targetLabel: string;
    authorUid?: string;
  } | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const [systemPrefersDark, setSystemPrefersDark] = useState<boolean>(() =>
    typeof window !== 'undefined'
      ? window.matchMedia('(prefers-color-scheme: dark)').matches
      : true
  );

  // Dismiss HTML pre-hydration splash screen cleanly on mount
  useEffect(() => {
    const splash = document.getElementById('kx-splash');
    if (splash) {
      splash.style.opacity = '0';
      window.setTimeout(() => splash.remove(), 220);
    }
  }, []);

  // Fetch Razorpay public availability and Admin package pricing
  useEffect(() => {
    void fetch('/api/payments/config', { headers: { Accept: 'application/json' } })
      .then((r) => safeParseJsonResponse<{ razorpayConfigured?: boolean }>(r, '/api/payments/config'))
      .then((d) => {
        setRazorpayConfigured(Boolean(d.razorpayConfigured));
      })
      .catch(() => setRazorpayConfigured(false));

    void fetchPackagePricingConfig()
      .then((pricing) => {
        setState((prev) => ({ ...prev, packagePricing: pricing }));
      })
      .catch(() => undefined);
  }, []);

  // Real-time Firestore events sync (public published events when logged out; role-scoped when signed in)
  useEffect(() => {
    if (!authReady) return;
    if (!session) {
      let active = true;
      void fetchPublicPublishedEventsFromFirestore().then((publicEvents) => {
        if (!active) return;
        setState((prev) => ({
          ...prev,
          events: publicEvents,
        }));
      });
      const unsub = subscribeToPublishedEvents((livePublicEvents) => {
        if (!active) return;
        setState((prev) => ({
          ...prev,
          events: livePublicEvents,
        }));
      });
      return () => {
        active = false;
        unsub();
      };
    }

    const unsub = subscribeToRoleEvents(session, (liveEvents) => {
      setState((prev) => {
        const regIds = new Set(
          prev.eventRegistrations
            .filter((r) => r.athleteUid === session.uid && r.status !== 'Withdrawn')
            .map((r) => r.eventId)
        );
        return {
          ...prev,
          events: liveEvents.map((evt) => ({
            ...evt,
            registered: evt.registered || regIds.has(evt.id),
          })),
        };
      });
    });
    return () => unsub();
  }, [authReady, session?.uid, session?.role, session?.verificationStatus]);

  // Refresh public published events whenever navigating to public Events or Home routes
  useEffect(() => {
    if (route !== 'events' && route !== 'home') return;
    if (session && session.role !== 'athlete') return;
    let active = true;
    void fetchPublicPublishedEventsFromFirestore().then((publicEvents) => {
      if (!active) return;
      setState((prev) => {
        const regIds = new Set(
          prev.eventRegistrations
            .filter((r) => session && r.athleteUid === session.uid && r.status !== 'Withdrawn')
            .map((r) => r.eventId)
        );
        return {
          ...prev,
          events: publicEvents.map((evt) => ({
            ...evt,
            registered: regIds.has(evt.id),
          })),
        };
      });
    });
    return () => {
      active = false;
    };
  }, [route, session?.uid, session?.role]);

  // Sync Firebase Auth state and perform server-side token verification
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      if (isInteractiveAuthInProgress()) {
        return;
      }
      if (!fbUser) {
        setSession(null);
        setState((prev) => ({
          ...prev,
          isAuthenticated: false,
          savedEventIds: [],
          eventRegistrations: [],
          events: prev.events.map((e) => ({ ...e, registered: false })),
        }));
        setAuthReady(true);
        return;
      }
      try {
        const resolved = await resolveCurrentUserSession(fbUser);
        setSession(resolved);
        if (resolved.role === 'athlete') {
          setState((prev) => {
            const idx = prev.athletes.findIndex((a) => a.id === resolved.uid);
            const merged = buildAthleteProfileFromSession(
              resolved,
              idx >= 0 ? prev.athletes[idx] : undefined
            );
            return {
              ...prev,
              isAuthenticated: true,
              activeAthleteId: resolved.uid,
              athletes:
                idx >= 0
                  ? prev.athletes.map((a) => (a.id === resolved.uid ? merged : a))
                  : [merged, ...prev.athletes],
            };
          });
        }
      } catch {
        setSession(null);
      } finally {
        setAuthReady(true);
      }
    });
    return () => unsub();
  }, []);

  // Load live Firestore collections & persisted user settings when signed in
  useEffect(() => {
    if (!session) {
      setScoutTicket(null);
      return;
    }

    void loadUserSettings(session.uid).then((loaded) => {
      setUserSettings(loaded);
      setState((prev) => ({ ...prev, theme: loaded.theme }));
    });

    if (session.role === 'scout') {
      void fetchMyScoutVerificationTicket(session.uid).then((ticket) => {
        setScoutTicket(ticket);
      });
    } else {
      setScoutTicket(null);
    }

    void syncLiveFirestoreRecords(session).then((live) => {
      setState((prev) => {
        const regIds = new Set(
          live.liveRegistrations
            .filter((r) => r.athleteUid === session.uid && r.status !== 'Withdrawn')
            .map((r) => r.eventId)
        );
        const baseEvents = prev.events.length > 0 ? prev.events : live.liveEvents;
        return {
          ...prev,
          events: baseEvents.map((evt) => ({
            ...evt,
            registered: evt.registered || regIds.has(evt.id),
          })),
          eventRegistrations: live.liveRegistrations,
        posts:
          live.livePosts.length > 0
            ? [
                ...live.livePosts,
                ...prev.posts.filter((p) => !live.livePosts.some((lp) => lp.id === p.id)),
              ]
            : prev.posts,
        savedEventIds: session.role === 'athlete' ? live.savedEventIds : [],
        contactRequests:
          live.liveContactRequests.length > 0
            ? [
                ...live.liveContactRequests,
                ...prev.contactRequests.filter(
                  (cr) => !live.liveContactRequests.some((lcr) => lcr.id === cr.id)
                ),
              ]
            : prev.contactRequests,
        safetyReports:
          live.liveReports.length > 0
            ? [
                ...live.liveReports,
                ...prev.safetyReports.filter(
                  (sr) => !live.liveReports.some((lsr) => lsr.id === sr.id)
                ),
              ]
            : prev.safetyReports,
        payments:
          live.livePayments.length > 0
            ? [
                ...live.livePayments,
                ...prev.payments.filter(
                  (pay) => !live.livePayments.some((lpay) => lpay.id === pay.id)
                ),
              ]
            : prev.payments,
        auditLogs:
          live.liveAuditLogs.length > 0 ? live.liveAuditLogs : prev.auditLogs,
        };
      });
    });

    if (session.role === 'admin') {
      void fetchAdminVerificationTickets().then((liveTickets) => {
        if (liveTickets.length > 0) {
          setState((prev) => ({
            ...prev,
            verificationQueue: [
              ...liveTickets,
              ...prev.verificationQueue.filter(
                (existingItem) => !liveTickets.some((lt) => lt.id === existingItem.id)
              ),
            ],
          }));
        }
      });

      void fetchAdminUsersList().then((users) => {
        setState((prev) => ({ ...prev, adminUsers: users }));
      });
    }
  }, [session?.uid, session?.role]);

  // Listen to browser hash/back/forward navigation
  useEffect(() => {
    const onRouteChange = () => {
      const parsed = parsePathToRoute(getCurrentRouteString());
      setRoute(parsed.route);
      if (parsed.protectedRole) {
        setProtectedRouteRole(parsed.protectedRole);
      }
    };
    window.addEventListener('hashchange', onRouteChange);
    window.addEventListener('popstate', onRouteChange);
    return () => {
      window.removeEventListener('hashchange', onRouteChange);
      window.removeEventListener('popstate', onRouteChange);
    };
  }, []);

  useEffect(() => {
    saveKhelvexaState(state);
  }, [state]);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = (e: MediaQueryListEvent) => setSystemPrefersDark(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const resolvedTheme: 'light' | 'dark' =
    state.theme === 'system' ? (systemPrefersDark ? 'dark' : 'light') : state.theme;

  useEffect(() => {
    const root = document.documentElement;
    if (resolvedTheme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [resolvedTheme]);

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('kx-high-contrast', userSettings.accessibility.highContrast);
    root.classList.toggle('kx-font-large', userSettings.accessibility.fontScale === 'large');
    root.classList.toggle('kx-reduce-motion', userSettings.accessibility.reducedMotion);
  }, [userSettings.accessibility]);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    window.setTimeout(() => setToastMessage(null), 3500);
  };

  const loadedAthlete =
    state.athletes.find((a) => a.id === state.activeAthleteId) ?? state.athletes[0];
  const activeAthlete = loadedAthlete ?? EMPTY_ATHLETE_FALLBACK;

  const unreadNotifications = state.notifications.filter((n) => !n.read).length;
  const blockedUids = state.safetyBlocks.map((b) => b.blockedUid);

  const navigateTo = (nextRoute: AppRoute, targetRole?: UserRole) => {
    const effectiveRole = targetRole ?? session?.role ?? protectedRouteRole;
    if (nextRoute === 'dashboard') {
      setProtectedRouteRole(effectiveRole);
    }
    setRoute(nextRoute);
    const nextPath = routeToPath(nextRoute, effectiveRole);
    const nextHash = `#${nextPath}`;
    if (window.location.hash !== nextHash) {
      window.location.hash = nextPath;
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSetTheme = (mode: ThemeMode) => {
    setState((prev) => ({ ...prev, theme: mode }));
    setUserSettings((prev) => {
      const next = { ...prev, theme: mode };
      if (session) {
        void saveUserSettings(session.uid, session.role, next);
      }
      return next;
    });
  };

  const handleUpdateUserSettings = async (next: UserSettingsPreferences) => {
    setUserSettings(next);
    setState((prev) => ({ ...prev, theme: next.theme }));
    if (session) {
      await saveUserSettings(session.uid, session.role, next);
    }
  };

  const handleExportUserData = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      account: session,
      preferences: userSettings,
      athleteProfile: session?.role === 'athlete' ? activeAthlete : undefined,
      savedEventIds: state.savedEventIds,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `khelvexa-export-${session?.role || 'profile'}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleClearLocalCache = () => {
    clearKhelvexaLocalCache();
    showToast('Local offline cache reset.');
  };

  const handleOpenLoginSelector = () => {
    pendingEventActionRef.current = null;
    setAuthLockAthlete(false);
    setAuthPromptMessage(null);
    setAuthInitialStage('select');
    setAuthModalOpen(true);
  };

  const handleOpenAthleteRegister = () => {
    pendingEventActionRef.current = null;
    setAuthLockAthlete(false);
    setAuthPromptMessage(null);
    setAuthInitialStage('athlete-register');
    setAuthModalOpen(true);
  };

  const openAthleteOnlyAuthForEvent = (
    promptMsg: string,
    action: 'save' | 'register',
    eventId: string
  ) => {
    pendingEventActionRef.current = { eventId, action };
    setInspectedEvent(null);
    setAuthInitialStage('athlete-login');
    setAuthLockAthlete(true);
    setAuthPromptMessage(promptMsg);
    setAuthModalOpen(true);
    showToast(promptMsg);
  };

  function buildAthleteProfileFromSession(
    newSession: AuthenticatedSession,
    existing?: AthleteProfile
  ): AthleteProfile {
    const sport = newSession.sport || existing?.sport || '100m Sprint';
    const positionLabel =
      newSession.playingPosition || existing?.playingPosition || newSession.athleteCategory || 'Independent Athlete';
    const computedAge =
      newSession.calculatedAge ??
      (newSession.dateOfBirth ? computeAgeAndGroup(newSession.dateOfBirth).age : undefined) ??
      existing?.age ??
      (newSession.isMinor ? 16 : 20);

    return {
      id: newSession.uid,
      name: newSession.displayName || existing?.name || 'Khelvexa Athlete',
      sport,
      discipline: `${sport} · ${positionLabel}`,
      playingPosition: newSession.playingPosition || existing?.playingPosition,
      gender: newSession.gender || existing?.gender,
      email: newSession.email || existing?.email,
      emailVerified: Boolean(newSession.emailVerified),
      phoneVerified: Boolean(newSession.phoneVerified),
      authMethod: newSession.authMethod || existing?.authMethod,
      registrationDate: newSession.registrationDate || existing?.registrationDate,
      city: newSession.city || existing?.city || 'Bengaluru',
      state: newSession.state || existing?.state || 'Karnataka',
      age: computedAge,
      ageGroup: newSession.ageGroup || existing?.ageGroup || 'U-23',
      dateOfBirth: newSession.dateOfBirth || existing?.dateOfBirth,
      isMinor: Boolean(newSession.isMinor),
      guardianConsentApproved: Boolean(
        newSession.guardianConsentVerified ?? existing?.guardianConsentApproved
      ),
      privacyTier: newSession.privacyTier || existing?.privacyTier || 'Verified Scouts Only',
      avatarUrl:
        newSession.photoUrl !== undefined
          ? newSession.photoUrl
          : existing?.avatarUrl || '',
      coverType: existing?.coverType || 'track',
      profileCompleteness: existing?.profileCompleteness ?? 85,
      performanceGrowth: existing?.performanceGrowth || '+12%',
      personalBest: existing?.personalBest || 'Baseline Logged',
      achievementsCount: existing?.achievementsCount ?? 0,
      eventsParticipated: existing?.eventsParticipated ?? 0,
      certificatesCount: existing?.certificatesCount ?? 0,
      verified: Boolean(newSession.emailVerified),
      bio:
        newSession.bio ||
        existing?.bio ||
        `Independent ${sport} athletics competitor on Khelvexa.`,
      club: newSession.clubAffiliation || existing?.club || 'Independent Athlete',
      availability: existing?.availability || 'Open for Trials',
      performanceHistory:
        existing?.performanceHistory && existing.performanceHistory.length > 0
          ? existing.performanceHistory
          : [
              {
                id: `p-${Date.now()}`,
                label: 'Baseline',
                date: 'Today',
                value: 100,
                unit: 'index',
                eventNote: 'Verified Registration',
              },
            ],
      trainingLogs: existing?.trainingLogs ?? [],
      achievements: existing?.achievements ?? [],
      competitionHistory: existing?.competitionHistory ?? [],
      performanceVideos: existing?.performanceVideos ?? [],
    };
  }

  const handleAuthenticated = async (newSession: AuthenticatedSession) => {
    setSession(newSession);

    if (newSession.role === 'athlete') {
      setState((prev) => {
        const idx = prev.athletes.findIndex((a) => a.id === newSession.uid);
        const hydrated = buildAthleteProfileFromSession(
          newSession,
          idx >= 0 ? prev.athletes[idx] : undefined
        );
        return {
          ...prev,
          isAuthenticated: true,
          activeAthleteId: newSession.uid,
          athletes:
            idx >= 0
              ? prev.athletes.map((a) => (a.id === newSession.uid ? hydrated : a))
              : [hydrated, ...prev.athletes],
        };
      });
    }

    const pending = pendingEventActionRef.current;
    pendingEventActionRef.current = null;
    setAuthLockAthlete(false);
    setAuthPromptMessage(null);

    if (pending && newSession.role === 'athlete') {
      const targetEvent =
        state.events.find((e) => e.id === pending.eventId) ??
        (await fetchPublishedEventByIdFromFirestore(pending.eventId));

      if (targetEvent) {
        setInspectedEvent(targetEvent);
        if (pending.action === 'save') {
          try {
            const res = await saveEventForAthleteInFirestore(newSession.uid, targetEvent.id);
            setState((prev) => ({
              ...prev,
              events: prev.events.some((e) => e.id === targetEvent.id)
                ? prev.events
                : [targetEvent, ...prev.events],
              savedEventIds: [
                targetEvent.id,
                ...prev.savedEventIds.filter((id) => id !== targetEvent.id),
              ],
            }));
            showToast(
              res.alreadySaved
                ? 'This event is already in your saved events.'
                : 'Event saved successfully!'
            );
          } catch (err) {
            showToast(
              err instanceof Error
                ? err.message
                : 'Unable to save event right now. Please try again.'
            );
          }
          return;
        }

        // Pending registration flow: return to the exact event and prevent duplicate registrations
        const alreadyRegistered = await checkAthleteRegisteredInFirestore(
          newSession.uid,
          targetEvent.id
        );
        if (alreadyRegistered) {
          const syncedEvt = { ...targetEvent, registered: true };
          setInspectedEvent(syncedEvt);
          setState((prev) => ({
            ...prev,
            events: prev.events.map((e) =>
              e.id === targetEvent.id ? { ...e, registered: true } : e
            ),
          }));
          showToast(`You are already registered for ${targetEvent.title}.`);
        } else {
          showToast(`Signed in as athlete. Complete your registration for ${targetEvent.title}.`);
        }
        return;
      }
    }

    setDashboardTab('dashboard');
    navigateTo('dashboard', newSession.role);
    showToast(`Signed in to /${newSession.role}/* workspace.`);
  };

  const handleLogout = async () => {
    pendingEventActionRef.current = null;
    await logoutAccount();
    setSession(null);
    setScoutTicket(null);
    setDashboardTab('dashboard');
    setInspectedEvent(null);
    setState((prev) => ({
      ...prev,
      isAuthenticated: false,
      savedEventIds: [],
      eventRegistrations: [],
      events: prev.events
        .filter((e) => e.moderationStatus === 'APPROVED' && e.isPublished !== false)
        .map((e) => ({ ...e, registered: false })),
    }));
    if (route === 'dashboard') {
      navigateTo('home');
    }
    showToast('Signed out securely.');
  };

  const handleApplyEvent = async (evt: SportsEvent) => {
    if (!session) {
      openAthleteOnlyAuthForEvent(
        'Please login as an athlete to register for this event.',
        'register',
        evt.id
      );
      return;
    }
    if (session.role !== 'athlete') {
      showToast('Please login as an athlete to register for this event.');
      return;
    }
    const alreadyRegisteredLocally =
      Boolean(evt.registered) ||
      state.eventRegistrations.some(
        (r) =>
          r.eventId === evt.id &&
          r.athleteUid === session.uid &&
          r.status !== 'Withdrawn'
      );
    if (alreadyRegisteredLocally) {
      showToast(`You are already registered for ${evt.title}.`);
      return;
    }

    try {
      await registerForEventInFirestore(session, evt);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to complete registration.');
      return;
    }

    const newReg: EventRegistrationRecord = {
      id: `${evt.id}_${session.uid}`,
      eventId: evt.id,
      eventTitle: evt.title,
      athleteUid: session.uid,
      organiserUid: evt.organiserUid || session.uid,
      athleteName: session.displayName,
      sport: session.sport || evt.sport,
      city: session.city || 'India',
      status: 'Confirmed',
      createdAt: 'Just now',
    };

    setState((prev) => ({
      ...prev,
      events: prev.events.map((e) =>
        e.id === evt.id ? { ...e, registered: true, spotsLeft: Math.max(0, e.spotsLeft - 1) } : e
      ),
      eventRegistrations: [
        newReg,
        ...prev.eventRegistrations.filter((r) => r.eventId !== evt.id || r.athleteUid !== session.uid),
      ],
      athletes: prev.athletes.map((a) =>
        a.id === prev.activeAthleteId
          ? { ...a, eventsParticipated: a.eventsParticipated + 1 }
          : a
      ),
      notifications: [
        {
          id: `not-${Date.now()}`,
          title: 'Event Registration Confirmed',
          description: `Your athlete profile was submitted to ${evt.title}.`,
          timeAgo: 'Just now',
          read: false,
          targetRoute: 'events',
          category: 'event',
        },
        ...prev.notifications,
      ],
    }));
    showToast(`Registered for ${evt.title}!`);
  };

  const handleToggleSaveEvent = async (eventId: string) => {
    if (!session) {
      openAthleteOnlyAuthForEvent(
        'Please login as an athlete to save this event.',
        'save',
        eventId
      );
      return;
    }
    if (session.role !== 'athlete') {
      showToast('Please login as an athlete to save this event.');
      return;
    }

    const currentlySaved = state.savedEventIds.includes(eventId);
    try {
      const res = await toggleSavedEventInFirestore(session.uid, eventId, currentlySaved);
      setState((prev) => ({
        ...prev,
        savedEventIds: res.saved
          ? [eventId, ...prev.savedEventIds.filter((id) => id !== eventId)]
          : prev.savedEventIds.filter((id) => id !== eventId),
      }));
      showToast(res.saved ? 'Event saved successfully!' : 'Removed from saved events.');
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Unable to update saved event. Please try again.'
      );
    }
  };

  const handleCreateEvent = async (
    newEvent: SportsEvent,
    paymentRecord?: PaymentRecordItem
  ) => {
    if (!session) return;
    await createSportsEventInFirestore(session, newEvent);
    setState((prev) => ({
      ...prev,
      events: [newEvent, ...prev.events],
      payments: paymentRecord ? [paymentRecord, ...prev.payments] : prev.payments,
      notifications: [
        {
          id: `not-${Date.now()}`,
          title: 'Event Submitted for Moderation',
          description: `"${newEvent.title}" was submitted (${newEvent.packageTier.toUpperCase()} package).`,
          timeAgo: 'Just now',
          read: false,
          targetRoute: 'dashboard',
          category: 'event',
        },
        ...prev.notifications,
      ],
    }));
    showToast(`Submitted "${newEvent.title}" for Administrator approval.`);
  };

  const handleUpdateEvent = async (updatedEvent: SportsEvent) => {
    await updateSportsEventInFirestore(updatedEvent);
    setState((prev) => ({
      ...prev,
      events: prev.events.map((e) => (e.id === updatedEvent.id ? updatedEvent : e)),
    }));
    showToast(`Updated "${updatedEvent.title}".`);
  };

  const handleUpdateRegistrationStatus = (
    regId: string,
    status: EventRegistrationRecord['status']
  ) => {
    setState((prev) => ({
      ...prev,
      eventRegistrations: prev.eventRegistrations.map((r) =>
        r.id === regId ? { ...r, status } : r
      ),
    }));
    showToast(`Participant status updated to ${status}.`);
  };

  const handleToggleLike = async (postId: string) => {
    const target = state.posts.find((p) => p.id === postId);
    const nextLiked = !target?.likedByMe;
    if (session) {
      await togglePostLikeInFirestore(postId, session.uid, nextLiked);
    }
    setState((prev) => ({
      ...prev,
      posts: prev.posts.map((p) =>
        p.id === postId
          ? {
              ...p,
              likedByMe: nextLiked,
              likes: nextLiked ? p.likes + 1 : Math.max(0, p.likes - 1),
            }
          : p
      ),
    }));
  };

  const handleSharePost = (postId: string) => {
    setState((prev) => ({
      ...prev,
      posts: prev.posts.map((p) =>
        p.id === postId ? { ...p, sharesCount: (p.sharesCount || 0) + 1 } : p
      ),
    }));
    if (navigator.clipboard) {
      void navigator.clipboard.writeText(`${window.location.origin}/community`).catch(() => {});
    }
    showToast('Post link copied and shared with your network.');
  };

  const handleToggleBookmark = (postId: string) => {
    setState((prev) => ({
      ...prev,
      posts: prev.posts.map((p) => (p.id === postId ? { ...p, bookmarked: !p.bookmarked } : p)),
    }));
  };

  const handleAddPost = async (payload: {
    postType: CommunityPost['postType'];
    sport: SupportedSport;
    content: string;
    metricHighlight?: string;
    mediaType: 'none' | 'image' | 'video';
    mediaUrl?: string;
    linkedAchievementTitle?: string;
    linkedEventTitle?: string;
  }) => {
    if (!session) {
      handleOpenLoginSelector();
      return;
    }
    const postId = await createCommunityPostInFirestore(session, payload);
    const newPost: CommunityPost = {
      id: postId,
      authorId: session.uid,
      authorName: session.displayName,
      authorRole: session.role,
      authorSport: payload.sport,
      authorCity: session.city || activeAthlete.city,
      authorAvatar:
        session.photoUrl ||
        (session.role === 'athlete' && activeAthlete.id === session.uid
          ? activeAthlete.avatarUrl
          : '') ||
        '',
      authorVerified: Boolean(session.emailVerified),
      postType: payload.postType,
      content: payload.content,
      metricHighlight: payload.metricHighlight,
      mediaType: payload.mediaType,
      imageUrl: payload.mediaType === 'image' ? payload.mediaUrl : undefined,
      videoUrl: payload.mediaType === 'video' ? payload.mediaUrl : undefined,
      linkedAchievementTitle: payload.linkedAchievementTitle,
      linkedEventTitle: payload.linkedEventTitle,
      createdAt: 'Just now',
      likes: 0,
      sharesCount: 0,
      likedByMe: false,
      bookmarked: false,
      moderationStatus: 'ACTIVE',
      comments: [],
    };
    setState((prev) => ({
      ...prev,
      posts: [newPost, ...prev.posts],
    }));
    showToast('Update published to Community Feed.');
  };

  const handleEditPost = async (
    postId: string,
    updates: {
      postType: CommunityPost['postType'];
      authorSport: SupportedSport;
      content: string;
      metricHighlight?: string;
    }
  ) => {
    await updateCommunityPostInFirestore(postId, updates);
    setState((prev) => ({
      ...prev,
      posts: prev.posts.map((p) => (p.id === postId ? { ...p, ...updates } : p)),
    }));
    showToast('Community post updated.');
  };

  const handleDeletePost = async (postId: string) => {
    await deleteCommunityPostInFirestore(postId);
    setState((prev) => ({
      ...prev,
      posts: prev.posts.filter((p) => p.id !== postId),
    }));
    showToast('Post removed.');
  };

  const handleAddComment = async (postId: string, text: string) => {
    if (!session) {
      handleOpenLoginSelector();
      return;
    }
    const cmId = await addPostCommentInFirestore(postId, session, text);
    setState((prev) => ({
      ...prev,
      posts: prev.posts.map((p) =>
        p.id === postId
          ? {
              ...p,
              comments: [
                ...p.comments,
                {
                  id: cmId,
                  authorUid: session.uid,
                  authorName: session.displayName,
                  authorRole: `${session.role.toUpperCase()} · ${session.city || 'India'}`,
                  text,
                  createdAt: 'Just now',
                },
              ],
            }
          : p
      ),
    }));
  };

  const handleToggleShortlist = (athleteId: string) => {
    if (session?.role === 'scout' && session.verificationStatus !== 'APPROVED') {
      showToast('Scout verification approval is required before shortlisting athletes.');
      return;
    }
    setState((prev) => {
      const exists = prev.shortlistedIds.includes(athleteId);
      return {
        ...prev,
        shortlistedIds: exists
          ? prev.shortlistedIds.filter((id) => id !== athleteId)
          : [...prev.shortlistedIds, athleteId],
      };
    });
  };

  const handleLogPerformance = async (payload: {
    label: string;
    value: number;
    unit: string;
    eventNote: string;
  }) => {
    const id = session
      ? await addPerformanceLogToFirestore(session.uid, payload)
      : `p-${Date.now()}`;
    setState((prev) => ({
      ...prev,
      athletes: prev.athletes.map((a) =>
        a.id === prev.activeAthleteId
          ? {
              ...a,
              personalBest: `${payload.value} ${payload.unit}`,
              performanceHistory: [
                ...a.performanceHistory,
                {
                  id,
                  label: payload.label,
                  date: 'Today',
                  value: payload.value,
                  unit: payload.unit,
                  eventNote: payload.eventNote,
                },
              ],
            }
          : a
      ),
    }));
    showToast(`Logged new performance metric (${payload.value} ${payload.unit}).`);
  };

  const handleAddTrainingLog = async (payload: Omit<TrainingSessionLog, 'id' | 'date'>) => {
    const id = session
      ? await addTrainingLogToFirestore(session.uid, payload)
      : `trl-${Date.now()}`;
    const newLog: TrainingSessionLog = {
      id,
      ...payload,
      date: 'Just now',
    };
    setState((prev) => ({
      ...prev,
      athletes: prev.athletes.map((a) =>
        a.id === prev.activeAthleteId
          ? { ...a, trainingLogs: [newLog, ...a.trainingLogs] }
          : a
      ),
    }));
    showToast(`Training session "${payload.sessionTitle}" saved.`);
  };

  const handleAddAchievement = async (payload: {
    title: string;
    level: Achievement['level'];
    medal: Achievement['medal'];
    venue: string;
    date: string;
    certificateAttachmentRef?: string;
  }) => {
    const code = `KXA-${activeAthlete.sport.slice(0, 3).toUpperCase()}-${Math.floor(
      1000 + Math.random() * 9000
    )}`;
    const id = session
      ? await addAchievementToFirestore(session.uid, {
          ...payload,
          sport: activeAthlete.sport,
          certificateCode: code,
        })
      : `ach-${Date.now()}`;

    const newAch: Achievement = {
      id,
      title: payload.title,
      sport: activeAthlete.sport,
      level: payload.level,
      medal: payload.medal,
      date: payload.date,
      venue: payload.venue,
      verification: 'Pending Review',
      certificateCode: code,
      aiConfidence: 95,
      certificateAttachmentRef: payload.certificateAttachmentRef,
    };
    setState((prev) => ({
      ...prev,
      athletes: prev.athletes.map((a) =>
        a.id === prev.activeAthleteId
          ? {
              ...a,
              achievementsCount: a.achievementsCount + 1,
              certificatesCount: a.certificatesCount + 1,
              achievements: [newAch, ...a.achievements],
            }
          : a
      ),
      verificationQueue: [
        {
          id: `ver-${Date.now()}`,
          subjectRole: 'athlete',
          athleteName: session?.displayName || activeAthlete.name,
          sport: activeAthlete.sport,
          claimTitle: `${payload.title} (${payload.medal})`,
          submittedAt: 'Just now',
          documentHash: code,
          documentUrl: payload.certificateAttachmentRef,
          aiMatchScore: 95,
          status: 'Pending Review',
        },
        ...prev.verificationQueue,
      ],
    }));
    showToast(`Submitted "${payload.title}" to Certificates Vault for verification.`);
  };

  const handleAddCompetitionRecord = async (payload: Omit<AthleteCompetitionRecord, 'id'>) => {
    const newRecord: AthleteCompetitionRecord = {
      id: `comp-${Date.now()}`,
      ...payload,
    };
    const nextHistory = [newRecord, ...(activeAthlete.competitionHistory ?? [])];
    if (session) {
      await saveAthleteProfileToFirestore({
        uid: session.uid,
        name: session.displayName,
        sport: activeAthlete.sport,
        city: activeAthlete.city,
        state: activeAthlete.state,
        club: activeAthlete.club,
        availability: activeAthlete.availability,
        bio: activeAthlete.bio,
        privacyTier: activeAthlete.privacyTier,
        isMinor: activeAthlete.isMinor,
        guardianConsentGiven: activeAthlete.guardianConsentApproved,
        competitionHistoryJson: JSON.stringify(nextHistory),
      });
    }
    setState((prev) => ({
      ...prev,
      athletes: prev.athletes.map((a) =>
        a.id === prev.activeAthleteId
          ? {
              ...a,
              eventsParticipated: a.eventsParticipated + 1,
              competitionHistory: [newRecord, ...(a.competitionHistory ?? [])],
            }
          : a
      ),
    }));
    showToast(`Logged competition "${payload.competitionName}".`);
  };

  const handleAddPerformanceVideo = async (
    payload: Omit<AthletePerformanceVideo, 'id' | 'recordedAt'>
  ) => {
    const newVideo: AthletePerformanceVideo = {
      id: `vid-${Date.now()}`,
      ...payload,
      recordedAt: 'Just now',
    };
    const nextVideos = [newVideo, ...(activeAthlete.performanceVideos ?? [])];
    if (session) {
      await saveAthleteProfileToFirestore({
        uid: session.uid,
        name: session.displayName,
        sport: activeAthlete.sport,
        city: activeAthlete.city,
        state: activeAthlete.state,
        club: activeAthlete.club,
        availability: activeAthlete.availability,
        bio: activeAthlete.bio,
        privacyTier: activeAthlete.privacyTier,
        isMinor: activeAthlete.isMinor,
        guardianConsentGiven: activeAthlete.guardianConsentApproved,
        performanceVideosJson: JSON.stringify(nextVideos),
      });
    }
    setState((prev) => ({
      ...prev,
      athletes: prev.athletes.map((a) =>
        a.id === prev.activeAthleteId
          ? {
              ...a,
              performanceVideos: [newVideo, ...(a.performanceVideos ?? [])],
            }
          : a
      ),
    }));
    showToast(`Added performance video "${payload.title}".`);
  };

  const handleUpdateProfile = async (payload: {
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
  }) => {
    const nextSport = payload.sport || activeAthlete.sport;
    const nextPlayingPosition = payload.playingPosition?.trim() || activeAthlete.playingPosition;
    const nextGender = payload.gender || activeAthlete.gender;
    const nextCity = payload.city?.trim() || activeAthlete.city;
    const nextState = payload.state?.trim() || activeAthlete.state;
    const nextPersonalBest = payload.personalBest?.trim() || activeAthlete.personalBest;
    const dobToUse = payload.dateOfBirth || activeAthlete.dateOfBirth;
    let computed = dobToUse ? computeAgeAndGroup(dobToUse) : null;
    if (dobToUse && computed && !computed.valid) {
      throw new Error(computed.error || 'Athletes must be between 5 and 95 years old.');
    }
    if (dobToUse && session) {
      const serverDob = await validateAthleteDobOnServer(dobToUse);
      computed = {
        age: serverDob.age,
        ageGroup: serverDob.ageGroup,
        isMinor: serverDob.isMinor,
        valid: true,
      };
    }
    const nextAge = computed ? computed.age : activeAthlete.age;
    const nextAgeGroup = computed ? computed.ageGroup : activeAthlete.ageGroup;
    const nextIsMinor = computed ? computed.isMinor : activeAthlete.isMinor;
    const nextDiscipline = `${nextSport} · ${nextPlayingPosition || payload.club || 'Independent Athlete'}`;

    if (session) {
      await saveAthleteProfileToFirestore({
        uid: session.uid,
        name: session.displayName,
        sport: nextSport,
        discipline: nextDiscipline,
        playingPosition: nextPlayingPosition,
        gender: nextGender,
        city: nextCity,
        state: nextState,
        personalBest: nextPersonalBest,
        dateOfBirth: dobToUse,
        age: nextAge,
        ageGroup: nextAgeGroup,
        isMinor: nextIsMinor,
        club: payload.club,
        availability: payload.availability,
        bio: payload.bio,
        privacyTier: payload.privacyTier,
        photoUrl: payload.photoUrl,
        guardianName: payload.guardianName,
        guardianContact: payload.guardianContact,
        guardianConsentGiven: payload.guardianConsentGiven,
      });
      setSession((prev) =>
        prev
          ? {
              ...prev,
              sport: nextSport,
              playingPosition: nextPlayingPosition,
              gender: nextGender,
              city: nextCity,
              state: nextState,
              dateOfBirth: dobToUse ?? prev.dateOfBirth,
              calculatedAge: nextAge,
              ageGroup: nextAgeGroup,
              isMinor: nextIsMinor,
              privacyTier: payload.privacyTier,
              photoUrl: payload.photoUrl !== undefined ? payload.photoUrl : prev.photoUrl,
              guardianConsentVerified:
                payload.guardianConsentGiven ?? prev.guardianConsentVerified,
            }
          : prev
      );
    }
    setState((prev) => ({
      ...prev,
      athletes: prev.athletes.map((a) =>
        a.id === prev.activeAthleteId
          ? {
              ...a,
              sport: nextSport,
              discipline: nextDiscipline,
              playingPosition: nextPlayingPosition,
              gender: nextGender,
              city: nextCity,
              state: nextState,
              personalBest: nextPersonalBest,
              dateOfBirth: dobToUse ?? a.dateOfBirth,
              age: nextAge,
              ageGroup: nextAgeGroup,
              isMinor: nextIsMinor,
              club: payload.club,
              availability: payload.availability,
              bio: payload.bio,
              privacyTier: payload.privacyTier,
              restrictedDiscovery: payload.privacyTier === 'Private' || nextIsMinor,
              avatarUrl: payload.photoUrl !== undefined ? payload.photoUrl : a.avatarUrl,
              guardianConsentApproved:
                payload.guardianConsentGiven ?? a.guardianConsentApproved,
              profileCompleteness: Math.min(100, Math.max(a.profileCompleteness, 96)),
            }
          : a
      ),
    }));
    showToast('Digital Athlete Identity & privacy settings saved.');
  };

  const handleSendContactRequest = async (
    athlete: AthleteProfile,
    payload: { purpose: ContactRequestItem['purpose']; message: string }
  ) => {
    if (!session || session.role !== 'scout' || session.verificationStatus !== 'APPROVED') {
      showToast('Verified Scout status required to initiate contact requests.');
      return;
    }
    const created = await sendContactRequestInFirestore(session, athlete, payload);
    setState((prev) => ({
      ...prev,
      contactRequests: [created, ...prev.contactRequests],
    }));
    showToast(`Consent-gated contact request sent to ${athlete.name}.`);
  };

  const handleRespondContactRequest = async (
    request: ContactRequestItem,
    decision: 'ACCEPTED' | 'REJECTED' | 'BLOCKED',
    guardianName?: string
  ) => {
    if (decision === 'ACCEPTED' && request.athleteIsMinor && !(guardianName && guardianName.trim().length >= 2)) {
      showToast('Parent / Guardian full name confirmation is required before accepting minor contact.');
      return;
    }
    const guardianConfirmed =
      !request.athleteIsMinor || (decision === 'ACCEPTED' && Boolean(guardianName?.trim()));

    await respondToContactRequestInFirestore({
      requestId: request.id,
      status: decision,
      guardianConsentConfirmed: guardianConfirmed,
      guardianName,
    });

    if (decision === 'BLOCKED' && session) {
      const block = await blockUserInFirestore(
        session,
        request.scoutUid,
        request.scoutName,
        'Blocked from athlete contact request'
      );
      setState((prev) => ({
        ...prev,
        safetyBlocks: [block, ...prev.safetyBlocks],
      }));
    }

    setState((prev) => ({
      ...prev,
      contactRequests: prev.contactRequests.map((cr) =>
        cr.id === request.id
          ? {
              ...cr,
              status: decision,
              guardianConsentConfirmed: guardianConfirmed,
              guardianName: guardianName || cr.guardianName,
            }
          : cr
      ),
    }));
    showToast(`Contact request updated to ${decision}.`);
  };

  const handleSubmitSafetyReport = async (payload: {
    targetType: SafetyReportItem['targetType'];
    targetId: string;
    targetLabel: string;
    reason: string;
    details?: string;
    alsoBlockAuthor?: boolean;
    authorUid?: string;
  }) => {
    if (!session) {
      handleOpenLoginSelector();
      showToast('Please sign in to submit safety reports.');
      return;
    }
    const report = await createSafetyReportInFirestore(session, payload);
    let blockItem = null;
    if (payload.alsoBlockAuthor && payload.authorUid) {
      blockItem = await blockUserInFirestore(
        session,
        payload.authorUid,
        payload.targetLabel.split(':')[0] || 'User',
        payload.reason
      );
    }
    setState((prev) => ({
      ...prev,
      safetyReports: [report, ...prev.safetyReports],
      safetyBlocks: blockItem ? [blockItem, ...prev.safetyBlocks] : prev.safetyBlocks,
    }));
    showToast('Safety report submitted to Khelvexa moderation team.');
  };

  const handleUpdateVerificationStatus = async (
    item: VerificationQueueItem,
    status: VerificationQueueItem['status'],
    adminDecisionNote?: string
  ) => {
    if (session?.role !== 'admin') return;

    if (
      item.subjectUid &&
      status !== 'Pending Review' &&
      status !== 'pending' &&
      status !== 'READY_FOR_ADMIN_CHECK' &&
      status !== 'FLAGGED_FOR_ADMIN_REVIEW'
    ) {
      try {
        await adminDecisionOnVerification({
          adminUid: session.uid,
          adminEmail: session.email,
          verificationId: item.id,
          subjectUid: item.subjectUid,
          subjectRole: item.subjectRole,
          decision: status,
          adminDecisionNote,
        });
      } catch (err) {
        showToast(
          err instanceof Error ? err.message : 'Unable to update Firestore verification record.'
        );
        return;
      }
    }

    const nextUserVerificationStatus: AccountVerificationStatus | null =
      status === 'Approved'
        ? 'APPROVED'
        : status === 'Under Review'
          ? 'UNDER_REVIEW'
          : status === 'Additional Information Required' || status === 'Needs Info'
            ? 'ADDITIONAL_INFO_REQUIRED'
            : status === 'Suspended'
              ? 'SUSPENDED'
              : status === 'Rejected'
                ? 'REJECTED'
                : null;

    setState((prev) => ({
      ...prev,
      verificationQueue: prev.verificationQueue.map((q) =>
        q.id === item.id
          ? {
              ...q,
              status,
              ...(adminDecisionNote !== undefined ? { adminDecisionNote } : {}),
              reviewedByUid: session.uid,
              reviewedByEmail: session.email,
            }
          : q
      ),
      adminUsers:
        item.subjectUid &&
        nextUserVerificationStatus &&
        (item.subjectRole === 'scout' || item.subjectRole === 'organiser')
          ? prev.adminUsers.map((u) =>
              u.uid === item.subjectUid
                ? {
                    ...u,
                    verificationStatus: nextUserVerificationStatus,
                    canPublishPaidEvents:
                      item.subjectRole === 'organiser' && status === 'Approved',
                  }
                : u
            )
          : prev.adminUsers,
    }));
    if (item.subjectRole === 'organiser' && status === 'Approved') {
      showToast(
        'Event Organiser approved. Submitted events still require separate approval in Event Approvals.'
      );
    } else {
      showToast(`Verification record updated to ${status}.`);
    }
  };

  const handleAdminUpdateUserStatus = async (params: {
    uid: string;
    role: UserRole;
    verificationStatus: AccountVerificationStatus;
  }) => {
    if (session?.role !== 'admin') return;
    await adminUpdateUserStatus({
      ...params,
      adminUid: session.uid,
      adminEmail: session.email,
    });
    setState((prev) => ({
      ...prev,
      adminUsers: prev.adminUsers.map((u) =>
        u.uid === params.uid
          ? {
              ...u,
              verificationStatus: params.verificationStatus,
              canPublishPaidEvents:
                params.role === 'organiser' && params.verificationStatus === 'APPROVED',
            }
          : u
      ),
    }));
    showToast(`Account status updated to ${params.verificationStatus}.`);
  };

  const handleAdminModerateEvent = async (params: {
    eventId: string;
    moderationStatus: SportsEvent['moderationStatus'];
    isFeatured: boolean;
    isSponsored: boolean;
  }) => {
    if (session?.role !== 'admin') return;
    const target = state.events.find((e) => e.id === params.eventId);
    if (
      target &&
      target.packageTier !== 'basic' &&
      target.paymentStatus !== 'PAID_VERIFIED' &&
      (params.isFeatured || params.isSponsored)
    ) {
      showToast('Paid promotions cannot be activated until payment verification is confirmed.');
      return;
    }

    try {
      await adminModerateEventInFirestore({
        ...params,
        adminUid: session.uid,
        adminEmail: session.email,
      });
    } catch (err) {
      let readable = 'Unable to update event moderation status in Firestore.';
      if (err instanceof Error) {
        try {
          const parsed = JSON.parse(err.message) as { error?: string };
          readable = parsed.error || err.message;
        } catch {
          readable = err.message;
        }
      }
      showToast(readable);
      throw new Error(readable);
    }
    setState((prev) => ({
      ...prev,
      events: prev.events.map((e) =>
        e.id === params.eventId
          ? {
              ...e,
              moderationStatus: params.moderationStatus,
              isPublished: params.moderationStatus === 'APPROVED',
              isFeatured: params.isFeatured,
              isSponsored: params.isSponsored,
              verifiedEvent: params.moderationStatus === 'APPROVED',
            }
          : e
      ),
    }));
    showToast(
      params.moderationStatus === 'APPROVED'
        ? 'Event approved and published to the public Khelvexa Events page!'
        : `Event updated to ${params.moderationStatus}.`
    );
  };

  const handleAdminModeratePost = async (
    postId: string,
    moderationStatus: 'ACTIVE' | 'HIDDEN_BY_ADMIN'
  ) => {
    if (session?.role !== 'admin') return;
    await adminSetPostModerationStatus(postId, moderationStatus, session.uid);
    setState((prev) => ({
      ...prev,
      posts: prev.posts.map((p) => (p.id === postId ? { ...p, moderationStatus } : p)),
    }));
    showToast(`Post status set to ${moderationStatus}.`);
  };

  const handleAdminResolveReport = async (
    reportId: string,
    status: 'RESOLVED' | 'DISMISSED'
  ) => {
    if (session?.role !== 'admin') return;
    await adminResolveSafetyReport(reportId, status, session.uid);
    setState((prev) => ({
      ...prev,
      safetyReports: prev.safetyReports.map((r) => (r.id === reportId ? { ...r, status } : r)),
    }));
    showToast(`Report marked as ${status}.`);
  };

  const handleSavePackagePricing = async (config: PackagePricingConfig) => {
    if (!session || session.role !== 'admin') return;
    await adminSavePackagePricing(session.uid, config, session.email);
    setState((prev) => ({
      ...prev,
      packagePricing: { ...config, updatedAt: 'Just now' },
    }));
    showToast('Updated platform monetisation package pricing.');
  };

  const handleAdminUpdatePaymentStatus = async (params: {
    paymentId: string;
    status: PaymentRecordItem['status'];
  }) => {
    if (!session || session.role !== 'admin') return;
    await adminUpdatePaymentStatusInFirestore({
      adminUid: session.uid,
      adminEmail: session.email,
      paymentId: params.paymentId,
      status: params.status,
    });
    const matchedPayment = state.payments.find((p) => p.id === params.paymentId);
    setState((prev) => ({
      ...prev,
      payments: prev.payments.map((p) =>
        p.id === params.paymentId ? { ...p, status: params.status } : p
      ),
      events:
        params.status === 'VERIFIED' && matchedPayment
          ? prev.events.map((e) =>
              e.id === matchedPayment.eventId ? { ...e, paymentStatus: 'PAID_VERIFIED' } : e
            )
          : prev.events,
    }));
    showToast(`Payment record updated to ${params.status}.`);
  };

  const publishedEvents = useMemo(
    () =>
      state.events.filter(
        (evt) => evt.moderationStatus === 'APPROVED' && evt.isPublished !== false
      ),
    [state.events]
  );

  const visibleSavedEventIds = session?.role === 'athlete' ? state.savedEventIds : [];

  const liveInspectedEvent = useMemo(() => {
    if (!inspectedEvent) return null;
    return state.events.find((e) => e.id === inspectedEvent.id) ?? inspectedEvent;
  }, [inspectedEvent, state.events]);

  return (
    <MotionConfig reducedMotion={userSettings.accessibility.reducedMotion ? 'always' : 'user'}>
      <div className="min-h-screen bg-[#F6F8F5] text-[#111615] dark:bg-[#080C0D] dark:text-[#F5F7F4] transition-colors duration-200">
        <Navbar
          activeRoute={route}
          onNavigate={(r) => navigateTo(r)}
          unreadNotifications={unreadNotifications}
          onOpenNotifications={() => setNotificationsOpen(true)}
          onOpenLoginSelector={handleOpenLoginSelector}
          onOpenAthleteRegister={handleOpenAthleteRegister}
          onLogout={handleLogout}
          session={session}
          activeAthlete={activeAthlete}
          resolvedTheme={resolvedTheme}
          onCycleTheme={handleSetTheme}
          onOpenProtectedWorkspace={() => {
            if (!session) {
              handleOpenLoginSelector();
              return;
            }
            navigateTo('dashboard', session.role);
          }}
        />

        <main>
          <AnimatePresence mode="wait">
            <motion.div
              key={`${route}-${protectedRouteRole}`}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.22 }}
            >
              {route === 'home' && (
                <>
                  <HeroSection
                    activeAthlete={loadedAthlete}
                    featuredEvent={publishedEvents[0]}
                    onCreateProfile={handleOpenAthleteRegister}
                    onExploreEvents={() => navigateTo('events')}
                    onOpenDashboard={(tab = 'dashboard') => {
                      setDashboardTab(tab);
                      if (!session) {
                        handleOpenLoginSelector();
                        return;
                      }
                      navigateTo('dashboard', session.role);
                    }}
                    onApplyEvent={handleApplyEvent}
                    themeMode={state.theme}
                    onSetTheme={handleSetTheme}
                    onNavigate={(r) => navigateTo(r)}
                  />
                  <LandingSections
                    athletes={state.athletes}
                    posts={state.posts}
                    events={publishedEvents}
                    savedEventIds={visibleSavedEventIds}
                    onNavigate={(r) => navigateTo(r)}
                    onSelectSportFilter={(sport) => {
                      setDiscoverSportFilter(sport);
                      navigateTo('discover');
                    }}
                    onCreateProfile={handleOpenAthleteRegister}
                    onInspectAthlete={(athlete) => setInspectedAthlete(athlete)}
                    onToggleLike={handleToggleLike}
                    onApplyEvent={handleApplyEvent}
                    onToggleSaveEvent={handleToggleSaveEvent}
                    onInspectEvent={(evt) => setInspectedEvent(evt)}
                    onSwitchRoleAndOpenDashboard={(targetRole) => {
                      if (session && session.role === targetRole) {
                        navigateTo('dashboard', targetRole);
                      } else {
                        handleOpenLoginSelector();
                      }
                    }}
                    themeMode={state.theme}
                    onSetTheme={handleSetTheme}
                  />
                </>
              )}

              {route === 'community' && (
                <CommunityView
                  posts={state.posts}
                  activeAthlete={activeAthlete}
                  events={publishedEvents}
                  session={session}
                  blockedUids={blockedUids}
                  onRequireAuth={handleOpenLoginSelector}
                  onAddPost={handleAddPost}
                  onEditPost={handleEditPost}
                  onDeletePost={handleDeletePost}
                  onToggleLike={handleToggleLike}
                  onSharePost={handleSharePost}
                  onToggleBookmark={handleToggleBookmark}
                  onAddComment={handleAddComment}
                  onReportTarget={(target) => setSafetyReportTarget(target)}
                />
              )}

              {route === 'discover' && (
                <DiscoverView
                  athletes={state.athletes}
                  initialSportFilter={discoverSportFilter}
                  shortlistedIds={state.shortlistedIds}
                  session={session}
                  onToggleShortlist={handleToggleShortlist}
                  onInspectAthlete={(athlete) => setInspectedAthlete(athlete)}
                  onOpenContactRequest={(athlete) => setContactTargetAthlete(athlete)}
                  onRequestAuth={handleOpenLoginSelector}
                />
              )}

              {route === 'events' && (
                <EventsView
                  events={publishedEvents}
                  savedEventIds={visibleSavedEventIds}
                  session={session}
                  onApplyEvent={handleApplyEvent}
                  onToggleSaveEvent={handleToggleSaveEvent}
                  onInspectEvent={(evt) => setInspectedEvent(evt)}
                  onOpenOrganiserStudio={() => {
                    if (session) {
                      setDashboardTab(session.role === 'scout' ? 'events' : 'studio');
                      navigateTo('dashboard', session.role);
                    }
                  }}
                  onRequireOrganiserAuth={handleOpenLoginSelector}
                />
              )}

              {route === 'how-it-works' && (
                <HowItWorksView
                  onCreateProfile={handleOpenAthleteRegister}
                  onSwitchRoleAndOpenDashboard={(targetRole) => {
                    if (session && session.role === targetRole) {
                      navigateTo('dashboard', targetRole);
                    } else {
                      handleOpenLoginSelector();
                    }
                  }}
                />
              )}

              {route === 'about' && <AboutView onNavigate={(r) => navigateTo(r)} />}

              {route === 'dashboard' && !authReady && (
                <div className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-6">
                  <div className="h-10 w-72 rounded-xl bg-[#DCE3DC]/50 dark:bg-[#151D1E] animate-pulse" />
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div className="h-28 rounded-2xl bg-[#DCE3DC]/50 dark:bg-[#151D1E] animate-pulse" />
                    <div className="h-28 rounded-2xl bg-[#DCE3DC]/50 dark:bg-[#151D1E] animate-pulse" />
                    <div className="h-28 rounded-2xl bg-[#DCE3DC]/50 dark:bg-[#151D1E] animate-pulse" />
                  </div>
                </div>
              )}

              {route === 'dashboard' && authReady && (
                <Suspense
                  fallback={
                    <div className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-6">
                      <div className="h-10 w-72 rounded-xl bg-[#DCE3DC]/50 dark:bg-[#151D1E] animate-pulse" />
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        <div className="h-28 rounded-2xl bg-[#DCE3DC]/50 dark:bg-[#151D1E] animate-pulse" />
                        <div className="h-28 rounded-2xl bg-[#DCE3DC]/50 dark:bg-[#151D1E] animate-pulse" />
                        <div className="h-28 rounded-2xl bg-[#DCE3DC]/50 dark:bg-[#151D1E] animate-pulse" />
                      </div>
                    </div>
                  }
                >
                <DashboardView
                  routeGroupRole={protectedRouteRole}
                  session={session}
                  onOpenAuthForRole={handleOpenLoginSelector}
                  onLogout={handleLogout}
                  onResendVerification={resendVerificationEmail}
                  onRefreshVerification={async () => {
                    const updated = await refreshVerificationStatus();
                    if (updated) {
                      setSession(updated);
                      if (updated.role === 'athlete') {
                        setState((prev) => ({
                          ...prev,
                          athletes: prev.athletes.map((a) =>
                            a.id === updated.uid
                              ? { ...a, emailVerified: updated.emailVerified, verified: updated.emailVerified }
                              : a
                          ),
                        }));
                      }
                      if (updated.emailVerified) {
                        showToast('Email verified! Full workspace privileges unlocked.');
                      } else {
                        showToast('Email still pending verification. Please check your inbox.');
                      }
                    }
                  }}
                  initialTab={dashboardTab}
                  activeAthlete={activeAthlete}
                  athletes={state.athletes}
                  usersList={state.adminUsers}
                  events={state.events}
                  savedEventIds={visibleSavedEventIds}
                  eventRegistrations={state.eventRegistrations}
                  posts={state.posts}
                  notifications={state.notifications}
                  shortlistedIds={state.shortlistedIds}
                  contactRequests={state.contactRequests}
                  safetyReports={state.safetyReports}
                  blockedUids={blockedUids}
                  payments={state.payments}
                  auditLogs={state.auditLogs}
                  packagePricing={state.packagePricing}
                  razorpayConfigured={razorpayConfigured}
                  verificationQueue={state.verificationQueue}
                  scoutVerificationTicket={scoutTicket}
                  onScoutTicketUpdated={(ticket) => {
                    setScoutTicket(ticket);
                    setState((prev) => ({
                      ...prev,
                      verificationQueue: prev.verificationQueue.map((q) =>
                        q.id === ticket.id ? ticket : q
                      ),
                    }));
                  }}
                  settings={userSettings}
                  onUpdateSettings={handleUpdateUserSettings}
                  onSetTheme={handleSetTheme}
                  onClearLocalCache={handleClearLocalCache}
                  onExportUserData={handleExportUserData}
                  onSessionUpdated={(updated) => {
                    setSession(updated);
                    if (updated.role === 'athlete') {
                      setState((prev) => {
                        const idx = prev.athletes.findIndex((a) => a.id === updated.uid);
                        const merged = buildAthleteProfileFromSession(
                          updated,
                          idx >= 0 ? prev.athletes[idx] : undefined
                        );
                        return {
                          ...prev,
                          athletes:
                            idx >= 0
                              ? prev.athletes.map((a) => (a.id === updated.uid ? merged : a))
                              : [merged, ...prev.athletes],
                        };
                      });
                    }
                  }}
                  onLogPerformance={handleLogPerformance}
                  onAddTrainingLog={handleAddTrainingLog}
                  onAddAchievement={handleAddAchievement}
                  onAddCompetitionRecord={handleAddCompetitionRecord}
                  onAddPerformanceVideo={handleAddPerformanceVideo}
                  onUpdateProfile={handleUpdateProfile}
                  onRespondContactRequest={handleRespondContactRequest}
                  onApplyEvent={handleApplyEvent}
                  onToggleSaveEvent={handleToggleSaveEvent}
                  onInspectEvent={(evt) => setInspectedEvent(evt)}
                  onCreateEvent={handleCreateEvent}
                  onUpdateEvent={handleUpdateEvent}
                  onUpdateRegistrationStatus={handleUpdateRegistrationStatus}
                  onToggleShortlist={handleToggleShortlist}
                  onInspectAthlete={(athlete) => setInspectedAthlete(athlete)}
                  onOpenContactRequest={(athlete) => setContactTargetAthlete(athlete)}
                  onMarkNotificationRead={(id) =>
                    setState((prev) => ({
                      ...prev,
                      notifications: prev.notifications.map((n) =>
                        n.id === id ? { ...n, read: true } : n
                      ),
                    }))
                  }
                  onMarkAllNotificationsRead={() =>
                    setState((prev) => ({
                      ...prev,
                      notifications: prev.notifications.map((n) => ({ ...n, read: true })),
                    }))
                  }
                  onAddPost={handleAddPost}
                  onEditPost={handleEditPost}
                  onDeletePost={handleDeletePost}
                  onToggleLike={handleToggleLike}
                  onSharePost={handleSharePost}
                  onToggleBookmark={handleToggleBookmark}
                  onAddComment={handleAddComment}
                  onReportTarget={(target) => setSafetyReportTarget(target)}
                  onUpdateVerificationStatus={handleUpdateVerificationStatus}
                  onUpdateUserStatus={handleAdminUpdateUserStatus}
                  onModerateEvent={handleAdminModerateEvent}
                  onModeratePost={handleAdminModeratePost}
                  onResolveReport={handleAdminResolveReport}
                  onSavePackagePricing={handleSavePackagePricing}
                  onUpdatePaymentStatus={handleAdminUpdatePaymentStatus}
                  onNavigate={(r) => navigateTo(r)}
                  onOpenAuthorizedWorkspace={() => {
                    if (session) {
                      navigateTo('dashboard', session.role);
                    }
                  }}
                />
                </Suspense>
              )}
            </motion.div>
          </AnimatePresence>
        </main>

        {authModalOpen && (
          <Suspense fallback={null}>
            <AuthExperience
              open={authModalOpen}
              initialStage={authInitialStage}
              lockToAthlete={authLockAthlete}
              authPromptMessage={authPromptMessage}
              onClose={() => {
                pendingEventActionRef.current = null;
                setAuthLockAthlete(false);
                setAuthPromptMessage(null);
                setAuthModalOpen(false);
              }}
              onAuthenticated={handleAuthenticated}
            />
          </Suspense>
        )}

        <NotificationsDrawer
          open={notificationsOpen}
          notifications={state.notifications}
          onClose={() => setNotificationsOpen(false)}
          onMarkAllRead={() =>
            setState((prev) => ({
              ...prev,
              notifications: prev.notifications.map((n) => ({ ...n, read: true })),
            }))
          }
          onSelectNotification={(targetRoute, id) => {
            setState((prev) => ({
              ...prev,
              notifications: prev.notifications.map((n) =>
                n.id === id ? { ...n, read: true } : n
              ),
            }));
            setNotificationsOpen(false);
            navigateTo(targetRoute);
          }}
        />

        <AthleteInspectorModal
          athlete={inspectedAthlete}
          shortlisted={
            inspectedAthlete ? state.shortlistedIds.includes(inspectedAthlete.id) : false
          }
          session={session}
          onClose={() => setInspectedAthlete(null)}
          onToggleShortlist={handleToggleShortlist}
          onOpenContactRequest={(athlete) => setContactTargetAthlete(athlete)}
          onOpenSafetyReport={(target) => setSafetyReportTarget(target)}
        />

        <EventDetailsModal
          event={liveInspectedEvent}
          isSaved={
            liveInspectedEvent ? visibleSavedEventIds.includes(liveInspectedEvent.id) : false
          }
          onClose={() => setInspectedEvent(null)}
          onToggleSave={handleToggleSaveEvent}
          onApplyEvent={handleApplyEvent}
          onReportEvent={(evt) => {
            setInspectedEvent(null);
            setSafetyReportTarget({
              targetType: 'event',
              targetId: evt.id,
              targetLabel: evt.title,
            });
          }}
        />

        <ContactRequestModal
          athlete={contactTargetAthlete}
          onClose={() => setContactTargetAthlete(null)}
          onSubmit={handleSendContactRequest}
        />

        <SafetyReportModal
          target={safetyReportTarget}
          onClose={() => setSafetyReportTarget(null)}
          onSubmitReport={handleSubmitSafetyReport}
        />

        <AnimatePresence>
          {toastMessage && (
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 16 }}
              className="fixed bottom-18 md:bottom-6 right-4 sm:right-6 z-50 flex items-center gap-2.5 px-4 py-3 rounded-xl border border-[#4A6B00] dark:border-[#C6FF32] bg-[#151D1E] text-[#F5F7F4] text-xs font-semibold shadow-2xl"
            >
              <CheckCircle2 className="w-4 h-4 text-[#C6FF32] shrink-0" />
              <span>{toastMessage}</span>
            </motion.div>
          )}
        </AnimatePresence>
        <OfflineIndicator />
      </div>
    </MotionConfig>
  );
}
