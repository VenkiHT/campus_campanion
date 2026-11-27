import React, { useEffect, useState } from 'react';
import { User } from 'lucide-react';

interface UserAvatarProps {
  src?: string | null;
  name: string;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<UserAvatarProps['size']>, string> = {
  xs: 'h-5 w-5 text-[9px] rounded',
  sm: 'h-7 w-7 text-[10px] rounded-md',
  md: 'h-9 w-9 text-xs rounded-md',
  lg: 'h-14 w-14 text-base rounded-lg',
};

const ICON_SIZES: Record<NonNullable<UserAvatarProps['size']>, string> = {
  xs: 'h-3 w-3',
  sm: 'h-3.5 w-3.5',
  md: 'h-4 w-4',
  lg: 'h-6 w-6',
};

export function hasCustomAvatar(src?: string | null): boolean {
  if (!src || typeof src !== 'string') return false;
  const trimmed = src.trim();
  if (!trimmed || trimmed.startsWith('/src/assets/')) return false;
  return (
    trimmed.startsWith('/api/avatars/') ||
    trimmed.startsWith('data:image/') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('http://')
  );
}

function getInitials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return '';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function UserAvatar({
  src,
  name,
  size = 'md',
  className = '',
}: UserAvatarProps) {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [src]);

  const showImage = hasCustomAvatar(src) && !imgFailed;
  const initials = getInitials(name);
  const sizeClass = SIZE_CLASSES[size];

  if (showImage) {
    return (
      <img
        src={src!}
        alt={name}
        onError={() => setImgFailed(true)}
        className={`${sizeClass} object-cover border border-slate-200 bg-slate-100 shrink-0 ${className}`}
      />
    );
  }

  return (
    <div
      role="img"
      aria-label={`${name} default avatar`}
      className={`${sizeClass} inline-flex items-center justify-center border border-slate-200 bg-slate-100 text-slate-700 font-semibold select-none shrink-0 ${className}`}
    >
      {initials ? (
        <span className="font-mono tracking-tight">{initials}</span>
      ) : (
        <User className={`${ICON_SIZES[size]} text-slate-500`} />
      )}
    </div>
  );
}
