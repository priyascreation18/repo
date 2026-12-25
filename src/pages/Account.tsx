import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { ArtGrid, GridSkeleton, STATUS_BORDER, STATUS_HINT, StatusBadge } from '../components/ArtCard';
import RefImages from '../components/RefImages';
import { Empty, ErrorBox, useTitle } from '../components/ui';
import { useApp } from '../lib/app';
import { supabase } from '../lib/supabase';
import { unwrap, useLive } from '../lib/useLive';
import { cartChanged } from '../lib/cart';
import type { Artwork, CustomRequest, Inquiry, Order } from '../lib/types';
import { day, describe, money } from '../lib/util';

function useSaved() {
  const { wishlist } = useApp();
  const ids = [...wishlist];
  return useLive(async () => ids.length
    ? unwrap(await supabase.from('artwork_listing').select('*').in('id', ids)) as Artwork[] : [],
    [ids.join()], ['artworks']);
}

function Saved() {
  const { data, loading, error, reload } = useSaved();
  if (error) return <ErrorBox message={error} retry={reload} />;
  if (loading && !data) return <GridSkeleton />;
  return data?.length ? <ArtGrid items={data} />
    : <Empty>You have not saved any pieces yet. Tap the heart on any artwork.<br /><Link className="btn mt-4" to="/gallery">Browse the gallery</Link></Empty>;
}

export function Wishlist() {
  useTitle('Saved pieces');
  return <div className="wrap py-10"><h1 className="mb-8">Saved pieces</h1><Saved /></div>;
}

export function Profile() {
  useTitle('My account');
  const { profile, session, toast } = useApp();
  const uid = session!.user.id;
  const [name, setName] = useState<string>();

  // Filtered by user so an admin also sees only their own here.
  const { data, error, reload } = useLive(async () => {
    const [i, r, o] = await Promise.all([
      supabase.from('inquiries').select('*').eq('user_id', uid).order('created_at', { ascending: false }),
      supabase.from('custom_art_requests').select('*').eq('user_id', uid).order('created_at', { ascending: false }),
      supabase.from('orders').select('*, order_items(*)').eq('user_id', uid).order('created_at', { ascending: false }),
    ]);
    return { inquiries: unwrap(i) as Inquiry[], requests: unwrap(r) as CustomRequest[], orders: unwrap(o) as Order[] };
  }, [uid], ['custom_art_requests', 'inquiries', 'orders']);

  async function cancel(o: Order) {
    if (!window.confirm(`Cancel order #${o.order_no}?`)) return;
    const { error } = await supabase.rpc('cancel_order', { p_order: o.id });
    toast(error ? error.message : 'Order cancelled', !!error);
    cartChanged(); reload();
  }

  async function save(e: FormEvent) {
    e.preventDefault();
    const { error } = await supabase.from('profiles').update({ full_name: (name ?? profile?.full_name ?? '').trim() }).eq('id', uid);
    toast(error ? 'Could not save your profile.' : 'Profile saved', !!error);
  }

  return (
    <div className="wrap space-y-14 py-10">
      <section>
        <h1>My account</h1>
        <form onSubmit={save} className="panel mt-6 grid max-w-xl gap-4">
          <label className="label">Full name<input className="field" maxLength={120} value={name ?? profile?.full_name ?? ''} onChange={(e) => setName(e.target.value)} /></label>
          <p className="text-sm text-silver">Email: {profile?.email}</p>
          <button className="btn justify-self-start">Save profile</button>
        </form>
      </section>
      {error && <ErrorBox message={error} retry={reload} />}
      <section>
        <h2 className="mb-5">My orders</h2>
        {!data ? <div className="skeleton h-28" /> : !data.orders.length ? <Empty>No orders yet. <Link className="text-rose underline" to="/gallery">Browse the gallery</Link></Empty> : (
          <ul className="space-y-4">{data.orders.map((o) => (
            <li key={o.id} className={`panel border-l-8 ${STATUS_BORDER[o.status]}`}>
              <div className="flex flex-wrap items-center justify-between gap-2"><h3>Order #{o.order_no}</h3><StatusBadge status={o.status} /></div>
              <p className="text-sm text-silver">Placed {day(o.created_at)}</p>
              <ul className="mt-3 space-y-1 text-sm">{o.order_items.map((i) => (
                <li key={i.id}>{i.quantity} × {i.title} <span className="text-silver">({money(i.unit_price * i.quantity)})</span>
                  {describe(i.customization) && <span className="block text-xs text-silver">{describe(i.customization)}</span>}</li>))}</ul>
              <p className="mt-3 font-bold">Total {money(o.total)}</p>
              {o.status === 'Placed' && <button className="btn-danger mt-3" onClick={() => cancel(o)}>Cancel order</button>}
            </li>))}</ul>
        )}
      </section>
      <section>
        <h2 className="mb-5">My custom art requests</h2>
        {!data ? <div className="skeleton h-28" /> : !data.requests.length ? <Empty>No requests yet. <Link className="text-rose underline" to="/create">Create your own art</Link></Empty> : (
          <ul className="space-y-4">{data.requests.map((r) => (
            <li key={r.id} className={`panel border-l-8 ${STATUS_BORDER[r.status]}`}>
              <div className="flex flex-wrap items-center justify-between gap-2"><h3>{r.title}</h3><StatusBadge status={r.status} /></div>
              <p className="text-sm text-silver">Sent {day(r.created_at)}</p>
              <p className="mt-1 text-sm">{STATUS_HINT[r.status]}</p>
              <p className="mt-2 whitespace-pre-line">{r.description}</p>
              <RefImages paths={r.reference_image_urls} />
            </li>))}</ul>
        )}
      </section>
      <section>
        <h2 className="mb-5">My enquiries</h2>
        {!data ? <div className="skeleton h-28" /> : !data.inquiries.length ? <Empty>No enquiries yet. Contact the artist from any artwork page.</Empty> : (
          <ul className="space-y-4">{data.inquiries.map((q) => (
            <li key={q.id} className="panel">
              <h3>{q.artwork_id ? <Link to={`/artwork/${q.artwork_id}`} className="hover:text-rose">{q.artwork_title}</Link> : q.artwork_title}</h3>
              <p className="text-sm text-silver">{day(q.created_at)} by {q.contact_method}</p>
              <details className="mt-2"><summary className="cursor-pointer text-sm text-rose">Show message</summary><p className="mt-2 text-sm break-words whitespace-pre-line">{q.message}</p></details>
            </li>))}</ul>
        )}
      </section>
      <section><h2 className="mb-5">Saved pieces</h2><Saved /></section>
    </div>
  );
}
