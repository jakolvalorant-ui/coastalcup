import { useEffect, useCallback, useRef } from 'react';
import { supabase, isSupabaseRealtimeEnabled } from '../lib/supabase';

const POLL_INTERVAL = 3000;

export function useRealtime(fetchFn, deps = [], enabled = true) {
  const intervalRef = useRef(null);
  const fetchRef = useRef(fetchFn);
  fetchRef.current = fetchFn;

  const refresh = useCallback(async () => {
    if (!enabled) return;
    try {
      await fetchRef.current();
    } catch (e) {
      console.warn('Realtime refresh failed', e);
    }
  }, [enabled]);

  useEffect(() => {
    if (!enabled) return;
    refresh();

    if (isSupabaseRealtimeEnabled()) {
      const tables = ['orders', 'menu_items', 'inventory_items', 'notifications', 'customers'];
      const channels = tables.map((table) =>
        supabase
          .channel(`cc-${table}`)
          .on('postgres_changes', { event: '*', schema: 'public', table }, () => refresh())
          .subscribe()
      );
      return () => channels.forEach((ch) => supabase.removeChannel(ch));
    }

    intervalRef.current = setInterval(refresh, POLL_INTERVAL);
    return () => clearInterval(intervalRef.current);
  }, [refresh, enabled, ...deps]);

  return { refresh };
}

export function useSupabaseRealtime(table, onChange, enabled = true) {
  useEffect(() => {
    if (!supabase || !enabled) return;
    const channel = supabase
      .channel(`${table}-changes`)
      .on('postgres_changes', { event: '*', schema: 'public', table }, onChange)
      .subscribe();
    return () => supabase.removeChannel(channel);
  }, [table, enabled]);
}
