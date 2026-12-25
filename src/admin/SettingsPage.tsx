import { useEffect, useState, type FormEvent } from 'react';
import { useApp } from '../lib/app';
import { supabase } from '../lib/supabase';
import { ErrorBox, Loading } from '../components/ui';
import { greetingYear } from '../components/Festival';
import type { Festival, Settings } from '../lib/types';

const FIELDS = [['business_name', 'Business name'], ['artist_name', 'Artist name'], ['whatsapp_number', 'WhatsApp number (with country code, e.g. 919876543210)'],
  ['phone_number', 'Phone number (e.g. +919876543210)'], ['email', 'Email address'], ['site_url', 'Website address, used for links in emails (e.g. https://your-site.vercel.app)'], ['banner_title', 'Homepage headline'], ['banner_subtitle', 'Homepage subheading']] as const;
const EFFECTS: { id: Festival; label: string; note: string }[] = [
  { id: 'christmas', label: 'Christmas', note: 'Snowfall and a "Merry Christmas" bar' },
  { id: 'newyear', label: `New Year ${greetingYear()}`, note: 'Snowfall, gold confetti and a "Happy New Year" bar. The year is picked from the visitor\'s date' },
  { id: 'diwali', label: 'Diwali', note: 'Firework crackers and a "Happy Diwali" bar' },
];
const SOCIAL = ['instagram', 'facebook', 'youtube', 'etsy'];

export default function SettingsPage() {
  const { toast } = useApp();
  const [s, setS] = useState<Settings>();
  const [error, setError] = useState('');
  useEffect(() => {
    supabase.from('site_settings').select('*').eq('id', 1).single().then(({ data, error }) => {
      if (error) setError(error.message); else setS(data as Settings);
    });
  }, []);
  if (error) return <ErrorBox message={error} />;
  if (!s) return <Loading />;

  async function save(e: FormEvent) {
    e.preventDefault();
    const social_links = Object.fromEntries(Object.entries(s!.social_links).filter(([, v]) => v));
    const values: Record<string, unknown> = { social_links, about_text: s!.about_text };
    FIELDS.forEach(([k]) => (values[k] = s![k].trim()));
    const { error } = await supabase.from('site_settings').update(values).eq('id', 1).select('id').single();
    toast(error ? error.message : 'Settings saved', !!error);
  }
  async function setFestival(festival: Festival) {
    const { error } = await supabase.from('site_settings').update({ festival }).eq('id', 1).select('id').single();
    if (error) { toast(error.message, true); return; }
    setS({ ...s!, festival });
    toast(festival === 'none' ? 'Festival effect turned off' : 'Festival effect is live on the website');
  }
  return (
    <div className="grid max-w-2xl gap-6">
    <section className="panel">
      <h2 className="!text-2xl">Festival effect</h2>
      <p className="mt-2 text-sm text-silver">Pick one. It shows on the customer website straight away, no need to save below. Visitors can close the greeting bar.</p>
      <div className="mt-4 grid gap-3 sm:grid-cols-3">
        {EFFECTS.map((f) => (
          <button key={f.id} type="button" aria-pressed={s.festival === f.id} onClick={() => setFestival(f.id)}
            className={`cursor-pointer rounded-xl border p-4 text-left transition ${s.festival === f.id ? 'border-rose bg-amethyst/30' : 'border-silver/25 hover:border-rose'}`}>
            <span className="block font-semibold">{f.label}</span>
            <span className="mt-1 block text-xs text-silver">{f.note}</span>
            {s.festival === f.id && <span className="mt-2 block text-xs font-bold text-rose">On now</span>}
          </button>
        ))}
      </div>
      <div className="mt-4 flex flex-wrap gap-3">
        <button type="button" className="btn-line" disabled={s.festival === 'none'} onClick={() => setFestival('none')}>Turn off</button>
        <a className="btn-line" href="/" target="_blank" rel="noreferrer">Preview website</a>
      </div>
    </section>
    <form onSubmit={save} className="panel grid gap-4">
      <h1 className="!text-3xl">Settings</h1>
      {FIELDS.map(([k, label]) => (
        <label key={k} className="label">{label}<input className="field" type={k === 'email' ? 'email' : k === 'site_url' ? 'url' : 'text'} required={k === 'business_name' || k === 'banner_title'} value={s[k]} onChange={(e) => setS({ ...s, [k]: e.target.value })} /></label>
      ))}
      <label className="label">About the artist and business<textarea className="field" rows={5} value={s.about_text} onChange={(e) => setS({ ...s, about_text: e.target.value })} /></label>
      {SOCIAL.map((k) => (
        <label key={k} className="label capitalize">{k} link<input className="field" type="url" placeholder="https://" value={s.social_links[k] ?? ''} onChange={(e) => setS({ ...s, social_links: { ...s.social_links, [k]: e.target.value } })} /></label>
      ))}
      <button className="btn justify-self-start">Save settings</button>
    </form>
    </div>
  );
}
