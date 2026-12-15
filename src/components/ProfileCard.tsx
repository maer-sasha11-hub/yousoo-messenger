import { useEffect, useState } from 'react';
import { X, Phone, UserRound } from 'lucide-react';
import { supabase, dict, isOnline, lastSeenLabel, type Language, type Profile } from '@/lib/supabase';
import Avatar from '@/components/Avatar';

interface Props {
  partner: Profile;
  lang: Language;
  onClose: () => void;
}

export default function ProfileCard({ partner, lang, onClose }: Props) {
  const t = dict[lang];
  const [phone, setPhone] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    supabase.rpc('get_visible_phone', { owner_id: partner.id }).then(({ data }) => {
      if (active) setPhone((data as string | null) ?? null);
    });
    return () => {
      active = false;
    };
  }, [partner.id]);

  const online = isOnline(partner.last_seen);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-sm p-4" onClick={onClose}>
      <div
        className="w-full max-w-sm bg-white dark:bg-slate-800 rounded-2xl shadow-2xl dark:shadow-lg dark:shadow-black/50 dark:border dark:border-slate-700/80 overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="relative bg-gradient-to-b from-cyan-100 to-sky-50 dark:from-cyan-900/40 dark:to-slate-800 pt-8 pb-6 flex flex-col items-center">
          <button
            onClick={onClose}
            className="absolute top-3 right-3 p-2 rounded-lg text-slate-400 hover:bg-white/60 dark:hover:bg-slate-700 transition"
          >
            <X className="w-5 h-5" />
          </button>
          <Avatar profile={partner} size="lg" />
          <div className="mt-3 flex items-center gap-1.5">
            <span className={`w-2 h-2 rounded-full ${online ? 'bg-green-500' : 'bg-slate-300 dark:bg-slate-500'}`} />
            <p className="text-xs text-slate-500 dark:text-slate-400">{lastSeenLabel(partner.last_seen, lang)}</p>
          </div>
        </div>

        <div className="p-6 space-y-4">
          <div className="flex items-center gap-3">
            <span className="w-9 h-9 shrink-0 rounded-full bg-sky-50 dark:bg-slate-700 text-cyan-600 dark:text-cyan-400 flex items-center justify-center">
              <UserRound className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">{t.nickname}</p>
              <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">{partner.nickname}</p>
            </div>
          </div>

          <div className="flex items-start gap-3">
            <span className="w-9 h-9 shrink-0 rounded-full bg-sky-50 dark:bg-slate-700 text-cyan-600 dark:text-cyan-400 flex items-center justify-center">
              <UserRound className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">{t.bioLabel}</p>
              <p className="text-sm text-slate-700 dark:text-slate-200 break-words">
                {partner.bio?.trim() ? partner.bio : <span className="text-slate-400">{t.profileBioEmpty}</span>}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <span className="w-9 h-9 shrink-0 rounded-full bg-sky-50 dark:bg-slate-700 text-cyan-600 dark:text-cyan-400 flex items-center justify-center">
              <Phone className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">{t.profilePhone}</p>
              {phone ? (
                <p className="text-sm text-slate-700 dark:text-slate-200">{phone}</p>
              ) : (
                <p className="text-sm text-slate-400">{lang === 'ru' ? 'Скрыт' : 'Hidden'}</p>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
