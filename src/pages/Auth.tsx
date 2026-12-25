import { useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { useTitle } from '../components/ui';
import { useApp } from '../lib/app';
import { supabase } from '../lib/supabase';
import { safeNext } from '../lib/util';

type Mode = 'login' | 'register' | 'forgot';
const HEADING = { login: 'Log in', register: 'Create an account', forgot: 'Reset your password' };
const SPAM = ' If you do not see it in a few minutes, check your Spam or Promotions folder and mark it as "Not spam" so future emails reach your inbox.';

export function Login() {
  const { session, toast } = useApp();
  const [params] = useSearchParams();
  const next = safeNext(params.get('next'));
  const [mode, setMode] = useState<Mode>('login');
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [busy, setBusy] = useState(false);
  useTitle(HEADING[mode]);
  if (session) return <Navigate to={next} replace />;

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(''); setInfo(''); setBusy(true);
    const { email, password, name } = form;
    if (mode === 'login') {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) setError(error.message); else toast('Welcome back');
    } else if (mode === 'register') {
      const { data, error } = await supabase.auth.signUp({
        email, password, options: { data: { full_name: name.trim() }, emailRedirectTo: location.origin + next },
      });
      if (error) setError(error.message);
      // With email confirmation on, Supabase hides "already registered" by returning a fake success with no identities and sending no email.
      else if (data.user && (data.user.identities?.length ?? 0) === 0) {
        setError('An account with this email already exists. Log in, or use "Forgot password" if you do not remember the password.');
      }
      else if (!data.session) setInfo('Check your email to confirm your account, then log in.' + SPAM);
      else toast('Account created');
    } else {
      const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${location.origin}/reset-password` });
      if (error) setError(error.message); else setInfo('If that email has an account, a reset link is on its way.' + SPAM);
    }
    setBusy(false);
  }
  const bind = (k: keyof typeof form) => ({ value: form[k], onChange: (e: { target: { value: string } }) => setForm({ ...form, [k]: e.target.value }) });
  const go = (m: Mode) => () => { setMode(m); setError(''); setInfo(''); };

  return (
    <div className="wrap max-w-md py-14">
      <form onSubmit={submit} className="panel space-y-4">
        <h1 className="!text-3xl">{HEADING[mode]}</h1>
        {mode === 'register' && <label className="label">Full name<input className="field" required maxLength={120} autoComplete="name" {...bind('name')} /></label>}
        <label className="label">Email<input className="field" type="email" required autoComplete="email" {...bind('email')} /></label>
        {mode !== 'forgot' && (
          <label className="label">Password<input className="field" type="password" required minLength={8}
            autoComplete={mode === 'login' ? 'current-password' : 'new-password'} {...bind('password')} /></label>
        )}
        {error && <p role="alert" className="text-sm text-red-200">{error}</p>}
        {info && <p role="status" className="text-sm text-rose">{info}</p>}
        <button className="btn w-full" disabled={busy}>{busy ? 'Please wait…' : mode === 'forgot' ? 'Send reset link' : HEADING[mode]}</button>
        <div className="flex flex-wrap justify-between gap-2 text-sm text-rose">
          {mode !== 'login' && <button type="button" className="cursor-pointer underline" onClick={go('login')}>I have an account</button>}
          {mode !== 'register' && <button type="button" className="cursor-pointer underline" onClick={go('register')}>Create an account</button>}
          {mode === 'login' && <button type="button" className="cursor-pointer underline" onClick={go('forgot')}>Forgot password?</button>}
        </div>
      </form>
    </div>
  );
}

export function ResetPassword() {
  const { session, authReady, toast } = useApp();
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const navigate = useNavigate();
  async function submit(e: FormEvent) {
    e.preventDefault();
    const { error } = await supabase.auth.updateUser({ password });
    if (error) return setError(error.message);
    toast('Password updated');
    navigate('/profile');
  }
  return (
    <div className="wrap max-w-md py-14">
      <form onSubmit={submit} className="panel space-y-4">
        <h1 className="!text-3xl">Choose a new password</h1>
        {authReady && !session ? (
          <p>This reset link is invalid or has expired. <Link className="text-rose underline" to="/login">Request a new one</Link>.</p>
        ) : (
          <>
            <label className="label">New password<input className="field" type="password" required minLength={8} autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} /></label>
            {error && <p role="alert" className="text-sm text-red-200">{error}</p>}
            <button className="btn w-full">Update password</button>
          </>
        )}
      </form>
    </div>
  );
}
