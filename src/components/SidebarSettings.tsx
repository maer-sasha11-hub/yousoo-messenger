import { useState } from 'react';
import {
  Mail,
  Phone,
  Sun,
  Moon,
  KeyRound,
  Languages,
  LogOut,
  Loader2,
  ChevronDown,
  Check,
  Palette,
  UserRound,
  Eye,
} from 'lucide-react';
import { supabase, dict, CHAT_BACKGROUNDS, formatPhoneInput, type Dict, type Language, type Profile, type ChatBackground } from '@/lib/supabase';
import type { Theme } from '@/lib/i18n';

interface Props {
  profile: Profile;
  lang: Language;
  theme: Theme;
  chatBackground: ChatBackground;
  onBackgroundChange: (b: ChatBackground) => void;
  onThemeChange: (t: Theme) => void;
  onLangChange: (l: Language) => void;
  onLogout: () => void;
  onProfileUpdated: (p: Profile) => void;
}

const inputCls =
  'w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder-slate-400 outline-none transition focus:border-cyan-500 focus:ring-2 focus:ring-cyan-500/20';

function Row({ icon, label, children }: { icon: React.ReactNode; label: string; children: React.ReactNode }) {
  return (
    <div className="px-4 py-3">
      <div className="flex items-center gap-2.5 text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-200 mb-2">
        <span className="text-cyan-600 dark:text-cyan-400 shrink-0">{icon}</span>
        <span className="min-w-0">{label}</span>
      </div>
      {children}
    </div>
  );
}

function EditableRow({
  value,
  placeholder,
  type,
  display,
  editLabel,
  onSave,
  t,
  maxLength,
  phoneFormat,
}: {
  value: string;
  placeholder: string;
  type: string;
  display: string;
  editLabel: string;
  onSave: (v: string) => Promise<void>;
  t: Dict;
  maxLength?: number;
  phoneFormat?: boolean;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  if (!editing) {
    return (
      <button
        onClick={() => {
          setDraft(value);
          setEditing(true);
        }}
        className="w-full flex items-center justify-between gap-2 rounded-xl bg-sky-50 dark:bg-slate-900 px-3 py-2 text-sm text-slate-600 dark:text-slate-300 hover:bg-sky-100 dark:hover:bg-slate-700 transition text-left"
      >
        <span className="truncate">{display}</span>
        <span className="text-cyan-600 dark:text-cyan-400 text-xs font-semibold shrink-0">{editLabel}</span>
      </button>
    );
  }

  return (
    <div className="space-y-2">
      <input
        className={inputCls}
        value={draft}
        onChange={(e) => setDraft(phoneFormat ? formatPhoneInput(e.target.value) : e.target.value)}
        type={type}
        placeholder={placeholder}
        maxLength={maxLength}
        inputMode={phoneFormat ? 'tel' : undefined}
      />
      {err && <p className="text-xs text-red-500">{err}</p>}
      <div className="flex gap-2">
        <button
          onClick={async () => {
            setBusy(true);
            setErr(null);
            try {
              await onSave(draft);
              setEditing(false);
              setDone(true);
              setTimeout(() => setDone(false), 2000);
            } catch (e) {
              setErr(e instanceof Error ? e.message : String(e));
            } finally {
              setBusy(false);
            }
          }}
          disabled={busy}
          className="flex-1 flex items-center justify-center gap-1.5 rounded-xl bg-cyan-500 py-2 text-xs font-semibold text-white hover:bg-cyan-600 transition disabled:opacity-60"
        >
          {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : done ? <Check className="w-3.5 h-3.5" /> : null}
          {done ? t.saved : t.save}
        </button>
        <button
          onClick={() => setEditing(false)}
          className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 transition"
        >
          {t.cancel}
        </button>
      </div>
    </div>
  );
}

function PasswordRow({ t }: { t: Dict }) {
  const [open, setOpen] = useState(false);
  const [next, setNext] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const save = async () => {
    setBusy(true);
    setErr(null);
    try {
      const { error } = await supabase.auth.updateUser({ password: next });
      if (error) throw error;
      setOpen(false);
      setNext('');
      setDone(true);
      setTimeout(() => setDone(false), 2000);
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <button
        onClick={() => setOpen(!open)}
        className="w-full flex items-center justify-between gap-2 rounded-xl bg-sky-50 dark:bg-slate-900 px-3 py-2 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-sky-100 dark:hover:bg-slate-700 transition"
      >
        {t.changePassword}
        <ChevronDown className={`w-4 h-4 text-cyan-600 dark:text-cyan-400 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div className="mt-2 space-y-2">
          <input
            className={inputCls}
            type="password"
            value={next}
            onChange={(e) => setNext(e.target.value)}
            placeholder={t.newPassword}
          />
          {err && <p className="text-xs text-red-500">{err}</p>}
          <button
            onClick={save}
            disabled={busy || next.length < 6}
            className="w-full flex items-center justify-center gap-1.5 rounded-xl bg-cyan-500 py-2 text-xs font-semibold text-white hover:bg-cyan-600 transition disabled:opacity-60"
          >
            {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : done ? <Check className="w-3.5 h-3.5" /> : null}
            {done ? t.saved : t.save}
          </button>
        </div>
      )}
    </div>
  );
}

export default function SidebarSettings({
  profile,
  lang,
  theme,
  chatBackground,
  onBackgroundChange,
  onThemeChange,
  onLangChange,
  onLogout,
  onProfileUpdated,
}: Props) {
  const t = dict[lang];

  const saveEmail = async (v: string) => {
    const { error } = await supabase.auth.updateUser({ email: v });
    if (error) throw error;
  };

  const savePhone = async (v: string) => {
    const { error } = await supabase.from('profiles').update({ phone: v || null }).eq('id', profile.id);
    if (error) throw error;
    onProfileUpdated({ ...profile, phone: v || null });
  };

  const saveBio = async (v: string) => {
    const bio = v.slice(0, 150);
    const { error } = await supabase.from('profiles').update({ bio }).eq('id', profile.id);
    if (error) throw error;
    onProfileUpdated({ ...profile, bio });
  };

  const toggleShowPhone = async () => {
    const show_phone = !profile.show_phone;
    const { error } = await supabase.from('profiles').update({ show_phone }).eq('id', profile.id);
    if (error) {
      alert(error.message);
      return;
    }
    onProfileUpdated({ ...profile, show_phone });
  };

  const toggleShowStatus = async () => {
    const show_status = !profile.show_status;
    const { error } = await supabase.from('profiles').update({ show_status }).eq('id', profile.id);
    if (error) {
      alert(error.message);
      return;
    }
    onProfileUpdated({ ...profile, show_status });
    if (!show_status) {
      await supabase.from('profiles').update({ last_seen: null }).eq('id', profile.id);
    }
  };

  return (
    <div className="flex flex-col divide-y divide-slate-100 dark:divide-slate-700/60">
      <Row icon={<Mail className="w-4 h-4" />} label={t.yourEmail}>
        <EditableRow
          value={profile.email}
          display={profile.email}
          placeholder="you@example.com"
          type="email"
          editLabel={t.edit}
          onSave={saveEmail}
          t={t}
        />
      </Row>

      <Row icon={<Phone className="w-4 h-4" />} label={t.yourPhone}>
        <EditableRow
          value={profile.phone ?? ''}
          display={profile.phone || '—'}
          placeholder="+7 (900) 000-00-00"
          type="tel"
          editLabel={t.edit}
          onSave={savePhone}
          t={t}
          phoneFormat
        />
      </Row>

      <Row icon={<UserRound className="w-4 h-4" />} label={t.bioLabel}>
        <EditableRow
          value={profile.bio ?? ''}
          display={profile.bio?.trim() ? profile.bio : '—'}
          placeholder={t.bioLabel}
          type="text"
          editLabel={t.edit}
          onSave={saveBio}
          t={t}
          maxLength={150}
        />
      </Row>

      <Row icon={<Eye className="w-4 h-4" />} label={t.showStatus}>
        <button
          role="switch"
          aria-checked={profile.show_status}
          onClick={toggleShowStatus}
          className={`relative w-12 h-7 rounded-full transition-colors ${
            profile.show_status ? 'bg-cyan-500' : 'bg-slate-300 dark:bg-slate-600'
          }`}
        >
          <span
            className={`absolute top-1 left-1 w-5 h-5 rounded-full bg-white shadow transition-transform ${
              profile.show_status ? 'translate-x-5' : ''
            }`}
          />
        </button>
      </Row>

      <Row icon={<Eye className="w-4 h-4" />} label={t.showPhone}>
        <button
          role="switch"
          aria-checked={profile.show_phone}
          onClick={toggleShowPhone}
          className={`relative w-12 h-7 rounded-full transition-colors ${
            profile.show_phone ? 'bg-cyan-500' : 'bg-slate-300 dark:bg-slate-600'
          }`}
        >
          <span
            className={`absolute top-1 left-1 w-5 h-5 rounded-full bg-white shadow transition-transform ${
              profile.show_phone ? 'translate-x-5' : ''
            }`}
          />
        </button>
      </Row>

      <Row icon={theme === 'light' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />} label={t.theme}>
        <div className="grid grid-cols-2 gap-2 bg-sky-50 dark:bg-slate-900 rounded-xl p-1">
          {(['light', 'dark'] as const).map((th) => (
            <button
              key={th}
              onClick={() => onThemeChange(th)}
              className={`flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-xs font-semibold transition ${
                theme === th
                  ? 'bg-gradient-to-r from-cyan-500 to-sky-500 text-white shadow'
                  : 'text-slate-500 dark:text-slate-400 hover:text-cyan-600 dark:hover:text-cyan-400'
              }`}
            >
              {th === 'light' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
              {th === 'light' ? t.light : t.dark}
            </button>
          ))}
        </div>
      </Row>

      <Row icon={<Palette className="w-4 h-4" />} label={t.chatBackground}>
        <div className="grid grid-cols-1 gap-1.5">
          {CHAT_BACKGROUNDS.map((bg) => (
            <button
              key={bg.id}
              onClick={() => onBackgroundChange(bg.id)}
              className={`flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-xs font-medium transition border ${
                chatBackground === bg.id
                  ? 'bg-cyan-50 dark:bg-cyan-900/30 border-cyan-300 dark:border-cyan-700 text-cyan-700 dark:text-cyan-300'
                  : 'bg-sky-50 dark:bg-slate-900 border-transparent text-slate-600 dark:text-slate-300 hover:bg-sky-100'
              }`}
            >
              {lang === 'ru' ? bg.ru : bg.en}
              {chatBackground === bg.id && <Check className="w-3.5 h-3.5" />}
            </button>
          ))}
        </div>
      </Row>

      <Row icon={<KeyRound className="w-4 h-4" />} label={t.changePassword}>
        <PasswordRow t={t} />
      </Row>

      <Row icon={<Languages className="w-4 h-4" />} label={t.language}>
        <div className="grid grid-cols-2 gap-2 bg-sky-50 dark:bg-slate-900 rounded-xl p-1">
          {(['ru', 'en'] as const).map((l) => (
            <button
              key={l}
              onClick={() => onLangChange(l)}
              className={`py-1.5 rounded-lg text-xs font-semibold transition ${
                lang === l
                  ? 'bg-gradient-to-r from-cyan-500 to-sky-500 text-white shadow'
                  : 'text-slate-500 dark:text-slate-400 hover:text-cyan-600 dark:hover:text-cyan-400'
              }`}
            >
              {l === 'ru' ? 'Русский' : 'English'}
            </button>
          ))}
        </div>
      </Row>

      <div className="p-4">
        <button
          onClick={onLogout}
          className="w-full flex items-center justify-center gap-2 rounded-xl border border-red-200 dark:border-red-900/50 bg-red-50 dark:bg-red-900/20 py-2.5 px-2.5 text-xs sm:text-sm font-semibold text-red-600 dark:text-red-400 hover:bg-red-100 dark:hover:bg-red-900/40 transition"
        >
          <LogOut className="w-4 h-4" />
          {t.logout}
        </button>
      </div>
    </div>
  );
}
