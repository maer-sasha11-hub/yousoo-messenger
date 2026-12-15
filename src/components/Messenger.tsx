import { useState, useEffect, useMemo, useCallback } from 'react';
import {
  Search,
  MoreVertical,
  UserPlus,
  Trash2,
  Loader2,
  Check,
  X,
  Menu,
  Radio,
  Plus,
  Bookmark,
  Users,
  Info,
} from 'lucide-react';
import {
  supabase,
  dict,
  DEVELOPER_EMAIL,
  playNotificationSound,
  PROFILE_COLUMNS,
  type Language,
  type Profile,
  type Message,
  type Channel,
  type Group,
  type ChatBackground,
} from '@/lib/supabase';
import Avatar from '@/components/Avatar';
import SidebarSettings from '@/components/SidebarSettings';
import ProfileEditor from '@/components/ProfileEditor';
import ProfileCard from '@/components/ProfileCard';
import FindPeople from '@/components/FindPeople';
import ChatWindow from '@/components/ChatWindow';
import GroupWindow from '@/components/GroupWindow';
import ChannelView from '@/components/ChannelView';
import GroupChannelCard from '@/components/GroupChannelCard';

interface Props {
  myId: string;
  myProfile: Profile;
  lang: Language;
  theme: string;
  chatBackground: ChatBackground;
  onBackgroundChange: (b: ChatBackground) => void;
  onThemeChange: (t: 'light' | 'dark') => void;
  onLangChange: (l: Language) => void;
  onLogout: () => void;
}

interface ChatEntry {
  partner: Profile;
  lastMessage: Message;
  unread: number;
}

export default function Messenger({
  myId,
  myProfile,
  lang,
  theme,
  chatBackground,
  onBackgroundChange,
  onThemeChange,
  onLangChange,
  onLogout,
}: Props) {
  const t = dict[lang];
  const [profile, setProfile] = useState<Profile>(myProfile);
  const [chats, setChats] = useState<ChatEntry[]>([]);
  const [myChannels, setMyChannels] = useState<Channel[]>([]);
  const [channelPreviews, setChannelPreviews] = useState<Record<string, string>>({});
  const [myGroups, setMyGroups] = useState<Group[]>([]);
  const [activeGroup, setActiveGroup] = useState<Group | null>(null);
  const [showProfileCard, setShowProfileCard] = useState(false);
  const [activePartner, setActivePartner] = useState<Profile | null>(null);
  const [activeChannel, setActiveChannel] = useState<Channel | null>(null);
  const [inFavorites, setInFavorites] = useState(false);
  const [filter, setFilter] = useState('');
  const [filterFocused, setFilterFocused] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [selectMode, setSelectMode] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [showEditor, setShowEditor] = useState(false);
  const [showFind, setShowFind] = useState(false);
  const [creatingChannel, setCreatingChannel] = useState(false);
  const [channelName, setChannelName] = useState('');
  const [channelDesc, setChannelDesc] = useState('');
  const [creatingGroup, setCreatingGroup] = useState(false);
  const [groupName, setGroupName] = useState('');
  const [groupMemberIds, setGroupMemberIds] = useState<Set<string>>(new Set());
  const [groupQuery, setGroupQuery] = useState('');
  const [groupCandidates, setGroupCandidates] = useState<Profile[]>([]);
  const [showAbout, setShowAbout] = useState(false);
  const [cardKind, setCardKind] = useState<'group' | 'channel' | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [loading, setLoading] = useState(true);

  const isDeveloper = profile.email.toLowerCase() === DEVELOPER_EMAIL.toLowerCase();

  const refreshChats = useCallback(async () => {
    const { data, error } = await supabase
      .from('messages')
      .select('*')
      .or(`sender_id.eq.${myId},receiver_id.eq.${myId}`)
      .is('group_id', null)
      .order('created_at', { ascending: false });
    if (error) {
      setLoading(false);
      return;
    }
    const msgs = (data ?? []) as Message[];
    const partnerIds = new Set<string>();
    msgs.forEach((m) => {
      const pid = m.sender_id === myId ? m.receiver_id : m.sender_id;
      if (pid !== myId) partnerIds.add(pid);
    });
    const byId = new Map<string, Profile>();
    if (partnerIds.size > 0) {
      const { data: profiles, error: pErr } = await supabase
        .from('profiles')
        .select('*')
        .in('id', Array.from(partnerIds));
      if (!pErr) ((profiles ?? []) as Profile[]).forEach((p) => byId.set(p.id, p));
    }
    const lastByPartner = new Map<string, Message>();
    const unreadByPartner = new Map<string, number>();
    msgs.forEach((m) => {
      const pid = m.sender_id === myId ? m.receiver_id : m.sender_id;
      if (pid === myId) return;
      if (!lastByPartner.has(pid)) lastByPartner.set(pid, m);
      if (m.sender_id !== myId && !m.read_at) {
        unreadByPartner.set(pid, (unreadByPartner.get(pid) ?? 0) + 1);
      }
    });
    const entries: ChatEntry[] = [];
    lastByPartner.forEach((msg, pid) => {
      const p = byId.get(pid);
      if (p) entries.push({ partner: p, lastMessage: msg, unread: unreadByPartner.get(pid) ?? 0 });
    });
    entries.sort((a, b) => +new Date(b.lastMessage.created_at) - +new Date(a.lastMessage.created_at));
    setChats(entries);
    setLoading(false);
  }, [myId]);

  const loadMyChannels = useCallback(async () => {
    const { data: subs } = await supabase.from('channel_subscribers').select('channel_id').eq('user_id', myId);
    const subIds = ((subs ?? []) as { channel_id: string }[]).map((s) => s.channel_id);
    let query = supabase.from('channels').select('*').eq('creator_id', myId);
    if (subIds.length > 0) query = query.or(`id.in.(${subIds.join(',')})`);
    const { data } = await query.order('created_at', { ascending: true });
    const all = (data ?? []) as Channel[];
    setMyChannels(all);
    // last post per channel for preview
    if (all.length > 0) {
      const { data: posts } = await supabase
        .from('channel_posts')
        .select('channel_id, body, attachment_type, created_at')
        .in('channel_id', all.map((c) => c.id))
        .order('created_at', { ascending: false });
      const preview: Record<string, string> = {};
      ((posts ?? []) as { channel_id: string; body: string | null; attachment_type: string | null }[]).forEach((p) => {
        if (!preview[p.channel_id]) {
          preview[p.channel_id] =
            p.body || (p.attachment_type === 'image' ? '📷' : p.attachment_type === 'video' ? '🎥' : '🎤');
        }
      });
      setChannelPreviews(preview);
    }
  }, [myId]);

  const loadMyGroups = useCallback(async () => {
    const { data: mem } = await supabase.from('group_members').select('group_id').eq('user_id', myId);
    const memIds = ((mem ?? []) as { group_id: string }[]).map((s) => s.group_id);
    let query = supabase.from('groups').select('*').eq('creator_id', myId);
    if (memIds.length > 0) query = query.or(`id.in.(${memIds.join(',')})`);
    const { data } = await query.order('created_at', { ascending: true });
    setMyGroups((data ?? []) as Group[]);
  }, [myId]);

  useEffect(() => {
    setLoading(true);
    Promise.all([refreshChats(), loadMyChannels(), loadMyGroups()]);
    const t1 = setInterval(refreshChats, 5000);

    const channel = supabase
      .channel('chat-list')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, (payload) => {
        const msg = payload.new as Message;
        if (msg.receiver_id === myId && !msg.group_id) playNotificationSound();
        refreshChats();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'messages' }, () => refreshChats())
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'channel_posts' }, () => loadMyChannels())
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'channel_posts' }, () => loadMyChannels())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'groups' }, () => loadMyGroups())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'group_members' }, () => loadMyGroups())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'channel_subscribers' }, () => loadMyChannels())
      .subscribe();

    return () => {
      clearInterval(t1);
      supabase.removeChannel(channel);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [myId]);

  const openChatWith = (partner: Profile) => {
    setShowFind(false);
    setDrawerOpen(false);
    setActiveChannel(null);
    setActiveGroup(null);
    setInFavorites(false);
    setActivePartner(partner);
    setSelectMode(false);
    setSelected(new Set());
    setMenuOpen(false);
    setChats((prev) => prev.map((c) => (c.partner.id === partner.id ? { ...c, unread: 0 } : c)));
  };

  const openFavorites = () => {
    setShowFind(false);
    setDrawerOpen(false);
    setActiveChannel(null);
    setActiveGroup(null);
    setActivePartner(null);
    setInFavorites(true);
    setMenuOpen(false);
  };

  const openGroup = (g: Group) => {
    setShowFind(false);
    setDrawerOpen(false);
    setActivePartner(null);
    setInFavorites(false);
    setActiveChannel(null);
    setActiveGroup(g);
    setCardKind(null);
    setMenuOpen(false);
  };

  const openChannel = (ch: Channel) => {
    setShowFind(false);
    setDrawerOpen(false);
    setActivePartner(null);
    setInFavorites(false);
    setActiveGroup(null);
    setActiveChannel(ch);
    setCardKind(null);
    setMenuOpen(false);
  };

  const writeDeveloper = async () => {
    setMenuOpen(false);
    if (isDeveloper) {
      openFavorites();
      return;
    }
    const { data, error } = await supabase.from('profiles').select('*').eq('email', DEVELOPER_EMAIL).maybeSingle();
    if (error || !data) {
      alert(
        lang === 'ru'
          ? `Профиль разработчика не найден (${DEVELOPER_EMAIL})`
          : `Developer profile not found (${DEVELOPER_EMAIL})`
      );
      return;
    }
    openChatWith(data as Profile);
  };

  const createChannel = async () => {
    if (!channelName.trim()) return;
    const { data, error } = await supabase
      .from('channels')
      .insert({ name: channelName.trim(), description: channelDesc.trim() || null })
      .select()
      .single();
    if (error) {
      alert(error.message);
      return;
    }
    setCreatingChannel(false);
    setChannelName('');
    setChannelDesc('');
    await loadMyChannels();
    openChannel(data as Channel);
  };

  const createGroup = async () => {
    if (!groupName.trim()) return;
    const { data, error } = await supabase
      .from('groups')
      .insert({ name: groupName.trim(), creator_id: myId })
      .select()
      .single();
    if (error) {
      alert(error.message);
      return;
    }
    const g = data as Group;
    if (groupMemberIds.size > 0) {
      const rows = Array.from(groupMemberIds).map((user_id) => ({ group_id: g.id, user_id }));
      const { error: mErr } = await supabase.from('group_members').insert(rows);
      if (mErr) alert(mErr.message);
    }
    setCreatingGroup(false);
    setGroupName('');
    setGroupMemberIds(new Set());
    setGroupQuery('');
    await loadMyGroups();
    openGroup(g);
  };

  // nickname search for the group-member picker; email search reuses exact match
  useEffect(() => {
    const q = groupQuery.trim();
    if (!creatingGroup || q.length < 2) {
      setGroupCandidates([]);
      return;
    }
    const timer = setTimeout(async () => {
      if (q.includes('@')) {
        const { data } = await supabase.from('profiles').select(PROFILE_COLUMNS).ilike('email', q).limit(5);
        setGroupCandidates(((data ?? []) as Profile[]).filter((p) => p.id !== myId));
      } else {
        const { data } = await supabase.from('profiles').select(PROFILE_COLUMNS).ilike('nickname', `%${q}%`).limit(5);
        setGroupCandidates(((data ?? []) as Profile[]).filter((p) => p.id !== myId));
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [groupQuery, creatingGroup, myId]);

  const filteredGroups = useMemo(() => {
    const q = filter.trim().toLowerCase();
    return q ? myGroups.filter((g) => g.name.toLowerCase().includes(q)) : myGroups;
  }, [myGroups, filter]);

  const deleteSelected = async () => {
    if (selected.size === 0) return;
    setDeleting(true);
    try {
      for (const pid of selected) {
        const { error } = await supabase
          .from('messages')
          .delete()
          .or(`and(sender_id.eq.${myId},receiver_id.eq.${pid}),and(sender_id.eq.${pid},receiver_id.eq.${myId})`);
        if (error) throw error;
      }
      setActivePartner(null);
      setSelected(new Set());
      setSelectMode(false);
      await refreshChats();
    } catch (err) {
      alert(err instanceof Error ? err.message : String(err));
    } finally {
      setDeleting(false);
    }
  };

  const filtered = useMemo(() => {
    const q = filter.trim().toLowerCase();
    const list = chats;
    if (!q) return list;
    return list.filter(
      (c) => c.partner.nickname.toLowerCase().includes(q) || c.partner.email.toLowerCase().includes(q)
    );
  }, [chats, filter]);

  const filteredChannels = useMemo(() => {
    const q = filter.trim().toLowerCase();
    return q ? myChannels.filter((c) => c.name.toLowerCase().includes(q)) : myChannels;
  }, [myChannels, filter]);

  const favoritesUnread = 0;
  const previewOf = (m: Message) => {
    if (m.media_type === 'video') return lang === 'ru' ? '🎥 Видеокружок' : '🎥 Video message';
    if (m.attachment_type === 'image') return lang === 'ru' ? '📷 Фото' : '📷 Photo';
    if (m.attachment_type === 'audio') return lang === 'ru' ? '🎤 Голосовое сообщение' : '🎤 Voice message';
    return m.body;
  };

  const drawer = (
    <>
      {drawerOpen && <div className="fixed inset-0 z-40 bg-slate-900/40 lg:hidden" onClick={() => setDrawerOpen(false)} />}
      <aside
        className={`${drawerOpen ? 'translate-x-0' : '-translate-x-full'} fixed lg:relative z-50 lg:z-0 inset-y-0 left-0 lg:inset-auto w-[85vw] max-w-[320px] lg:w-[280px] lg:max-w-none h-full transition-transform duration-300 ease-out flex flex-col bg-white dark:bg-slate-800 border-r border-slate-100 dark:border-slate-700 lg:translate-x-0`}
      >
        <button
          onClick={() => {
            setShowEditor(true);
            setDrawerOpen(false);
          }}
          className="flex items-center gap-3 px-4 py-4 text-left hover:bg-sky-50 dark:hover:bg-slate-700/60 transition border-b border-slate-100 dark:border-slate-700"
        >
          <Avatar profile={profile} />
          <div className="min-w-0">
            <p className="font-bold text-slate-900 dark:text-white truncate">{profile.nickname}</p>
            <p className="text-[11px] text-slate-400 truncate">{profile.email}</p>
          </div>
        </button>

        <div className="flex-1 overflow-y-auto">
          <SidebarSettings
            profile={profile}
            lang={lang}
            theme={theme as 'light' | 'dark'}
            chatBackground={chatBackground}
            onBackgroundChange={onBackgroundChange}
            onThemeChange={onThemeChange}
            onLangChange={onLangChange}
            onLogout={onLogout}
            onProfileUpdated={setProfile}
          />
        </div>
        <button
          onClick={() => setDrawerOpen(false)}
          className="lg:hidden absolute top-3 right-3 p-2 rounded-xl text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-700"
        >
          <X className="w-5 h-5" />
        </button>
      </aside>
    </>
  );

  return (
    <div className="h-[100dvh] flex overflow-hidden bg-gradient-to-br from-sky-50 via-white to-cyan-50 dark:from-slate-900 dark:via-slate-900 dark:to-slate-800">
      {drawer}

      <main
        className={`${activePartner || activeChannel || activeGroup || inFavorites ? 'flex' : 'flex lg:flex'} flex-1 flex-col min-w-0 h-[100dvh]`}
      >
        {activePartner ? (
          <ChatWindow
            myId={myId}
            partner={activePartner}
            lang={lang}
            chatBackground={chatBackground}
            chats={chats.map((c) => ({ id: c.partner.id, name: c.partner.nickname, isChannel: false }))}
            channels={myChannels.map((c) => ({ id: c.id, name: c.name, isChannel: true }))}
            onForwardTarget={async (targetId, message) => {
              const isCh = myChannels.some((c) => c.id === targetId);
              if (isCh) {
                await supabase.from('channel_posts').insert({
                  channel_id: targetId,
                  body: message.body,
                  attachment_url: message.attachment_url,
                  attachment_type: message.attachment_type,
                });
                await loadMyChannels();
              } else {
                await supabase.from('messages').insert({
                  sender_id: myId,
                  receiver_id: targetId,
                  body: message.body,
                  attachment_url: message.attachment_url,
                  attachment_type: message.attachment_type,
                  forwarded_from: message.forwarded_from ?? profile.nickname,
                });
                refreshChats();
              }
            }}
            onBack={() => setActivePartner(null)}
            onChatsRefresh={refreshChats}
            onOpenProfileCard={() => setShowProfileCard(true)}
          />
        ) : inFavorites ? (
          <ChatWindow
            myId={myId}
            partner={profile}
            selfChat
            lang={lang}
            chatBackground={chatBackground}
            chats={chats.map((c) => ({ id: c.partner.id, name: c.partner.nickname, isChannel: false }))}
            channels={myChannels.map((c) => ({ id: c.id, name: c.name, isChannel: true }))}
            onForwardTarget={async (targetId, message) => {
              const isCh = myChannels.some((c) => c.id === targetId);
              if (isCh) {
                await supabase.from('channel_posts').insert({
                  channel_id: targetId,
                  body: message.body,
                  attachment_url: message.attachment_url,
                  attachment_type: message.attachment_type,
                });
                await loadMyChannels();
              } else {
                await supabase.from('messages').insert({
                  sender_id: myId,
                  receiver_id: targetId,
                  body: message.body,
                  attachment_url: message.attachment_url,
                  attachment_type: message.attachment_type,
                  forwarded_from: message.forwarded_from ?? profile.nickname,
                });
                refreshChats();
              }
            }}
            onBack={() => setInFavorites(false)}
            onChatsRefresh={refreshChats}
            onOpenProfileCard={() => setShowProfileCard(true)}
          />
        ) : activeGroup ? (
          <GroupWindow
            myId={myId}
            group={activeGroup}
            lang={lang}
            chatBackground={chatBackground}
            chats={chats.map((c) => ({ id: c.partner.id, name: c.partner.nickname, isChannel: false }))}
            channels={myChannels.map((c) => ({ id: c.id, name: c.name, isChannel: true }))}
            onForwardTarget={async (targetId, message) => {
              const isCh = myChannels.some((c) => c.id === targetId);
              if (isCh) {
                await supabase.from('channel_posts').insert({
                  channel_id: targetId,
                  body: message.body,
                  attachment_url: message.attachment_url,
                  attachment_type: message.attachment_type,
                });
                await loadMyChannels();
              } else {
                await supabase.from('messages').insert({
                  sender_id: myId,
                  receiver_id: targetId,
                  body: message.body,
                  attachment_url: message.attachment_url,
                  attachment_type: message.attachment_type,
                  forwarded_from: message.forwarded_from ?? activeGroup.name,
                });
                refreshChats();
              }
            }}
            onBack={() => setActiveGroup(null)}
            onChatsRefresh={refreshChats}
            onOpenCard={() => setCardKind('group')}
          />
        ) : activeChannel ? (
          <ChannelView
            channel={activeChannel}
            myId={myId}
            lang={lang}
            onBack={() => setActiveChannel(null)}
            onOpenCard={() => setCardKind('channel')}
            onChanged={loadMyChannels}
          />
        ) : showFind ? (
          <>
            <div className="flex items-center justify-between px-4 py-3 bg-white/80 dark:bg-slate-800/80 backdrop-blur border-b border-slate-100 dark:border-slate-700">
              <button
                onClick={() => setShowFind(false)}
                className="text-sm font-semibold text-cyan-600 dark:text-cyan-400 hover:underline"
              >
                ← {t.back}
              </button>
            </div>
            <FindPeople
              lang={lang}
              myId={myId}
              onOpenChat={openChatWith}
              onOpenChannel={(ch) => {
                setShowFind(false);
                openChannel(ch);
                loadMyChannels();
              }}
            />
          </>
        ) : (
          <>
            {/* Top bar: menu (mobile), search C, find D, kebab E */}
            <div className="flex items-center gap-1.5 sm:gap-2 px-2 sm:px-4 py-3 bg-white/80 dark:bg-slate-800/80 backdrop-blur border-b border-slate-100 dark:border-slate-700 relative">
              <button
                onClick={() => setDrawerOpen(true)}
                className="lg:hidden shrink-0 p-2 rounded-xl bg-sky-50 dark:bg-slate-700 text-cyan-600 dark:text-cyan-400 flex items-center justify-center"
                title={t.yourEmail}
              >
                <Menu className="w-5 h-5" />
              </button>

              <div className="flex-1 min-w-0">
                <label
                  onClick={() => setFilterFocused(true)}
                  className={`flex items-center gap-2 rounded-xl border cursor-text px-2.5 sm:px-4 py-2.5 transition ${
                    filterFocused
                      ? 'border-cyan-500 ring-2 ring-cyan-500/20'
                      : 'border-slate-200 dark:border-slate-600 hover:border-cyan-300'
                  } bg-white dark:bg-slate-900`}
                >
                  <Search className="w-4 h-4 text-slate-400 shrink-0" />
                  <input
                    value={filter}
                    onChange={(e) => setFilter(e.target.value)}
                    onFocus={() => setFilterFocused(true)}
                    onBlur={() => setFilterFocused(false)}
                    placeholder={t.searchPlaceholder}
                    className="w-full min-w-0 px-0 sm:px-1 bg-transparent text-sm text-slate-900 dark:text-slate-100 placeholder-slate-400 outline-none"
                  />
                </label>
              </div>

              <button
                onClick={() => setShowFind(true)}
                title={t.searchTitle}
                className="shrink-0 p-2 rounded-xl bg-sky-50 dark:bg-slate-700 text-cyan-600 dark:text-cyan-400 flex items-center justify-center hover:bg-cyan-50 dark:hover:bg-slate-600 transition"
              >
                <UserPlus className="w-5 h-5" />
              </button>

              <button
                onClick={() => setMenuOpen(!menuOpen)}
                className="shrink-0 p-2 rounded-xl bg-sky-50 dark:bg-slate-700 text-cyan-600 dark:text-cyan-400 flex items-center justify-center hover:bg-cyan-50 dark:hover:bg-slate-600 transition"
              >
                <MoreVertical className="w-5 h-5" />
              </button>

              {menuOpen && (
                <>
                  <div className="fixed inset-0 z-30" onClick={() => setMenuOpen(false)} />
                  <div className="absolute right-3 top-full mt-1 z-40 w-56 rounded-xl bg-white dark:bg-slate-800 shadow-xl dark:shadow-lg dark:shadow-black/50 dark:border dark:border-slate-700/80 p-1.5 flex flex-col gap-1">
                    <button
                      onClick={() => {
                        setMenuOpen(false);
                        setSelectMode(true);
                        setSelected(new Set());
                      }}
                      className="flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-sky-50 dark:hover:bg-slate-700 transition"
                    >
                      <Trash2 className="w-4 h-4 text-cyan-600 dark:text-cyan-400" />
                      {t.deleteChats}
                    </button>
                    <button
                      onClick={writeDeveloper}
                      className="flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-sky-50 dark:hover:bg-slate-700 transition"
                    >
                      <UserPlus className="w-4 h-4 text-cyan-600 dark:text-cyan-400" />
                      {t.writeDeveloper}
                    </button>
                    <button
                      onClick={() => setCreatingChannel(true)}
                      className="flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-sky-50 dark:hover:bg-slate-700 transition"
                    >
                      <Radio className="w-4 h-4 text-cyan-600 dark:text-cyan-400" />
                      {t.createChannel}
                    </button>
                    <button
                      onClick={() => setCreatingGroup(true)}
                      className="flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-sky-50 dark:hover:bg-slate-700 transition"
                    >
                      <Users className="w-4 h-4 text-cyan-600 dark:text-cyan-400" />
                      {t.createGroup}
                    </button>
                    <button
                      onClick={() => setShowAbout(true)}
                      className="flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-sky-50 dark:hover:bg-slate-700 transition"
                    >
                      <Info className="w-4 h-4 text-cyan-600 dark:text-cyan-400" />
                      {t.about}
                    </button>
                  </div>
                </>
              )}
            </div>

            {/* Block F — unified chat list */}
            <div className="flex-1 overflow-y-auto p-3 space-y-2">
              {selectMode && (
                <div className="sticky top-0 z-10 flex items-center gap-2 rounded-xl bg-cyan-50 dark:bg-cyan-900/30 border border-cyan-100 dark:border-cyan-800 px-3 py-2.5 mb-2">
                  <span className="flex-1 text-xs font-semibold text-cyan-700 dark:text-cyan-300">
                    {t.selectChats} ({selected.size})
                  </span>
                  <button
                    onClick={deleteSelected}
                    disabled={deleting || selected.size === 0}
                    className="flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-cyan-500 to-sky-500 px-3 py-1.5 text-xs font-semibold text-white shadow disabled:opacity-50 transition"
                  >
                    {deleting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
                    {t.deleteSelected}
                  </button>
                  <button
                    onClick={() => {
                      setSelectMode(false);
                      setSelected(new Set());
                    }}
                    className="rounded-lg border border-cyan-200 dark:border-cyan-800 px-3 py-1.5 text-xs font-semibold text-cyan-700 dark:text-cyan-300 hover:bg-cyan-100 dark:hover:bg-cyan-900/50 transition"
                  >
                    {t.cancel}
                  </button>
                </div>
              )}

              {/* Favorites — always first */}
              {!filter && (
                <button
                  onClick={() => !selectMode && openFavorites()}
                  className="w-full flex items-center gap-3 rounded-2xl p-3 bg-gradient-to-r from-cyan-50 to-sky-50 dark:from-cyan-900/20 dark:to-slate-800 border border-cyan-100 dark:border-cyan-900 hover:shadow-md transition text-left"
                >
                  <span className="w-9 h-9 shrink-0 rounded-full bg-gradient-to-br from-cyan-500 to-sky-500 flex items-center justify-center text-white shadow-sm">
                    <Bookmark className="w-4 h-4" />
                  </span>
                  <div className="flex-1 min-w-0">
                    <p className="font-semibold text-sm text-slate-900 dark:text-white">{t.favorites}</p>
                    <p className="text-xs text-slate-400 truncate">
                      {lang === 'ru' ? 'Заметки, фото, голосовые — только для вас' : 'Notes, photos, voice — just for you'}
                    </p>
                  </div>
                  {favoritesUnread > 0 && (
                    <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-gradient-to-r from-cyan-500 to-sky-500 text-white text-[10px] font-bold flex items-center justify-center">
                      {favoritesUnread}
                    </span>
                  )}
                </button>
              )}

              {/* Channels inline */}
              {filteredChannels.map((ch) => (
                <button
                  key={ch.id}
                  onClick={() => !selectMode && openChannel(ch)}
                  className="w-full flex items-center gap-3 rounded-2xl p-3 bg-white dark:bg-slate-800 border border-slate-100 dark:border-slate-700 hover:border-cyan-200 dark:hover:bg-slate-800/90 dark:hover:border-cyan-800 hover:shadow-md dark:hover:shadow-lg dark:hover:shadow-black/50 transition text-left"
                >
                  <span className="w-9 h-9 shrink-0 rounded-full bg-gradient-to-br from-cyan-500 to-sky-500 flex items-center justify-center text-white shadow-sm">
                    <Radio className="w-4 h-4" />
                  </span>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5">
                      <p className="font-semibold text-sm text-slate-900 dark:text-white truncate">{ch.name}</p>
                      <span className="shrink-0 text-[9px] font-bold uppercase tracking-wide text-cyan-700 dark:text-cyan-300 bg-cyan-50 dark:bg-cyan-900/40 border border-cyan-200 dark:border-cyan-800 rounded px-1.5 py-0.5">
                        {t.channelBadge}
                      </span>
                    </div>
                    <p className="text-xs text-slate-400 truncate">{channelPreviews[ch.id] || ch.description || '—'}</p>
                  </div>
                </button>
              ))}

              {/* Groups inline */}
              {filteredGroups.map((g) => (
                <button
                  key={g.id}
                  onClick={() => !selectMode && openGroup(g)}
                  className="w-full flex items-center gap-3 rounded-2xl p-3 bg-white dark:bg-slate-800 border border-slate-100 dark:border-slate-700 hover:border-cyan-200 dark:hover:bg-slate-800/90 dark:hover:border-cyan-800 hover:shadow-md dark:hover:shadow-lg dark:hover:shadow-black/50 transition text-left"
                >
                  <span className="w-9 h-9 shrink-0 rounded-full bg-gradient-to-br from-cyan-500 to-sky-500 flex items-center justify-center text-white shadow-sm">
                    <Users className="w-4 h-4" />
                  </span>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5">
                      <p className="font-semibold text-sm text-slate-900 dark:text-white truncate">{g.name}</p>
                      <span className="shrink-0 text-[9px] font-bold uppercase tracking-wide text-cyan-700 dark:text-cyan-300 bg-cyan-50 dark:bg-cyan-900/40 border border-cyan-200 dark:border-cyan-800 rounded px-1.5 py-0.5">
                        {t.groupBadge}
                      </span>
                    </div>
                    <p className="text-xs text-slate-400 truncate">{t.groupInfo}</p>
                  </div>
                </button>
              ))}

              {loading && (
                <div className="flex justify-center py-12">
                  <Loader2 className="w-6 h-6 animate-spin text-cyan-500" />
                </div>
              )}

              {!loading && filtered.length === 0 && (
                <div className="flex flex-col items-center justify-center py-16 px-6 text-center">
                  <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-cyan-500 to-sky-500 flex items-center justify-center shadow-lg shadow-cyan-500/25 mb-4 opacity-80">
                    <UserPlus className="w-7 h-7 text-white" />
                  </div>
                  <p className="text-sm text-slate-400 max-w-[240px]">{filter ? t.noResults : t.noChats}</p>
                </div>
              )}

              {filtered.map((c) => {
                const checked = selected.has(c.partner.id);
                return (
                  <div
                    key={c.partner.id}
                    onClick={() => {
                      if (selectMode) {
                        const next = new Set(selected);
                        if (checked) next.delete(c.partner.id);
                        else next.add(c.partner.id);
                        setSelected(next);
                      } else {
                        openChatWith(c.partner);
                      }
                    }}
                    className={`flex items-center gap-3 rounded-2xl p-3 cursor-pointer transition border ${
                      checked
                        ? 'bg-cyan-50 dark:bg-cyan-950/50 border-cyan-300 dark:border-cyan-800'
                        : 'bg-white dark:bg-slate-800 border-slate-100 dark:border-slate-700 hover:border-cyan-200 dark:hover:bg-slate-800/90 dark:hover:border-cyan-800 hover:shadow-md dark:hover:shadow-lg dark:hover:shadow-black/50'
                    }`}
                  >
                    {selectMode ? (
                      <span
                        className={`w-5 h-5 shrink-0 rounded-md border-2 flex items-center justify-center transition ${
                          checked ? 'bg-cyan-500 border-cyan-500' : 'border-slate-300 dark:border-slate-500'
                        }`}
                      >
                        {checked && <Check className="w-3.5 h-3.5 text-white" />}
                      </span>
                    ) : null}
                    <div className="shrink-0">
                      <Avatar profile={c.partner} size="sm" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="font-semibold text-sm text-slate-900 dark:text-white truncate">{c.partner.nickname}</p>
                      <p className="text-xs text-slate-400 truncate">
                        {c.lastMessage.sender_id === myId && '↳ '}
                        {previewOf(c.lastMessage)}
                      </p>
                    </div>
                    <div className="shrink-0 flex flex-col items-end gap-1">
                      <span className="text-[10px] text-slate-400">
                        {new Date(c.lastMessage.created_at).toLocaleTimeString(lang === 'ru' ? 'ru-RU' : 'en-US', {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                      {c.unread > 0 && (
                        <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-gradient-to-r from-cyan-500 to-sky-500 text-white text-[10px] font-bold flex items-center justify-center">
                          {c.unread}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </main>

      {/* create channel dialog */}
      {creatingChannel && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-sm p-4" onClick={() => setCreatingChannel(false)}>
          <div className="w-full max-w-sm bg-white dark:bg-slate-800 rounded-2xl shadow-2xl dark:shadow-lg dark:shadow-black/50 dark:border dark:border-slate-700/80 p-6" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-slate-900 dark:text-white">{t.createChannel}</h3>
              <button onClick={() => setCreatingChannel(false)} className="p-2 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-700">
                <X className="w-5 h-5" />
              </button>
            </div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">{t.channelName}</label>
            <input
              value={channelName}
              onChange={(e) => setChannelName(e.target.value)}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 py-2.5 text-sm text-slate-900 dark:text-slate-100 outline-none focus:border-cyan-500 focus:ring-2 focus:ring-cyan-500/20 mb-3"
            />
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">{t.channelDesc}</label>
            <input
              value={channelDesc}
              onChange={(e) => setChannelDesc(e.target.value)}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 py-2.5 text-sm text-slate-900 dark:text-slate-100 outline-none focus:border-cyan-500 focus:ring-2 focus:ring-cyan-500/20 mb-4"
            />
            <button
              onClick={createChannel}
              disabled={!channelName.trim()}
              className="w-full rounded-xl bg-gradient-to-r from-cyan-500 to-sky-500 py-2.5 text-sm font-semibold text-white shadow-md shadow-cyan-500/25 hover:shadow-lg transition disabled:opacity-60"
            >
              {t.create}
            </button>
          </div>
        </div>
      )}

      {/* create group dialog */}
      {creatingGroup && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-sm p-4" onClick={() => setCreatingGroup(false)}>
          <div className="w-full max-w-sm bg-white dark:bg-slate-800 rounded-2xl shadow-2xl dark:shadow-lg dark:shadow-black/50 dark:border dark:border-slate-700/80 p-6" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-slate-900 dark:text-white">{t.createGroup}</h3>
              <button onClick={() => setCreatingGroup(false)} className="p-2 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-700">
                <X className="w-5 h-5" />
              </button>
            </div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">{t.groupName}</label>
            <input
              value={groupName}
              onChange={(e) => setGroupName(e.target.value)}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 py-2.5 text-sm text-slate-900 dark:text-slate-100 outline-none focus:border-cyan-500 focus:ring-2 focus:ring-cyan-500/20 mb-3"
            />
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">{t.addMembers}</label>
            <input
              value={groupQuery}
              onChange={(e) => setGroupQuery(e.target.value)}
              placeholder={t.searchMembers}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 py-2.5 text-sm text-slate-900 dark:text-slate-100 placeholder-slate-400 outline-none focus:border-cyan-500 focus:ring-2 focus:ring-cyan-500/20 mb-2"
            />
            <div className="max-h-40 overflow-y-auto flex flex-col gap-1 mb-2">
              {groupCandidates.map((p) => {
                const checked = groupMemberIds.has(p.id);
                return (
                  <button
                    key={p.id}
                    onClick={() => {
                      const next = new Set(groupMemberIds);
                      if (checked) next.delete(p.id);
                      else next.add(p.id);
                      setGroupMemberIds(next);
                    }}
                    className="flex items-center gap-2 rounded-xl px-2 py-1.5 text-sm text-slate-800 dark:text-slate-100 hover:bg-sky-50 dark:hover:bg-slate-700 transition text-left"
                  >
                    <span className={`w-5 h-5 shrink-0 rounded-md border-2 flex items-center justify-center ${checked ? 'bg-cyan-500 border-cyan-500' : 'border-slate-300 dark:border-slate-500'}`}>
                      {checked && <Check className="w-3.5 h-3.5 text-white" />}
                    </span>
                    <Avatar profile={p} size="xs" />
                    <span className="truncate">{p.nickname}</span>
                  </button>
                );
              })}
              {groupQuery.trim().length >= 2 && groupCandidates.length === 0 && (
                <p className="text-xs text-slate-400 px-2 py-1">{t.notFound}</p>
              )}
            </div>
            <button
              onClick={createGroup}
              disabled={!groupName.trim()}
              className="w-full rounded-xl bg-gradient-to-r from-cyan-500 to-sky-500 py-2.5 text-sm font-semibold text-white shadow-md shadow-cyan-500/25 hover:shadow-lg transition disabled:opacity-60"
            >
              {t.create}
            </button>
          </div>
        </div>
      )}

      {/* About YouSoo */}
      {showAbout && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-sm p-4" onClick={() => setShowAbout(false)}>
          <div className="w-full max-w-sm bg-white dark:bg-slate-800 rounded-2xl shadow-2xl dark:shadow-lg dark:shadow-black/50 dark:border dark:border-slate-700/80 p-8 text-center" onClick={(e) => e.stopPropagation()}>
            <div className="w-20 h-20 mx-auto rounded-3xl bg-gradient-to-br from-cyan-500 to-sky-500 flex items-center justify-center shadow-lg shadow-cyan-500/25 mb-5">
              <span className="text-4xl font-black text-white">Y</span>
            </div>
            <h3 className="text-2xl font-bold bg-gradient-to-r from-cyan-600 to-sky-500 bg-clip-text text-transparent mb-4">YouSoo</h3>
            <div className="space-y-2 text-sm text-slate-600 dark:text-slate-300">
              <p>{t.aboutAuthor}</p>
              <p>{t.aboutPurpose}</p>
              <p className="flex items-center justify-center gap-2">
                <span className="inline-flex items-center rounded-full border border-cyan-300 dark:border-cyan-700 bg-cyan-50 dark:bg-cyan-900/40 px-2.5 py-0.5 text-[11px] font-extrabold uppercase tracking-widest text-cyan-700 dark:text-cyan-300 shadow-[0_0_12px_rgba(6,182,212,0.35)]">
                  {t.betaBadge}
                </span>
                <span className="font-semibold text-cyan-600 dark:text-cyan-400">{t.aboutVersion}</span>
              </p>
            </div>
            <button
              onClick={() => setShowAbout(false)}
              className="mt-6 w-full rounded-xl bg-gradient-to-r from-cyan-500 to-sky-500 py-2.5 text-sm font-semibold text-white shadow-md shadow-cyan-500/25 hover:shadow-lg transition"
            >
              OK
            </button>
          </div>
        </div>
      )}

      {showEditor && (
        <ProfileEditor profile={profile} lang={lang} onClose={() => setShowEditor(false)} onUpdated={setProfile} />
      )}

      {showProfileCard && activePartner && (
        <ProfileCard partner={activePartner} lang={lang} onClose={() => setShowProfileCard(false)} />
      )}

      {cardKind && activeGroup && cardKind === 'group' && (
        <GroupChannelCard
          kind="group"
          item={activeGroup}
          myId={myId}
          lang={lang}
          onClose={() => setCardKind(null)}
          onUpdated={(g) => {
            setActiveGroup(g as Group);
            loadMyGroups();
          }}
          onDeleted={() => {
            setCardKind(null);
            setActiveGroup(null);
            loadMyGroups();
          }}
          onLeft={() => {
            setCardKind(null);
            setActiveGroup(null);
            loadMyGroups();
          }}
        />
      )}

      {cardKind && activeChannel && cardKind === 'channel' && (
        <GroupChannelCard
          kind="channel"
          item={activeChannel}
          myId={myId}
          lang={lang}
          onClose={() => setCardKind(null)}
          onUpdated={(c) => {
            setActiveChannel(c as Channel);
            loadMyChannels();
          }}
          onDeleted={() => {
            setCardKind(null);
            setActiveChannel(null);
            loadMyChannels();
          }}
          onLeft={() => {
            setCardKind(null);
            setActiveChannel(null);
            loadMyChannels();
          }}
        />
      )}
    </div>
  );
}
