import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import type { Session } from '@supabase/supabase-js';
import { supabase } from './supabase';
import { unwrap, useLive } from './useLive';
import type { Profile, Settings } from './types';

// Used wherever the matching field in Admin > Settings is left empty.
const DEFAULTS: Settings = {
  festival: 'none',
  business_name: 'Handmade Art Studio', site_url: '', artist_name: '', whatsapp_number: '', phone_number: '',
  email: '', about_text: `This is a small studio where every piece is poured and finished by hand. Resin, pigment and a little patience come together in wall art, trays, coasters and keepsakes.

No two pours flow the same way, so each artwork carries its own colours, movement and shine.

Have a colour, a memory or a gift in mind? Share your idea and we will shape a piece around it.`, social_links: {},
  banner_title: 'Handcrafted Art, Made With Love.', banner_subtitle: 'One-of-a-kind pieces, poured and finished by hand.',
};

function withDefaults(saved?: Settings): Settings {
  const filled = Object.entries(saved ?? {}).filter(([, v]) => v !== '' && v != null);
  return { ...DEFAULTS, ...Object.fromEntries(filled) };
}

interface Ctx {
  session: Session | null; profile: Profile | null; authReady: boolean; settings: Settings;
  wishlist: Set<string>; toggleWish: (id: string) => Promise<void>;
  toast: (msg: string, bad?: boolean) => void; signOut: () => Promise<void>;
}
const AppContext = createContext<Ctx>(null!);
export const useApp = () => useContext(AppContext);

export function AppProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [sessionReady, setSessionReady] = useState(false);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [profileFor, setProfileFor] = useState<string | undefined>();
  const [wishlist, setWishlist] = useState(new Set<string>());
  const [toasts, setToasts] = useState<{ id: number; msg: string; bad?: boolean }[]>([]);
  const navigate = useNavigate();
  const location = useLocation();
  const uid = session?.user.id;

  const toast = useCallback((msg: string, bad?: boolean) => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t, { id, msg, bad }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4500);
  }, []);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => { setSession(data.session); setSessionReady(true); });
    const { data } = supabase.auth.onAuthStateChange((event, s) => {
      setSession(s);
      setSessionReady(true);
      if (event === 'PASSWORD_RECOVERY') navigate('/reset-password');
    });
    return () => data.subscription.unsubscribe();
  }, []); // eslint-disable-line

  useEffect(() => {
    let live = true;
    setProfile(null);
    setWishlist(new Set());
    if (!uid) return;
    supabase.from('profiles').select('*').eq('id', uid).maybeSingle().then(({ data }) => {
      if (live) { setProfile(data as Profile | null); setProfileFor(uid); }
    });
    supabase.from('wishlists').select('artwork_id').then(({ data }) => {
      if (live && data) setWishlist(new Set(data.map((r) => r.artwork_id as string)));
    });
    return () => { live = false; };
  }, [uid]);

  const saved = useLive(
    async () => unwrap(await supabase.from('site_settings').select('*').eq('id', 1).single()) as Settings,
    [], ['site_settings'],
  ).data;
  const settings = withDefaults(saved);

  const toggleWish = async (artworkId: string) => {
    if (!uid) {
      toast('Log in or create an account to save artwork.');
      navigate(`/login?next=${encodeURIComponent(location.pathname)}`);
      return;
    }
    const saved = wishlist.has(artworkId);
    const flip = (add: boolean) => setWishlist((w) => {
      const n = new Set(w);
      if (add) n.add(artworkId); else n.delete(artworkId);
      return n;
    });
    flip(!saved);
    const { error } = saved
      ? await supabase.from('wishlists').delete().eq('user_id', uid).eq('artwork_id', artworkId)
      : await supabase.from('wishlists').insert({ user_id: uid, artwork_id: artworkId });
    if (error && error.code !== '23505') { flip(saved); toast('Could not update your saved pieces. Try again.', true); }
    else toast(saved ? 'Removed from saved pieces' : 'Saved');
  };

  const signOut = async () => { await supabase.auth.signOut(); navigate('/'); toast('Logged out'); };
  const authReady = sessionReady && (!uid || profileFor === uid);

  return (
    <AppContext.Provider value={{ session, profile, authReady, settings, wishlist, toggleWish, toast, signOut }}>
      {children}
      <div aria-live="polite" className="pointer-events-none fixed inset-x-0 top-3 z-[60] flex flex-col items-center gap-2 px-3">
        {toasts.map((t) => (
          <p key={t.id} role={t.bad ? 'alert' : 'status'} className={`pointer-events-auto flex w-full max-w-md items-center gap-3 rounded-xl px-4 py-3 text-sm font-bold text-white shadow-2xl ${t.bad ? 'bg-red-600' : 'bg-emerald-600'}`}>
            <span aria-hidden="true" className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-white/25">{t.bad ? '!' : '✓'}</span>{t.msg}
          </p>
        ))}
      </div>
    </AppContext.Provider>
  );
}
