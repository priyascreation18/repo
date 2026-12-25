import { useState } from 'react';
import { StatusBadge } from '../components/ArtCard';
import { Disclosure, Empty, ErrorBox, Facts, RowSummary } from '../components/ui';
import { useApp } from '../lib/app';
import { supabase } from '../lib/supabase';
import { unwrap, useLive } from '../lib/useLive';
import { ORDER_STATUS, type Order } from '../lib/types';
import { day, describe, money } from '../lib/util';

const PAGE = 30;
const waNumber = (p: string) => { const d = p.replace(/\D/g, ''); return d.length === 10 ? `91${d}` : d; };

export default function Orders() {
  const { toast } = useApp();
  const [status, setStatus] = useState('');
  const [limit, setLimit] = useState(PAGE);
  const { data, error, reload } = useLive(async () => {
    let q = supabase.from('orders').select('*, order_items(*)').order('created_at', { ascending: false }).limit(limit);
    if (status) q = q.eq('status', status);
    return unwrap(await q) as Order[];
  }, [status, limit], ['orders']);

  async function change(o: Order, value: string) {
    if (value === 'Cancelled' && !window.confirm(`Cancel order #${o.order_no}? The pieces go back into stock. This cannot be undone.`)) return reload();
    const { error } = await supabase.from('orders').update({ status: value }).eq('id', o.id);
    toast(error ? error.message : `Order #${o.order_no} is now ${value}. The customer has been notified.`, !!error);
    reload();
  }

  return (
    <>
      <h1 className="!text-3xl">Orders</h1>
      <label className="label mt-4 max-w-xs">Filter by status
        <select className="field" value={status} onChange={(e) => setStatus(e.target.value)}><option value="">All</option>{ORDER_STATUS.map((s) => <option key={s}>{s}</option>)}</select></label>
      {error && <ErrorBox message={error} retry={reload} />}
      {data && !data.length && <div className="mt-6"><Empty>No orders to show.</Empty></div>}
      <div className="mt-6 space-y-2">
        {data?.map((o) => {
          const pieces = o.order_items.reduce((n, i) => n + i.quantity, 0);
          return (
            <Disclosure key={o.id} summary={
              <RowSummary title={`Order #${o.order_no}`} who={`${o.customer_name} · ${pieces} piece${pieces === 1 ? '' : 's'} · ${money(o.total)}`} date={day(o.created_at)} badge={<StatusBadge status={o.status} />} />}>
              <div className="grid gap-6 md:grid-cols-2">
                <div>
                  <Facts rows={[
                    ['Customer', o.customer_name],
                    ['Mobile', <span className="flex flex-wrap gap-x-3"><a className="text-rose underline" href={`tel:${o.phone.replace(/[^\d+]/g, '')}`}>{o.phone}</a><a className="text-rose underline" target="_blank" rel="noreferrer" href={`https://wa.me/${waNumber(o.phone)}`}>WhatsApp</a></span>],
                    ['Email', <a className="text-rose underline" href={`mailto:${o.email}`}>{o.email}</a>],
                    ['Address', <span className="whitespace-pre-line">{o.address}</span>],
                    ['Notes', <span className="whitespace-pre-line">{o.notes}</span>],
                  ]} />
                </div>
                <div>
                  <ul className="space-y-2">
                    {o.order_items.map((i) => (
                      <li key={i.id} className="flex justify-between gap-3 text-sm">
                        <span><span className="font-semibold">{i.quantity} × {i.title}</span>{describe(i.customization) && <span className="block text-xs text-silver">{describe(i.customization)}</span>}</span>
                        <span className="shrink-0 text-silver">{money(i.unit_price * i.quantity)}</span>
                      </li>
                    ))}
                  </ul>
                  <p className="mt-3 flex justify-between border-t border-silver/20 pt-3 text-lg font-bold"><span>Total</span><span>{money(o.total)}</span></p>
                  <label className="label mt-4 max-w-xs">Order status
                    <select className="field" value={o.status} disabled={o.status === 'Cancelled'} onChange={(e) => change(o, e.target.value)}>
                      {ORDER_STATUS.map((s) => <option key={s}>{s}</option>)}
                    </select></label>
                </div>
              </div>
            </Disclosure>
          );
        })}
      </div>
      {data?.length === limit && <button className="btn-line mt-5" onClick={() => setLimit(limit + PAGE)}>Show more</button>}
    </>
  );
}
