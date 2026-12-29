import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Calendar,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  Phone,
  Search,
  ShieldCheck,
  Trophy,
  Upload,
  X,
} from 'lucide-react';
import {
  ATHLETICS_DISCIPLINE_GROUPS,
  AthleteAuthMethod,
  AthleteGender,
  AuthenticatedSession,
  ScoutDocumentAttachment,
  ScoutVerificationPath,
  SUPPORTED_SPORTS,
  SupportedSport,
  toStringArray,
  UserRole,
  validateEmailDomain,
} from '../types/khelvexa';
import {
  cancelIncompleteGoogleAthleteOnboarding,
  completeGoogleAthleteRegistration,
  computeAgeAndGroup,
  GoogleAthleteOnboardingPayload,
  initiateAthleteGoogleSignIn,
  normalizePhoneE164,
  refreshVerificationStatus,
  registerAthleteWithEmailPassword,
  registerOrganiserAccount,
  registerScoutAccount,
  resendVerificationEmail,
  sendPasswordReset,
  signInWithRoleEmailPassword,
  signInWithRoleGoogle,
} from '../services/authService';
import { compressImageFileToDataUrl } from '../services/platformService';
import {
  buildCompressedAvatarPreview,
  runVerifyAndDiscardPrecheck,
  ZeroStorageVerificationReport,
} from '../services/storageService';
import { KhelvexaLogoMark } from './BrandMark';

interface AuthExperienceProps {
  open: boolean;
  initialStage: 'select' | 'athlete-login' | 'athlete-register';
  lockToAthlete?: boolean;
  authPromptMessage?: string | null;
  onClose: () => void;
  onAuthenticated: (session: AuthenticatedSession) => void;
}

const ROLE_CARDS: Array<{
  role: UserRole;
  kicker: string;
  title: string;
  description: string;
  Icon: React.ComponentType<{ className?: string }>;
}> = [
  {
    role: 'athlete',
    kicker: 'ATHLETE',
    title: 'Athlete Login',
    description:
      'Access your sports identity, achievements, performance, community and events.',
    Icon: Trophy,
  },
  {
    role: 'scout',
    kicker: 'SCOUT',
    title: 'Scout Login',
    description: 'Discover talented athletes and explore verified sporting profiles.',
    Icon: Search,
  },
  {
    role: 'organiser',
    kicker: 'EVENT ORGANISER',
    title: 'Event Organiser Login',
    description: 'Publish tournaments, competitions, trials and sporting opportunities.',
    Icon: Calendar,
  },
  {
    role: 'admin',
    kicker: 'ADMINISTRATOR',
    title: 'Admin Login',
    description: 'Secure platform administration, verification and moderation.',
    Icon: ShieldCheck,
  },
];

export function AuthExperience({
  open,
  initialStage,
  lockToAthlete = false,
  authPromptMessage = null,
  onClose,
  onAuthenticated,
}: AuthExperienceProps) {
  const prefersReduced = useReducedMotion();
  const [selectedRole, setSelectedRole] = useState<UserRole | null>(
    initialStage === 'athlete-register' || initialStage === 'athlete-login' ? 'athlete' : null
  );
  const [authTab, setAuthTab] = useState<'login' | 'register' | 'forgot'>(
    initialStage === 'athlete-register' ? 'register' : 'login'
  );

  // Shared login & reset fields
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberSession, setRememberSession] = useState(true);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  // Athlete Registration Fields
  const [athName, setAthName] = useState('');
  const [athEmail, setAthEmail] = useState('');
  const [athPhone, setAthPhone] = useState('');
  const [athPassword, setAthPassword] = useState('');
  const [athConfirmPassword, setAthConfirmPassword] = useState('');
  const [athDob, setAthDob] = useState('');
  const [athGender, setAthGender] = useState<AthleteGender>('Male');
  const [athState, setAthState] = useState('Karnataka');
  const [athDistrict, setAthDistrict] = useState('');
  const [athCity, setAthCity] = useState('');
  const [athSport, setAthSport] = useState<SupportedSport>('100m Sprint');
  const [athPosition, setAthPosition] = useState('');
  const [athCategory, setAthCategory] = useState('Independent Athlete');
  const [athClub, setAthClub] = useState('');
  const [athPersonalBest, setAthPersonalBest] = useState('');
  const [athBio, setAthBio] = useState('');
  const [athPhotoUrl, setAthPhotoUrl] = useState<string | undefined>(undefined);
  const [athPhotoFile, setAthPhotoFile] = useState<File | undefined>(undefined);

  // Dual Athlete Registration Method & Onboarding States (Billing-Free: Google Sign-In or Email & Password)
  const [athRegisterMethod, setAthRegisterMethod] = useState<AthleteAuthMethod>('email_password');
  const [pendingGoogleAthlete, setPendingGoogleAthlete] =
    useState<GoogleAthleteOnboardingPayload | null>(null);
  const [pendingVerificationSession, setPendingVerificationSession] =
    useState<AuthenticatedSession | null>(null);

  // Scout Registration Fields
  const [sctName, setSctName] = useState('');
  const [sctEmail, setSctEmail] = useState('');
  const [sctPhone, setSctPhone] = useState('');
  const [sctPassword, setSctPassword] = useState('');
  const [sctLocation, setSctLocation] = useState('');
  const [sctSport, setSctSport] = useState<SupportedSport>('100m Sprint');
  const [sctExpertise, setSctExpertise] = useState<SupportedSport[]>(['100m Sprint']);
  const [sctPath, setSctPath] = useState<ScoutVerificationPath>('independent');
  const [sctDesignation, setSctDesignation] = useState('');
  const [sctGeoCoverage, setSctGeoCoverage] = useState('');
  const [sctExperience, setSctExperience] = useState('');
  const [sctOrg, setSctOrg] = useState('');
  const [sctIdDoc, setSctIdDoc] = useState('');
  const [sctAuthLetterRef, setSctAuthLetterRef] = useState('');
  const [sctSupportingCreds, setSctSupportingCreds] = useState('');
  const [sctEvidence, setSctEvidence] = useState('');
  const [sctPhotoUrl, setSctPhotoUrl] = useState<string | undefined>(undefined);
  const [sctAttachment, setSctAttachment] = useState<ScoutDocumentAttachment | undefined>(undefined);
  const [sctAchievementsText, setSctAchievementsText] = useState('');
  const [sctCertificationsText, setSctCertificationsText] = useState('');
  const [sctZeroReport, setSctZeroReport] = useState<ZeroStorageVerificationReport | null>(null);
  const [resendCooldownSec, setResendCooldownSec] = useState(0);

  useEffect(() => {
    if (resendCooldownSec <= 0) return;
    const timer = window.setTimeout(() => {
      setResendCooldownSec((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [resendCooldownSec]);

  // Organiser Registration Fields
  const [orgPersonName, setOrgPersonName] = useState('');
  const [orgEmail, setOrgEmail] = useState('');
  const [orgPhone, setOrgPhone] = useState('');
  const [orgPassword, setOrgPassword] = useState('');
  const [orgName, setOrgName] = useState('');
  const [orgCategory, setOrgCategory] = useState('Registered Sports Club');
  const [orgLocation, setOrgLocation] = useState('');
  const [orgIdDoc, setOrgIdDoc] = useState('');
  const [orgProof, setOrgProof] = useState('');
  const [orgExperience, setOrgExperience] = useState('');

  const clearCredentialFields = () => {
    setEmail('');
    setPassword('');
    setShowPassword(false);
    setAthEmail('');
    setAthPassword('');
    setAthConfirmPassword('');
    setOrgEmail('');
    setOrgPassword('');
    setSctEmail('');
    setSctPassword('');
  };

  useEffect(() => {
    if (open) {
      setErrorMsg(null);
      setInfoMsg(null);
      clearCredentialFields();
      setPendingGoogleAthlete(null);
      setPendingVerificationSession(null);
      setAthRegisterMethod('email_password');
      if (initialStage === 'athlete-register') {
        setSelectedRole('athlete');
        setAuthTab('register');
      } else if (initialStage === 'athlete-login') {
        setSelectedRole('athlete');
        setAuthTab('login');
      } else {
        setSelectedRole(null);
        setAuthTab('login');
      }
    }
  }, [open, initialStage]);

  const handleClosePortal = () => {
    if (pendingGoogleAthlete) {
      void cancelIncompleteGoogleAthleteOnboarding();
      setPendingGoogleAthlete(null);
    }
    setPendingVerificationSession(null);
    clearCredentialFields();
    onClose();
  };

  const handleSelectRoleCard = (role: UserRole) => {
    setErrorMsg(null);
    setInfoMsg(null);
    clearCredentialFields();
    setPendingGoogleAthlete(null);
    setPendingVerificationSession(null);
    setAthRegisterMethod('email_password');
    setSelectedRole(role);
    setAuthTab('login');
  };

  const handleBackToSelect = () => {
    if (pendingGoogleAthlete) {
      void cancelIncompleteGoogleAthleteOnboarding();
      setPendingGoogleAthlete(null);
    }
    setPendingVerificationSession(null);
    setErrorMsg(null);
    setInfoMsg(null);
    clearCredentialFields();
    setSelectedRole(null);
    setAuthTab('login');
  };

  const handleRoleEmailLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRole) return;
    setErrorMsg(null);
    setInfoMsg(null);
    setLoading(true);
    try {
      const session = await signInWithRoleEmailPassword({
        email,
        password,
        rememberSession,
        expectedRole: selectedRole,
      });
      onAuthenticated(session);
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to sign in.');
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    if (!selectedRole) return;
    setErrorMsg(null);
    setInfoMsg(null);
    setLoading(true);
    try {
      if (selectedRole === 'athlete') {
        const outcome = await initiateAthleteGoogleSignIn({ rememberSession });
        if (outcome.status === 'authenticated') {
          onAuthenticated(outcome.session);
          onClose();
        } else {
          setPendingGoogleAthlete(outcome.googleUser);
          setAthName(outcome.googleUser.displayName);
          setAthEmail(outcome.googleUser.email);
          if (outcome.googleUser.photoUrl && !athPhotoUrl) {
            setAthPhotoUrl(outcome.googleUser.photoUrl);
          }
          setAthRegisterMethod('google');
          setAuthTab('register');
          setInfoMsg(
            `Google account (${outcome.googleUser.email}) authenticated. Complete your mandatory athlete details and mobile number below to finish registration.`
          );
        }
        return;
      }

      const session = await signInWithRoleGoogle({
        rememberSession,
        expectedRole: selectedRole,
      });
      onAuthenticated(session);
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Google Sign-In failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleCancelGoogleOnboarding = async () => {
    setErrorMsg(null);
    setInfoMsg(null);
    await cancelIncompleteGoogleAthleteOnboarding();
    setPendingGoogleAthlete(null);
    setAthEmail('');
    setAthRegisterMethod('email_password');
  };

  const handleForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);
    if (!email.trim()) {
      setErrorMsg('Please enter your registered account email address.');
      return;
    }
    setLoading(true);
    try {
      await sendPasswordReset(email);
      setInfoMsg(
        `Password reset link sent to ${email.trim()}. Check your inbox (and spam folder) and follow the Firebase link to set a new password.`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not send reset email.');
    } finally {
      setLoading(false);
    }
  };

  const handleAthletePhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setErrorMsg(null);
    const file = e.target.files?.[0];
    if (!file) {
      setAthPhotoUrl(undefined);
      setAthPhotoFile(undefined);
      return;
    }
    try {
      const compressed = await compressImageFileToDataUrl(file);
      setAthPhotoUrl(compressed);
      setAthPhotoFile(file);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to process athlete photograph.');
    }
  };

  const handleAthleteRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);

    const isGoogleFlow = Boolean(pendingGoogleAthlete);
    const normalizedPhone = normalizePhoneE164(athPhone);
    if (!normalizedPhone) {
      setErrorMsg(
        'Enter a valid 10-digit Indian mobile number (e.g. 9876543210) or international E.164 format (+919876543210).'
      );
      return;
    }

    if (!isGoogleFlow) {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(athEmail.trim())) {
        setErrorMsg('Please enter a valid email address for Email & Password registration.');
        return;
      }
      if (athPassword.length < 6) {
        setErrorMsg('Password must be at least 6 characters long.');
        return;
      }
      if (athPassword !== athConfirmPassword) {
        setErrorMsg('Password and Confirm Password do not match.');
        return;
      }
    }

    const dobCheck = computeAgeAndGroup(athDob);
    if (!dobCheck.valid) {
      setErrorMsg(dobCheck.error || 'Please enter a valid Date of Birth (ages 5–95).');
      return;
    }

    if (!isGoogleFlow) {
      const emailCheck = validateEmailDomain(athEmail);
      if (!emailCheck.valid) {
        setErrorMsg(emailCheck.error || 'Please enter a valid email address.');
        return;
      }
    }

    setLoading(true);
    try {
      let resolvedPhotoUrl = athPhotoUrl;
      if (athPhotoFile && !resolvedPhotoUrl) {
        resolvedPhotoUrl = await buildCompressedAvatarPreview(athPhotoFile);
      }

      if (isGoogleFlow && pendingGoogleAthlete) {
        const session = await completeGoogleAthleteRegistration({
          fullName: athName.trim() || pendingGoogleAthlete.displayName,
          email: pendingGoogleAthlete.email,
          phone: normalizedPhone,
          authMethod: 'google',
          dateOfBirth: athDob,
          gender: athGender,
          state: athState,
          district: athDistrict.trim() || athCity.trim(),
          city: athCity,
          sport: athSport,
          playingPosition: athPosition,
          athleteCategory: athCategory,
          club: athClub || undefined,
          personalBest: athPersonalBest.trim() || undefined,
          bio: athBio.trim() || undefined,
          photoUrl: resolvedPhotoUrl,
        });
        setPendingGoogleAthlete(null);
        onAuthenticated(session);
        onClose();
        return;
      }

      const session = await registerAthleteWithEmailPassword({
        fullName: athName,
        email: athEmail.trim(),
        phone: normalizedPhone,
        password: athPassword,
        authMethod: 'email_password',
        dateOfBirth: athDob,
        gender: athGender,
        state: athState,
        district: athDistrict.trim() || athCity.trim(),
        city: athCity,
        sport: athSport,
        playingPosition: athPosition,
        athleteCategory: athCategory,
        club: athClub || undefined,
        personalBest: athPersonalBest.trim() || undefined,
        bio: athBio.trim() || undefined,
        photoUrl: resolvedPhotoUrl,
      });
      setPendingVerificationSession(session);
      setInfoMsg(
        `Account created! A Firebase email verification link has been sent to ${session.email}.`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Athlete registration failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleResendAthleteVerification = async () => {
    if (resendCooldownSec > 0) return;
    setErrorMsg(null);
    setLoading(true);
    try {
      await resendVerificationEmail();
      setResendCooldownSec(60);
      setInfoMsg(
        `Verification email re-sent to ${pendingVerificationSession?.email || athEmail}. Check your inbox and Spam folder.`
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to resend verification email.';
      if (msg.toLowerCase().includes('already sent')) {
        setResendCooldownSec(60);
      }
      setErrorMsg(msg);
    } finally {
      setLoading(false);
    }
  };

  const handleConfirmEmailAndEnter = async () => {
    setErrorMsg(null);
    setLoading(true);
    try {
      const refreshed = await refreshVerificationStatus();
      if (refreshed && refreshed.emailVerified) {
        setPendingVerificationSession(null);
        onAuthenticated(refreshed);
        onClose();
        return;
      }
      setErrorMsg(
        'Email is not verified yet in Firebase. Click the link sent to your inbox, then click Refresh Verification Status again.'
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to refresh verification status.');
    } finally {
      setLoading(false);
    }
  };

  const handleProceedUnverifiedToDashboard = () => {
    if (!pendingVerificationSession) return;
    const targetSession = pendingVerificationSession;
    setPendingVerificationSession(null);
    onAuthenticated(targetSession);
    onClose();
  };

  const handleScoutPhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setErrorMsg(null);
    const file = e.target.files?.[0];
    if (!file) {
      setSctPhotoUrl(undefined);
      return;
    }
    try {
      const compressed = await compressImageFileToDataUrl(file);
      setSctPhotoUrl(compressed);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to process scout photograph.');
    }
  };

  const toggleScoutExpertise = (sport: SupportedSport) => {
    setSctExpertise((prev) =>
      prev.includes(sport)
        ? prev.length > 1
          ? prev.filter((item) => item !== sport)
          : prev
        : [...prev, sport]
    );
  };

  const handleScoutDocChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setErrorMsg(null);
    const file = e.target.files?.[0];
    if (!file) {
      setSctAttachment(undefined);
      setSctZeroReport(null);
      return;
    }
    try {
      const report = await runVerifyAndDiscardPrecheck({
        file,
        applicantRole: 'scout',
        fullName: sctName.trim() || 'Scout Applicant',
        organisationName: sctOrg.trim() || undefined,
        identityDocRef: sctIdDoc.trim() || undefined,
      });
      setSctZeroReport(report);
      setSctAttachment({
        fileName: report.extractedDetails.fileName,
        mimeType: report.extractedDetails.mimeType,
        base64Data: '',
        sizeBytes: report.extractedDetails.byteSizeDiscarded,
      });
      setInfoMsg(
        `Zero-storage check complete (${report.status.replace(/_/g, ' ')}). Raw file immediately discarded — 0 bytes stored.`
      );
    } catch (err) {
      setSctAttachment(undefined);
      setSctZeroReport(null);
      setErrorMsg(err instanceof Error ? err.message : 'Unable to pre-check verification file.');
    }
  };

  const handleScoutRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const emailCheck = validateEmailDomain(sctEmail);
    if (!emailCheck.valid) {
      setErrorMsg(emailCheck.error || 'Please enter a valid email address.');
      return;
    }
    setLoading(true);
    try {
      const expertise = sctExpertise.includes(sctSport)
        ? sctExpertise
        : [sctSport, ...sctExpertise];
      const achievementsArr = toStringArray(sctAchievementsText);
      const certificationsArr = toStringArray(sctCertificationsText);
      const geoCoverageArr = toStringArray(sctGeoCoverage);
      const session = await registerScoutAccount({
        fullName: sctName,
        email: sctEmail,
        phone: sctPhone,
        password: sctPassword,
        location: sctLocation,
        sportSpecialisation: sctSport,
        scoutingExpertise: expertise,
        achievements: achievementsArr.length > 0 ? achievementsArr : undefined,
        certifications: certificationsArr.length > 0 ? certificationsArr : undefined,
        verificationPath: sctPath,
        designation: sctDesignation.trim() || undefined,
        geographicalCoverage: geoCoverageArr.length > 0 ? geoCoverageArr : undefined,
        experienceSummary: sctExperience,
        organisationName: sctOrg || undefined,
        identityDocRef: sctIdDoc,
        authorisationLetterRef: sctAuthLetterRef.trim() || undefined,
        supportingCredentials: sctSupportingCreds.trim() || undefined,
        professionalEvidence: sctEvidence,
        applicantPhotoUrl: sctPhotoUrl,
        documentAttachment: sctAttachment,
        zeroStorageReport: sctZeroReport
          ? {
              status: sctZeroReport.status,
              applicantRole: 'scout',
              extractedDetails: sctZeroReport.extractedDetails,
              consistencyChecks: sctZeroReport.consistencyChecks,
              suspiciousFlags: sctZeroReport.suspiciousFlags,
            }
          : undefined,
      });
      onAuthenticated(session);
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Scout registration failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleOrganiserRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setLoading(true);
    try {
      const session = await registerOrganiserAccount({
        fullName: orgPersonName,
        email: orgEmail,
        phone: orgPhone,
        password: orgPassword,
        organisationName: orgName || undefined,
        organiserCategory: orgCategory,
        location: orgLocation,
        identityDocRef: orgIdDoc,
        organisationProof: orgProof || undefined,
        experienceSummary: orgExperience,
      });
      onAuthenticated(session);
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Organiser registration failed.');
    } finally {
      setLoading(false);
    }
  };

  const activeMeta = ROLE_CARDS.find((r) => r.role === selectedRole) ?? null;

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.22 }}
          className="fixed inset-0 z-50 overflow-y-auto bg-[#F6F8F5]/95 dark:bg-[#080C0D]/95 backdrop-blur-xl"
        >
          <div className="min-h-screen max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-10 flex flex-col">
            {/* Top Bar inside Auth Experience */}
            <div className="flex items-center justify-between gap-4 pb-6 border-b border-[#DCE3DC] dark:border-[#293332]">
              <div className="flex items-center gap-2.5">
                <KhelvexaLogoMark className="w-6 h-6" />
                <span className="font-display text-2xl font-extrabold tracking-wide text-[#111615] dark:text-[#F5F7F4]">
                  KHELVEXA
                </span>
              </div>

              <button
                type="button"
                onClick={handleClosePortal}
                aria-label="Close authentication portal"
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-[#DCE3DC] dark:border-[#293332] bg-white dark:bg-[#151D1E] text-xs font-semibold text-[#111615] dark:text-[#F5F7F4] hover:border-[#4A6B00] dark:hover:border-[#C6FF32] transition-colors"
              >
                <X className="w-4 h-4" />
                Close
              </button>
            </div>

            <div className="flex-1 flex items-center justify-center py-8 sm:py-12">
              <AnimatePresence mode="wait">
                {/* ================= STAGE 1: 4-CARD ACCOUNT SELECTION ================= */}
                {!selectedRole ? (
                  <motion.div
                    key="role-selection"
                    initial={prefersReduced ? undefined : { opacity: 0, y: 16 }}
                    animate={prefersReduced ? undefined : { opacity: 1, y: 0 }}
                    exit={prefersReduced ? undefined : { opacity: 0, scale: 0.98 }}
                    transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
                    className="w-full space-y-8"
                  >
                    <div className="text-center max-w-2xl mx-auto space-y-2">
                      <p className="text-xs font-bold tracking-[0.2em] text-[#4A6B00] dark:text-[#C6FF32]">
                        SECURE ACCESS PORTAL
                      </p>
                      <h1 className="font-display text-3xl sm:text-5xl font-extrabold tracking-tight text-[#111615] dark:text-[#F5F7F4]">
                        CHOOSE YOUR KHELVEXA ACCOUNT
                      </h1>
                      <p className="text-sm sm:text-base text-[#4D5954] dark:text-[#9BA5A1]">
                        Select your role portal to sign in securely or register a new verified
                        profile.
                      </p>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                      {ROLE_CARDS.map((card, idx) => {
                        const Icon = card.Icon;
                        return (
                          <motion.button
                            key={card.role}
                            type="button"
                            onClick={() => handleSelectRoleCard(card.role)}
                            initial={prefersReduced ? undefined : { opacity: 0, y: 18 }}
                            animate={prefersReduced ? undefined : { opacity: 1, y: 0 }}
                            transition={{
                              duration: 0.35,
                              delay: idx * 0.06,
                              ease: [0.16, 1, 0.3, 1],
                            }}
                            whileHover={prefersReduced ? undefined : { y: -5, scale: 1.015 }}
                            whileTap={prefersReduced ? undefined : { scale: 0.99 }}
                            className="group relative text-left rounded-2xl p-6 sm:p-8 border border-[#4A6B00]/25 dark:border-[#C6FF32]/25 hover:border-[#4A6B00] dark:hover:border-[#C6FF32] bg-white/80 dark:bg-[#151D1E]/75 backdrop-blur-xl transition-all duration-200 hover:shadow-[0_0_32px_rgba(198,255,50,0.18)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C6FF32]"
                          >
                            <div className="flex items-start justify-between gap-4">
                              <div className="w-14 h-14 rounded-2xl border border-[#4A6B00]/25 dark:border-[#C6FF32]/30 bg-[#ECF0EA] dark:bg-[#101719] flex items-center justify-center text-[#4A6B00] dark:text-[#C6FF32] group-hover:bg-[#C6FF32] group-hover:text-[#080C0D] group-hover:scale-110 group-hover:rotate-3 transition-all duration-200">
                                <Icon className="w-7 h-7" />
                              </div>
                              <ArrowRight className="w-5 h-5 text-[#4D5954] dark:text-[#9BA5A1] group-hover:text-[#4A6B00] dark:group-hover:text-[#C6FF32] group-hover:translate-x-1 transition-all" />
                            </div>

                            <div className="mt-6">
                              <div className="text-[11px] font-bold tracking-[0.18em] text-[#4A6B00] dark:text-[#C6FF32]">
                                {card.kicker}
                              </div>
                              <h2 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-[#111615] dark:text-[#F5F7F4] mt-1">
                                {card.title}
                              </h2>
                              <p className="text-sm text-[#4D5954] dark:text-[#9BA5A1] mt-2 leading-relaxed">
                                {card.description}
                              </p>
                            </div>
                          </motion.button>
                        );
                      })}
                    </div>
                  </motion.div>
                ) : (
                  /* ================= STAGE 2: ROLE-SPECIFIC LOGIN & REGISTRATION ================= */
                  <motion.div
                    key={`role-auth-${selectedRole}`}
                    initial={prefersReduced ? undefined : { opacity: 0, scale: 0.97, y: 14 }}
                    animate={prefersReduced ? undefined : { opacity: 1, scale: 1, y: 0 }}
                    exit={prefersReduced ? undefined : { opacity: 0, scale: 0.97 }}
                    transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
                    className="w-full max-w-2xl rounded-2xl border border-[#4A6B00]/30 dark:border-[#C6FF32]/30 bg-white/95 dark:bg-[#151D1E]/95 backdrop-blur-xl p-6 sm:p-8 shadow-2xl"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3 pb-5 border-b border-[#DCE3DC] dark:border-[#293332]">
                      {!lockToAthlete ? (
                        <button
                          type="button"
                          onClick={handleBackToSelect}
                          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#4D5954] dark:text-[#9BA5A1] hover:text-[#111615] dark:hover:text-[#F5F7F4] transition-colors"
                        >
                          <ArrowLeft className="w-4 h-4" />
                          Back to Role Selection
                        </button>
                      ) : (
                        <span className="text-[11px] font-bold uppercase tracking-wider text-[#4A6B00] dark:text-[#C6FF32]">
                          Athlete Access Required
                        </span>
                      )}

                      {activeMeta && (
                        <div className="flex items-center gap-2 text-xs font-bold tracking-[0.14em] text-[#4A6B00] dark:text-[#C6FF32]">
                          <activeMeta.Icon className="w-4 h-4" />
                          <span>{activeMeta.kicker} PORTAL</span>
                        </div>
                      )}
                    </div>

                    {authPromptMessage && selectedRole === 'athlete' && (
                      <div className="mt-4 p-3.5 rounded-xl border border-[#4A6B00]/40 dark:border-[#C6FF32]/40 bg-[#C6FF32]/10 text-xs font-semibold text-[#111615] dark:text-[#F5F7F4] flex items-center gap-2.5">
                        <Trophy className="w-4 h-4 text-[#4A6B00] dark:text-[#C6FF32] shrink-0" />
                        <span>{authPromptMessage}</span>
                      </div>
                    )}

                    <div className="mt-5">
                      <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-[#111615] dark:text-[#F5F7F4]">
                        {selectedRole === 'admin'
                          ? 'PROTECTED ADMINISTRATOR SIGN IN'
                          : authTab === 'forgot'
                            ? 'RESET ACCOUNT PASSWORD'
                            : authTab === 'register'
                              ? `${activeMeta?.kicker} REGISTRATION`
                              : activeMeta?.title.toUpperCase()}
                      </h2>
                      <p className="text-xs sm:text-sm text-[#4D5954] dark:text-[#9BA5A1] mt-1">
                        {selectedRole === 'admin'
                          ? 'Separate protected administrator gateway. Permissions are verified server-side and cannot be self-assigned.'
                          : activeMeta?.description}
                      </p>
                    </div>

                    {/* Tabs for non-admin roles */}
                    {selectedRole !== 'admin' &&
                      authTab !== 'forgot' &&
                      !pendingGoogleAthlete &&
                      !pendingVerificationSession && (
                      <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[#F6F8F5] dark:bg-[#101719] border border-[#DCE3DC] dark:border-[#293332] mt-5">
                        <button
                          type="button"
                          onClick={() => {
                            setErrorMsg(null);
                            setInfoMsg(null);
                            clearCredentialFields();
                            setAuthTab('login');
                          }}
                          className={`py-2 rounded-lg text-xs font-bold transition-colors ${
                            authTab === 'login'
                              ? 'bg-[#C6FF32] text-[#080C0D]'
                              : 'text-[#4D5954] dark:text-[#9BA5A1]'
                          }`}
                        >
                          Sign In
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setErrorMsg(null);
                            setInfoMsg(null);
                            clearCredentialFields();
                            setAuthTab('register');
                          }}
                          className={`py-2 rounded-lg text-xs font-bold transition-colors ${
                            authTab === 'register'
                              ? 'bg-[#C6FF32] text-[#080C0D]'
                              : 'text-[#4D5954] dark:text-[#9BA5A1]'
                          }`}
                        >
                          Register New Account
                        </button>
                      </div>
                    )}

                    {/* Error / Info Alerts */}
                    {errorMsg && (
                      <div className="mt-4 p-3.5 rounded-xl border border-red-500/40 bg-red-500/10 text-xs text-red-600 dark:text-red-400 flex items-start gap-2.5">
                        <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                        <span>{errorMsg}</span>
                      </div>
                    )}
                    {infoMsg && (
                      <div className="mt-4 p-3.5 rounded-xl border border-[#4A6B00]/40 dark:border-[#C6FF32]/40 bg-[#C6FF32]/10 text-xs text-[#4A6B00] dark:text-[#C6FF32] flex items-start gap-2.5">
                        <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                        <span>{infoMsg}</span>
                      </div>
                    )}

                    {/* ---------- PROTECTED ADMINISTRATOR GOOGLE SIGN-IN ---------- */}
                    {selectedRole === 'admin' && authTab === 'login' && (
                      <div className="mt-5 space-y-4">
                        <div className="rounded-xl border border-[#4A6B00]/30 dark:border-[#C6FF32]/30 bg-[#F6F8F5] dark:bg-[#101719] p-4 space-y-2.5 text-xs">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold text-[#4A6B00] dark:text-[#C6FF32] uppercase tracking-wider">
                              Firebase Google Authentication Required
                            </span>
                            <ShieldCheck className="w-4 h-4 text-[#4A6B00] dark:text-[#C6FF32]" />
                          </div>
                          <p className="text-[#4D5954] dark:text-[#9BA5A1] leading-relaxed">
                            Administrator sign-in uses verified Google Authentication only — no separate
                            password is required. Access is verified server-side and restricted to
                            authorized administrator accounts.
                          </p>
                        </div>

                        <label className="inline-flex items-center gap-2 text-xs text-[#4D5954] dark:text-[#9BA5A1] cursor-pointer">
                          <input
                            type="checkbox"
                            checked={rememberSession}
                            onChange={(e) => setRememberSession(e.target.checked)}
                            className="rounded border-[#DCE3DC] dark:border-[#293332] accent-[#C6FF32]"
                          />
                          <span>Remember session securely</span>
                        </label>

                        <button
                          type="button"
                          disabled={loading}
                          onClick={handleGoogleSignIn}
                          className="w-full py-3.5 rounded-xl bg-[#C6FF32] hover:bg-[#A7D927] disabled:opacity-60 text-[#080C0D] text-xs font-bold tracking-wide flex items-center justify-center gap-2 transition-colors"
                        >
                          {loading ? (
                            <Loader2 className="w-4 h-4 animate-spin" />
                          ) : (
                            <ShieldCheck className="w-4 h-4" />
                          )}
                          {loading
                            ? 'Verifying Administrator Session...'
                            : 'Sign in with Google as Administrator'}
                        </button>
                      </div>
                    )}

                    {/* ---------- LOGIN FORM (Athlete, Scout, Organiser) ---------- */}
                    {selectedRole !== 'admin' && authTab === 'login' && (
                      <div className="mt-5 space-y-4">
                        <form
                          key={`login-form-${selectedRole}`}
                          onSubmit={handleRoleEmailLogin}
                          autoComplete="off"
                          className="space-y-4"
                        >
                          <div>
                            <label
                              htmlFor={`khelvexa-${selectedRole}-login-email`}
                              className="block text-xs font-semibold text-[#111615] dark:text-[#F5F7F4] mb-1"
                            >
                              Email Address
                            </label>
                            <div className="relative">
                              <Mail className="w-4 h-4 text-[#4D5954] dark:text-[#9BA5A1] absolute left-3.5 top-1/2 -translate-y-1/2" />
                              <input
                                id={`khelvexa-${selectedRole}-login-email`}
                                name={`khelvexa-${selectedRole}-login-email`}
                                type="email"
                                required
                                autoComplete="off"
                                data-lpignore="true"
                                value={email}
                                onChange={(e) => setEmail(e.target.value)}
                                placeholder="you@example.in"
                                className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] text-sm text-[#111615] dark:text-[#F5F7F4]"
                              />
                            </div>
                          </div>

                          <div>
                            <label
                              htmlFor={`khelvexa-${selectedRole}-login-password`}
                              className="block text-xs font-semibold text-[#111615] dark:text-[#F5F7F4] mb-1"
                            >
                              Password
                            </label>
                            <div className="relative">
                              <Lock className="w-4 h-4 text-[#4D5954] dark:text-[#9BA5A1] absolute left-3.5 top-1/2 -translate-y-1/2" />
                              <input
                                id={`khelvexa-${selectedRole}-login-password`}
                                name={`khelvexa-${selectedRole}-login-password`}
                                type={showPassword ? 'text' : 'password'}
                                required
                                autoComplete="new-password"
                                data-lpignore="true"
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                placeholder="Enter your password"
                                className="w-full pl-10 pr-11 py-2.5 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] text-sm text-[#111615] dark:text-[#F5F7F4]"
                              />
                              <button
                                type="button"
                                onClick={() => setShowPassword((v) => !v)}
                                aria-label={showPassword ? 'Hide password' : 'Show password'}
                                className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-[#4D5954] dark:text-[#9BA5A1] hover:text-[#111615] dark:hover:text-[#F5F7F4]"
                              >
                                {showPassword ? (
                                  <EyeOff className="w-4 h-4" />
                                ) : (
                                  <Eye className="w-4 h-4" />
                                )}
                              </button>
                            </div>
                          </div>

                          <div className="flex items-center justify-between gap-2 text-xs">
                            <label className="inline-flex items-center gap-2 text-[#4D5954] dark:text-[#9BA5A1] cursor-pointer">
                              <input
                                type="checkbox"
                                checked={rememberSession}
                                onChange={(e) => setRememberSession(e.target.checked)}
                                className="rounded border-[#DCE3DC] dark:border-[#293332] accent-[#C6FF32]"
                              />
                              <span>Remember session securely</span>
                            </label>

                            <button
                              type="button"
                              onClick={() => {
                                setErrorMsg(null);
                                setInfoMsg(null);
                                setAuthTab('forgot');
                              }}
                              className="font-semibold text-[#4A6B00] dark:text-[#C6FF32] hover:underline"
                            >
                              Forgot password?
                            </button>
                          </div>

                          <button
                            type="submit"
                            disabled={loading}
                            className="w-full py-3 rounded-xl bg-[#C6FF32] hover:bg-[#A7D927] disabled:opacity-60 text-[#080C0D] text-xs font-bold tracking-wide flex items-center justify-center gap-2 transition-colors"
                          >
                            {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                            {`Sign In with Email as ${activeMeta?.kicker}`}
                          </button>

                          <div className="relative py-2 flex items-center">
                            <div className="flex-grow border-t border-[#DCE3DC] dark:border-[#293332]" />
                            <span className="px-3 text-[11px] text-[#4D5954] dark:text-[#9BA5A1]">
                              or continue with Google
                            </span>
                            <div className="flex-grow border-t border-[#DCE3DC] dark:border-[#293332]" />
                          </div>

                          <button
                            type="button"
                            disabled={loading}
                            onClick={handleGoogleSignIn}
                            className="w-full py-2.5 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] hover:border-[#4A6B00] dark:hover:border-[#C6FF32] text-xs font-semibold text-[#111615] dark:text-[#F5F7F4] flex items-center justify-center gap-2 transition-colors"
                          >
                            Continue with Google ({activeMeta?.kicker})
                          </button>
                        </form>
                      </div>
                    )}

                    {/* ---------- FORGOT PASSWORD (Email Reset via Firebase) ---------- */}
                    {authTab === 'forgot' && (
                      <form onSubmit={handleForgotPassword} className="mt-5 space-y-4">
                        <p className="text-xs text-[#4D5954] dark:text-[#9BA5A1]">
                          Enter your registered account email address. Firebase will email a secure
                          password reset link directly to your inbox. (Google Sign-In accounts do not
                          use a Khelvexa password.)
                        </p>
                        <div>
                          <label className="block text-xs font-semibold text-[#111615] dark:text-[#F5F7F4] mb-1">
                            Registered Email Address
                          </label>
                          <input
                            type="email"
                            required
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            placeholder="Enter your registered email"
                            className="w-full px-3.5 py-2.5 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] text-sm text-[#111615] dark:text-[#F5F7F4]"
                          />
                        </div>

                        <div className="flex gap-3">
                          <button
                            type="button"
                            onClick={() => setAuthTab('login')}
                            className="px-4 py-2.5 rounded-xl border border-[#DCE3DC] dark:border-[#293332] text-xs font-semibold text-[#111615] dark:text-[#F5F7F4]"
                          >
                            Back to Sign In
                          </button>
                          <button
                            type="submit"
                            disabled={loading}
                            className="flex-1 py-2.5 rounded-xl bg-[#C6FF32] hover:bg-[#A7D927] text-[#080C0D] text-xs font-bold flex items-center justify-center gap-2"
                          >
                            {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                            <KeyRound className="w-4 h-4" />
                            Send Password Reset Link
                          </button>
                        </div>
                      </form>
                    )}

                    {/* ---------- ATHLETE REGISTRATION (Google Sign-In or Email & Password + Unverified Mobile + DOB 5-95) ---------- */}
                    {authTab === 'register' && selectedRole === 'athlete' && (() => {
                      if (pendingVerificationSession) {
                        return (
                          <div className="mt-5 space-y-4 rounded-xl border border-[#4A6B00]/40 dark:border-[#C6FF32]/40 bg-[#F6F8F5] dark:bg-[#101719] p-5">
                            <div className="flex items-center gap-2.5 text-sm font-bold text-[#111615] dark:text-[#F5F7F4]">
                              <Mail className="w-5 h-5 text-[#4A6B00] dark:text-[#C6FF32]" />
                              <span>Verify Your Email Address to Activate Full Access</span>
                            </div>
                            <p className="text-xs text-[#4D5954] dark:text-[#9BA5A1] leading-relaxed">
                              We sent a real Firebase email verification link to{' '}
                              <strong className="text-[#111615] dark:text-[#F5F7F4]">
                                {pendingVerificationSession.email}
                              </strong>
                              . Open your inbox (and check Spam/Promotions), click the verification
                              link, then click{' '}
                              <strong>Refresh Verification Status</strong> below. Your mobile number{' '}
                              <span className="font-mono-tabular">
                                {pendingVerificationSession.phone}
                              </span>{' '}
                              has been saved with status{' '}
                              <strong className="text-[#111615] dark:text-[#F5F7F4]">
                                Mobile Number – Not Verified
                              </strong>
                              .
                            </p>
                            <div className="flex flex-wrap gap-2.5">
                              <button
                                type="button"
                                disabled={loading}
                                onClick={handleConfirmEmailAndEnter}
                                className="flex-1 min-w-[200px] py-2.5 px-4 rounded-xl bg-[#C6FF32] hover:bg-[#A7D927] disabled:opacity-60 text-[#080C0D] text-xs font-bold flex items-center justify-center gap-2"
                              >
                                {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                                I Have Verified My Email
                              </button>
                              <button
                                type="button"
                                disabled={loading || resendCooldownSec > 0}
                                onClick={handleResendAthleteVerification}
                                className="py-2.5 px-4 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-white dark:bg-[#151D1E] text-xs font-semibold text-[#111615] dark:text-[#F5F7F4] disabled:opacity-50"
                              >
                                {resendCooldownSec > 0
                                  ? `Resend in ${resendCooldownSec}s`
                                  : 'Resend Verification Email'}
                              </button>
                            </div>
                            <button
                              type="button"
                              onClick={handleProceedUnverifiedToDashboard}
                              className="w-full text-center text-xs font-semibold text-[#4A6B00] dark:text-[#C6FF32] hover:underline pt-1"
                            >
                              Continue to Athlete Workspace (Email Pending Verification) →
                            </button>
                          </div>
                        );
                      }

                      const liveDobPreview = athDob ? computeAgeAndGroup(athDob) : null;
                      const isGoogleOnboarding = Boolean(pendingGoogleAthlete);

                      return (
                        <div className="mt-5 space-y-4">
                          {!isGoogleOnboarding ? (
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                              <button
                                type="button"
                                onClick={() => {
                                  setErrorMsg(null);
                                  setInfoMsg(null);
                                  setAthRegisterMethod('email_password');
                                }}
                                className={`p-3 rounded-xl border text-left transition-colors ${
                                  athRegisterMethod === 'email_password'
                                    ? 'border-[#4A6B00] dark:border-[#C6FF32] bg-[#C6FF32]/15'
                                    : 'border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719]'
                                }`}
                              >
                                <div className="text-xs font-bold text-[#111615] dark:text-[#F5F7F4]">
                                  Method B: Email &amp; Password
                                </div>
                                <div className="text-[11px] text-[#4D5954] dark:text-[#9BA5A1] mt-0.5">
                                  Mandatory email + password with real Firebase verification link.
                                </div>
                              </button>

                              <button
                                type="button"
                                onClick={() => {
                                  setErrorMsg(null);
                                  setInfoMsg(null);
                                  setAthRegisterMethod('google');
                                }}
                                className={`p-3 rounded-xl border text-left transition-colors ${
                                  athRegisterMethod === 'google'
                                    ? 'border-[#4A6B00] dark:border-[#C6FF32] bg-[#C6FF32]/15'
                                    : 'border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719]'
                                }`}
                              >
                                <div className="text-xs font-bold text-[#111615] dark:text-[#F5F7F4]">
                                  Method A: Google Sign-In
                                </div>
                                <div className="text-[11px] text-[#4D5954] dark:text-[#9BA5A1] mt-0.5">
                                  Use verified Google email &amp; name — no separate password needed.
                                </div>
                              </button>
                            </div>
                          ) : (
                            <div className="p-3.5 rounded-xl border border-[#4A6B00]/40 dark:border-[#C6FF32]/40 bg-[#C6FF32]/10 flex flex-wrap items-center justify-between gap-3">
                              <div className="text-xs space-y-0.5">
                                <div className="font-bold text-[#4A6B00] dark:text-[#C6FF32]">
                                  Step 2 of 2: Complete Google Athlete Registration
                                </div>
                                <div className="text-[#111615] dark:text-[#F5F7F4]">
                                  Signed in as <strong>{pendingGoogleAthlete?.email}</strong> (Email
                                  Verified via Google — no password required).
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={handleCancelGoogleOnboarding}
                                className="px-3 py-1.5 rounded-lg border border-[#DCE3DC] dark:border-[#293332] bg-white dark:bg-[#151D1E] text-[11px] font-semibold text-[#111615] dark:text-[#F5F7F4]"
                              >
                                Switch Account
                              </button>
                            </div>
                          )}

                          {!isGoogleOnboarding && athRegisterMethod === 'google' ? (
                            <div className="p-5 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] space-y-3">
                              <div className="text-xs font-bold text-[#111615] dark:text-[#F5F7F4]">
                                Register Instantly with Google Sign-In
                              </div>
                              <p className="text-xs text-[#4D5954] dark:text-[#9BA5A1] leading-relaxed">
                                We retrieve your verified Google email and display name automatically.
                                After signing in, you will enter your mandatory mobile number, date
                                of birth, gender, primary sport, discipline, city, and state to
                                activate your Athlete Digital ID.
                              </p>
                              <button
                                type="button"
                                disabled={loading}
                                onClick={handleGoogleSignIn}
                                className="w-full py-3 rounded-xl bg-[#C6FF32] hover:bg-[#A7D927] disabled:opacity-60 text-[#080C0D] text-xs font-bold tracking-wide flex items-center justify-center gap-2 transition-colors"
                              >
                                {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                                Continue with Google to Register
                              </button>
                            </div>
                          ) : (
                            <form onSubmit={handleAthleteRegister} className="space-y-3.5">
                              <p className="text-xs text-[#4D5954] dark:text-[#9BA5A1]">
                                Independent athletes register directly without club membership. A
                                unique Indian/E.164 mobile number is required for contact records.
                              </p>

                              {/* Mandatory Mobile Number Box (Added – Not Verified) */}
                              <div className="p-3.5 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] space-y-2">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <span className="text-xs font-bold text-[#111615] dark:text-[#F5F7F4] flex items-center gap-1.5">
                                    <Phone className="w-3.5 h-3.5 text-[#4A6B00] dark:text-[#C6FF32]" />
                                    Mobile Number (Mandatory) *
                                  </span>
                                  <span className="text-[11px] font-semibold text-amber-600 dark:text-amber-400">
                                    Mobile Number – Not Verified
                                  </span>
                                </div>
                                <input
                                  type="tel"
                                  required
                                  value={athPhone}
                                  onChange={(e) => setAthPhone(e.target.value)}
                                  placeholder="10-digit Indian mobile or E.164 (e.g. 9876543210 or +919876543210) *"
                                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-white dark:bg-[#151D1E] text-sm text-[#111615] dark:text-[#F5F7F4]"
                                />
                                <p className="text-[11px] text-[#4D5954] dark:text-[#9BA5A1]">
                                  Stored in normalized E.164 format (+91...) and checked for
                                  uniqueness. No SMS OTP required.
                                </p>
                              </div>

                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <input
                                  type="text"
                                  required
                                  value={athName}
                                  onChange={(e) => setAthName(e.target.value)}
                                  placeholder="Full Name *"
                                  className="px-3.5 py-2.5 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] text-sm text-[#111615] dark:text-[#F5F7F4]"
                                />

                                <input
                                  type="email"
                                  required
                                  readOnly={isGoogleOnboarding}
                                  value={athEmail}
                                  onChange={(e) => setAthEmail(e.target.value)}
                                  placeholder="Email Address (Mandatory) *"
                                  className={`px-3.5 py-2.5 rounded-xl border border-[#DCE3DC] dark:border-[#293332] text-sm text-[#111615] dark:text-[#F5F7F4] ${
                                    isGoogleOnboarding
                                      ? 'bg-[#ECF0EA] dark:bg-[#151D1E] opacity-80 cursor-not-allowed'
                                      : 'bg-[#F6F8F5] dark:bg-[#101719]'
                                  }`}
                                />

                                <div>
                                  <div className="flex items-center justify-between text-[11px] font-semibold text-[#4D5954] dark:text-[#9BA5A1] mb-1">
                                    <span>Date of Birth *</span>
                                    {liveDobPreview && (
                                      <span
                                        className={
                                          liveDobPreview.valid
                                            ? 'text-[#4A6B00] dark:text-[#C6FF32]'
                                            : 'text-red-500'
                                        }
                                      >
                                        {liveDobPreview.valid
                                          ? `Age ${liveDobPreview.age} (auto) · ${liveDobPreview.ageGroup}`
                                          : liveDobPreview.error}
                                      </span>
                                    )}
                                  </div>
                                  <input
                                    type="date"
                                    required
                                    value={athDob}
                                    onChange={(e) => setAthDob(e.target.value)}
                                    aria-label="Date of birth"
                                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] text-sm text-[#111615] dark:text-[#F5F7F4]"
                                  />
                                </div>

                                <div>
                                  <div className="text-[11px] font-semibold text-[#4D5954] dark:text-[#9BA5A1] mb-1">
                                    Gender *
                                  </div>
                                  <select
                                    value={athGender}
                                    onChange={(e) => setAthGender(e.target.value as AthleteGender)}
                                    aria-label="Gender"
                                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] text-sm text-[#111615] dark:text-[#F5F7F4]"
                                  >
                                    <option value="Male">Male</option>
                                    <option value="Female">Female</option>
                                    <option value="Prefer not to say">Prefer not to say</option>
                                  </select>
                                </div>

                                {!isGoogleOnboarding && (
                                  <>
                                    <div className="relative">
                                      <input
                                        type={showPassword ? 'text' : 'password'}
                                        required
                                        minLength={6}
                                        value={athPassword}
                                        onChange={(e) => setAthPassword(e.target.value)}
                                        placeholder="Password (min 6 chars) *"
                                        className="w-full px-3.5 pr-10 py-2.5 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] text-sm text-[#111615] dark:text-[#F5F7F4]"
                                      />
                                      <button
                                        type="button"
                                        onClick={() => setShowPassword((v) => !v)}
                                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                                        className="absolute right-3 top-1/2 -translate-y-1/2 text-[#4D5954] dark:text-[#9BA5A1]"
                                      >
                                        {showPassword ? (
                                          <EyeOff className="w-4 h-4" />
                                        ) : (
                                          <Eye className="w-4 h-4" />
                                        )}
                                      </button>
                                    </div>
                                    <input
                                      type={showPassword ? 'text' : 'password'}
                                      required
                                      minLength={6}
                                      value={athConfirmPassword}
                                      onChange={(e) => setAthConfirmPassword(e.target.value)}
                                      placeholder="Confirm Password *"
                                      className="px-3.5 py-2.5 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] text-sm text-[#111615] dark:text-[#F5F7F4]"
                                    />
                                  </>
                                )}

                                <select
                                  value={athSport}
                                  onChange={(e) => setAthSport(e.target.value as SupportedSport)}
                                  aria-label="Primary sport"
                                  className="px-3.5 py-2.5 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] text-sm text-[#111615] dark:text-[#F5F7F4]"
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
                                  value={athPosition}
                                  onChange={(e) => setAthPosition(e.target.value)}
                                  placeholder="Sports Discipline / Specialization (e.g. Anchor Leg / Block Starter) *"
                                  className="px-3.5 py-2.5 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] text-sm text-[#111615] dark:text-[#F5F7F4]"
                                />

                                <input
                                  type="text"
                                  required
                                  value={athCity}
                                  onChange={(e) => setAthCity(e.target.value)}
                                  placeholder="City *"
                                  className="px-3.5 py-2.5 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] text-sm text-[#111615] dark:text-[#F5F7F4]"
                                />
                                <input
                                  type="text"
                                  required
                                  value={athState}
                                  onChange={(e) => setAthState(e.target.value)}
                                  placeholder="State *"
                                  className="px-3.5 py-2.5 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] text-sm text-[#111615] dark:text-[#F5F7F4]"
                                />
                                <input
                                  type="text"
                                  value={athDistrict}
                                  onChange={(e) => setAthDistrict(e.target.value)}
                                  placeholder="District (Optional)"
                                  className="px-3.5 py-2.5 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] text-sm text-[#111615] dark:text-[#F5F7F4]"
                                />
                                <select
                                  value={athCategory}
                                  onChange={(e) => setAthCategory(e.target.value)}
                                  aria-label="Athlete category"
                                  className="px-3.5 py-2.5 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] text-sm text-[#111615] dark:text-[#F5F7F4]"
                                >
                                  <option value="Independent Athlete">Independent Athlete</option>
                                  <option value="School / University">School / University</option>
                                  <option value="District Level">District Level</option>
                                  <option value="State Level">State Level</option>
                                  <option value="National / Elite">National / Elite</option>
                                </select>
                              </div>

                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <input
                                  type="text"
                                  value={athPersonalBest}
                                  onChange={(e) => setAthPersonalBest(e.target.value)}
                                  placeholder="Personal Best (Optional, e.g. 11.42 s)"
                                  className="px-3.5 py-2.5 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] text-sm text-[#111615] dark:text-[#F5F7F4]"
                                />
                                <input
                                  type="text"
                                  value={athClub}
                                  onChange={(e) => setAthClub(e.target.value)}
                                  placeholder="Club / Academy (Optional)"
                                  className="px-3.5 py-2.5 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] text-sm text-[#111615] dark:text-[#F5F7F4]"
                                />
                              </div>

                              <textarea
                                rows={2}
                                value={athBio}
                                onChange={(e) => setAthBio(e.target.value)}
                                placeholder="Short Athlete Bio (Optional — training background, competition goals)"
                                className="w-full px-3.5 py-2 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] text-sm text-[#111615] dark:text-[#F5F7F4]"
                              />

                              <div className="p-3 rounded-xl border border-dashed border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] flex flex-wrap items-center justify-between gap-3">
                                <div className="flex items-center gap-2.5 text-xs text-[#4D5954] dark:text-[#9BA5A1]">
                                  {athPhotoUrl && (
                                    <img
                                      src={athPhotoUrl}
                                      alt="Athlete preview"
                                      className="w-8 h-8 rounded-lg object-cover border border-[#C6FF32]/50"
                                    />
                                  )}
                                  <span>
                                    {athPhotoUrl
                                      ? 'Profile photograph ready for Digital Athlete ID'
                                      : 'Profile Photograph (Optional — JPG, PNG, WebP)'}
                                  </span>
                                </div>
                                <div className="flex items-center gap-2">
                                  <label className="cursor-pointer inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#DCE3DC] dark:border-[#293332] bg-white dark:bg-[#151D1E] text-xs font-semibold text-[#111615] dark:text-[#F5F7F4]">
                                    <Upload className="w-3.5 h-3.5 text-[#4A6B00] dark:text-[#C6FF32]" />
                                    {athPhotoUrl ? 'Change Photo' : 'Upload Photo'}
                                    <input
                                      type="file"
                                      accept="image/jpeg,image/png,image/webp"
                                      onChange={handleAthletePhotoChange}
                                      className="hidden"
                                    />
                                  </label>
                                  {athPhotoUrl && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setAthPhotoUrl(undefined);
                                        setAthPhotoFile(undefined);
                                      }}
                                      className="px-2.5 py-1.5 rounded-lg border border-[#DCE3DC] dark:border-[#293332] bg-white dark:bg-[#151D1E] text-xs font-semibold text-red-500 hover:border-red-500/60"
                                    >
                                      Remove
                                    </button>
                                  )}
                                </div>
                              </div>

                              <button
                                type="submit"
                                disabled={loading}
                                className="w-full py-3 rounded-xl bg-[#C6FF32] hover:bg-[#A7D927] disabled:opacity-60 text-[#080C0D] text-xs font-bold tracking-wide flex items-center justify-center gap-2"
                              >
                                {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                                {isGoogleOnboarding
                                  ? 'Save Profile & Complete Google Registration'
                                  : 'Create Athlete Account & Send Verification Email'}
                              </button>
                            </form>
                          )}
                        </div>
                      );
                    })()}

                    {/* ---------- SCOUT REGISTRATION (PENDING_VERIFICATION + AI TRIAGE) ---------- */}
                    {authTab === 'register' && selectedRole === 'scout' && (
                      <form onSubmit={handleScoutRegister} className="mt-5 space-y-3.5">
                        <p className="text-xs text-[#4D5954] dark:text-[#9BA5A1]">
                          All newly registered scouts start as{' '}
                          <strong className="text-[#4A6B00] dark:text-[#C6FF32]">
                            PENDING_VERIFICATION
                          </strong>
                          . Gemini AI assists administrators by extracting details and flagging
                          inconsistencies; verified badges are issued only after human admin review.
                        </p>

                        {/* Independent vs Organisation-Affiliated Path */}
                        <div className="grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            onClick={() => setSctPath('independent')}
                            className={`p-3 rounded-xl border text-left transition-colors ${
                              sctPath === 'independent'
                                ? 'border-[#4A6B00] dark:border-[#C6FF32] bg-[#C6FF32]/15'
                                : 'border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719]'
                            }`}
                          >
                            <div className="text-xs font-bold text-[#111615] dark:text-[#F5F7F4]">
                              Independent Scout
                            </div>
                            <div className="text-[11px] text-[#4D5954] dark:text-[#9BA5A1]">
                              Personal ID + coaching / federation license &amp; references
                            </div>
                          </button>
                          <button
                            type="button"
                            onClick={() => setSctPath('organisation')}
                            className={`p-3 rounded-xl border text-left transition-colors ${
                              sctPath === 'organisation'
                                ? 'border-[#4A6B00] dark:border-[#C6FF32] bg-[#C6FF32]/15'
                                : 'border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719]'
                            }`}
                          >
                            <div className="text-xs font-bold text-[#111615] dark:text-[#F5F7F4]">
                              Organisation-Affiliated
                            </div>
                            <div className="text-[11px] text-[#4D5954] dark:text-[#9BA5A1]">
                              Club / academy / federation appointment &amp; official ID
                            </div>
                          </button>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <input
                            type="text"
                            required
                            value={sctName}
                            onChange={(e) => setSctName(e.target.value)}
                            placeholder="Full Name *"
                            className="px-3.5 py-2.5 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] text-sm text-[#111615] dark:text-[#F5F7F4]"
                          />
                          <input
                            type="email"
                            required
                            value={sctEmail}
                            onChange={(e) => setSctEmail(e.target.value)}
                            placeholder="Email Address *"
                            className="px-3.5 py-2.5 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] text-sm text-[#111615] dark:text-[#F5F7F4]"
                          />
                          <input
                            type="tel"
                            required
                            value={sctPhone}
                            onChange={(e) => setSctPhone(e.target.value)}
                            placeholder="Phone Number *"
                            className="px-3.5 py-2.5 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] text-sm text-[#111615] dark:text-[#F5F7F4]"
                          />
                          <div className="relative">
                            <input
                              type={showPassword ? 'text' : 'password'}
                              required
                              minLength={6}
                              value={sctPassword}
                              onChange={(e) => setSctPassword(e.target.value)}
                              placeholder="Password (min 6 chars) *"
                              className="w-full px-3.5 pr-10 py-2.5 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] text-sm text-[#111615] dark:text-[#F5F7F4]"
                            />
                            <button
                              type="button"
                              onClick={() => setShowPassword((v) => !v)}
                              aria-label={showPassword ? 'Hide password' : 'Show password'}
                              className="absolute right-3 top-1/2 -translate-y-1/2 text-[#4D5954] dark:text-[#9BA5A1]"
                            >
                              {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                            </button>
                          </div>
                          <input
                            type="text"
                            required
                            value={sctLocation}
                            onChange={(e) => setSctLocation(e.target.value)}
                            placeholder="Location (City, State) *"
                            className="px-3.5 py-2.5 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] text-sm text-[#111615] dark:text-[#F5F7F4]"
                          />
                          <select
                            value={sctSport}
                            onChange={(e) => {
                              const next = e.target.value as SupportedSport;
                              setSctSport(next);
                              setSctExpertise((prev) =>
                                prev.includes(next) ? prev : [next, ...prev]
                              );
                            }}
                            aria-label="Primary athletics scouting discipline"
                            className="px-3.5 py-2.5 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] text-sm text-[#111615] dark:text-[#F5F7F4]"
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
                            required={sctPath === 'organisation'}
                            value={sctOrg}
                            onChange={(e) => setSctOrg(e.target.value)}
                            placeholder={
                              sctPath === 'organisation'
                                ? 'Athletics Organisation / Association Name *'
                                : 'Athletics Association / Club Reference (Optional)'
                            }
                            className="px-3.5 py-2.5 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] text-sm text-[#111615] dark:text-[#F5F7F4]"
                          />
                          <input
                            type="text"
                            required
                            value={sctDesignation}
                            onChange={(e) => setSctDesignation(e.target.value)}
                            placeholder="Designation (e.g. State Athletics Selector / Sprint Coach) *"
                            className="px-3.5 py-2.5 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] text-sm text-[#111615] dark:text-[#F5F7F4]"
                          />
                          <input
                            type="text"
                            required
                            value={sctGeoCoverage}
                            onChange={(e) => setSctGeoCoverage(e.target.value)}
                            placeholder="Geographical Coverage (e.g. Karnataka & South Zone India) *"
                            className="px-3.5 py-2.5 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] text-sm text-[#111615] dark:text-[#F5F7F4]"
                          />
                          <input
                            type="text"
                            required
                            value={sctIdDoc}
                            onChange={(e) => setSctIdDoc(e.target.value)}
                            placeholder="Identity Verification Document Ref *"
                            className="px-3.5 py-2.5 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] text-sm text-[#111615] dark:text-[#F5F7F4]"
                          />
                          <input
                            type="text"
                            required={sctPath === 'organisation'}
                            value={sctAuthLetterRef}
                            onChange={(e) => setSctAuthLetterRef(e.target.value)}
                            placeholder={
                              sctPath === 'organisation'
                                ? 'Organisation ID / Authorisation Letter Ref *'
                                : 'Authorisation Letter / Association License Ref (Optional)'
                            }
                            className="px-3.5 py-2.5 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] text-sm text-[#111615] dark:text-[#F5F7F4]"
                          />
                        </div>

                        <div className="space-y-1.5">
                          <div className="text-xs font-semibold text-[#111615] dark:text-[#F5F7F4]">
                            Areas of Athletics Scouting Expertise ({sctExpertise.length} selected)
                          </div>
                          <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto p-2 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719]">
                            {SUPPORTED_SPORTS.map((sp) => {
                              const active = sctExpertise.includes(sp);
                              return (
                                <button
                                  key={sp}
                                  type="button"
                                  onClick={() => toggleScoutExpertise(sp)}
                                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors ${
                                    active
                                      ? 'bg-[#C6FF32] text-[#080C0D]'
                                      : 'bg-white dark:bg-[#151D1E] text-[#4D5954] dark:text-[#9BA5A1] border border-[#DCE3DC] dark:border-[#293332]'
                                  }`}
                                >
                                  {sp}
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        <input
                          type="text"
                          required
                          value={sctExperience}
                          onChange={(e) => setSctExperience(e.target.value)}
                          placeholder="Athletics Scouting Experience Summary (e.g. 6 yrs State Selection Panel) *"
                          className="w-full px-3.5 py-2.5 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] text-sm text-[#111615] dark:text-[#F5F7F4]"
                        />

                        <input
                          type="text"
                          value={sctSupportingCreds}
                          onChange={(e) => setSctSupportingCreds(e.target.value)}
                          placeholder="Supporting Credentials (e.g. AFI Level-2 / SAI NIS Coaching Diploma #)"
                          className="w-full px-3.5 py-2.5 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] text-sm text-[#111615] dark:text-[#F5F7F4]"
                        />

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <input
                            type="text"
                            value={sctAchievementsText}
                            onChange={(e) => setSctAchievementsText(e.target.value)}
                            placeholder="Key Achievements (comma-separated, optional)"
                            className="px-3.5 py-2.5 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] text-sm text-[#111615] dark:text-[#F5F7F4]"
                          />
                          <input
                            type="text"
                            value={sctCertificationsText}
                            onChange={(e) => setSctCertificationsText(e.target.value)}
                            placeholder="Certifications (comma-separated, optional)"
                            className="px-3.5 py-2.5 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] text-sm text-[#111615] dark:text-[#F5F7F4]"
                          />
                        </div>

                        <textarea
                          rows={2}
                          required
                          value={sctEvidence}
                          onChange={(e) => setSctEvidence(e.target.value)}
                          placeholder={
                            sctPath === 'organisation'
                              ? 'Organisation Evidence (Official email domain, appointment letter ID, association registration) *'
                              : 'Professional References & Evidence (Accreditation ID, NIS coaching license, referee contacts) *'
                          }
                          className="w-full px-3.5 py-2.5 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] text-sm text-[#111615] dark:text-[#F5F7F4]"
                        />

                        <div className="grid sm:grid-cols-2 gap-3">
                          <div className="p-3 rounded-xl border border-dashed border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2 text-xs text-[#4D5954] dark:text-[#9BA5A1] min-w-0">
                              {sctPhotoUrl && (
                                <img
                                  src={sctPhotoUrl}
                                  alt="Scout headshot"
                                  loading="lazy"
                                  decoding="async"
                                  className="w-8 h-8 rounded-lg object-cover shrink-0 border border-[#C6FF32]/50"
                                />
                              )}
                              <span className="truncate">
                                {sctPhotoUrl ? 'Photograph Attached' : 'Scout Photograph (JPG/PNG)'}
                              </span>
                            </div>
                            <label className="cursor-pointer inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[#DCE3DC] dark:border-[#293332] bg-white dark:bg-[#151D1E] text-xs font-semibold text-[#111615] dark:text-[#F5F7F4] shrink-0">
                              <Upload className="w-3.5 h-3.5 text-[#4A6B00] dark:text-[#C6FF32]" />
                              {sctPhotoUrl ? 'Change' : 'Photo'}
                              <input
                                type="file"
                                accept="image/jpeg,image/png,image/webp"
                                onChange={handleScoutPhotoChange}
                                className="hidden"
                              />
                            </label>
                          </div>

                          <div className="p-3 rounded-xl border border-dashed border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] flex items-center justify-between gap-2">
                            <div className="text-xs text-[#4D5954] dark:text-[#9BA5A1] truncate">
                              {sctAttachment
                                ? `Doc: ${sctAttachment.fileName}`
                                : 'ID / Credential Upload (JPG/PNG/PDF)'}
                            </div>
                            <label className="cursor-pointer inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[#DCE3DC] dark:border-[#293332] bg-white dark:bg-[#151D1E] text-xs font-semibold text-[#111615] dark:text-[#F5F7F4] shrink-0">
                              <Upload className="w-3.5 h-3.5 text-[#4A6B00] dark:text-[#C6FF32]" />
                              {sctAttachment ? 'Change' : 'Document'}
                              <input
                                type="file"
                                accept="image/jpeg,image/png,image/webp,application/pdf"
                                onChange={handleScoutDocChange}
                                className="hidden"
                              />
                            </label>
                          </div>
                        </div>

                        <button
                          type="submit"
                          disabled={loading}
                          className="w-full py-3 rounded-xl bg-[#C6FF32] hover:bg-[#A7D927] disabled:opacity-60 text-[#080C0D] text-xs font-bold tracking-wide flex items-center justify-center gap-2"
                        >
                          {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                          Submit Scout Registration for AI Triage &amp; Admin Review
                        </button>
                      </form>
                    )}

                    {/* ---------- EVENT ORGANISER REGISTRATION (Reviewed Before Paid Publishing) ---------- */}
                    {authTab === 'register' && selectedRole === 'organiser' && (
                      <form onSubmit={handleOrganiserRegister} className="mt-5 space-y-3.5">
                        <p className="text-xs text-[#4D5954] dark:text-[#9BA5A1]">
                          Event organisers are reviewed before receiving permissions to publish paid
                          tournaments and events.
                        </p>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <input
                            type="text"
                            required
                            value={orgPersonName}
                            onChange={(e) => setOrgPersonName(e.target.value)}
                            placeholder="Full Name *"
                            className="px-3.5 py-2.5 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] text-sm text-[#111615] dark:text-[#F5F7F4]"
                          />
                          <input
                            type="email"
                            required
                            value={orgEmail}
                            onChange={(e) => setOrgEmail(e.target.value)}
                            placeholder="Email Address *"
                            className="px-3.5 py-2.5 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] text-sm text-[#111615] dark:text-[#F5F7F4]"
                          />
                          <input
                            type="tel"
                            required
                            value={orgPhone}
                            onChange={(e) => setOrgPhone(e.target.value)}
                            placeholder="Phone Number *"
                            className="px-3.5 py-2.5 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] text-sm text-[#111615] dark:text-[#F5F7F4]"
                          />
                          <div className="relative">
                            <input
                              type={showPassword ? 'text' : 'password'}
                              required
                              minLength={6}
                              value={orgPassword}
                              onChange={(e) => setOrgPassword(e.target.value)}
                              placeholder="Password (min 6 chars) *"
                              className="w-full px-3.5 pr-10 py-2.5 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] text-sm text-[#111615] dark:text-[#F5F7F4]"
                            />
                            <button
                              type="button"
                              onClick={() => setShowPassword((v) => !v)}
                              aria-label={showPassword ? 'Hide password' : 'Show password'}
                              className="absolute right-3 top-1/2 -translate-y-1/2 text-[#4D5954] dark:text-[#9BA5A1]"
                            >
                              {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                            </button>
                          </div>
                          <input
                            type="text"
                            value={orgName}
                            onChange={(e) => setOrgName(e.target.value)}
                            placeholder="Organisation Name (Optional)"
                            className="px-3.5 py-2.5 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] text-sm text-[#111615] dark:text-[#F5F7F4]"
                          />
                          <select
                            value={orgCategory}
                            onChange={(e) => setOrgCategory(e.target.value)}
                            aria-label="Organiser or club category"
                            className="px-3.5 py-2.5 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] text-sm text-[#111615] dark:text-[#F5F7F4]"
                          >
                            <option value="Registered Sports Club">Registered Sports Club</option>
                            <option value="Independent Sporting Club">Independent Sporting Club</option>
                            <option value="District Association">District Association</option>
                            <option value="State Federation">State Federation</option>
                            <option value="Sports Academy">Sports Academy</option>
                            <option value="University Sports Board">University Sports Board</option>
                          </select>
                          <input
                            type="text"
                            required
                            value={orgLocation}
                            onChange={(e) => setOrgLocation(e.target.value)}
                            placeholder="Location (City, State) *"
                            className="px-3.5 py-2.5 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] text-sm text-[#111615] dark:text-[#F5F7F4]"
                          />
                          <input
                            type="text"
                            required
                            value={orgIdDoc}
                            onChange={(e) => setOrgIdDoc(e.target.value)}
                            placeholder="Identity Evidence Document Ref *"
                            className="px-3.5 py-2.5 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] text-sm text-[#111615] dark:text-[#F5F7F4]"
                          />
                        </div>

                        <input
                          type="text"
                          value={orgProof}
                          onChange={(e) => setOrgProof(e.target.value)}
                          placeholder="Organisation Proof / Registration Number (Optional)"
                          className="w-full px-3.5 py-2.5 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] text-sm text-[#111615] dark:text-[#F5F7F4]"
                        />

                        <textarea
                          rows={2}
                          required
                          value={orgExperience}
                          onChange={(e) => setOrgExperience(e.target.value)}
                          placeholder="Event Management Experience (past tournaments, trials, venues) *"
                          className="w-full px-3.5 py-2.5 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] text-sm text-[#111615] dark:text-[#F5F7F4]"
                        />

                        <button
                          type="submit"
                          disabled={loading}
                          className="w-full py-3 rounded-xl bg-[#C6FF32] hover:bg-[#A7D927] disabled:opacity-60 text-[#080C0D] text-xs font-bold tracking-wide flex items-center justify-center gap-2"
                        >
                          {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                          Submit Organiser Registration for Review
                        </button>
                      </form>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
