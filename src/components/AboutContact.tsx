import { useApp } from '../lib/app';
import { contactHref } from '../lib/util';

/** Shows 9876543210 or 919876543210 as +91 98765 43210. Other formats are left as typed. */
function pretty(n: string) {
  const m = n.replace(/\D/g, '').match(/^(?:91)?(\d{5})(\d{5})$/);
  return m ? `+91 ${m[1]} ${m[2]}` : n;
}

const ICONS = {
  whatsapp: 'M21 11.5a8.5 8.5 0 0 1-12.6 7.4L3 20.5l1.6-5.2A8.5 8.5 0 1 1 21 11.5ZM8.5 11.5h.01M12.5 11.5h.01M16.5 11.5h.01',
  phone: 'M5 3h4l2 5-2.5 1.5a12 12 0 0 0 6 6L16 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 5a2 2 0 0 1 2-2Z',
  email: 'M3 6a1 1 0 0 1 1-1h16a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V6Zm.5.5 8.5 6.5 8.5-6.5',
};

export function About() {
  const { settings } = useApp();
  const paragraphs = settings.about_text.split(/\n\s*\n/).filter((p) => p.trim());
  return (
    <section id="about" className="mx-auto mt-24 max-w-2xl scroll-mt-20 text-center">
      <h2>About {settings.artist_name || 'the artist'}</h2>
      <div className="mt-6 space-y-4 text-base leading-loose text-silver sm:text-lg">
        {paragraphs.map((p, i) => <p key={i} className="whitespace-pre-line">{p}</p>)}
      </div>
    </section>
  );
}

export function Contact() {
  const { settings, toast } = useApp();
  const hello = `Hello, I found you through ${settings.business_name}.`;
  const cards = ([
    { id: 'whatsapp', title: 'WhatsApp', value: pretty(settings.whatsapp_number), raw: settings.whatsapp_number, action: 'Start a chat', tone: 'from-emerald-400 to-teal-500' },
    { id: 'phone', title: 'Phone', value: pretty(settings.phone_number), raw: settings.phone_number, action: 'Call now', tone: 'from-sky-400 to-blue-600' },
    { id: 'email', title: 'Email', value: settings.email, raw: settings.email, action: 'Write an email', tone: 'from-rose to-amethyst' },
  ] as const).map((c) => ({ ...c, href: contactHref(c.id, settings, `Hello from ${settings.business_name}`, hello) })).filter((c) => c.href);

  async function copy(text: string) {
    try { await navigator.clipboard.writeText(text); toast('Copied'); }
    catch { window.prompt('Copy this', text); }
  }

  return (
    <section id="contact" className="mt-24 scroll-mt-20 text-center">
      <h2>Contact</h2>
      <p className="mt-3 text-silver">Ask about a piece, an order or a custom design.</p>
      {!cards.length && <p className="mt-6 text-silver">Contact details are coming soon.</p>}
      <ul className="mx-auto mt-9 grid max-w-4xl gap-4 md:grid-cols-3 md:gap-5">
        {cards.map((c) => (
          <li key={c.id} className="flex flex-col overflow-hidden rounded-2xl border border-silver/15 bg-panel transition hover:-translate-y-1 hover:border-rose/60">
            <span className={`h-1.5 bg-gradient-to-r ${c.tone}`} />
            <a href={c.href!} {...(c.id === 'whatsapp' ? { target: '_blank', rel: 'noreferrer' } : {})}
              className="flex flex-1 items-center gap-4 p-5 text-left md:flex-col md:p-7 md:text-center">
              <span className={`grid h-14 w-14 shrink-0 place-items-center rounded-full bg-gradient-to-br text-night ${c.tone}`}>
                <svg viewBox="0 0 24 24" className="h-7 w-7" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={ICONS[c.id]} /></svg>
              </span>
              <span className="min-w-0">
                <span className="block font-display text-xl">{c.title}</span>
                <span className="mt-1 block text-sm break-words text-silver">{c.value}</span>
                <span className="mt-2 block text-sm font-bold text-rose">{c.action}</span>
              </span>
            </a>
            <button type="button" onClick={() => copy(c.raw)} aria-label={`Copy ${c.title}`}
              className="min-h-11 cursor-pointer border-t border-silver/15 text-sm text-silver hover:text-pearl">Copy</button>
          </li>
        ))}
      </ul>
    </section>
  );
}
