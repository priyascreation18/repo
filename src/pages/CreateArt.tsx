import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Previews } from '../components/ui';
import { useApp } from '../lib/app';
import { checkImage, REF_BUCKET, supabase, uploadImages } from '../lib/supabase';

const BLANK = { customer_name: '', customer_phone: '', title: '', description: '', preferred_size: '', preferred_colors: '', budget_range: '', required_date: '', additional_instructions: '' };

export default function CreateArt() {
  const { session, authReady, toast } = useApp();
  const [form, setForm] = useState(BLANK);
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);
  const successRef = useRef<HTMLDivElement>(null);
  useEffect(() => { if (done) successRef.current?.scrollIntoView({ block: 'center' }); }, [done]);
  const bind = (k: keyof typeof BLANK) => ({ value: form[k], onChange: (e: { target: { value: string } }) => setForm({ ...form, [k]: e.target.value }) });
  const now = new Date();
  const today = new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);

  function addFiles(list: FileList | null) {
    const picked = Array.from(list ?? []);
    const bad = picked.map(checkImage).find(Boolean);
    if (bad) return setError(bad);
    if (files.length + picked.length > 5) return setError('You can attach up to 5 images.');
    setError('');
    setFiles([...files, ...picked]);
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!session) return;
    setBusy(true); setError('');
    let paths: string[] = [];
    try {
      paths = await uploadImages(REF_BUCKET, session.user.id, files);
      const { error } = await supabase.from('custom_art_requests').insert({
        ...form, customer_name: form.customer_name.trim(), customer_phone: form.customer_phone.trim(), customer_email: session.user.email ?? '', title: form.title.trim(),
        description: form.description.trim(), required_date: form.required_date || null,
        user_id: session.user.id, reference_image_urls: paths,
      });
      if (error) throw new Error(error.message);
      setDone(true); setForm(BLANK); setFiles([]);
      toast('Request sent');
    } catch (err) {
      if (paths.length) await supabase.storage.from(REF_BUCKET).remove(paths);
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section id="create" className="wrap max-w-3xl scroll-mt-20 pt-20">
      <h2>Create your own art</h2>
      <p className="mt-3 text-silver">Describe what you imagine. Reference pictures help the artist match it.</p>
      {!authReady ? <div className="skeleton mt-8 h-80" /> : !session ? (
        <div className="panel mt-8">
          <p>Log in or create an account to send a request, so you can follow its progress.</p>
          <Link className="btn mt-4" to="/login?next=/create">Log in to continue</Link>
        </div>
      ) : done ? (
        <div ref={successRef} className="mt-8 scroll-mt-24 overflow-hidden rounded-2xl border border-emerald-400/50 bg-panel" role="status">
          <p className="flex items-center gap-3 bg-emerald-600 px-5 py-4 text-lg font-bold text-white"><span aria-hidden="true">✓</span>Your request has been sent</p>
          <div className="p-5 md:p-7">
            <p className="text-silver">The artist will review it. We will notify you here and by email when its status changes. If the email is not in your inbox, check Spam or Promotions and mark it as "Not spam".</p>
            <div className="mt-5 flex flex-wrap gap-3"><Link className="btn" to="/profile">View my requests</Link><button className="btn-line" onClick={() => setDone(false)}>Send another</button></div>
          </div>
        </div>
      ) : (
        <form onSubmit={submit} className="panel mt-8 grid gap-4 sm:grid-cols-2">
          <label className="label">Your name<input className="field" required maxLength={120} autoComplete="off" {...bind('customer_name')} /></label>
          <label className="label">Mobile number<input className="field" type="tel" inputMode="tel" required maxLength={20} pattern="[0-9+() \-]{10,20}" title="Enter a 10 digit mobile number" placeholder="e.g. 98765 43210" autoComplete="off" {...bind('customer_phone')} /></label>
          <label className="label sm:col-span-2">Email address (verified)<input className="field opacity-80" type="email" readOnly value={session.user.email ?? ''} /></label>
          <label className="label sm:col-span-2">Artwork idea title<input className="field" required maxLength={160} {...bind('title')} /></label>
          <label className="label sm:col-span-2">Detailed description<textarea className="field" rows={5} required maxLength={4000} {...bind('description')} /></label>
          <div className="sm:col-span-2">
            <label className="label">Reference images (up to 5, JPG, PNG or WEBP, 5 MB each)
              <input className="field" type="file" multiple accept="image/jpeg,image/png,image/webp" onChange={(e) => { addFiles(e.target.files); e.target.value = ''; }} />
            </label>
            <Previews files={files} onRemove={(i) => setFiles(files.filter((_, n) => n !== i))} />
          </div>
          <label className="label">Preferred size<input className="field" maxLength={100} {...bind('preferred_size')} /></label>
          <label className="label">Preferred colours<input className="field" maxLength={200} {...bind('preferred_colors')} /></label>
          <label className="label">Budget range
            <select className="field" {...bind('budget_range')}>
              <option value="">Not sure yet</option>
              {['Under ₹2,500', '₹2,500 – ₹5,000', '₹5,000 – ₹10,000', '₹10,000 – ₹25,000', 'Above ₹25,000'].map((b) => <option key={b}>{b}</option>)}
            </select></label>
          <label className="label">Needed by<input className="field" type="date" min={today} {...bind('required_date')} /></label>
          <label className="label sm:col-span-2">Additional instructions<textarea className="field" rows={3} maxLength={2000} {...bind('additional_instructions')} /></label>
          {error && <p role="alert" className="text-red-200 sm:col-span-2">{error}</p>}
          <button className="btn sm:col-span-2" disabled={busy}>{busy ? 'Sending…' : 'Send request'}</button>
        </form>
      )}
    </section>
  );
}
