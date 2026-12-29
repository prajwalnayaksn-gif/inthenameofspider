import React, { useState } from 'react';
import {
  Activity,
  Award,
  Flame,
  Footprints,
  Gauge,
  Medal,
  Milestone,
  Mountain,
  Repeat,
  ShieldCheck,
  Target,
  Timer,
  TrendingUp,
  Zap,
} from 'lucide-react';
import { SupportedSport } from '../types/khelvexa';

export function KhelvexaLogoMark({ className = 'w-7 h-7' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 36 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <path d="M5 4H13.5L10.5 32H2L5 4Z" fill="#C6FF32" />
      <path d="M23.5 4H33.5L19.5 18L31.5 32H21.2L11.2 19L23.5 4Z" fill="#C6FF32" />
    </svg>
  );
}

export function SportIcon({
  sport,
  className = 'w-4 h-4',
}: {
  sport: SupportedSport | string;
  className?: string;
}) {
  switch (sport) {
    case '100m Sprint':
    case '200m Sprint':
    case '400m Sprint':
      return <Zap className={className} />;
    case '800m Middle-Distance':
    case '1500m Middle-Distance':
      return <Timer className={className} />;
    case 'Long-Distance Running':
      return <Footprints className={className} />;
    case 'Hurdles':
      return <Activity className={className} />;
    case '4×100m Relay':
    case '4×400m Relay':
    case 'Other Relay Formats':
      return <Repeat className={className} />;
    case 'Long Jump':
    case 'High Jump':
    case 'Triple Jump':
    case 'Pole Vault':
      return <TrendingUp className={className} />;
    case 'Shot Put':
    case 'Discus Throw':
    case 'Javelin Throw':
    case 'Hammer Throw':
      return <Target className={className} />;
    case 'Race Walking':
      return <Milestone className={className} />;
    case 'Cross-Country Running':
      return <Mountain className={className} />;
    default:
      return <Gauge className={className} />;
  }
}

export function VerifiedSeal({
  label = 'Verified',
  size = 'sm',
}: {
  label?: string;
  size?: 'sm' | 'md';
}) {
  return (
    <span
      className={`inline-flex items-center gap-1 font-medium text-[#4A6B00] dark:text-[#C6FF32] whitespace-nowrap shrink-0 ${
        size === 'sm' ? 'text-xs' : 'text-sm'
      }`}
    >
      <ShieldCheck className={size === 'sm' ? 'w-3.5 h-3.5' : 'w-4 h-4'} />
      <span>{label}</span>
    </span>
  );
}

export function ResilientImage({
  src,
  alt,
  className,
  fallbackTitle,
  fallbackLabel,
  sport,
}: {
  src?: string;
  alt: string;
  className?: string;
  fallbackTitle?: string;
  fallbackLabel?: string;
  sport?: SupportedSport | string;
}) {
  const [failed, setFailed] = useState(false);

  if (failed || !src) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-[#151D1E] via-[#101719] to-[#1D2824] text-[#9BA5A1] p-4 ${className ?? ''}`}
        role="img"
        aria-label={alt}
      >
        {sport ? (
          <SportIcon sport={sport} className="w-7 h-7 text-[#C6FF32] mb-1.5" />
        ) : (
          <Medal className="w-7 h-7 text-[#C6FF32] mb-1.5" />
        )}
        <span className="text-xs font-medium text-center text-[#F5F7F4]/80">
          {fallbackLabel || fallbackTitle || alt}
        </span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      loading="lazy"
      decoding="async"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}

export function getInitials(name?: string | null): string {
  const cleaned = (name || '').trim();
  if (!cleaned) return 'K';
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length === 1) {
    return parts[0].slice(0, 2).toUpperCase();
  }
  return `${parts[0][0] ?? ''}${parts[parts.length - 1][0] ?? ''}`.toUpperCase();
}

export function UserAvatar({
  src,
  name,
  alt,
  className = 'w-10 h-10 rounded-full',
  textClassName = 'text-xs',
}: {
  src?: string | null;
  name?: string | null;
  alt?: string;
  className?: string;
  textClassName?: string;
}) {
  const [failed, setFailed] = useState(false);
  const trimmedSrc = (src || '').trim();
  const isBlockedStockAvatar = trimmedSrc.includes('avatar_ananya_sprinter');
  const initials = getInitials(name || alt);

  if (!trimmedSrc || isBlockedStockAvatar || failed) {
    return (
      <div
        role="img"
        aria-label={alt || name || 'User avatar'}
        className={`flex items-center justify-center bg-[#E4EAE3] dark:bg-[#1A2426] text-[#111615] dark:text-[#F5F7F4] border border-[#DCE3DC] dark:border-[#293332] font-bold tracking-wide select-none shrink-0 ${className} ${textClassName}`}
      >
        {initials}
      </div>
    );
  }

  return (
    <img
      src={trimmedSrc}
      alt={alt || name || 'User avatar'}
      loading="lazy"
      decoding="async"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`object-cover shrink-0 ${className}`}
    />
  );
}

export { Flame, Award };
