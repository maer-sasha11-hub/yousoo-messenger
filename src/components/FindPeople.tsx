import { useState } from 'react';
import { UserPlus, Search, Loader2, ArrowRight, Radio, Check } from 'lucide-react';
import { supabase, dict, PROFILE_COLUMNS, type Language, type Profile, type Channel } from '@/lib/supabase';
import Avatar from '@/components/Avatar';

interface Props {
  lang: Language;
  myId: string;
  onOpenChat: (partner: Profile) => void;
  onOpenChannel: (channel: Channel) => void;
}

export default function FindPeople({ lang, myId, onOpenChat, onOpenChannel }: Props) {
  const t = dict[lang];
  const [mode, setMode] = useState<null | 'phone' | 'email'>(null);
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Profile | null>(null);
  const [channelResult, setChannelResult] = useState<Channel | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [subscribed, setSubscribed] = useState(false);

  const search = async () => {
    const q = query.trim();
    if (!q) return;
    setBusy(true);
    setResult(null);
    setChannelResult(null);
    setNotFound(false);
    setSubscribed(false);
    try {
      // channels are matched by name from any search mode
      const { data: ch } = await supabase.from('channels').select('*').ilike('name', q).maybeSingle();
      if (ch) setChannelResult(ch as Channel);

      const col = mode === 'phone' ? 'phone' : 'email';
      if (mode === 'phone') {
        const { data: hit, error: rpcErr } = await supabase.rpc('find_profile_by_phone', { p_phone: q });
        if (rpcErr) throw rpcErr;
        if (hit && hit.length > 0) {
          const full = await supabase.from('profiles').select(PROFILE_COLUMNS).eq('id', hit[0].id).maybeSingle();
          if (full.data) setResult(full.data as Profile);
          else if (!ch) setNotFound(true);
        } else if (!ch) setNotFound(true);
      } else {
        const { data, error } = await supabase.from('profiles').select(PROFILE_COLUMNS).ilike(col, q).maybeSingle();
        if (error) throw error;
        if (data) setResult(data as Profile);
        else if (!ch) setNotFound(true);
      }
    } catch (err) {
      alert(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const bigBtn =
    'flex flex-col items-center justify-center gap-3 rounded-2xl bg-gradient-to-r from-cyan-500 to-sky-500 text-white font-semibold py-10 shadow-lg shadow-cyan-500/25 transition hover:shadow-xl hover:shadow-cyan-500/30 hover:brightness-105 active:scale-[0.98]';

  return (
    <div className="flex-1 flex flex-col overflow-y-auto">
      {mode === null ? (
        <div className="flex-1 flex flex-col items-center justify-center px-6 py-12">
          <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-cyan-500 to-sky-500 flex items-center justify-center shadow-lg shadow-cyan-500/25 mb-6">
            <UserPlus className="w-7 h-7 text-white" />
          </div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white mb-8">{t.searchTitle}</h2>
          <div className="w-full max-w-md grid grid-cols-1 sm:grid-cols-2 gap-4">
            <button
              className={bigBtn}
              onClick={() => {
                setMode('phone');
                setQuery('');
                setNotFound(false);
                setChannelResult(null);
              }}
            >
              <span className="w-12 h-12 rounded-full bg-white/20 flex items-center justify-center">
                <svg className="w-6 h-6" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
                </svg>
              </span>
              {t.findByPhone}
            </button>
            <button
              className={bigBtn}
              onClick={() => {
                setMode('email');
                setQuery('');
                setNotFound(false);
                setChannelResult(null);
              }}
            >
              <span className="w-12 h-12 rounded-full bg-white/20 flex items-center justify-center">
                <svg className="w-6 h-6" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                </svg>
              </span>
              {t.findByEmail}
            </button>
          </div>
        </div>
      ) : (
        <div className="max-w-md w-full mx-auto px-6 py-12">
          <button
            onClick={() => {
              setMode(null);
              setResult(null);
              setQuery('');
              setNotFound(false);
              setChannelResult(null);
            }}
            className="text-sm font-semibold text-cyan-600 dark:text-cyan-400 hover:underline mb-6"
          >
            ← {lang === 'ru' ? 'Назад' : 'Back'}
          </button>
          <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">
            {mode === 'phone' ? t.enterPhone : t.enterEmail}
          </label>
          <div className="flex gap-2 mb-6">
            <input
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && search()}
              placeholder={mode === 'phone' ? '+7 900 000-00-00' : 'user@example.com'}
              className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-4 py-2.5 text-sm text-slate-900 dark:text-slate-100 placeholder-slate-400 outline-none focus:border-cyan-500 focus:ring-2 focus:ring-cyan-500/20"
            />
            <button
              onClick={search}
              disabled={busy || !query.trim()}
              className="px-4 rounded-xl bg-gradient-to-r from-cyan-500 to-sky-500 text-white shadow-md shadow-cyan-500/25 hover:shadow-lg transition disabled:opacity-60 flex items-center"
            >
              {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
            </button>
          </div>

          {notFound && (
            <div className="rounded-xl bg-sky-50 dark:bg-slate-800 border border-sky-100 dark:border-slate-700 px-4 py-3 text-sm text-slate-500 dark:text-slate-400">
              {t.notFound}
            </div>
          )}

          {channelResult && (
            <div className="w-full flex items-center gap-3 rounded-2xl border border-cyan-200 dark:border-cyan-800 bg-cyan-50/60 dark:bg-cyan-900/20 p-4 shadow-sm mb-3">
              <span className="w-11 h-11 rounded-full bg-gradient-to-br from-cyan-500 to-sky-500 flex items-center justify-center text-white shrink-0 overflow-hidden">
                {channelResult.avatar_url ? (
                  <img src={channelResult.avatar_url} alt={channelResult.name} className="w-full h-full object-cover" />
                ) : (
                  <Radio className="w-5 h-5" />
                )}
              </span>
              <div className="flex-1 min-w-0">
                <p className="font-semibold text-slate-900 dark:text-white truncate">{channelResult.name}</p>
                <p className="text-xs text-slate-400 truncate">{t.findChannel}</p>
              </div>
              {channelResult.creator_id === myId ? (
                <button onClick={() => onOpenChannel(channelResult)} className="shrink-0 rounded-xl bg-gradient-to-r from-cyan-500 to-sky-500 px-3.5 py-2 text-xs font-semibold text-white shadow hover:brightness-105 transition">
                  {t.openChannel}
                </button>
              ) : subscribed ? (
                <button onClick={() => onOpenChannel(channelResult)} className="shrink-0 rounded-xl bg-cyan-100 dark:bg-cyan-900/40 border border-cyan-300 dark:border-cyan-700 px-3.5 py-2 text-xs font-semibold text-cyan-700 dark:text-cyan-300 transition flex items-center gap-1.5">
                  <Check className="w-3.5 h-3.5" />
                  {t.subscribed}
                </button>
              ) : (
                <button
                  onClick={async () => {
                    const { error } = await supabase.from('channel_subscribers').insert({ channel_id: channelResult.id, user_id: myId });
                    if (error) {
                      alert(error.message);
                      return;
                    }
                    setSubscribed(true);
                  }}
                  className="shrink-0 rounded-xl bg-gradient-to-r from-cyan-500 to-sky-500 px-3.5 py-2 text-xs font-semibold text-white shadow hover:brightness-105 transition"
                >
                  {t.subscribe}
                </button>
              )}
            </div>
          )}

          {result && (
            <button
              onClick={() => onOpenChat(result)}
              className="w-full flex items-center gap-3 rounded-2xl border border-slate-100 dark:border-slate-700 bg-white dark:bg-slate-800 p-4 text-left shadow-sm hover:shadow-md hover:border-cyan-200 dark:hover:border-cyan-800 transition group"
            >
              <Avatar profile={result} />
              <div className="flex-1 min-w-0">
                <p className="font-semibold text-slate-900 dark:text-white truncate">{result.nickname}</p>
                <p className="text-xs text-slate-400 truncate">
                  {mode === 'phone' ? query.trim() : result.email}
                </p>
              </div>
              <ArrowRight className="w-4 h-4 text-slate-300 group-hover:text-cyan-500 transition" />
            </button>
          )}
        </div>
      )}
    </div>
  );
}
