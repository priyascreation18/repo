import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase, uid } from './supabase';

/**
 * Fetches data, refetches when any of `tables` changes (Supabase Realtime),
 * and again after reconnecting or returning to the tab.
 */
export function useLive<T>(load: () => PromiseLike<T>, deps: unknown[], tables: string[] = []) {
  const [data, setData] = useState<T>();
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const loadRef = useRef(load);
  loadRef.current = load;
  const latest = useRef(0);

  const reload = useCallback(async () => {
    const n = ++latest.current;
    try {
      const result = await loadRef.current();
      if (n === latest.current) { setData(() => result); setError(''); }
    } catch (e) {
      if (n === latest.current) setError((e as Error).message || 'Something went wrong.');
    } finally {
      if (n === latest.current) setLoading(false);
    }
  }, []);

  useEffect(() => { setLoading(true); reload(); }, deps); // eslint-disable-line

  useEffect(() => {
    if (!tables.length) return;
    let timer: number | undefined;
    const soon = () => { clearTimeout(timer); timer = window.setTimeout(reload, 250); };
    const channel = supabase.channel(`live-${uid()}`);
    tables.forEach((table) => channel.on('postgres_changes', { event: '*', schema: 'public', table }, soon));
    channel.subscribe((status) => { if (status === 'SUBSCRIBED') soon(); });
    const visible = () => { if (document.visibilityState === 'visible') soon(); };
    window.addEventListener('online', soon);
    document.addEventListener('visibilitychange', visible);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('online', soon);
      document.removeEventListener('visibilitychange', visible);
      supabase.removeChannel(channel);
    };
  }, [tables.join()]); // eslint-disable-line

  return { data, error, loading, reload };
}

/** Throws on Supabase errors so useLive can show them. */
export function unwrap<T>({ data, error }: { data: T; error: { message: string } | null }): T {
  if (error) throw new Error(error.message);
  return data;
}
