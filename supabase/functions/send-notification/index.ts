// Emails a person when a row is added to public.notifications.
// Called by the database trigger in migrations/005_email.sql. Runs on Supabase, so keys never reach the browser.
import { createClient } from 'npm:@supabase/supabase-js@2';

// ---- helpers -------------------------------------------------------------------------------------------------
const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const rupees = (n: number) => '₹' + Number(n).toLocaleString('en-IN');
const when = (s: string) => new Date(s).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' });

// Where each kind of email sends people on the website.
const PATHS: Record<string, string> = { account: '/profile', order: '/profile', 'admin-requests': '/admin/requests', 'admin-inquiries': '/admin/inquiries', 'admin-orders': '/admin/orders' };
const BUTTONS: Record<string, string> = { account: 'View my request', order: 'View my order', 'admin-requests': 'Open custom requests', 'admin-inquiries': 'Open enquiries', 'admin-orders': 'Open orders' };

const LABELS: Record<string, string> = { colors: 'Colours', size: 'Size', frame: 'Frame', text: 'Text', gift: 'Gift packaging', notes: 'Notes' };
const custom = (c: Record<string, unknown> | null) => Object.entries(c ?? {}).filter(([k, v]) => LABELS[k] && v && v !== 'No preference').map(([k, v]) => `${LABELS[k]}: ${v === true ? 'yes' : v}`).join(', ');

const TONES: Record<string, [string, string]> = {
  Submitted: ['#BAE6FD', '#082F49'], 'Under Review': ['#FDE68A', '#451A03'], Accepted: ['#6EE7B7', '#022C22'], 'In Progress': ['#C4B5FD', '#2E1065'],
  Completed: ['#16A34A', '#FFFFFF'], Rejected: ['#EF4444', '#FFFFFF'], Placed: ['#BAE6FD', '#082F49'], Confirmed: ['#6EE7B7', '#022C22'],
  Shipped: ['#C4B5FD', '#2E1065'], Delivered: ['#16A34A', '#FFFFFF'], Cancelled: ['#EF4444', '#FFFFFF'],
};
const pill = (s: string) => `<span style="display:inline-block;padding:4px 12px;border-radius:999px;font-size:13px;font-weight:bold;background:${(TONES[s] ?? TONES.Placed)[0]};color:${(TONES[s] ?? TONES.Placed)[1]}">${esc(s)}</span>`;

const link = (href: string, text: string) => `<a href="${esc(href)}" style="color:#E3B5C9">${esc(text)}</a>`;
const row = (k: string, v: string) => (v ? `<tr><td style="padding:5px 14px 5px 0;color:#C9CED6;vertical-align:top;white-space:nowrap">${k}</td><td style="padding:5px 0;vertical-align:top">${v}</td></tr>` : '');
const facts = (rows: string) => `<table style="border-collapse:collapse;font-size:14px;line-height:1.5;margin:14px 0">${rows}</table>`;
const phoneRow = (phone: string) => {
  if (!phone) return '';
  const digits = phone.replace(/\D/g, '');
  return row('Mobile', `${link('tel:' + digits, phone)} &nbsp;·&nbsp; ${link('https://wa.me/' + (digits.length === 10 ? '91' + digits : digits), 'WhatsApp')}`);
};
const emailRow = (email: string) => row('Email', link('mailto:' + email, email));

const itemsTable = (o: any) => {
  const rows = (o.order_items ?? []).map((i: any) =>
    `<tr><td style="padding:7px 0;border-top:1px solid #2c3a66">${i.quantity} × ${esc(i.title)}${custom(i.customization) ? `<br><span style="font-size:12px;color:#C9CED6">${esc(custom(i.customization))}</span>` : ''}</td>
     <td style="padding:7px 0;border-top:1px solid #2c3a66;text-align:right;white-space:nowrap;vertical-align:top">${rupees(i.unit_price * i.quantity)}</td></tr>`).join('');
  return `<table style="width:100%;border-collapse:collapse;font-size:14px;margin:14px 0 4px">${rows}
    <tr><td style="padding:9px 0;border-top:1px solid #2c3a66"><b>Total</b></td><td style="padding:9px 0;border-top:1px solid #2c3a66;text-align:right"><b>${rupees(o.total)}</b></td></tr></table>`;
};

// ---- the function --------------------------------------------------------------------------------------------
Deno.serve(async (req) => {
  if (!Deno.env.get('WEBHOOK_SECRET') || req.headers.get('x-webhook-secret') !== Deno.env.get('WEBHOOK_SECRET')) {
    return new Response('Forbidden', { status: 401 });
  }
  const { record } = await req.json();
  if (!record?.user_id || !record?.message) return new Response('Bad request', { status: 400 });

  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  const [profileRes, settingsRes] = await Promise.all([
    db.from('profiles').select('email').eq('id', record.user_id).maybeSingle(),
    db.from('site_settings').select('business_name, site_url').eq('id', 1).maybeSingle(),
  ]);
  if (profileRes.error) console.error('Could not read profiles:', profileRes.error.message);
  let to: string | undefined = profileRes.data?.email || undefined;
  if (!to) {
    const { data, error } = await db.auth.admin.getUserById(record.user_id);
    if (error) console.error('Could not read the account:', error.message);
    to = data?.user?.email ?? undefined;
  }
  if (!to) {
    console.error('No email found for user', record.user_id);
    return new Response('No email on file', { status: 500 });
  }

  const brand = settingsRes.data?.business_name || 'Our studio';
  const siteRaw = (settingsRes.data?.site_url || Deno.env.get('SITE_URL') || '').trim().replace(/\/+$/, '');
  const site = /^https?:\/\//i.test(siteRaw) ? siteRaw : '';
  if (!site) console.warn('No website address set, so the email has no link. Add it in Admin > Settings.');

  // The customer's own details, so the artist can act without opening the site.
  let details = '';
  let replyTo: string | undefined;
  try {
    if (record.ref_id && (record.kind === 'admin-orders' || record.kind === 'order')) {
      const { data: o, error } = await db.from('orders').select('*, order_items(*)').eq('id', record.ref_id).maybeSingle();
      if (error) console.error('Could not read the order:', error.message);
      if (o && record.kind === 'admin-orders') {
        replyTo = o.email;
        details = `${pill(o.status)}${itemsTable(o)}${facts(
          row('Name', esc(o.customer_name)) + phoneRow(o.phone) + emailRow(o.email) +
          row('Address', esc(o.address).replace(/\n/g, '<br>')) + row('Notes', esc(o.notes).replace(/\n/g, '<br>')) + row('Placed', when(o.created_at)))}`;
      } else if (o) {
        details = `${pill(o.status)}${itemsTable(o)}`;
      }
    } else if (record.ref_id && (record.kind === 'admin-requests' || record.kind === 'account')) {
      const { data: r, error } = await db.from('custom_art_requests').select('*').eq('id', record.ref_id).maybeSingle();
      if (error) console.error('Could not read the request:', error.message);
      if (r && record.kind === 'admin-requests') {
        replyTo = r.customer_email;
        let refs = '';
        if (r.reference_image_urls?.length) {
          const { data: signed } = await db.storage.from('custom-art-references').createSignedUrls(r.reference_image_urls, 60 * 60 * 24 * 7);
          refs = (signed ?? []).filter((s: any) => s.signedUrl).map((s: any, n: number) => link(s.signedUrl, `Reference image ${n + 1}`)).join('<br>');
        }
        details = `${pill(r.status)}${facts(
          row('Name', esc(r.customer_name)) + phoneRow(r.customer_phone) + emailRow(r.customer_email) +
          row('Idea', `<b>${esc(r.title)}</b>`) + row('Description', esc(r.description).replace(/\n/g, '<br>')) +
          row('Size', esc(r.preferred_size)) + row('Colours', esc(r.preferred_colors)) + row('Budget', esc(r.budget_range)) +
          row('Needed by', r.required_date ? when(r.required_date) : '') + row('Instructions', esc(r.additional_instructions).replace(/\n/g, '<br>')) +
          row('Images', refs ? refs + '<br><span style="font-size:12px;color:#9AA3B5">Links work for 7 days. They are always in the admin page.</span>' : ''))}`;
      } else if (r) {
        details = `${pill(r.status)}${facts(row('Request', `<b>${esc(r.title)}</b>`) + row('Sent', when(r.created_at)))}`;
      }
    } else if (record.ref_id && record.kind === 'admin-inquiries') {
      const { data: q, error } = await db.from('inquiries').select('*, profiles(full_name, email)').eq('id', record.ref_id).maybeSingle();
      if (error) console.error('Could not read the enquiry:', error.message);
      if (q) {
        replyTo = q.profiles?.email;
        details = facts(row('Customer', esc(q.profiles?.full_name)) + (q.profiles?.email ? emailRow(q.profiles.email) : '') +
          row('Artwork', `<b>${esc(q.artwork_title)}</b>`) + row('Contacted by', esc(q.contact_method)) + row('Choices', esc(custom(q.customization_details))));
      }
    }
  } catch (e) {
    console.error('Could not build the details:', e); // the plain message is still sent
  }

  const path = PATHS[record.kind] ?? '/profile';
  const buttons = site ? `<p style="margin:22px 0 6px"><a href="${esc(site + path)}" style="display:inline-block;background:#6D4AA8;color:#FFFFFF;padding:13px 24px;border-radius:999px;text-decoration:none;font-weight:bold">${esc(BUTTONS[record.kind] ?? 'Open')}</a>
      &nbsp; <a href="${esc(site)}" style="display:inline-block;padding:13px 10px;color:#E3B5C9;text-decoration:underline">Visit website</a></p>` : '';
  const html = `<div style="background:#0A1027;padding:24px 10px"><div style="font-family:Arial,Helvetica,sans-serif;max-width:560px;margin:auto;padding:28px;background:#101935;color:#FAF8F5;border-radius:14px">
    <h2 style="margin:0 0 16px;font-family:Georgia,serif;font-size:24px">${esc(brand)}</h2>
    <p style="font-size:17px;line-height:1.5;margin:0 0 10px">${esc(record.message)}</p>
    ${details}${buttons}
    <p style="margin:18px 0 0;font-size:12px;color:#9AA3B5">Tip: if emails from us land in Spam or Promotions, open one and choose "Not spam" so the next ones reach your inbox.</p>
    ${site ? `<p style="margin:8px 0 0;font-size:12px;color:#9AA3B5">If the button does not work, open ${esc(site + path)}</p>` : ''}
  </div></div>`;

  const subject = `${brand}: ${record.message}`.slice(0, 150);
  const fromName = brand.replace(/[<>",]/g, '');
  let res: Response;
  if (Deno.env.get('BREVO_API_KEY')) {
    // Brevo: works for any recipient without owning a domain (see README). FROM_EMAIL must be a sender verified in Brevo.
    res = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: { 'api-key': Deno.env.get('BREVO_API_KEY')!, 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        sender: { name: fromName, email: Deno.env.get('FROM_EMAIL') }, to: [{ email: to }],
        ...(replyTo ? { replyTo: { email: replyTo } } : {}), subject, htmlContent: html,
      }),
    });
  } else {
    res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${Deno.env.get('RESEND_API_KEY')}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: `${fromName} <${Deno.env.get('FROM_EMAIL') || 'onboarding@resend.dev'}>`,
        to: [to], ...(replyTo ? { reply_to: replyTo } : {}), subject, html,
      }),
    });
  }
  if (!res.ok) console.error('The email service refused the email:', res.status, await res.text());
  return new Response(res.ok ? 'Sent' : 'Email failed', { status: res.ok ? 200 : 502 });
});
