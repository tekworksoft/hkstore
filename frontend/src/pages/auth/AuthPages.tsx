import { FormEvent, ReactNode, useEffect, useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router';
import { Seo } from '@/components/Seo';
import { Button, ButtonLink } from '@/components/ui/Button';
import { Checkbox } from '@/components/ui/Field';
import { EmailField, IconTextField, PasswordField, PasswordMeter } from '@/components/ui/AuthFields';
import { Alert } from '@/components/ui/Feedback';
import { Icon, IconName } from '@/components/ui/Icon';
import { checkEmail, checkName, checkPassword, friendlyAuthError, normaliseEmail } from '@/lib/validation';
import { usePlatformBrand } from '@/providers/PlatformBrand';
import '@/styles/auth.css';
import { authConfigured } from '@/lib/supabase';
import { useAuth } from '@/providers/AuthProvider';
import { useStore } from '@/providers/StoreProvider';
import { isPlatform } from '@/lib/tenant';

function safeNext(value: string | null) {
  return value && value.startsWith('/') && !value.startsWith('//') ? value : isPlatform ? '/stores' : '/account';
}

const TERMS_URL = isPlatform ? '/terms' : '/policies/terms';
const PRIVACY_URL = isPlatform ? '/privacy' : '/policies/privacy';

function ArtPanel() {
  const { settings } = useStore();
  const brand = usePlatformBrand();
  const name = isPlatform ? brand.name : settings.store.name;
  const points = isPlatform
    ? [
        { icon: 'bag' as IconName, text: 'Your own store with a free address' },
        { icon: 'card' as IconName, text: 'Pay by bank transfer, Easypaisa or JazzCash' },
        { icon: 'mail' as IconName, text: 'Order emails sent to you and your customers' },
      ]
    : [
        { icon: 'truck' as IconName, text: 'Track every order live' },
        { icon: 'map' as IconName, text: 'Save addresses for faster checkout' },
        { icon: 'heart' as IconName, text: 'Keep a wishlist of favourites' },
      ];
  return (
    <aside className="auth-art" aria-hidden="true">
      <div className="auth-orb auth-orb-a" />
      <div className="auth-orb auth-orb-b" />
      <div className="auth-art-inner">
        <span className="auth-eyebrow">{name}</span>
        {isPlatform ? (
          <h2 className="auth-display">Your store, <em>live today.</em></h2>
        ) : (
          <h2 className="auth-display">Welcome to <em>{name}.</em></h2>
        )}
        <ul className="auth-points">
          {points.map((p, i) => (
            <li key={p.text} style={{ '--i': i } as React.CSSProperties}>
              <span><Icon name={p.icon} size={16} /></span>
              {p.text}
            </li>
          ))}
        </ul>
        {isPlatform && (
          <div className="auth-mock">
            <div className="auth-mock-card">
              <span className="auth-mock-icon"><Icon name="bell" size={16} /></span>
              <div>
                <strong>New order #1042</strong>
                <span>Rs 7,450 · Cash on delivery</span>
              </div>
            </div>
            <div className="auth-mock-chip"><Icon name="check" size={14} strokeWidth={3} /> Payment verified</div>
          </div>
        )}
      </div>
    </aside>
  );
}

function AuthShell({ title, subtitle, steps, children }: { title: string; subtitle: ReactNode; steps?: number; children: ReactNode }) {
  return (
    <div className="auth-shell">
      <Seo title={title} noindex />
      <ArtPanel />
      <div className="auth-form">
        <div className="auth-card">
          {isPlatform && steps !== undefined && (
            <ol className="auth-steps" aria-label="Steps to open your store">
              {['Create account', 'Name your store', 'Pay and go live'].map((label, i) => (
                <li key={label} data-state={i < steps ? 'done' : i === steps ? 'current' : undefined}>
                  <span>{i < steps ? <Icon name="check" size={12} strokeWidth={3} /> : i + 1}</span>
                  {label}
                </li>
              ))}
            </ol>
          )}
          <div className="auth-head">
            <h1>{title}</h1>
            <p className="muted">{subtitle}</p>
          </div>
          {!authConfigured && <Alert kind="warning">Accounts are not configured in this environment. Set the Supabase URL and public key to enable sign-in.</Alert>}
          {children}
          <p className="auth-secure tiny muted"><Icon name="shield" size={14} /> Your details are encrypted and never shared.</p>
        </div>
      </div>
    </div>
  );
}

function useSubmit<T>(action: () => Promise<T>) {
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [attempted, setAttempted] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setAttempted(true);
    setError(null);
    setLoading(true);
    try {
      return await action();
    } catch (err) {
      if (err instanceof Invalid && err.message === FIX_FIELDS) return;
      setError(friendlyAuthError((err as Error).message));
    } finally {
      setLoading(false);
    }
  };
  return { error, loading, submit, attempted, setError };
}

class Invalid extends Error {}

const FIX_FIELDS = 'Please fix the highlighted fields.';

const LOCK_KEY = 'sk.login.lock';
const MAX_TRIES = 5;
const LOCK_MS = 60_000;

function useLoginLock() {
  const read = () => {
    try {
      return JSON.parse(sessionStorage.getItem(LOCK_KEY) ?? '{}') as { fails?: number; until?: number };
    } catch {
      return {};
    }
  };
  const [state, setState] = useState(read);
  const [now, setNow] = useState(Date.now());
  const locked = Boolean(state.until && state.until > now);
  useEffect(() => {
    if (!locked) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [locked]);
  const save = (next: { fails?: number; until?: number }) => {
    sessionStorage.setItem(LOCK_KEY, JSON.stringify(next));
    setState(next);
  };
  return {
    locked,
    seconds: locked ? Math.ceil((state.until! - now) / 1000) : 0,
    fail: () => {
      const fails = (state.fails ?? 0) + 1;
      save(fails >= MAX_TRIES ? { fails: 0, until: Date.now() + LOCK_MS } : { fails });
      setNow(Date.now());
    },
    reset: () => save({}),
    left: MAX_TRIES - (state.fails ?? 0),
  };
}

export function Login() {
  const { signIn, session, resendConfirmation } = useAuth();
  const [resent, setResent] = useState<string | null>(null);
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const lock = useLoginLock();
  const next = safeNext(params.get('next'));
  const emailError = checkEmail(email).error;
  const passwordError = password ? undefined : 'Enter your password.';
  const { error, loading, submit, attempted } = useSubmit(async () => {
    if (lock.locked) throw new Invalid(`Too many attempts. Try again in ${lock.seconds} seconds.`);
    if (emailError || passwordError) throw new Invalid(FIX_FIELDS);
    try {
      await signIn(normaliseEmail(email), password);
    } catch (e) {
      if (/invalid login credentials/i.test((e as Error).message)) lock.fail();
      throw e;
    }
    lock.reset();
    navigate(next, { replace: true });
  });
  if (session) return <Navigate to={next} replace />;
  const show = (field: string) => attempted || touched[field];
  return (
    <AuthShell title="Welcome back" subtitle={<>New here? <Link to={`/register?next=${encodeURIComponent(next)}`}>Create a free account</Link></>}>
      <form className="auth-fields" onSubmit={submit} noValidate>
        {error && (
          <Alert kind="danger">
            {/not confirmed/i.test(error) ? (
              <>Please confirm your email first using the link we sent you. <button type="button" className="link-btn" onClick={() => resendConfirmation(normaliseEmail(email), next).then(() => setResent('Confirmation link sent again. Check your inbox and spam folder.')).catch((e: Error) => setResent(e.message))}>Send the link again</button></>
            ) : (
              <>
                {error}
                {/do not match/.test(error) && lock.left > 0 && lock.left < MAX_TRIES && <> {lock.left} {lock.left === 1 ? 'try' : 'tries'} left before a short pause.</>}
              </>
            )}
          </Alert>
        )}
        {lock.locked && <Alert kind="warning">For your safety, sign-in is paused. Try again in {lock.seconds} seconds, or <Link to="/forgot-password">reset your password</Link>.</Alert>}
        {resent && <Alert kind="info">{resent}</Alert>}
        <EmailField label="Email" autoComplete="email" placeholder="name@gmail.com" value={email} onValue={setEmail} onBlur={() => setTouched({ ...touched, email: true })} error={show('email') ? emailError : undefined} autoFocus />
        <PasswordField label="Password" autoComplete="current-password" placeholder="Your password" value={password} onValue={setPassword} onBlur={() => setTouched({ ...touched, password: true })} error={show('password') ? passwordError : undefined} />
        <div className="auth-row">
          <span />
          <Link to={`/forgot-password${email ? `?email=${encodeURIComponent(normaliseEmail(email))}` : ''}`} className="small">Forgot password?</Link>
        </div>
        <Button type="submit" size="lg" block loading={loading} disabled={!authConfigured || lock.locked}>{lock.locked ? `Try again in ${lock.seconds}s` : 'Sign in'}</Button>
        {!isPlatform && <p className="tiny muted auth-center">Prefer not to sign in? You can check out as a guest.</p>}
      </form>
    </AuthShell>
  );
}

export function Register() {
  const { signUp, resendConfirmation, session } = useAuth();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [form, setForm] = useState({ name: '', email: '', password: '', terms: false });
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [sent, setSent] = useState(false);
  const [exists, setExists] = useState(false);
  const [resent, setResent] = useState<string | null>(null);
  const next = safeNext(params.get('next'));
  const errors = {
    name: checkName(form.name),
    email: checkEmail(form.email).error,
    password: checkPassword(form.password, form.email),
    terms: form.terms ? undefined : 'Please accept the terms to continue.',
  };
  const { error, loading, submit, attempted } = useSubmit(async () => {
    if (Object.values(errors).some(Boolean)) throw new Invalid(FIX_FIELDS);
    setExists(false);
    const { needsConfirmation, alreadyRegistered } = await signUp(normaliseEmail(form.email), form.password, form.name.trim().replace(/\s+/g, ' '), next);
    if (alreadyRegistered) setExists(true);
    else if (needsConfirmation) setSent(true);
    else navigate(next, { replace: true });
  });
  const resend = async () => {
    setResent(null);
    try {
      await resendConfirmation(normaliseEmail(form.email), next);
      setResent('We sent the link again. It can take a minute to arrive; check your spam folder too.');
    } catch (e) {
      setResent(friendlyAuthError((e as Error).message));
    }
  };
  if (session && !sent) return <Navigate to={next} replace />;
  const show = (field: string) => attempted || touched[field];
  const blur = (field: string) => () => setTouched((t) => ({ ...t, [field]: true }));
  return (
    <AuthShell title={sent ? 'Check your inbox' : 'Create your account'} steps={0} subtitle={sent ? <>We sent a confirmation link to <strong>{normaliseEmail(form.email)}</strong>.</> : <>Already have one? <Link to={`/login?next=${encodeURIComponent(next)}`}>Sign in</Link></>}>
      {sent ? (
        <div className="auth-fields">
          <div className="auth-sent">
            <span className="auth-sent-icon"><Icon name="mail" size={28} /></span>
            <p>Open the email and tap <strong>Confirm my email</strong>. Then you can sign in and {isPlatform ? 'open your store' : 'start shopping'}.</p>
          </div>
          <p className="small muted">No email after a few minutes? Check your spam or promotions folder, or <button type="button" className="link-btn" onClick={resend}>send the link again</button>.</p>
          {resent && <Alert kind="info">{resent}</Alert>}
          <ButtonLink to={`/login?next=${encodeURIComponent(next)}`} variant="outline" block>Go to sign in</ButtonLink>
        </div>
      ) : (
        <form className="auth-fields" onSubmit={submit} noValidate>
          {error && <Alert kind="danger">{error}</Alert>}
          {exists && (
            <Alert kind="warning">
              An account with {normaliseEmail(form.email)} already exists. <Link to={`/login?next=${encodeURIComponent(next)}`}>Sign in</Link> instead, or <Link to="/forgot-password">reset your password</Link>. If you never confirmed it, <button type="button" className="link-btn" onClick={resend}>resend the confirmation link</button>.
            </Alert>
          )}
          {exists && resent && <Alert kind="info">{resent}</Alert>}
          <IconTextField label="Full name" icon="user" autoComplete="name" placeholder="Ayesha Khan" maxLength={60} value={form.name} onValue={(name) => setForm({ ...form, name })} onBlur={blur('name')} error={show('name') ? errors.name : undefined} autoFocus />
          <EmailField label="Email" autoComplete="email" placeholder="name@gmail.com" value={form.email} onValue={(email) => setForm({ ...form, email })} onBlur={blur('email')} error={show('email') ? errors.email : undefined} hint="We send order updates and your sign-in link here." />
          <PasswordField label="Password" autoComplete="new-password" placeholder="Create a password" value={form.password} onValue={(password) => setForm({ ...form, password })} onBlur={blur('password')} error={show('password') && !form.password ? errors.password : undefined} />
          {(form.password || show('password')) && <PasswordMeter password={form.password} email={form.email} />}
          <div className="auth-terms" data-invalid={show('terms') && errors.terms ? 'true' : undefined}>
            <Checkbox label={<>I agree to the <Link to={TERMS_URL} target="_blank">terms</Link> and <Link to={PRIVACY_URL} target="_blank">privacy policy</Link>.</>} checked={form.terms} onChange={(e) => setForm({ ...form, terms: e.target.checked })} />
            {show('terms') && errors.terms && <span className="field-error">{errors.terms}</span>}
          </div>
          <Button type="submit" size="lg" block loading={loading} disabled={!authConfigured}>Create account</Button>
        </form>
      )}
    </AuthShell>
  );
}

export function ForgotPassword() {
  const { sendPasswordReset } = useAuth();
  const [params] = useSearchParams();
  const [email, setEmail] = useState(params.get('email') ?? '');
  const [touched, setTouched] = useState(false);
  const [sent, setSent] = useState(false);
  const emailError = checkEmail(email).error;
  const { error, loading, submit, attempted } = useSubmit(async () => {
    if (emailError) throw new Invalid('Please enter a valid email address.');
    await sendPasswordReset(normaliseEmail(email));
    setSent(true);
  });
  return (
    <AuthShell title={sent ? 'Check your inbox' : 'Reset your password'} subtitle={<>Remembered it? <Link to="/login">Sign in</Link></>}>
      {sent ? (
        <div className="auth-fields">
          <div className="auth-sent">
            <span className="auth-sent-icon"><Icon name="mail" size={28} /></span>
            <p>If an account exists for <strong>{normaliseEmail(email)}</strong>, a reset link is on its way. The link works once and expires after an hour.</p>
          </div>
          <Button variant="outline" block onClick={() => setSent(false)}>Use a different email</Button>
        </div>
      ) : (
        <form className="auth-fields" onSubmit={submit} noValidate>
          {error && <Alert kind="danger">{error}</Alert>}
          <EmailField label="Email" autoComplete="email" placeholder="name@gmail.com" value={email} onValue={setEmail} onBlur={() => setTouched(true)} error={attempted || touched ? emailError : undefined} hint="Enter the email you signed up with." autoFocus />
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
  const { updatePassword, verifyEmailLink, session, profile } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const tokenHash = params.get('token_hash');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [failed] = useState(linkError);
  const email = profile?.email ?? '';
  const passwordError = checkPassword(password, email);
  const confirmError = confirm && confirm !== password ? 'The passwords do not match.' : !confirm ? 'Type the password again.' : undefined;
  const { error, loading, submit, attempted } = useSubmit(async () => {
    if (passwordError || confirmError) throw new Invalid(FIX_FIELDS);
    if (!session && tokenHash) await verifyEmailLink(tokenHash, 'recovery');
    await updatePassword(password);
    navigate(isPlatform ? '/stores' : '/account', { replace: true });
  });
  const ready = Boolean(session || tokenHash);
  return (
    <AuthShell title="Choose a new password" subtitle="Pick something you have not used before.">
      {failed && !session ? (
        <div className="auth-fields">
          <Alert kind="danger">{failed}</Alert>
          <ButtonLink to="/forgot-password" block size="lg">Send me a new reset link</ButtonLink>
        </div>
      ) : (
        <form className="auth-fields" onSubmit={submit} noValidate>
          {!ready && <Alert kind="info">Checking your reset link… If nothing happens, <Link to="/forgot-password">request a new one</Link>.</Alert>}
          {error && <Alert kind="danger">{error} {/expired|used/i.test(error) && <Link to="/forgot-password">Request a new link</Link>}</Alert>}
          <PasswordField label="New password" autoComplete="new-password" placeholder="Create a password" value={password} onValue={setPassword} error={attempted && !password ? passwordError : undefined} autoFocus />
          <PasswordMeter password={password} email={email} />
          <PasswordField label="Confirm password" autoComplete="new-password" placeholder="Type it again" value={confirm} onValue={setConfirm} error={(attempted || confirm.length >= password.length) && confirm ? (confirm !== password ? 'The passwords do not match.' : undefined) : attempted ? confirmError : undefined} />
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
        <div className="auth-fields">
          <Alert kind="danger">{failed ?? 'This confirmation link is incomplete.'}</Alert>
          <p className="small muted">If you already confirmed, just sign in. Otherwise sign in and we will offer to send a new link.</p>
          <ButtonLink to={`/login?next=${encodeURIComponent(next)}`} block size="lg">Go to sign in</ButtonLink>
        </div>
      ) : (
        <form className="auth-fields" onSubmit={submit}>
          {error && <Alert kind="danger">{error} <Link to={`/login?next=${encodeURIComponent(next)}`}>Sign in</Link></Alert>}
          <Button type="submit" size="lg" block loading={loading}>Confirm my email</Button>
        </form>
      )}
    </AuthShell>
  );
}
