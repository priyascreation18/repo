import { Link } from 'react-router-dom';
import Liquid from '../components/Liquid';
import Gallery from './Gallery';
import CreateArt from './CreateArt';
import ArtCard, { GridSkeleton } from '../components/ArtCard';
import { ErrorBox, useTitle } from '../components/ui';
import { useApp } from '../lib/app';
import { supabase } from '../lib/supabase';
import { unwrap, useLive } from '../lib/useLive';
import type { Artwork } from '../lib/types';
import { About, Contact } from '../components/AboutContact';

const list = () => supabase.from('artwork_listing').select('*').eq('is_published', true).order('created_at', { ascending: false }).limit(6);

export default function Home() {
  const { settings } = useApp();
  useTitle(`${settings.business_name}: Handcrafted Art, Made With Love`);
  const { data, error, loading, reload } = useLive(async () => {
    const [featured, recent, offers, available] = await Promise.all([
      list().eq('is_featured', true), list(), list().eq('offer_active', true), list().eq('availability_status', 'Available'),
    ]);
    return [
      { title: 'Featured pieces', items: unwrap(featured) as Artwork[] },
      { title: 'Limited-time offers', items: unwrap(offers) as Artwork[] },
      { title: 'Recently added', items: unwrap(recent) as Artwork[] },
      { title: 'Available now', items: unwrap(available) as Artwork[] },
    ];
  }, [], ['artworks']);

  return (
    <>
      <section id="home" className="relative flex min-h-[calc(100svh-4.25rem)] touch-pan-y items-end overflow-hidden bg-[linear-gradient(135deg,#030822,#04297a,#0078d0)] md:items-center">
        <Liquid />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-night via-night/30 to-transparent md:bg-gradient-to-r md:from-night/85" />
        <div className="wrap relative py-12">
          <h1 className="max-w-xl drop-shadow-lg">{settings.banner_title}</h1>
          <p className="mt-4 max-w-md text-lg leading-relaxed">{settings.banner_subtitle}</p>
          <div className="mt-7 flex flex-col gap-3 sm:flex-row">
            <Link to="/gallery" className="btn">Browse the gallery</Link>
            <Link to="/create" className="btn-line bg-night/50 backdrop-blur">Request a custom piece</Link>
          </div>
        </div>
      </section>

      <div className="wrap">
        {error && <ErrorBox message={error} retry={reload} />}
        {loading && <div className="pt-16"><GridSkeleton /></div>}
        {data?.filter((s) => s.items.length).map((s) => (
          <section key={s.title} className="pt-16">
            <h2 className="mb-6">{s.title}</h2>
            {/* Swipe sideways on phones, grid on larger screens */}
            <div className="-mx-5 flex snap-x snap-mandatory scroll-px-5 gap-4 overflow-x-auto px-5 pb-3 sm:mx-0 sm:grid sm:grid-cols-2 sm:overflow-visible sm:px-0 lg:grid-cols-3">
              {s.items.map((a) => <div key={a.id} className="w-[74%] shrink-0 snap-start sm:w-auto"><ArtCard a={a} /></div>)}
            </div>
          </section>
        ))}
      </div>

      <Gallery />
      <CreateArt />

      <div className="wrap">
        <About />
        <Contact />
      </div>
    </>
  );
}
