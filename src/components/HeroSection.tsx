import React, { useEffect, useRef, useState } from 'react';
import { motion, useReducedMotion, useScroll, useTransform } from 'motion/react';
import {
  ArrowRight,
  Award,
  Calendar,
  CheckCircle2,
  Compass,
  FileCheck2,
  Monitor,
  Moon,
  ShieldCheck,
  Sun,
  TrendingUp,
  Trophy,
  User,
} from 'lucide-react';
import { ASSETS } from '../data/khelvexaData';
import { AppRoute, AthleteProfile, SportsEvent, ThemeMode } from '../types/khelvexa';
import { KhelvexaLogoMark, ResilientImage } from './BrandMark';

interface HeroSectionProps {
  activeAthlete?: AthleteProfile;
  featuredEvent?: SportsEvent;
  onCreateProfile: () => void;
  onExploreEvents: () => void;
  onOpenDashboard: (tab?: string) => void;
  onApplyEvent: (event: SportsEvent) => void;
  themeMode: ThemeMode;
  onSetTheme: (mode: ThemeMode) => void;
  onNavigate: (route: AppRoute) => void;
}

function AnimatedStatNumber({
  target,
  suffix = '',
  durationMs = 1100,
}: {
  target: number;
  suffix?: string;
  durationMs?: number;
}) {
  const prefersReduced = useReducedMotion();
  const [value, setValue] = useState(prefersReduced ? target : 0);

  useEffect(() => {
    if (prefersReduced) {
      setValue(target);
      return;
    }
    let frameId = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const progress = Math.min((now - start) / durationMs, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      setValue(Math.round(target * eased));
      if (progress < 1) {
        frameId = requestAnimationFrame(tick);
      }
    };
    frameId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frameId);
  }, [target, durationMs, prefersReduced]);

  return (
    <span className="tabular-nums">
      {value}
      {suffix}
    </span>
  );
}

type MockupTab = 'dashboard' | 'profile' | 'achievements' | 'performance' | 'events';

export function HeroSection({
  activeAthlete,
  featuredEvent,
  onCreateProfile,
  onExploreEvents,
  onOpenDashboard,
  onApplyEvent,
  themeMode,
  onSetTheme,
  onNavigate,
}: HeroSectionProps) {
  const prefersReduced = useReducedMotion();
  const [mockupTab, setMockupTab] = useState<MockupTab>('dashboard');
  const heroFrameRef = useRef<HTMLDivElement | null>(null);
  const { scrollYProgress } = useScroll({
    target: heroFrameRef,
    offset: ['start start', 'end start'],
  });
  const bgParallaxY = useTransform(scrollYProgress, [0, 1], [0, prefersReduced ? 0 : 42]);
  const glowParallaxY = useTransform(scrollYProgress, [0, 1], [0, prefersReduced ? 0 : -28]);

  const fadeUp = (delay = 0) =>
    prefersReduced
      ? {}
      : {
          initial: { opacity: 0, y: 18 },
          animate: { opacity: 1, y: 0 },
          transition: { duration: 0.5, delay, ease: [0.16, 1, 0.3, 1] as const },
        };

  return (
    <section className="relative overflow-hidden border-b border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#080C0D]">
      {/* Cinematic Hero Frame */}
      <div className="relative max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 pt-10 lg:pt-14 pb-12">
        <div
          ref={heroFrameRef}
          className="relative rounded-2xl overflow-hidden border border-[#DCE3DC] dark:border-[#293332] bg-[#0B1011] kx-card-depth"
        >
          {/* Background Athlete Photography with subtle parallax */}
          <motion.div
            style={prefersReduced ? undefined : { y: bgParallaxY }}
            className="absolute -inset-4 will-change-transform"
          >
            <ResilientImage
              src={ASSETS.heroSprinter}
              alt="Indian track and field sprinter looking upward under stadium floodlights"
              className="w-full h-full object-cover object-center lg:object-[72%_20%]"
            />
            <div className="absolute inset-0 bg-gradient-to-r from-[#080C0D] via-[#080C0D]/85 to-[#080C0D]/25" />
            <div className="absolute inset-0 bg-gradient-to-t from-[#080C0D] via-transparent to-[#080C0D]/30" />
            <motion.div
              aria-hidden="true"
              style={prefersReduced ? undefined : { y: glowParallaxY }}
              className="absolute -left-24 top-1/3 w-96 h-96 rounded-full bg-[#C6FF32]/12 blur-3xl pointer-events-none"
            />
          </motion.div>

          {/* Hero Foreground Content */}
          <div className="relative z-10 grid lg:grid-cols-12 gap-8 items-end p-6 sm:p-10 lg:p-14 min-h-[470px] lg:min-h-[540px]">
            <div className="lg:col-span-7 space-y-5">
              <motion.p
                {...fadeUp(0.05)}
                className="text-xs font-bold tracking-[0.2em] text-[#C6FF32]"
              >
                FOR ATHLETES ACROSS INDIA
              </motion.p>

              <motion.h1
                {...fadeUp(0.12)}
                className="font-display italic font-extrabold text-[clamp(2.5rem,5vw,4.35rem)] leading-[0.95] tracking-tight text-[#F5F7F4] max-w-2xl text-balance"
              >
                BUILD YOUR SPORTS IDENTITY.
              </motion.h1>

              <motion.p
                {...fadeUp(0.18)}
                className="font-display italic font-bold text-xl sm:text-2xl tracking-wide text-[#C6FF32]"
              >
                SHOWCASE. TRACK. COMPETE.
              </motion.p>

              <motion.p
                {...fadeUp(0.24)}
                className="text-sm sm:text-base text-[#D4DCD8] max-w-xl leading-relaxed"
              >
                A dedicated platform for athletes to build their professional sports identity,
                showcase achievements, track performance, connect with opportunities and discover
                sporting events across India.
              </motion.p>

              <motion.div {...fadeUp(0.3)} className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={onCreateProfile}
                  className="kx-btn-elevated inline-flex items-center gap-2 px-5 py-3 rounded-lg bg-[#C6FF32] hover:bg-[#A7D927] text-[#080C0D] text-xs sm:text-sm font-bold tracking-wide whitespace-nowrap shrink-0 kx-lime-glow"
                >
                  CREATE ATHLETE PROFILE
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={onExploreEvents}
                  className="kx-btn-elevated inline-flex items-center gap-2 px-5 py-3 rounded-lg border border-[#293332] bg-[#151D1E]/90 hover:bg-[#1E292A] text-[#F5F7F4] text-xs sm:text-sm font-semibold tracking-wide whitespace-nowrap shrink-0"
                >
                  <Calendar className="w-4 h-4 text-[#C6FF32]" />
                  EXPLORE EVENTS
                </button>
              </motion.div>

              {/* Animated KPI Strip */}
              <motion.div
                {...fadeUp(0.36)}
                className="grid grid-cols-2 sm:grid-cols-4 gap-4 sm:gap-6 pt-5 border-t border-white/10 max-w-xl"
              >
                <div>
                  <div className="font-display text-2xl sm:text-3xl font-extrabold text-[#F5F7F4]">
                    <AnimatedStatNumber target={50} suffix="K+" />
                  </div>
                  <div className="text-xs text-[#9BA5A1]">Verified Athletes</div>
                </div>
                <div>
                  <div className="font-display text-2xl sm:text-3xl font-extrabold text-[#F5F7F4]">
                    <AnimatedStatNumber target={1} suffix="K+" />
                  </div>
                  <div className="text-xs text-[#9BA5A1]">Sporting Events</div>
                </div>
                <div>
                  <div className="font-display text-2xl sm:text-3xl font-extrabold text-[#F5F7F4]">
                    <AnimatedStatNumber target={20} />
                  </div>
                  <div className="text-xs text-[#9BA5A1]">Athletics Disciplines</div>
                </div>
                <div>
                  <div className="font-display text-2xl sm:text-3xl font-extrabold text-[#C6FF32]">
                    <AnimatedStatNumber target={98} suffix="%" />
                  </div>
                  <div className="text-xs text-[#9BA5A1]">Profile Growth</div>
                </div>
              </motion.div>
            </div>

            {/* Floating Performance Sparkline Card */}
            <div className="lg:col-span-5 flex lg:justify-end items-end">
              <motion.div
                {...fadeUp(0.35)}
                whileHover={prefersReduced ? undefined : { y: -3 }}
                transition={{ duration: 0.2 }}
                className="w-full max-w-[270px] rounded-xl border border-[#293332] bg-[#151D1E]/90 backdrop-blur-md p-4 shadow-2xl"
              >
                <div className="flex items-center justify-between mb-1">
                  <span className="text-xs font-medium text-[#9BA5A1]">Season Performance</span>
                  <span className="text-[11px] font-medium text-[#C6FF32]">400m Sprint</span>
                </div>
                <div className="flex items-baseline gap-2 mb-3">
                  <TrendingUp className="w-4 h-4 text-[#C6FF32]" />
                  <span className="font-mono-tabular text-2xl font-bold text-[#C6FF32]">
                    {activeAthlete?.performanceGrowth || '0%'}
                  </span>
                  <span className="text-xs text-[#9BA5A1] font-mono-tabular">
                    {activeAthlete?.personalBest ? `PB ${activeAthlete.personalBest}` : 'No PB logged'}
                  </span>
                </div>
                <svg viewBox="0 0 220 64" className="w-full h-14 overflow-visible" aria-hidden="true">
                  <defs>
                    <linearGradient id="heroChartFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#C6FF32" stopOpacity="0.35" />
                      <stop offset="100%" stopColor="#C6FF32" stopOpacity="0.0" />
                    </linearGradient>
                  </defs>
                  <path
                    d="M4 54 C 36 52, 54 34, 86 38 C 118 42, 138 22, 168 20 C 190 18, 204 10, 216 4 L 216 62 L 4 62 Z"
                    fill="url(#heroChartFill)"
                  />
                  <path
                    d="M4 54 C 36 52, 54 34, 86 38 C 118 42, 138 22, 168 20 C 190 18, 204 10, 216 4"
                    fill="none"
                    stroke="#C6FF32"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                  />
                  <circle cx="216" cy="4" r="4" fill="#C6FF32" />
                </svg>
              </motion.div>
            </div>
          </div>
        </div>

        {/* Layered Interactive Workspace Showcase (Phone + Laptop Dashboard + Appearance Card) */}
        <motion.div
          {...fadeUp(0.42)}
          className="mt-8 grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch"
        >
          {/* Left: Smartphone Companion Preview */}
          <div className="lg:col-span-3 rounded-2xl border border-[#DCE3DC] dark:border-[#293332] bg-white dark:bg-[#101719] p-4 flex flex-col justify-between kx-card-depth">
            <div>
              <div className="flex items-center justify-between pb-3 border-b border-[#DCE3DC] dark:border-[#293332]">
                <div className="flex items-center gap-2">
                  <KhelvexaLogoMark className="w-4 h-4" />
                  <span className="text-xs font-bold tracking-wide text-[#111615] dark:text-[#F5F7F4]">
                    MOBILE APP
                  </span>
                </div>
                <span className="font-mono-tabular text-[11px] text-[#4D5954] dark:text-[#9BA5A1]">
                  India · Sync Ready
                </span>
              </div>

              <div className="mt-3 rounded-xl overflow-hidden relative h-28 border border-[#DCE3DC] dark:border-[#293332]">
                <ResilientImage
                  src={ASSETS.athleticsTrack}
                  alt="Track training session"
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#080C0D]/90 via-[#080C0D]/40 to-transparent p-3 flex flex-col justify-end">
                  <div className="text-sm font-bold text-[#F5F7F4]">
                    {activeAthlete?.name ? `Hi, ${activeAthlete.name.split(' ')[0]}` : 'Welcome, Athlete'}
                  </div>
                  <div className="text-[11px] text-[#D4DCD8]">
                    Keep pushing your limits today
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 mt-3">
                {(
                  [
                    { label: 'My Profile', tab: 'profile', Icon: User },
                    { label: 'Performance', tab: 'performance', Icon: TrendingUp },
                    { label: 'Events', tab: 'events', Icon: Calendar },
                    { label: 'Achievements', tab: 'achievements', Icon: Trophy },
                  ] as const
                ).map(({ label, tab, Icon }) => (
                  <button
                    key={label}
                    type="button"
                    onClick={() => setMockupTab(tab)}
                    className={`p-2.5 rounded-xl border text-left transition-colors ${
                      mockupTab === tab
                        ? 'border-[#4A6B00] dark:border-[#C6FF32] bg-[#ECF0EA] dark:bg-[#151D1E]'
                        : 'border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#151D1E]/70 hover:border-[#4A6B00]/50 dark:hover:border-[#C6FF32]/50'
                    }`}
                  >
                    <Icon className="w-4 h-4 text-[#4A6B00] dark:text-[#C6FF32] mb-1.5" />
                    <div className="text-xs font-medium text-[#111615] dark:text-[#F5F7F4]">
                      {label}
                    </div>
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-3 pt-3 border-t border-[#DCE3DC] dark:border-[#293332]">
              <div className="text-[11px] text-[#4D5954] dark:text-[#9BA5A1]">
                Today&apos;s Training Log · 400m
              </div>
              <div className="flex items-baseline justify-between mt-1">
                <span className="font-mono-tabular text-xl font-bold text-[#111615] dark:text-[#F5F7F4]">
                  {activeAthlete?.personalBest || '—'}
                </span>
                <span className="text-xs font-semibold text-[#4A6B00] dark:text-[#C6FF32]">
                  {activeAthlete?.performanceGrowth || 'Start logging'}
                </span>
              </div>
            </div>
          </div>

          {/* Center: Interactive Laptop Athlete Dashboard */}
          <div className="lg:col-span-6 rounded-2xl border border-[#DCE3DC] dark:border-[#293332] bg-white dark:bg-[#101719] overflow-hidden flex flex-col kx-card-depth">
            {/* Top Mockup Header */}
            <div className="px-4 py-3 border-b border-[#DCE3DC] dark:border-[#293332] flex items-center justify-between gap-4 bg-[#F6F8F5] dark:bg-[#0B1011]">
              <div className="flex items-center gap-2">
                <KhelvexaLogoMark className="w-4 h-4" />
                <span className="font-display text-sm font-bold tracking-wider text-[#111615] dark:text-[#F5F7F4]">
                  KHELVEXA ATHLETE WORKSPACE
                </span>
              </div>
              <button
                type="button"
                onClick={() => onOpenDashboard(mockupTab)}
                className="text-xs font-semibold text-[#4A6B00] dark:text-[#C6FF32] hover:underline flex items-center gap-1 whitespace-nowrap shrink-0"
              >
                Open Full Dashboard
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 flex-1">
              {/* Interactive Preview Sidebar */}
              <div className="sm:col-span-4 border-b sm:border-b-0 sm:border-r border-[#DCE3DC] dark:border-[#293332] p-3 space-y-1 bg-[#F6F8F5]/60 dark:bg-[#0D1314]">
                {(
                  [
                    { id: 'dashboard', label: 'Dashboard', Icon: Monitor },
                    { id: 'profile', label: 'My Profile', Icon: User },
                    { id: 'achievements', label: 'Achievements', Icon: Award },
                    { id: 'performance', label: 'Performance', Icon: TrendingUp },
                    { id: 'events', label: 'Events', Icon: Calendar },
                  ] as const
                ).map(({ id, label, Icon }) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setMockupTab(id)}
                    className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium transition-colors text-left ${
                      mockupTab === id
                        ? 'bg-[#C6FF32] text-[#080C0D] font-bold'
                        : 'text-[#4D5954] dark:text-[#9BA5A1] hover:bg-[#ECF0EA] dark:hover:bg-[#151D1E] hover:text-[#111615] dark:hover:text-[#F5F7F4]'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{label}</span>
                  </button>
                ))}
              </div>

              {/* Interactive Preview Main Viewport */}
              <div className="sm:col-span-8 p-4 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="text-xs text-[#4D5954] dark:text-[#9BA5A1]">Welcome back,</div>
                    <div className="text-base font-bold text-[#111615] dark:text-[#F5F7F4]">
                      {activeAthlete?.name || 'Your Athlete Profile'}
                    </div>
                    <div className="text-xs text-[#4D5954] dark:text-[#9BA5A1]">
                      {activeAthlete
                        ? `Athlete · ${activeAthlete.sport} · ${activeAthlete.city}`
                        : 'Create your profile to start tracking'}
                    </div>
                  </div>
                  <div className="flex items-center gap-2.5 px-3 py-2 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#151D1E]">
                    <span className="font-mono-tabular text-sm font-bold text-[#4A6B00] dark:text-[#C6FF32]">
                      {activeAthlete?.profileCompleteness ?? 0}%
                    </span>
                    <div className="text-[11px] leading-tight text-[#4D5954] dark:text-[#9BA5A1]">
                      Profile
                      <br />
                      Completeness
                    </div>
                  </div>
                </div>

                {/* KPI Mini Row */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <div className="p-2.5 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#151D1E]">
                    <div className="font-mono-tabular text-base font-bold text-[#111615] dark:text-[#F5F7F4]">
                      {activeAthlete?.achievementsCount ?? 0}
                    </div>
                    <div className="text-[11px] text-[#4D5954] dark:text-[#9BA5A1]">
                      Achievements
                    </div>
                  </div>
                  <div className="p-2.5 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#151D1E]">
                    <div className="font-mono-tabular text-base font-bold text-[#111615] dark:text-[#F5F7F4]">
                      {activeAthlete?.eventsParticipated ?? 0}
                    </div>
                    <div className="text-[11px] text-[#4D5954] dark:text-[#9BA5A1]">Events</div>
                  </div>
                  <div className="p-2.5 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#151D1E]">
                    <div className="font-mono-tabular text-base font-bold text-[#4A6B00] dark:text-[#C6FF32]">
                      {activeAthlete?.performanceGrowth || '0%'}
                    </div>
                    <div className="text-[11px] text-[#4D5954] dark:text-[#9BA5A1]">Growth</div>
                  </div>
                  <div className="p-2.5 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#151D1E]">
                    <div className="font-mono-tabular text-base font-bold text-[#111615] dark:text-[#F5F7F4]">
                      {activeAthlete?.certificatesCount ?? 0}
                    </div>
                    <div className="text-[11px] text-[#4D5954] dark:text-[#9BA5A1]">
                      Certificates
                    </div>
                  </div>
                </div>

                {/* Contextual Tab Preview */}
                {mockupTab === 'dashboard' && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {featuredEvent ? (
                      <div className="rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#151D1E] overflow-hidden">
                        <div className="h-20 relative">
                          <ResilientImage
                            src={featuredEvent.imageUrl}
                            alt={featuredEvent.title}
                            sport={featuredEvent.sport}
                            className="w-full h-full object-cover"
                          />
                          <div className="absolute inset-0 bg-gradient-to-t from-[#080C0D]/80 to-transparent" />
                        </div>
                        <div className="p-3">
                          <div className="text-[11px] font-semibold text-[#4A6B00] dark:text-[#C6FF32]">
                            {featuredEvent.sport} · {featuredEvent.level}
                          </div>
                          <div className="text-xs font-bold text-[#111615] dark:text-[#F5F7F4] mt-0.5">
                            {featuredEvent.title}
                          </div>
                          <div className="text-[11px] text-[#4D5954] dark:text-[#9BA5A1] mt-1">
                            {featuredEvent.dateRange} · {featuredEvent.state}
                          </div>
                          <button
                            type="button"
                            onClick={() => onApplyEvent(featuredEvent)}
                            className="kx-btn-elevated mt-2.5 w-full py-1.5 rounded-md bg-[#C6FF32] hover:bg-[#A7D927] text-[#080C0D] text-xs font-bold"
                          >
                            {featuredEvent.registered ? 'Registered' : 'Apply Now'}
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="rounded-xl border border-dashed border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#151D1E] p-4 flex flex-col justify-between">
                        <div>
                          <div className="text-[11px] font-bold uppercase tracking-wider text-[#4A6B00] dark:text-[#C6FF32]">
                            UPCOMING COMPETITIONS
                          </div>
                          <p className="text-xs text-[#4D5954] dark:text-[#9BA5A1] mt-1.5 leading-relaxed">
                            No events available right now. Stay tuned for upcoming competitions!
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => onNavigate('events')}
                          className="mt-3 w-full py-1.5 rounded-md border border-[#DCE3DC] dark:border-[#293332] bg-white dark:bg-[#101719] text-xs font-semibold text-[#111615] dark:text-[#F5F7F4] hover:border-[#4A6B00] dark:hover:border-[#C6FF32]"
                        >
                          Open Events Directory
                        </button>
                      </div>
                    )}

                    <div className="rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#151D1E] p-3 space-y-2.5">
                      <div className="text-xs font-semibold text-[#111615] dark:text-[#F5F7F4]">
                        Recent Activity
                      </div>
                      {activeAthlete && activeAthlete.achievements.length > 0 ? (
                        activeAthlete.achievements.slice(0, 2).map((ach) => (
                          <div
                            key={ach.id}
                            className="flex items-start gap-2 text-xs border-b last:border-b-0 border-[#DCE3DC] dark:border-[#293332] pb-2 last:pb-0"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5 text-[#4A6B00] dark:text-[#C6FF32] shrink-0 mt-0.5" />
                            <div>
                              <div className="font-medium text-[#111615] dark:text-[#F5F7F4]">
                                {ach.title}
                              </div>
                              <div className="text-[11px] text-[#4D5954] dark:text-[#9BA5A1]">
                                {ach.medal} · {ach.verification}
                              </div>
                            </div>
                          </div>
                        ))
                      ) : (
                        <p className="text-xs text-[#4D5954] dark:text-[#9BA5A1] leading-relaxed">
                          Sign in or create your athlete profile to log medals, results, and
                          verified achievements.
                        </p>
                      )}
                    </div>
                  </div>
                )}

                {mockupTab === 'profile' && (
                  <div className="rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#151D1E] p-3.5 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-[#111615] dark:text-[#F5F7F4]">
                        Digital Athlete Identity Card
                      </span>
                      <span className="text-[11px] font-semibold text-[#4A6B00] dark:text-[#C6FF32] flex items-center gap-1">
                        <ShieldCheck className="w-3.5 h-3.5" />
                        {activeAthlete ? 'Verified ID' : 'Ready to Create'}
                      </span>
                    </div>
                    <p className="text-xs text-[#4D5954] dark:text-[#9BA5A1] leading-relaxed">
                      {activeAthlete?.bio ||
                        'Build your digital sports identity with verified personal bests, certificates, and event history.'}
                    </p>
                    <div className="text-xs text-[#111615] dark:text-[#F5F7F4] pt-1 font-mono-tabular">
                      {activeAthlete
                        ? `Club: ${activeAthlete.club} · Status: ${activeAthlete.availability}`
                        : 'Status: Open for Registration'}
                    </div>
                  </div>
                )}

                {mockupTab === 'achievements' && (
                  <div className="space-y-2">
                    {activeAthlete && activeAthlete.achievements.length > 0 ? (
                      activeAthlete.achievements.map((ach) => (
                        <div
                          key={ach.id}
                          className="p-2.5 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#151D1E] flex items-center justify-between gap-2"
                        >
                          <div>
                            <div className="text-xs font-semibold text-[#111615] dark:text-[#F5F7F4]">
                              {ach.title}
                            </div>
                            <div className="text-[11px] text-[#4D5954] dark:text-[#9BA5A1]">
                              {ach.level} · {ach.medal} · {ach.date}
                            </div>
                          </div>
                          <span className="text-[11px] font-mono-tabular text-[#4A6B00] dark:text-[#C6FF32] shrink-0">
                            {ach.verification}
                          </span>
                        </div>
                      ))
                    ) : (
                      <div className="p-3 rounded-xl border border-dashed border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#151D1E] text-xs text-[#4D5954] dark:text-[#9BA5A1]">
                        No achievements logged yet. Upload certificates after signing in.
                      </div>
                    )}
                  </div>
                )}

                {mockupTab === 'performance' && (
                  <div className="rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#151D1E] p-3">
                    <div className="text-xs font-semibold text-[#111615] dark:text-[#F5F7F4] mb-2">
                      Season Progression ({activeAthlete?.discipline || 'Track & Field'})
                    </div>
                    {activeAthlete && activeAthlete.performanceHistory.length > 0 ? (
                      <div className="grid grid-cols-3 gap-2">
                        {activeAthlete.performanceHistory.slice(-3).map((pt) => (
                          <div
                            key={pt.id}
                            className="p-2 rounded-lg border border-[#DCE3DC] dark:border-[#293332] bg-white dark:bg-[#101719]"
                          >
                            <div className="text-[11px] text-[#4D5954] dark:text-[#9BA5A1]">
                              {pt.label}
                            </div>
                            <div className="font-mono-tabular text-sm font-bold text-[#4A6B00] dark:text-[#C6FF32]">
                              {pt.value} {pt.unit}
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="text-xs text-[#4D5954] dark:text-[#9BA5A1]">
                        Log your first trial result to build your season progression chart.
                      </div>
                    )}
                  </div>
                )}

                {mockupTab === 'events' && (
                  featuredEvent ? (
                    <div className="rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#151D1E] p-3 flex items-center justify-between gap-3">
                      <div>
                        <div className="text-xs font-bold text-[#111615] dark:text-[#F5F7F4]">
                          {featuredEvent.title}
                        </div>
                        <div className="text-[11px] text-[#4D5954] dark:text-[#9BA5A1]">
                          {featuredEvent.location} · {featuredEvent.dateRange}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onNavigate('events')}
                        className="px-3 py-1.5 rounded-lg bg-[#C6FF32] text-[#080C0D] text-xs font-bold whitespace-nowrap shrink-0"
                      >
                        View All
                      </button>
                    </div>
                  ) : (
                    <div className="rounded-xl border border-dashed border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#151D1E] p-3 flex items-center justify-between gap-3">
                      <div className="text-xs text-[#4D5954] dark:text-[#9BA5A1]">
                        No events available right now. Stay tuned for upcoming competitions!
                      </div>
                      <button
                        type="button"
                        onClick={() => onNavigate('events')}
                        className="px-3 py-1.5 rounded-lg bg-[#C6FF32] text-[#080C0D] text-xs font-bold whitespace-nowrap shrink-0"
                      >
                        View All
                      </button>
                    </div>
                  )
                )}
              </div>
            </div>
          </div>

          {/* Right: Live Appearance & Platform Trust Card */}
          <div className="lg:col-span-3 rounded-2xl border border-[#DCE3DC] dark:border-[#293332] bg-white dark:bg-[#101719] p-4 flex flex-col justify-between kx-card-depth">
            <div>
              <div className="text-xs font-bold tracking-wide text-[#111615] dark:text-[#F5F7F4] mb-1">
                APPEARANCE &amp; PRIVACY
              </div>
              <p className="text-xs text-[#4D5954] dark:text-[#9BA5A1] mb-3">
                Switch Khelvexa between Light, Dark, and System themes across all devices.
              </p>

              {/* Functional Theme Switcher matching Reference Settings UI */}
              <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#080C0D]">
                {(
                  [
                    { id: 'light', label: 'Light', Icon: Sun },
                    { id: 'dark', label: 'Dark', Icon: Moon },
                    { id: 'system', label: 'System', Icon: Monitor },
                  ] as const
                ).map(({ id, label, Icon }) => {
                  const selected = themeMode === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => onSetTheme(id)}
                      className={`flex flex-col items-center justify-center gap-1 py-2.5 px-2 rounded-lg text-xs font-semibold transition-colors ${
                        selected
                          ? 'bg-[#C6FF32] text-[#080C0D]'
                          : 'text-[#4D5954] dark:text-[#9BA5A1] hover:text-[#111615] dark:hover:text-[#F5F7F4]'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                      <span>{label}</span>
                    </button>
                  );
                })}
              </div>

              <div className="mt-4 space-y-2.5 pt-3 border-t border-[#DCE3DC] dark:border-[#293332]">
                <div className="flex items-center justify-between text-xs">
                  <span className="flex items-center gap-2 text-[#4D5954] dark:text-[#9BA5A1]">
                    <FileCheck2 className="w-3.5 h-3.5 text-[#4A6B00] dark:text-[#C6FF32]" />
                    Certificates Vault
                  </span>
                  <span className="font-mono-tabular font-semibold text-[#111615] dark:text-[#F5F7F4]">
                    Encrypted
                  </span>
                </div>
                <div className="flex items-center justify-between text-xs">
                  <span className="flex items-center gap-2 text-[#4D5954] dark:text-[#9BA5A1]">
                    <ShieldCheck className="w-3.5 h-3.5 text-[#4A6B00] dark:text-[#C6FF32]" />
                    Scout Visibility
                  </span>
                  <span className="font-mono-tabular font-semibold text-[#4A6B00] dark:text-[#C6FF32]">
                    Verified Only
                  </span>
                </div>
                <div className="flex items-center justify-between text-xs">
                  <span className="flex items-center gap-2 text-[#4D5954] dark:text-[#9BA5A1]">
                    <Compass className="w-3.5 h-3.5 text-[#4A6B00] dark:text-[#C6FF32]" />
                    Discovery Reach
                  </span>
                  <span className="font-mono-tabular font-semibold text-[#111615] dark:text-[#F5F7F4]">
                    28 States
                  </span>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => onOpenDashboard('settings')}
              className="mt-4 w-full py-2.5 rounded-lg border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#151D1E] hover:border-[#4A6B00] dark:hover:border-[#C6FF32] text-xs font-semibold text-[#111615] dark:text-[#F5F7F4] transition-colors"
            >
              Manage Account Settings
            </button>
          </div>
        </motion.div>
      </div>
    </section>
  );
}
