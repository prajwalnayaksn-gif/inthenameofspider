import React, { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Award,
  Bell,
  Bookmark,
  Calendar,
  CheckCircle2,
  Clock,
  ExternalLink,
  Flag,
  Lock,
  MapPin,
  Send,
  ShieldAlert,
  ShieldCheck,
  TrendingUp,
  Trophy,
  UserCheck,
  Video,
  X,
} from 'lucide-react';
import {
  AppRoute,
  AthleteProfile,
  AuthenticatedSession,
  ContactRequestItem,
  NotificationItem,
  SafetyReportItem,
  SportsEvent,
} from '../types/khelvexa';
import { sanitizeExternalUrl } from '../services/platformService';
import { ResilientImage, SportIcon, UserAvatar } from './BrandMark';

/* ================== NOTIFICATIONS DRAWER ================== */
interface NotificationsDrawerProps {
  open: boolean;
  notifications: NotificationItem[];
  onClose: () => void;
  onMarkAllRead: () => void;
  onSelectNotification: (route: AppRoute, id: string) => void;
}

export function NotificationsDrawer({
  open,
  notifications,
  onClose,
  onMarkAllRead,
  onSelectNotification,
}: NotificationsDrawerProps) {
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-sm"
          onClick={onClose}
        >
          <motion.aside
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-white dark:bg-[#101719] border-l border-[#DCE3DC] dark:border-[#293332] h-full p-5 flex flex-col justify-between"
          >
            <div>
              <div className="flex items-center justify-between pb-4 border-b border-[#DCE3DC] dark:border-[#293332]">
                <div className="flex items-center gap-2">
                  <Bell className="w-4 h-4 text-[#4A6B00] dark:text-[#C6FF32]" />
                  <h2 className="text-base font-bold text-[#111615] dark:text-[#F5F7F4]">
                    Notifications
                  </h2>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={onMarkAllRead}
                    className="text-xs font-semibold text-[#4A6B00] dark:text-[#C6FF32] hover:underline"
                  >
                    Mark all read
                  </button>
                  <button
                    type="button"
                    onClick={onClose}
                    aria-label="Close notifications"
                    className="p-1.5 rounded-lg text-[#4D5954] dark:text-[#9BA5A1]"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="mt-4 space-y-3 overflow-y-auto max-h-[78vh]">
                {notifications.map((n) => (
                  <button
                    key={n.id}
                    type="button"
                    onClick={() => onSelectNotification(n.targetRoute, n.id)}
                    className={`w-full text-left p-4 rounded-xl border transition-colors ${
                      n.read
                        ? 'border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#151D1E]/60'
                        : 'border-[#4A6B00] dark:border-[#C6FF32] bg-white dark:bg-[#151D1E]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[#111615] dark:text-[#F5F7F4]">
                        {n.title}
                      </span>
                      <span className="text-[11px] text-[#4D5954] dark:text-[#9BA5A1]">
                        {n.timeAgo}
                      </span>
                    </div>
                    <p className="text-xs text-[#4D5954] dark:text-[#9BA5A1] mt-1 leading-relaxed">
                      {n.description}
                    </p>
                  </button>
                ))}
              </div>
            </div>
          </motion.aside>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/* ================== ATHLETE DIGITAL ID INSPECTOR MODAL ================== */
interface AthleteInspectorModalProps {
  athlete: AthleteProfile | null;
  shortlisted: boolean;
  session?: AuthenticatedSession | null;
  onClose: () => void;
  onToggleShortlist: (athleteId: string) => void;
  onOpenContactRequest?: (athlete: AthleteProfile) => void;
  onOpenSafetyReport?: (target: {
    targetType: SafetyReportItem['targetType'];
    targetId: string;
    targetLabel: string;
  }) => void;
}

export function AthleteInspectorModal({
  athlete,
  shortlisted,
  session,
  onClose,
  onToggleShortlist,
  onOpenContactRequest,
  onOpenSafetyReport,
}: AthleteInspectorModalProps) {
  const isApprovedScout =
    session?.role === 'admin' ||
    (session?.role === 'scout' && session.verificationStatus === 'APPROVED');

  return (
    <AnimatePresence>
      {athlete && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 12 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl rounded-2xl border border-[#DCE3DC] dark:border-[#293332] bg-white dark:bg-[#151D1E] p-6 shadow-2xl max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-start justify-between gap-4 pb-4 border-b border-[#DCE3DC] dark:border-[#293332]">
              <div className="flex items-center gap-4">
                <UserAvatar
                  src={athlete.avatarUrl}
                  name={athlete.name}
                  className="w-16 h-16 rounded-full"
                  textClassName="text-lg"
                />
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-xl font-bold text-[#111615] dark:text-[#F5F7F4]">
                      {athlete.name}
                    </h2>
                    {athlete.verified && (
                      <ShieldCheck className="w-5 h-5 text-[#4A6B00] dark:text-[#C6FF32]" />
                    )}
                  </div>
                  <div className="flex items-center gap-2 text-xs font-semibold text-[#4A6B00] dark:text-[#C6FF32] mt-0.5">
                    <SportIcon sport={athlete.sport} className="w-3.5 h-3.5" />
                    <span>
                      {athlete.sport} · {athlete.discipline} · {athlete.ageGroup}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 text-xs text-[#4D5954] dark:text-[#9BA5A1] mt-1">
                    <MapPin className="w-3.5 h-3.5" />
                    <span>
                      {athlete.city}, {athlete.state} · {athlete.club}
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1">
                {onOpenSafetyReport && (
                  <button
                    type="button"
                    onClick={() =>
                      onOpenSafetyReport({
                        targetType: 'user',
                        targetId: athlete.id,
                        targetLabel: `${athlete.name} (${athlete.sport})`,
                      })
                    }
                    aria-label="Report profile"
                    title="Report profile"
                    className="p-2 rounded-lg text-[#4D5954] dark:text-[#9BA5A1] hover:text-red-500"
                  >
                    <Flag className="w-4 h-4" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close athlete profile"
                  className="p-2 rounded-lg text-[#4D5954] dark:text-[#9BA5A1]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {athlete.isMinor && (
              <div className="mt-4 p-3 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] flex items-center gap-2 text-xs text-[#4D5954] dark:text-[#9BA5A1]">
                <Lock className="w-4 h-4 text-[#4A6B00] dark:text-[#C6FF32] shrink-0" />
                <span>
                  Youth Athlete Safeguard Active ({athlete.ageGroup}) · Contact requires athlete and
                  parent/guardian consent.
                </span>
              </div>
            )}

            <p className="text-sm text-[#4D5954] dark:text-[#D4DCD8] mt-4 leading-relaxed">
              {athlete.bio}
            </p>

            <div className="grid grid-cols-3 gap-3 mt-4">
              <div className="p-3 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719]">
                <div className="text-[11px] text-[#4D5954] dark:text-[#9BA5A1]">Personal Best</div>
                <div className="font-mono-tabular text-base font-bold text-[#4A6B00] dark:text-[#C6FF32] mt-0.5">
                  {athlete.personalBest}
                </div>
              </div>
              <div className="p-3 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719]">
                <div className="text-[11px] text-[#4D5954] dark:text-[#9BA5A1]">Season Growth</div>
                <div className="font-mono-tabular text-base font-bold text-[#111615] dark:text-[#F5F7F4] mt-0.5 flex items-center gap-1">
                  <TrendingUp className="w-4 h-4 text-[#4A6B00] dark:text-[#C6FF32]" />
                  {athlete.performanceGrowth}
                </div>
              </div>
              <div className="p-3 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719]">
                <div className="text-[11px] text-[#4D5954] dark:text-[#9BA5A1]">
                  Verified Medals
                </div>
                <div className="font-mono-tabular text-base font-bold text-[#111615] dark:text-[#F5F7F4] mt-0.5">
                  {athlete.achievementsCount}
                </div>
              </div>
            </div>

            <div className="mt-5 space-y-2.5">
              <div className="text-xs font-bold text-[#111615] dark:text-[#F5F7F4] flex items-center gap-1.5">
                <Award className="w-4 h-4 text-[#4A6B00] dark:text-[#C6FF32]" />
                Verified Achievements &amp; Certificates
              </div>
              {athlete.achievements.length === 0 ? (
                <div className="p-3 rounded-xl border border-dashed border-[#DCE3DC] dark:border-[#293332] text-xs text-[#4D5954] dark:text-[#9BA5A1]">
                  No certificates uploaded yet.
                </div>
              ) : (
                athlete.achievements.map((ach) => (
                  <div
                    key={ach.id}
                    className="p-3 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] flex items-center justify-between gap-2 text-xs"
                  >
                    <div>
                      <div className="font-bold text-[#111615] dark:text-[#F5F7F4]">{ach.title}</div>
                      <div className="text-[#4D5954] dark:text-[#9BA5A1]">
                        {ach.level} · {ach.medal} · {ach.venue}
                        {ach.certificateAttachmentRef ? ` · Doc: ${ach.certificateAttachmentRef}` : ''}
                      </div>
                    </div>
                    <div className="text-right font-mono-tabular text-[#4A6B00] dark:text-[#C6FF32]">
                      {ach.verification}
                    </div>
                  </div>
                ))
              )}
            </div>

            {athlete.competitionHistory && athlete.competitionHistory.length > 0 && (
              <div className="mt-5 space-y-2.5">
                <div className="text-xs font-bold text-[#111615] dark:text-[#F5F7F4] flex items-center gap-1.5">
                  <Trophy className="w-4 h-4 text-[#4A6B00] dark:text-[#C6FF32]" />
                  Competition Participation Log
                </div>
                <div className="space-y-2">
                  {athlete.competitionHistory.map((comp) => (
                    <div
                      key={comp.id}
                      className="p-3 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] flex items-center justify-between gap-2 text-xs"
                    >
                      <div>
                        <div className="font-bold text-[#111615] dark:text-[#F5F7F4]">
                          {comp.competitionName}
                        </div>
                        <div className="text-[#4D5954] dark:text-[#9BA5A1]">
                          {comp.discipline} · {comp.venue} · {comp.date}
                        </div>
                      </div>
                      <div className="text-right font-mono-tabular">
                        <div className="font-bold text-[#4A6B00] dark:text-[#C6FF32]">
                          {comp.result}
                        </div>
                        <div className="text-[11px] text-[#4D5954] dark:text-[#9BA5A1]">
                          {comp.standing}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {athlete.performanceVideos && athlete.performanceVideos.length > 0 && (
              <div className="mt-5 space-y-2.5">
                <div className="text-xs font-bold text-[#111615] dark:text-[#F5F7F4] flex items-center gap-1.5">
                  <Video className="w-4 h-4 text-[#4A6B00] dark:text-[#C6FF32]" />
                  Performance Footage
                </div>
                <div className="space-y-2">
                  {athlete.performanceVideos.map((vid) => {
                    const safeUrl = sanitizeExternalUrl(vid.videoUrl);
                    return (
                      <div
                        key={vid.id}
                        className="p-3 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] flex items-center justify-between gap-3 text-xs"
                      >
                        <div>
                          <div className="font-bold text-[#111615] dark:text-[#F5F7F4]">
                            {vid.title}
                          </div>
                          <div className="text-[#4D5954] dark:text-[#9BA5A1]">
                            {vid.discipline} · {vid.recordedAt}
                            {vid.notes ? ` · ${vid.notes}` : ''}
                          </div>
                        </div>
                        {safeUrl && (
                          <a
                            href={safeUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#4A6B00]/40 dark:border-[#C6FF32]/40 text-[#4A6B00] dark:text-[#C6FF32] font-semibold whitespace-nowrap shrink-0"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                            Watch Clip
                          </a>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="mt-6 pt-4 border-t border-[#DCE3DC] dark:border-[#293332] flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => onToggleShortlist(athlete.id)}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg border border-[#DCE3DC] dark:border-[#293332] text-xs font-semibold text-[#111615] dark:text-[#F5F7F4] whitespace-nowrap shrink-0"
              >
                <Bookmark className={`w-4 h-4 ${shortlisted ? 'fill-current text-[#C6FF32]' : ''}`} />
                {shortlisted ? 'Shortlisted' : 'Shortlist Athlete'}
              </button>

              <button
                type="button"
                disabled={!isApprovedScout}
                onClick={() => {
                  if (onOpenContactRequest) {
                    onOpenContactRequest(athlete);
                    onClose();
                  }
                }}
                className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-lg bg-[#C6FF32] hover:bg-[#A7D927] text-[#080C0D] text-xs font-bold disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                {isApprovedScout ? <Send className="w-4 h-4" /> : <Lock className="w-4 h-4" />}
                {isApprovedScout
                  ? 'Send Consent-Gated Contact Request'
                  : 'Verified Scouts Only'}
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/* ================== EVENT DETAILS MODAL ================== */
interface EventDetailsModalProps {
  event: SportsEvent | null;
  isSaved: boolean;
  onClose: () => void;
  onToggleSave: (eventId: string) => void;
  onApplyEvent: (event: SportsEvent) => void;
  onReportEvent?: (event: SportsEvent) => void;
}

export function EventDetailsModal({
  event,
  isSaved,
  onClose,
  onToggleSave,
  onApplyEvent,
  onReportEvent,
}: EventDetailsModalProps) {
  const safeExternalUrl = event ? sanitizeExternalUrl(event.externalRegistrationUrl) : undefined;

  return (
    <AnimatePresence>
      {event && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 12 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl rounded-2xl border border-[#DCE3DC] dark:border-[#293332] bg-white dark:bg-[#151D1E] overflow-hidden shadow-2xl max-h-[90vh] overflow-y-auto"
          >
            <div className="h-52 relative">
              <ResilientImage
                src={event.imageUrl}
                alt={event.title}
                sport={event.sport}
                fallbackLabel={`${event.sport} · ${event.level}`}
                className="w-full h-full object-cover"
              />
              <button
                type="button"
                onClick={onClose}
                aria-label="Close event details"
                className="absolute top-4 right-4 p-2 rounded-lg bg-[#080C0D]/75 text-white hover:bg-[#080C0D]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-5">
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-[#4A6B00] dark:text-[#C6FF32]">
                  <span>
                    {event.sport} · {event.eventType || event.level}
                    {event.isSponsored && ' · Sponsored Event'}
                    {!event.isSponsored && event.isFeatured && ' · Featured Listing'}
                  </span>
                  {event.verifiedEvent && (
                    <span className="inline-flex items-center gap-1">
                      <ShieldCheck className="w-3.5 h-3.5" />
                      Organiser Verified
                    </span>
                  )}
                </div>
                <h2 className="text-2xl font-bold text-[#111615] dark:text-[#F5F7F4] mt-1">
                  {event.title}
                </h2>
                <p className="text-xs text-[#4D5954] dark:text-[#9BA5A1] mt-1">
                  Organised by <strong className="text-[#111615] dark:text-[#F5F7F4]">{event.organiserName}</strong>
                </p>
              </div>

              <div className="grid sm:grid-cols-2 gap-3 text-xs">
                <div className="p-3 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] space-y-1">
                  <div className="flex items-center gap-1.5 font-semibold text-[#111615] dark:text-[#F5F7F4]">
                    <Calendar className="w-3.5 h-3.5 text-[#4A6B00] dark:text-[#C6FF32]" />
                    <span>
                      {event.dateRange} {event.startTime ? `· ${event.startTime}` : ''}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 text-[#4D5954] dark:text-[#9BA5A1]">
                    <Clock className="w-3.5 h-3.5" />
                    <span>
                      Deadline: {event.registrationDeadline || 'Rolling until spots fill'}
                    </span>
                  </div>
                </div>

                <div className="p-3 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] space-y-1">
                  <div className="flex items-center gap-1.5 font-semibold text-[#111615] dark:text-[#F5F7F4]">
                    <MapPin className="w-3.5 h-3.5 text-[#4A6B00] dark:text-[#C6FF32]" />
                    <span>
                      {event.location}, {event.state}
                    </span>
                  </div>
                  <div className="font-mono-tabular text-[#4D5954] dark:text-[#9BA5A1]">
                    Entry Fee: {event.entryFee} · {event.spotsLeft} / {event.totalSpots} spots
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#4D5954] dark:text-[#9BA5A1]">
                  Competition Format &amp; Description
                </h3>
                <p className="text-sm text-[#111615] dark:text-[#D4DCD8] leading-relaxed">
                  {event.description}
                </p>
              </div>

              {event.eligibility && (
                <div className="p-3.5 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719]">
                  <div className="text-xs font-bold text-[#111615] dark:text-[#F5F7F4]">
                    Eligibility Requirements
                  </div>
                  <p className="text-xs text-[#4D5954] dark:text-[#9BA5A1] mt-1">
                    {event.eligibility}
                  </p>
                </div>
              )}

              <div className="pt-4 border-t border-[#DCE3DC] dark:border-[#293332] flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onToggleSave(event.id)}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg border border-[#DCE3DC] dark:border-[#293332] text-xs font-semibold text-[#111615] dark:text-[#F5F7F4] whitespace-nowrap shrink-0"
                  >
                    <Bookmark
                      className={`w-4 h-4 ${isSaved ? 'fill-current text-[#4A6B00] dark:text-[#C6FF32]' : ''}`}
                    />
                    {isSaved ? 'Saved Event' : 'Save Event'}
                  </button>
                  {onReportEvent && (
                    <button
                      type="button"
                      onClick={() => onReportEvent(event)}
                      className="inline-flex items-center gap-1.5 px-3 py-2.5 rounded-lg border border-[#DCE3DC] dark:border-[#293332] text-xs font-medium text-[#4D5954] dark:text-[#9BA5A1] hover:text-red-500"
                    >
                      <Flag className="w-3.5 h-3.5" />
                      Report
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  {safeExternalUrl && (
                    <a
                      href={safeExternalUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg border border-[#4A6B00] dark:border-[#C6FF32] text-xs font-bold text-[#4A6B00] dark:text-[#C6FF32] whitespace-nowrap shrink-0"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      Official Portal Link
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() => onApplyEvent(event)}
                    className={`inline-flex items-center gap-1.5 px-5 py-2.5 rounded-lg text-xs font-bold whitespace-nowrap shrink-0 ${
                      event.registered
                        ? 'border border-[#4A6B00] dark:border-[#C6FF32] text-[#4A6B00] dark:text-[#C6FF32]'
                        : 'bg-[#C6FF32] hover:bg-[#A7D927] text-[#080C0D]'
                    }`}
                  >
                    {event.registered && <CheckCircle2 className="w-4 h-4" />}
                    {event.registered ? 'Registration Confirmed' : 'Apply & Register'}
                  </button>
                </div>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/* ================== CONTACT REQUEST MODAL (SCOUT -> ATHLETE) ================== */
interface ContactRequestModalProps {
  athlete: AthleteProfile | null;
  onClose: () => void;
  onSubmit: (
    athlete: AthleteProfile,
    payload: { purpose: ContactRequestItem['purpose']; message: string }
  ) => Promise<void>;
}

export function ContactRequestModal({ athlete, onClose, onSubmit }: ContactRequestModalProps) {
  const [purpose, setPurpose] = useState<ContactRequestItem['purpose']>('Trial Invitation');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!athlete || message.trim().length < 5) return;
    setBusy(true);
    try {
      await onSubmit(athlete, { purpose, message: message.trim() });
      setMessage('');
      onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <AnimatePresence>
      {athlete && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm"
        >
          <motion.form
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 12 }}
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleSubmit}
            className="w-full max-w-lg rounded-2xl border border-[#DCE3DC] dark:border-[#293332] bg-white dark:bg-[#151D1E] p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-[#DCE3DC] dark:border-[#293332]">
              <div>
                <div className="text-xs font-bold tracking-wider text-[#4A6B00] dark:text-[#C6FF32]">
                  PRIVACY-AWARE SCOUT CONTACT
                </div>
                <h2 className="text-lg font-bold text-[#111615] dark:text-[#F5F7F4] mt-0.5">
                  Request Contact with {athlete.name}
                </h2>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close contact request"
                className="p-1.5 rounded-lg text-[#4D5954] dark:text-[#9BA5A1]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {athlete.isMinor && (
              <div className="p-3 rounded-xl border border-amber-500/40 bg-amber-500/10 text-xs text-[#111615] dark:text-[#F5F7F4] flex items-start gap-2">
                <UserCheck className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                <span>
                  This athlete is under 18 ({athlete.ageGroup}). Private contact details remain
                  masked until both the athlete and their verified parent/guardian approve.
                </span>
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-[#111615] dark:text-[#F5F7F4] mb-1">
                Outreach Purpose
              </label>
              <select
                value={purpose}
                onChange={(e) => setPurpose(e.target.value as ContactRequestItem['purpose'])}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] text-sm text-[#111615] dark:text-[#F5F7F4]"
              >
                <option value="Trial Invitation">Trial Invitation</option>
                <option value="Academy Evaluation">Academy Evaluation</option>
                <option value="Scholarship Discussion">Scholarship Discussion</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#111615] dark:text-[#F5F7F4] mb-1">
                Message &amp; Trial Details (Minimum 5 characters)
              </label>
              <textarea
                required
                minLength={5}
                rows={4}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Share venue, date, evaluation focus, and organisation credentials..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] text-sm text-[#111615] dark:text-[#F5F7F4]"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-lg border border-[#DCE3DC] dark:border-[#293332] text-xs font-semibold text-[#4D5954] dark:text-[#9BA5A1]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="px-5 py-2 rounded-lg bg-[#C6FF32] hover:bg-[#A7D927] text-[#080C0D] text-xs font-bold inline-flex items-center gap-1.5"
              >
                <Send className="w-3.5 h-3.5" />
                {busy ? 'Sending...' : 'Send Consent Request'}
              </button>
            </div>
          </motion.form>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/* ================== SAFETY REPORT & BLOCK MODAL ================== */
interface SafetyReportModalProps {
  target: {
    targetType: SafetyReportItem['targetType'];
    targetId: string;
    targetLabel: string;
    authorUid?: string;
  } | null;
  onClose: () => void;
  onSubmitReport: (payload: {
    targetType: SafetyReportItem['targetType'];
    targetId: string;
    targetLabel: string;
    reason: string;
    details?: string;
    alsoBlockAuthor?: boolean;
    authorUid?: string;
  }) => Promise<void>;
}

export function SafetyReportModal({ target, onClose, onSubmitReport }: SafetyReportModalProps) {
  const [reason, setReason] = useState('Misleading performance claim');
  const [details, setDetails] = useState('');
  const [alsoBlock, setAlsoBlock] = useState(false);
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!target) return;
    setBusy(true);
    try {
      await onSubmitReport({
        targetType: target.targetType,
        targetId: target.targetId,
        targetLabel: target.targetLabel,
        reason,
        details: details.trim() || undefined,
        alsoBlockAuthor: alsoBlock,
        authorUid: target.authorUid,
      });
      setDetails('');
      setAlsoBlock(false);
      onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <AnimatePresence>
      {target && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm"
        >
          <motion.form
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 12 }}
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleSubmit}
            className="w-full max-w-md rounded-2xl border border-[#DCE3DC] dark:border-[#293332] bg-white dark:bg-[#151D1E] p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2">
                <ShieldAlert className="w-5 h-5 text-red-500 shrink-0" />
                <div>
                  <h2 className="text-base font-bold text-[#111615] dark:text-[#F5F7F4]">
                    Report Safety or Policy Issue
                  </h2>
                  <p className="text-xs text-[#4D5954] dark:text-[#9BA5A1] truncate max-w-xs">
                    {target.targetLabel}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close report dialog"
                className="p-1.5 rounded-lg text-[#4D5954] dark:text-[#9BA5A1]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#111615] dark:text-[#F5F7F4] mb-1">
                Reason
              </label>
              <select
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] text-sm text-[#111615] dark:text-[#F5F7F4]"
              >
                <option value="Misleading performance claim">Misleading performance claim</option>
                <option value="Harassment or abusive conduct">Harassment or abusive conduct</option>
                <option value="Minor safety concern">Minor safety concern</option>
                <option value="Fraudulent event or fee">Fraudulent event or fee</option>
                <option value="Spam or off-topic content">Spam or off-topic content</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#111615] dark:text-[#F5F7F4] mb-1">
                Additional Context (Optional)
              </label>
              <textarea
                rows={3}
                value={details}
                onChange={(e) => setDetails(e.target.value)}
                placeholder="Provide details for the moderation team..."
                className="w-full px-3 py-2 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] text-sm text-[#111615] dark:text-[#F5F7F4]"
              />
            </div>

            {target.authorUid && (
              <label className="flex items-center gap-2 text-xs text-[#4D5954] dark:text-[#9BA5A1]">
                <input
                  type="checkbox"
                  checked={alsoBlock}
                  onChange={(e) => setAlsoBlock(e.target.checked)}
                  className="accent-[#C6FF32]"
                />
                Also block this user from appearing in my feed or contacting me
              </label>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-lg border border-[#DCE3DC] dark:border-[#293332] text-xs font-semibold text-[#4D5954] dark:text-[#9BA5A1]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="px-4 py-2 rounded-lg bg-red-600 hover:bg-red-500 text-white text-xs font-bold"
              >
                {busy ? 'Submitting...' : 'Submit Report'}
              </button>
            </div>
          </motion.form>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
