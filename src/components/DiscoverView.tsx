import React, { useMemo, useState } from 'react';
import {
  Bookmark,
  CheckCircle2,
  Lock,
  MapPin,
  Search,
  Send,
  ShieldCheck,
  TrendingUp,
} from 'lucide-react';
import {
  AgeGroup,
  AthleteProfile,
  AuthenticatedSession,
  SUPPORTED_SPORTS,
  SupportedSport,
} from '../types/khelvexa';
import { SportIcon, UserAvatar } from './BrandMark';

interface DiscoverViewProps {
  athletes: AthleteProfile[];
  initialSportFilter: 'All' | SupportedSport;
  shortlistedIds: string[];
  session: AuthenticatedSession | null;
  onToggleShortlist: (athleteId: string) => void;
  onInspectAthlete: (athlete: AthleteProfile) => void;
  onOpenContactRequest: (athlete: AthleteProfile) => void;
  onRequestAuth: () => void;
}

export function DiscoverView({
  athletes,
  initialSportFilter,
  shortlistedIds,
  session,
  onToggleShortlist,
  onInspectAthlete,
  onOpenContactRequest,
  onRequestAuth,
}: DiscoverViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [sportFilter, setSportFilter] = useState<'All' | SupportedSport>(initialSportFilter);
  const [stateFilter, setStateFilter] = useState<'All' | string>('All');
  const [ageGroupFilter, setAgeGroupFilter] = useState<'All' | AgeGroup>('All');
  const [performanceQuery, setPerformanceQuery] = useState('');

  const uniqueStates = useMemo(
    () => Array.from(new Set(athletes.map((a) => a.state))).sort(),
    [athletes]
  );

  const isUnverifiedScout =
    session?.role === 'scout' && session.verificationStatus !== 'APPROVED';
  const canAccessRestrictedDiscovery =
    session?.role === 'admin' ||
    (session?.role === 'scout' && session.verificationStatus === 'APPROVED');

  const filtered = athletes.filter((ath) => {
    if (ath.privacyTier === 'Private' && !canAccessRestrictedDiscovery) return false;
    const q = searchQuery.toLowerCase().trim();
    const pq = performanceQuery.toLowerCase().trim();
    const matchesSearch =
      !q ||
      ath.name.toLowerCase().includes(q) ||
      ath.city.toLowerCase().includes(q) ||
      ath.state.toLowerCase().includes(q) ||
      ath.discipline.toLowerCase().includes(q);
    const matchesSport = sportFilter === 'All' || ath.sport === sportFilter;
    const matchesState = stateFilter === 'All' || ath.state === stateFilter;
    const matchesAgeGroup = ageGroupFilter === 'All' || ath.ageGroup === ageGroupFilter;
    const matchesPerf =
      !pq ||
      ath.personalBest.toLowerCase().includes(pq) ||
      ath.performanceGrowth.toLowerCase().includes(pq) ||
      ath.discipline.toLowerCase().includes(pq);
    return matchesSearch && matchesSport && matchesState && matchesAgeGroup && matchesPerf;
  });

  return (
    <div className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 py-10 pb-24 md:pb-16">
      <div className="mb-8 flex flex-col lg:flex-row lg:items-end justify-between gap-6">
        <div>
          <p className="text-xs font-bold tracking-[0.18em] text-[#4A6B00] dark:text-[#C6FF32] mb-2">
            INDIA-WIDE TALENT DISCOVERY
          </p>
          <h1 className="font-display text-3xl sm:text-5xl font-extrabold tracking-tight text-[#111615] dark:text-[#F5F7F4]">
            DISCOVER VERIFIED INDIAN ATHLETES
          </h1>
          <p className="text-sm sm:text-base text-[#4D5954] dark:text-[#9BA5A1] mt-2 max-w-2xl">
            Filter verified athlete digital identities across 20 athletics disciplines by state,
            age group, personal bests, and trial availability.
          </p>
        </div>

        <div className="font-mono-tabular text-xs font-semibold text-[#4D5954] dark:text-[#9BA5A1]">
          Showing {filtered.length} of {athletes.length} profiles · {shortlistedIds.length}{' '}
          shortlisted
        </div>
      </div>

      {/* Unverified Scout Restricted Access Banner */}
      {isUnverifiedScout && (
        <div className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-5 mb-6 flex items-start gap-3">
          <Lock className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
          <div>
            <div className="text-sm font-bold text-[#111615] dark:text-[#F5F7F4]">
              Scout Account Verification Pending ({session?.verificationStatus})
            </div>
            <p className="text-xs text-[#4D5954] dark:text-[#9BA5A1] mt-1">
              Full athlete discovery, protected minor profiles, shortlisting, and consent-gated
              contact requests unlock automatically after Administrator approval.
            </p>
          </div>
        </div>
      )}

      {/* Search & Filter Controls */}
      <div className="rounded-2xl border border-[#DCE3DC] dark:border-[#293332] bg-white dark:bg-[#151D1E] p-4 sm:p-5 mb-8">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3">
          <div className="lg:col-span-4 relative">
            <Search className="w-4 h-4 text-[#4D5954] dark:text-[#9BA5A1] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search name, city, or discipline..."
              className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] text-sm text-[#111615] dark:text-[#F5F7F4]"
            />
          </div>

          <div className="lg:col-span-2">
            <select
              value={sportFilter}
              onChange={(e) => setSportFilter(e.target.value as 'All' | SupportedSport)}
              aria-label="Filter athletes by sport"
              className="w-full px-3 py-2.5 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] text-xs font-medium text-[#111615] dark:text-[#F5F7F4]"
            >
              <option value="All">All 20 Athletics Disciplines</option>
              {SUPPORTED_SPORTS.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-2">
            <select
              value={stateFilter}
              onChange={(e) => setStateFilter(e.target.value)}
              aria-label="Filter athletes by state"
              className="w-full px-3 py-2.5 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] text-xs font-medium text-[#111615] dark:text-[#F5F7F4]"
            >
              <option value="All">All States</option>
              {uniqueStates.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-2">
            <select
              value={ageGroupFilter}
              onChange={(e) => setAgeGroupFilter(e.target.value as 'All' | AgeGroup)}
              aria-label="Filter athletes by age group"
              className="w-full px-3 py-2.5 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] text-xs font-medium text-[#111615] dark:text-[#F5F7F4]"
            >
              <option value="All">All Age Groups</option>
              <option value="U-16">U-16</option>
              <option value="U-19">U-19</option>
              <option value="U-23">U-23</option>
              <option value="Senior">Senior</option>
            </select>
          </div>

          <div className="lg:col-span-2">
            <input
              type="text"
              value={performanceQuery}
              onChange={(e) => setPerformanceQuery(e.target.value)}
              placeholder="Benchmark (e.g. 51.18 s, 7.68 m, 76.2 m)"
              className="w-full px-3 py-2.5 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] text-xs font-mono-tabular text-[#111615] dark:text-[#F5F7F4]"
            />
          </div>
        </div>
      </div>

      {/* Athlete Cards Grid */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-[#DCE3DC] dark:border-[#293332] bg-white dark:bg-[#151D1E] p-12 text-center">
          <p className="text-base font-bold text-[#111615] dark:text-[#F5F7F4]">
            {athletes.length === 0
              ? 'No athletes registered yet.'
              : 'No athlete profiles matched your current filters.'}
          </p>
          {athletes.length === 0 ? (
            <p className="text-xs text-[#4D5954] dark:text-[#9BA5A1] mt-1.5">
              Verified athlete profiles will appear here automatically as athletes register on
              Khelvexa.
            </p>
          ) : (
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setSportFilter('All');
                setStateFilter('All');
                setAgeGroupFilter('All');
                setPerformanceQuery('');
              }}
              className="mt-4 px-4 py-2 rounded-lg bg-[#C6FF32] text-[#080C0D] text-xs font-bold"
            >
              Clear Filters
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filtered.map((athlete) => {
            const shortlisted = shortlistedIds.includes(athlete.id);
            const isRestricted = Boolean(athlete.restrictedDiscovery) && !canAccessRestrictedDiscovery;
            return (
              <div
                key={athlete.id}
                className="rounded-2xl border border-[#DCE3DC] dark:border-[#293332] bg-white dark:bg-[#151D1E] p-5 flex flex-col justify-between hover:border-[#4A6B00] dark:hover:border-[#C6FF32] transition-colors"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <UserAvatar
                        src={athlete.avatarUrl}
                        name={athlete.name}
                        className="w-14 h-14 rounded-full"
                        textClassName="text-base"
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <h2 className="text-base font-bold text-[#111615] dark:text-[#F5F7F4] truncate">
                            {athlete.name}
                          </h2>
                          {athlete.verified && (
                            <ShieldCheck className="w-4 h-4 text-[#4A6B00] dark:text-[#C6FF32] shrink-0" />
                          )}
                        </div>
                        <div className="flex items-center gap-1.5 text-xs font-semibold text-[#4A6B00] dark:text-[#C6FF32] mt-0.5">
                          <SportIcon sport={athlete.sport} className="w-3.5 h-3.5" />
                          <span>
                            {athlete.sport} · {athlete.ageGroup}
                          </span>
                        </div>
                        <div className="flex items-center gap-1 text-xs text-[#4D5954] dark:text-[#9BA5A1] mt-0.5">
                          <MapPin className="w-3 h-3" />
                          <span>
                            {athlete.city}, {athlete.state}
                          </span>
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={isUnverifiedScout}
                      onClick={() => onToggleShortlist(athlete.id)}
                      aria-label={
                        shortlisted ? 'Remove from scout shortlist' : 'Add to scout shortlist'
                      }
                      className={`p-2 rounded-lg border transition-colors shrink-0 disabled:opacity-40 ${
                        shortlisted
                          ? 'border-[#4A6B00] dark:border-[#C6FF32] bg-[#C6FF32] text-[#080C0D]'
                          : 'border-[#DCE3DC] dark:border-[#293332] text-[#4D5954] dark:text-[#9BA5A1]'
                      }`}
                    >
                      <Bookmark className={`w-4 h-4 ${shortlisted ? 'fill-current' : ''}`} />
                    </button>
                  </div>

                  <p className="text-xs font-medium text-[#111615] dark:text-[#F5F7F4] mt-3">
                    {athlete.discipline}
                  </p>
                  <p className="text-xs text-[#4D5954] dark:text-[#9BA5A1] mt-1.5 line-clamp-2 leading-relaxed">
                    {isRestricted
                      ? 'Youth/private profile details require an approved Scout account with athlete & guardian consent.'
                      : athlete.bio}
                  </p>

                  <div className="grid grid-cols-3 gap-2 mt-4 pt-4 border-t border-[#DCE3DC] dark:border-[#293332]">
                    <div>
                      <div className="text-[11px] text-[#4D5954] dark:text-[#9BA5A1]">
                        Personal Best
                      </div>
                      <div className="font-mono-tabular text-xs font-bold text-[#111615] dark:text-[#F5F7F4] mt-0.5">
                        {isRestricted ? 'Protected' : athlete.personalBest}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-[#4D5954] dark:text-[#9BA5A1]">Growth</div>
                      <div className="font-mono-tabular text-xs font-bold text-[#4A6B00] dark:text-[#C6FF32] mt-0.5 flex items-center gap-1">
                        <TrendingUp className="w-3 h-3" />
                        {athlete.performanceGrowth}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-[#4D5954] dark:text-[#9BA5A1]">
                        Credentials
                      </div>
                      <div className="font-mono-tabular text-xs font-bold text-[#111615] dark:text-[#F5F7F4] mt-0.5">
                        {athlete.achievementsCount} medals
                      </div>
                    </div>
                  </div>
                </div>

                <div className="mt-4 pt-4 border-t border-[#DCE3DC] dark:border-[#293332] flex items-center justify-between gap-2">
                  <span className="text-[11px] font-medium text-[#4D5954] dark:text-[#9BA5A1] flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#4A6B00] dark:text-[#C6FF32]" />
                    {athlete.availability}
                  </span>
                  {isRestricted ? (
                    <button
                      type="button"
                      onClick={onRequestAuth}
                      className="px-3.5 py-2 rounded-lg border border-[#DCE3DC] dark:border-[#293332] text-xs font-semibold text-[#4D5954] dark:text-[#9BA5A1] inline-flex items-center gap-1"
                    >
                      <Lock className="w-3 h-3" />
                      Verified Scouts Only
                    </button>
                  ) : (
                    <div className="flex items-center gap-1.5">
                      {canAccessRestrictedDiscovery && (
                        <button
                          type="button"
                          onClick={() => onOpenContactRequest(athlete)}
                          className="px-3 py-2 rounded-lg border border-[#DCE3DC] dark:border-[#293332] text-xs font-semibold text-[#111615] dark:text-[#F5F7F4] inline-flex items-center gap-1"
                        >
                          <Send className="w-3 h-3" />
                          Contact
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onInspectAthlete(athlete)}
                        className="px-3.5 py-2 rounded-lg bg-[#C6FF32] hover:bg-[#A7D927] text-[#080C0D] text-xs font-bold transition-colors whitespace-nowrap"
                      >
                        Sports ID
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
