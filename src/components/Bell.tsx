import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../lib/app';
import { supabase } from '../lib/supabase';
import { unwrap, useLive } from '../lib/useLive';
import { day } from '../lib/util';

interface Note { id: string; message: string; kind: 'account' | 'admin-requests' | 'admin-inquiries' | 'admin-orders' | 'order'; is_read: boolean; created_at: string }
const PATHS = { account: '/profile', 'admin-requests': '/admin/requests', 'admin-inquiries': '/admin/inquiries', 'admin-orders': '/admin/orders', order: '/profile' };

export default function Bell() {
  const { session, toast } = useApp();
  const uid = session?.user.id;
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  const seen = useRef<Set<string> | null>(null);
  const box = useRef<HTMLDivElement>(null);

  const { data, reload } = useLive(async () =>
    unwrap(await supabase.from('notifications').select('*').order('created_at', { ascending: false }).limit(20)) as Note[],
    [uid], ['notifications']);

  // Pop a toast when a new notification arrives while the site is open.
  useEffect(() => {
    if (!data) return;
    if (seen.current) data.filter((n) => !n.is_read && !seen.current!.has(n.id)).forEach((n) => toast(n.message));
    seen.current = new Set(data.map((n) => n.id));
  }, [data]); // eslint-disable-line

  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('pointerdown', away);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('pointerdown', away); document.removeEventListener('keydown', esc); };
  }, [open]);

  const unread = data?.filter((n) => !n.is_read).length ?? 0;
  async function openNote(n: Note) {
    setOpen(false);
    if (!n.is_read) await supabase.from('notifications').update({ is_read: true }).eq('id', n.id);
    navigate(PATHS[n.kind]);
    reload();
  }
  async function readAll() {
    await supabase.from('notifications').update({ is_read: true }).eq('is_read', false);
    reload();
  }

  return (
    <div ref={box} className="relative">
      <button type="button" className="btn-line relative !px-3" aria-expanded={open} aria-label={`Notifications, ${unread} unread`} onClick={() => setOpen(!open)}>
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M6 9a6 6 0 1 1 12 0c0 6 2.5 7 2.5 7h-17S6 15 6 9ZM10 20a2 2 0 0 0 4 0" />
        </svg>
        {unread > 0 && <span className="absolute -top-1.5 -right-1.5 grid h-5 min-w-5 place-items-center rounded-full bg-rose px-1 text-xs font-bold text-night">{unread}</span>}
      </button>
      {open && (
        <div className="fixed top-16 right-3 left-3 z-50 rounded-2xl border border-silver/20 bg-panel p-3 shadow-2xl sm:absolute sm:top-full sm:right-0 sm:left-auto sm:mt-2 sm:w-96">
          <div className="flex items-center justify-between px-2 pb-2">
            <strong className="font-display text-lg">Notifications</strong>
            {unread > 0 && <button className="cursor-pointer text-sm text-rose underline" onClick={readAll}>Mark all as read</button>}
          </div>
          {!data?.length ? <p className="px-2 py-6 text-center text-sm text-silver">Nothing new yet. Updates about your requests will show here.</p> : (
            <ul className="max-h-[60vh] space-y-1 overflow-y-auto">
              {data.map((n) => (
                <li key={n.id}>
                  <button className={`w-full cursor-pointer rounded-xl p-3 text-left hover:bg-deep ${n.is_read ? 'text-silver' : 'bg-deep/60'}`} onClick={() => openNote(n)}>
                    <span className="flex items-start gap-2">
                      {!n.is_read && <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-rose" />}
                      <span className="text-sm">{n.message}<span className="mt-1 block text-xs text-silver">{day(n.created_at)}</span></span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
