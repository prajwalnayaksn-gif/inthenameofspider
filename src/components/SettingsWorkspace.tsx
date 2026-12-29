import React, { useEffect, useMemo, useState } from 'react';
import {
  Accessibility,
  AlertCircle,
  Bell,
  CheckCircle2,
  Database,
  Download,
  Globe,
  HardDrive,
  HelpCircle,
  Info,
  KeyRound,
  Lock,
  LogOut,
  Mail,
  Monitor,
  Moon,
  RefreshCw,
  Shield,
  ShieldCheck,
  Smartphone,
  Sun,
  Trash2,
  User,
} from 'lucide-react';
import {
  ATHLETICS_DISCIPLINE_GROUPS,
  AthletePrivacyTier,
  AuthenticatedSession,
  SupportedSport,
  ThemeMode,
  UserSettingsPreferences,
  validateEmailDomain,
} from '../types/khelvexa';
import {
  changeAccountPassword,
  getAccountSecuritySnapshot,
  invalidateOtherSessionsInProfile,
  requestAccountDeletion,
  requestEmailAddressChange,
  resendVerificationEmail,
  updateUserProfileDetails,
} from '../services/authService';
import { PWAInstallButton } from './PWAComponents';

interface SettingsWorkspaceProps {
  session: AuthenticatedSession;
  settings: UserSettingsPreferences;
  onUpdateSettings: (next: UserSettingsPreferences) => Promise<void>;
  onSetTheme: (mode: ThemeMode) => void;
  onSyncAthletePrivacy?: (privacyTier: AthletePrivacyTier) => Promise<void>;
  onClearLocalCache: () => void;
  onExportUserData: () => void;
  onSessionUpdated?: (updated: AuthenticatedSession) => void;
}

type SettingsSection =
  | 'profile'
  | 'appearance'
  | 'security'
  | 'privacy'
  | 'notifications'
  | 'preferences'
  | 'data'
  | 'support';

export function SettingsWorkspace({
  session,
  settings,
  onUpdateSettings,
  onSetTheme,
  onSyncAthletePrivacy,
  onClearLocalCache,
  onExportUserData,
  onSessionUpdated,
}: SettingsWorkspaceProps) {
  const [section, setSection] = useState<SettingsSection>('profile');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Edit Profile form states
  const [profName, setProfName] = useState(session.displayName || '');
  const [profPhone, setProfPhone] = useState(session.phone || '');
  const [profDob, setProfDob] = useState(session.dateOfBirth || '');
  const [profSport, setProfSport] = useState<SupportedSport>(session.sport || '100m Sprint');
  const [profPosition, setProfPosition] = useState(session.playingPosition || '');
  const [profAchievements, setProfAchievements] = useState(
    Array.isArray(session.achievements) ? session.achievements.join(', ') : ''
  );
  const [profCity, setProfCity] = useState(session.city || '');
  const [profState, setProfState] = useState(session.state || '');
  const [profBio, setProfBio] = useState(session.bio || '');

  // Security states
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [emailPassword, setEmailPassword] = useState('');
  const [reauthModalOpen, setReauthModalOpen] = useState(false);
  const [reauthPassword, setReauthPassword] = useState('');
  const [resendCooldownSec, setResendCooldownSec] = useState(0);
  const [deleteReason, setDeleteReason] = useState('');

  useEffect(() => {
    setProfName(session.displayName || '');
    setProfPhone(session.phone || '');
    setProfDob(session.dateOfBirth || '');
    setProfSport(session.sport || '100m Sprint');
    setProfPosition(session.playingPosition || '');
    setProfAchievements(Array.isArray(session.achievements) ? session.achievements.join(', ') : '');
    setProfCity(session.city || '');
    setProfState(session.state || '');
    setProfBio(session.bio || '');
  }, [
    session.uid,
    session.displayName,
    session.phone,
    session.dateOfBirth,
    session.sport,
    session.playingPosition,
    session.achievements,
    session.city,
    session.state,
    session.bio,
  ]);

  useEffect(() => {
    if (resendCooldownSec <= 0) return;
    const t = window.setTimeout(() => setResendCooldownSec((v) => Math.max(0, v - 1)), 1000);
    return () => window.clearTimeout(t);
  }, [resendCooldownSec]);

  const secSnapshot = useMemo(() => getAccountSecuritySnapshot(), [session.uid, session.emailVerified]);

  const localFootprintKb = useMemo(() => {
    try {
      let bytes = 0;
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && k.startsWith('khelvexa')) {
          bytes += (localStorage.getItem(k) || '').length * 2;
        }
      }
      return Math.max(4, Math.round(bytes / 1024));
    } catch {
      return 8;
    }
  }, [settings]);

  const notifyOk = (msg: string) => {
    setErrorMsg(null);
    setStatusMsg(msg);
  };

  const notifyErr = (err: unknown) => {
    setStatusMsg(null);
    setErrorMsg(err instanceof Error ? err.message : 'Unable to complete action.');
  };

  const handleThemeSelect = async (theme: ThemeMode) => {
    onSetTheme(theme);
    await onUpdateSettings({ ...settings, theme });
    notifyOk(
      `Appearance updated to ${theme === 'system' ? 'System Default' : `${theme.charAt(0).toUpperCase()}${theme.slice(1)} Mode`} and saved to your profile.`
    );
  };

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword !== confirmPassword) {
      notifyErr(new Error('New password and confirmation do not match.'));
      return;
    }
    setBusy(true);
    try {
      await changeAccountPassword({
        currentPassword,
        newPassword,
        role: session.role,
      });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      notifyOk('Account password updated securely.');
    } catch (err) {
      notifyErr(err);
    } finally {
      setBusy(false);
    }
  };

  const handleProfileSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setStatusMsg(null);
    setErrorMsg(null);
    try {
      const updated = await updateUserProfileDetails({
        session,
        fullName: profName,
        phone: profPhone,
        dateOfBirth: profDob || undefined,
        sport: profSport,
        playingPosition: profPosition,
        achievements: profAchievements
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        city: profCity,
        state: profState,
        bio: profBio,
      });
      onSessionUpdated?.(updated);
      notifyOk('Profile updated and validated securely.');
    } catch (err) {
      notifyErr(err);
    } finally {
      setBusy(false);
    }
  };

  const handleEmailChange = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newEmail.trim().toLowerCase();
    if (!cleaned) return;
    const domainCheck = validateEmailDomain(cleaned);
    if (!domainCheck.valid) {
      notifyErr(new Error(domainCheck.error || 'Please enter a valid email domain.'));
      return;
    }
    setBusy(true);
    try {
      await requestEmailAddressChange({
        currentPassword: emailPassword,
        newEmail: cleaned,
        role: session.role,
      });
      setNewEmail('');
      setEmailPassword('');
      setReauthModalOpen(false);
      setReauthPassword('');
      notifyOk(
        'Verification link sent to your new email address. Confirm it in your inbox to complete the switch.'
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg === 'REQUIRES_RECENT_LOGIN' || msg.includes('requires-recent-login')) {
        setErrorMsg(null);
        setReauthModalOpen(true);
      } else {
        notifyErr(err);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleReauthAndChangeEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reauthPassword.trim() || !newEmail.trim()) return;
    setBusy(true);
    try {
      await requestEmailAddressChange({
        currentPassword: reauthPassword,
        newEmail: newEmail.trim().toLowerCase(),
        role: session.role,
      });
      setNewEmail('');
      setEmailPassword('');
      setReauthPassword('');
      setReauthModalOpen(false);
      notifyOk(
        'Re-authenticated successfully! Verification link sent to your new email address.'
      );
    } catch (err) {
      notifyErr(err);
    } finally {
      setBusy(false);
    }
  };

  const handleInvalidateOtherSessions = async () => {
    setBusy(true);
    try {
      const updated = await invalidateOtherSessionsInProfile(session.uid, session.role, settings);
      await onUpdateSettings(updated);
      notifyOk('Recorded session invalidation checkpoint for other devices.');
    } catch (err) {
      notifyErr(err);
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const updated = await requestAccountDeletion(session.uid, session.role, deleteReason, settings);
      await onUpdateSettings(updated);
      setDeleteReason('');
      notifyOk('Account deletion request logged for compliance & administrator processing.');
    } catch (err) {
      notifyErr(err);
    } finally {
      setBusy(false);
    }
  };

  const sections: Array<{
    id: SettingsSection;
    label: string;
    Icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'profile', label: 'Edit Profile', Icon: User },
    { id: 'appearance', label: 'Appearance', Icon: Sun },
    { id: 'security', label: 'Account & Security', Icon: KeyRound },
    { id: 'privacy', label: 'Privacy & Data', Icon: Lock },
    { id: 'notifications', label: 'Notifications', Icon: Bell },
    { id: 'preferences', label: 'Language & Access', Icon: Accessibility },
    { id: 'data', label: 'Storage & App', Icon: Database },
    { id: 'support', label: 'Help & About', Icon: HelpCircle },
  ];

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-[#DCE3DC] dark:border-[#293332] bg-white dark:bg-[#151D1E] p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-[11px] font-bold tracking-[0.16em] text-[#4A6B00] dark:text-[#C6FF32] uppercase">
            {session.role} Account Settings
          </p>
          <h2 className="text-lg font-bold text-[#111615] dark:text-[#F5F7F4] mt-0.5">
            Preferences, Privacy &amp; Security Controls
          </h2>
        </div>
        <div className="text-xs text-[#4D5954] dark:text-[#9BA5A1] font-mono-tabular">
          UID: {session.uid.slice(0, 10)}…
        </div>
      </div>

      {/* Section Sub-Navigation */}
      <div className="flex flex-wrap gap-2">
        {sections.map(({ id, label, Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => {
              setStatusMsg(null);
              setErrorMsg(null);
              setSection(id);
            }}
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition-colors ${
              section === id
                ? 'bg-[#C6FF32] text-[#080C0D]'
                : 'border border-[#DCE3DC] dark:border-[#293332] bg-white dark:bg-[#151D1E] text-[#4D5954] dark:text-[#9BA5A1] hover:text-[#111615] dark:hover:text-[#F5F7F4]'
            }`}
          >
            <Icon className="w-3.5 h-3.5" />
            {label}
          </button>
        ))}
      </div>

      {statusMsg && (
        <div className="p-3.5 rounded-xl border border-[#4A6B00]/40 dark:border-[#C6FF32]/40 bg-[#C6FF32]/10 text-xs text-[#4A6B00] dark:text-[#C6FF32] flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{statusMsg}</span>
        </div>
      )}
      {errorMsg && (
        <div className="p-3.5 rounded-xl border border-red-500/40 bg-red-500/10 text-xs text-red-500 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* 0. EDIT PROFILE */}
      {section === 'profile' && (
        <form
          onSubmit={handleProfileSave}
          className="rounded-2xl border border-[#DCE3DC] dark:border-[#293332] bg-white dark:bg-[#151D1E] p-6 space-y-4"
        >
          <div>
            <h3 className="text-base font-bold text-[#111615] dark:text-[#F5F7F4]">
              Edit Profile Details
            </h3>
            <p className="text-xs text-[#4D5954] dark:text-[#9BA5A1] mt-0.5">
              Update your name, mobile number, date of birth, sport discipline, achievements, and
              bio. DOB and phone are validated through server-side checks.
            </p>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            <label className="space-y-1">
              <span className="text-[11px] font-bold text-[#4D5954] dark:text-[#9BA5A1]">
                Full Name *
              </span>
              <input
                type="text"
                required
                minLength={2}
                value={profName}
                onChange={(e) => setProfName(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] text-xs"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[11px] font-bold text-[#4D5954] dark:text-[#9BA5A1]">
                Mobile Number *
              </span>
              <input
                type="tel"
                required
                value={profPhone}
                onChange={(e) => setProfPhone(e.target.value)}
                placeholder="+91 9876543210"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] text-xs"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[11px] font-bold text-[#4D5954] dark:text-[#9BA5A1]">
                Date of Birth
              </span>
              <input
                type="date"
                value={profDob}
                onChange={(e) => setProfDob(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] text-xs"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[11px] font-bold text-[#4D5954] dark:text-[#9BA5A1]">
                Primary Sport / Discipline
              </span>
              <select
                value={profSport}
                onChange={(e) => setProfSport(e.target.value as SupportedSport)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] text-xs"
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
            </label>
            <label className="space-y-1">
              <span className="text-[11px] font-bold text-[#4D5954] dark:text-[#9BA5A1]">
                Playing Position / Specialisation
              </span>
              <input
                type="text"
                value={profPosition}
                onChange={(e) => setProfPosition(e.target.value)}
                placeholder="e.g., Anchor Leg Sprinter"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] text-xs"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[11px] font-bold text-[#4D5954] dark:text-[#9BA5A1]">
                City *
              </span>
              <input
                type="text"
                required
                value={profCity}
                onChange={(e) => setProfCity(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] text-xs"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[11px] font-bold text-[#4D5954] dark:text-[#9BA5A1]">
                State *
              </span>
              <input
                type="text"
                required
                value={profState}
                onChange={(e) => setProfState(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] text-xs"
              />
            </label>
            <label className="space-y-1 sm:col-span-2">
              <span className="text-[11px] font-bold text-[#4D5954] dark:text-[#9BA5A1]">
                Achievements (comma-separated)
              </span>
              <input
                type="text"
                value={profAchievements}
                onChange={(e) => setProfAchievements(e.target.value)}
                placeholder="e.g., State Gold 2025, National Qualifier"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] text-xs"
              />
            </label>
          </div>
          <label className="block space-y-1">
            <span className="text-[11px] font-bold text-[#4D5954] dark:text-[#9BA5A1]">Bio</span>
            <textarea
              rows={3}
              maxLength={500}
              value={profBio}
              onChange={(e) => setProfBio(e.target.value)}
              placeholder="Share your athletic background, goals, or coaching/scouting focus..."
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] text-xs"
            />
          </label>
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={busy}
              className="px-5 py-2.5 rounded-xl bg-[#C6FF32] hover:bg-[#A7D927] text-[#080C0D] text-xs font-bold disabled:opacity-50"
            >
              {busy ? 'Saving...' : 'Save Profile Changes'}
            </button>
          </div>
        </form>
      )}

      {/* 1. APPEARANCE */}
      {section === 'appearance' && (
        <div className="rounded-2xl border border-[#DCE3DC] dark:border-[#293332] bg-white dark:bg-[#151D1E] p-6 space-y-5">
          <div>
            <h3 className="text-base font-bold text-[#111615] dark:text-[#F5F7F4]">
              Theme &amp; Visual Appearance
            </h3>
            <p className="text-xs text-[#4D5954] dark:text-[#9BA5A1] mt-1">
              Applied instantly with smooth transitions across landing views, login screens,
              dashboards, and mobile screens. Saved to your account profile for future sessions.
            </p>
          </div>

          <div className="grid sm:grid-cols-3 gap-3.5">
            {(
              [
                {
                  id: 'light',
                  title: 'Light Mode',
                  desc: 'High-clarity daylight palette (#F6F8F5) with deep slate contrast.',
                  Icon: Sun,
                },
                {
                  id: 'dark',
                  title: 'Dark Mode',
                  desc: 'Cinematic sports-tech obsidian (#080C0D) with neon lime highlights.',
                  Icon: Moon,
                },
                {
                  id: 'system',
                  title: 'System Default',
                  desc: 'Follows your device OS appearance preference automatically.',
                  Icon: Monitor,
                },
              ] as const
            ).map(({ id, title, desc, Icon }) => {
              const active = settings.theme === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => void handleThemeSelect(id)}
                  className={`p-4 rounded-2xl border text-left transition-all duration-200 ${
                    active
                      ? 'border-[#4A6B00] dark:border-[#C6FF32] bg-[#C6FF32]/15 shadow-sm'
                      : 'border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] hover:border-[#4A6B00]/50 dark:hover:border-[#C6FF32]/50'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <div
                      className={`w-9 h-9 rounded-xl flex items-center justify-center ${
                        active
                          ? 'bg-[#C6FF32] text-[#080C0D]'
                          : 'bg-white dark:bg-[#151D1E] text-[#4D5954] dark:text-[#9BA5A1]'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                    </div>
                    {active && (
                      <span className="text-[11px] font-bold text-[#4A6B00] dark:text-[#C6FF32]">
                        Active
                      </span>
                    )}
                  </div>
                  <div className="text-sm font-bold text-[#111615] dark:text-[#F5F7F4] mt-3">
                    {title}
                  </div>
                  <p className="text-[11px] text-[#4D5954] dark:text-[#9BA5A1] mt-1">{desc}</p>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* 2. ACCOUNT & SECURITY */}
      {section === 'security' && (
        <div className="space-y-5">
          {/* Email Management */}
          <div className="rounded-2xl border border-[#DCE3DC] dark:border-[#293332] bg-white dark:bg-[#151D1E] p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-[#111615] dark:text-[#F5F7F4] flex items-center gap-2">
                  <Mail className="w-4 h-4 text-[#4A6B00] dark:text-[#C6FF32]" />
                  Email Management
                </h3>
                <p className="text-xs text-[#4D5954] dark:text-[#9BA5A1] mt-0.5">
                  Primary email: <strong className="text-[#111615] dark:text-[#F5F7F4]">{session.email}</strong> ·{' '}
                  {session.emailVerified ? 'Verified' : 'Pending email verification'}
                </p>
              </div>
              {!session.emailVerified && (
                <button
                  type="button"
                  disabled={busy || resendCooldownSec > 0}
                  onClick={async () => {
                    if (resendCooldownSec > 0) return;
                    setBusy(true);
                    try {
                      await resendVerificationEmail();
                      setResendCooldownSec(60);
                      notifyOk(`Verification email sent to ${session.email}. Check inbox or spam.`);
                    } catch (err) {
                      const msg = err instanceof Error ? err.message : '';
                      if (msg.toLowerCase().includes('already sent')) {
                        setResendCooldownSec(60);
                      }
                      notifyErr(err);
                    } finally {
                      setBusy(false);
                    }
                  }}
                  className="px-3.5 py-2 rounded-lg bg-[#C6FF32] text-[#080C0D] text-xs font-bold disabled:opacity-50"
                >
                  {resendCooldownSec > 0
                    ? `Resend in ${resendCooldownSec}s`
                    : 'Resend Verification Email'}
                </button>
              )}
            </div>

            <form onSubmit={handleEmailChange} className="grid sm:grid-cols-3 gap-3 pt-2 border-t border-[#DCE3DC] dark:border-[#293332]">
              <input
                type="email"
                required
                value={newEmail}
                onChange={(e) => setNewEmail(e.target.value)}
                placeholder="New email address"
                className="px-3.5 py-2 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] text-xs"
              />
              {secSnapshot.hasPasswordProvider && (
                <input
                  type="password"
                  required
                  value={emailPassword}
                  onChange={(e) => setEmailPassword(e.target.value)}
                  placeholder="Current password to confirm"
                  className="px-3.5 py-2 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] text-xs"
                />
              )}
              <button
                type="submit"
                disabled={busy}
                className="px-4 py-2 rounded-xl border border-[#4A6B00]/40 dark:border-[#C6FF32]/40 bg-[#C6FF32]/15 text-[#4A6B00] dark:text-[#C6FF32] text-xs font-bold"
              >
                Send Email Update Link
              </button>
            </form>
          </div>

          {/* Change Password */}
          <div className="rounded-2xl border border-[#DCE3DC] dark:border-[#293332] bg-white dark:bg-[#151D1E] p-6 space-y-4">
            <h3 className="text-sm font-bold text-[#111615] dark:text-[#F5F7F4] flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-[#4A6B00] dark:text-[#C6FF32]" />
              Change Password
            </h3>
            {!secSnapshot.hasPasswordProvider ? (
              <p className="text-xs text-[#4D5954] dark:text-[#9BA5A1]">
                Signed in via federated provider ({secSnapshot.providers.join(', ') || 'Google'}). Manage
                your password directly from your Google Account security console.
              </p>
            ) : (
              <form onSubmit={handlePasswordChange} className="grid sm:grid-cols-3 gap-3">
                <input
                  type="password"
                  required
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  placeholder="Current password"
                  className="px-3.5 py-2 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] text-xs"
                />
                <input
                  type="password"
                  required
                  minLength={6}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="New password (min 6 chars)"
                  className="px-3.5 py-2 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] text-xs"
                />
                <div className="flex gap-2">
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Confirm new password"
                    className="flex-1 min-w-0 px-3.5 py-2 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] text-xs"
                  />
                  <button
                    type="submit"
                    disabled={busy}
                    className="px-4 py-2 rounded-xl bg-[#C6FF32] text-[#080C0D] text-xs font-bold shrink-0"
                  >
                    Update
                  </button>
                </div>
              </form>
            )}
          </div>

          {/* 2FA & Active Sessions */}
          <div className="grid md:grid-cols-2 gap-5">
            <div className="rounded-2xl border border-[#DCE3DC] dark:border-[#293332] bg-white dark:bg-[#151D1E] p-6 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-[#111615] dark:text-[#F5F7F4] flex items-center gap-2">
                  <Shield className="w-4 h-4 text-[#4A6B00] dark:text-[#C6FF32]" />
                  Two-Factor Authentication (2FA)
                </h3>
                <span className="font-mono-tabular text-[11px] font-bold text-[#4A6B00] dark:text-[#C6FF32]">
                  {secSnapshot.enrolledMfaCount} Enrolled
                </span>
              </div>
              <p className="text-xs text-[#4D5954] dark:text-[#9BA5A1] leading-relaxed">
                {secSnapshot.enrolledMfaCount > 0
                  ? `Active MFA factors: ${secSnapshot.mfaFactors.map((f) => f.displayName || f.factorId).join(', ')}.`
                  : 'SMS and TOTP multi-factor enrollment require upgrading the Firebase project to Identity Platform (Blaze). Password reauthentication and server token verification are active today.'}
              </p>
            </div>

            <div className="rounded-2xl border border-[#DCE3DC] dark:border-[#293332] bg-white dark:bg-[#151D1E] p-6 space-y-3">
              <h3 className="text-sm font-bold text-[#111615] dark:text-[#F5F7F4] flex items-center gap-2">
                <Smartphone className="w-4 h-4 text-[#4A6B00] dark:text-[#C6FF32]" />
                Active Sessions
              </h3>
              <div className="text-xs text-[#4D5954] dark:text-[#9BA5A1] space-y-1">
                <div>
                  Current Session:{' '}
                  <span className="text-[#111615] dark:text-[#F5F7F4] font-semibold">
                    {typeof navigator !== 'undefined' ? navigator.platform || 'Web Browser' : 'Web Browser'}
                  </span>
                </div>
                <div>Last Sign-In: {secSnapshot.lastSignInTime || 'Active now'}</div>
                {settings.sessionsInvalidatedAfter && (
                  <div className="text-[#4A6B00] dark:text-[#C6FF32]">
                    Other sessions invalidated after: {new Date(settings.sessionsInvalidatedAfter).toLocaleString()}
                  </div>
                )}
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={handleInvalidateOtherSessions}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-[#DCE3DC] dark:border-[#293332] hover:border-red-500/50 text-xs font-bold text-[#111615] dark:text-[#F5F7F4]"
              >
                <LogOut className="w-3.5 h-3.5 text-red-500" />
                Log Out Other Sessions
              </button>
              <p className="text-[11px] text-[#4D5954] dark:text-[#9BA5A1]">
                Records a security checkpoint in your profile. Full server-side refresh token revocation activates automatically if upgraded to Cloud IAM Admin credentials.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* 3. PRIVACY */}
      {section === 'privacy' && (
        <div className="space-y-5">
          <div className="rounded-2xl border border-[#DCE3DC] dark:border-[#293332] bg-white dark:bg-[#151D1E] p-6 space-y-4">
            <h3 className="text-sm font-bold text-[#111615] dark:text-[#F5F7F4] flex items-center gap-2">
              <Lock className="w-4 h-4 text-[#4A6B00] dark:text-[#C6FF32]" />
              Profile Visibility &amp; Discovery Tier
            </h3>
            <div className="grid sm:grid-cols-3 gap-3">
              {(
                [
                  {
                    tier: 'Verified Scouts Only',
                    desc: 'Hidden from unverified users; approved scouts must obtain your consent.',
                  },
                  {
                    tier: 'Public Athlete ID',
                    desc: 'Public sporting highlights visible while phone & email remain private.',
                  },
                  {
                    tier: 'Private',
                    desc: 'Paused from discovery search until you re-enable visibility.',
                  },
                ] as const
              ).map((item) => {
                const active = settings.privacy.profileVisibility === item.tier;
                return (
                  <button
                    key={item.tier}
                    type="button"
                    onClick={async () => {
                      const next: UserSettingsPreferences = {
                        ...settings,
                        privacy: {
                          ...settings.privacy,
                          profileVisibility: item.tier,
                          publicAthleteProfile: item.tier === 'Public Athlete ID',
                        },
                      };
                      await onUpdateSettings(next);
                      if (onSyncAthletePrivacy) {
                        await onSyncAthletePrivacy(item.tier);
                      }
                      notifyOk(`Profile visibility updated to "${item.tier}".`);
                    }}
                    className={`p-3.5 rounded-xl border text-left transition-colors ${
                      active
                        ? 'border-[#4A6B00] dark:border-[#C6FF32] bg-[#C6FF32]/15'
                        : 'border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719]'
                    }`}
                  >
                    <div className="text-xs font-bold text-[#111615] dark:text-[#F5F7F4] flex items-center gap-1.5">
                      {active && <ShieldCheck className="w-3.5 h-3.5 text-[#4A6B00] dark:text-[#C6FF32]" />}
                      {item.tier}
                    </div>
                    <p className="text-[11px] text-[#4D5954] dark:text-[#9BA5A1] mt-1">{item.desc}</p>
                  </button>
                );
              })}
            </div>

            <div className="grid sm:grid-cols-2 gap-4 pt-3 border-t border-[#DCE3DC] dark:border-[#293332]">
              <div>
                <label className="block text-xs font-semibold text-[#111615] dark:text-[#F5F7F4] mb-1">
                  Contact Request Permissions
                </label>
                <select
                  value={settings.privacy.contactRequestPermission}
                  onChange={async (e) => {
                    const val = e.target.value as UserSettingsPreferences['privacy']['contactRequestPermission'];
                    await onUpdateSettings({
                      ...settings,
                      privacy: { ...settings.privacy, contactRequestPermission: val },
                    });
                    notifyOk('Updated contact request permission.');
                  }}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] text-xs"
                >
                  <option value="verified_scouts_only">Verified Scouts Only (Recommended)</option>
                  <option value="everyone_verified">Verified Scouts &amp; Event Organisers</option>
                  <option value="nobody">Disable Incoming Contact Requests</option>
                </select>
              </div>

              <label className="flex items-center justify-between p-3.5 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] cursor-pointer">
                <div>
                  <div className="text-xs font-bold text-[#111615] dark:text-[#F5F7F4]">
                    Performance Analytics Sharing
                  </div>
                  <div className="text-[11px] text-[#4D5954] dark:text-[#9BA5A1]">
                    Allow anonymized sporting benchmark trends
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={settings.privacy.dataSharingAnalytics}
                  onChange={async (e) => {
                    await onUpdateSettings({
                      ...settings,
                      privacy: { ...settings.privacy, dataSharingAnalytics: e.target.checked },
                    });
                    notifyOk('Updated data sharing preference.');
                  }}
                  className="accent-[#C6FF32] w-4 h-4"
                />
              </label>
            </div>
          </div>

          {/* Account Deletion Request */}
          <form
            onSubmit={handleDeleteRequest}
            className="rounded-2xl border border-red-500/30 bg-white dark:bg-[#151D1E] p-6 space-y-3"
          >
            <h3 className="text-sm font-bold text-red-500 flex items-center gap-2">
              <Trash2 className="w-4 h-4" />
              Request Account Deletion
            </h3>
            <p className="text-xs text-[#4D5954] dark:text-[#9BA5A1]">
              Submit a formal deletion request to remove your profile, uploaded records, and credentials
              in accordance with Khelvexa data protection policy.
            </p>
            {settings.deletionRequestedAt && (
              <div className="text-xs font-semibold text-amber-500">
                Deletion request recorded on {new Date(settings.deletionRequestedAt).toLocaleString()} ({settings.deletionReason}).
              </div>
            )}
            <div className="flex flex-col sm:flex-row gap-2.5">
              <input
                type="text"
                value={deleteReason}
                onChange={(e) => setDeleteReason(e.target.value)}
                placeholder="Optional reason for account deletion request"
                className="flex-1 px-3.5 py-2 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] text-xs"
              />
              <button
                type="submit"
                disabled={busy}
                className="px-4 py-2 rounded-xl border border-red-500/40 text-red-500 hover:bg-red-500/10 text-xs font-bold shrink-0"
              >
                Submit Deletion Request
              </button>
            </div>
          </form>
        </div>
      )}

      {/* 4. NOTIFICATIONS */}
      {section === 'notifications' && (
        <div className="rounded-2xl border border-[#DCE3DC] dark:border-[#293332] bg-white dark:bg-[#151D1E] p-6 space-y-3">
          <h3 className="text-sm font-bold text-[#111615] dark:text-[#F5F7F4]">
            Notification Channels &amp; Categories
          </h3>
          {(
            [
              {
                key: 'emailNotifications',
                title: 'Email Notifications',
                desc: 'Security alerts, trial invitations, and account verification updates via email.',
              },
              {
                key: 'inAppNotifications',
                title: 'In-App Alerts & Badge Counter',
                desc: 'Real-time notifications inside the Khelvexa navigation drawer.',
              },
              {
                key: 'eventUpdates',
                title: 'Sports Event & Registration Updates',
                desc: 'Deadlines, roster confirmations, and stadium updates across India.',
              },
              {
                key: 'communityActivity',
                title: 'Community Feed Activity',
                desc: 'Likes, comments, and replies on your sporting posts.',
              },
              {
                key: 'verificationUpdates',
                title: 'Verification & Review Updates',
                desc: 'Status alerts for scout badges, certificates, and admin feedback.',
              },
            ] as const
          ).map((item) => (
            <label
              key={item.key}
              className="flex items-center justify-between p-4 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] cursor-pointer"
            >
              <div>
                <div className="text-xs font-bold text-[#111615] dark:text-[#F5F7F4]">
                  {item.title}
                </div>
                <div className="text-[11px] text-[#4D5954] dark:text-[#9BA5A1] mt-0.5">
                  {item.desc}
                </div>
              </div>
              <input
                type="checkbox"
                checked={settings.notifications[item.key]}
                onChange={async (e) => {
                  await onUpdateSettings({
                    ...settings,
                    notifications: {
                      ...settings.notifications,
                      [item.key]: e.target.checked,
                    },
                  });
                  notifyOk(`Updated "${item.title}" preference.`);
                }}
                className="accent-[#C6FF32] w-4 h-4 shrink-0"
              />
            </label>
          ))}
        </div>
      )}

      {/* 5. LANGUAGE & ACCESSIBILITY */}
      {section === 'preferences' && (
        <div className="rounded-2xl border border-[#DCE3DC] dark:border-[#293332] bg-white dark:bg-[#151D1E] p-6 space-y-5">
          <div>
            <h3 className="text-sm font-bold text-[#111615] dark:text-[#F5F7F4] flex items-center gap-2 mb-2">
              <Globe className="w-4 h-4 text-[#4A6B00] dark:text-[#C6FF32]" />
              Regional Language Preference
            </h3>
            <select
              value={settings.language}
              onChange={async (e) => {
                await onUpdateSettings({
                  ...settings,
                  language: e.target.value as UserSettingsPreferences['language'],
                });
                notifyOk(`Preferred language saved: ${e.target.value}.`);
              }}
              className="w-full max-w-xs px-3.5 py-2.5 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] text-xs font-semibold"
            >
              <option value="English (India)">English (India)</option>
              <option value="Hindi">Hindi (हिन्दी)</option>
              <option value="Kannada">Kannada (ಕನ್ನಡ)</option>
              <option value="Tamil">Tamil (தமிழ்)</option>
              <option value="Marathi">Marathi (मराठी)</option>
            </select>
          </div>

          <div className="pt-4 border-t border-[#DCE3DC] dark:border-[#293332] space-y-3">
            <h3 className="text-sm font-bold text-[#111615] dark:text-[#F5F7F4] flex items-center gap-2">
              <Accessibility className="w-4 h-4 text-[#4A6B00] dark:text-[#C6FF32]" />
              Accessibility Controls
            </h3>

            <label className="flex items-center justify-between p-4 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] cursor-pointer">
              <div>
                <div className="text-xs font-bold text-[#111615] dark:text-[#F5F7F4]">
                  Reduced Motion
                </div>
                <div className="text-[11px] text-[#4D5954] dark:text-[#9BA5A1]">
                  Minimizes transitions and animated card motion across all pages.
                </div>
              </div>
              <input
                type="checkbox"
                checked={settings.accessibility.reducedMotion}
                onChange={async (e) => {
                  await onUpdateSettings({
                    ...settings,
                    accessibility: { ...settings.accessibility, reducedMotion: e.target.checked },
                  });
                  notifyOk('Reduced motion preference updated.');
                }}
                className="accent-[#C6FF32] w-4 h-4"
              />
            </label>

            <label className="flex items-center justify-between p-4 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] cursor-pointer">
              <div>
                <div className="text-xs font-bold text-[#111615] dark:text-[#F5F7F4]">
                  High Contrast Mode
                </div>
                <div className="text-[11px] text-[#4D5954] dark:text-[#9BA5A1]">
                  Strengthens focus outlines and card borders for outdoor stadium readability.
                </div>
              </div>
              <input
                type="checkbox"
                checked={settings.accessibility.highContrast}
                onChange={async (e) => {
                  await onUpdateSettings({
                    ...settings,
                    accessibility: { ...settings.accessibility, highContrast: e.target.checked },
                  });
                  notifyOk('High contrast preference updated.');
                }}
                className="accent-[#C6FF32] w-4 h-4"
              />
            </label>

            <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719]">
              <div>
                <div className="text-xs font-bold text-[#111615] dark:text-[#F5F7F4]">
                  Text Size Scale
                </div>
                <div className="text-[11px] text-[#4D5954] dark:text-[#9BA5A1]">
                  Increase base typography across dashboards and community feed.
                </div>
              </div>
              <div className="flex gap-2">
                {(['standard', 'large'] as const).map((scale) => (
                  <button
                    key={scale}
                    type="button"
                    onClick={async () => {
                      await onUpdateSettings({
                        ...settings,
                        accessibility: { ...settings.accessibility, fontScale: scale },
                      });
                      notifyOk(`Font scale set to ${scale}.`);
                    }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold capitalize ${
                      settings.accessibility.fontScale === scale
                        ? 'bg-[#C6FF32] text-[#080C0D]'
                        : 'border border-[#DCE3DC] dark:border-[#293332] bg-white dark:bg-[#151D1E]'
                    }`}
                  >
                    {scale}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 6. DATA, STORAGE & INSTALL */}
      {section === 'data' && (
        <div className="rounded-2xl border border-[#DCE3DC] dark:border-[#293332] bg-white dark:bg-[#151D1E] p-6 space-y-5">
          <div className="grid sm:grid-cols-2 gap-4">
            <div className="p-4 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] space-y-1.5">
              <div className="text-xs font-bold text-[#111615] dark:text-[#F5F7F4] flex items-center gap-1.5">
                <HardDrive className="w-4 h-4 text-[#4A6B00] dark:text-[#C6FF32]" />
                Local Offline Cache Footprint
              </div>
              <div className="font-mono-tabular text-2xl font-bold text-[#4A6B00] dark:text-[#C6FF32]">
                {localFootprintKb} KB
              </div>
              <p className="text-[11px] text-[#4D5954] dark:text-[#9BA5A1]">
                Cached locally for offline mobile browsing while Firestore syncs live changes.
              </p>
            </div>

            <div className="p-4 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] space-y-1.5">
              <div className="text-xs font-bold text-[#111615] dark:text-[#F5F7F4] flex items-center gap-1.5">
                <Database className="w-4 h-4 text-[#4A6B00] dark:text-[#C6FF32]" />
                Zero-Storage Hybrid Verification
              </div>
              <div className="text-xs font-mono-tabular font-semibold text-[#4A6B00] dark:text-[#C6FF32]">
                0 bytes stored in Cloud Storage
              </div>
              <p className="text-[11px] text-[#4D5954] dark:text-[#9BA5A1]">
                Uploaded verification files are checked in memory for Name &amp; Date of Birth
                consistency and immediately discarded. Only lightweight JSON review reports are
                saved for manual administrator approval.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => {
                onExportUserData();
                notifyOk('Downloaded your Khelvexa profile & preferences JSON export.');
              }}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#C6FF32] hover:bg-[#A7D927] text-[#080C0D] text-xs font-bold"
            >
              <Download className="w-4 h-4" />
              Export My Khelvexa Data (JSON)
            </button>

            <button
              type="button"
              onClick={() => {
                onClearLocalCache();
                notifyOk('Cleared local offline cache safely. Live Firestore records remain intact.');
              }}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-[#DCE3DC] dark:border-[#293332] text-xs font-bold text-[#111615] dark:text-[#F5F7F4]"
            >
              <RefreshCw className="w-4 h-4" />
              Reset Local Cache
            </button>
          </div>

          <div className="pt-4 border-t border-[#DCE3DC] dark:border-[#293332] space-y-2.5">
            <div className="text-xs font-bold text-[#111615] dark:text-[#F5F7F4]">
              Mobile App Installation (PWA)
            </div>
            <PWAInstallButton variant="card" />
          </div>
        </div>
      )}

      {/* 7. HELP, SUPPORT & ABOUT */}
      {section === 'support' && (
        <div className="rounded-2xl border border-[#DCE3DC] dark:border-[#293332] bg-white dark:bg-[#151D1E] p-6 space-y-5">
          <div className="space-y-2">
            <h3 className="text-sm font-bold text-[#111615] dark:text-[#F5F7F4] flex items-center gap-2">
              <Info className="w-4 h-4 text-[#4A6B00] dark:text-[#C6FF32]" />
              About Khelvexa
            </h3>
            <p className="text-xs text-[#4D5954] dark:text-[#9BA5A1] leading-relaxed">
              Khelvexa is India&apos;s athlete-first athletics technology platform uniting digital
              athlete identities, verified track &amp; field performance logs, community updates,
              verified scout discovery, and athletics event publishing across sprints, distance,
              relays, jumps, and throws.
            </p>
          </div>

          <div className="grid sm:grid-cols-2 gap-3.5">
            <div className="p-4 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] space-y-1.5">
              <div className="text-xs font-bold text-[#111615] dark:text-[#F5F7F4]">
                Scout Verification Governance
              </div>
              <p className="text-[11px] text-[#4D5954] dark:text-[#9BA5A1] leading-relaxed">
                AI document analysis extracts fields and flags inconsistencies for human administrators.
                AI alone never proves document authenticity or auto-approves badges.
              </p>
            </div>
            <div className="p-4 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] space-y-1.5">
              <div className="text-xs font-bold text-[#111615] dark:text-[#F5F7F4]">
                Safeguarding &amp; Support Desk
              </div>
              <p className="text-[11px] text-[#4D5954] dark:text-[#9BA5A1] leading-relaxed">
                Minor athletes require explicit parent/guardian consent before contact acceptance.
                Platform support &amp; trust desk: <strong>trust@khelvexa.in</strong>
              </p>
            </div>
          </div>

          <div className="text-[11px] font-mono-tabular text-[#4D5954] dark:text-[#9BA5A1]">
            Platform Release: Khelvexa v2.4 · PWA Installable Build · Role: {session.role.toUpperCase()}
          </div>
        </div>
      )}

      {/* Re-authentication modal for Change Email */}
      {reauthModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <form
            onSubmit={handleReauthAndChangeEmail}
            className="w-full max-w-md rounded-2xl border border-[#DCE3DC] dark:border-[#293332] bg-white dark:bg-[#151D1E] p-6 space-y-4 shadow-2xl"
          >
            <h3 className="text-base font-bold text-[#111615] dark:text-[#F5F7F4]">
              Confirm Password to Change Email
            </h3>
            <p className="text-xs text-[#4D5954] dark:text-[#9BA5A1]">
              For your security, please re-enter your current password to send a verification link
              to <strong>{newEmail}</strong>.
            </p>
            <input
              type="password"
              required
              autoFocus
              value={reauthPassword}
              onChange={(e) => setReauthPassword(e.target.value)}
              placeholder="Current password"
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] text-xs"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setReauthModalOpen(false);
                  setReauthPassword('');
                }}
                className="px-4 py-2 rounded-xl border border-[#DCE3DC] dark:border-[#293332] text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="px-4 py-2 rounded-xl bg-[#C6FF32] text-[#080C0D] text-xs font-bold disabled:opacity-50"
              >
                {busy ? 'Verifying...' : 'Confirm & Send Link'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
