import { useState, useEffect } from 'react';
import { supabase, type Language, type Profile, type ChatBackground } from '@/lib/supabase';
import { useTheme } from '@/lib/i18n';
import { usePresence } from '@/lib/presence';
import AuthScreen from '@/components/AuthScreen';
import Messenger from '@/components/Messenger';

export default function App() {
  const { theme, setTheme } = useTheme();
  const [lang, setLang] = useState<Language>(() =>
    localStorage.getItem('messenger-lang') === 'en' ? 'en' : 'ru'
  );
  const [session, setSession] = useState<boolean | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [chatBackground, setChatBackground] = useState<ChatBackground>(
    () => (localStorage.getItem('yousoo-bg') as ChatBackground) || 'white'
  );

  usePresence(profile?.id ?? null, profile?.show_status ?? true);

  useEffect(() => {
    localStorage.setItem('yousoo-bg', chatBackground);
  }, [chatBackground]);

  useEffect(() => {
    localStorage.setItem('messenger-lang', lang);
  }, [lang]);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      if (data.session) {
        setSession(true);
      } else {
        setSession(false);
      }
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      (async () => {
        setSession(!!session);
        if (!session) {
          setProfile(null);
        }
      })();
    });

    return () => subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!session) return;
    let active = true;

    const loadProfile = async () => {
      const { data: userData } = await supabase.auth.getUser();
      const user = userData.user;
      if (!user || !active) return;

      const { data, error } = await supabase.from('profiles').select('*').eq('id', user.id).maybeSingle();
      if (!active) return;

      if (data) {
        setProfile(data as Profile);
      } else if (error) {
        console.error(error);
      }
    };

    loadProfile();

    const channel = supabase
      .channel('my-profile')
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'profiles' }, (payload) => {
        const row = payload.new as { id?: string };
        if (row?.id && profile?.id && row.id !== profile.id) return;
        loadProfile();
      })
      .subscribe();

    return () => {
      active = false;
      supabase.removeChannel(channel);
    };
  }, [session, profile?.id]);

  const logout = async () => {
    await supabase.auth.signOut();
    setSession(false);
    setProfile(null);
  };

  if (session === null || (session && !profile)) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-sky-50 via-white to-cyan-50 dark:from-slate-900 dark:to-slate-800">
        <div className="w-10 h-10 rounded-full border-4 border-cyan-200 border-t-cyan-500 animate-spin" />
      </div>
    );
  }

  if (!session) {
    return <AuthScreen lang={lang} />;
  }

  return (
    <Messenger
      myId={profile!.id}
      myProfile={profile!}
      lang={lang}
      theme={theme}
      chatBackground={chatBackground}
      onBackgroundChange={setChatBackground}
      onThemeChange={setTheme}
      onLangChange={setLang}
      onLogout={logout}
    />
  );
}
