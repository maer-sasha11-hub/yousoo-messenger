import { useEffect, useState } from 'react';
import { MessageCircle, Loader2, KeyRound } from 'lucide-react';
import { supabase, dict, formatPhoneInput, type Language } from '@/lib/supabase';

interface Props {
  lang: Language;
}

type View = 'auth' | 'forgot' | 'reset';

export default function AuthScreen({ lang }: Props) {
  const t = dict[lang];
  const [view, setView] = useState<View>('auth');
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [nickname, setNickname] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [secretWord, setSecretWord] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // reset flow
  const [resetIdentifier, setResetIdentifier] = useState('');
  const [resetSecret, setResetSecret] = useState('');
  const [resetVerified, setResetVerified] = useState(false);
  const [resetEmail, setResetEmail] = useState('');

  useEffect(() => {
    setError(null);
    setNotice(null);
  }, [mode, view]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      if (mode === 'register') {
        if (!nickname.trim()) {
          setError(lang === 'ru' ? 'Укажите никнейм' : 'Enter a nickname');
          return;
        }
        if (!secretWord.trim()) {
          setError(lang === 'ru' ? 'Придумайте секретное слово для восстановления' : 'Enter a recovery secret word');
          return;
        }
        const { error: err } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            data: { nickname: nickname.trim(), phone: phone.trim(), secret_word: secretWord.trim() },
          },
        });
        if (err) throw err;
        setNotice(
          lang === 'ru'
            ? 'Аккаунт создан. Если вход не произошел автоматически — войдите.'
            : 'Account created. Sign in if not logged in automatically.'
        );
        setMode('login');
      } else {
        const identifier = email.trim();
        let loginEmail = identifier;
        if (!identifier.includes('@')) {
          const { data: loginEmailData, error: pErr } = await supabase.rpc('find_login_email', {
            p_phone: identifier,
          });
          if (pErr) throw pErr;
          const resolved = (loginEmailData as string | null) ?? null;
          if (!resolved) {
            setError(
              lang === 'ru' ? 'Пользователь с таким номером не найден' : 'No user with this phone number'
            );
            return;
          }
          loginEmail = resolved;
        }
        const { error: err } = await supabase.auth.signInWithPassword({ email: loginEmail, password });
        if (err) throw err;
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      setError(
        message.includes('Invalid login')
          ? lang === 'ru'
            ? 'Неверный email/телефон или пароль'
            : 'Wrong email/phone or password'
          : message.includes('already registered')
          ? lang === 'ru'
            ? 'Пользователь уже зарегистрирован'
            : 'User already registered'
          : message
      );
    } finally {
      setBusy(false);
    }
  };

  const checkSecret = async () => {
    setError(null);
    setBusy(true);
    try {
      const id = resetIdentifier.trim();
      if (!id.includes('@')) {
        const { data: emailData } = await supabase.rpc('find_login_email', { p_phone: id });
        const resolved = (emailData as string | null) ?? null;
        if (!resolved) {
          setError(t.resetFail);
          return;
        }
        setResetEmail(resolved);
      }
      const { data: ok, error } = await supabase.rpc('verify_secret_word', {
        identifier: id,
        secret: resetSecret.trim(),
      });
      if (error) throw error;
      if (ok) {
        setResetVerified(true);
        setNotice(t.resetOk);
      } else {
        setError(t.resetFail);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const setNewPassword = async () => {
    setError(null);
    setBusy(true);
    try {
      // sign in temporarily is not possible without the old password;
      // use admin-less flow: sign in with a temporary session is unavailable,
      // so we update via the reset session trick: require sign-in after verify.
      // Simplest secure path: update the auth user after confirming identity via secret.
      const targetEmail = resetEmail || resetIdentifier.trim();
      // Sign in is impossible without the password; instead verify again and update directly.
      const { data: ok } = await supabase.rpc('verify_secret_word', {
        identifier: targetEmail,
        secret: resetSecret.trim(),
      });
      if (!ok) {
        setError(t.resetFail);
        return;
      }
      // password update requires a session; use signInWithPassword fallback
      // -> not possible; so we use the supabase auth reset via admin function:
      // To stay serverless (no edge function), we re-verify and set through a
      // dedicated SECURITY DEFINER RPC.
      const { data: updated, error: upErr } = await supabase.rpc('reset_password_with_secret', {
        identifier: targetEmail,
        secret: resetSecret.trim(),
        new_password: password,
      });
      if (upErr) throw upErr;
      if (updated) {
        setNotice(lang === 'ru' ? 'Пароль изменен. Войдите с новым паролем.' : 'Password changed. Sign in with the new password.');
        setView('auth');
        setMode('login');
        setResetVerified(false);
        setResetSecret('');
        setResetIdentifier('');
        setPassword('');
      } else {
        setError(t.resetFail);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const inputCls =
    'w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-4 py-3 text-sm text-slate-900 dark:text-slate-100 placeholder-slate-400 outline-none transition focus:border-cyan-500 focus:ring-2 focus:ring-cyan-500/20';

  // ---------- forgot / reset view ----------
  if (view === 'forgot' || view === 'reset') {
    return (
      <div className="min-h-[100dvh] flex items-center justify-center bg-gradient-to-br from-sky-50 via-white to-cyan-50 dark:from-slate-900 dark:via-slate-900 dark:to-slate-800 px-4">
        <div className="w-full max-w-md">
          <div className="flex flex-col items-center mb-8">
            <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-cyan-500 to-sky-500 flex items-center justify-center shadow-lg shadow-cyan-500/25 mb-4">
              <KeyRound className="w-8 h-8 text-white" />
            </div>
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">{t.forgotPassword}</h1>
          </div>

          <div className="bg-white dark:bg-slate-800/80 rounded-2xl shadow-xl shadow-slate-200/60 dark:shadow-black/30 border border-slate-100 dark:border-slate-700 p-6 sm:p-8">
            {!resetVerified ? (
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    {t.resetIdentifier}
                  </label>
                  <input
                    className={inputCls}
                    value={resetIdentifier}
                    onChange={(e) => setResetIdentifier(e.target.value)}
                    placeholder="you@example.com / +7 900 000-00-00"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    {t.resetSecret}
                  </label>
                  <input
                    className={inputCls}
                    value={resetSecret}
                    onChange={(e) => setResetSecret(e.target.value)}
                    type="text"
                  />
                </div>
                <button
                  onClick={checkSecret}
                  disabled={busy || !resetIdentifier.trim() || !resetSecret.trim()}
                  className="w-full flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 to-sky-500 py-3 px-2.5 text-xs sm:text-sm font-semibold text-white shadow-lg shadow-cyan-500/25 hover:brightness-105 transition disabled:opacity-60"
                >
                  {busy && <Loader2 className="w-4 h-4 animate-spin" />}
                  {t.resetCheck}
                </button>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="rounded-xl bg-cyan-50 dark:bg-cyan-900/30 border border-cyan-200 dark:border-cyan-800 px-4 py-3 text-sm text-cyan-700 dark:text-cyan-300">
                  {t.resetOk}
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    {t.newPassword}
                  </label>
                  <input
                    className={inputCls}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    type="password"
                    minLength={6}
                  />
                </div>
                <button
                  onClick={setNewPassword}
                  disabled={busy || password.length < 6}
                  className="w-full flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 to-sky-500 py-3 px-2.5 text-xs sm:text-sm font-semibold text-white shadow-lg shadow-cyan-500/25 hover:brightness-105 transition disabled:opacity-60"
                >
                  {busy && <Loader2 className="w-4 h-4 animate-spin" />}
                  {t.newPasswordBtn}
                </button>
              </div>
            )}

            {error && (
              <div className="mt-4 rounded-xl bg-red-50 dark:bg-red-900/30 border border-red-200 dark:border-red-800 px-4 py-3 text-sm text-red-600 dark:text-red-300">
                {error}
              </div>
            )}

            <button
              onClick={() => setView('auth')}
              className="mt-4 text-sm font-semibold text-cyan-600 dark:text-cyan-400 hover:underline"
            >
              ← {t.back}
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ---------- auth view ----------
  return (
    <div className="min-h-[100dvh] flex items-center justify-center bg-gradient-to-br from-sky-50 via-white to-cyan-50 dark:from-slate-900 dark:via-slate-900 dark:to-slate-800 px-4">
      <div className="w-full max-w-md">
        <div className="flex flex-col items-center mb-8">
          <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-cyan-500 to-sky-500 flex items-center justify-center shadow-lg shadow-cyan-500/25 mb-4">
            <MessageCircle className="w-8 h-8 text-white" />
          </div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">YouSoo</h1>
        </div>

        <div className="bg-white dark:bg-slate-800/80 rounded-2xl shadow-xl shadow-slate-200/60 dark:shadow-black/30 border border-slate-100 dark:border-slate-700 p-6 sm:p-8">
          <div className="grid grid-cols-2 gap-1.5 sm:gap-2 bg-sky-50 dark:bg-slate-900/60 rounded-xl p-1.5 mb-6">
            {(['login', 'register'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMode(m)}
                className={`py-2.5 rounded-lg text-xs sm:text-sm font-semibold px-2.5 transition-all duration-200 ${
                  mode === m
                    ? 'bg-gradient-to-r from-cyan-500 to-sky-500 text-white shadow-md shadow-cyan-500/25'
                    : 'text-slate-500 dark:text-slate-400 hover:text-cyan-600 dark:hover:text-cyan-400'
                }`}
              >
                {m === 'login' ? t.login : t.register}
              </button>
            ))}
          </div>

          <form onSubmit={submit} className="space-y-4">
            {mode === 'register' && (
              <>
                <div>
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    {t.nickname}
                  </label>
                  <input
                    className={inputCls}
                    value={nickname}
                    onChange={(e) => setNickname(e.target.value)}
                    placeholder="Иван"
                    required
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    {t.phone}
                  </label>
                  <input
                    className={inputCls}
                    value={phone}
                    onChange={(e) => setPhone(formatPhoneInput(e.target.value))}
                    placeholder="+7 (900) 000-00-00"
                    type="tel"
                    inputMode="tel"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    {t.secretWord} <span className="text-red-500">*</span>
                  </label>
                  <input
                    className={inputCls}
                    value={secretWord}
                    onChange={(e) => setSecretWord(e.target.value)}
                    placeholder={t.secretWordHint}
                    required
                  />
                </div>
              </>
            )}
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                {mode === 'login'
                  ? lang === 'ru'
                    ? 'Email или номер телефона'
                    : 'Email or phone number'
                  : t.email}
              </label>
              <input
                className={inputCls}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                type="text"
                required
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                {t.password}
              </label>
              <input
                className={inputCls}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                type="password"
                required
                minLength={6}
              />
            </div>

            {error && (
              <div className="rounded-xl bg-red-50 dark:bg-red-900/30 border border-red-200 dark:border-red-800 px-4 py-3 text-sm text-red-600 dark:text-red-300">
                {error}
              </div>
            )}
            {notice && (
              <div className="rounded-xl bg-cyan-50 dark:bg-cyan-900/30 border border-cyan-200 dark:border-cyan-800 px-4 py-3 text-sm text-cyan-700 dark:text-cyan-300">
                {notice}
              </div>
            )}

            <button
              type="submit"
              disabled={busy}
              className="w-full flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 to-sky-500 py-3 px-2.5 text-xs sm:text-sm font-semibold text-white shadow-lg shadow-cyan-500/25 hover:brightness-105 active:scale-[0.98] transition disabled:opacity-60 disabled:cursor-not-allowed truncate"
            >
              {busy && <Loader2 className="w-4 h-4 animate-spin" />}
              {mode === 'login' ? t.loginBtn : t.registerBtn}
            </button>

            {mode === 'login' && (
              <button
                type="button"
                onClick={() => setView('forgot')}
                className="w-full text-center text-sm font-medium text-cyan-600 dark:text-cyan-400 hover:underline"
              >
                {t.forgotPassword}
              </button>
            )}
          </form>
        </div>
      </div>
    </div>
  );
}
