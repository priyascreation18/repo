import type { Artwork, Customization, Settings } from './types';

export const money = (n: number) =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2, minimumFractionDigits: 0 }).format(n);
export const day = (s: string) => new Date(s).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
export const isNew = (a: Artwork) => Date.now() - Date.parse(a.created_at) < 14 * 864e5;
export const artworkLink = (id: string) => `${location.origin}/artwork/${id}`;
/** Only allow in-app redirect targets. */
export const safeNext = (s: string | null) => (s && s.startsWith('/') && !s.startsWith('//') && !s.includes('\\') ? s : '/profile');
export const safeHttp = (s: string) => (/^https?:\/\//i.test(s) ? s : null);

export function inquiryMessage(a: Artwork, c: Customization) {
  const lines = [
    `Hello, I am interested in "${a.title}" (ID: ${a.id}).`,
    c.colors && `Colours: ${c.colors}`, c.size && `Size: ${c.size}`, c.frame && `Frame: ${c.frame}`,
    c.text && `Name or text: ${c.text}`, c.gift && 'Gift packaging: yes', c.notes && `Notes: ${c.notes}`,
    artworkLink(a.id), 'Could you tell me more about availability and next steps?',
  ];
  return lines.filter(Boolean).join('\n');
}

export function contactHref(method: 'whatsapp' | 'phone' | 'email', s: Settings, subject: string, body: string) {
  if (method === 'whatsapp') {
    let n = s.whatsapp_number.replace(/\D/g, '');
    if (n.length === 10) n = `91${n}`; // Indian mobile number typed without the country code
    return n ? `https://wa.me/${n}?text=${encodeURIComponent(body)}` : null;
  }
  if (method === 'phone') {
    const n = s.phone_number.replace(/[^\d+]/g, '');
    return n ? `tel:${n}` : null;
  }
  return s.email ? `mailto:${s.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}` : null;
}

type Priced = { price: number; original_price: number | null; is_limited_offer: boolean; offer_expiry: string | null };
/** Same rule as the database: an expired offer goes back to the original price. */
export const livePrice = (a: Priced) =>
  a.is_limited_offer && a.offer_expiry && Date.parse(a.offer_expiry) <= Date.now() && a.original_price != null ? a.original_price : a.price;

type Stocked = { availability_status: string; stock_quantity: number | null; is_published?: boolean };
/** Why a piece cannot be ordered, or '' if it can. */
export function unavailableReason(a: Stocked, qty = 1): string {
  if (a.is_published === false) return 'No longer available';
  if (a.availability_status === 'Sold' || a.stock_quantity === 0) return 'Sold out';
  if (a.availability_status === 'Reserved') return 'Reserved for another customer';
  if (a.stock_quantity == null && qty > 1) return 'One of a kind: only 1 can be ordered';
  if (a.stock_quantity != null && qty > a.stock_quantity) return `Only ${a.stock_quantity} left`;
  return '';
}
/** Highest quantity a customer can ask for. */
export const maxQty = (a: Stocked) => Math.min(a.stock_quantity ?? 1, 50);

export function describe(c: Record<string, unknown> | null | undefined) {
  const label: Record<string, string> = { colors: 'Colours', size: 'Size', frame: 'Frame', text: 'Text', gift: 'Gift packaging', notes: 'Notes' };
  return Object.entries(c ?? {}).filter(([k, v]) => label[k] && v && v !== 'No preference')
    .map(([k, v]) => `${label[k]}: ${v === true ? 'yes' : v}`).join(' · ');
}
