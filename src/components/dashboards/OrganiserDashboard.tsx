import React, { useEffect, useState } from 'react';
import {
  BarChart3,
  Calendar,
  CheckCircle2,
  CreditCard,
  Edit3,
  Image as ImageIcon,
  Lock,
  Plus,
  Sliders,
  Sparkles,
  Users,
} from 'lucide-react';
import {
  AgeGroup,
  ATHLETICS_DISCIPLINE_GROUPS,
  AuthenticatedSession,
  EVENT_FORMAT_CATEGORIES,
  EventFormatCategory,
  EventPackageTier,
  EventRegistrationRecord,
  PackagePricingConfig,
  PaymentRecordItem,
  SportsEvent,
  SupportedSport,
  ThemeMode,
  UserSettingsPreferences,
} from '../../types/khelvexa';
import {
  compressImageFileToDataUrl,
  processEventMonetisationCheckout,
  sanitizeExternalUrl,
} from '../../services/platformService';
import { buildCompressedAvatarPreview } from '../../services/storageService';
import { ResilientImage } from '../BrandMark';
import { SettingsWorkspace } from '../SettingsWorkspace';

interface OrganiserDashboardProps {
  session: AuthenticatedSession;
  events: SportsEvent[];
  registrations: EventRegistrationRecord[];
  payments: PaymentRecordItem[];
  packagePricing: PackagePricingConfig;
  razorpayConfigured: boolean;
  settings: UserSettingsPreferences;
  onUpdateSettings: (next: UserSettingsPreferences) => Promise<void>;
  onSetTheme: (mode: ThemeMode) => void;
  onClearLocalCache: () => void;
  onExportUserData: () => void;
  onSessionUpdated?: (updated: AuthenticatedSession) => void;
  onCreateEvent: (event: SportsEvent, paymentRecord?: PaymentRecordItem) => Promise<void>;
  onUpdateEvent: (event: SportsEvent) => Promise<void>;
  onUpdateRegistrationStatus: (
    regId: string,
    status: EventRegistrationRecord['status']
  ) => void;
}

type OrganiserTab = 'events' | 'studio' | 'participants' | 'analytics' | 'payments' | 'settings';

export function OrganiserDashboard({
  session,
  events,
  registrations,
  payments,
  packagePricing,
  razorpayConfigured,
  settings,
  onUpdateSettings,
  onSetTheme,
  onClearLocalCache,
  onExportUserData,
  onSessionUpdated,
  onCreateEvent,
  onUpdateEvent,
  onUpdateRegistrationStatus,
}: OrganiserDashboardProps) {
  const [tab, setTab] = useState<OrganiserTab>('events');
  const [editingEventId, setEditingEventId] = useState<string | null>(null);

  const [title, setTitle] = useState('');
  const [sport, setSport] = useState<SupportedSport>(session.sport || '100m Sprint');
  const [eventType, setEventType] = useState<EventFormatCategory>('Track and Field Championships');
  const [level, setLevel] = useState<SportsEvent['level']>('State');
  const [ageGroup, setAgeGroup] = useState<AgeGroup | 'All Categories'>('All Categories');
  const [dateRange, setDateRange] = useState('18 – 20 May 2026');
  const [startTime, setStartTime] = useState('07:00 AM IST');
  const [deadline, setDeadline] = useState('12 May 2026');
  const [location, setLocation] = useState('');
  const [stateName, setStateName] = useState(session.state || 'Karnataka');
  const [totalSpots, setTotalSpots] = useState('120');
  const [isPaidEntry, setIsPaidEntry] = useState(false);
  const [entryFee, setEntryFee] = useState('Free (Verified Profile)');
  const [eligibility, setEligibility] = useState('');
  const [description, setDescription] = useState('');
  const [useBuiltInReg, setUseBuiltInReg] = useState(true);
  const [externalUrl, setExternalUrl] = useState('');
  const [posterUrl, setPosterUrl] = useState<string>('');
  const [packageTier, setPackageTier] = useState<EventPackageTier>('basic');
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [selectedEventForRoster, setSelectedEventForRoster] = useState<string>(
    events[0]?.id ?? ''
  );

  const canPublishPaid =
    session.role === 'admin' ||
    (session.role === 'organiser' &&
      session.verificationStatus === 'APPROVED' &&
      session.canPublishPaidEvents);

  const myEvents = events.filter(
    (e) => e.organiserUid === session.uid || session.role === 'admin' || e.organiserUid?.startsWith('org-')
  );
  const myPayments = payments.filter(
    (p) => p.organiserUid === session.uid || session.role === 'admin' || p.organiserUid.startsWith('org-')
  );

  useEffect(() => {
    if (!selectedEventForRoster && myEvents[0]?.id) {
      setSelectedEventForRoster(myEvents[0].id);
    }
  }, [myEvents, selectedEventForRoster]);

  const resetForm = () => {
    setEditingEventId(null);
    setTitle('');
    setLocation('');
    setEligibility('');
    setDescription('');
    setExternalUrl('');
    setPosterUrl('');
    setPackageTier('basic');
    setIsPaidEntry(false);
    setEntryFee('Free (Verified Profile)');
    setFormError(null);
  };

  const handleLoadForEdit = (evt: SportsEvent) => {
    setEditingEventId(evt.id);
    setTitle(evt.title);
    setSport(evt.sport);
    setEventType(evt.eventType || 'Athletics Trials');
    setLevel(evt.level);
    setAgeGroup(evt.ageGroup || 'All Categories');
    setDateRange(evt.dateRange);
    setStartTime(evt.startTime || '07:00 AM IST');
    setDeadline(evt.registrationDeadline || 'Open');
    setLocation(evt.location);
    setStateName(evt.state);
    setTotalSpots(String(evt.totalSpots));
    setIsPaidEntry(Boolean(evt.isPaid));
    setEntryFee(evt.entryFee);
    setEligibility(evt.eligibility || '');
    setDescription(evt.description);
    setUseBuiltInReg(evt.useBuiltInRegistration ?? true);
    setExternalUrl(evt.externalRegistrationUrl || '');
    setPosterUrl(evt.imageUrl || '');
    setPackageTier(evt.packageTier);
    setTab('studio');
  };

  const handlePosterUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setFormError(null);
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const preview = await buildCompressedAvatarPreview(file, 140000);
      const compressed = preview || (await compressImageFileToDataUrl(file));
      setPosterUrl(compressed);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to process poster image.');
    }
  };

  const packagePrice =
    packageTier === 'sponsored'
      ? packagePricing.sponsoredPriceInr
      : packageTier === 'featured'
        ? packagePricing.featuredPriceInr
        : packagePricing.basicPriceInr;

  const handleSubmitEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (title.trim().length < 3) {
      setFormError('Event title must be at least 3 characters.');
      return;
    }
    if (location.trim().length < 2 || stateName.trim().length < 2) {
      setFormError('Please provide event stadium/city location and state (minimum 2 characters).');
      return;
    }
    if (dateRange.trim().length < 3) {
      setFormError('Please provide a valid event date range (minimum 3 characters).');
      return;
    }

    const safeExt = useBuiltInReg ? undefined : sanitizeExternalUrl(externalUrl);
    if (!useBuiltInReg && !safeExt) {
      setFormError('Please provide a valid https:// external registration link.');
      return;
    }

    if ((isPaidEntry || packagePrice > 0) && !canPublishPaid) {
      setFormError(
        'Paid athlete entry fees and paid promotional packages unlock once an Administrator approves your Organiser account.'
      );
      return;
    }

    setBusy(true);
    try {
      if (editingEventId) {
        const existing = events.find((ev) => ev.id === editingEventId);
        if (existing) {
          await onUpdateEvent({
            ...existing,
            title: title.trim(),
            sport,
            eventType,
            level,
            ageGroup,
            dateRange: dateRange.trim(),
            startTime: startTime.trim(),
            registrationDeadline: deadline.trim(),
            location: location.trim(),
            state: stateName.trim(),
            eligibility: eligibility.trim() || undefined,
            description: description.trim() || existing.description,
            imageUrl: posterUrl || existing.imageUrl,
            useBuiltInRegistration: useBuiltInReg,
            externalRegistrationUrl: safeExt,
          });
        }
        resetForm();
        setTab('events');
        return;
      }

      const eventId = `evt_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      let paymentRecord: PaymentRecordItem | undefined;
      let paymentStatus: SportsEvent['paymentStatus'] = 'NOT_REQUIRED';

      if (packagePrice > 0) {
        paymentRecord = await processEventMonetisationCheckout({
          session,
          eventId,
          eventTitle: title.trim(),
          packageTier,
          amountInr: packagePrice,
        });
        paymentStatus =
          paymentRecord.status === 'VERIFIED' ? 'PAID_VERIFIED' : 'PENDING_PAYMENT';
      }

      const newEvent: SportsEvent = {
        id: eventId,
        organiserUid: session.uid,
        organiserRole: session.role,
        organiserName: session.organisationName || session.displayName,
        title: title.trim(),
        sport,
        eventType,
        level,
        ageGroup,
        dateRange: dateRange.trim(),
        startTime: startTime.trim(),
        registrationDeadline: deadline.trim(),
        location: location.trim(),
        state: stateName.trim(),
        entryFee: isPaidEntry ? entryFee.trim() : 'Free (Verified Profile)',
        isPaid: isPaidEntry,
        eligibility: eligibility.trim() || undefined,
        totalSpots: Math.max(10, Math.min(10000, Number(totalSpots) || 100)),
        spotsLeft: Math.max(10, Math.min(10000, Number(totalSpots) || 100)),
        imageUrl: posterUrl || undefined,
        externalRegistrationUrl: safeExt,
        useBuiltInRegistration: useBuiltInReg,
        packageTier,
        packagePriceInr: packagePrice,
        paymentStatus,
        moderationStatus: session.role === 'admin' ? 'APPROVED' : 'PENDING_APPROVAL',
        // Paid promotions stay false until Admin approves BOTH payment & event moderation
        isFeatured: false,
        isSponsored: false,
        isPublished: session.role === 'admin',
        razorpayOrderId: paymentRecord?.razorpayOrderId,
        razorpayPaymentId: paymentRecord?.razorpayPaymentId,
        viewsCount: 1,
        registered: false,
        verifiedEvent: session.role === 'admin',
        description:
          description.trim() || 'Official athletics competition and trial published on Khelvexa.',
      };

      await onCreateEvent(newEvent, paymentRecord);
      resetForm();
      setTab('events');
    } catch (err) {
      let readable = 'Unable to save event.';
      if (err instanceof Error) {
        try {
          const parsed = JSON.parse(err.message) as { error?: string };
          readable = parsed.error || err.message;
        } catch {
          readable = err.message;
        }
      }
      setFormError(readable);
    } finally {
      setBusy(false);
    }
  };

  const totalViews = myEvents.reduce((acc, e) => acc + (e.viewsCount ?? 120), 0);
  const totalRegistered = myEvents.reduce((acc, e) => acc + (e.totalSpots - e.spotsLeft), 0);
  const totalRevenuePaid = myPayments.reduce((acc, p) => acc + p.amountInr, 0);

  const rosterRegistrations = registrations.filter((r) => r.eventId === selectedEventForRoster);

  return (
    <div className="space-y-6">
      {!canPublishPaid && (
        <div className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-5 flex items-start gap-3">
          <Lock className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
          <div>
            <div className="text-sm font-bold text-[#111615] dark:text-[#F5F7F4]">
              Organiser Paid Features Pending Verification ({session.verificationStatus})
            </div>
            <p className="text-xs text-[#4D5954] dark:text-[#9BA5A1] mt-1">
              You can draft and submit free Basic Listing trials now. Paid entry fees, Featured
              Listing, and Sponsored Event packages unlock after Administrator approval.
            </p>
          </div>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex flex-wrap gap-2">
        {(
          [
            { id: 'events', label: `My Events (${myEvents.length})`, Icon: Calendar },
            {
              id: 'studio',
              label: editingEventId ? 'Edit Event' : 'Create Event & Packages',
              Icon: Plus,
            },
            { id: 'participants', label: 'Participant Management', Icon: Users },
            { id: 'analytics', label: 'Event Analytics', Icon: BarChart3 },
            { id: 'payments', label: `Payment History (${myPayments.length})`, Icon: CreditCard },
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

      {/* Tab 1: My Events Table */}
      {tab === 'events' && (
        <div className="rounded-2xl border border-[#DCE3DC] dark:border-[#293332] bg-white dark:bg-[#151D1E] p-6 overflow-x-auto">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-bold text-[#111615] dark:text-[#F5F7F4]">
              Published &amp; Submitted Athletics Events
            </h2>
            <button
              type="button"
              onClick={() => {
                resetForm();
                setTab('studio');
              }}
              className="px-4 py-2 rounded-lg bg-[#C6FF32] hover:bg-[#A7D927] text-[#080C0D] text-xs font-bold inline-flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" />
              Create Event
            </button>
          </div>
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[#DCE3DC] dark:border-[#293332] text-[#4D5954] dark:text-[#9BA5A1]">
                <th className="py-2.5 pr-4">Event</th>
                <th className="py-2.5 pr-4">Discipline &amp; Format</th>
                <th className="py-2.5 pr-4">Package</th>
                <th className="py-2.5 pr-4">Moderation</th>
                <th className="py-2.5 pr-4">Spots</th>
                <th className="py-2.5 text-right">Manage</th>
              </tr>
            </thead>
            <tbody>
              {myEvents.map((evt) => (
                <tr
                  key={evt.id}
                  className="border-b last:border-b-0 border-[#DCE3DC] dark:border-[#293332]"
                >
                  <td className="py-3 pr-4">
                    <div className="font-bold text-[#111615] dark:text-[#F5F7F4]">{evt.title}</div>
                    <div className="text-[11px] text-[#4D5954] dark:text-[#9BA5A1]">
                      {evt.dateRange} · {evt.location}
                    </div>
                  </td>
                  <td className="py-3 pr-4 text-[#4D5954] dark:text-[#9BA5A1]">
                    {evt.sport} · {evt.eventType || evt.level} · {evt.ageGroup || 'All Categories'}
                  </td>
                  <td className="py-3 pr-4 font-mono-tabular uppercase font-semibold text-[#4A6B00] dark:text-[#C6FF32]">
                    {evt.packageTier}
                  </td>
                  <td className="py-3 pr-4 text-[#111615] dark:text-[#F5F7F4]">
                    {evt.moderationStatus}
                  </td>
                  <td className="py-3 pr-4 font-mono-tabular">
                    {evt.spotsLeft} / {evt.totalSpots}
                  </td>
                  <td className="py-3 text-right whitespace-nowrap space-x-2">
                    <button
                      type="button"
                      onClick={() => handleLoadForEdit(evt)}
                      className="px-2.5 py-1.5 rounded-md border border-[#DCE3DC] dark:border-[#293332] font-semibold inline-flex items-center gap-1"
                    >
                      <Edit3 className="w-3 h-3" />
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedEventForRoster(evt.id);
                        setTab('participants');
                      }}
                      className="px-2.5 py-1.5 rounded-md bg-[#F6F8F5] dark:bg-[#101719] font-semibold"
                    >
                      Roster
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Tab 2: Create / Edit Event + Package Selection & Razorpay */}
      {tab === 'studio' && (
        <form
          onSubmit={handleSubmitEvent}
          className="rounded-2xl border border-[#DCE3DC] dark:border-[#293332] bg-white dark:bg-[#151D1E] p-6 space-y-5"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-[#111615] dark:text-[#F5F7F4]">
              {editingEventId ? 'Edit Event Details' : 'Create & Monetise Athletics Event'}
            </h2>
            {editingEventId && (
              <button
                type="button"
                onClick={resetForm}
                className="text-xs font-semibold text-[#4A6B00] dark:text-[#C6FF32]"
              >
                Switch to New Event
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Event Title (e.g. Bengaluru Relay Championship)"
              className="px-3.5 py-2.5 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] text-sm"
            />
            <select
              value={sport}
              onChange={(e) => setSport(e.target.value as SupportedSport)}
              className="px-3.5 py-2.5 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] text-sm"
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
            <select
              value={eventType}
              onChange={(e) => setEventType(e.target.value as EventFormatCategory)}
              className="px-3.5 py-2.5 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] text-sm"
            >
              {EVENT_FORMAT_CATEGORIES.map((fmt) => (
                <option key={fmt} value={fmt}>
                  {fmt}
                </option>
              ))}
            </select>

            <select
              value={level}
              onChange={(e) => setLevel(e.target.value as SportsEvent['level'])}
              className="px-3.5 py-2.5 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] text-sm"
            >
              <option value="District">District</option>
              <option value="State">State</option>
              <option value="National">National</option>
              <option value="Combine">Combine</option>
            </select>
            <select
              value={ageGroup}
              onChange={(e) => setAgeGroup(e.target.value as AgeGroup | 'All Categories')}
              aria-label="Age category"
              className="px-3.5 py-2.5 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] text-sm"
            >
              <option value="All Categories">All Age Categories</option>
              <option value="U-16">U-16</option>
              <option value="U-19">U-19</option>
              <option value="U-23">U-23</option>
              <option value="Senior">Senior</option>
            </select>
            <input
              type="text"
              required
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="Stadium & City"
              className="px-3.5 py-2.5 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] text-sm"
            />
            <input
              type="text"
              required
              value={stateName}
              onChange={(e) => setStateName(e.target.value)}
              placeholder="State (e.g. Karnataka)"
              className="px-3.5 py-2.5 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] text-sm"
            />
            <input
              type="text"
              required
              value={dateRange}
              onChange={(e) => setDateRange(e.target.value)}
              placeholder="Date Range (e.g. 18 – 20 May 2026)"
              className="px-3.5 py-2.5 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] text-sm"
            />
            <input
              type="text"
              value={startTime}
              onChange={(e) => setStartTime(e.target.value)}
              placeholder="Reporting / Start Time"
              className="px-3.5 py-2.5 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] text-sm"
            />
            <input
              type="text"
              value={deadline}
              onChange={(e) => setDeadline(e.target.value)}
              placeholder="Registration Deadline"
              className="px-3.5 py-2.5 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] text-sm"
            />
            <input
              type="number"
              min={10}
              max={10000}
              value={totalSpots}
              onChange={(e) => setTotalSpots(e.target.value)}
              placeholder="Total Participant Spots"
              className="px-3.5 py-2.5 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] text-sm font-mono-tabular"
            />
            <div className="flex items-center gap-2 px-3 py-2 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719]">
              <input
                id="org-paid-entry"
                type="checkbox"
                disabled={!canPublishPaid}
                checked={isPaidEntry}
                onChange={(e) => {
                  const checked = e.target.checked;
                  setIsPaidEntry(checked);
                  setEntryFee(checked ? '₹500' : 'Free (Verified Profile)');
                }}
                className="accent-[#C6FF32]"
              />
              <label htmlFor="org-paid-entry" className="text-xs font-medium">
                Paid Athlete Entry Fee
              </label>
            </div>
            <input
              type="text"
              disabled={!isPaidEntry}
              value={entryFee}
              onChange={(e) => setEntryFee(e.target.value)}
              placeholder="Entry Fee"
              className="px-3.5 py-2.5 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] text-sm disabled:opacity-50"
            />
          </div>

          {/* Poster Upload & Registration Link Mode */}
          <div className="grid sm:grid-cols-2 gap-4">
            <div className="p-4 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] space-y-2.5">
              <div className="text-xs font-bold text-[#111615] dark:text-[#F5F7F4]">
                Event Poster Artwork
              </div>
              <label className="cursor-pointer inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-[#DCE3DC] dark:border-[#293332] bg-white dark:bg-[#151D1E] text-xs font-semibold">
                <ImageIcon className="w-4 h-4 text-[#4A6B00] dark:text-[#C6FF32]" />
                Upload Event Poster
                <input
                  type="file"
                  accept="image/*"
                  onChange={handlePosterUpload}
                  className="hidden"
                />
              </label>
              {posterUrl && (
                <div className="h-28 rounded-lg overflow-hidden border border-[#DCE3DC] dark:border-[#293332]">
                  <ResilientImage
                    src={posterUrl}
                    alt="Event poster preview"
                    sport={sport}
                    className="w-full h-full object-cover"
                  />
                </div>
              )}
            </div>

            <div className="p-4 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] space-y-2.5">
              <div className="text-xs font-bold text-[#111615] dark:text-[#F5F7F4]">
                Athlete Registration Method
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setUseBuiltInReg(true)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold ${
                    useBuiltInReg
                      ? 'bg-[#C6FF32] text-[#080C0D]'
                      : 'border border-[#DCE3DC] dark:border-[#293332]'
                  }`}
                >
                  Built-In Khelvexa Registration
                </button>
                <button
                  type="button"
                  onClick={() => setUseBuiltInReg(false)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold ${
                    !useBuiltInReg
                      ? 'bg-[#C6FF32] text-[#080C0D]'
                      : 'border border-[#DCE3DC] dark:border-[#293332]'
                  }`}
                >
                  External Link
                </button>
              </div>
              {!useBuiltInReg && (
                <input
                  type="url"
                  value={externalUrl}
                  onChange={(e) => setExternalUrl(e.target.value)}
                  placeholder="https://official-federation.org/register"
                  className="w-full px-3 py-2 rounded-lg border border-[#DCE3DC] dark:border-[#293332] bg-white dark:bg-[#151D1E] text-xs"
                />
              )}
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-3.5">
            <input
              type="text"
              value={eligibility}
              onChange={(e) => setEligibility(e.target.value)}
              placeholder="Eligibility Requirements (age group, district qualification, ID proof)"
              className="px-3.5 py-2.5 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] text-sm"
            />
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Competition format, rules & scouting details"
              className="px-3.5 py-2.5 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] text-sm"
            />
          </div>

          {/* Monetisation Package Selector (New Events Only) */}
          {!editingEventId && (
            <div className="space-y-3 pt-2 border-t border-[#DCE3DC] dark:border-[#293332]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-bold text-[#111615] dark:text-[#F5F7F4] flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-[#4A6B00] dark:text-[#C6FF32]" />
                  Select Event Visibility Package (Admin-Configured Pricing)
                </div>
                <span className="text-[11px] text-[#4D5954] dark:text-[#9BA5A1]">
                  {razorpayConfigured
                    ? 'Razorpay Live Gateway Ready'
                    : 'Razorpay Sandbox Review Mode (Set RAZORPAY_KEY_ID & SECRET for Live Checkout)'}
                </span>
              </div>

              <div className="grid sm:grid-cols-3 gap-3">
                {(
                  [
                    {
                      tier: 'basic',
                      name: 'Basic Listing',
                      price: packagePricing.basicPriceInr,
                      desc: 'Standard public event listing after moderation approval.',
                      locked: false,
                    },
                    {
                      tier: 'featured',
                      name: 'Featured Listing',
                      price: packagePricing.featuredPriceInr,
                      desc: 'Highlighted in Featured Strip + sport search boost after admin review.',
                      locked: !canPublishPaid && packagePricing.featuredPriceInr > 0,
                    },
                    {
                      tier: 'sponsored',
                      name: 'Sponsored Event',
                      price: packagePricing.sponsoredPriceInr,
                      desc: 'Top-slot event placement with Sponsored badge after verification.',
                      locked: !canPublishPaid && packagePricing.sponsoredPriceInr > 0,
                    },
                  ] as const
                ).map((pkg) => (
                  <button
                    key={pkg.tier}
                    type="button"
                    disabled={pkg.locked}
                    onClick={() => setPackageTier(pkg.tier)}
                    className={`p-4 rounded-xl border text-left transition-colors disabled:opacity-45 ${
                      packageTier === pkg.tier
                        ? 'border-[#4A6B00] dark:border-[#C6FF32] bg-[#C6FF32]/15'
                        : 'border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719]'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-[#111615] dark:text-[#F5F7F4]">
                        {pkg.name}
                      </span>
                      <span className="font-mono-tabular text-sm font-bold text-[#4A6B00] dark:text-[#C6FF32]">
                        {pkg.price === 0 ? 'Free' : `₹${pkg.price}`}
                      </span>
                    </div>
                    <p className="text-[11px] text-[#4D5954] dark:text-[#9BA5A1] mt-1.5">
                      {pkg.desc}
                    </p>
                  </button>
                ))}
              </div>
            </div>
          )}

          {formError && <p className="text-xs text-red-500 font-medium">{formError}</p>}

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={busy}
              className="px-6 py-2.5 rounded-lg bg-[#C6FF32] hover:bg-[#A7D927] text-[#080C0D] text-xs font-bold"
            >
              {busy
                ? 'Processing...'
                : editingEventId
                  ? 'Save Event Changes'
                  : packagePrice > 0
                    ? `Pay ₹${packagePrice} & Submit for Admin Approval`
                    : 'Submit Event for Admin Approval'}
            </button>
          </div>
        </form>
      )}

      {/* Tab 3: Participant Management */}
      {tab === 'participants' && (
        <div className="rounded-2xl border border-[#DCE3DC] dark:border-[#293332] bg-white dark:bg-[#151D1E] p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-bold text-[#111615] dark:text-[#F5F7F4]">
              Participant Roster Management
            </h2>
            <select
              value={selectedEventForRoster}
              onChange={(e) => setSelectedEventForRoster(e.target.value)}
              className="px-3.5 py-2 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] text-xs font-semibold"
            >
              {myEvents.map((ev) => (
                <option key={ev.id} value={ev.id}>
                  {ev.title}
                </option>
              ))}
            </select>
          </div>

          {rosterRegistrations.length === 0 ? (
            <div className="p-8 text-center rounded-xl border border-dashed border-[#DCE3DC] dark:border-[#293332] text-xs text-[#4D5954] dark:text-[#9BA5A1]">
              No athletes registered for this event yet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#DCE3DC] dark:border-[#293332] text-[#4D5954] dark:text-[#9BA5A1]">
                    <th className="py-2 pr-4">Athlete</th>
                    <th className="py-2 pr-4">Sport &amp; City</th>
                    <th className="py-2 pr-4">Registered</th>
                    <th className="py-2 pr-4">Status</th>
                    <th className="py-2 text-right">Update Roster Status</th>
                  </tr>
                </thead>
                <tbody>
                  {rosterRegistrations.map((reg) => (
                    <tr
                      key={reg.id}
                      className="border-b last:border-b-0 border-[#DCE3DC] dark:border-[#293332]"
                    >
                      <td className="py-3 pr-4 font-bold text-[#111615] dark:text-[#F5F7F4]">
                        {reg.athleteName}
                      </td>
                      <td className="py-3 pr-4 text-[#4D5954] dark:text-[#9BA5A1]">
                        {reg.sport} · {reg.city}
                      </td>
                      <td className="py-3 pr-4 text-[#4D5954] dark:text-[#9BA5A1]">
                        {reg.createdAt}
                      </td>
                      <td className="py-3 pr-4 font-semibold text-[#4A6B00] dark:text-[#C6FF32]">
                        {reg.status}
                      </td>
                      <td className="py-3 text-right">
                        <select
                          value={reg.status}
                          onChange={(e) =>
                            onUpdateRegistrationStatus(
                              reg.id,
                              e.target.value as EventRegistrationRecord['status']
                            )
                          }
                          className="px-2.5 py-1 rounded-lg border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] text-xs"
                        >
                          <option value="Confirmed">Confirmed</option>
                          <option value="Shortlisted">Shortlisted</option>
                          <option value="Checked In">Checked In</option>
                          <option value="Withdrawn">Withdrawn</option>
                        </select>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Tab 4: Event Analytics */}
      {tab === 'analytics' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="p-5 rounded-2xl border border-[#DCE3DC] dark:border-[#293332] bg-white dark:bg-[#151D1E]">
              <div className="text-xs text-[#4D5954] dark:text-[#9BA5A1]">Total Event Views</div>
              <div className="font-mono-tabular text-3xl font-bold text-[#4A6B00] dark:text-[#C6FF32] mt-1">
                {totalViews.toLocaleString('en-IN')}
              </div>
            </div>
            <div className="p-5 rounded-2xl border border-[#DCE3DC] dark:border-[#293332] bg-white dark:bg-[#151D1E]">
              <div className="text-xs text-[#4D5954] dark:text-[#9BA5A1]">
                Athletes Registered Across Events
              </div>
              <div className="font-mono-tabular text-3xl font-bold text-[#111615] dark:text-[#F5F7F4] mt-1">
                {totalRegistered}
              </div>
            </div>
            <div className="p-5 rounded-2xl border border-[#DCE3DC] dark:border-[#293332] bg-white dark:bg-[#151D1E]">
              <div className="text-xs text-[#4D5954] dark:text-[#9BA5A1]">
                Promotion Investment
              </div>
              <div className="font-mono-tabular text-3xl font-bold text-[#111615] dark:text-[#F5F7F4] mt-1">
                ₹{totalRevenuePaid.toLocaleString('en-IN')}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Tab 5: Payment History */}
      {tab === 'payments' && (
        <div className="rounded-2xl border border-[#DCE3DC] dark:border-[#293332] bg-white dark:bg-[#151D1E] p-6 overflow-x-auto">
          <h2 className="text-lg font-bold text-[#111615] dark:text-[#F5F7F4] mb-4">
            Razorpay Event Package Ledger
          </h2>
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[#DCE3DC] dark:border-[#293332] text-[#4D5954] dark:text-[#9BA5A1]">
                <th className="py-2 pr-4">Event</th>
                <th className="py-2 pr-4">Package</th>
                <th className="py-2 pr-4">Razorpay Order / Payment</th>
                <th className="py-2 pr-4">Amount</th>
                <th className="py-2 text-right">Status</th>
              </tr>
            </thead>
            <tbody>
              {myPayments.map((pay) => (
                <tr
                  key={pay.id}
                  className="border-b last:border-b-0 border-[#DCE3DC] dark:border-[#293332]"
                >
                  <td className="py-3 pr-4 font-bold text-[#111615] dark:text-[#F5F7F4]">
                    {pay.eventTitle}
                  </td>
                  <td className="py-3 pr-4 uppercase font-semibold">{pay.packageTier}</td>
                  <td className="py-3 pr-4 font-mono-tabular text-[11px] text-[#4D5954] dark:text-[#9BA5A1]">
                    {pay.razorpayOrderId} · {pay.razorpayPaymentId}
                  </td>
                  <td className="py-3 pr-4 font-mono-tabular font-bold">
                    ₹{pay.amountInr.toLocaleString('en-IN')}
                  </td>
                  <td className="py-3 text-right font-semibold text-[#4A6B00] dark:text-[#C6FF32]">
                    <span className="inline-flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      {pay.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {/* Tab 6: Universal Settings */}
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
