import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArtGrid, Badge, Countdown, Price, WishButton } from '../components/ArtCard';
import { Empty, ErrorBox, Loading, Modal, useTitle } from '../components/ui';
import { useApp } from '../lib/app';
import { artUrl, supabase } from '../lib/supabase';
import { unwrap, useLive } from '../lib/useLive';
import type { Artwork, ContactMethod, Customization } from '../lib/types';
import { cartChanged } from '../lib/cart';
import { artworkLink, contactHref, inquiryMessage, maxQty, unavailableReason } from '../lib/util';

const BLANK: Customization = { colors: '', size: '', frame: 'No preference', text: '', gift: false, notes: '' };
const PIGMENTS = [['Midnight', '#101935'], ['Amethyst', '#6D4AA8'], ['Rose quartz', '#E3B5C9'], ['Silver', '#C9CED6'], ['Pearl', '#FAF8F5'], ['Teal', '#1FA7A8'], ['Emerald', '#0F5E4D'], ['Copper', '#B87333']];
/** Keeps a guest's choices while they log in (in memory only). */
const drafts = new Map<string, Customization>();

// Recently viewed is a per-device convenience, so it only keeps IDs in the browser.
const RECENT = 'recentlyViewed';
function readRecent(): string[] {
  try { return JSON.parse(localStorage.getItem(RECENT) ?? '[]'); } catch { return []; }
}

export default function Detail() {
  const { id = '' } = useParams();
  // key: fresh state for every artwork
  return <DetailView key={id} id={id} />;
}

function DetailView({ id }: { id: string }) {
  const { session, settings, toast } = useApp();
  const navigate = useNavigate();
  const [c, setC] = useState<Customization>(() => drafts.get(id) ?? BLANK);
  const [image, setImage] = useState(0);
  const [zoom, setZoom] = useState(false);
  const [busy, setBusy] = useState(false);
  const [qty, setQty] = useState(1);
  const [recentIds] = useState(() => readRecent().filter((x) => x !== id).slice(0, 3));

  const { data, error, loading, reload } = useLive(async () => {
    if (!/^[0-9a-f-]{36}$/i.test(id)) return { art: null, related: [], recent: [] };
    const art = unwrap(await supabase.from('artwork_listing').select('*').eq('id', id).maybeSingle()) as Artwork | null;
    const related = art ? unwrap(await supabase.from('artwork_listing').select('*').eq('is_published', true)
      .eq('category', art.category).neq('id', id).limit(3)) as Artwork[] : [];
    const recent = recentIds.length
      ? unwrap(await supabase.from('artwork_listing').select('*').in('id', recentIds)) as Artwork[] : [];
    return { art, related, recent };
  }, [id], ['artworks']);

  const art = data?.art;
  useTitle(art ? `${art.title} | ${settings.business_name}` : settings.business_name);
  useEffect(() => {
    if (!art) return;
    try { localStorage.setItem(RECENT, JSON.stringify([art.id, ...readRecent().filter((x) => x !== art.id)].slice(0, 8))); } catch { /* storage blocked */ }
  }, [art?.id]); // eslint-disable-line

  if (loading && !data) return <Loading />;
  if (error && !data) return <div className="wrap"><ErrorBox message={error} retry={reload} /></div>;
  if (!art) return <div className="wrap py-16"><Empty>This artwork is no longer available.<br /><Link className="btn mt-4" to="/gallery">Browse the gallery</Link></Empty></div>;

  const sold = art.availability_status === 'Sold';
  const src = art.image_urls[Math.min(image, art.image_urls.length - 1)];
  const url = artworkLink(art.id);
  const shareText = `${art.title} by ${settings.business_name}`;
  const update = (patch: Partial<Customization>) => { const n = { ...c, ...patch }; setC(n); drafts.set(id, n); };
  const picked = c.colors.split(',').map((s) => s.trim()).filter(Boolean);

  async function express(method: ContactMethod) {
    if (!art) return;
    if (!session) {
      toast('Log in or create an account to contact the artist.');
      navigate(`/login?next=/artwork/${art.id}`);
      return;
    }
    const details = art.customization_available ? c : BLANK;
    const message = inquiryMessage(art, details);
    const href = contactHref(method, settings, `Enquiry: ${art.title}`, message);
    if (!href) return toast('The artist has not added this contact method yet.', true);
    setBusy(true);
    const { error } = await supabase.from('inquiries').insert({
      user_id: session.user.id, artwork_id: art.id, contact_method: method,
      customization_details: details, message,
    });
    setBusy(false);
    if (error) return toast('Could not save your enquiry. Please try again.', true);
    toast('Enquiry saved. Opening your app…');
    window.location.assign(href);
  }

  const blockedReason = unavailableReason(art);
  const max = maxQty(art);
  async function addToCart(thenCheckout: boolean) {
    if (!art) return;
    if (!session) {
      toast('Log in or create an account to order.');
      navigate(`/login?next=/artwork/${art.id}`);
      return;
    }
    setBusy(true);
    const { error } = await supabase.from('cart_items').upsert({
      user_id: session.user.id, artwork_id: art.id, quantity: Math.min(qty, max), customization: art.customization_available ? c : {},
    }, { onConflict: 'user_id,artwork_id' });
    setBusy(false);
    if (error) return toast('Could not add this to your cart. Please try again.', true);
    cartChanged();
    if (thenCheckout) navigate('/cart'); else toast('Added to your cart');
  }

  async function copy() {
    try { await navigator.clipboard.writeText(url); toast('Link copied'); }
    catch { window.prompt('Copy this link', url); }
  }
  async function nativeShare() {
    if (!navigator.share) { await copy(); return; }
    try { await navigator.share({ title: art!.title, text: shareText, url }); }
    catch (e) { if ((e as Error).name !== 'AbortError') await copy(); }
  }

  const submit = (e: FormEvent) => e.preventDefault();
  return (
    <div className="wrap py-10">
      <div className="grid items-start gap-10 lg:grid-cols-2">
        <div className="lg:sticky lg:top-24">
          {src ? (
            <button type="button" className="facet block w-full cursor-zoom-in bg-panel" onClick={() => setZoom(true)} aria-label="Enlarge image">
              <img src={artUrl(src)} alt={art.title} className="max-h-[75vh] w-full object-contain" />
            </button>
          ) : <Empty>No image yet</Empty>}
          {art.image_urls.length > 1 && (
            <div className="mt-3 flex gap-2 overflow-x-auto">
              {art.image_urls.map((p, i) => (
                <button key={p} onClick={() => setImage(i)} aria-label={`Image ${i + 1}`} aria-pressed={i === image}
                  className={`shrink-0 cursor-pointer rounded-lg border-2 ${i === image ? 'border-rose' : 'border-transparent'}`}>
                  <img src={artUrl(p)} alt="" className="h-16 w-16 rounded-md object-cover" />
                </button>
              ))}
            </div>
          )}
        </div>

        <div>
          <div className="flex items-start justify-between gap-3"><h1 className="!text-4xl">{art.title}</h1><WishButton id={art.id} /></div>
          <div className="mt-3 flex flex-wrap gap-2"><Badge text={art.availability_status} />{art.offer_active && <Badge text="Limited offer" tone="bg-rose text-night" />}</div>
          <div className="mt-4 text-2xl"><Price a={art} /></div>
          {art.offer_active && art.offer_expiry && <p className="text-rose"><Countdown until={art.offer_expiry} /></p>}
          <p className="mt-5 max-w-prose leading-relaxed whitespace-pre-line text-silver">{art.description}</p>
          <dl className="mt-6 grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm">
            {([['Category', art.category], ['Dimensions', art.dimensions], ['Materials', art.materials], ['Delivery', art.estimated_delivery],
              ['In stock', art.stock_quantity?.toString()], ['Customisation', art.customization_available ? 'Available' : 'Not available'],
              ['Artist', settings.artist_name], ['Artwork ID', art.id]] as const).filter(([, v]) => v).map(([k, v]) => (
              <div key={k} className="contents"><dt className="font-semibold">{k}</dt><dd className="break-all text-silver">{v}</dd></div>
            ))}
          </dl>

          <div className="mt-6 flex flex-wrap items-center gap-2">
            <span className="mr-1 text-sm font-semibold">Share</span>
            <a className="btn-line" target="_blank" rel="noreferrer" href={`https://wa.me/?text=${encodeURIComponent(`${shareText}\n${url}`)}`}>WhatsApp</a>
            <button className="btn-line" onClick={nativeShare}>More apps</button>
            <button className="btn-line" onClick={copy}>Copy link</button>
          </div>

          {sold ? (
            <div className="panel mt-8">
              <h3>This piece has been sold</h3>
              <p className="mt-2 text-silver">You can ask the artist to create something in the same spirit.</p>
              <Link to="/create" className="btn mt-4">Request a similar piece</Link>
            </div>
          ) : (
            <form className="panel mt-8 space-y-4" onSubmit={submit}>
              {art.customization_available && (
                <>
                  <h3>Make it yours</h3>
                  <fieldset>
                    <legend className="label">Tap pigments to add colours</legend>
                    <div className="mt-2 flex flex-wrap gap-3">
                      {PIGMENTS.map(([name, hex]) => {
                        const on = picked.includes(name);
                        return <button key={name} type="button" title={name} aria-label={name} aria-pressed={on}
                          onClick={() => update({ colors: (on ? picked.filter((x) => x !== name) : [...picked, name]).join(', ') })}
                          style={{ background: hex }}
                          className={`h-9 w-9 cursor-pointer rounded-[45%_55%_52%_48%] border border-silver/60 transition ${on ? 'scale-110 ring-3 ring-rose' : ''}`} />;
                      })}
                    </div>
                  </fieldset>
                  <label className="label">Preferred colours<input className="field" maxLength={200} value={c.colors} onChange={(e) => update({ colors: e.target.value })} /></label>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <label className="label">Size<input className="field" maxLength={100} placeholder={art.dimensions || 'e.g. 12 × 18 in'} value={c.size} onChange={(e) => update({ size: e.target.value })} /></label>
                    <label className="label">Frame
                      <select className="field" value={c.frame} onChange={(e) => update({ frame: e.target.value })}>
                        {['No preference', 'No frame', 'Wooden frame', 'Black frame', 'White frame', 'Metallic frame'].map((f) => <option key={f}>{f}</option>)}
                      </select></label>
                  </div>
                  <label className="label">Personalised name or text<input className="field" maxLength={100} value={c.text} onChange={(e) => update({ text: e.target.value })} /></label>
                  <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={c.gift} onChange={(e) => update({ gift: e.target.checked })} />Add gift packaging</label>
                  <label className="label">Additional instructions<textarea className="field" rows={3} maxLength={1000} value={c.notes} onChange={(e) => update({ notes: e.target.value })} /></label>
                </>
              )}
              {blockedReason ? (
                <p className="rounded-lg bg-deep p-3 text-sm font-semibold text-rose">{blockedReason}. You can still ask the artist below.</p>
              ) : (
                <>
                  <h3>Order this piece</h3>
                  <div className="flex flex-wrap items-center gap-4">
                    {max > 1 ? (
                      <div className="flex items-center rounded-full border border-silver/30" role="group" aria-label="Quantity">
                        <button type="button" className="h-11 w-11 cursor-pointer text-lg disabled:opacity-30" aria-label="One less" disabled={qty <= 1} onClick={() => setQty(qty - 1)}>−</button>
                        <span className="w-8 text-center tabular-nums" aria-live="polite">{qty}</span>
                        <button type="button" className="h-11 w-11 cursor-pointer text-lg disabled:opacity-30" aria-label="One more" disabled={qty >= max} onClick={() => setQty(qty + 1)}>+</button>
                      </div>
                    ) : <p className="text-sm text-silver">One of a kind: 1 piece</p>}
                    {art.stock_quantity != null && <p className="text-sm text-silver">{art.stock_quantity} in stock</p>}
                  </div>
                  <div className="flex flex-wrap gap-3">
                    <button type="button" className="btn" disabled={busy} onClick={() => addToCart(true)}>Buy now</button>
                    <button type="button" className="btn-line" disabled={busy} onClick={() => addToCart(false)}>Add to cart</button>
                  </div>
                  <p className="text-xs text-silver">You send an order request with your details. Nothing is charged until the artist confirms.</p>
                </>
              )}
            </form>
          )}
          <div className="mt-6">
            <h3 className="mb-3">Have a question?</h3>
            <div className="flex flex-wrap gap-3">
              <button type="button" className="btn-line" disabled={busy || sold} onClick={() => express('whatsapp')}>Chat on WhatsApp</button>
              <button type="button" className="btn-line" disabled={busy || sold} onClick={() => express('phone')}>Call the artist</button>
              <button type="button" className="btn-line" disabled={busy || sold} onClick={() => express('email')}>Email the artist</button>
            </div>
          </div>
        </div>
      </div>

      {!!data.related.length && <section className="mt-20"><h2 className="mb-6">You may also like</h2><ArtGrid items={data.related} /></section>}
      {!!data.recent.length && <section className="mt-20"><h2 className="mb-6">Recently viewed</h2><ArtGrid items={data.recent} /></section>}

      {zoom && src && <Zoom src={artUrl(src)} alt={art.title} onClose={() => setZoom(false)} />}
    </div>
  );
}

function Zoom({ src, alt, onClose }: { src: string; alt: string; onClose: () => void }) {
  const [big, setBig] = useState(false);
  return (
    <Modal label={alt} onClose={onClose}>
      <button type="button" className="btn-line mb-3" onClick={() => setBig(!big)}>{big ? 'Fit to screen' : 'Zoom in'}</button>
      <div className="max-h-[70vh] w-full overflow-auto">
        <img src={src} alt={alt} className={big ? 'w-[220%] max-w-none' : 'mx-auto max-h-[68vh]'} />
      </div>
    </Modal>
  );
}
