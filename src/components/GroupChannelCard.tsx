import { useEffect, useRef, useState } from 'react';
import { X, Camera, Users, UserPlus, UserMinus, Trash2, LogOut, Check, Pencil } from 'lucide-react';
import { supabase, dict, PROFILE_COLUMNS, type Language, type Profile, type Group, type Channel, type GroupMember } from '@/lib/supabase';
import Avatar from '@/components/Avatar';

interface Props {
  kind: 'group' | 'channel';
  item: Group | Channel;
  myId: string;
  lang: Language;
  onClose: () => void;
  onUpdated: (item: Group | Channel) => void;
  onDeleted: () => void;
  onLeft: () => void;
}

type Person = { profile: Profile; userId: string };

export default function GroupChannelCard({ kind, item, myId, lang, onClose, onUpdated, onDeleted, onLeft }: Props) {
  const t = dict[lang];
  const isCreator = item.creator_id === myId;
  const [name, setName] = useState(item.name);
  const [description, setDescription] = useState(('description' in item ? item.description : '') ?? '');
  const [people, setPeople] = useState<Person[]>([]);
  const [query, setQuery] = useState('');
  const [candidates, setCandidates] = useState<Profile[]>([]);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const avatarInput = useRef<HTMLInputElement>(null);

  const groupId = kind === 'group' ? item.id : null;
  const channelId = kind === 'channel' ? item.id : null;

  useEffect(() => {
    const run = async () => {
      if (kind === 'group' && groupId) {
        const { data } = await supabase.from('group_members').select('user_id').eq('group_id', groupId);
        const ids = ((data ?? []) as GroupMember[]).map((m) => m.user_id);
        if (ids.length > 0) {
          const { data: profiles } = await supabase.from('profiles').select(PROFILE_COLUMNS).in('id', ids);
          const map = new Map(((profiles ?? []) as Profile[]).map((p) => [p.id, p]));
          setPeople(ids.map((id) => ({ userId: id, profile: map.get(id) ?? ({ id, nickname: '—' } as Profile) })));
        } else setPeople([]);
      } else if (kind === 'channel' && channelId) {
        const { data } = await supabase.from('channel_subscribers').select('user_id').eq('channel_id', channelId);
        const ids = ((data ?? []) as { user_id: string }[]).map((m) => m.user_id);
        const creator = await supabase.from('profiles').select(PROFILE_COLUMNS).eq('id', item.creator_id).maybeSingle();
        const set = new Set(ids);
        if (creator.data) set.add((creator.data as Profile).id);
        const allIds = Array.from(set);
        const { data: profiles } = await supabase.from('profiles').select(PROFILE_COLUMNS).in('id', allIds);
        const map = new Map(((profiles ?? []) as Profile[]).map((p) => [p.id, p]));
        setPeople(allIds.map((id) => ({ userId: id, profile: map.get(id) ?? ({ id, nickname: '—' } as Profile) })));
      }
    };
    run();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind, groupId, channelId, item.creator_id]);

  // member search by nickname / email / phone
  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) {
      setCandidates([]);
      return;
    }
    const timer = setTimeout(async () => {
      let list: Profile[] = [];
      if (q.includes('@')) {
        const { data } = await supabase.from('profiles').select(PROFILE_COLUMNS).ilike('email', q).limit(5);
        list = (data ?? []) as Profile[];
      } else if (/^\+?[\d\s()-]{6,}$/.test(q)) {
        const { data: hit, error: rpcErr } = await supabase.rpc('find_profile_by_phone', { p_phone: q });
        if (rpcErr) throw rpcErr;
        list = (hit ?? []) as Profile[];
      } else {
        const { data } = await supabase.from('profiles').select(PROFILE_COLUMNS).ilike('nickname', `%${q}%`).limit(5);
        list = (data ?? []) as Profile[];
      }
      const existing = new Set(people.map((p) => p.userId));
      setCandidates(list.filter((p) => !existing.has(p.id)));
    }, 300);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query]);

  const uploadAvatar = async (f: File) => {
    setSaving(true);
    try {
      const ext = (f.name.split('.').pop() || 'png').toLowerCase();
      const path = `${kind}-${item.id}/avatar-${Date.now()}.${ext}`;
      const { error: upErr } = await supabase.storage.from('attachments').upload(path, f, { upsert: true, contentType: f.type || 'image/*' });
      if (upErr) throw upErr;
      const { data: urlData } = supabase.storage.from('attachments').getPublicUrl(path);
      const table = kind === 'group' ? 'groups' : 'channels';
      const { error } = await supabase.from(table).update({ avatar_url: urlData.publicUrl }).eq('id', item.id);
      if (error) throw error;
      onUpdated({ ...item, avatar_url: urlData.publicUrl } as Group | Channel);
    } catch (err) {
      alert((err as { message?: string })?.message ?? String(err));
    } finally {
      setSaving(false);
    }
  };

  const saveInfo = async () => {
    if (!name.trim()) return;
    setSaving(true);
    try {
      const table = kind === 'group' ? 'groups' : 'channels';
      const patch: Record<string, string | null> = { name: name.trim(), description: description.trim() || null };
      const { error } = await supabase.from(table).update(patch).eq('id', item.id);
      if (error) throw error;
      onUpdated({ ...item, ...patch } as Group | Channel);
      setEditing(false);
    } catch (err) {
      alert((err as { message?: string })?.message ?? String(err));
    } finally {
      setSaving(false);
    }
  };

  const addMember = async (p: Profile) => {
    if (kind === 'group' && groupId) {
      const { error } = await supabase.from('group_members').insert({ group_id: groupId, user_id: p.id });
      if (error) {
        alert(error.message);
        return;
      }
    } else if (channelId) {
      const { error } = await supabase.from('channel_subscribers').insert({ channel_id: channelId, user_id: p.id });
      if (error) {
        alert(error.message);
        return;
      }
    }
    setPeople((prev) => (prev.some((x) => x.userId === p.id) ? prev : [...prev, { userId: p.id, profile: p }]));
    setCandidates((prev) => prev.filter((c) => c.id !== p.id));
    setQuery('');
  };

  const removePerson = async (userId: string) => {
    if (kind === 'group' && groupId) {
      const { error } = await supabase.from('group_members').delete().eq('group_id', groupId).eq('user_id', userId);
      if (error) {
        alert(error.message);
        return;
      }
    } else if (channelId) {
      const { error } = await supabase.from('channel_subscribers').delete().eq('channel_id', channelId).eq('user_id', userId);
      if (error) {
        alert(error.message);
        return;
      }
    }
    setPeople((prev) => prev.filter((p) => p.userId !== userId));
  };

  const removeSelf = async () => {
    if (kind === 'group' && groupId) {
      const { error } = await supabase.from('group_members').delete().eq('group_id', groupId).eq('user_id', myId);
      if (error) {
        alert(error.message);
        return;
      }
    } else if (channelId) {
      const { error } = await supabase.from('channel_subscribers').delete().eq('channel_id', channelId).eq('user_id', myId);
      if (error) {
        alert(error.message);
        return;
      }
    }
    onLeft();
  };

  const deleteItem = async () => {
    if (kind === 'group') {
      const { error } = await supabase.from('groups').delete().eq('id', item.id);
      if (error) {
        alert(error.message);
        return;
      }
    } else {
      const { error } = await supabase.from('channels').delete().eq('id', item.id);
      if (error) {
        alert(error.message);
        return;
      }
    }
    onDeleted();
  };

  const title = kind === 'group' ? t.groupInfo : t.about;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-sm p-4" onClick={onClose}>
      <div
        className="w-full max-w-sm bg-white dark:bg-slate-800 rounded-2xl shadow-2xl dark:shadow-lg dark:shadow-black/50 dark:border dark:border-slate-700/80 max-h-[85dvh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* header */}
        <div className="relative flex flex-col items-center pt-7 pb-5 bg-gradient-to-b from-cyan-50 to-white dark:from-cyan-950/60 dark:to-slate-800 rounded-t-2xl">
          <button onClick={onClose} className="absolute top-3 right-3 p-2 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-700">
            <X className="w-5 h-5" />
          </button>
          <div className="relative">
            {item.avatar_url ? (
              <img src={item.avatar_url} alt={item.name} className="w-20 h-20 rounded-full object-cover shadow-md" />
            ) : (
              <span className="w-20 h-20 rounded-full bg-gradient-to-br from-cyan-500 to-sky-500 flex items-center justify-center text-white shadow-md">
                {kind === 'group' ? <Users className="w-9 h-9" /> : <Camera className="w-9 h-9" />}
              </span>
            )}
            {isCreator && (
              <button
                onClick={() => avatarInput.current?.click()}
                title={kind === 'group' ? t.groupAvatar : t.channelAvatar}
                className="absolute -bottom-1 -right-1 w-8 h-8 rounded-full bg-cyan-500 text-white flex items-center justify-center shadow-md hover:bg-cyan-600 transition"
              >
                {saving ? <Pencil className="w-3.5 h-3.5" /> : <Camera className="w-4 h-4" />}
              </button>
            )}
            <input
              ref={avatarInput}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) uploadAvatar(f);
                e.target.value = '';
              }}
            />
          </div>
          {editing ? (
            <div className="mt-3 w-full px-6 space-y-2">
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full rounded-xl border border-cyan-300 dark:border-cyan-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm font-semibold text-slate-900 dark:text-slate-100 outline-none focus:ring-2 focus:ring-cyan-500/20"
              />
              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                rows={2}
                placeholder={kind === 'group' ? t.groupInfo : t.channelDesc}
                className="w-full rounded-xl border border-cyan-300 dark:border-cyan-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder-slate-400 outline-none focus:ring-2 focus:ring-cyan-500/20"
              />
              <div className="flex gap-2 justify-center">
                <button
                  onClick={saveInfo}
                  disabled={saving || !name.trim()}
                  className="flex items-center gap-1.5 rounded-lg bg-cyan-500 px-3 py-1.5 text-xs font-semibold text-white hover:bg-cyan-600 transition disabled:opacity-50"
                >
                  <Check className="w-3.5 h-3.5" />
                  {t.save}
                </button>
                <button
                  onClick={() => {
                    setEditing(false);
                    setName(item.name);
                    setDescription(('description' in item ? item.description : '') ?? '');
                  }}
                  className="rounded-lg border border-slate-200 dark:border-slate-600 px-3 py-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 transition"
                >
                  {t.cancel}
                </button>
              </div>
            </div>
          ) : (
            <div className="mt-3 text-center px-6">
              <p className="text-lg font-bold text-slate-900 dark:text-white break-words">{item.name}</p>
              {(('description' in item ? item.description : '') ?? '').trim() && (
                <p className="mt-1 text-sm text-slate-600 dark:text-slate-300 break-words">{('description' in item ? item.description : '') ?? ''}</p>
              )}
              <p className="mt-1 text-[11px] font-semibold uppercase tracking-wide text-cyan-600 dark:text-cyan-400">
                {kind === 'group' ? t.groupBadge : t.channelBadge}
              </p>
            </div>
          )}
          {isCreator && !editing && (
            <button
              onClick={() => setEditing(true)}
              className="mt-2 flex items-center gap-1.5 rounded-lg border border-cyan-200 dark:border-cyan-800 px-3 py-1.5 text-xs font-semibold text-cyan-700 dark:text-cyan-300 hover:bg-cyan-50 dark:hover:bg-cyan-900/40 transition"
            >
              <Pencil className="w-3.5 h-3.5" />
              {t.editProfile}
            </button>
          )}
        </div>

        {/* members */}
        <div className="px-5 pb-5">
          <div className="flex items-center justify-between mb-2">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
              {t.members} · {people.length}
            </p>
          </div>
          <div className="flex flex-col gap-0.5 max-h-56 overflow-y-auto mb-2">
            {people.map((p) => (
              <div key={p.userId} className="flex items-center gap-2 rounded-xl px-2 py-1.5 hover:bg-sky-50 dark:hover:bg-slate-700 transition">
                <Avatar profile={p.profile} size="xs" />
                <span className="flex-1 min-w-0 text-sm text-slate-800 dark:text-slate-100 truncate">
                  {p.profile.nickname ?? '—'}
                  {p.userId === myId ? (lang === 'ru' ? ' (вы)' : ' (you)') : ''}
                  {p.userId === item.creator_id ? (lang === 'ru' ? ' · владелец' : ' · owner') : ''}
                </span>
                {isCreator && p.userId !== myId && (
                  <button
                    onClick={() => removePerson(p.userId)}
                    title={t.removeMember}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-slate-600 transition"
                  >
                    <UserMinus className="w-4 h-4" />
                  </button>
                )}
              </div>
            ))}
          </div>

          {isCreator && (
            <div className="rounded-xl bg-sky-50 dark:bg-slate-900/60 p-2.5">
              <div className="flex items-center gap-2 mb-1.5">
                <UserPlus className="w-4 h-4 text-cyan-600 dark:text-cyan-400 shrink-0" />
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={t.searchMembers}
                  className="flex-1 min-w-0 bg-transparent text-sm text-slate-800 dark:text-slate-100 placeholder-slate-400 outline-none"
                />
              </div>
              {candidates.map((p) => (
                <button
                  key={p.id}
                  onClick={() => addMember(p)}
                  className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-sm text-slate-800 dark:text-slate-100 hover:bg-white dark:hover:bg-slate-700 transition text-left"
                >
                  <Avatar profile={p} size="xs" />
                  <span className="truncate">{p.nickname}</span>
                  <UserPlus className="ml-auto w-4 h-4 text-cyan-600 dark:text-cyan-400" />
                </button>
              ))}
              {query.trim().length >= 2 && candidates.length === 0 && <p className="text-xs text-slate-400 px-2 py-1">{t.notFound}</p>}
            </div>
          )}

          <div className="mt-4 flex flex-col gap-2">
            {isCreator ? (
              <button
                onClick={() => {
                  if (confirm(t.deleteConfirm)) deleteItem();
                }}
                className="w-full flex items-center justify-center gap-2 rounded-xl border border-red-200 dark:border-red-900/50 bg-red-50 dark:bg-red-900/20 py-2.5 px-2.5 text-xs sm:text-sm font-semibold text-red-600 dark:text-red-400 hover:bg-red-100 dark:hover:bg-red-900/40 transition"
              >
                <Trash2 className="w-4 h-4" />
                {kind === 'group' ? t.deleteGroup : t.deleteChannel}
              </button>
            ) : (
              <button
                onClick={() => {
                  if (confirm(t.deleteConfirm)) removeSelf();
                }}
                className="w-full flex items-center justify-center gap-2 rounded-xl border border-red-200 dark:border-red-900/50 bg-red-50 dark:bg-red-900/20 py-2.5 px-2.5 text-xs sm:text-sm font-semibold text-red-600 dark:text-red-400 hover:bg-red-100 dark:hover:bg-red-900/40 transition"
              >
                <LogOut className="w-4 h-4" />
                {kind === 'group' ? t.leaveGroup : t.unsubscribeChannel}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
