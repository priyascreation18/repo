import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ArtGrid, GridSkeleton } from '../components/ArtCard';
import { Empty, ErrorBox } from '../components/ui';
import { supabase } from '../lib/supabase';
import { unwrap, useLive } from '../lib/useLive';
import { AVAILABILITY, type Artwork } from '../lib/types';

const PAGE = 9;

export default function Gallery() {
  const [params, setParams] = useSearchParams();
  const get = (k: string) => params.get(k) ?? '';
  const q = get('q'), category = get('category'), status = get('status'), min = get('min'), max = get('max');
  const sort = get('sort') || 'newest';
  const page = Math.max(1, Number(get('page')) || 1);
  const [search, setSearch] = useState(q);
  const [filters, setFilters] = useState(false);
  useEffect(() => setSearch(q), [q]);

  const set = (k: string, v: string) => setParams((p) => {
    const n = new URLSearchParams(p);
    if (v) n.set(k, v); else n.delete(k);
    if (k !== 'page') n.delete('page');
    return n;
  }, { replace: true });

  useEffect(() => {
    if (search === q) return;
    const t = setTimeout(() => set('q', search), 350);
    return () => clearTimeout(t);
  }, [search]); // eslint-disable-line

  const categories = useLive(async () => {
    const rows = unwrap(await supabase.from('artworks').select('category').eq('is_published', true)) as { category: string }[];
    return [...new Set(rows.map((r) => r.category))].sort();
  }, [], ['artworks']).data ?? [];

  const { data, error, loading, reload } = useLive(async () => {
    let query = supabase.from('artwork_listing').select('*', { count: 'exact' }).eq('is_published', true);
    if (q) query = query.ilike('title', `%${q.replace(/[\\%_]/g, '\\$&')}%`);
    if (category) query = query.eq('category', category);
    if (status) query = query.eq('availability_status', status);
    if (min && !Number.isNaN(+min)) query = query.gte('current_price', +min);
    if (max && !Number.isNaN(+max)) query = query.lte('current_price', +max);
    const [col, asc] = ({ newest: ['created_at', false], low: ['current_price', true], high: ['current_price', false], popular: ['popularity', false] } as
      Record<string, [string, boolean]>)[sort] ?? ['created_at', false];
    const res = await query.order(col, { ascending: asc }).order('id').range((page - 1) * PAGE, page * PAGE - 1);
    if (res.error?.code === 'PGRST103') return { items: [], count: 0 }; // page past the end
    return { items: unwrap(res) as Artwork[], count: res.count ?? 0 };
  }, [params.toString()], ['artworks']);

  const pages = Math.max(1, Math.ceil((data?.count ?? 0) / PAGE));
  useEffect(() => { if (data && !loading && page > pages) set('page', ''); }, [data, loading]); // eslint-disable-line

  return (
    <section id="gallery" className="wrap scroll-mt-20 pt-20">
      <h2>Gallery</h2>
      <button type="button" className="btn-line mt-5 mb-6 w-full sm:hidden" aria-expanded={filters} onClick={() => setFilters(!filters)}>
        {filters ? 'Hide filters' : 'Search and filter'}
      </button>
      <form className={`panel mb-6 gap-4 sm:my-8 sm:grid sm:grid-cols-2 lg:grid-cols-3 ${filters ? 'grid' : 'hidden'}`} onSubmit={(e) => e.preventDefault()}>
        <label className="label">Search by name<input className="field" type="search" value={search} onChange={(e) => setSearch(e.target.value)} /></label>
        <label className="label">Category
          <select className="field" value={category} onChange={(e) => set('category', e.target.value)}>
            <option value="">All categories</option>{categories.map((c) => <option key={c}>{c}</option>)}
          </select></label>
        <label className="label">Availability
          <select className="field" value={status} onChange={(e) => set('status', e.target.value)}>
            <option value="">Any availability</option>{AVAILABILITY.map((s) => <option key={s}>{s}</option>)}
          </select></label>
        <label className="label">Lowest price (₹)<input className="field" type="number" min="0" value={min} onChange={(e) => set('min', e.target.value)} /></label>
        <label className="label">Highest price (₹)<input className="field" type="number" min="0" value={max} onChange={(e) => set('max', e.target.value)} /></label>
        <label className="label">Sort by
          <select className="field" value={sort} onChange={(e) => set('sort', e.target.value)}>
            <option value="newest">Newest</option><option value="low">Price: low to high</option>
            <option value="high">Price: high to low</option><option value="popular">Most popular</option>
          </select></label>
      </form>

      {error && <ErrorBox message={error} retry={reload} />}
      {loading && !data ? <GridSkeleton /> : data && (
        data.items.length ? <ArtGrid items={data.items} /> : (
          <Empty>No pieces match these filters.<br /><button className="btn-line mt-4" onClick={() => setParams({})}>Clear filters</button></Empty>
        )
      )}
      {pages > 1 && (
        <nav aria-label="Pages" className="mt-12 flex items-center justify-center gap-4">
          <button className="btn-line" disabled={page <= 1} onClick={() => { set('page', String(page - 1)); document.getElementById('gallery')?.scrollIntoView(); }}>Previous</button>
          <span className="text-sm">Page {page} of {pages}</span>
          <button className="btn-line" disabled={page >= pages} onClick={() => { set('page', String(page + 1)); document.getElementById('gallery')?.scrollIntoView(); }}>Next</button>
        </nav>
      )}
    </section>
  );
}
