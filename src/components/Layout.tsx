import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { useApp } from '../lib/app';
import Bell from './Bell';
import Festival from './Festival';
import { useCartCount } from '../lib/cart';
import { safeHttp } from '../lib/util';

const SECTIONS = [['home', 'Home', '/'], ['gallery', 'Gallery', '/gallery'], ['create', 'Create your own', '/create'], ['about', 'About', '/about'], ['contact', 'Contact', '/contact']] as const;
const sectionFor = (path: string) => SECTIONS.find(([, , to]) => to === path)?.[0];
const jump = (id: string) => document.getElementById(id)?.scrollIntoView();

export default function Layout() {
  const { session, settings, signOut } = useApp();
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState('home');
  const { pathname } = useLocation();
  const cartCount = useCartCount(session?.user.id);
  const onePage = Boolean(sectionFor(pathname));

  useEffect(() => {
    setOpen(false);
    const id = sectionFor(pathname);
    if (!id || id === 'home') { window.scrollTo(0, 0); return; }
    jump(id);
    // Artwork loading above the section moves it, so re-align briefly unless the visitor takes over.
    const watch = new ResizeObserver(() => jump(id));
    watch.observe(document.body);
    const stop = () => watch.disconnect();
    const events = ['wheel', 'touchstart', 'keydown', 'pointerdown'];
    events.forEach((e) => window.addEventListener(e, stop, { once: true }));
    const timer = setTimeout(stop, 2500);
    return () => { stop(); clearTimeout(timer); events.forEach((e) => window.removeEventListener(e, stop)); };
  }, [pathname]);

  // Highlight the menu item for the section on screen.
  useEffect(() => {
    if (!onePage) return;
    const spy = () => {
      const atEnd = window.innerHeight + window.scrollY >= document.body.scrollHeight - 4;
      const current = [...SECTIONS].reverse().find(([id]) => (document.getElementById(id)?.getBoundingClientRect().top ?? 1e9) < 140);
      setActive(atEnd ? 'contact' : current?.[0] ?? 'home');
    };
    spy();
    window.addEventListener('scroll', spy, { passive: true });
    return () => window.removeEventListener('scroll', spy);
  }, [onePage]);

  const item = (on: boolean) => `py-3 text-sm font-semibold hover:text-rose lg:py-2 ${on ? 'text-rose' : ''}`;
  const link = ({ isActive }: { isActive: boolean }) => item(isActive);
  return (
    <>
      <a href="#main" className="sr-only focus:not-sr-only">Skip to content</a>
      <Festival kind={settings.festival} />
      <header className="sticky top-0 z-30 border-b border-silver/15 bg-deep/95 backdrop-blur">
        <div className="wrap flex flex-wrap items-center justify-between gap-x-6 py-3">
          <Link to="/" onClick={() => window.scrollTo(0, 0)} className="min-w-0 flex-1 truncate font-display text-xl font-bold sm:text-2xl lg:flex-none">{settings.business_name}</Link>
          {session && (
            <div className="mr-2 flex gap-2 lg:order-last lg:mr-0 lg:ml-5">
              <Link to="/cart" className="btn-line relative !px-3" aria-label={`Cart, ${cartCount} item${cartCount === 1 ? '' : 's'}`}>
                <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 4h2l2.4 11h10.2L20 7H6.2M9 20h.01M17 20h.01" /></svg>
                {cartCount > 0 && <span className="absolute -top-1.5 -right-1.5 grid h-5 min-w-5 place-items-center rounded-full bg-rose px-1 text-xs font-bold text-night">{cartCount}</span>}
              </Link>
              <Bell />
            </div>
          )}
          <button className="btn-line" style={{ display: 'var(--menu-button)' }} aria-expanded={open} onClick={() => setOpen(!open)}>Menu</button>
          <nav className={`${open ? 'flex' : 'hidden'} max-h-[75svh] w-full flex-col overflow-y-auto lg:flex lg:w-auto lg:flex-row lg:items-center lg:gap-5`}>
            {SECTIONS.map(([id, label, to]) => (
              <Link key={id} to={to} className={item(onePage && active === id)} aria-current={onePage && active === id ? 'location' : undefined}
                onClick={() => { setOpen(false); if (id === 'home') window.scrollTo(0, 0); else jump(id); }}>{label}</Link>
            ))}
            {session ? (
              <>
                <NavLink to="/wishlist" className={link}>Saved</NavLink>
                <NavLink to="/profile" className={link}>My account</NavLink>
                <button className="cursor-pointer py-3 text-left text-sm font-semibold text-silver lg:py-2" onClick={signOut}>Log out</button>
              </>
            ) : <NavLink to="/login" className={link}>Log in</NavLink>}
          </nav>
        </div>
      </header>
      <main id="main" className="min-h-[70vh]"><Outlet /></main>
      <footer className="mt-20 border-t border-silver/15 bg-deep py-10 text-sm text-silver">
        <div className="wrap flex flex-wrap justify-between gap-4">
          <p>© {new Date().getFullYear()} {settings.business_name}. Handcrafted Art, Made With Love.</p>
          <ul className="flex flex-wrap gap-5">
            {Object.entries(settings.social_links ?? {}).filter(([, u]) => safeHttp(u)).map(([name, url]) => (
              <li key={name}><a className="capitalize hover:text-rose" href={url} target="_blank" rel="noreferrer">{name}</a></li>
            ))}
          </ul>
        </div>
      </footer>
    </>
  );
}
