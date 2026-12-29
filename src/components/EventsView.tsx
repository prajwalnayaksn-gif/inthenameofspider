import React, { useMemo, useState } from 'react';
import {
  Bookmark,
  Calendar,
  CheckCircle2,
  Clock,
  Compass,
  Eye,
  MapPin,
  Plus,
  Search,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import {
  AgeGroup,
  AuthenticatedSession,
  EVENT_FORMAT_CATEGORIES,
  EventFormatCategory,
  SportsEvent,
  SUPPORTED_SPORTS,
  SupportedSport,
} from '../types/khelvexa';
import { ResilientImage } from './BrandMark';
import { Tilt3DCard } from './Tilt3DCard';

interface EventsViewProps {
  events: SportsEvent[];
  savedEventIds: string[];
  session: AuthenticatedSession | null;
  onApplyEvent: (event: SportsEvent) => void;
  onToggleSaveEvent: (eventId: string) => void;
  onInspectEvent: (event: SportsEvent) => void;
  onOpenOrganiserStudio: () => void;
  onRequireOrganiserAuth: () => void;
}

export function EventsView({
  events,
  savedEventIds,
  session,
  onApplyEvent,
  onToggleSaveEvent,
  onInspectEvent,
  onOpenOrganiserStudio,
  onRequireOrganiserAuth,
}: EventsViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [sportFilter, setSportFilter] = useState<'All' | SupportedSport>('All');
  const [formatFilter, setFormatFilter] = useState<'All' | EventFormatCategory>('All');
  const [locationFilter, setLocationFilter] = useState<'All' | string>('All');
  const [ageGroupFilter, setAgeGroupFilter] = useState<'All' | AgeGroup>('All');
  const [dateFilter, setDateFilter] = useState<'All' | 'Apr 2026' | 'May 2026' | 'Jun 2026'>('All');
  const [onlyNearby, setOnlyNearby] = useState(false);

  const approvedEvents = useMemo(
    () =>
      events.filter(
        (evt) => evt.moderationStatus === 'APPROVED' && evt.isPublished !== false
      ),
    [events]
  );

  const uniqueStates = useMemo(
    () => Array.from(new Set(approvedEvents.map((e) => e.state))).sort(),
    [approvedEvents]
  );

  const userState = session?.state || 'Karnataka';

  const featuredAndSponsored = useMemo(
    () =>
      approvedEvents.filter(
        (evt) =>
          (evt.isSponsored || evt.isFeatured) &&
          (evt.packageTier === 'basic' || evt.paymentStatus === 'PAID_VERIFIED')
      ),
    [approvedEvents]
  );

  const filtered = approvedEvents.filter((evt) => {
    const q = searchQuery.toLowerCase().trim();
    const matchQ =
      !q ||
      evt.title.toLowerCase().includes(q) ||
      evt.location.toLowerCase().includes(q) ||
      evt.state.toLowerCase().includes(q) ||
      evt.organiserName.toLowerCase().includes(q);
    const matchSport = sportFilter === 'All' || evt.sport === sportFilter;
    const matchFormat = formatFilter === 'All' || evt.eventType === formatFilter;
    const matchState = locationFilter === 'All' || evt.state === locationFilter;
    const matchNearby = !onlyNearby || evt.state.toLowerCase() === userState.toLowerCase();
    const matchAgeGroup =
      ageGroupFilter === 'All' || !evt.ageGroup || evt.ageGroup === 'All Categories' || evt.ageGroup === ageGroupFilter;
    const matchDate =
      dateFilter === 'All' ||
      evt.dateRange.toLowerCase().includes(dateFilter.split(' ')[0].toLowerCase());
    return matchQ && matchSport && matchFormat && matchState && matchNearby && matchAgeGroup && matchDate;
  });

  const canPublish =
    session?.role === 'organiser' ||
    session?.role === 'admin' ||
    (session?.role === 'scout' && session.verificationStatus === 'APPROVED');

  return (
    <div className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 py-10 pb-24 md:pb-16">
      <div className="mb-8 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-bold tracking-[0.18em] text-[#4A6B00] dark:text-[#C6FF32] mb-2">
            OFFICIAL SPORTS EVENTS &amp; TRIALS
          </p>
          <h1 className="font-display text-3xl sm:text-5xl font-extrabold tracking-tight text-[#111615] dark:text-[#F5F7F4]">
            COMPETITIONS, TRIALS &amp; COMBINES ACROSS INDIA
          </h1>
          <p className="text-sm text-[#4D5954] dark:text-[#9BA5A1] mt-2 max-w-2xl">
            Discover state athletics championships, relay meets, scouting combines, and open athletics
            trials with transparent registration deadlines and built-in confirmation.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            if (!canPublish) {
              onRequireOrganiserAuth();
              return;
            }
            onOpenOrganiserStudio();
          }}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#C6FF32] hover:bg-[#A7D927] text-[#080C0D] text-xs font-bold tracking-wide transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          {canPublish ? 'Open Event Studio' : 'Publish Athletics Event'}
        </button>
      </div>

      {/* Featured & Sponsored Strip */}
      {featuredAndSponsored.length > 0 && (
        <section className="mb-8">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2 text-xs font-bold tracking-[0.14em] text-[#4A6B00] dark:text-[#C6FF32]">
              <Sparkles className="w-4 h-4" />
              <span>FEATURED &amp; SPONSORED OPPORTUNITIES</span>
            </div>
            <span className="text-xs text-[#4D5954] dark:text-[#9BA5A1]">
              Verified &amp; Admin-Moderated Listings
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {featuredAndSponsored.slice(0, 2).map((evt) => {
              const saved = savedEventIds.includes(evt.id);
              return (
                <Tilt3DCard
                  key={`feat-${evt.id}`}
                  maxTilt={4}
                  liftZ={8}
                  className="rounded-2xl border border-[#4A6B00]/50 dark:border-[#C6FF32]/50 bg-white dark:bg-[#151D1E] p-4 flex flex-col sm:flex-row gap-4 kx-card-depth"
                >
                  <div className="sm:w-44 h-36 sm:h-auto rounded-xl overflow-hidden shrink-0">
                    <ResilientImage
                      src={evt.imageUrl}
                      alt={evt.title}
                      sport={evt.sport}
                      fallbackLabel={evt.sport}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="flex-1 flex flex-col justify-between gap-3">
                    <div>
                      <div className="flex items-center justify-between gap-2 text-[11px] font-bold text-[#4A6B00] dark:text-[#C6FF32]">
                        <span>
                          {evt.isSponsored ? 'SPONSORED EVENT' : 'FEATURED LISTING'} · {evt.sport}
                        </span>
                        <span className="font-mono-tabular">{evt.entryFee}</span>
                      </div>
                      <h2 className="text-base font-bold text-[#111615] dark:text-[#F5F7F4] mt-1">
                        {evt.title}
                      </h2>
                      <div className="text-xs text-[#4D5954] dark:text-[#9BA5A1] mt-1.5 space-y-0.5">
                        <div>
                          {evt.dateRange} · Deadline {evt.registrationDeadline || 'Open'}
                        </div>
                        <div>
                          {evt.location}, {evt.state}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#DCE3DC] dark:border-[#293332]">
                      <button
                        type="button"
                        onClick={() => onInspectEvent(evt)}
                        className="text-xs font-semibold text-[#111615] dark:text-[#F5F7F4] hover:text-[#4A6B00] dark:hover:text-[#C6FF32] inline-flex items-center gap-1"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        Details
                      </button>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onToggleSaveEvent(evt.id)}
                          aria-label={saved ? 'Unsave event' : 'Save event'}
                          className="p-2 rounded-lg border border-[#DCE3DC] dark:border-[#293332] text-[#4D5954] dark:text-[#9BA5A1]"
                        >
                          <Bookmark
                            className={`w-3.5 h-3.5 ${
                              saved ? 'fill-current text-[#4A6B00] dark:text-[#C6FF32]' : ''
                            }`}
                          />
                        </button>
                        <button
                          type="button"
                          onClick={() => onApplyEvent(evt)}
                          className={`px-3.5 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap ${
                            evt.registered
                              ? 'border border-[#4A6B00] dark:border-[#C6FF32] text-[#4A6B00] dark:text-[#C6FF32]'
                              : 'bg-[#C6FF32] hover:bg-[#A7D927] text-[#080C0D]'
                          }`}
                        >
                          {evt.registered ? 'Confirmed' : 'Apply Now'}
                        </button>
                      </div>
                    </div>
                  </div>
                </Tilt3DCard>
              );
            })}
          </div>
        </section>
      )}

      {/* Search & Multi-Filters */}
      <div className="rounded-2xl border border-[#DCE3DC] dark:border-[#293332] bg-white dark:bg-[#151D1E] p-4 sm:p-5 mb-8 space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-4 relative">
            <Search className="w-4 h-4 text-[#4D5954] dark:text-[#9BA5A1] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search championship, stadium, or organiser..."
              className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] text-sm text-[#111615] dark:text-[#F5F7F4]"
            />
          </div>
          <div className="md:col-span-2">
            <select
              value={sportFilter}
              onChange={(e) => setSportFilter(e.target.value as 'All' | SupportedSport)}
              aria-label="Filter events by sport"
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
          <div className="md:col-span-2">
            <select
              value={formatFilter}
              onChange={(e) => setFormatFilter(e.target.value as 'All' | EventFormatCategory)}
              aria-label="Filter by event category"
              className="w-full px-3 py-2.5 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] text-xs font-medium text-[#111615] dark:text-[#F5F7F4]"
            >
              <option value="All">All Formats</option>
              {EVENT_FORMAT_CATEGORIES.map((fmt) => (
                <option key={fmt} value={fmt}>
                  {fmt}
                </option>
              ))}
            </select>
          </div>
          <div className="md:col-span-2">
            <select
              value={locationFilter}
              onChange={(e) => setLocationFilter(e.target.value)}
              aria-label="Filter events by location"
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
          <div className="md:col-span-2">
            <select
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value as typeof dateFilter)}
              aria-label="Filter events by month"
              className="w-full px-3 py-2.5 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] text-xs font-medium text-[#111615] dark:text-[#F5F7F4]"
            >
              <option value="All">All Dates</option>
              <option value="Apr 2026">April 2026</option>
              <option value="May 2026">May 2026</option>
              <option value="Jun 2026">June 2026</option>
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setOnlyNearby((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors ${
                onlyNearby
                  ? 'border-[#4A6B00] dark:border-[#C6FF32] bg-[#C6FF32] text-[#080C0D]'
                  : 'border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] text-[#4D5954] dark:text-[#9BA5A1]'
              }`}
            >
              <Compass className="w-3.5 h-3.5" />
              Nearby Events ({userState})
            </button>
            <select
              value={ageGroupFilter}
              onChange={(e) => setAgeGroupFilter(e.target.value as 'All' | AgeGroup)}
              aria-label="Filter events by age category"
              className="px-3 py-1.5 rounded-lg border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] text-xs font-semibold text-[#111615] dark:text-[#F5F7F4]"
            >
              <option value="All">All Age Categories</option>
              <option value="U-16">U-16</option>
              <option value="U-19">U-19</option>
              <option value="U-23">U-23</option>
              <option value="Senior">Senior</option>
            </select>
          </div>

          <div className="font-mono-tabular text-xs text-[#4D5954] dark:text-[#9BA5A1]">
            Showing {filtered.length} upcoming verified events · {savedEventIds.length} saved
          </div>
        </div>
      </div>

      {/* Upcoming & All Events Grid */}
      {approvedEvents.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#DCE3DC] dark:border-[#293332] bg-white dark:bg-[#151D1E] p-12 text-center kx-card-depth">
          <Calendar className="w-8 h-8 mx-auto text-[#4A6B00] dark:text-[#C6FF32] mb-3" />
          <p className="text-base font-bold text-[#111615] dark:text-[#F5F7F4]">
            No events available right now. Stay tuned for upcoming competitions!
          </p>
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl border border-[#DCE3DC] dark:border-[#293332] bg-white dark:bg-[#151D1E] p-12 text-center">
          <p className="text-base font-bold text-[#111615] dark:text-[#F5F7F4]">
            No events matched your selected filters.
          </p>
          <button
            type="button"
            onClick={() => {
              setSearchQuery('');
              setSportFilter('All');
              setFormatFilter('All');
              setLocationFilter('All');
              setAgeGroupFilter('All');
              setDateFilter('All');
              setOnlyNearby(false);
            }}
            className="mt-4 px-4 py-2 rounded-lg bg-[#C6FF32] text-[#080C0D] text-xs font-bold"
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filtered.map((evt) => {
            const isSaved = savedEventIds.includes(evt.id);
            return (
              <Tilt3DCard
                key={evt.id}
                maxTilt={4.5}
                liftZ={8}
                className="rounded-2xl border border-[#DCE3DC] dark:border-[#293332] bg-white dark:bg-[#151D1E] overflow-hidden flex flex-col justify-between hover:border-[#4A6B00] dark:hover:border-[#C6FF32] kx-card-depth"
              >
                <div>
                  <div
                    onClick={() => onInspectEvent(evt)}
                    className="h-44 relative overflow-hidden cursor-pointer"
                  >
                    <ResilientImage
                      src={evt.imageUrl}
                      alt={evt.title}
                      sport={evt.sport}
                      fallbackLabel={`${evt.sport} · ${evt.level}`}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="p-5">
                    <div className="flex items-center justify-between text-xs font-semibold text-[#4A6B00] dark:text-[#C6FF32]">
                      <span>
                        {evt.sport} · {evt.eventType || evt.level}
                        {evt.ageGroup ? ` · ${evt.ageGroup}` : ''}
                        {evt.isSponsored ? ' · Sponsored' : evt.isFeatured ? ' · Featured' : ''}
                      </span>
                      {evt.verifiedEvent && (
                        <span className="inline-flex items-center gap-1">
                          <ShieldCheck className="w-3.5 h-3.5" />
                          Verified
                        </span>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => onInspectEvent(evt)}
                      className="text-left text-lg font-bold text-[#111615] dark:text-[#F5F7F4] mt-1.5 hover:underline"
                    >
                      {evt.title}
                    </button>

                    <div className="text-xs text-[#4D5954] dark:text-[#9BA5A1] mt-2 space-y-1">
                      <div className="flex items-center gap-1.5">
                        <Calendar className="w-3.5 h-3.5 shrink-0" />
                        <span>
                          {evt.dateRange} {evt.startTime ? `· ${evt.startTime}` : ''}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <Clock className="w-3.5 h-3.5 shrink-0" />
                        <span>Deadline: {evt.registrationDeadline || 'Open'}</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <MapPin className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">
                          {evt.location} ({evt.state})
                        </span>
                      </div>
                    </div>

                    <p className="text-sm text-[#4D5954] dark:text-[#9BA5A1] mt-3 line-clamp-2 leading-relaxed">
                      {evt.description}
                    </p>
                  </div>
                </div>

                <div className="px-5 pb-5 pt-3 border-t border-[#DCE3DC] dark:border-[#293332] flex items-center justify-between gap-2">
                  <div>
                    <div className="font-mono-tabular text-xs font-bold text-[#111615] dark:text-[#F5F7F4]">
                      {evt.entryFee}
                    </div>
                    <div className="font-mono-tabular text-[11px] text-[#4D5954] dark:text-[#9BA5A1]">
                      {evt.spotsLeft} / {evt.totalSpots} spots
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onToggleSaveEvent(evt.id)}
                      aria-label={isSaved ? 'Remove saved event' : 'Save event'}
                      className={`p-2 rounded-lg border transition-colors ${
                        isSaved
                          ? 'border-[#4A6B00] dark:border-[#C6FF32] text-[#4A6B00] dark:text-[#C6FF32]'
                          : 'border-[#DCE3DC] dark:border-[#293332] text-[#4D5954] dark:text-[#9BA5A1]'
                      }`}
                    >
                      <Bookmark className={`w-3.5 h-3.5 ${isSaved ? 'fill-current' : ''}`} />
                    </button>
                    <button
                      type="button"
                      onClick={() => onInspectEvent(evt)}
                      className="px-3 py-2 rounded-lg border border-[#DCE3DC] dark:border-[#293332] text-xs font-semibold text-[#111615] dark:text-[#F5F7F4]"
                    >
                      Details
                    </button>
                    <button
                      type="button"
                      onClick={() => onApplyEvent(evt)}
                      className={`kx-btn-elevated px-3.5 py-2 rounded-lg text-xs font-bold whitespace-nowrap inline-flex items-center gap-1 ${
                        evt.registered
                          ? 'border border-[#4A6B00] dark:border-[#C6FF32] text-[#4A6B00] dark:text-[#C6FF32]'
                          : 'bg-[#C6FF32] hover:bg-[#A7D927] text-[#080C0D]'
                      }`}
                    >
                      {evt.registered && <CheckCircle2 className="w-3.5 h-3.5" />}
                      {evt.registered ? 'Registered' : 'Apply'}
                    </button>
                  </div>
                </div>
              </Tilt3DCard>
            );
          })}
        </div>
      )}
    </div>
  );
}
