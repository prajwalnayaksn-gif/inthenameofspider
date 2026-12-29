import React, { useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import {
  ArrowRight,
  Award,
  Bell,
  Bookmark,
  Calendar,
  CheckCircle2,
  Eye,
  FileCheck2,
  Heart,
  Lock,
  MessageSquare,
  RefreshCw,
  Search,
  ShieldCheck,
  Sliders,
  TrendingUp,
  Trophy,
  UserCheck,
  Zap,
} from 'lucide-react';
import { SUCCESS_STORIES } from '../data/khelvexaData';
import {
  AppRoute,
  AthleteProfile,
  CommunityPost,
  SportsEvent,
  SUPPORTED_SPORTS,
  SupportedSport,
  ThemeMode,
  UserRole,
} from '../types/khelvexa';
import { KhelvexaLogoMark, ResilientImage, SportIcon, UserAvatar } from './BrandMark';
import { Tilt3DCard } from './Tilt3DCard';

interface LandingSectionsProps {
  athletes: AthleteProfile[];
  posts: CommunityPost[];
  events: SportsEvent[];
  savedEventIds?: string[];
  onNavigate: (route: AppRoute) => void;
  onSelectSportFilter: (sport: SupportedSport) => void;
  onCreateProfile: () => void;
  onInspectAthlete: (athlete: AthleteProfile) => void;
  onToggleLike: (postId: string) => void;
  onApplyEvent: (event: SportsEvent) => void;
  onToggleSaveEvent?: (eventId: string) => void;
  onInspectEvent?: (event: SportsEvent) => void;
  onSwitchRoleAndOpenDashboard: (role: UserRole) => void;
  themeMode: ThemeMode;
  onSetTheme: (mode: ThemeMode) => void;
}

const CAPABILITY_TILES = [
  { label: 'Digital Profile', desc: 'Verified sports resume & ID card', Icon: Zap },
  { label: 'Performance Tracking', desc: 'Splits, velocities & season trends', Icon: TrendingUp },
  { label: 'Achievement Vault', desc: 'AI-checked medals & podium logs', Icon: Trophy },
  { label: 'Event Discovery', desc: 'District, state & combine trials', Icon: Calendar },
  { label: 'Certificates Vault', desc: 'Encrypted official documents', Icon: FileCheck2 },
  { label: 'Smart Notifications', desc: 'Trial deadlines & scout alerts', Icon: Bell },
  { label: 'Privacy Control', desc: 'Verified-only scout visibility', Icon: Lock },
  { label: 'Custom Settings', desc: 'Light, Dark & role preferences', Icon: Sliders },
  { label: 'Sync Across Devices', desc: 'Seamless mobile & web access', Icon: RefreshCw },
];

export function LandingSections({
  athletes,
  posts,
  events,
  savedEventIds = [],
  onNavigate,
  onSelectSportFilter,
  onCreateProfile,
  onInspectAthlete,
  onToggleLike,
  onApplyEvent,
  onToggleSaveEvent,
  onInspectEvent,
  onSwitchRoleAndOpenDashboard,
  themeMode,
  onSetTheme,
}: LandingSectionsProps) {
  const prefersReduced = useReducedMotion();
  const [selectedPerfAthleteId, setSelectedPerfAthleteId] = useState<string>(athletes[0]?.id ?? '');
  const [selectedCertId, setSelectedCertId] = useState<string>(
    athletes[0]?.achievements[0]?.id ?? ''
  );

  const activePerfAthlete =
    athletes.find((a) => a.id === selectedPerfAthleteId) ?? athletes[0];

  const allAchievements = athletes.flatMap((a) =>
    a.achievements.map((ach) => ({ ...ach, athleteName: a.name, city: a.city }))
  );
  const inspectedCert =
    allAchievements.find((c) => c.id === selectedCertId) ?? allAchievements[0];

  const sectionReveal = prefersReduced
    ? {}
    : {
        initial: { opacity: 0, y: 20 },
        whileInView: { opacity: 1, y: 0 },
        viewport: { once: true, amount: 0.15 },
        transition: { duration: 0.45, ease: [0.16, 1, 0.3, 1] as const },
      };

  // Compute SVG polyline coordinates from athlete performance history
  const perfPoints = activePerfAthlete?.performanceHistory ?? [];
  const perfValues = perfPoints.map((p) => p.value);
  const minVal = Math.min(...perfValues, 0);
  const maxVal = Math.max(...perfValues, 1);
  const isLowerBetter = perfPoints[0]?.unit === 's';

  const svgPoints = perfPoints
    .map((pt, idx) => {
      const x = perfPoints.length === 1 ? 160 : 20 + (idx / (perfPoints.length - 1)) * 280;
      const range = maxVal - minVal || 1;
      const normalized = (pt.value - minVal) / range;
      const y = isLowerBetter ? 24 + normalized * 72 : 96 - normalized * 72;
      return { x, y, pt };
    });

  const polylineStr = svgPoints.map((p) => `${p.x},${p.y}`).join(' ');

  return (
    <div className="bg-[#F6F8F5] dark:bg-[#080C0D]">
      {/* 2. Athlete Identity Introduction */}
      <motion.section
        {...sectionReveal}
        className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 py-16 lg:py-20 border-b border-[#DCE3DC] dark:border-[#293332]"
      >
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 mb-10">
          <div className="max-w-2xl">
            <p className="text-xs font-bold tracking-[0.18em] text-[#4A6B00] dark:text-[#C6FF32] mb-2">
              01. DIGITAL ATHLETE IDENTITY
            </p>
            <h2 className="font-display text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight text-[#111615] dark:text-[#F5F7F4] text-balance">
              ONE VERIFIED SPORTS IDENTITY BUILT FOR REAL RECOGNITION.
            </h2>
          </div>
          <p className="text-sm sm:text-base text-[#4D5954] dark:text-[#9BA5A1] max-w-md leading-relaxed">
            Replace fragmented PDFs and unverified social clips with a structured athlete profile
            combining personal bests, federation certificates, and trial readiness.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {CAPABILITY_TILES.map(({ label, desc, Icon }) => (
            <Tilt3DCard
              key={label}
              maxTilt={3.5}
              liftZ={6}
              className="group p-5 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-white dark:bg-[#151D1E] hover:border-[#4A6B00] dark:hover:border-[#C6FF32] kx-card-depth"
            >
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h3 className="text-base font-bold text-[#111615] dark:text-[#F5F7F4]">
                    {label}
                  </h3>
                  <p className="text-sm text-[#4D5954] dark:text-[#9BA5A1] mt-1">{desc}</p>
                </div>
                <div className="w-10 h-10 rounded-lg border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] flex items-center justify-center shrink-0">
                  <Icon className="w-4 h-4 text-[#4A6B00] dark:text-[#C6FF32]" />
                </div>
              </div>
            </Tilt3DCard>
          ))}
        </div>
      </motion.section>

      {/* 3. Performance Tracking */}
      <motion.section
        {...sectionReveal}
        className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 py-16 lg:py-20 border-b border-[#DCE3DC] dark:border-[#293332]"
      >
        <div className="grid lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-5 space-y-5">
            <p className="text-xs font-bold tracking-[0.18em] text-[#4A6B00] dark:text-[#C6FF32]">
              02. PERFORMANCE TRACKING
            </p>
            <h2 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-[#111615] dark:text-[#F5F7F4] text-balance">
              TURN EVERY SESSION AND TRIAL INTO MEASURABLE PROGRESS.
            </h2>
            <p className="text-sm sm:text-base text-[#4D5954] dark:text-[#9BA5A1] leading-relaxed">
              Log official competition splits, runway velocities, throw distances, and seasonal
              benchmarks. Select an athlete below to inspect their live performance trajectory.
            </p>

            {/* Interactive Athlete Metric Selector */}
            <div className="flex flex-wrap gap-2 pt-2">
              {athletes.slice(0, 4).map((ath) => {
                const active = ath.id === activePerfAthlete?.id;
                return (
                  <button
                    key={ath.id}
                    type="button"
                    onClick={() => setSelectedPerfAthleteId(ath.id)}
                    className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-[#C6FF32] text-[#080C0D]'
                        : 'border border-[#DCE3DC] dark:border-[#293332] bg-white dark:bg-[#151D1E] text-[#4D5954] dark:text-[#9BA5A1] hover:text-[#111615] dark:hover:text-[#F5F7F4]'
                    }`}
                  >
                    {ath.name.split(' ')[0]} · {ath.sport}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="lg:col-span-7 rounded-2xl border border-[#DCE3DC] dark:border-[#293332] bg-white dark:bg-[#151D1E] p-6">
            {activePerfAthlete ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-[#DCE3DC] dark:border-[#293332]">
                  <div className="flex items-center gap-3">
                    <UserAvatar
                      src={activePerfAthlete.avatarUrl}
                      name={activePerfAthlete.name}
                      className="w-11 h-11 rounded-xl shrink-0"
                    />
                    <div>
                      <div className="text-base font-bold text-[#111615] dark:text-[#F5F7F4]">
                        {activePerfAthlete.name}
                      </div>
                      <div className="text-xs text-[#4D5954] dark:text-[#9BA5A1]">
                        {activePerfAthlete.sport} · {activePerfAthlete.discipline}
                      </div>
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="font-mono-tabular text-2xl font-bold text-[#4A6B00] dark:text-[#C6FF32]">
                      {activePerfAthlete.personalBest}
                    </div>
                    <div className="text-xs text-[#4D5954] dark:text-[#9BA5A1]">
                      Season Growth {activePerfAthlete.performanceGrowth}
                    </div>
                  </div>
                </div>

                <div className="mt-5">
                  <svg
                    viewBox="0 0 320 120"
                    className="w-full h-40 overflow-visible"
                    role="img"
                    aria-label={`Performance chart for ${activePerfAthlete.name}`}
                  >
                    <line x1="20" y1="24" x2="300" y2="24" stroke="currentColor" className="text-[#DCE3DC] dark:text-[#293332]" strokeDasharray="3 3" />
                    <line x1="20" y1="60" x2="300" y2="60" stroke="currentColor" className="text-[#DCE3DC] dark:text-[#293332]" strokeDasharray="3 3" />
                    <line x1="20" y1="96" x2="300" y2="96" stroke="currentColor" className="text-[#DCE3DC] dark:text-[#293332]" strokeDasharray="3 3" />
                    {polylineStr && (
                      <polyline
                        fill="none"
                        stroke="#C6FF32"
                        strokeWidth="3"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        points={polylineStr}
                      />
                    )}
                    {svgPoints.map(({ x, y, pt }) => (
                      <g key={pt.id}>
                        <circle cx={x} cy={y} r="4.5" fill="#C6FF32" stroke="#080C0D" strokeWidth="1.5" />
                        <text
                          x={x}
                          y={114}
                          textAnchor="middle"
                          className="fill-[#4D5954] dark:fill-[#9BA5A1] text-[10px] font-medium"
                        >
                          {pt.label}
                        </text>
                      </g>
                    ))}
                  </svg>
                </div>

                <div className="mt-4 grid grid-cols-2 sm:grid-cols-3 gap-3 pt-4 border-t border-[#DCE3DC] dark:border-[#293332]">
                  {activePerfAthlete.performanceHistory.slice(-3).map((item) => (
                    <div key={item.id}>
                      <div className="text-xs text-[#4D5954] dark:text-[#9BA5A1]">
                        {item.date} · {item.eventNote}
                      </div>
                      <div className="font-mono-tabular text-sm font-bold text-[#111615] dark:text-[#F5F7F4] mt-0.5">
                        {item.value} {item.unit}
                      </div>
                    </div>
                  ))}
                </div>
              </>
            ) : (
              <div className="py-12 text-center space-y-2">
                <TrendingUp className="w-8 h-8 mx-auto text-[#4A6B00] dark:text-[#C6FF32]" />
                <div className="text-sm font-bold text-[#111615] dark:text-[#F5F7F4]">
                  No athletes registered yet
                </div>
                <p className="text-xs text-[#4D5954] dark:text-[#9BA5A1] max-w-sm mx-auto">
                  Create an athlete profile to start logging official timings, distances, and progression charts.
                </p>
              </div>
            )}
          </div>
        </div>
      </motion.section>

      {/* 4. Achievement Management & AI-Assisted Verification */}
      <motion.section
        {...sectionReveal}
        className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 py-16 lg:py-20 border-b border-[#DCE3DC] dark:border-[#293332]"
      >
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 mb-10">
          <div className="max-w-2xl">
            <p className="text-xs font-bold tracking-[0.18em] text-[#4A6B00] dark:text-[#C6FF32] mb-2">
              03. ACHIEVEMENT MANAGEMENT &amp; AI VERIFICATION
            </p>
            <h2 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-[#111615] dark:text-[#F5F7F4] text-balance">
              CREDIBILITY BACKED BY AI-ASSISTED CERTIFICATE CHECKS.
            </h2>
          </div>
          <button
            type="button"
            onClick={() => onSwitchRoleAndOpenDashboard('athlete')}
            className="inline-flex items-center gap-2 text-sm font-semibold text-[#4A6B00] dark:text-[#C6FF32] hover:underline whitespace-nowrap shrink-0"
          >
            Manage Your Certificates Vault
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        <div className="grid lg:grid-cols-12 gap-6">
          {/* Achievement List */}
          <div className="lg:col-span-7 space-y-3">
            {allAchievements.length === 0 && (
              <div className="rounded-xl border border-dashed border-[#DCE3DC] dark:border-[#293332] bg-white/60 dark:bg-[#101719] p-8 text-center">
                <Award className="w-7 h-7 mx-auto text-[#4A6B00] dark:text-[#C6FF32] mb-2" />
                <div className="text-sm font-bold text-[#111615] dark:text-[#F5F7F4]">
                  No verified certificates submitted yet
                </div>
                <p className="text-xs text-[#4D5954] dark:text-[#9BA5A1] mt-1">
                  Athletes can submit certificates for zero-storage verification and administrator approval.
                </p>
              </div>
            )}
            {allAchievements.slice(0, 4).map((ach) => {
              const selected = inspectedCert?.id === ach.id;
              return (
                <button
                  key={ach.id}
                  type="button"
                  onClick={() => setSelectedCertId(ach.id)}
                  className={`w-full text-left p-4 rounded-xl border transition-colors flex items-center justify-between gap-4 ${
                    selected
                      ? 'border-[#4A6B00] dark:border-[#C6FF32] bg-white dark:bg-[#151D1E]'
                      : 'border-[#DCE3DC] dark:border-[#293332] bg-white/70 dark:bg-[#101719] hover:border-[#4A6B00]/50 dark:hover:border-[#C6FF32]/50'
                  }`}
                >
                  <div>
                    <div className="text-xs text-[#4D5954] dark:text-[#9BA5A1]">
                      {ach.athleteName} · {ach.sport} · {ach.level}
                    </div>
                    <div className="text-base font-bold text-[#111615] dark:text-[#F5F7F4] mt-0.5">
                      {ach.title}
                    </div>
                    <div className="text-xs text-[#4D5954] dark:text-[#9BA5A1] mt-1">
                      {ach.medal} · {ach.venue} · {ach.date}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#4A6B00] dark:text-[#C6FF32]">
                      <ShieldCheck className="w-4 h-4" />
                      {ach.verification}
                    </div>
                    <div className="font-mono-tabular text-xs text-[#4D5954] dark:text-[#9BA5A1] mt-1">
                      {ach.certificateCode}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Certificate Inspector Panel */}
          {inspectedCert && (
            <div className="lg:col-span-5 rounded-2xl border border-[#DCE3DC] dark:border-[#293332] bg-white dark:bg-[#151D1E] p-6 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between pb-4 border-b border-[#DCE3DC] dark:border-[#293332]">
                  <span className="text-xs font-bold tracking-wider text-[#4A6B00] dark:text-[#C6FF32]">
                    VERIFIED CREDENTIAL RECORD
                  </span>
                  <span className="font-mono-tabular text-xs text-[#4D5954] dark:text-[#9BA5A1]">
                    {inspectedCert.certificateCode}
                  </span>
                </div>

                <div className="mt-5 space-y-3">
                  <div className="flex items-center gap-2.5">
                    <Award className="w-5 h-5 text-[#4A6B00] dark:text-[#C6FF32]" />
                    <h3 className="text-lg font-bold text-[#111615] dark:text-[#F5F7F4]">
                      {inspectedCert.title}
                    </h3>
                  </div>
                  <p className="text-sm text-[#4D5954] dark:text-[#9BA5A1]">
                    Issued to <strong className="text-[#111615] dark:text-[#F5F7F4]">{inspectedCert.athleteName}</strong> for{' '}
                    {inspectedCert.medal} standing at {inspectedCert.venue}.
                  </p>

                  <div className="grid grid-cols-2 gap-3 pt-3">
                    <div className="p-3 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719]">
                      <div className="text-xs text-[#4D5954] dark:text-[#9BA5A1]">
                        AI Seal Confidence
                      </div>
                      <div className="font-mono-tabular text-xl font-bold text-[#4A6B00] dark:text-[#C6FF32] mt-0.5">
                        {inspectedCert.aiConfidence}%
                      </div>
                    </div>
                    <div className="p-3 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719]">
                      <div className="text-xs text-[#4D5954] dark:text-[#9BA5A1]">
                        Verification Tier
                      </div>
                      <div className="text-sm font-bold text-[#111615] dark:text-[#F5F7F4] mt-1">
                        {inspectedCert.verification}
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <div className="mt-6 pt-4 border-t border-[#DCE3DC] dark:border-[#293332] flex items-center justify-between text-xs text-[#4D5954] dark:text-[#9BA5A1]">
                <span>Checked against federation date &amp; venue registry</span>
                <CheckCircle2 className="w-4 h-4 text-[#4A6B00] dark:text-[#C6FF32]" />
              </div>
            </div>
          )}
        </div>
      </motion.section>

      {/* 5. Community Feed Preview */}
      <motion.section
        {...sectionReveal}
        className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 py-16 lg:py-20 border-b border-[#DCE3DC] dark:border-[#293332]"
      >
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
          <div>
            <p className="text-xs font-bold tracking-[0.18em] text-[#4A6B00] dark:text-[#C6FF32] mb-2">
              04. ATHLETE COMMUNITY FEED
            </p>
            <h2 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-[#111615] dark:text-[#F5F7F4]">
              TRAINING LOGS, MILESTONES &amp; PEER SUPPORT.
            </h2>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('community')}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-[#DCE3DC] dark:border-[#293332] bg-white dark:bg-[#151D1E] hover:border-[#4A6B00] dark:hover:border-[#C6FF32] text-xs font-semibold text-[#111615] dark:text-[#F5F7F4] whitespace-nowrap shrink-0"
          >
            Open Full Community Feed
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {posts.length === 0 && (
            <div className="md:col-span-3 rounded-2xl border border-dashed border-[#DCE3DC] dark:border-[#293332] bg-white/60 dark:bg-[#101719] p-10 text-center">
              <MessageSquare className="w-7 h-7 mx-auto text-[#4A6B00] dark:text-[#C6FF32] mb-2" />
              <div className="text-sm font-bold text-[#111615] dark:text-[#F5F7F4]">
                No community updates yet
              </div>
              <p className="text-xs text-[#4D5954] dark:text-[#9BA5A1] mt-1">
                Training logs and trial updates shared by registered athletes will appear here live.
              </p>
            </div>
          )}
          {posts.slice(0, 3).map((post) => (
            <Tilt3DCard
              as="article"
              key={post.id}
              maxTilt={3.5}
              liftZ={6}
              className="rounded-2xl border border-[#DCE3DC] dark:border-[#293332] bg-white dark:bg-[#151D1E] overflow-hidden flex flex-col justify-between kx-card-depth"
            >
              <div>
                {post.imageUrl && (
                  <div className="h-44 overflow-hidden">
                    <ResilientImage
                      src={post.imageUrl}
                      alt={`${post.authorName} training highlight`}
                      sport={post.authorSport}
                      className="w-full h-full object-cover"
                    />
                  </div>
                )}
                <div className="p-5">
                  <div className="flex items-center gap-3 mb-3">
                    <UserAvatar
                      src={post.authorAvatar}
                      name={post.authorName}
                      className="w-9 h-9 rounded-lg shrink-0"
                      textClassName="text-xs"
                    />
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-[#111615] dark:text-[#F5F7F4] truncate">
                        {post.authorName}
                      </div>
                      <div className="text-xs text-[#4D5954] dark:text-[#9BA5A1] truncate">
                        {post.authorSport} · {post.authorCity} · {post.createdAt}
                      </div>
                    </div>
                  </div>

                  <p className="text-sm text-[#111615] dark:text-[#D4DCD8] leading-relaxed">
                    {post.content}
                  </p>

                  {post.metricHighlight && (
                    <div className="mt-3 pt-3 border-t border-[#DCE3DC] dark:border-[#293332] font-mono-tabular text-xs font-semibold text-[#4A6B00] dark:text-[#C6FF32]">
                      {post.metricHighlight}
                    </div>
                  )}
                </div>
              </div>

              <div className="px-5 py-3 border-t border-[#DCE3DC] dark:border-[#293332] flex items-center justify-between text-xs text-[#4D5954] dark:text-[#9BA5A1]">
                <button
                  type="button"
                  onClick={() => onToggleLike(post.id)}
                  className={`inline-flex items-center gap-1.5 font-semibold transition-colors ${
                    post.likedByMe
                      ? 'text-[#4A6B00] dark:text-[#C6FF32]'
                      : 'hover:text-[#111615] dark:hover:text-[#F5F7F4]'
                  }`}
                >
                  <Heart className={`w-4 h-4 ${post.likedByMe ? 'fill-current' : ''}`} />
                  <span className="tabular-nums">{post.likes}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('community')}
                  className="inline-flex items-center gap-1.5 hover:text-[#111615] dark:hover:text-[#F5F7F4]"
                >
                  <MessageSquare className="w-4 h-4" />
                  <span className="tabular-nums">{post.comments.length} Comments</span>
                </button>
              </div>
            </Tilt3DCard>
          ))}
        </div>
      </motion.section>

      {/* 6. Scout Discovery Explanation */}
      <motion.section
        {...sectionReveal}
        className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 py-16 lg:py-20 border-b border-[#DCE3DC] dark:border-[#293332]"
      >
        <div className="rounded-2xl border border-[#DCE3DC] dark:border-[#293332] bg-white dark:bg-[#101719] p-6 sm:p-10 grid lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-6 space-y-4">
            <p className="text-xs font-bold tracking-[0.18em] text-[#4A6B00] dark:text-[#C6FF32]">
              05. SCOUT-ASSISTED TALENT DISCOVERY
            </p>
            <h2 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-[#111615] dark:text-[#F5F7F4]">
              ATHLETES OWN THEIR DATA. VERIFIED SCOUTS DISCOVER MERIT.
            </h2>
            <p className="text-sm sm:text-base text-[#4D5954] dark:text-[#9BA5A1] leading-relaxed">
              Accredited academy selectors, state associations, and club coaches filter verified
              athlete profiles by discipline, personal bests, age bracket, and location—removing
              middlemen and cold outreach friction.
            </p>

            <div className="flex flex-wrap gap-3 pt-2">
              <button
                type="button"
                onClick={() => onNavigate('discover')}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#C6FF32] hover:bg-[#A7D927] text-[#080C0D] text-xs font-bold transition-colors"
              >
                <Search className="w-4 h-4" />
                Explore Talent Directory
              </button>
              <button
                type="button"
                onClick={() => onSwitchRoleAndOpenDashboard('scout')}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#151D1E] text-xs font-semibold text-[#111615] dark:text-[#F5F7F4] hover:border-[#4A6B00] dark:hover:border-[#C6FF32]"
              >
                <Eye className="w-4 h-4 text-[#4A6B00] dark:text-[#C6FF32]" />
                Preview Scout Interface
              </button>
            </div>
          </div>

          <div className="lg:col-span-6 space-y-3">
            {athletes.length === 0 && (
              <div className="p-8 rounded-xl border border-dashed border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#151D1E] text-center">
                <UserCheck className="w-7 h-7 mx-auto text-[#4A6B00] dark:text-[#C6FF32] mb-2" />
                <div className="text-sm font-bold text-[#111615] dark:text-[#F5F7F4]">
                  No athletes registered yet
                </div>
                <p className="text-xs text-[#4D5954] dark:text-[#9BA5A1] mt-1">
                  Discoverable verified athlete profiles will appear here as athletes join Khelvexa.
                </p>
              </div>
            )}
            {athletes.slice(0, 3).map((athlete) => (
              <div
                key={athlete.id}
                className="p-4 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#151D1E] flex items-center justify-between gap-4"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <UserAvatar
                    src={athlete.avatarUrl}
                    name={athlete.name}
                    className="w-11 h-11 rounded-xl shrink-0"
                  />
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-[#111615] dark:text-[#F5F7F4] truncate">
                      {athlete.name}
                    </div>
                    <div className="text-xs text-[#4D5954] dark:text-[#9BA5A1] truncate">
                      {athlete.sport} · {athlete.city}, {athlete.state} · PB {athlete.personalBest}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onInspectAthlete(athlete)}
                  className="px-3 py-1.5 rounded-lg border border-[#DCE3DC] dark:border-[#293332] bg-white dark:bg-[#101719] hover:border-[#4A6B00] dark:hover:border-[#C6FF32] text-xs font-semibold text-[#111615] dark:text-[#F5F7F4] whitespace-nowrap shrink-0"
                >
                  Inspect ID
                </button>
              </div>
            ))}
          </div>
        </div>
      </motion.section>

      {/* 7. Official Sports Events & Trials */}
      <motion.section
        {...sectionReveal}
        className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 py-16 lg:py-20 border-b border-[#DCE3DC] dark:border-[#293332]"
      >
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
          <div>
            <p className="text-xs font-bold tracking-[0.18em] text-[#4A6B00] dark:text-[#C6FF32] mb-2">
              06. OFFICIAL SPORTS EVENTS &amp; TRIALS
            </p>
            <h2 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-[#111615] dark:text-[#F5F7F4]">
              DISCOVER VERIFIED TRIALS &amp; CHAMPIONSHIPS ACROSS INDIA.
            </h2>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('events')}
            className="kx-btn-elevated inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-[#DCE3DC] dark:border-[#293332] bg-white dark:bg-[#151D1E] hover:border-[#4A6B00] dark:hover:border-[#C6FF32] text-xs font-semibold text-[#111615] dark:text-[#F5F7F4] whitespace-nowrap shrink-0"
          >
            Browse All Events
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        {events.filter((e) => e.moderationStatus === 'APPROVED' && e.isPublished !== false)
          .length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[#DCE3DC] dark:border-[#293332] bg-white dark:bg-[#151D1E] p-12 text-center kx-card-depth">
            <Calendar className="w-8 h-8 mx-auto text-[#4A6B00] dark:text-[#C6FF32] mb-3" />
            <p className="text-base font-bold text-[#111615] dark:text-[#F5F7F4]">
              No events available right now. Stay tuned for upcoming competitions!
            </p>
            <p className="text-xs text-[#4D5954] dark:text-[#9BA5A1] mt-1.5 max-w-md mx-auto">
              Verified championships and official selection trials published by accredited organisers
              will appear here once approved.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {events
              .filter((e) => e.moderationStatus === 'APPROVED' && e.isPublished !== false)
              .slice(0, 3)
              .map((evt) => {
                const isSaved = savedEventIds.includes(evt.id);
                return (
                  <Tilt3DCard
                    key={evt.id}
                    maxTilt={4.5}
                    liftZ={8}
                    className="rounded-2xl border border-[#DCE3DC] dark:border-[#293332] bg-white dark:bg-[#151D1E] hover:border-[#4A6B00] dark:hover:border-[#C6FF32] overflow-hidden flex flex-col justify-between kx-card-depth"
                  >
                    <div>
                      <div
                        onClick={() => onInspectEvent?.(evt)}
                        className={`h-44 relative overflow-hidden ${onInspectEvent ? 'cursor-pointer' : ''}`}
                      >
                        <ResilientImage
                          src={evt.imageUrl}
                          alt={evt.title}
                          sport={evt.sport}
                          fallbackLabel={evt.sport}
                          className="w-full h-full object-cover transition-transform duration-300 hover:scale-[1.03]"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-[#080C0D]/80 via-transparent to-transparent" />
                      </div>
                      <div className="p-5">
                        <div className="text-xs font-semibold text-[#4A6B00] dark:text-[#C6FF32]">
                          {evt.sport} · {evt.level} · {evt.entryFee}
                        </div>
                        <button
                          type="button"
                          onClick={() => onInspectEvent?.(evt)}
                          className="text-left text-lg font-bold text-[#111615] dark:text-[#F5F7F4] mt-1 hover:underline block"
                        >
                          {evt.title}
                        </button>
                        <p className="text-xs text-[#4D5954] dark:text-[#9BA5A1] mt-1.5">
                          {evt.dateRange} · {evt.location}
                        </p>
                        <p className="text-sm text-[#4D5954] dark:text-[#9BA5A1] mt-3 line-clamp-2">
                          {evt.description}
                        </p>
                      </div>
                    </div>

                    <div className="px-5 pb-5 flex items-center justify-between gap-3">
                      <span className="font-mono-tabular text-xs text-[#4D5954] dark:text-[#9BA5A1]">
                        {evt.spotsLeft} spots left
                      </span>
                      <div className="flex items-center gap-2">
                        {onToggleSaveEvent && (
                          <button
                            type="button"
                            onClick={() => onToggleSaveEvent(evt.id)}
                            aria-label={isSaved ? 'Remove saved event' : 'Save event'}
                            className={`p-2 rounded-lg border transition-colors ${
                              isSaved
                                ? 'border-[#4A6B00] dark:border-[#C6FF32] text-[#4A6B00] dark:text-[#C6FF32]'
                                : 'border-[#DCE3DC] dark:border-[#293332] text-[#4D5954] dark:text-[#9BA5A1] hover:text-[#111615] dark:hover:text-[#F5F7F4]'
                            }`}
                          >
                            <Bookmark className={`w-3.5 h-3.5 ${isSaved ? 'fill-current' : ''}`} />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onApplyEvent(evt)}
                          className={`kx-btn-elevated px-4 py-2 rounded-lg text-xs font-bold whitespace-nowrap shrink-0 ${
                            evt.registered
                              ? 'border border-[#4A6B00] dark:border-[#C6FF32] text-[#4A6B00] dark:text-[#C6FF32]'
                              : 'bg-[#C6FF32] hover:bg-[#A7D927] text-[#080C0D]'
                          }`}
                        >
                          {evt.registered ? 'Registered' : 'Apply Now'}
                        </button>
                      </div>
                    </div>
                  </Tilt3DCard>
                );
              })}
          </div>
        )}
      </motion.section>

      {/* 8. Athlete Success Stories */}
      <motion.section
        {...sectionReveal}
        className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 py-16 lg:py-20 border-b border-[#DCE3DC] dark:border-[#293332]"
      >
        <div className="max-w-2xl mb-10">
          <p className="text-xs font-bold tracking-[0.18em] text-[#4A6B00] dark:text-[#C6FF32] mb-2">
            07. ATHLETE SUCCESS STORIES
          </p>
          <h2 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-[#111615] dark:text-[#F5F7F4]">
            FROM LOCAL GROUNDS TO STATE AND NATIONAL SELECTION CAMPS.
          </h2>
        </div>

        {SUCCESS_STORIES.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[#DCE3DC] dark:border-[#293332] bg-white/70 dark:bg-[#151D1E] p-10 text-center">
            <Trophy className="w-8 h-8 mx-auto text-[#4A6B00] dark:text-[#C6FF32] mb-2" />
            <div className="text-sm font-bold text-[#111615] dark:text-[#F5F7F4]">
              Verified athlete stories coming soon
            </div>
            <p className="text-xs text-[#4D5954] dark:text-[#9BA5A1] mt-1 max-w-md mx-auto">
              Only real, verified outcomes from registered Khelvexa athletes will be featured here—no placeholder stories.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {SUCCESS_STORIES.map((story) => (
              <div
                key={story.id}
                className="rounded-2xl border border-[#DCE3DC] dark:border-[#293332] bg-white dark:bg-[#151D1E] p-6 flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center gap-3 mb-4">
                    <UserAvatar
                      src={story.avatarUrl}
                      name={story.name}
                      className="w-11 h-11 rounded-xl shrink-0"
                    />
                    <div>
                      <div className="text-sm font-bold text-[#111615] dark:text-[#F5F7F4]">
                        {story.name}
                      </div>
                      <div className="text-xs text-[#4D5954] dark:text-[#9BA5A1]">
                        {story.sport} · {story.location}
                      </div>
                    </div>
                  </div>
                  <p className="text-sm text-[#111615] dark:text-[#D4DCD8] leading-relaxed">
                    &ldquo;{story.quote}&rdquo;
                  </p>
                </div>

                <div className="mt-5 pt-4 border-t border-[#DCE3DC] dark:border-[#293332] space-y-1 text-xs">
                  <div className="text-[#4D5954] dark:text-[#9BA5A1]">
                    Before: {story.beforeMetric}
                  </div>
                  <div className="font-mono-tabular font-semibold text-[#4A6B00] dark:text-[#C6FF32]">
                    Outcome: {story.outcomeMetric}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </motion.section>

      {/* 9. Supported Athletics Disciplines */}
      <motion.section
        {...sectionReveal}
        className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 py-16 lg:py-20 border-b border-[#DCE3DC] dark:border-[#293332]"
      >
        <div className="text-center max-w-2xl mx-auto mb-10">
          <p className="text-xs font-bold tracking-[0.18em] text-[#4A6B00] dark:text-[#C6FF32] mb-2">
            ATHLETICS DISCIPLINES · TRACK &amp; FIELD
          </p>
          <h2 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-[#111615] dark:text-[#F5F7F4]">
            BUILT FOR 20 CORE TRACK, FIELD &amp; DISTANCE DISCIPLINES ACROSS INDIA.
          </h2>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 gap-3">
          {SUPPORTED_SPORTS.map((sport) => (
            <Tilt3DCard
              key={sport}
              maxTilt={5}
              liftZ={8}
              className="rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-white dark:bg-[#151D1E] hover:border-[#4A6B00] dark:hover:border-[#C6FF32] kx-card-depth"
            >
              <button
                type="button"
                onClick={() => onSelectSportFilter(sport)}
                className="group w-full p-4 flex flex-col items-center justify-center gap-2.5 text-center"
              >
                <div className="w-10 h-10 rounded-lg border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] flex items-center justify-center group-hover:bg-[#C6FF32] group-hover:text-[#080C0D] transition-colors text-[#4A6B00] dark:text-[#C6FF32]">
                  <SportIcon sport={sport} className="w-5 h-5" />
                </div>
                <span className="text-xs font-semibold text-[#111615] dark:text-[#F5F7F4] leading-snug">
                  {sport}
                </span>
              </button>
            </Tilt3DCard>
          ))}
        </div>
      </motion.section>

      {/* 10. Final Registration CTA */}
      <motion.section
        {...sectionReveal}
        className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 py-16 lg:py-20"
      >
        <div className="rounded-2xl border border-[#DCE3DC] dark:border-[#293332] bg-[#101719] text-[#F5F7F4] p-8 sm:p-12 lg:p-14 flex flex-col lg:flex-row lg:items-center justify-between gap-8 relative overflow-hidden kx-card-depth">
          <div
            aria-hidden="true"
            className="absolute -right-24 -top-24 w-80 h-80 rounded-full bg-[#C6FF32]/12 blur-3xl pointer-events-none"
          />
          <div className="relative z-10 max-w-2xl space-y-3">
            <p className="text-xs font-bold tracking-[0.2em] text-[#C6FF32]">
              EVERY ATHLETE DESERVES TO BE DISCOVERED.
            </p>
            <h2 className="font-display italic text-3xl sm:text-5xl font-extrabold tracking-tight text-balance">
              CLAIM YOUR DIGITAL SPORTS IDENTITY TODAY.
            </h2>
            <p className="text-sm sm:text-base text-[#9BA5A1] max-w-xl">
              Create your verified athlete profile in under two minutes, start logging performance
              metrics, and apply to trials across India.
            </p>
          </div>
          <div className="relative z-10 flex flex-wrap gap-3 shrink-0">
            <button
              type="button"
              onClick={onCreateProfile}
              className="kx-btn-elevated inline-flex items-center gap-2 px-6 py-3.5 rounded-lg bg-[#C6FF32] hover:bg-[#A7D927] text-[#080C0D] text-xs sm:text-sm font-bold tracking-wide whitespace-nowrap"
            >
              CREATE ATHLETE PROFILE
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => onNavigate('events')}
              className="kx-btn-elevated inline-flex items-center gap-2 px-6 py-3.5 rounded-lg border border-[#293332] bg-[#151D1E] hover:bg-[#1E292A] text-[#F5F7F4] text-xs sm:text-sm font-semibold tracking-wide whitespace-nowrap"
            >
              EXPLORE EVENTS
            </button>
          </div>
        </div>
      </motion.section>

      {/* 11. Premium Footer */}
      <footer className="border-t border-[#DCE3DC] dark:border-[#293332] bg-[#ECF0EA] dark:bg-[#0B1011] pb-20 md:pb-12 pt-12">
        <div className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-8 pb-10 border-b border-[#DCE3DC] dark:border-[#293332]">
            <div className="md:col-span-5 space-y-3">
              <div className="flex items-center gap-2.5">
                <KhelvexaLogoMark className="w-6 h-6" />
                <span className="font-display text-2xl font-extrabold tracking-wide text-[#111615] dark:text-[#F5F7F4]">
                  KHELVEXA
                </span>
              </div>
              <p className="text-xs font-bold tracking-[0.14em] text-[#4A6B00] dark:text-[#C6FF32]">
                EVERY ATHLETE DESERVES TO BE DISCOVERED.
              </p>
              <p className="text-sm text-[#4D5954] dark:text-[#9BA5A1] max-w-sm leading-relaxed">
                India&apos;s athlete-first digital identity, performance tracking, AI-assisted
                credential verification, and sporting event discovery platform.
              </p>
            </div>

            <div className="md:col-span-2 space-y-2.5">
              <div className="text-xs font-bold tracking-wider text-[#111615] dark:text-[#F5F7F4]">
                PLATFORM
              </div>
              <ul className="space-y-2 text-sm text-[#4D5954] dark:text-[#9BA5A1]">
                <li>
                  <button type="button" onClick={() => onNavigate('home')} className="hover:text-[#111615] dark:hover:text-[#F5F7F4]">
                    Home
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => onNavigate('community')} className="hover:text-[#111615] dark:hover:text-[#F5F7F4]">
                    Community Feed
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => onNavigate('discover')} className="hover:text-[#111615] dark:hover:text-[#F5F7F4]">
                    Discover Athletes
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => onNavigate('events')} className="hover:text-[#111615] dark:hover:text-[#F5F7F4]">
                    Sports Events
                  </button>
                </li>
              </ul>
            </div>

            <div className="md:col-span-2 space-y-2.5">
              <div className="text-xs font-bold tracking-wider text-[#111615] dark:text-[#F5F7F4]">
                WORKSPACES
              </div>
              <ul className="space-y-2 text-sm text-[#4D5954] dark:text-[#9BA5A1]">
                <li>
                  <button type="button" onClick={() => onSwitchRoleAndOpenDashboard('athlete')} className="hover:text-[#111615] dark:hover:text-[#F5F7F4]">
                    Athlete Portal
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => onSwitchRoleAndOpenDashboard('scout')} className="hover:text-[#111615] dark:hover:text-[#F5F7F4]">
                    Scout Console
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => onSwitchRoleAndOpenDashboard('organiser')} className="hover:text-[#111615] dark:hover:text-[#F5F7F4]">
                    Event Organiser
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => onSwitchRoleAndOpenDashboard('admin')} className="hover:text-[#111615] dark:hover:text-[#F5F7F4]">
                    Admin Verification
                  </button>
                </li>
              </ul>
            </div>

            <div className="md:col-span-3 space-y-2.5">
              <div className="text-xs font-bold tracking-wider text-[#111615] dark:text-[#F5F7F4]">
                RESOURCES &amp; THEME
              </div>
              <ul className="space-y-2 text-sm text-[#4D5954] dark:text-[#9BA5A1]">
                <li>
                  <button type="button" onClick={() => onNavigate('how-it-works')} className="hover:text-[#111615] dark:hover:text-[#F5F7F4]">
                    How It Works
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => onNavigate('about')} className="hover:text-[#111615] dark:hover:text-[#F5F7F4]">
                    About Khelvexa
                  </button>
                </li>
              </ul>
              <div className="pt-2 flex items-center gap-1.5">
                {(['light', 'dark', 'system'] as ThemeMode[]).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => onSetTheme(mode)}
                    className={`px-2.5 py-1 rounded-md text-xs font-semibold capitalize transition-colors ${
                      themeMode === mode
                        ? 'bg-[#C6FF32] text-[#080C0D]'
                        : 'border border-[#DCE3DC] dark:border-[#293332] text-[#4D5954] dark:text-[#9BA5A1]'
                    }`}
                  >
                    {mode}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="pt-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#4D5954] dark:text-[#9BA5A1]">
            <div className="flex items-center gap-2">
              <UserCheck className="w-4 h-4 text-[#4A6B00] dark:text-[#C6FF32]" />
              <span>&copy; 2026 Khelvexa Sports Technology India. All rights reserved.</span>
            </div>
            <div>20 Athletics Disciplines · Athlete-First Privacy Architecture</div>
          </div>
        </div>
      </footer>
    </div>
  );
}
