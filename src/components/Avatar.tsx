import { useEffect, useState } from 'react';
import { supabase, type Profile } from '@/lib/supabase';

const AVATAR_COLORS = [
  'from-cyan-500 to-sky-500',
  'from-sky-500 to-blue-500',
  'from-teal-500 to-cyan-500',
  'from-blue-500 to-indigo-500',
  'from-cyan-400 to-teal-400',
];

export function avatarGradient(id: string) {
  let hash = 0;
  for (let i = 0; i < id.length; i++) hash = (hash * 31 + id.charCodeAt(i)) | 0;
  return AVATAR_COLORS[Math.abs(hash) % AVATAR_COLORS.length];
}

interface Props {
  profile: Profile | null;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
}

export default function Avatar({ profile, size = 'md', className = '' }: Props) {
  const [url, setUrl] = useState<string | null>(profile?.avatar_url ?? null);

  useEffect(() => {
    setUrl(profile?.avatar_url ?? null);
  }, [profile?.avatar_url]);

  const dims = size === 'xs' ? 'w-6 h-6 text-[10px]' : size === 'sm' ? 'w-9 h-9 text-sm' : size === 'lg' ? 'w-14 h-14 text-lg' : 'w-11 h-11 text-base';
  const initial = profile?.nickname?.trim()?.charAt(0)?.toUpperCase() ?? '?';

  if (url) {
    return (
      <img
        src={url}
        alt={profile?.nickname ?? ''}
        className={`${dims} rounded-full object-cover ring-2 ring-white dark:ring-slate-700 shadow-sm ${className}`}
      />
    );
  }

  return (
    <div
      className={`${dims} ${profile ? avatarGradient(profile.id) : 'from-slate-300 to-slate-400'} rounded-full flex items-center justify-center font-semibold text-white shadow-sm ${className}`}
    >
      {initial}
    </div>
  );
}
