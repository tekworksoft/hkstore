import { FormEvent, ReactNode, useEffect, useState } from 'react';
import { NavLink, useParams } from 'react-router';
import { Button } from '@/components/ui/Button';
import { Checkbox, TextField } from '@/components/ui/Field';
import { Alert, useToast } from '@/components/ui/Feedback';
import { FormFields } from '@/components/ui/FormFields';
import { Icon, IconName } from '@/components/ui/Icon';
import { Avatar } from '@/components/ui/Menu';
import { api } from '@/lib/api';
import { dateTime } from '@/lib/format';
import { requireSupabase } from '@/lib/supabase';
import { useAuth } from '@/providers/AuthProvider';
import { Theme, useTheme } from '@/providers/ThemeProvider';
import { AdminPageHead } from './shared';

const TABS: { key: string; label: string; icon: IconName }[] = [
  { key: 'profile', label: 'Profile', icon: 'user' },
  { key: 'appearance', label: 'Appearance', icon: 'sun' },
  { key: 'notifications', label: 'Notifications', icon: 'bell' },
  { key: 'security', label: 'Security', icon: 'lock' },
];

export function useAvatarUrl() {
  const { session } = useAuth();
  const url = session?.user.user_metadata?.avatar_url;
  return typeof url === 'string' && url ? url : null;
}

function Section({ title, description, children, footer }: { title: string; description?: ReactNode; children: ReactNode; footer?: ReactNode }) {
  return (
    <section className="card acc-card">
      <header className="acc-card-head">
        <h2 className="h4">{title}</h2>
        {description && <p className="small muted">{description}</p>}
      </header>
      <div className="acc-card-body">{children}</div>
      {footer && <footer className="acc-card-foot">{footer}</footer>}
    </section>
  );
}

function Row({ label, hint, children }: { label: ReactNode; hint?: ReactNode; children: ReactNode }) {
  return (
    <div className="acc-row">
      <div><strong>{label}</strong>{hint && <p className="tiny muted">{hint}</p>}</div>
      <div className="acc-row-value">{children}</div>
    </div>
  );
}

function Profile() {
  const { profile, refreshProfile } = useAuth();
  const toast = useToast();
  const avatar = useAvatarUrl();
  const [values, setValues] = useState({ fullName: profile?.full_name ?? '', phone: profile?.phone ?? '', avatarUrl: avatar ?? '' });
  const [busy, setBusy] = useState(false);
  useEffect(() => setValues({ fullName: profile?.full_name ?? '', phone: profile?.phone ?? '', avatarUrl: avatar ?? '' }), [profile?.full_name, profile?.phone, avatar]);

  const save = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api('/account/me', { method: 'PATCH', body: { fullName: values.fullName.trim() || undefined, phone: values.phone.trim() || undefined } });
      if ((values.avatarUrl || null) !== avatar) {
        const { error } = await (await requireSupabase()).auth.updateUser({ data: { avatar_url: values.avatarUrl || null } });
        if (error) throw new Error(error.message);
      }
      refreshProfile();
      toast('Profile saved');
    } catch (err) {
      toast((err as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={save}>
      <Section
        title="Public profile"
        description="Your team sees this name and picture next to things you change."
        footer={<Button type="submit" loading={busy}>Save profile</Button>}
      >
        <div className="acc-profile">
          <Avatar name={values.fullName || profile?.email} src={values.avatarUrl || null} size={88} />
          <div className="acc-profile-fields">
            <FormFields
              fields={[{ name: 'avatarUrl', label: 'Profile picture', type: 'image', hint: 'A square photo looks best. Leave empty to show your initials.' }]}
              values={values}
              onChange={(name, v) => setValues((s) => ({ ...s, [name]: String(v ?? '') }))}
            />
          </div>
        </div>
        <div className="form-grid">
          <TextField label="Full name" required maxLength={120} value={values.fullName} onChange={(e) => setValues((s) => ({ ...s, fullName: e.target.value }))} />
          <TextField label="Phone" type="tel" placeholder="+92 300 1234567" value={values.phone} onChange={(e) => setValues((s) => ({ ...s, phone: e.target.value }))} />
          <TextField label="Email" value={profile?.email ?? ''} disabled hint="This is the email you sign in with." className="span-all" />
        </div>
      </Section>
    </form>
  );
}

const THEMES: { key: Theme; label: string; hint: string }[] = [
  { key: 'light', label: 'Light', hint: 'Bright and clear' },
  { key: 'dark', label: 'Dark', hint: 'Easier at night' },
  { key: 'system', label: 'Same as my device', hint: 'Follows your phone or computer' },
];

function Appearance() {
  const { theme, setTheme } = useTheme();
  return (
    <Section title="Theme" description="Choose how StoreKholo looks for you. This only changes your screen, not your shop.">
      <div className="acc-themes" role="radiogroup" aria-label="Theme">
        {THEMES.map((t) => (
          <button key={t.key} type="button" role="radio" aria-checked={theme === t.key} className="acc-theme" onClick={() => setTheme(t.key)}>
            <span className="acc-theme-art" data-theme-art={t.key}><i /><i /><i /></span>
            <span className="acc-theme-label"><span className="acc-radio" />{t.label}</span>
            <span className="tiny muted">{t.hint}</span>
          </button>
        ))}
      </div>
    </Section>
  );
}

function Notifications() {
  const { profile, refreshProfile } = useAuth();
  const toast = useToast();
  const [optIn, setOptIn] = useState(Boolean(profile?.marketing_opt_in));
  useEffect(() => setOptIn(Boolean(profile?.marketing_opt_in)), [profile?.marketing_opt_in]);
  const change = async (next: boolean) => {
    setOptIn(next);
    try {
      await api('/account/me', { method: 'PATCH', body: { marketingOptIn: next } });
      refreshProfile();
      toast(next ? 'You will get tips and offers' : 'Tips and offers turned off');
    } catch (err) {
      setOptIn(!next);
      toast((err as Error).message, 'error');
    }
  };
  return (
    <Section title="Emails to you" description={`We send these to ${profile?.email ?? 'your email'}.`}>
      <Row label="New orders, payments and team changes" hint="Always on, so you never miss an order.">
        <span className="badge badge-success">Always on</span>
      </Row>
      <Row label="Tips and offers" hint="An occasional email with ideas to sell more.">
        <Checkbox label={optIn ? 'On' : 'Off'} checked={optIn} onChange={(e) => change(e.target.checked)} />
      </Row>
      <Row label="Bell in the top bar" hint="Every alert also shows under the bell.">
        <NavLink to="/admin/notifications" className="btn btn-outline btn-sm">Open alerts</NavLink>
      </Row>
    </Section>
  );
}

function Security() {
  const { session, updatePassword, signOut } = useAuth();
  const toast = useToast();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const change = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (password.length < 8) return setError('Use at least 8 characters.');
    if (password !== confirm) return setError('The two passwords do not match.');
    setBusy('password');
    try {
      await updatePassword(password);
      setPassword('');
      setConfirm('');
      toast('Password changed');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const signOutOthers = async () => {
    setBusy('others');
    try {
      const { error: err } = await (await requireSupabase()).auth.signOut({ scope: 'others' });
      if (err) throw new Error(err.message);
      toast('Signed out on every other device');
    } catch (err) {
      toast((err as Error).message, 'error');
    } finally {
      setBusy(null);
    }
  };

  const lastSignIn = session?.user.last_sign_in_at;
  return (
    <>
      <form onSubmit={change}>
        <Section title="Change password" description="Pick something you do not use on other websites." footer={<Button type="submit" loading={busy === 'password'}>Update password</Button>}>
          {error && <Alert kind="danger">{error}</Alert>}
          <div className="form-grid">
            <TextField label="New password" type="password" autoComplete="new-password" minLength={8} required value={password} onChange={(e) => setPassword(e.target.value)} />
            <TextField label="Type it again" type="password" autoComplete="new-password" minLength={8} required value={confirm} onChange={(e) => setConfirm(e.target.value)} />
          </div>
        </Section>
      </form>
      <TwoStepSection />
      <Section title="Where you are signed in">
        <Row label="This device" hint={lastSignIn ? `Signed in ${dateTime(lastSignIn)}` : undefined}>
          <span className="badge badge-success">Current</span>
        </Row>
        <Row label="Other phones and computers" hint="Lost a phone or used a shared computer? Sign out there from here.">
          <Button variant="outline" size="sm" loading={busy === 'others'} onClick={signOutOthers}>Sign out other devices</Button>
        </Row>
        <Row label="Sign out here">
          <Button variant="ghost" size="sm" icon="logout" onClick={signOut}>Sign out</Button>
        </Row>
      </Section>
    </>
  );
}

function qrSource(qr: string) {
  const m = /^data:image\/svg\+xml;(?:utf-8|charset=utf-8),([\s\S]*)$/i.exec(qr);
  if (!m) return qr;
  const body = m[1]!.trimStart().startsWith('<') ? encodeURIComponent(m[1]!) : m[1]!;
  return `data:image/svg+xml;charset=utf-8,${body}`;
}

function TwoStepSection() {
  const { twoStep, refreshTwoStep } = useAuth();
  const toast = useToast();
  const [setup, setSetup] = useState<{ factorId: string; qr: string; secret: string } | null>(null);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmOff, setConfirmOff] = useState(false);

  const start = async () => {
    setBusy('start');
    setError(null);
    try {
      const sb = await requireSupabase();
      const { data: factors } = await sb.auth.mfa.listFactors();
      for (const f of factors?.all ?? []) if (f.status !== 'verified') await sb.auth.mfa.unenroll({ factorId: f.id });
      const { data, error: err } = await sb.auth.mfa.enroll({ factorType: 'totp', friendlyName: `Authenticator ${new Date().toISOString().slice(0, 16)}` });
      if (err || !data) throw new Error(err?.message ?? 'Could not start two-step sign-in.');
      setSetup({ factorId: data.id, qr: qrSource(data.totp.qr_code), secret: data.totp.secret });
      setCode('');
    } catch (e) {
      setError(/not enabled|disabled/i.test((e as Error).message) ? 'Two-step sign-in is switched off for this platform. Ask the platform team to turn on TOTP in Supabase.' : (e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const confirm = async (e: FormEvent) => {
    e.preventDefault();
    if (!setup || code.length !== 6) return;
    setBusy('confirm');
    setError(null);
    try {
      const { error: err } = await (await requireSupabase()).auth.mfa.challengeAndVerify({ factorId: setup.factorId, code });
      if (err) throw new Error(/invalid|expired/i.test(err.message) ? 'That code is not right. Check the time on your phone and try the newest code.' : err.message);
      setSetup(null);
      refreshTwoStep();
      toast('Two-step sign-in is on');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const cancel = async () => {
    if (setup) await (await requireSupabase()).auth.mfa.unenroll({ factorId: setup.factorId }).catch(() => undefined);
    setSetup(null);
    setError(null);
  };

  const turnOff = async () => {
    setBusy('off');
    setError(null);
    try {
      const sb = await requireSupabase();
      const { data: factors } = await sb.auth.mfa.listFactors();
      for (const f of factors?.totp ?? []) {
        const { error: err } = await sb.auth.mfa.unenroll({ factorId: f.id });
        if (err) throw new Error(err.message);
      }
      setConfirmOff(false);
      refreshTwoStep();
      toast('Two-step sign-in is off');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(null);
    }
  };

  return (
    <Section title="Two-step sign-in" description="After your password, also enter a code from an authenticator app such as Google Authenticator or Microsoft Authenticator. Someone who learns your password still cannot get in.">
      {error && <Alert kind="danger">{error}</Alert>}
      {setup ? (
        <form className="two-step-setup" onSubmit={confirm}>
          <img src={setup.qr} alt="QR code to add StoreKholo to your authenticator app" width={180} height={180} />
          <div className="stack">
            <ol className="small two-step-steps">
              <li>Open your authenticator app and tap <strong>Add</strong> or <strong>+</strong>.</li>
              <li>Scan this QR code. If you cannot scan, type this key: <code className="mono two-step-secret">{setup.secret}</code></li>
              <li>Enter the 6-digit code the app shows.</li>
            </ol>
            <TextField label="6-digit code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))} />
            <div className="cluster">
              <Button type="submit" loading={busy === 'confirm'} disabled={code.length !== 6}>Turn on</Button>
              <Button variant="ghost" onClick={cancel}>Cancel</Button>
            </div>
          </div>
        </form>
      ) : twoStep.enabled ? (
        <Row label={<span className="cluster" style={{ '--cluster-gap': '8px' } as React.CSSProperties}>Authenticator app <span className="badge badge-success">On</span></span>} hint="You enter a code each time you sign in on a new device.">
          {confirmOff ? (
            <span className="cluster"><Button variant="danger" size="sm" loading={busy === 'off'} onClick={turnOff}>Yes, turn off</Button><Button variant="ghost" size="sm" onClick={() => setConfirmOff(false)}>Keep it on</Button></span>
          ) : <Button variant="outline" size="sm" onClick={() => setConfirmOff(true)}>Turn off</Button>}
        </Row>
      ) : (
        <Row label={<span className="cluster" style={{ '--cluster-gap': '8px' } as React.CSSProperties}>Authenticator app <span className="badge">Off</span></span>} hint="Takes about a minute. You need your phone.">
          <Button size="sm" icon="shield" loading={busy === 'start'} onClick={start}>Turn on</Button>
        </Row>
      )}
    </Section>
  );
}

export function AccountSettings() {
  const tab = useParams().tab ?? 'profile';
  const { profile } = useAuth();
  const avatar = useAvatarUrl();
  const current = TABS.find((t) => t.key === tab) ?? TABS[0];
  return (
    <>
      <AdminPageHead title="Your account" description="These settings are yours. They follow you to every store you work on." />
      <div className="acc-layout">
        <nav className="acc-nav" aria-label="Account settings">
          <div className="acc-who">
            <Avatar name={profile?.full_name || profile?.email} src={avatar} size={40} />
            <div><strong>{profile?.full_name || 'Your name'}</strong><span className="tiny muted">{profile?.email}</span></div>
          </div>
          {TABS.map((t) => (
            <NavLink key={t.key} to={t.key === 'profile' ? '/admin/account' : `/admin/account/${t.key}`} end className={() => (t.key === current.key ? 'active' : '')}>
              <Icon name={t.icon} size={17} />{t.label}
            </NavLink>
          ))}
        </nav>
        <div className="acc-content" key={current.key}>
          {current.key === 'profile' && <Profile />}
          {current.key === 'appearance' && <Appearance />}
          {current.key === 'notifications' && <Notifications />}
          {current.key === 'security' && <Security />}
        </div>
      </div>
    </>
  );
}
