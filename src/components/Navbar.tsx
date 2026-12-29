import React, { useState } from 'react';
import {
  Bell,
  Calendar,
  Compass,
  Home,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  ShieldCheck,
  Sun,
  User,
  Users,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AppRoute,
  AthleteProfile,
  AuthenticatedSession,
  ThemeMode,
} from '../types/khelvexa';
import { KhelvexaLogoMark, UserAvatar } from './BrandMark';
import { PWAInstallButton } from './PWAComponents';

interface NavbarProps {
  activeRoute: AppRoute;
  onNavigate: (route: AppRoute) => void;
  unreadNotifications: number;
  onOpenNotifications: () => void;
  onOpenLoginSelector: () => void;
  onOpenAthleteRegister: () => void;
  onLogout: () => void;
  session: AuthenticatedSession | null;
  activeAthlete: AthleteProfile;
  resolvedTheme: 'light' | 'dark';
  onCycleTheme: (mode: ThemeMode) => void;
  onOpenProtectedWorkspace: () => void;
}

const NAV_ITEMS: Array<{ route: AppRoute; label: string }> = [
  { route: 'home', label: 'Home' },
  { route: 'community', label: 'Community' },
  { route: 'discover', label: 'Discover' },
  { route: 'events', label: 'Events' },
  { route: 'how-it-works', label: 'How It Works' },
  { route: 'about', label: 'About' },
];

export function Navbar({
  activeRoute,
  onNavigate,
  unreadNotifications,
  onOpenNotifications,
  onOpenLoginSelector,
  onOpenAthleteRegister,
  onLogout,
  session,
  activeAthlete,
  resolvedTheme,
  onCycleTheme,
  onOpenProtectedWorkspace,
}: NavbarProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);

  const handleNav = (route: AppRoute) => {
    onNavigate(route);
    setMobileMenuOpen(false);
    setProfileMenuOpen(false);
  };

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5]/90 dark:bg-[#080C0D]/90 backdrop-blur-md">
        <div className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-6">
          {/* Brand Wordmark */}
          <button
            type="button"
            onClick={() => handleNav('home')}
            className="flex items-center gap-2.5 text-left whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C6FF32] rounded-lg py-1"
          >
            <KhelvexaLogoMark className="w-6 h-6 shrink-0" />
            <span className="font-display text-2xl font-extrabold tracking-wide text-[#111615] dark:text-[#F5F7F4]">
              KHELVEXA
            </span>
          </button>

          {/* Desktop Navigation Links */}
          <nav
            aria-label="Main navigation"
            className="hidden lg:flex items-center gap-7 text-sm font-medium"
          >
            {NAV_ITEMS.map((item) => {
              const isActive = activeRoute === item.route;
              return (
                <button
                  key={item.route}
                  type="button"
                  onClick={() => handleNav(item.route)}
                  className={`relative py-1.5 whitespace-nowrap shrink-0 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C6FF32] rounded ${
                    isActive
                      ? 'text-[#111615] dark:text-[#F5F7F4] font-semibold'
                      : 'text-[#4D5954] dark:text-[#9BA5A1] hover:text-[#111615] dark:hover:text-[#F5F7F4]'
                  }`}
                >
                  {item.label}
                  {isActive && (
                    <motion.span
                      layoutId="nav-active-underline"
                      transition={{ duration: 0.2 }}
                      className="absolute left-0 right-0 -bottom-0.5 h-0.5 bg-[#4A6B00] dark:bg-[#C6FF32] rounded-full"
                    />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Right Actions */}
          <div className="flex items-center gap-2.5 shrink-0">
            <PWAInstallButton variant="compact" />
            <button
              type="button"
              onClick={() => onCycleTheme(resolvedTheme === 'dark' ? 'light' : 'dark')}
              aria-label={resolvedTheme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              className="w-10 h-10 rounded-lg border border-[#DCE3DC] dark:border-[#293332] bg-white dark:bg-[#151D1E] text-[#4D5954] dark:text-[#9BA5A1] hover:text-[#111615] dark:hover:text-[#F5F7F4] flex items-center justify-center transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C6FF32]"
            >
              {resolvedTheme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={onOpenNotifications}
              aria-label={`Notifications (${unreadNotifications} unread)`}
              className="relative w-10 h-10 rounded-lg border border-[#DCE3DC] dark:border-[#293332] bg-white dark:bg-[#151D1E] text-[#4D5954] dark:text-[#9BA5A1] hover:text-[#111615] dark:hover:text-[#F5F7F4] flex items-center justify-center transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C6FF32]"
            >
              <Bell className="w-4 h-4" />
              {unreadNotifications > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#C6FF32] text-[#080C0D] text-[10px] font-bold flex items-center justify-center tabular-nums">
                  {unreadNotifications}
                </span>
              )}
            </button>

            {/* Profile Avatar Menu */}
            {session && (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setProfileMenuOpen((v) => !v)}
                  aria-label="Account menu"
                  className="flex items-center gap-2 h-10 pl-1.5 pr-2.5 rounded-lg border border-[#DCE3DC] dark:border-[#293332] bg-white dark:bg-[#151D1E] hover:border-[#4A6B00] dark:hover:border-[#C6FF32] transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C6FF32]"
                >
                  <UserAvatar
                    src={
                      session.photoUrl ||
                      (session.role === 'athlete' && activeAthlete.id === session.uid
                        ? activeAthlete.avatarUrl
                        : undefined)
                    }
                    name={session.displayName}
                    className="w-7 h-7 rounded-full"
                    textClassName="text-[11px]"
                  />
                  <span className="hidden sm:inline text-xs font-semibold text-[#111615] dark:text-[#F5F7F4] whitespace-nowrap max-w-[110px] truncate">
                    {session.displayName.split(' ')[0]}
                  </span>
                </button>

                <AnimatePresence>
                  {profileMenuOpen && (
                    <motion.div
                      initial={{ opacity: 0, y: 6, scale: 0.98 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: 6, scale: 0.98 }}
                      transition={{ duration: 0.15 }}
                      className="absolute right-0 mt-2 w-64 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-white dark:bg-[#151D1E] shadow-xl p-3 z-50"
                    >
                      <div className="pb-2.5 mb-2.5 border-b border-[#DCE3DC] dark:border-[#293332]">
                        <div className="text-sm font-semibold text-[#111615] dark:text-[#F5F7F4] truncate">
                          {session.displayName}
                        </div>
                        <div className="text-xs text-[#4D5954] dark:text-[#9BA5A1] truncate">
                          {session.email}
                        </div>
                        <div className="text-[11px] font-semibold text-[#4A6B00] dark:text-[#C6FF32] mt-1 capitalize flex items-center gap-1">
                          <ShieldCheck className="w-3.5 h-3.5" />
                          <span>
                            {session.role} · {session.verificationStatus}
                          </span>
                        </div>
                      </div>

                      <div className="space-y-1">
                        <button
                          type="button"
                          onClick={() => {
                            setProfileMenuOpen(false);
                            onOpenProtectedWorkspace();
                          }}
                          className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-medium text-[#111615] dark:text-[#F5F7F4] hover:bg-[#ECF0EA] dark:hover:bg-[#101719] transition-colors"
                        >
                          <LayoutDashboard className="w-4 h-4 text-[#4A6B00] dark:text-[#C6FF32]" />
                          Open {session.role} Workspace
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setProfileMenuOpen(false);
                            onLogout();
                          }}
                          className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-medium text-red-500 hover:bg-red-500/10 transition-colors"
                        >
                          <LogOut className="w-4 h-4" />
                          Log Out
                        </button>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            )}

            {!session ? (
              <>
                <button
                  type="button"
                  onClick={onOpenLoginSelector}
                  className="hidden md:inline-flex items-center justify-center px-3.5 py-2 rounded-lg border border-[#DCE3DC] dark:border-[#293332] text-xs font-semibold text-[#111615] dark:text-[#F5F7F4] hover:bg-[#ECF0EA] dark:hover:bg-[#151D1E] transition-colors whitespace-nowrap shrink-0"
                >
                  Log In
                </button>
                <button
                  type="button"
                  onClick={onOpenAthleteRegister}
                  className="hidden sm:inline-flex items-center justify-center px-4 py-2 rounded-lg bg-[#C6FF32] hover:bg-[#A7D927] text-[#080C0D] text-xs font-bold tracking-wide transition-colors whitespace-nowrap shrink-0 kx-lime-glow-hover"
                >
                  Create Athlete Profile
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={onOpenProtectedWorkspace}
                className="hidden sm:inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#C6FF32] hover:bg-[#A7D927] text-[#080C0D] text-xs font-bold tracking-wide transition-colors whitespace-nowrap shrink-0 capitalize"
              >
                <LayoutDashboard className="w-3.5 h-3.5" />
                {session.role} Portal
              </button>
            )}

            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="Toggle navigation menu"
              className="lg:hidden w-10 h-10 rounded-lg border border-[#DCE3DC] dark:border-[#293332] bg-white dark:bg-[#151D1E] text-[#111615] dark:text-[#F5F7F4] flex items-center justify-center shrink-0"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Slide-Down Navigation Drawer */}
        <AnimatePresence>
          {mobileMenuOpen && (
            <motion.div
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.18 }}
              className="lg:hidden border-t border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] px-4 py-4 space-y-2"
            >
              <div className="grid grid-cols-2 gap-2">
                {NAV_ITEMS.map((item) => (
                  <button
                    key={item.route}
                    type="button"
                    onClick={() => handleNav(item.route)}
                    className={`px-3 py-3 rounded-lg text-sm font-medium text-left transition-colors ${
                      activeRoute === item.route
                        ? 'bg-[#C6FF32] text-[#080C0D] font-semibold'
                        : 'bg-white dark:bg-[#151D1E] text-[#111615] dark:text-[#F5F7F4] border border-[#DCE3DC] dark:border-[#293332]'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
              {!session ? (
                <div className="pt-2 flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      onOpenLoginSelector();
                    }}
                    className="flex-1 py-3 rounded-lg border border-[#DCE3DC] dark:border-[#293332] bg-white dark:bg-[#151D1E] text-sm font-semibold text-[#111615] dark:text-[#F5F7F4]"
                  >
                    Log In
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      onOpenAthleteRegister();
                    }}
                    className="flex-1 py-3 rounded-lg bg-[#C6FF32] text-[#080C0D] text-sm font-bold"
                  >
                    Create Profile
                  </button>
                </div>
              ) : (
                <div className="pt-2 flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      onOpenProtectedWorkspace();
                    }}
                    className="flex-1 py-3 rounded-lg bg-[#C6FF32] text-[#080C0D] text-sm font-bold capitalize"
                  >
                    {session.role} Workspace
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      onLogout();
                    }}
                    className="px-4 py-3 rounded-lg border border-red-500/40 text-sm font-semibold text-red-500"
                  >
                    Log Out
                  </button>
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </header>

      {/* Dedicated Mobile App Bottom Bar (<15% viewport height) */}
      <nav
        aria-label="Mobile quick navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 h-14 border-t border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5]/95 dark:bg-[#080C0D]/95 backdrop-blur-md grid grid-cols-5"
      >
        {(
          [
            { route: 'home', label: 'Home', Icon: Home },
            { route: 'community', label: 'Feed', Icon: Users },
            { route: 'discover', label: 'Discover', Icon: Compass },
            { route: 'events', label: 'Events', Icon: Calendar },
          ] as const
        ).map(({ route, label, Icon }) => {
          const active = activeRoute === route;
          return (
            <button
              key={route}
              type="button"
              onClick={() => handleNav(route)}
              className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors ${
                active
                  ? 'text-[#4A6B00] dark:text-[#C6FF32] font-semibold'
                  : 'text-[#4D5954] dark:text-[#9BA5A1]'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{label}</span>
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => (session ? onOpenProtectedWorkspace() : onOpenLoginSelector())}
          className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors ${
            activeRoute === 'dashboard'
              ? 'text-[#4A6B00] dark:text-[#C6FF32] font-semibold'
              : 'text-[#4D5954] dark:text-[#9BA5A1]'
          }`}
        >
          <User className="w-4 h-4" />
          <span>{session ? 'Portal' : 'Log In'}</span>
        </button>
      </nav>
    </>
  );
}
