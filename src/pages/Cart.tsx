import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { ErrorBox, Loading, useTitle } from '../components/ui';
import { useApp } from '../lib/app';
import { cartChanged } from '../lib/cart';
import { artUrl, supabase } from '../lib/supabase';
import { unwrap, useLive } from '../lib/useLive';
import type { CartRow } from '../lib/types';
import { describe, livePrice, maxQty, money, unavailableReason } from '../lib/util';

const BLANK = { name: '', phone: '', address: '', notes: '' };

export default function Cart() {
  useTitle('Your cart');
  const { session, toast } = useApp();
  const uid = session!.user.id;
  const [form, setForm] = useState(BLANK);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [placed, setPlaced] = useState<number | null>(null);

  const { data, error: loadError, loading, reload } = useLive(async () => unwrap(await supabase.from('cart_items')
    .select('id, artwork_id, quantity, customization, artworks(id, title, image_urls, price, original_price, is_limited_offer, offer_expiry, availability_status, stock_quantity, is_published)')
    .order('created_at')) as unknown as CartRow[], [uid], ['cart_items', 'artworks']);

  const bind = (k: keyof typeof BLANK) => ({ value: form[k], onChange: (e: { target: { value: string } }) => setForm({ ...form, [k]: e.target.value }) });
  const problem = (r: CartRow) => (r.artworks ? unavailableReason(r.artworks, r.quantity) : 'No longer available');
  const rows = data ?? [];
  const blocked = rows.some((r) => problem(r));
  const subtotal = rows.reduce((s, r) => s + (r.artworks ? livePrice(r.artworks) * r.quantity : 0), 0);

  async function setQty(r: CartRow, quantity: number) {
    const { error } = await supabase.from('cart_items').update({ quantity }).eq('id', r.id);
    if (error) toast('Could not change the quantity.', true);
    cartChanged(); reload();
  }
  async function remove(r: CartRow) {
    const { error } = await supabase.from('cart_items').delete().eq('id', r.id);
    if (error) toast('Could not remove it. Try again.', true); else toast('Removed from cart');
    cartChanged(); reload();
  }
  async function place(e: FormEvent) {
    e.preventDefault();
    setBusy(true); setError('');
    const { data, error } = await supabase.rpc('place_order', {
      p_name: form.name, p_phone: form.phone, p_email: session!.user.email ?? '', p_address: form.address, p_notes: form.notes,
    });
    setBusy(false);
    if (error) { setError(error.message); reload(); return; }
    setPlaced((data as { order_no: number }).order_no);
    setForm(BLANK); cartChanged(); reload();
  }

  if (placed) {
    return (
      <div className="wrap max-w-2xl py-10">
        <div className="overflow-hidden rounded-2xl border border-emerald-400/50 bg-panel" role="status">
          <p className="flex items-center gap-3 bg-emerald-600 px-5 py-4 text-lg font-bold text-white"><span aria-hidden="true">✓</span>Order #{placed} is placed</p>
          <div className="p-5 md:p-7">
            <p className="text-silver">The artist has your details and will contact you to confirm the order, payment and delivery. You will also get a notification and an email whenever its status changes. If the email is not in your inbox, check Spam or Promotions and mark it as "Not spam".</p>
            <div className="mt-5 flex flex-wrap gap-3"><Link className="btn" to="/profile">View my orders</Link><Link className="btn-line" to="/gallery">Keep browsing</Link></div>
          </div>
        </div>
      </div>
    );
  }
  if (loading && !data) return <Loading />;

  return (
    <div className="wrap py-10">
      <h1>Your cart</h1>
      {loadError && <ErrorBox message={loadError} retry={reload} />}
      {!rows.length ? (
        <div className="panel mt-8 text-center"><p className="text-silver">Your cart is empty.</p><Link to="/gallery" className="btn mt-4">Browse the gallery</Link></div>
      ) : (
        <div className="mt-8 grid items-start gap-8 lg:grid-cols-[3fr_2fr]">
          <ul className="space-y-4">
            {rows.map((r) => {
              const a = r.artworks, why = problem(r), max = a ? maxQty(a) : 1;
              return (
                <li key={r.id} className="panel flex gap-4 !p-4">
                  {a?.image_urls[0] ? <img src={artUrl(a.image_urls[0])} alt="" className="h-24 w-24 shrink-0 rounded-lg object-cover" /> : <div className="h-24 w-24 shrink-0 rounded-lg bg-deep" />}
                  <div className="min-w-0 flex-1">
                    <h3 className="!text-lg">{a ? <Link to={`/artwork/${a.id}`} className="hover:text-rose">{a.title}</Link> : 'Removed artwork'}</h3>
                    {a && <p className="font-bold">{money(livePrice(a))}</p>}
                    {describe(r.customization) && <p className="mt-1 text-xs break-words text-silver">{describe(r.customization)}</p>}
                    {why && <p role="alert" className="mt-2 text-sm font-semibold text-red-300">{why}. Change the quantity or remove it.</p>}
                    <div className="mt-3 flex flex-wrap items-center gap-3">
                      <div className="flex items-center rounded-full border border-silver/30" role="group" aria-label="Quantity">
                        <button type="button" className="h-11 w-11 cursor-pointer text-lg disabled:opacity-30" aria-label="One less" disabled={r.quantity <= 1} onClick={() => setQty(r, r.quantity - 1)}>−</button>
                        <span className="w-8 text-center tabular-nums" aria-live="polite">{r.quantity}</span>
                        <button type="button" className="h-11 w-11 cursor-pointer text-lg disabled:opacity-30" aria-label="One more" disabled={r.quantity >= max} onClick={() => setQty(r, r.quantity + 1)}>+</button>
                      </div>
                      <button type="button" className="cursor-pointer text-sm text-rose underline" onClick={() => remove(r)}>Remove</button>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>

          <form onSubmit={place} className="panel space-y-4 lg:sticky lg:top-24">
            <h2 className="!text-2xl">Place your order</h2>
            <p className="flex justify-between text-lg font-bold"><span>Total</span><span>{money(subtotal)}</span></p>
            <p className="text-sm text-silver">Nothing is charged now. The artist will contact you to confirm the order, then arrange payment and delivery. Delivery charges, if any, are confirmed then.</p>
            <label className="label">Your name<input className="field" required maxLength={120} autoComplete="off" {...bind('name')} /></label>
            <label className="label">Mobile number<input className="field" required type="tel" inputMode="tel" maxLength={20} placeholder="e.g. 98765 43210" autoComplete="off" {...bind('phone')} /></label>
            <label className="label">Email address (verified)<input className="field opacity-80" type="email" readOnly value={session!.user.email ?? ''} /></label>
            <label className="label">Delivery address<textarea className="field" required rows={3} minLength={10} maxLength={600} placeholder="House number, street, area, city, PIN code" autoComplete="off" {...bind('address')} /></label>
            <label className="label">Notes for the artist (optional)<textarea className="field" rows={2} maxLength={1000} {...bind('notes')} /></label>
            {error && <p role="alert" className="rounded-lg bg-red-600 px-3 py-2 text-sm font-semibold text-white">{error}</p>}
            {blocked && <p className="text-sm font-semibold text-red-300">Fix the items marked above to continue.</p>}
            <button className="btn w-full" disabled={busy || blocked}>{busy ? 'Placing order…' : 'Place order request'}</button>
          </form>
        </div>
      )}
    </div>
  );
}
