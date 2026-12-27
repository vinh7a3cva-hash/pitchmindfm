import { useEffect, useState } from 'react';
import type { Club, Player } from '../types/game';
import { sanitizeHexColor, sanitizeImageUrl } from '../security/saveSecurity';

function getMonogram(name: string): string {
  const words = name
    .replace(/^(FC|CF|SC|AC|AS|RC|RCD|SSC|SV|VfB|VfL|TSG|OGC|AJ|SL|SC|KRC|KAA|RSC|Al)\s+/i, '')
    .split(/\s+/)
    .filter(Boolean);
  if (words.length >= 2) return (words[0][0] + words[1][0]).toUpperCase();
  return name.slice(0, 3).toUpperCase();
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

interface ClubBadgeProps {
  club?: Pick<Club, 'name' | 'logoUrl' | 'primaryColor'> | null;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
}

const CLUB_PX: Record<'xs' | 'sm' | 'md' | 'lg', number> = {
  xs: 20,
  sm: 28,
  md: 36,
  lg: 48,
};

export function ClubBadge({ club, size = 'md', className = '' }: ClubBadgeProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const safeLogo = sanitizeImageUrl(club?.logoUrl);

  useEffect(() => {
    setImgFailed(false);
  }, [safeLogo]);

  const sizeMap = {
    xs: 'w-5 h-5 text-[8px]',
    sm: 'w-7 h-7 text-[10px]',
    md: 'w-9 h-9 text-xs',
    lg: 'w-12 h-12 text-sm',
  }[size];

  const px = CLUB_PX[size];
  const name = club?.name ?? 'CLB';
  const bg = sanitizeHexColor(club?.primaryColor, '#059669');

  if (safeLogo && !imgFailed) {
    return (
      <div
        className={`${sizeMap} shrink-0 rounded-lg bg-slate-950/70 border border-slate-700/80 p-0.5 flex items-center justify-center overflow-hidden ${className}`}
      >
        <img
          src={safeLogo}
          alt={name}
          width={px}
          height={px}
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="w-full h-full object-contain"
        />
      </div>
    );
  }

  return (
    <div
      className={`${sizeMap} shrink-0 rounded-lg border border-white/20 flex items-center justify-center font-black text-white shadow-inner ${className}`}
      style={{ backgroundColor: bg }}
      title={name}
    >
      {getMonogram(name)}
    </div>
  );
}

interface PlayerAvatarProps {
  player?: Pick<Player, 'name' | 'positionGroup' | 'photoUrl' | 'cardUrl'> | null;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

const PLAYER_PX: Record<'xs' | 'sm' | 'md' | 'lg' | 'xl', number> = {
  xs: 24,
  sm: 32,
  md: 40,
  lg: 56,
  xl: 80,
};

export function PlayerAvatar({ player, size = 'sm', className = '' }: PlayerAvatarProps) {
  const safePhoto = sanitizeImageUrl(player?.photoUrl);
  const safeCard = sanitizeImageUrl(player?.cardUrl);

  const [stage, setStage] = useState<'photo' | 'card' | 'fallback'>(() =>
    safePhoto ? 'photo' : safeCard ? 'card' : 'fallback'
  );

  useEffect(() => {
    setStage(safePhoto ? 'photo' : safeCard ? 'card' : 'fallback');
  }, [safePhoto, safeCard]);

  const sizeMap = {
    xs: 'w-6 h-6 text-[9px]',
    sm: 'w-8 h-8 text-[10px]',
    md: 'w-10 h-10 text-xs',
    lg: 'w-14 h-14 text-sm',
    xl: 'w-20 h-20 text-lg',
  }[size];

  const px = PLAYER_PX[size];

  const posColors: Record<string, string> = {
    GK: 'bg-amber-600/30 border-amber-500/50 text-amber-200',
    DEF: 'bg-sky-600/30 border-sky-500/50 text-sky-200',
    DM: 'bg-teal-600/30 border-teal-500/50 text-teal-200',
    CM: 'bg-emerald-600/30 border-emerald-500/50 text-emerald-200',
    AM: 'bg-indigo-600/30 border-indigo-500/50 text-indigo-200',
    W: 'bg-fuchsia-600/30 border-fuchsia-500/50 text-fuchsia-200',
    ST: 'bg-rose-600/30 border-rose-500/50 text-rose-200',
  };

  const name = player?.name ?? '?';

  if (stage === 'photo' && safePhoto) {
    return (
      <div
        className={`${sizeMap} shrink-0 rounded-full bg-slate-900 border border-slate-700 overflow-hidden ${className}`}
      >
        <img
          src={safePhoto}
          alt={name}
          width={px}
          height={px}
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setStage(safeCard ? 'card' : 'fallback')}
          className="w-full h-full object-cover object-top"
        />
      </div>
    );
  }

  if (stage === 'card' && safeCard) {
    return (
      <div
        className={`${sizeMap} shrink-0 rounded-full bg-slate-900 border border-slate-700 overflow-hidden ${className}`}
      >
        <img
          src={safeCard}
          alt={name}
          width={px}
          height={px}
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setStage('fallback')}
          className="w-full h-full object-cover object-top scale-125"
        />
      </div>
    );
  }

  const cls = posColors[player?.positionGroup ?? 'CM'] ?? posColors.CM;
  return (
    <div
      className={`${sizeMap} shrink-0 rounded-full border flex items-center justify-center font-bold ${cls} ${className}`}
      title={name}
    >
      {getInitials(name)}
    </div>
  );
}
