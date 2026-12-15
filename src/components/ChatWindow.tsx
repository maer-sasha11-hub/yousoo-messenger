import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import {
  ArrowLeft,
  Send,
  Loader2,
  Smile,
  Paperclip,
  Mic,
  Square,
  Check,
  CheckCheck,
  Reply,
  Pencil,
  Trash2,
  Pin,
  X,
  Play,
  Pause,
  Search,
  Video,
  Forward,
  Bookmark,
} from 'lucide-react';
import { dict,
  supabase,
  QUICK_REACTIONS,
  EMOJI_LIST,
  isOnline,
  lastSeenLabel,
  formatDuration,
  CHAT_BACKGROUNDS,
  type Language,
  type Profile,
  type Message,
  type Reaction,
  type ChatBackground,
} from '@/lib/supabase';
import Avatar from '@/components/Avatar';
import ProfileCard from '@/components/ProfileCard';
import MarqueeTitle from '@/components/MarqueeTitle';
import VideoBubble from '@/components/VideoBubble';
import FileBubble from '@/components/FileBubble';

export interface ForwardTarget {
  id: string;
  name: string;
  isChannel: boolean;
}

interface Props {
  myId: string;
  partner: Profile;
  lang: Language;
  selfChat?: boolean;
  chatBackground: ChatBackground;
  chats: ForwardTarget[];
  channels: ForwardTarget[];
  onForwardTarget: (targetId: string, message: Message) => Promise<void>;
  onBack: () => void;
  onChatsRefresh: () => void;
  onOpenProfileCard?: () => void;
}

const MAX_VIDEO_SECONDS = 15;

/** First supported mime type for MediaRecorder, or undefined for the browser default. */
function pickMime(candidates: string[]): string | undefined {
  if (typeof MediaRecorder === 'undefined') return undefined;
  for (const c of candidates) {
    if (MediaRecorder.isTypeSupported(c)) return c;
  }
  return undefined;
}

const AUDIO_MIMES = ['audio/mp4', 'audio/webm;codecs=opus', 'audio/webm'];
const VIDEO_MIMES = ['video/mp4', 'video/webm;codecs=vp8,opus', 'video/webm'];

function barHeight(level: number): number {
  return Math.round(2 + Math.min(1, Math.max(0.1, level)) * 14);
}

export default function ChatWindow({
  myId,
  partner,
  lang,
  selfChat = false,
  chatBackground,
  chats,
  channels,
  onForwardTarget,
  onBack,
  onChatsRefresh,
  onOpenProfileCard,
}: Props) {
  const t = dict[lang];
  const [messages, setMessages] = useState<Message[]>([]);
  const [reactions, setReactions] = useState<Reaction[]>([]);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [loading, setLoading] = useState(true);
  const [showEmoji, setShowEmoji] = useState(false);
  const [replyTo, setReplyTo] = useState<Message | null>(null);
  const [editing, setEditing] = useState<Message | null>(null);
  const [actionFor, setActionFor] = useState<string | null>(null);
  const [actionAbove, setActionAbove] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [recording, setRecording] = useState(false);
  const [recSeconds, setRecSeconds] = useState(0);
  const [videoRecording, setVideoRecording] = useState(false);
  const [videoSeconds, setVideoSeconds] = useState(0);
  const [lightbox, setLightbox] = useState<string | null>(null);
  const [partnerTyping, setPartnerTyping] = useState(false);
  const [partnerRecording, setPartnerRecording] = useState<'voice' | 'video' | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [forwardFor, setForwardFor] = useState<Message | null>(null);
  const [cardOpen, setCardOpen] = useState(false);
  const [liveLevel, setLiveLevel] = useState(0.1);
  const [voiceDraft, setVoiceDraft] = useState<{ blob: Blob; url: string; duration: number; waveform: number[]; ext: string } | null>(null);
  const [videoDraft, setVideoDraft] = useState<{ blob: Blob; url: string; duration: number; ext: string } | null>(null);
  const [chatDeleteOpen, setChatDeleteOpen] = useState(false);

  const bottomRef = useRef<HTMLDivElement>(null);
  const messageRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const fileRef = useRef<HTMLInputElement>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const videoRecorderRef = useRef<MediaRecorder | null>(null);
  const videoStreamRef = useRef<MediaStream | null>(null);
  const videoPreviewRef = useRef<HTMLVideoElement>(null);
  const chunksRef = useRef<Blob[]>([]);
  const recTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const typingChannelRef = useRef<string>(`typing-${[myId, partner.id].sort().join('-')}`);
  const lastTypingSent = useRef(0);
  const recSecondsRef = useRef(0);
  const videoSecondsRef = useRef(0);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const waveTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const waveDataRef = useRef<number[]>([]);

  const bgCls = CHAT_BACKGROUNDS.find((b) => b.id === chatBackground)?.cls ?? 'bg-white dark:bg-slate-900';

  const scrollToBottom = useCallback(() => {
    requestAnimationFrame(() => bottomRef.current?.scrollIntoView({ behavior: 'smooth' }));
  }, []);

  const scrollToBottomInstant = useCallback(() => {
    requestAnimationFrame(() => bottomRef.current?.scrollIntoView({ behavior: 'auto' }));
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from('messages')
      .select('*')
      .or(
        selfChat
          ? `and(sender_id.eq.${myId},receiver_id.eq.${myId},group_id.is.null)`
          : `and(sender_id.eq.${myId},receiver_id.eq.${partner.id}),and(sender_id.eq.${partner.id},receiver_id.eq.${myId})`
      )
      .order('created_at', { ascending: true });
    if (!error) setMessages((data ?? []) as Message[]);
    setLoading(false);
    scrollToBottomInstant();
  }, [myId, partner.id, selfChat, scrollToBottomInstant]);

  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      await load();
      if (!selfChat) {
        await supabase
          .from('messages')
          .update({ read_at: new Date().toISOString() })
          .eq('sender_id', partner.id)
          .eq('receiver_id', myId)
          .is('read_at', null);
      }
      onChatsRefresh();
    };
    if (!cancelled) run();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [myId, partner.id, selfChat]);

  // mark partner's unread messages read whenever the dialog is open (instant double ticks via realtime UPDATE)
  useEffect(() => {
    if (selfChat) return;
    const unread = messages.filter((m) => m.sender_id === partner.id && !m.read_at);
    if (unread.length === 0) return;
    supabase
      .from('messages')
      .update({ read_at: new Date().toISOString() })
      .in('id', unread.map((m) => m.id))
      .then(() =>
        setMessages((prev) =>
          prev.map((m) => (m.sender_id === partner.id && !m.read_at ? { ...m, read_at: new Date().toISOString() } : m))
        )
      );
  }, [selfChat, messages, partner.id, myId]);

  useEffect(() => {
    recSecondsRef.current = recSeconds;
  }, [recSeconds]);
  useEffect(() => {
    videoSecondsRef.current = videoSeconds;
  }, [videoSeconds]);

  // reactions load + realtime
  useEffect(() => {
    supabase
      .from('message_reactions')
      .select('*')
      .then(({ data }) => {
        if (data) setReactions(data as Reaction[]);
      });

    const rChannel = supabase
      .channel('reactions-chat')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'message_reactions' }, async () => {
        const { data } = await supabase.from('message_reactions').select('*');
        setReactions((data ?? []) as Reaction[]);
      })
      .subscribe();

    return () => {
      supabase.removeChannel(rChannel);
    };
  }, []);

  // messages realtime
  useEffect(() => {
    const filter = selfChat
      ? `sender_id=eq.${myId},receiver_id=eq.${myId},group_id=eq.null`
      : `sender_id=eq.${myId},receiver_id=eq.${partner.id},sender_id=eq.${partner.id},receiver_id=eq.${myId}`;
    const channel = supabase
      .channel(`chat-${selfChat ? 'self' : myId + '-' + partner.id}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'messages' },
        (payload) => {
          const msg = payload.new as Message;
          const relevant = selfChat
            ? msg.sender_id === myId && msg.receiver_id === myId && !msg.group_id
            : (msg.sender_id === myId && msg.receiver_id === partner.id) ||
              (msg.sender_id === partner.id && msg.receiver_id === myId);
          if (!relevant) return;
          setMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
          scrollToBottom();
        }
      )
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'messages' },
        (payload) => {
          const msg = payload.new as Message;
          setMessages((prev) => prev.map((m) => (m.id === msg.id ? msg : m)));
        }
      )
      .on(
        'postgres_changes',
        { event: 'DELETE', schema: 'public', table: 'messages' },
        (payload) => {
          const old = payload.old as { id: string };
          setMessages((prev) => prev.filter((m) => m.id !== old.id));
        }
      )
      .subscribe();
    void filter;

    return () => {
      supabase.removeChannel(channel);
    };
  }, [myId, partner.id, selfChat, scrollToBottom]);

  // typing listener
  useEffect(() => {
    if (selfChat) return;
    const channel = supabase
      .channel(typingChannelRef.current, { config: { broadcast: { self: false } } })
      .on('broadcast', { event: 'typing' }, ({ payload }) => {
        const p = payload as { from: string; to: string; typing: boolean; kind?: 'voice' | 'video' | null };
        if (p.from !== partner.id || p.to !== myId) return;
        setPartnerTyping(p.typing && !p.kind);
        setPartnerRecording(p.typing ? p.kind ?? null : null);
      })
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [myId, partner.id, selfChat]);

  const notifyTyping = (typing: boolean, kind: 'voice' | 'video' | null = null) => {
    if (selfChat) return;
    const nowTs = Date.now();
    if (typing && nowTs - lastTypingSent.current < 1500) return;
    lastTypingSent.current = typing ? nowTs : lastTypingSent.current;
    const ch = supabase.channel(typingChannelRef.current, { config: { broadcast: { self: false } } });
    ch.subscribe();
    ch.send({ type: 'broadcast', event: 'typing', payload: { from: myId, to: partner.id, typing, kind } });
  };

  const notifyRecording = (rec: 'voice' | 'video' | null) => {
    if (selfChat) return;
    const ch = supabase.channel(typingChannelRef.current, { config: { broadcast: { self: false } } });
    ch.subscribe();
    ch.send({ type: 'broadcast', event: 'typing', payload: { from: myId, to: partner.id, typing: rec !== null, kind: rec } });
  };

  const onTextInput = (v: string) => {
    setText(v);
    notifyTyping(v.length > 0);
  };

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    const body = text.trim();
    if (!body || sending) return;
    setSending(true);
    try {
      if (editing) {
        const { error } = await supabase.from('messages').update({ body, edited: true }).eq('id', editing.id);
        if (error) throw error;
        setMessages((prev) => prev.map((m) => (m.id === editing.id ? { ...m, body, edited: true } : m)));
        setEditing(null);
      } else {
        const { data, error } = await supabase
          .from('messages')
          .insert({
            sender_id: myId,
            receiver_id: selfChat ? myId : partner.id,
            body,
            reply_to_id: replyTo?.id ?? null,
          })
          .select()
          .single();
        if (error) throw error;
        setMessages((prev) => (prev.some((m) => m.id === data.id) ? prev : [...prev, data as Message]));
      }
      setText('');
      setReplyTo(null);
      notifyTyping(false);
      scrollToBottom();
    } catch (err) {
      alert(err instanceof Error ? err.message : String(err));
    } finally {
      setSending(false);
    }
  };

  const uploadAttachment = async (
    file: Blob,
    ext: string,
    kind: 'image' | 'audio' | 'video' | 'file',
    duration?: number,
    waveform?: number[] | null,
    replyToId?: string | null,
    meta?: { fileName?: string; fileSize?: number }
  ) => {
    setUploading(true);
    try {
      const path = `${myId}/${kind}-${Date.now()}.${ext}`;
      const contentType = kind === 'image' ? 'image/*' : kind === 'audio' ? 'audio/webm' : 'video/webm';
      const { error: upErr } = await supabase.storage.from('attachments').upload(path, file, {
        upsert: true,
        contentType: file.type || contentType,
      });
      if (upErr) throw upErr;
      const { data: urlData } = supabase.storage.from('attachments').getPublicUrl(path);
      const { data: msg, error } = await supabase
        .from('messages')
        .insert({
          sender_id: myId,
          receiver_id: selfChat ? myId : partner.id,
          body: '',
          attachment_url: urlData.publicUrl,
          attachment_type: kind === 'video' ? null : kind,
          media_type: kind === 'video' ? 'video' : null,
          file_name: meta?.fileName ?? null,
          file_size: meta?.fileSize ?? null,
          duration_seconds: duration ?? null,
          waveform: waveform && waveform.length > 0 ? waveform : null,
          reply_to_id: replyToId ?? null,
        })
        .select()
        .single();
      if (error) throw error;
      setMessages((prev) => (prev.some((m) => m.id === (msg as Message).id) ? prev : [...prev, msg as Message]));
      scrollToBottom();
    } catch (err) {
      alert(err instanceof Error ? err.message : String(err));
    } finally {
      setUploading(false);
    }
  };

  const startLevelMeter = (stream: MediaStream) => {
    try {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new Ctx();
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      ctx.createMediaStreamSource(stream).connect(analyser);
      audioCtxRef.current = ctx;
      analyserRef.current = analyser;
      waveDataRef.current = [];
      setLiveLevel(0.1);
      const buf = new Uint8Array(analyser.frequencyBinCount);
      waveTimerRef.current = setInterval(() => {
        analyser.getByteTimeDomainData(buf);
        let sum = 0;
        for (let i = 0; i < buf.length; i++) {
          const v = (buf[i] - 128) / 128;
          sum += v * v;
        }
        const level = Math.min(1, Math.max(0.1, Math.sqrt(sum / buf.length) * 3.5));
        setLiveLevel(level);
        waveDataRef.current = [...waveDataRef.current.slice(-29), level];
      }, 100);
    } catch {
      // metering is best-effort
    }
  };

  const stopLevelMeter = () => {
    if (waveTimerRef.current) {
      clearInterval(waveTimerRef.current);
      waveTimerRef.current = null;
    }
    analyserRef.current = null;
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
  };

  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = pickMime(AUDIO_MIMES);
      const rec = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      chunksRef.current = [];
      rec.ondataavailable = (e) => chunksRef.current.push(e.data);
      rec.onstop = () => {
        stream.getTracks().forEach((tr) => tr.stop());
        stopLevelMeter();
        const blob = new Blob(chunksRef.current, { type: mimeType ?? 'audio/webm' });
        if (recSecondsRef.current < 1) return;
        setVoiceDraft({
          blob,
          url: URL.createObjectURL(blob),
          duration: Math.max(1, recSecondsRef.current),
          waveform: [...waveDataRef.current],
          ext: mimeType?.includes('mp4') ? 'm4a' : 'webm',
        });
      };
      mediaRecorderRef.current = rec;
      startLevelMeter(stream);
      notifyRecording('voice');
      rec.start();
      setRecording(true);
      setRecSeconds(0);
      recTimerRef.current = setInterval(() => setRecSeconds((s) => s + 1), 1000);
    } catch {
      alert(lang === 'ru' ? 'Нет доступа к микрофону' : 'No microphone access');
    }
  };

  const stopRecording = () => {
    if (recTimerRef.current) clearInterval(recTimerRef.current);
    mediaRecorderRef.current?.stop();
    setRecording(false);
    notifyRecording(null);
  };

  const discardVoiceDraft = () => {
    if (voiceDraft) URL.revokeObjectURL(voiceDraft.url);
    setVoiceDraft(null);
  };

  const sendVoiceDraft = async () => {
    if (!voiceDraft) return;
    const { blob, duration, waveform, ext, url } = voiceDraft;
    setVoiceDraft(null);
    URL.revokeObjectURL(url);
    await uploadAttachment(blob, ext, 'audio', duration, waveform, replyTo?.id ?? null);
  };

  const discardVideoDraft = () => {
    if (videoDraft) URL.revokeObjectURL(videoDraft.url);
    setVideoDraft(null);
  };

  const sendVideoDraft = async () => {
    if (!videoDraft) return;
    const { blob, duration, ext, url } = videoDraft;
    setVideoDraft(null);
    URL.revokeObjectURL(url);
    await uploadAttachment(blob, ext, 'video', duration, null, replyTo?.id ?? null);
  };

  // attach the live camera stream to the round preview as soon as the overlay mounts
  useEffect(() => {
    if (!videoRecording || !videoStreamRef.current || !videoPreviewRef.current) return;
    const el = videoPreviewRef.current;
    el.srcObject = videoStreamRef.current;
    el.play().catch(() => {});
  }, [videoRecording]);

  // ---- video round messages ----
  const startVideoRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: 480, height: 480 }, audio: true });
      videoStreamRef.current = stream;
      const mimeType = pickMime(VIDEO_MIMES);
      const rec = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      chunksRef.current = [];
      rec.ondataavailable = (e) => chunksRef.current.push(e.data);
      rec.onstop = () => {
        stream.getTracks().forEach((tr) => tr.stop());
        videoStreamRef.current = null;
        const blob = new Blob(chunksRef.current, { type: mimeType ?? 'video/webm' });
        setVideoRecording(false);
        setVideoSeconds(0);
        if (videoSecondsRef.current >= 1) {
          setVideoDraft({
            blob,
            url: URL.createObjectURL(blob),
            duration: Math.min(MAX_VIDEO_SECONDS, videoSecondsRef.current),
            ext: mimeType?.includes('mp4') ? 'mp4' : 'webm',
          });
        }
      };
      videoRecorderRef.current = rec;
      notifyRecording('video');
      rec.start();
      setVideoRecording(true);
      setVideoSeconds(0);
      recTimerRef.current = setInterval(() => {
        setVideoSeconds((s) => {
          if (s + 1 >= MAX_VIDEO_SECONDS) {
            if (recTimerRef.current) clearInterval(recTimerRef.current);
            videoRecorderRef.current?.stop();
            return MAX_VIDEO_SECONDS;
          }
          return s + 1;
        });
      }, 1000);
    } catch {
      alert(lang === 'ru' ? 'Нет доступа к камере' : 'No camera access');
    }
  };

  const stopVideoRecording = () => {
    if (recTimerRef.current) clearInterval(recTimerRef.current);
    videoRecorderRef.current?.stop();
    notifyRecording(null);
  };

  const toggleReaction = async (messageId: string, emoji: string) => {
    const existing = reactions.find((r) => r.message_id === messageId && r.user_id === myId && r.emoji === emoji);
    if (existing) {
      setReactions((prev) => prev.filter((r) => r.id !== existing.id));
      await supabase.from('message_reactions').delete().eq('id', existing.id);
    } else {
      const { data, error } = await supabase
        .from('message_reactions')
        .insert({ message_id: messageId, user_id: myId, emoji })
        .select()
        .single();
      if (!error && data) setReactions((prev) => [...prev, data as Reaction]);
    }
    setActionFor(null);
  };

  const deleteMessage = async (m: Message, forEveryone: boolean) => {
    setActionFor(null);
    if (forEveryone) {
      setMessages((prev) => prev.filter((x) => x.id !== m.id));
      await supabase.from('message_reactions').delete().eq('message_id', m.id);
      await supabase.from('messages').delete().eq('id', m.id);
    } else {
      setMessages((prev) => prev.filter((x) => x.id !== m.id));
      const current = m.deleted_for ?? [];
      await supabase
        .from('messages')
        .update({ deleted_for: [...current, myId] })
        .eq('id', m.id);
    }
    onChatsRefresh();
  };

  const togglePin = async (m: Message) => {
    if (m.pinned) {
      setMessages((prev) => prev.map((x) => (x.id === m.id ? { ...x, pinned: false } : x)));
      await supabase.from('messages').update({ pinned: false }).eq('id', m.id);
    } else {
      for (const p of messages.filter((x) => x.pinned)) {
        await supabase.from('messages').update({ pinned: false }).eq('id', p.id);
      }
      setMessages((prev) => prev.map((x) => ({ ...x, pinned: x.id === m.id })));
      await supabase.from('messages').update({ pinned: true }).eq('id', m.id);
    }
    setActionFor(null);
  };

  const visible = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!searchOpen || !q) return messages;
    return messages.filter((m) => (m.body ?? '').toLowerCase().includes(q));
  }, [messages, searchOpen, searchQuery]);

  const pinnedMessage = messages.find((m) => m.pinned);
  const scrollToMessage = (id: string) => {
    messageRefs.current.get(id)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  const online = isOnline(partner.last_seen);

  const deleteWholeChat = async () => {
    const { error } = await supabase
      .from('messages')
      .delete()
      .or(`and(sender_id.eq.${myId},receiver_id.eq.${partner.id}),and(sender_id.eq.${partner.id},receiver_id.eq.${myId})`);
    if (error) {
      alert(t.deleteChatFailed);
      return;
    }
    setChatDeleteOpen(false);
    setMessages([]);
    onChatsRefresh();
    onBack();
  };
  const replyPreview = (m: Message | null) => (m ? messages.find((x) => x.id === m.reply_to_id) ?? null : null);
  const statusLabel = partnerTyping
    ? lang === 'ru' ? 'печатает' : 'typing'
    : partnerRecording
      ? lang === 'ru' ? (partnerRecording === 'voice' ? t.recordingVoice : t.recordingVideoNote) : (partnerRecording === 'voice' ? t.recordingVoice : t.recordingVideoNote)
      : lastSeenLabel(partner.last_seen, lang, partner.show_status);

  const inputCls =
    'w-full rounded-xl border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-900 px-4 py-2.5 text-sm text-slate-900 dark:text-slate-100 placeholder-slate-400 outline-none focus:border-cyan-500 focus:ring-2 focus:ring-cyan-500/20';

  return (
    <div className="flex-1 flex flex-col h-[100dvh] min-h-0 relative">
      {/* video preview overlay */}
      {videoRecording && (
        <div className="absolute inset-0 z-50 bg-slate-900/90 flex flex-col items-center justify-center p-4">
          <div className="relative">
            <video
              ref={videoPreviewRef}
              autoPlay
              muted
              playsInline
              className="w-64 h-64 rounded-full object-cover scale-x-[-1] ring-4 ring-cyan-500/60 bg-slate-800"
            />
            <span className="absolute top-3 right-3 flex items-center gap-1.5 rounded-full bg-red-500/90 px-2.5 py-1 text-xs font-semibold text-white shadow">
              <span className="w-2 h-2 rounded-full bg-white animate-pulse" />
              {formatDuration(videoSeconds)}
            </span>
          </div>
          <p className="mt-4 text-sm font-semibold text-white flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-red-500 animate-pulse" />
            {t.recordingVideo} · {MAX_VIDEO_SECONDS - videoSeconds}s
          </p>
          <button
            onClick={stopVideoRecording}
            className="mt-6 w-16 h-16 rounded-full bg-red-500 text-white flex items-center justify-center shadow-xl active:scale-95 transition"
          >
            <Square className="w-6 h-6" />
          </button>
        </div>
      )}

      {/* header */}
      <div className="flex items-center gap-2 sm:gap-3 px-3 sm:px-4 py-3 bg-white/80 dark:bg-slate-800/80 backdrop-blur border-b border-slate-100 dark:border-slate-700">
        <button
          onClick={onBack}
          className="p-2 -ml-1 rounded-xl text-slate-500 hover:text-cyan-600 hover:bg-sky-50 dark:hover:bg-slate-700 dark:text-slate-300 transition lg:hidden"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>
        {selfChat ? (
          <span
            className="w-9 h-9 shrink-0 rounded-full bg-gradient-to-br from-cyan-500 to-sky-500 flex items-center justify-center text-white"
          >
            <Bookmark className="w-4 h-4" />
          </span>
        ) : (
          <button onClick={onOpenProfileCard} className="relative shrink-0">
            <Avatar profile={partner} size="sm" />
            {online && (
              <span className="absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full bg-green-500 border-2 border-white dark:border-slate-800" />
            )}
          </button>
        )}
        <div className="min-w-0 flex-1" onClick={!selfChat ? onOpenProfileCard : undefined}>
          <MarqueeTitle
            text={selfChat ? t.favorites : partner.nickname}
            className={`text-sm sm:text-base font-semibold text-slate-900 dark:text-white ${!selfChat ? 'cursor-pointer' : ''}`}
          />
          {!selfChat && (
            <p className={`text-xs truncate ${partnerTyping || partnerRecording ? 'text-cyan-500 font-medium' : 'text-slate-400'}`}>
              {partnerTyping || partnerRecording ? (
                <span className="inline-flex items-center gap-1">
                  {statusLabel}
                  {(partnerTyping || partnerRecording) && (
                    <span className="inline-flex gap-0.5">
                      <span className="w-1 h-1 rounded-full bg-cyan-500 animate-bounce" style={{ animationDelay: '0ms' }} />
                      <span className="w-1 h-1 rounded-full bg-cyan-500 animate-bounce" style={{ animationDelay: '150ms' }} />
                      <span className="w-1 h-1 rounded-full bg-cyan-500 animate-bounce" style={{ animationDelay: '300ms' }} />
                    </span>
                  )}
                </span>
              ) : (
                statusLabel
              )}
            </p>
          )}
        </div>
        <button
          onClick={() => {
            setSearchOpen(!searchOpen);
            setSearchQuery('');
          }}
          className="w-10 h-10 shrink-0 rounded-xl bg-sky-50 dark:bg-slate-700 text-cyan-600 dark:text-cyan-400 flex items-center justify-center hover:bg-cyan-50 dark:hover:bg-slate-600 transition"
          title={t.searchInChat}
        >
          <Search className="w-5 h-5" />
        </button>
        {!selfChat && (
          <button
            onClick={() => setChatDeleteOpen(true)}
            className="w-10 h-10 shrink-0 rounded-xl bg-sky-50 dark:bg-slate-700 text-red-500 flex items-center justify-center hover:bg-red-50 dark:hover:bg-slate-600 transition"
            title={t.deleteChat}
          >
            <Trash2 className="w-5 h-5" />
          </button>
        )}
        <button onClick={onBack} className="hidden lg:block text-sm font-semibold text-cyan-600 dark:text-cyan-400 hover:underline">
          ← {t.back}
        </button>
      </div>

      {/* in-chat search bar */}
      {searchOpen && (
        <div className="px-4 py-2 bg-cyan-50/80 dark:bg-slate-800 border-b border-cyan-100 dark:border-slate-700 flex items-center gap-2">
          <Search className="w-4 h-4 text-cyan-600" />
          <input
            autoFocus
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={t.searchInChat}
            className="flex-1 bg-transparent text-sm text-slate-800 dark:text-slate-100 placeholder-slate-400 outline-none"
          />
          <button onClick={() => { setSearchOpen(false); setSearchQuery(''); }} className="p-1 text-slate-400 hover:text-slate-600">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* pinned bar */}
      {pinnedMessage && (
        <button
          onClick={() => scrollToMessage(pinnedMessage.id)}
          className="flex items-center gap-2 px-4 py-2 bg-cyan-50/90 dark:bg-cyan-900/30 border-b border-cyan-100 dark:border-cyan-800 text-left"
        >
          <Pin className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400 shrink-0" />
          <span className="flex-1 text-xs text-cyan-800 dark:text-cyan-200 truncate">
            {pinnedMessage.body || pinnedMessage.attachment_type === 'image' ? (pinnedMessage.body || t.photo) : pinnedMessage.body || t.voice}
          </span>
          <span
            role="button"
            onClick={(e) => {
              e.stopPropagation();
              togglePin(pinnedMessage);
            }}
            className="p-1 rounded hover:bg-cyan-100 dark:hover:bg-cyan-900/60"
          >
            <X className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400" />
          </span>
        </button>
      )}

      {/* messages */}
      <div className={`flex-1 overflow-y-auto px-3 sm:px-4 py-4 space-y-2 ${bgCls}`}>
        {loading && (
          <div className="flex justify-center py-8">
            <Loader2 className="w-6 h-6 animate-spin text-cyan-500" />
          </div>
        )}
        {!loading && visible.length === 0 && (
          <div className="flex justify-center py-12">
            <p className="text-sm text-slate-400">
              {searchOpen && searchQuery ? t.noResults : lang === 'ru' ? 'Сообщений пока нет. Напишите первым!' : 'No messages yet. Say hi!'}
            </p>
          </div>
        )}
        {visible.map((m) => {
          const mine = m.sender_id === myId;
          const msgReactions = reactions.filter((r) => r.message_id === m.id);
          const grouped = new Map<string, { count: number; mine: boolean }>();
          msgReactions.forEach((r) => {
            const cur = grouped.get(r.emoji) ?? { count: 0, mine: false };
            cur.count += 1;
            if (r.user_id === myId) cur.mine = true;
            grouped.set(r.emoji, cur);
          });
          const replied = replyPreview(m);
          return (
            <div
              key={m.id}
              ref={(el) => {
                if (el) messageRefs.current.set(m.id, el);
              }}
              className={`relative flex flex-col ${mine ? 'items-end' : 'items-start'}`}
              onClick={(e) => {
                const bubble = (e.currentTarget.querySelector('[data-bubble]') as HTMLElement | null) ?? e.currentTarget;
                const top = bubble.getBoundingClientRect().top;
                setActionAbove(top >= 130);
                setActionFor(actionFor === m.id ? null : m.id);
              }}
            >
              <div
                data-bubble
                className={`max-w-[80%] sm:max-w-[62%] px-4 py-2.5 text-sm leading-relaxed shadow-sm cursor-pointer ${
                  mine
                    ? 'bg-gradient-to-r from-cyan-500 to-sky-500 text-white rounded-2xl rounded-br-md'
                    : 'bg-white dark:bg-slate-700 text-slate-800 dark:text-slate-100 rounded-2xl rounded-bl-md border border-slate-100 dark:border dark:border-slate-600 dark:shadow-md dark:shadow-black/40'
                }`}
              >
                {m.forwarded_from && (
                  <p className={`text-[11px] italic mb-1 ${mine ? 'text-white/80' : 'text-cyan-600 dark:text-cyan-300'}`}>
                    {t.forwarded} {m.forwarded_from}
                  </p>
                )}
                {replied && (
                  <div className={`mb-1.5 pl-2 border-l-2 ${mine ? 'border-white/60' : 'border-cyan-400'} text-xs opacity-80`}>
                    <p className="font-semibold">{replied.sender_id === myId ? (lang === 'ru' ? 'Вы' : 'You') : partner.nickname}</p>
                    <p className="truncate">{replied.body || t.photo}</p>
                  </div>
                )}

                {m.media_type === 'video' && m.attachment_url && (
                  <VideoBubble url={m.attachment_url} duration={m.duration_seconds ?? 0} mine={mine} />
                )}
                {m.attachment_type === 'video' && m.attachment_url && <FileBubble m={m} mine={mine} />}
                {m.attachment_type === 'file' && m.attachment_url && <FileBubble m={m} mine={mine} />}
                {m.attachment_type === 'image' && m.attachment_url && (
                  <img
                    src={m.attachment_url}
                    alt={t.photo}
                    onClick={(e) => {
                      e.stopPropagation();
                      setLightbox(m.attachment_url!);
                    }}
                    className="rounded-lg max-h-64 w-auto mb-1 cursor-pointer hover:opacity-90 transition"
                  />
                )}
                {m.attachment_type === 'audio' && m.attachment_url && (
                  <VoicePlayer url={m.attachment_url} duration={m.duration_seconds ?? 0} mine={mine} waveform={m.waveform} />
                )}

                {m.body && <p className="whitespace-pre-wrap break-words">{m.body}</p>}

                <div className={`flex items-center justify-end gap-1 mt-1 ${mine ? 'text-white/70' : 'text-slate-400'}`}>
                  {m.edited && <span className="text-[10px] italic mr-1">{t.edited}</span>}
                  <span className="text-[10px]">
                    {new Date(m.created_at).toLocaleTimeString(lang === 'ru' ? 'ru-RU' : 'en-US', {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                  {mine &&
                    (m.read_at ? <CheckCheck className="w-3.5 h-3.5 text-cyan-200" /> : <Check className="w-3.5 h-3.5 text-white/60" />)}
                </div>
              </div>

              {grouped.size > 0 && (
                <div className={`flex gap-1 mt-1 ${mine ? 'justify-end' : 'justify-start'}`}>
                  {Array.from(grouped.entries()).map(([emoji, info]) => (
                    <button
                      key={emoji}
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleReaction(m.id, emoji);
                      }}
                      className={`flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[11px] border transition ${
                        info.mine
                          ? 'bg-cyan-50 dark:bg-cyan-900/40 border-cyan-300 dark:border-cyan-700'
                          : 'bg-white dark:bg-slate-700 border-slate-200 dark:border-slate-600'
                      }`}
                    >
                      <span>{emoji}</span>
                      <span className="font-semibold text-slate-500 dark:text-slate-300">{info.count}</span>
                    </button>
                  ))}
                </div>
              )}

              {actionFor === m.id && (
                <>
                  <div className="fixed inset-0 z-30" onClick={(e) => { e.stopPropagation(); setActionFor(null); }} />
                  <div
                    className={`absolute z-50 ${actionAbove ? 'bottom-full mb-1' : 'top-full mt-1.5'} ${mine ? 'right-2' : 'left-2'} flex items-center gap-0.5 rounded-full bg-white dark:bg-slate-800 shadow-lg border border-slate-100 dark:border-slate-700 px-1.5 py-1 max-w-[92vw] overflow-x-auto`}
                    onClick={(e) => e.stopPropagation()}
                  >
                    {QUICK_REACTIONS.map((emoji) => (
                      <button
                        key={emoji}
                        onClick={() => toggleReaction(m.id, emoji)}
                        className="w-7 h-7 rounded-full hover:bg-sky-50 dark:hover:bg-slate-700 text-base transition hover:scale-125"
                      >
                        {emoji}
                      </button>
                    ))}
                    <span className="w-px h-5 bg-slate-200 dark:bg-slate-600 mx-0.5" />
                    <button
                      onClick={() => {
                        setReplyTo(m);
                        setEditing(null);
                        setActionFor(null);
                      }}
                      title={t.reply}
                      className="p-1.5 rounded-full text-slate-500 hover:text-cyan-600 hover:bg-sky-50 dark:hover:bg-slate-700"
                    >
                      <Reply className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => {
                        setForwardFor(m);
                        setActionFor(null);
                      }}
                      title={t.forward}
                      className="p-1.5 rounded-full text-slate-500 hover:text-cyan-600 hover:bg-sky-50 dark:hover:bg-slate-700"
                    >
                      <Forward className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => togglePin(m)}
                      title={m.pinned ? t.unpin : t.pin}
                      className="p-1.5 rounded-full text-slate-500 hover:text-cyan-600 hover:bg-sky-50 dark:hover:bg-slate-700"
                    >
                      <Pin className="w-4 h-4" />
                    </button>
                    {mine && (
                      <>
                        {!!m.body && !m.attachment_type && m.media_type !== 'video' && (
                          <button
                            onClick={() => {
                              setEditing(m);
                              setReplyTo(null);
                              setText(m.body);
                              setActionFor(null);
                            }}
                            title={t.editMsg}
                            className="p-1.5 rounded-full text-slate-500 hover:text-cyan-600 hover:bg-sky-50 dark:hover:bg-slate-700"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                        )}
                        <button
                          onClick={() => deleteMessage(m, false)}
                          title={t.deleteMine}
                          className="p-1.5 rounded-full text-slate-500 hover:text-amber-600 hover:bg-amber-50 dark:hover:bg-slate-700"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => deleteMessage(m, true)}
                          title={t.deleteAll}
                          className="p-1.5 rounded-full text-slate-500 hover:text-red-500 hover:bg-red-50 dark:hover:bg-slate-700"
                        >
                          <Trash2 className="w-4 h-4 fill-current" />
                        </button>
                      </>
                    )}
                  </div>
                </>
              )}
            </div>
          );
        })}
        <div ref={bottomRef} />
      </div>

      {/* emoji picker */}
      {showEmoji && (
        <>
          <div className="fixed inset-0 z-30" onClick={() => setShowEmoji(false)} />
          <div className="absolute bottom-20 left-3 z-40 w-72 rounded-2xl bg-white dark:bg-slate-800 shadow-2xl border border-slate-100 dark:border-slate-700 p-3">
            <div className="grid grid-cols-8 gap-1">
              {EMOJI_LIST.map((emoji) => (
                <button
                  key={emoji}
                  onClick={() => setText((prev) => prev + emoji)}
                  className="w-8 h-8 rounded-lg hover:bg-sky-50 dark:hover:bg-slate-700 text-xl transition hover:scale-110"
                >
                  {emoji}
                </button>
              ))}
            </div>
          </div>
        </>
      )}

      {/* forward picker */}
      {forwardFor && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-sm p-4" onClick={() => setForwardFor(null)}>
          <div className="w-full max-w-sm bg-white dark:bg-slate-800 rounded-2xl shadow-2xl dark:shadow-lg dark:shadow-black/50 dark:border dark:border-slate-700/80 p-5 max-h-[70dvh] flex flex-col" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">{t.chooseChat}</h3>
              <button onClick={() => setForwardFor(null)} className="p-2 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-700">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="overflow-y-auto space-y-1.5">
              {chats.map((c) => (
                <button
                  key={c.id}
                  onClick={async () => {
                    const m = forwardFor;
                    setForwardFor(null);
                    await onForwardTarget(c.id, { ...m, forwarded_from: m.forwarded_from ?? partner.nickname });
                  }}
                  className="w-full flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm text-slate-700 dark:text-slate-200 hover:bg-sky-50 dark:hover:bg-slate-700 transition text-left"
                >
                  <Reply className="w-4 h-4 text-cyan-500" />
                  {c.name}
                </button>
              ))}
              {channels.map((c) => (
                <button
                  key={c.id}
                  onClick={async () => {
                    const m = forwardFor;
                    setForwardFor(null);
                    await onForwardTarget(c.id, { ...m, forwarded_from: m.forwarded_from ?? partner.nickname });
                  }}
                  className="w-full flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm text-slate-700 dark:text-slate-200 hover:bg-sky-50 dark:hover:bg-slate-700 transition text-left"
                >
                  <Forward className="w-4 h-4 text-cyan-500" />
                  {c.name}
                </button>
              ))}
              {chats.length === 0 && channels.length === 0 && (
                <p className="text-sm text-slate-400 text-center py-6">{t.noResults}</p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* pending voice draft */}
      {voiceDraft && (
        <div className="flex items-center gap-2 px-3 py-2 bg-white/95 dark:bg-slate-800/95 backdrop-blur border-t border-slate-100 dark:border-slate-700">
          <VoicePlayer url={voiceDraft.url} duration={voiceDraft.duration} mine waveform={voiceDraft.waveform} />
          <button
            type="button"
            onClick={sendVoiceDraft}
            disabled={uploading}
            className="ml-auto flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-cyan-500 to-sky-500 px-3.5 py-2 text-xs font-semibold text-white shadow-md shadow-cyan-500/25 active:scale-95 transition disabled:opacity-50"
          >
            <Send className="w-4 h-4" />
            {t.send}
          </button>
          <button
            type="button"
            onClick={discardVoiceDraft}
            title={t.deleteMsg}
            className="p-2 rounded-xl text-slate-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-slate-700 transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* pending video draft */}
      {videoDraft && (
        <div className="flex items-center gap-2 px-3 py-2 bg-white/95 dark:bg-slate-800/95 backdrop-blur border-t border-slate-100 dark:border-slate-700">
          <video src={videoDraft.url} muted playsInline className="w-11 h-11 rounded-full object-cover scale-x-[-1] ring-2 ring-cyan-400/60" />
          <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">{formatDuration(videoDraft.duration)}</span>
          <button
            type="button"
            onClick={sendVideoDraft}
            disabled={uploading}
            className="ml-auto flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-cyan-500 to-sky-500 px-3.5 py-2 text-xs font-semibold text-white shadow-md shadow-cyan-500/25 active:scale-95 transition disabled:opacity-50"
          >
            <Send className="w-4 h-4" />
            {t.send}
          </button>
          <button
            type="button"
            onClick={discardVideoDraft}
            title={t.deleteMsg}
            className="p-2 rounded-xl text-slate-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-slate-700 transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* composer */}
      <form onSubmit={send} className="flex items-center gap-1 gap-[3px] min-[430px]:gap-1.5 sm:gap-2 px-2 sm:px-3 py-3 bg-white/95 dark:bg-slate-800/95 backdrop-blur border-t border-slate-100 dark:border-slate-700">
        <style>{`@media (max-width: 429px) { .composer-btn { width: 2.35rem; height: 2.35rem; } .composer-btn svg { width: 1.1rem; height: 1.1rem; } }`}</style>
        {replyTo && (
          <div className="absolute bottom-[76px] left-3 right-3 z-20 flex items-center gap-2 rounded-xl bg-sky-50 dark:bg-slate-700 border border-sky-100 dark:border-slate-600 px-3 py-2">
            <Reply className="w-4 h-4 text-cyan-600 dark:text-cyan-400 shrink-0" />
            <div className="flex-1 min-w-0">
              <p className="text-xs font-semibold text-cyan-700 dark:text-cyan-300">{t.replyTo}</p>
              <p className="text-xs text-slate-500 dark:text-slate-300 truncate">{replyTo.body || t.photo}</p>
            </div>
            <button type="button" onClick={() => setReplyTo(null)} className="p-1 text-slate-400 hover:text-slate-600">
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        <button
          type="button"
          onClick={() => setShowEmoji(!showEmoji)}
          className="composer-btn w-10 h-10 shrink-0 rounded-xl text-amber-500 hover:bg-amber-50 dark:hover:bg-slate-700 flex items-center justify-center transition"
          title="Emoji"
        >
          <Smile className="w-5 h-5" />
        </button>
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          disabled={uploading}
          className="composer-btn w-10 h-10 shrink-0 rounded-xl text-slate-500 hover:text-cyan-600 hover:bg-sky-50 dark:hover:bg-slate-700 flex items-center justify-center transition disabled:opacity-50"
          title={t.photo}
        >
          {uploading ? <Loader2 className="w-5 h-5 animate-spin" /> : <Paperclip className="w-5 h-5" />}
        </button>
        <input
          ref={fileRef}
          type="file"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (!f) return;
            const ext = (f.name.split('.').pop() || 'bin').toLowerCase();
            const type = f.type.startsWith('image/') ? 'image' : f.type.startsWith('video/') ? 'video' : f.type.startsWith('audio/') ? 'audio' : 'file';
            void uploadAttachment(f, ext, type, undefined, null, null, { fileName: f.name, fileSize: f.size });
            e.target.value = '';
          }}
        />
        <button
          type="button"
          onClick={videoRecording ? stopVideoRecording : startVideoRecording}
          disabled={uploading}
          className="composer-btn w-10 h-10 shrink-0 rounded-xl text-slate-500 hover:text-cyan-600 hover:bg-sky-50 dark:hover:bg-slate-700 flex items-center justify-center transition disabled:opacity-50"
          title={t.videoNote}
        >
          <Video className="w-5 h-5" />
        </button>
        <button
          type="button"
          onClick={recording ? stopRecording : startRecording}
          className={`composer-btn w-10 h-10 shrink-0 rounded-xl flex items-center justify-center transition ${
            recording ? 'bg-red-500 text-white animate-pulse' : 'text-slate-500 hover:text-cyan-600 hover:bg-sky-50 dark:hover:bg-slate-700'
          }`}
          title={t.voice}
        >
          {recording ? <Square className="w-4 h-4" /> : <Mic className="w-5 h-5" />}
        </button>

        {recording ? (
          <div className="flex-1 flex items-center gap-2 px-4">
            <span className="w-2.5 h-2.5 rounded-full bg-red-500 animate-pulse" />
            <span className="w-1.5 rounded-full bg-red-400 transition-all duration-100" style={{ height: `${barHeight(liveLevel) * 1.5}px` }} />
            <span className="text-sm font-semibold text-red-500">
              {t.recording} · {formatDuration(recSeconds)}
            </span>
          </div>
        ) : (
          <input
            value={text}
            onChange={(e) => onTextInput(e.target.value)}
            onBlur={() => notifyTyping(false)}
            placeholder={selfChat ? t.notesPlaceholder : editing ? t.editMsg + '...' : t.messagePlaceholder}
            className="flex-1 min-w-0 rounded-xl border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-900 px-4 py-2.5 text-sm text-slate-900 dark:text-slate-100 placeholder-slate-400 outline-none focus:border-cyan-500 focus:ring-2 focus:ring-cyan-500/20"
          />
        )}

        <button
          type="submit"
          disabled={(!text.trim() && !recording) || sending}
          className="w-11 h-11 shrink-0 rounded-xl bg-gradient-to-r from-cyan-500 to-sky-500 text-white flex items-center justify-center shadow-md shadow-cyan-500/25 hover:shadow-lg transition active:scale-95 disabled:opacity-50"
          title={t.send}
        >
          {sending ? <Loader2 className="w-5 h-5 animate-spin" /> : <Send className="w-5 h-5" />}
        </button>
      </form>
      {/* lightbox */}
      {lightbox && (
        <div className="fixed inset-0 z-50 bg-slate-900/90 flex items-center justify-center p-4 cursor-zoom-out" onClick={() => setLightbox(null)}>
          <img src={lightbox} alt={t.photo} className="max-h-full max-w-full rounded-xl shadow-2xl" />
          <button className="absolute top-4 right-4 p-2 rounded-full bg-white/10 text-white hover:bg-white/20">
            <X className="w-6 h-6" />
          </button>
        </div>
      )}
      {cardOpen && onOpenProfileCard && <ProfileCard partner={partner} lang={lang} onClose={() => setCardOpen(false)} />}

      {/* delete whole chat confirmation */}
      {chatDeleteOpen && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/50 backdrop-blur-sm p-4" onClick={() => setChatDeleteOpen(false)}>
          <div className="w-full max-w-xs bg-white dark:bg-slate-800 rounded-2xl shadow-2xl dark:shadow-lg dark:shadow-black/50 dark:border dark:border-slate-700/80 p-6 text-center" onClick={(e) => e.stopPropagation()}>
            <div className="w-12 h-12 mx-auto rounded-2xl bg-red-50 dark:bg-red-900/30 flex items-center justify-center mb-4">
              <Trash2 className="w-6 h-6 text-red-500" />
            </div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white mb-5">{t.deleteChatConfirm}</h3>
            <div className="flex gap-2">
              <button
                onClick={() => setChatDeleteOpen(false)}
                className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 py-2.5 text-sm font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 transition"
              >
                {t.cancel}
              </button>
              <button
                onClick={deleteWholeChat}
                className="flex-1 rounded-xl bg-red-500 py-2.5 text-sm font-semibold text-white hover:bg-red-600 transition"
              >
                {lang === 'ru' ? 'Удалить' : 'Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function VoicePlayer({ url, duration, mine, waveform }: { url: string; duration: number; mine: boolean; waveform?: number[] | null }) {
  const [playing, setPlaying] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const toggle = () => {
    if (!audioRef.current) {
      const a = new Audio(url);
      a.onended = () => setPlaying(false);
      audioRef.current = a;
    }
    if (playing) {
      audioRef.current.pause();
      setPlaying(false);
    } else {
      audioRef.current.play();
      setPlaying(true);
    }
  };

  return (
    <button
      onClick={(e) => {
        e.stopPropagation();
        toggle();
      }}
      className={`flex items-center gap-2.5 mb-1 px-3 py-2 rounded-full transition ${
        mine ? 'bg-white/15 hover:bg-white/25' : 'bg-sky-50 dark:bg-slate-600 hover:bg-sky-100'
      }`}
    >
      {playing ? <Pause className="w-5 h-5 shrink-0" /> : <Play className="w-5 h-5 shrink-0" />}
      <span className="flex items-end gap-0.5 h-4">
        {(waveform && waveform.length > 0 ? waveform : [0.3, 0.6, 0.4, 0.8, 0.5, 0.9, 0.4, 0.7, 0.3, 0.6]).map((lvl, i) => (
          <span
            key={i}
            className={`w-0.5 rounded-full ${mine ? 'bg-white/70' : 'bg-cyan-400'}`}
            style={{ height: `${barHeight(lvl)}px` }}
          />
        ))}
      </span>
      <span className="text-xs font-semibold">{formatDuration(duration)}</span>
    </button>
  );
}
