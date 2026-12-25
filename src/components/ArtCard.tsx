import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useApp } from '../lib/app';
import { artUrl } from '../lib/supabase';
import type { Artwork } from '../lib/types';
import { isNew, money } from '../lib/util';

const TONE: Record<string, string> = {
  Available: 'bg-pearl text-night', Sold: 'bg-deep text-silver', Reserved: 'bg-silver text-night',
  'Limited Stock': 'bg-rose text-night', 'Custom Order Available': 'bg-amethyst text-white',
};
const STATUS_TONE: Record<string, string> = {
  Submitted: 'bg-sky-200 text-sky-950', 'Under Review': 'bg-amber-200 text-amber-950', Accepted: 'bg-emerald-300 text-emerald-950',
  'In Progress': 'bg-violet-300 text-violet-950', Completed: 'bg-green-600 text-white', Rejected: 'bg-red-500 text-white',
  Placed: 'bg-sky-200 text-sky-950', Confirmed: 'bg-emerald-300 text-emerald-950', Shipped: 'bg-violet-300 text-violet-950',
  Delivered: 'bg-green-600 text-white', Cancelled: 'bg-red-500 text-white',
};
export const STATUS_BORDER: Record<string, string> = {
  Submitted: 'border-l-sky-300', 'Under Review': 'border-l-amber-300', Accepted: 'border-l-emerald-400',
  'In Progress': 'border-l-violet-400', Completed: 'border-l-green-500', Rejected: 'border-l-red-500',
  Placed: 'border-l-sky-300', Confirmed: 'border-l-emerald-400', Shipped: 'border-l-violet-400', Delivered: 'border-l-green-500', Cancelled: 'border-l-red-500',
};
export const STATUS_HINT: Record<string, string> = {
  Submitted: 'The artist has your request and will look at it soon.', 'Under Review': 'The artist is reviewing your idea.',
  Accepted: 'Approved. The artist will be in touch about the next steps.', 'In Progress': 'Your piece is being made.',
  Completed: 'Your piece is ready.', Rejected: 'The artist cannot take this one on. You can send a new request any time.',
};
export const StatusBadge = ({ status }: { status: string }) => <Badge text={status} tone={STATUS_TONE[status]} />;

export const Badge = ({ text, tone }: { text: string; tone?: string }) => (
  <span className={`rounded-full px-2.5 py-1 font-sans text-xs font-bold ${tone ?? TONE[text] ?? 'bg-pearl text-night'}`}>{text}</span>
);

export function Countdown({ until }: { until: string }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const s = Math.max(0, Math.floor((Date.parse(until) - now) / 1000));
  if (!s) return <span>Offer ended</span>;
  const d = Math.floor(s / 86400), h = Math.floor(s / 3600) % 24, m = Math.floor(s / 60) % 60;
  return <span className="tabular-nums">Offer ends in {d ? `${d}d ` : ''}{h}h {m}m {d ? '' : `${s % 60}s`}</span>;
}

export function Price({ a }: { a: Artwork }) {
  const price = a.current_price ?? a.price;
  return (
    <p className="font-bold">
      {money(price)}
      {a.original_price != null && a.original_price > price && <s className="ml-2 text-sm font-normal text-silver">{money(a.original_price)}</s>}
    </p>
  );
}

export function WishButton({ id }: { id: string }) {
  const { wishlist, toggleWish } = useApp();
  const on = wishlist.has(id);
  return (
    <button type="button" aria-pressed={on} aria-label={on ? 'Remove from saved' : 'Save artwork'} onClick={() => toggleWish(id)}
      className={`grid h-10 w-10 cursor-pointer place-items-center rounded-full text-xl ${on ? 'bg-rose text-night' : 'bg-deep/80 text-pearl'}`}>
      {on ? '♥' : '♡'}
    </button>
  );
}

export default function ArtCard({ a }: { a: Artwork }) {
  return (
    <article className="group relative">
      <Link to={`/artwork/${a.id}`} className="block">
        <div className="facet relative aspect-[4/5] overflow-hidden bg-panel">
          {a.image_urls[0]
            ? <img src={artUrl(a.image_urls[0])} alt={a.title} loading="lazy" className={`h-full w-full object-cover transition duration-700 group-hover:scale-105 ${a.availability_status === 'Sold' ? 'grayscale-50' : ''}`} />
            : <div className="grid h-full place-items-center text-sm text-silver">No image yet</div>}
          <div className="absolute bottom-3 left-3 flex flex-wrap gap-1.5">
            <Badge text={a.availability_status} />
            {a.offer_active && <Badge text="Limited offer" tone="bg-rose text-night" />}
            {isNew(a) && <Badge text="New" tone="bg-amethyst text-white" />}
          </div>
        </div>
        <h3 className="mt-3 !text-base sm:!text-xl">{a.title}</h3>
      </Link>
      <Price a={a} />
      {a.offer_active && a.offer_expiry && <p className="text-sm text-rose"><Countdown until={a.offer_expiry} /></p>}
      <div className="absolute top-3 right-3"><WishButton id={a.id} /></div>
    </article>
  );
}

export function ArtGrid({ items }: { items: Artwork[] }) {
  return <div className="grid grid-cols-2 gap-x-3 gap-y-8 sm:gap-x-5 lg:grid-cols-3">{items.map((a) => <ArtCard key={a.id} a={a} />)}</div>;
}
export const GridSkeleton = () => (
  <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3" aria-busy="true">
    {[1, 2, 3].map((i) => <div key={i} className="skeleton aspect-[4/5]" />)}
  </div>
);
