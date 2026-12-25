import { useState, type FormEvent } from 'react';
import { Badge, Price } from '../components/ArtCard';
import { Empty, ErrorBox, Modal, Previews } from '../components/ui';
import { useApp } from '../lib/app';
import { ART_BUCKET, artUrl, checkImage, supabase, uploadImages } from '../lib/supabase';
import { unwrap, useLive } from '../lib/useLive';
import { AVAILABILITY, type Artwork, type Availability } from '../lib/types';

const toLocal = (iso: string | null) => {
  if (!iso) return '';
  const d = new Date(iso);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};
const PAGE = 20;

export default function Artworks() {
  const { toast } = useApp();
  const [editing, setEditing] = useState<Artwork | 'new' | null>(null);
  const [page, setPage] = useState(0);
  const { data, error, reload } = useLive(async () => {
    const res = await supabase.from('artwork_listing').select('*', { count: 'exact' })
      .order('created_at', { ascending: false }).range(page * PAGE, page * PAGE + PAGE - 1);
    return { items: unwrap(res) as Artwork[], count: res.count ?? 0 };
  }, [page], ['artworks']);

  async function patch(id: string, values: Partial<Artwork>) {
    const { error } = await supabase.from('artworks').update(values).eq('id', id);
    toast(error ? error.message : 'Updated', !!error);
    reload();
  }
  async function remove(a: Artwork) {
    if (!window.confirm(`Delete "${a.title}" permanently? Its images are removed too.`)) return;
    const { error } = await supabase.from('artworks').delete().eq('id', a.id);
    if (error) return toast(error.message, true);
    if (a.image_urls.length) await supabase.storage.from(ART_BUCKET).remove(a.image_urls);
    toast('Artwork deleted');
    reload();
  }

  return (
    <>
      <div className="flex items-center justify-between"><h1 className="!text-3xl">Artworks</h1><button className="btn" onClick={() => setEditing('new')}>Add artwork</button></div>
      {error && <ErrorBox message={error} retry={reload} />}
      {!data && !error && <div className="skeleton mt-6 h-40" />}
      {data && !data.count && <div className="mt-6"><Empty>No artwork yet. Add your first piece.</Empty></div>}
      <ul className="mt-6 space-y-3">
        {data?.items.map((a) => (
          <li key={a.id} className="panel flex flex-wrap items-center gap-4 !p-4">
            {a.image_urls[0] ? <img src={artUrl(a.image_urls[0])} alt="" className="h-20 w-20 rounded-lg object-cover" /> : <div className="h-20 w-20 rounded-lg bg-deep" />}
            <div className="min-w-48 flex-1">
              <h3>{a.title}</h3><Price a={a} />
              <div className="mt-1 flex gap-2"><Badge text={a.is_published ? 'Published' : 'Draft'} />{a.is_featured && <Badge text="Featured" />}{a.offer_active && <Badge text="Offer" />}{a.stock_quantity != null && <Badge text={`Stock: ${a.stock_quantity}`} tone="bg-silver text-night" />}</div>
            </div>
            <label className="text-sm">Availability
              <select className="field" value={a.availability_status} onChange={(e) => patch(a.id, { availability_status: e.target.value as Availability })}>
                {AVAILABILITY.map((s) => <option key={s}>{s}</option>)}
              </select></label>
            <button className="btn-line" onClick={() => setEditing(a)}>Edit</button>
            <button className="btn-line" onClick={() => patch(a.id, { is_published: !a.is_published })}>{a.is_published ? 'Unpublish' : 'Publish'}</button>
            <button className="btn-danger" onClick={() => remove(a)}>Delete</button>
          </li>
        ))}
      </ul>
      {data && data.count > PAGE && (
        <div className="mt-6 flex justify-center gap-3">
          <button className="btn-line" disabled={!page} onClick={() => setPage(page - 1)}>Previous</button>
          <button className="btn-line" disabled={(page + 1) * PAGE >= data.count} onClick={() => setPage(page + 1)}>Next</button>
        </div>
      )}
      {editing && <Editor art={editing === 'new' ? null : editing} onDone={() => { setEditing(null); reload(); }} />}
    </>
  );
}

function Editor({ art, onDone }: { art: Artwork | null; onDone: () => void }) {
  const { toast } = useApp();
  const [f, setF] = useState({
    title: art?.title ?? '', description: art?.description ?? '', category: art?.category ?? 'Wall art',
    price: art?.price?.toString() ?? '', original_price: art?.original_price?.toString() ?? '',
    availability_status: art?.availability_status ?? ('Available' as Availability),
    stock_quantity: art?.stock_quantity?.toString() ?? '', is_limited_offer: art?.is_limited_offer ?? false,
    offer_expiry: toLocal(art?.offer_expiry ?? null), is_featured: art?.is_featured ?? false,
    is_published: art?.is_published ?? false, dimensions: art?.dimensions ?? '', materials: art?.materials ?? '',
    customization_available: art?.customization_available ?? true, estimated_delivery: art?.estimated_delivery ?? '',
  });
  const [kept, setKept] = useState(art?.image_urls ?? []);
  const [files, setFiles] = useState<File[]>([]);
  const [preview, setPreview] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const set = (k: keyof typeof f, v: string | boolean) => setF({ ...f, [k]: v });
  const text = (k: 'title' | 'category' | 'dimensions' | 'materials' | 'estimated_delivery', label: string, required = false) => (
    <label className="label">{label}<input className="field" required={required} maxLength={120} value={f[k]} onChange={(e) => set(k, e.target.value)} /></label>
  );
  const check = (k: 'is_limited_offer' | 'is_featured' | 'is_published' | 'customization_available', label: string) => (
    <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={f[k]} onChange={(e) => set(k, e.target.checked)} />{label}</label>
  );

  async function save(e: FormEvent) {
    e.preventDefault();
    if (f.is_published && !kept.length && !files.length) return setError('Add at least one image before publishing.');
    setBusy(true); setError('');
    let added: string[] = [];
    try {
      added = await uploadImages(ART_BUCKET, 'art', files);
      const row = {
        ...f, title: f.title.trim(), price: Number(f.price),
        original_price: f.original_price === '' ? null : Number(f.original_price),
        stock_quantity: f.stock_quantity === '' ? null : Number(f.stock_quantity),
        offer_expiry: f.is_limited_offer && f.offer_expiry ? new Date(f.offer_expiry).toISOString() : null,
        image_urls: [...kept, ...added],
      };
      const res = art
        ? await supabase.from('artworks').update(row).eq('id', art.id).select('id').single()
        : await supabase.from('artworks').insert(row).select('id').single();
      if (res.error) throw new Error(res.error.message);
      const dropped = (art?.image_urls ?? []).filter((p) => !kept.includes(p));
      if (dropped.length) await supabase.storage.from(ART_BUCKET).remove(dropped);
      toast('Artwork saved');
      onDone();
    } catch (err) {
      if (added.length) await supabase.storage.from(ART_BUCKET).remove(added);
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <Modal label={art ? 'Edit artwork' : 'Add artwork'} onClose={onDone}>
      <h2>{art ? 'Edit artwork' : 'Add artwork'}</h2>
      <form onSubmit={save} className="mt-5 grid gap-4 sm:grid-cols-2">
        {text('title', 'Title', true)}{text('category', 'Category', true)}
        <label className="label sm:col-span-2">Description<textarea className="field" rows={4} value={f.description} onChange={(e) => set('description', e.target.value)} /></label>
        <div className="sm:col-span-2">
          <label className="label">Images (JPG, PNG or WEBP, 5 MB each)
            <input className="field" type="file" multiple accept="image/jpeg,image/png,image/webp" onChange={(e) => {
              const picked = Array.from(e.target.files ?? []);
              const bad = picked.map(checkImage).find(Boolean);
              setError(bad ?? '');
              if (!bad) setFiles([...files, ...picked]);
              e.target.value = '';
            }} /></label>
          <div className="flex flex-wrap gap-3">
            {kept.map((p) => (
              <div key={p} className="mt-3 text-center"><img src={artUrl(p)} alt="" className="h-24 w-24 rounded-lg object-cover" />
                <button type="button" className="mt-1 cursor-pointer text-xs text-rose underline" onClick={() => setKept(kept.filter((x) => x !== p))}>Remove</button></div>
            ))}
            <Previews files={files} onRemove={(i) => setFiles(files.filter((_, n) => n !== i))} />
          </div>
        </div>
        <label className="label">Selling price (₹)<input className="field" type="number" min="0" step="0.01" required value={f.price} onChange={(e) => set('price', e.target.value)} /></label>
        <label className="label">Original price, if discounted (₹)<input className="field" type="number" min="0" step="0.01" value={f.original_price} onChange={(e) => set('original_price', e.target.value)} /></label>
        <label className="label">Availability
          <select className="field" value={f.availability_status} onChange={(e) => set('availability_status', e.target.value)}>{AVAILABILITY.map((s) => <option key={s}>{s}</option>)}</select></label>
        <label className="label">Stock quantity (optional)<input className="field" type="number" min="0" step="1" value={f.stock_quantity} onChange={(e) => set('stock_quantity', e.target.value)} /></label>
        {text('dimensions', 'Dimensions')}{text('materials', 'Materials used')}
        {text('estimated_delivery', 'Estimated delivery time')}
        {f.is_limited_offer && <label className="label">Offer expires<input className="field" type="datetime-local" value={f.offer_expiry} onChange={(e) => set('offer_expiry', e.target.value)} /></label>}
        <div className="flex flex-wrap gap-4 sm:col-span-2">
          {check('is_limited_offer', 'Limited-time offer')}{check('is_featured', 'Feature on homepage')}
          {check('customization_available', 'Can be customised')}{check('is_published', 'Published')}
        </div>
        {preview && (
          <div className="rounded-xl border border-dashed border-rose p-4 sm:col-span-2">
            <p className="mb-2 text-sm text-silver">Preview (not saved yet)</p>
            {kept[0] ? <img src={artUrl(kept[0])} alt="" className="mb-3 max-h-64" /> : files[0] && <p className="text-sm">New image shown in the thumbnails above.</p>}
            <h3>{f.title || 'Untitled'}</h3>
            <Price a={{ price: Number(f.price), original_price: f.original_price ? Number(f.original_price) : null } as Artwork} />
            <Badge text={f.availability_status} />
            <p className="mt-2 whitespace-pre-line text-silver">{f.description}</p>
          </div>
        )}
        {error && <p role="alert" className="text-red-200 sm:col-span-2">{error}</p>}
        <div className="flex gap-3 sm:col-span-2">
          <button className="btn" disabled={busy}>{busy ? 'Saving…' : 'Save artwork'}</button>
          <button type="button" className="btn-line" onClick={() => setPreview(!preview)}>{preview ? 'Hide preview' : 'Preview'}</button>
        </div>
      </form>
    </Modal>
  );
}
