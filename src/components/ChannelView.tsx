import { useState, useEffect, useCallback, useRef } from 'react';
import { ArrowLeft, Radio, Send, Loader2, X, Pencil, Trash2 } from 'lucide-react';
import {
  supabase,
  dict,
  QUICK_REACTIONS,
  formatDuration,
  type Language,
  type Channel,
  type ChannelPost,
  type ChannelReaction,
  type Profile,
} from '@/lib/supabase';
import Avatar from '@/components/Avatar';
import MarqueeTitle from '@/components/MarqueeTitle';

interface Props {
  channel: Channel;
  myId: string;
  lang: Language;
  onBack: () => void;
  onOpenCard?: () => void;
  onChanged?: () => void;
}

export default function ChannelView({ channel, myId, lang, onBack, onOpenCard, onChanged }: Props) {
  const t = dict[lang];
  const isCreator = channel.creator_id === myId;
  const [posts, setPosts] = useState<ChannelPost[]>([]);
  const [reactions, setReactions] = useState<ChannelReaction[]>([]);
  const [creator, setCreator] = useState<Profile | null>(null);
  const [text, setText] = useState('');
  const [publishing, setPublishing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [lightbox, setLightbox] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editText, setEditText] = useState('');
  const bottomRef = useRef<HTMLDivElement>(null);

  const loadReactions = useCallback(async () => {
    const { data } = await supabase.from('channel_reactions').select('*');
    setReactions((data ?? []) as ChannelReaction[]);
  }, []);

  useEffect(() => {
    let cancelled = false;

    const run = async () => {
      const { data: postsData } = await supabase
        .from('channel_posts')
        .select('*')
        .eq('channel_id', channel.id)
        .order('created_at', { ascending: true });
      if (!cancelled) setPosts((postsData ?? []) as ChannelPost[]);

      const { data: cr } = await supabase.from('profiles').select('*').eq('id', channel.creator_id).maybeSingle();
      if (!cancelled) setCreator(cr as Profile | null);

      await loadReactions();
      if (!cancelled) setLoading(false);
    };
    run();

    const pChannel = supabase
      .channel(`channel-${channel.id}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'channel_posts' },
        (payload) => {
          const post = payload.new as ChannelPost;
          if (post.channel_id === channel.id) {
            setPosts((prev) => [...prev.filter((p) => p.id !== post.id), post]);
          }
        }
      )
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'channel_posts' },
        (payload) => {
          const post = payload.new as ChannelPost;
          setPosts((prev) => prev.map((p) => (p.id === post.id ? post : p)));
        }
      )
      .on('postgres_changes', { event: '*', schema: 'public', table: 'channel_reactions' }, () => {
        loadReactions();
      })
      .on(
        'postgres_changes',
        { event: 'DELETE', schema: 'public', table: 'channel_posts' },
        (payload) => {
          const old = payload.old as { id: string };
          setPosts((prev) => prev.filter((p) => p.id !== old.id));
        }
      )
      .subscribe();

    return () => {
      cancelled = true;
      supabase.removeChannel(pChannel);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [channel.id]);

  // newest posts are at the bottom — keep the feed scrolled down
  useEffect(() => {
    if (loading) return;
    requestAnimationFrame(() => bottomRef.current?.scrollIntoView());
  }, [loading, posts.length]);

  const publish = async (e: React.FormEvent) => {
    e.preventDefault();
    const body = text.trim();
    if (!body || !isCreator || publishing) return;
    setPublishing(true);
    try {
      const { data, error } = await supabase
        .from('channel_posts')
        .insert({ channel_id: channel.id, body })
        .select()
        .single();
      if (error) throw error;
      setPosts((prev) => [...prev.filter((p) => p.id !== (data as ChannelPost).id), data as ChannelPost]);
      setText('');
    } catch (err) {
      alert(err instanceof Error ? err.message : String(err));
    } finally {
      setPublishing(false);
    }
  };

  const deletePost = async (postId: string) => {
    const { error } = await supabase.from('channel_posts').delete().eq('id', postId);
    if (error) {
      alert(error.message);
      return;
    }
    setPosts((prev) => prev.filter((p) => p.id !== postId));
  };

  const saveEdit = async () => {
    if (!editingId) return;
    const body = editText.trim();
    if (!body) return;
    const { data, error } = await supabase
      .from('channel_posts')
      .update({ body, edited: true })
      .eq('id', editingId)
      .select()
      .single();
    if (error) {
      alert(error.message);
      return;
    }
    setPosts((prev) => prev.map((p) => (p.id === editingId ? (data as ChannelPost) : p)));
    setEditingId(null);
    setEditText('');
  };

  const toggleReaction = async (postId: string, emoji: string) => {
    const existing = reactions.find((r) => r.post_id === postId && r.user_id === myId && r.emoji === emoji);
    if (existing) {
      setReactions((prev) => prev.filter((r) => r.id !== existing.id));
      await supabase.from('channel_reactions').delete().eq('id', existing.id);
    } else {
      const { data, error } = await supabase
        .from('channel_reactions')
        .insert({ post_id: postId, user_id: myId, emoji })
        .select()
        .single();
      if (!error && data) setReactions((prev) => [...prev, data as ChannelReaction]);
    }
  };

  return (
    <div className="flex-1 flex flex-col h-full min-h-0">
      <div className="flex items-center gap-3 px-4 py-3 bg-white/80 dark:bg-slate-800/80 backdrop-blur border-b border-slate-100 dark:border-slate-700">
        <button
          onClick={onBack}
          className="p-2 -ml-1 rounded-xl text-slate-500 hover:text-cyan-600 hover:bg-sky-50 dark:hover:bg-slate-700 dark:text-slate-300 transition lg:hidden"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>
        <button
          onClick={() => onOpenCard?.()}
          className="w-10 h-10 rounded-full bg-gradient-to-br from-cyan-500 to-sky-500 flex items-center justify-center text-white shrink-0 overflow-hidden"
        >
          {channel.avatar_url ? (
            <img src={channel.avatar_url} alt={channel.name} className="w-full h-full object-cover" />
          ) : (
            <Radio className="w-5 h-5" />
          )}
        </button>
        <div className="min-w-0 flex-1 cursor-pointer" onClick={() => onOpenCard?.()}>
          <MarqueeTitle text={channel.name} className="text-sm sm:text-base font-semibold text-slate-900 dark:text-white" />
          <p className="text-xs text-slate-400 truncate">
            {isCreator ? (lang === 'ru' ? 'Ваш канал' : 'Your channel') : t.onlyCreator}
          </p>
        </div>
        <button onClick={onBack} className="hidden lg:block text-sm font-semibold text-cyan-600 dark:text-cyan-400 hover:underline">
          ← {t.back}
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-3 bg-gradient-to-b from-sky-50/60 to-white dark:from-slate-900/40 dark:to-slate-900">
        {loading && (
          <div className="flex justify-center py-8">
            <Loader2 className="w-6 h-6 animate-spin text-cyan-500" />
          </div>
        )}
        {!loading && posts.length === 0 && (
          <p className="text-sm text-slate-400 text-center py-12">
            {lang === 'ru' ? 'Постов пока нет' : 'No posts yet'}
          </p>
        )}
        {posts.map((p) => {
          const grouped = new Map<string, { count: number; mine: boolean }>();
          reactions
            .filter((r) => r.post_id === p.id)
            .forEach((r) => {
              const cur = grouped.get(r.emoji) ?? { count: 0, mine: false };
              cur.count += 1;
              if (r.user_id === myId) cur.mine = true;
              grouped.set(r.emoji, cur);
            });
          return (
            <div
              key={p.id}
              className="rounded-2xl bg-white dark:bg-slate-800 border border-slate-100 dark:border-slate-700 p-4 shadow-sm"
            >
              <div className="flex items-center gap-2.5 mb-3">
                <Avatar profile={creator} size="sm" />
                <div>
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">{creator?.nickname ?? '—'}</p>
                  <p className="text-[11px] text-slate-400">
                    {new Date(p.created_at).toLocaleString(lang === 'ru' ? 'ru-RU' : 'en-US', {
                      day: 'numeric',
                      month: 'short',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </p>
                </div>
                {isCreator && (
                  <>
                    <button
                      onClick={() => {
                        setEditingId(p.id);
                        setEditText(p.body ?? '');
                      }}
                      title={t.editMsg}
                      className="ml-auto p-2 rounded-lg text-slate-400 hover:text-cyan-600 hover:bg-cyan-50 dark:hover:bg-slate-700 transition"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => deletePost(p.id)}
                      title={t.deletePost}
                      className="p-2 rounded-lg text-slate-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-slate-700 transition"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </>
                )}
              </div>

              {p.attachment_type === 'image' && p.attachment_url && (
                <img
                  src={p.attachment_url}
                  alt={t.photo}
                  onClick={() => setLightbox(p.attachment_url!)}
                  className="rounded-xl max-h-72 w-auto mb-2 cursor-pointer hover:opacity-95 transition"
                />
              )}
              {p.attachment_type === 'audio' && p.attachment_url && (
                <audio controls src={p.attachment_url} className="mb-2 w-full max-w-xs" />
              )}

              {editingId === p.id ? (
                <div className="mt-1 space-y-2">
                  <textarea
                    value={editText}
                    onChange={(e) => setEditText(e.target.value)}
                    rows={3}
                    className="w-full rounded-xl border border-cyan-300 dark:border-cyan-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 outline-none focus:ring-2 focus:ring-cyan-500/20"
                  />
                  <div className="flex gap-2">
                    <button
                      onClick={saveEdit}
                      className="rounded-lg bg-cyan-500 px-3 py-1.5 text-xs font-semibold text-white hover:bg-cyan-600 transition"
                    >
                      {t.save}
                    </button>
                    <button
                      onClick={() => setEditingId(null)}
                      className="rounded-lg border border-slate-200 dark:border-slate-600 px-3 py-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 transition"
                    >
                      {t.cancel}
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  {p.body && (
                    <p className="text-sm text-slate-800 dark:text-slate-100 whitespace-pre-wrap break-words">
                      {p.body}
                      {p.edited && <span className="ml-1.5 text-[10px] italic text-slate-400">{t.edited}</span>}
                    </p>
                  )}
                </>
              )}

              <div className="flex items-center gap-1.5 mt-3 flex-wrap">
                {QUICK_REACTIONS.map((emoji) => {
                  const info = grouped.get(emoji);
                  return (
                    <button
                      key={emoji}
                      onClick={() => toggleReaction(p.id, emoji)}
                      className={`flex items-center gap-1 px-2 py-1 rounded-full text-xs border transition hover:scale-105 ${
                        info?.mine
                          ? 'bg-cyan-50 dark:bg-cyan-900/40 border-cyan-300 dark:border-cyan-700'
                          : 'bg-slate-50 dark:bg-slate-700 border-slate-200 dark:border-slate-600'
                      }`}
                    >
                      <span>{emoji}</span>
                      {info && <span className="font-semibold text-slate-500 dark:text-slate-300">{info.count}</span>}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
        <div ref={bottomRef} />
      </div>

      {isCreator && (
        <form
          onSubmit={publish}
          className="flex items-center gap-2 px-4 py-3 bg-white/90 dark:bg-slate-800/90 backdrop-blur border-t border-slate-100 dark:border-slate-700"
        >
          <input
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={t.postPlaceholder}
            className="flex-1 rounded-xl border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-900 px-4 py-2.5 text-sm text-slate-900 dark:text-slate-100 placeholder-slate-400 outline-none focus:border-cyan-500 focus:ring-2 focus:ring-cyan-500/20"
          />
          <button
            type="submit"
            disabled={!text.trim() || publishing}
            className="w-11 h-11 shrink-0 rounded-xl bg-gradient-to-r from-cyan-500 to-sky-500 text-white flex items-center justify-center shadow-md shadow-cyan-500/25 hover:shadow-lg transition active:scale-95 disabled:opacity-50"
            title={t.publish}
          >
            {publishing ? <Loader2 className="w-5 h-5 animate-spin" /> : <Send className="w-5 h-5" />}
          </button>
        </form>
      )}

      {lightbox && (
        <div className="fixed inset-0 z-50 bg-slate-900/90 flex items-center justify-center p-4" onClick={() => setLightbox(null)}>
          <img src={lightbox} alt={t.photo} className="max-h-full max-w-full rounded-xl shadow-2xl" />
          <button className="absolute top-4 right-4 p-2 rounded-full bg-white/10 text-white hover:bg-white/20">
            <X className="w-6 h-6" />
          </button>
        </div>
      )}
    </div>
  );
}
