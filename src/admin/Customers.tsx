import { useState } from 'react';
import { Link } from 'react-router-dom';
import { StatusBadge } from '../components/ArtCard';
import RefImages from '../components/RefImages';
import { Disclosure, Empty, ErrorBox, Facts, RowSummary } from '../components/ui';
import { useApp } from '../lib/app';
import { supabase } from '../lib/supabase';
import { unwrap, useLive } from '../lib/useLive';
import { REQUEST_STATUS, type CustomRequest, type Inquiry } from '../lib/types';
import { day } from '../lib/util';

const PAGE = 30;
function More({ show, onClick }: { show: boolean; onClick: () => void }) {
  return show ? <button className="btn-line mt-5" onClick={onClick}>Show more</button> : null;
}

export function Requests() {
  const { toast } = useApp();
  const [status, setStatus] = useState('');
  const [limit, setLimit] = useState(PAGE);
  const { data, error, reload } = useLive(async () => {
    let q = supabase.from('custom_art_requests').select('*, request_notes(admin_notes)').order('created_at', { ascending: false }).limit(limit);
    if (status) q = q.eq('status', status);
    return unwrap(await q) as CustomRequest[];
  }, [status, limit], ['custom_art_requests']);

  async function setRequestStatus(id: string, value: string) {
    const { error } = await supabase.from('custom_art_requests').update({ status: value }).eq('id', id);
    toast(error ? error.message : `Status is now ${value}. The customer has been notified.`, !!error);
    reload();
  }
  async function saveNote(id: string, note: string) {
    const { error } = await supabase.from('request_notes').upsert({ request_id: id, admin_notes: note });
    toast(error ? error.message : 'Note saved', !!error);
  }
  const wa = (p: string) => { const d = p.replace(/\D/g, ''); return d.length === 10 ? `91${d}` : d; };

  return (
    <>
      <h1 className="!text-3xl">Custom requests</h1>
      <label className="label mt-4 max-w-xs">Filter by status
        <select className="field" value={status} onChange={(e) => setStatus(e.target.value)}><option value="">All</option>{REQUEST_STATUS.map((s) => <option key={s}>{s}</option>)}</select></label>
      {error && <ErrorBox message={error} retry={reload} />}
      {data && !data.length && <div className="mt-6"><Empty>No requests to show.</Empty></div>}
      <div className="mt-6 space-y-2">
        {data?.map((r) => (
          <Disclosure key={r.id} summary={<RowSummary title={r.title} who={r.customer_name} date={day(r.created_at)} badge={<StatusBadge status={r.status} />} />}>
            <div className="grid gap-6 md:grid-cols-2">
              <Facts rows={[
                ['Customer', r.customer_name],
                ['Mobile', r.customer_phone && <span className="flex flex-wrap gap-x-3"><a className="text-rose underline" href={`tel:${r.customer_phone.replace(/[^\d+]/g, '')}`}>{r.customer_phone}</a><a className="text-rose underline" target="_blank" rel="noreferrer" href={`https://wa.me/${wa(r.customer_phone)}`}>WhatsApp</a></span>],
                ['Email', <a className="text-rose underline" href={`mailto:${r.customer_email}`}>{r.customer_email}</a>],
                ['Sent', day(r.created_at)],
                ['Size', r.preferred_size], ['Colours', r.preferred_colors], ['Budget', r.budget_range],
                ['Needed by', r.required_date && day(r.required_date)], ['Instructions', r.additional_instructions],
              ]} />
              <div>
                <p className="text-sm font-semibold">Description</p>
                <p className="mt-1 text-sm whitespace-pre-line text-silver">{r.description}</p>
                <RefImages paths={r.reference_image_urls} />
                <label className="label mt-4 max-w-xs">Request status
                  <select className="field" value={r.status} onChange={(e) => setRequestStatus(r.id, e.target.value)}>{REQUEST_STATUS.map((s) => <option key={s}>{s}</option>)}</select></label>
              </div>
            </div>
            <form className="mt-5" onSubmit={(e) => { e.preventDefault(); saveNote(r.id, String(new FormData(e.currentTarget).get('note'))); }}>
              <label className="label">Internal notes (customers cannot see these)
                <textarea name="note" className="field" rows={2} defaultValue={r.request_notes?.admin_notes ?? ''} /></label>
              <button className="btn-line mt-2">Save note</button>
            </form>
          </Disclosure>
        ))}
      </div>
      <More show={data?.length === limit} onClick={() => setLimit(limit + PAGE)} />
    </>
  );
}

export function Inquiries() {
  const [limit, setLimit] = useState(PAGE);
  const { data, error, reload } = useLive(async () =>
    unwrap(await supabase.from('inquiries').select('*, profiles(full_name,email)').order('created_at', { ascending: false }).limit(limit)) as Inquiry[],
    [limit], ['inquiries']);
  return (
    <>
      <h1 className="!text-3xl">Enquiries</h1>
      {error && <ErrorBox message={error} retry={reload} />}
      {data && !data.length && <div className="mt-6"><Empty>No enquiries yet.</Empty></div>}
      <ul className="mt-6 space-y-4">
        {data?.map((q) => (
          <li key={q.id} className="panel">
            <h3>{q.artwork_id ? <Link to={`/artwork/${q.artwork_id}`}>{q.artwork_title}</Link> : `${q.artwork_title} (deleted)`}</h3>
            <p className="text-sm text-silver">{q.profiles?.full_name || 'Customer'}, {q.profiles?.email}. By {q.contact_method} on {day(q.created_at)}</p>
            <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 text-sm">
              {Object.entries(q.customization_details).filter(([, v]) => v).map(([k, v]) => (
                <div key={k} className="contents"><dt className="font-semibold capitalize">{k}</dt><dd className="text-silver">{v === true ? 'Yes' : String(v)}</dd></div>
              ))}
            </dl>
          </li>
        ))}
      </ul>
      <More show={data?.length === limit} onClick={() => setLimit(limit + PAGE)} />
    </>
  );
}
