import { useEffect } from 'react';
import { supabase } from '@/lib/supabase';

/**
 * Keeps the current user's last_seen fresh while the app is open.
 * When the user hides their online status, heartbeats stop, so other
 * users always see "last seen recently".
 */
export function usePresence(userId: string | null, showStatus = true) {
  useEffect(() => {
    if (!userId || !showStatus) return;
    const beat = () =>
      supabase.from('profiles').update({ last_seen: new Date().toISOString() }).eq('id', userId);
    beat();
    const id = setInterval(beat, 30 * 1000);
    return () => clearInterval(id);
  }, [userId, showStatus]);
}
