import { FormEvent, ReactNode, useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router';
import { Seo } from '@/components/Seo';
import { Button, ButtonLink } from '@/components/ui/Button';
import { Checkbox, TextField } from '@/components/ui/Field';
import { Alert } from '@/components/ui/Feedback';
import { authConfigured } from '@/lib/supabase';
import { useAuth } from '@/providers/AuthProvider';
import { useStore } from '@/providers/StoreProvider';
import { isPlatform, PLATFORM_NAME } from '@/lib/tenant';

function safeNext(value: string | null) {
  return value && value.startsWith('/') && !value.startsWith('//') ? value : isPlatform ? '/stores' : '/account';
}

function AuthShell({ title, subtitle, children }: { title: string; subtitle: ReactNode; children: ReactNode }) {
  const { settings } = useStore();
  return (
    <div className="auth-shell">
      <Seo title={title} noindex />
      <div className="auth-art">
        <span className="eyebrow" style={{ color: 'rgb(244 240 232 / 0.6)' }}>{isPlatform ? PLATFORM_NAME : settings.store.name}</span>
        {isPlatform ? (
          <>
            <h2 className="display">Your store, <em>live today.</em></h2>
            <p style={{ opacity: 0.7, maxWidth: '40ch' }}>One account runs all your stores: products, orders, customers, payments and your own domain.</p>
          </>
        ) : (
          <>
            <h2 className="display">Welcome to <em>{settings.store.name}.</em></h2>
            <p style={{ opacity: 0.7, maxWidth: '40ch' }}>Track orders, save addresses and keep a wishlist of your favourite products.</p>
          </>
        )}
      </div>
      <div className="auth-form">
        <div className="stack" style={{ width: 'min(100%, 400px)', '--stack-gap': 'var(--space-5)' } as React.CSSProperties}>
          <div className="stack" style={{ '--stack-gap': '8px' } as React.CSSProperties}>
            <h1 className="h2">{title}</h1>
            <p className="muted small">{subtitle}</p>
          </div>
          {!authConfigured && <Alert kind="warning">Accounts are not configured in this environment. Set the Supabase URL and public key to enable sign-in.</Alert>}
          {children}
        </div>
      </div>
    </div>
  );
}

function useSubmit<T>(action: () => Promise<T>) {
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      return await action();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };
  return { error, loading, submit };
}

export function Login() {
  const { signIn, session, resendConfirmation } = useAuth();
  const [resent, setResent] = useState<string | null>(null);
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const next = safeNext(params.get('next'));
  const { error, loading, submit } = useSubmit(async () => {
    await signIn(email.trim(), password);
    navigate(next, { replace: true });
  });
  if (session) return <Navigate to={next} replace />;
  return (
    <AuthShell title="Welcome back" subtitle={<>New here? <Link to={`/register?next=${encodeURIComponent(next)}`}>Create an account</Link></>}>
      <form className="stack" onSubmit={submit}>
        {error && (
          <Alert kind="danger">
            {/not confirmed/i.test(error) ? (
              <>Please confirm your email first using the link we sent you. <button type="button" className="link-btn" onClick={() => resendConfirmation(email.trim(), next).then(() => setResent('Confirmation link sent again. Check your inbox and spam folder.')).catch((e: Error) => setResent(e.message))}>Send the link again</button></>
            ) : error}
          </Alert>
        )}
        {resent && <Alert kind="info">{resent}</Alert>}
        <TextField label="Email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        <TextField label="Password" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
        <div className="spread small">
          <span />
          <Link to="/forgot-password">Forgot password?</Link>
        </div>
        <Button type="submit" size="lg" block loading={loading} disabled={!authConfigured}>Sign in</Button>
        <p className="tiny muted" style={{ textAlign: 'center' }}>Prefer not to sign in? You can check out as a guest.</p>
      </form>
    </AuthShell>
  );
}

export function Register() {
  const { signUp, resendConfirmation, session } = useAuth();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [form, setForm] = useState({ name: '', email: '', password: '', terms: false });
  const [sent, setSent] = useState(false);
  const [exists, setExists] = useState(false);
  const [resent, setResent] = useState<string | null>(null);
  const next = safeNext(params.get('next'));
  const { error, loading, submit } = useSubmit(async () => {
    if (form.password.length < 8) throw new Error('Use at least 8 characters for your password.');
    if (!form.terms) throw new Error('Please accept the terms to create an account.');
    setExists(false);
    const { needsConfirmation, alreadyRegistered } = await signUp(form.email.trim(), form.password, form.name.trim(), next);
    if (alreadyRegistered) setExists(true);
    else if (needsConfirmation) setSent(true);
    else navigate(next, { replace: true });
  });
  const resend = async () => {
    setResent(null);
    try {
      await resendConfirmation(form.email.trim(), next);
      setResent('We sent the link again. It can take a minute to arrive; check your spam folder too.');
    } catch (e) {
      setResent((e as Error).message);
    }
  };
  if (session && !sent) return <Navigate to={next} replace />;
  return (
    <AuthShell title="Create your account" subtitle={<>Already have one? <Link to={`/login?next=${encodeURIComponent(next)}`}>Sign in</Link></>}>
      {sent ? (
        <div className="stack">
          <Alert kind="success">Check {form.email} for a link to verify your email address. Once verified you can sign in.</Alert>
          <p className="small muted">No email after a few minutes? Check your spam folder, or <button type="button" className="link-btn" onClick={resend}>send the link again</button>.</p>
          {resent && <Alert kind="info">{resent}</Alert>}
        </div>
      ) : (
        <form className="stack" onSubmit={submit}>
          {error && <Alert kind="danger">{error}</Alert>}
          {exists && (
            <Alert kind="warning">
              An account with {form.email} already exists. <Link to={`/login?next=${encodeURIComponent(next)}`}>Sign in</Link> instead, or <Link to="/forgot-password">reset your password</Link>. If you never confirmed it, <button type="button" className="link-btn" onClick={resend}>resend the confirmation link</button>.
            </Alert>
          )}
          {exists && resent && <Alert kind="info">{resent}</Alert>}
          <TextField label="Full name" autoComplete="name" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          <TextField label="Email" type="email" autoComplete="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
          <TextField label="Password" type="password" autoComplete="new-password" required minLength={8} hint="At least 8 characters." value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
          <Checkbox label={<>I agree to the <Link to="/policies/terms">terms</Link> and <Link to="/policies/privacy">privacy policy</Link>.</>} checked={form.terms} onChange={(e) => setForm({ ...form, terms: e.target.checked })} />
          <Button type="submit" size="lg" block loading={loading} disabled={!authConfigured}>Create account</Button>
        </form>
      )}
    </AuthShell>
  );
}

export function ForgotPassword() {
  const { sendPasswordReset } = useAuth();
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const { error, loading, submit } = useSubmit(async () => {
    await sendPasswordReset(email.trim());
    setSent(true);
  });
  return (
    <AuthShell title="Reset your password" subtitle={<>Remembered it? <Link to="/login">Sign in</Link></>}>
      {sent ? (
        <Alert kind="success">If an account exists for {email}, a reset link is on its way.</Alert>
      ) : (
        <form className="stack" onSubmit={submit}>
          {error && <Alert kind="danger">{error}</Alert>}
          <TextField label="Email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          <Button type="submit" size="lg" block loading={loading} disabled={!authConfigured}>Send reset link</Button>
        </form>
      )}
    </AuthShell>
  );
}

function linkError() {
  const params = new URLSearchParams(window.location.search);
  const hash = new URLSearchParams(window.location.hash.replace(/^#/, ''));
  const code = params.get('error_code') ?? hash.get('error_code');
  const description = params.get('error_description') ?? hash.get('error_description');
  if (!code && !description) return null;
  return code === 'otp_expired' || /expired|invalid/i.test(description ?? '') ? 'This link has expired or was already used. Links work once and only the newest email is valid.' : (description ?? 'This link could not be used.');
}

export function ResetPassword() {
  const { updatePassword, verifyEmailLink, session } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const tokenHash = params.get('token_hash');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [failed] = useState(linkError);
  const { error, loading, submit } = useSubmit(async () => {
    if (password.length < 8) throw new Error('Use at least 8 characters.');
    if (password !== confirm) throw new Error('The passwords do not match.');
    if (!session && tokenHash) await verifyEmailLink(tokenHash, 'recovery');
    await updatePassword(password);
    navigate(isPlatform ? '/stores' : '/account', { replace: true });
  });
  const ready = Boolean(session || tokenHash);
  return (
    <AuthShell title="Choose a new password" subtitle="Open this page from the link in your reset email.">
      {failed && !session ? (
        <div className="stack">
          <Alert kind="danger">{failed}</Alert>
          <ButtonLink to="/forgot-password" block size="lg">Send me a new reset link</ButtonLink>
        </div>
      ) : (
        <form className="stack" onSubmit={submit}>
          {!ready && <Alert kind="info">Checking your reset link… If nothing happens, <Link to="/forgot-password">request a new one</Link>.</Alert>}
          {error && <Alert kind="danger">{error} {/expired|used/i.test(error) && <Link to="/forgot-password">Request a new link</Link>}</Alert>}
          <TextField label="New password" type="password" autoComplete="new-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
          <TextField label="Confirm password" type="password" autoComplete="new-password" required value={confirm} onChange={(e) => setConfirm(e.target.value)} />
          <Button type="submit" size="lg" block loading={loading} disabled={!ready}>Update password</Button>
        </form>
      )}
    </AuthShell>
  );
}

const CONFIRM_TYPES = ['signup', 'email', 'invite', 'magiclink', 'email_change'] as const;

export function ConfirmEmail() {
  const { verifyEmailLink, session } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const next = safeNext(params.get('next'));
  const tokenHash = params.get('token_hash');
  const type = (CONFIRM_TYPES as readonly string[]).includes(params.get('type') ?? '') ? (params.get('type') as (typeof CONFIRM_TYPES)[number]) : 'email';
  const [failed] = useState(linkError);
  const { error, loading, submit } = useSubmit(async () => {
    if (tokenHash) await verifyEmailLink(tokenHash, type);
    navigate(next, { replace: true });
  });
  if (session && !tokenHash && !failed) return <Navigate to={next} replace />;
  return (
    <AuthShell title="Confirm your email" subtitle="One click and your account is ready.">
      {failed || (!tokenHash && !session) ? (
        <div className="stack">
          <Alert kind="danger">{failed ?? 'This confirmation link is incomplete.'}</Alert>
          <p className="small muted">If you already confirmed, just sign in. Otherwise sign in and we will offer to send a new link.</p>
          <ButtonLink to={`/login?next=${encodeURIComponent(next)}`} block size="lg">Go to sign in</ButtonLink>
        </div>
      ) : (
        <form className="stack" onSubmit={submit}>
          {error && <Alert kind="danger">{error} <Link to={`/login?next=${encodeURIComponent(next)}`}>Sign in</Link></Alert>}
          <Button type="submit" size="lg" block loading={loading}>Confirm my email</Button>
        </form>
      )}
    </AuthShell>
  );
}
