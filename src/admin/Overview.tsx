import { Link } from 'react-router-dom';
import { ErrorBox } from '../components/ui';
import { supabase } from '../lib/supabase';
import { unwrap, useLive } from '../lib/useLive';
import { day } from '../lib/util';

const count = (table: string) => supabase.from(table).select('*', { count: 'exact', head: true });
async function n(q: PromiseLike<{ count: number | null; error: { message: string } | null }>) {
  const r = await q;
  if (r.error) throw new Error(r.error.message);
  return r.count ?? 0;
}

export default function Overview() {
  const { data, error, reload } = useLive(async () => {
    const stats = await Promise.all([
      n(count('artworks')),
      n(count('artworks').eq('availability_status', 'Available')),
      n(count('artworks').eq('availability_status', 'Sold')),
      n(count('artwork_listing').eq('offer_active', true)),
      n(count('profiles').eq('role', 'customer')),
      n(count('inquiries')),
      n(count('custom_art_requests').in('status', ['Submitted', 'Under Review'])),
      n(count('orders').eq('status', 'Placed')),
    ]);
    const recent = unwrap(await supabase.from('artworks').select('id,title,created_at,is_published').order('created_at', { ascending: false }).limit(5));
    return { stats, recent: recent ?? [] };
  }, [], ['artworks', 'inquiries', 'custom_art_requests', 'orders']);
  const labels = ['Total artworks', 'Available', 'Sold', 'Limited offers', 'Registered customers', 'Enquiries', 'Pending requests', 'New orders'];
  return (
    <>
      <h1 className="!text-3xl">Overview</h1>
      {error && <ErrorBox message={error} retry={reload} />}
      <dl className="mt-6 grid grid-cols-2 gap-4 md:grid-cols-4">
        {labels.map((l, i) => (
          <div key={l} className="panel flex flex-col-reverse"><dt className="text-sm text-silver">{l}</dt><dd className="font-display text-3xl">{data?.stats[i] ?? '…'}</dd></div>
        ))}
      </dl>
      <h2 className="mt-10 mb-4">Recently added</h2>
      <ul className="panel space-y-2">
        {data?.recent.map((a) => <li key={a.id} className="flex justify-between gap-3"><span>{a.title}{!a.is_published && ' (draft)'}</span><span className="text-sm text-silver">{day(a.created_at)}</span></li>)}
        {data && !data.recent.length && <li>No artwork yet. <Link className="text-rose underline" to="/admin/artworks">Add the first piece</Link></li>}
      </ul>
    </>
  );
}
