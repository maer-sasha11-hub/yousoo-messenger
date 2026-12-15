import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string;

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  realtime: { params: { eventsPerSecond: 10 } },
});

export const DEVELOPER_EMAIL = 'maer-sasha11@mail.ru';

export interface Profile {
  id: string;
  nickname: string;
  email: string;
  phone: string | null;
  avatar_url: string | null;
  last_seen: string | null;
  bio: string;
  show_phone: boolean;
  show_status: boolean;
  created_at: string;
}

export interface Group {
  id: string;
  name: string;
  avatar_url: string | null;
  description: string | null;
  creator_id: string;
  created_at: string;
}

export interface GroupMember {
  id: string;
  group_id: string;
  user_id: string;
}

export interface Message {
  id: string;
  sender_id: string;
  receiver_id: string;
  body: string;
  created_at: string;
  attachment_url: string | null;
  attachment_type: 'image' | 'audio' | 'video' | 'file' | null;
  media_type: 'video' | null;
  file_name: string | null;
  file_size: number | null;
  duration_seconds: number | null;
  waveform: number[] | null;
  edited: boolean;
  reply_to_id: string | null;
  pinned: boolean;
  read_at: string | null;
  forwarded_from: string | null;
  deleted_for: string[];
  group_id: string | null;
}

/** Selectable profile columns: phone and secret_word are not readable by clients. */
export const PROFILE_COLUMNS = 'id, nickname, email, avatar_url, last_seen, bio, show_phone, show_status, created_at';

/** The Favorites / self-chat partner id is the user's own id. */
export const FAVORITES_FLAG = 'favorites';

export interface Reaction {
  id: string;
  message_id: string;
  user_id: string;
  emoji: string;
}

export interface Channel {
  id: string;
  name: string;
  description: string | null;
  creator_id: string;
  avatar_url: string | null;
  created_at: string;
}

export interface ChannelSubscriber {
  id: string;
  channel_id: string;
  user_id: string;
}

export type ChatBackground = 'white' | 'turquoise' | 'sky' | 'pattern' | 'aurora' | 'stardust' | 'ocean' | 'emerald';

export const CHAT_BACKGROUNDS: { id: ChatBackground; ru: string; en: string; cls: string }[] = [
  { id: 'white', ru: 'По умолчанию', en: 'Default', cls: 'bg-white dark:bg-slate-900' },
  {
    id: 'turquoise',
    ru: 'Мягкий бирюзовый градиент',
    en: 'Soft turquoise gradient',
    cls: 'bg-gradient-to-b from-cyan-200 via-teal-100 to-white dark:from-cyan-900 dark:via-teal-950 dark:to-slate-900',
  },
  {
    id: 'sky',
    ru: 'Небесно-голубой',
    en: 'Sky blue',
    cls: 'bg-gradient-to-b from-sky-300 via-sky-100 to-sky-50 dark:from-sky-900 dark:via-sky-950 dark:to-slate-900',
  },
  {
    id: 'pattern',
    ru: 'Геометрический узор',
    en: 'Geometric pattern',
    cls: 'bg-[radial-gradient(circle_at_2px_2px,rgba(6,182,212,0.35)_1.5px,transparent_0)] [background-size:22px_22px] bg-white dark:bg-slate-900',
  },
  {
    id: 'aurora',
    ru: 'Северное сияние',
    en: 'Aurora',
    cls: 'bg-gradient-to-br from-emerald-200 via-cyan-100 to-teal-200 dark:from-emerald-950 dark:via-cyan-950 dark:to-teal-900',
  },
  {
    id: 'stardust',
    ru: 'Звездная пыль',
    en: 'Stardust',
    cls: 'bg-[radial-gradient(circle_at_1px_1px,rgba(15,23,42,0.25)_1px,transparent_0)] [background-size:36px_36px] bg-gradient-to-br from-slate-200 via-indigo-50 to-slate-200 dark:from-slate-950 dark:via-indigo-950 dark:to-slate-900',
  },
  {
    id: 'ocean',
    ru: 'Волны океана',
    en: 'Ocean waves',
    cls: 'bg-gradient-to-b from-sky-400 via-cyan-300 to-blue-200 dark:from-sky-950 dark:via-blue-950 dark:to-cyan-950',
  },
  {
    id: 'emerald',
    ru: 'Изумрудный туман',
    en: 'Emerald mist',
    cls: 'bg-gradient-to-b from-emerald-300 via-emerald-100 to-teal-50 dark:from-emerald-950 dark:via-emerald-900 dark:to-slate-900',
  },
];

export interface ChannelPost {
  id: string;
  channel_id: string;
  author_id: string;
  body: string | null;
  attachment_url: string | null;
  attachment_type: 'image' | 'audio' | null;
  edited: boolean;
  created_at: string;
}

export interface ChannelReaction {
  id: string;
  post_id: string;
  user_id: string;
  emoji: string;
}

export type Language = 'ru' | 'en';

export const QUICK_REACTIONS = ['❤️', '👍', '😂', '🔥', '😢', '😮', '🥰', '🙏', '👏', '😎', '💯', '🤯'];

export const EMOJI_LIST = [
  // эмоции
  '😀', '😃', '😄', '😁', '😆', '😅', '😂', '🤣',
  '🥰', '😍', '😘', '😜', '🤪', '🤔', '🤨', '😐',
  '😴', '😭', '😡', '🥳', '😎', '🤯', '😇', '🤗',
  // жесты
  '👍', '👎', '👏', '🙏', '💪', '🤝', '👋', '🤙',
  '✌️', '🤞', '🫶', '🤙',
  // сердца
  '❤️', '💔', '💙', '💚', '🧡', '💛', '💜', '🖤',
  '💕', '💖', '💗', '💓',
  // символы
  '🔥', '✨', '🎉', '🎂', '🌹', '☕', '🍕', '⚽',
  '💯', '⚡', '🌟', '🍀',
];

export const ONLINE_WINDOW_MS = 60 * 1000;

export function isOnline(lastSeen: string | null): boolean {
  if (!lastSeen) return false;
  return Date.now() - new Date(lastSeen).getTime() < ONLINE_WINDOW_MS;
}

export function lastSeenLabel(lastSeen: string | null, lang: Language, showStatus = true): string {
  const ru = lang === 'ru';
  if (!showStatus) {
    // invisible mode: never show exact time, only an approximate label
    if (!lastSeen) return ru ? 'был(а) недавно' : 'last seen recently';
    const diff = Date.now() - new Date(lastSeen).getTime();
    if (diff < 60 * 60 * 1000) return ru ? 'был(а) час назад' : 'last seen an hour ago';
    if (diff >= 24 * 60 * 60 * 1000 && diff < 48 * 60 * 60 * 1000) return ru ? 'был(а) вчера' : 'last seen yesterday';
    return ru ? 'был(а) недавно' : 'last seen recently';
  }
  if (!lastSeen) return ru ? 'был(а) давно' : 'last seen a long time ago';
  const diff = Date.now() - new Date(lastSeen).getTime();
  if (diff < ONLINE_WINDOW_MS) return ru ? 'в сети' : 'online';
  if (diff > 7 * 24 * 60 * 60 * 1000) return ru ? 'был(а) давно' : 'last seen a long time ago';
  const d = new Date(lastSeen);
  const now = new Date();
  if (d.toDateString() === now.toDateString()) {
    const time = d.toLocaleTimeString(ru ? 'ru-RU' : 'en-US', { hour: '2-digit', minute: '2-digit' });
    return ru ? `был(а) в ${time}` : `last seen at ${time}`;
  }
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (d.toDateString() === yesterday.toDateString()) return ru ? 'был(а) вчера' : 'last seen yesterday';
  return ru ? 'был(а) недавно' : 'last seen recently';
}

/** Strict phone input: digits only, optional leading '+', max 11 (12 with '+'), autoformatted like +7 (999) 123-45-67. */
export function formatPhoneInput(raw: string): string {
  const plus = raw.trim().startsWith('+');
  const max = plus ? 12 : 11;
  const digits = raw.replace(/\D/g, '').slice(0, max);
  if (!digits) return plus ? '+' : '';
  let out = (plus ? '+' : '') + digits[0];
  if (digits.length > 1) out += ` (${digits.slice(1, 4)}`;
  if (digits.length > 4) out += `)`;
  if (digits.length > 4) out += ` ${digits.slice(4, 7)}`;
  if (digits.length > 7) out += `-${digits.slice(7, 9)}`;
  if (digits.length > 9) out += `-${digits.slice(9, 11)}`;
  return out;
}

/** Soft two-tone chime synthesized with the Web Audio API. */
export function playNotificationSound() {
  try {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new Ctx();
    const now = ctx.currentTime;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.18, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.7);
    gain.connect(ctx.destination);

    [880, 1174.7].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = freq;
      osc.connect(gain);
      osc.start(now + i * 0.12);
      osc.stop(now + 0.7);
    });

    setTimeout(() => ctx.close(), 1000);
  } catch {
    // sound is best-effort
  }
}

export function formatDuration(seconds: number): string {
  const s = Math.round(seconds);
  const m = Math.floor(s / 60);
  return `${m}:${String(s % 60).padStart(2, '0')}`;
}

export const dict = {
  ru: {
    login: 'Войти',
    register: 'Зарегистрироваться',
    nickname: 'Никнейм',
    email: 'Email',
    phone: 'Номер телефона',
    password: 'Пароль',
    currentPassword: 'Текущий пароль',
    newPassword: 'Новый пароль',
    loginBtn: 'Войти',
    registerBtn: 'Создать аккаунт',
    searchPlaceholder: 'Введите никнейм или email/телефон',
    findByPhone: 'Найти по номеру',
    findByEmail: 'Найти по email',
    enterPhone: 'Введите номер',
    enterEmail: 'Введите email',
    search: 'Поиск',
    deleteChats: 'Удалить чат(ы)',
    writeDeveloper: 'Написать разработчику',
    deleteSelected: 'Удалить выбранные',
    cancel: 'Отмена',
    logout: 'Выйти из аккаунта',
    theme: 'Тема',
    light: 'Светлая',
    dark: 'Темная',
    language: 'Язык',
    yourEmail: 'Ваша почта',
    yourPhone: 'Ваш номер телефона',
    changePassword: 'Изменить пароль',
    save: 'Сохранить',
    back: 'Назад',
    messagePlaceholder: 'Введите сообщение...',
    send: 'Отправить',
    noChats: 'Чатов пока нет. Найдите собеседника через поиск.',
    noResults: 'Ничего не найдено',
    notFound: 'Пользователь не найден',
    saved: 'Сохранено',
    loading: 'Загрузка...',
    chats: 'Чаты',
    selectChats: 'Выберите чаты для удаления',
    searchTitle: 'Поиск новых собеседников',
    uploading: 'Загрузка...',
    typeMessage: 'Сообщение',
    edit: 'Изменить',
    deleteChatFailed: 'Не удалось удалить чат',
    deleteChat: 'Удалить чат',
    deleteChatConfirm: 'Удалить переписку с этим пользователем?',
    createChannel: 'Создать канал',
    channelName: 'Название канала',
    channelDesc: 'Описание (необязательно)',
    create: 'Создать',
    myChannels: 'Мои каналы',
    channelCreated: 'Канал создан',
    findChannel: 'Найти канал',
    subscribeHint: 'Введите название канала',
    openChannel: 'Открыть',
    postPlaceholder: 'Новый пост...',
    publish: 'Опубликовать',
    onlyCreator: 'Посты может публиковать только создатель канала',
    reply: 'Ответить',
    editMsg: 'Изменить',
    deleteMsg: 'Удалить',
    pin: 'Закрепить',
    unpin: 'Открепить',
    edited: 'изменено',
    recording: 'Запись',
    voice: 'Голосовое сообщение',
    photo: 'Фото',
    online: 'в сети',
    replyTo: 'Ответ',
    deleteMsgConfirm: 'Удалить сообщение?',
    secretWord: 'Секретное слово для восстановления',
    secretWordHint: 'Например, любимый цвет или кличка питомца',
    forgotPassword: 'Забыли пароль?',
    resetIdentifier: 'Email или номер телефона',
    resetSecret: 'Ваше секретное слово',
    resetCheck: 'Проверить',
    newPasswordBtn: 'Установить новый пароль',
    resetOk: 'Слово принято. Задайте новый пароль',
    resetFail: 'Email/телефон или секретное слово не совпадают',
    about: 'О YouSoo',
    aboutAuthor: 'Создано: Маером Александром',
    aboutPurpose: 'Основное назначение: ускоренное и простое общение со знакомыми и друзьями',
    aboutVersion: 'Версия: 0.3.7',
    betaBadge: 'Beta',
    favorites: 'Избранное',
    notesPlaceholder: 'Заметка для себя...',
    forward: 'Переслать',
    forwarded: 'Переслано от',
    chooseChat: 'Выберите чат для пересылки',
    deleteMine: 'Удалить только у себя',
    deleteAll: 'Удалить у всех',
    videoNote: 'Видеокружок',
    videoTooLong: 'Максимум 15 секунд',
    searchInChat: 'Поиск по сообщениям',
    chatBackground: 'Фон чата',
    channelBadge: 'Канал',
    recordingVideo: 'Запись видео',
    installApp: 'Установить приложение',
    bioLabel: 'О себе (до 150 символов)',
    showPhone: 'Показывать номер телефона в профиле',
    createGroup: 'Создать группу',
    groupName: 'Название группы',
    groupAvatar: 'Аватарка группы',
    addMembers: 'Добавить участников',
    groupBadge: 'Группа',
    groupInfo: 'Информация о группе',
    members: 'Участники',
    removeMember: 'Удалить',
    addMember: 'Добавить',
    deletePost: 'Удалить пост',
    profilePhone: 'Телефон',
    profileBioEmpty: 'Пользователь пока не рассказал о себе',
    searchMembers: 'Поиск по никнейму или email',
    showStatus: 'Показывать статус «В сети»',
    recordingVoice: 'записывает голосовое...',
    recordingVideoNote: 'записывает видеосообщение...',
    typingLabel: 'печатает...',
    deleteGroup: 'Удалить группу',
    deleteChannel: 'Удалить канал',
    leaveGroup: 'Покинуть группу',
    unsubscribeChannel: 'Отписаться от канала',
    deleteConfirm: 'Вы уверены? Это действие необратимо.',
    editProfile: 'Редактировать',
    channelAvatar: 'Аватарка канала',
    subscribers: 'Подписчики',
    subscribe: 'Подписаться',
    subscribed: 'Вы подписаны',
  },
  en: {
    login: 'Sign in',
    register: 'Sign up',
    nickname: 'Nickname',
    email: 'Email',
    phone: 'Phone number',
    password: 'Password',
    currentPassword: 'Current password',
    newPassword: 'New password',
    loginBtn: 'Sign in',
    registerBtn: 'Create account',
    searchPlaceholder: 'Enter nickname or email/phone',
    findByPhone: 'Find by phone',
    findByEmail: 'Find by email',
    enterPhone: 'Enter phone number',
    enterEmail: 'Enter email',
    search: 'Search',
    deleteChats: 'Delete chat(s)',
    writeDeveloper: 'Write to developer',
    deleteSelected: 'Delete selected',
    cancel: 'Cancel',
    logout: 'Sign out',
    theme: 'Theme',
    light: 'Light',
    dark: 'Dark',
    language: 'Language',
    yourEmail: 'Your email',
    yourPhone: 'Your phone number',
    changePassword: 'Change password',
    save: 'Save',
    back: 'Back',
    messagePlaceholder: 'Type a message...',
    send: 'Send',
    noChats: 'No chats yet. Find someone via search.',
    noResults: 'Nothing found',
    notFound: 'User not found',
    saved: 'Saved',
    loading: 'Loading...',
    chats: 'Chats',
    selectChats: 'Select chats to delete',
    searchTitle: 'Find new people',
    uploading: 'Uploading...',
    typeMessage: 'Message',
    edit: 'Edit',
    deleteChatFailed: 'Failed to delete chat',
    deleteChat: 'Delete chat',
    deleteChatConfirm: 'Delete this conversation?',
    createChannel: 'Create channel',
    channelName: 'Channel name',
    channelDesc: 'Description (optional)',
    create: 'Create',
    myChannels: 'My channels',
    channelCreated: 'Channel created',
    findChannel: 'Find channel',
    subscribeHint: 'Enter channel name',
    openChannel: 'Open',
    postPlaceholder: 'New post...',
    publish: 'Publish',
    onlyCreator: 'Only the channel creator can publish posts',
    reply: 'Reply',
    editMsg: 'Edit',
    deleteMsg: 'Delete',
    pin: 'Pin',
    unpin: 'Unpin',
    edited: 'edited',
    recording: 'Recording',
    voice: 'Voice message',
    photo: 'Photo',
    online: 'online',
    replyTo: 'Reply',
    deleteMsgConfirm: 'Delete message?',
    secretWord: 'Recovery secret word',
    secretWordHint: 'E.g. favorite color or pet name',
    forgotPassword: 'Forgot password?',
    resetIdentifier: 'Email or phone number',
    resetSecret: 'Your secret word',
    resetCheck: 'Verify',
    newPasswordBtn: 'Set new password',
    resetOk: 'Word accepted. Set a new password',
    resetFail: 'Email/phone or secret word do not match',
    about: 'About YouSoo',
    aboutAuthor: 'Created by Maer Aleksandr',
    aboutPurpose: 'Purpose: fast and simple chatting with friends',
    aboutVersion: 'Version: 0.3.7',
    betaBadge: 'Beta',
    favorites: 'Favorites',
    notesPlaceholder: 'Note to self...',
    forward: 'Forward',
    forwarded: 'Forwarded from',
    chooseChat: 'Choose a chat to forward to',
    deleteMine: 'Delete for me',
    deleteAll: 'Delete for everyone',
    videoNote: 'Video message',
    videoTooLong: '15 seconds max',
    searchInChat: 'Search in chat',
    chatBackground: 'Chat background',
    channelBadge: 'Channel',
    recordingVideo: 'Recording video',
    installApp: 'Install app',
    bioLabel: 'About me (up to 150 characters)',
    showPhone: 'Show my phone number on my profile',
    createGroup: 'Create group',
    groupName: 'Group name',
    groupAvatar: 'Group avatar',
    addMembers: 'Add members',
    groupBadge: 'Group',
    groupInfo: 'Group info',
    members: 'Members',
    removeMember: 'Remove',
    addMember: 'Add',
    deletePost: 'Delete post',
    profilePhone: 'Phone',
    profileBioEmpty: 'This user has not written anything about themselves yet',
    searchMembers: 'Search by nickname or email',
    showStatus: 'Show my “online” status',
    recordingVoice: 'recording a voice message...',
    recordingVideoNote: 'recording a video message...',
    typingLabel: 'typing...',
    deleteGroup: 'Delete group',
    deleteChannel: 'Delete channel',
    leaveGroup: 'Leave group',
    unsubscribeChannel: 'Unsubscribe',
    deleteConfirm: 'Are you sure? This cannot be undone.',
    editProfile: 'Edit',
    channelAvatar: 'Channel avatar',
    subscribers: 'Subscribers',
    subscribe: 'Subscribe',
    subscribed: 'Subscribed',
  },
} as const;

export type Dict = { [K in keyof (typeof dict)['ru']]: string };
