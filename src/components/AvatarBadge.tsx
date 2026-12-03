import { useState } from 'react';
import { AvatarId } from '../types.ts';

interface AvatarBadgeProps {
  avatarId: AvatarId;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  alt?: string;
}

const SIZE_CLASSES: Record<NonNullable<AvatarBadgeProps['size']>, string> = {
  sm: 'w-8 h-8 rounded-lg',
  md: 'w-10 h-10 rounded-lg',
  lg: 'w-14 h-14 rounded-xl',
  xl: 'w-20 h-20 rounded-2xl',
};

const GENERATED_AVATAR_URLS: Partial<Record<AvatarId, string>> = {
  scholar: '/src/assets/images/avatar_scholar_1796036852817.jpg',
  fox: '/src/assets/images/avatar_fox_1796036853992.jpg',
};

export const AVATAR_LABELS: Record<AvatarId, string> = {
  scholar: 'Scholar Owl',
  fox: 'Geometric Fox',
  compass: 'Brass Compass',
  prism: 'Cobalt Prism',
  knight: 'Endgame Knight',
  cipher: 'Cipher Ring',
};

export function AvatarBadge({ avatarId, size = 'md', alt = 'Player avatar' }: AvatarBadgeProps) {
  const [imgError, setImgError] = useState(false);
  const sizeClass = SIZE_CLASSES[size];
  const imgUrl = GENERATED_AVATAR_URLS[avatarId];

  if (imgUrl && !imgError) {
    return (
      <div className={`${sizeClass} overflow-hidden border border-slate-200 bg-slate-100 shrink-0`}>
        <img
          src={imgUrl}
          alt={alt}
          referrerPolicy="no-referrer"
          onError={() => setImgError(true)}
          className="w-full h-full object-cover"
        />
      </div>
    );
  }

  return (
    <div
      className={`${sizeClass} border border-slate-200 bg-[#F1F5F9] flex items-center justify-center shrink-0 overflow-hidden`}
      aria-label={alt}
    >
      {avatarId === 'compass' && (
        <svg viewBox="0 0 48 48" className="w-3/4 h-3/4" fill="none">
          <circle cx="24" cy="24" r="16" stroke="#1E293B" strokeWidth="2.2" />
          <polygon points="24,10 29,24 24,20 19,24" fill="#2563EB" />
          <polygon points="24,38 29,24 24,28 19,24" fill="#64748B" />
          <circle cx="24" cy="24" r="2.2" fill="#FFFFFF" stroke="#1E293B" strokeWidth="1.5" />
        </svg>
      )}
      {avatarId === 'prism' && (
        <svg viewBox="0 0 48 48" className="w-3/4 h-3/4" fill="none">
          <polygon points="24,8 40,36 8,36" stroke="#1E293B" strokeWidth="2.2" fill="#FFFFFF" />
          <polygon points="24,8 40,36 24,30" fill="#2563EB" fillOpacity="0.85" />
          <line x1="24" y1="8" x2="24" y2="36" stroke="#1E293B" strokeWidth="1.6" />
        </svg>
      )}
      {avatarId === 'knight' && (
        <svg viewBox="0 0 48 48" className="w-3/4 h-3/4" fill="none">
          <path
            d="M15 38H33V34H15V38ZM17 34C17 27 21 25 22 22C18 22 15 24 14 21C13 18 18 12 24 11L26 8L29 12C33 14 34 21 32 28L31 34H17Z"
            fill="#1E293B"
          />
          <circle cx="21" cy="16" r="1.5" fill="#F8FAFC" />
        </svg>
      )}
      {(avatarId === 'cipher' || (imgUrl && imgError)) && (
        <svg viewBox="0 0 48 48" className="w-3/4 h-3/4" fill="none">
          <circle cx="24" cy="24" r="15" stroke="#1E293B" strokeWidth="2.2" strokeDasharray="5 3" />
          <circle cx="24" cy="24" r="8" stroke="#2563EB" strokeWidth="2.4" />
          <rect x="22" y="7" width="4" height="6" rx="1" fill="#1E293B" />
        </svg>
      )}
    </div>
  );
}
