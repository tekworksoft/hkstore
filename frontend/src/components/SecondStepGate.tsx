import { FormEvent, useState } from 'react';
import { Button } from './ui/Button';
import { Alert } from './ui/Feedback';
import { Icon } from './ui/Icon';

export function SecondStepGate({ email, onVerify, onSignOut }: { email?: string | null; onVerify: (code: string) => Promise<void>; onSignOut: () => Promise<void> }) {
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (code.length !== 6) return setError('Enter all 6 digits.');
    setBusy(true);
    setError(null);
    try {
      await onVerify(code);
    } catch (err) {
      setError((err as Error).message);
      setCode('');
    } finally {
      setBusy(false);
    }
  };
  return (
    <main className="two-step">
      <form className="two-step-card" onSubmit={submit}>
        <span className="two-step-icon"><Icon name="shield" size={26} /></span>
        <h1 className="h3">Two-step sign-in</h1>
        <p className="small muted">Open your authenticator app and enter the 6-digit code for {email ? <strong>{email}</strong> : 'your account'}.</p>
        <label className="sr-only" htmlFor="two-step-code">6-digit code</label>
        <input
          id="two-step-code"
          className="input two-step-input"
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="[0-9]*"
          maxLength={6}
          autoFocus
          value={code}
          onChange={(e) => { setCode(e.target.value.replace(/\D/g, '').slice(0, 6)); setError(null); }}
          placeholder="000000"
        />
        {error && <Alert kind="danger">{error}</Alert>}
        <Button type="submit" block loading={busy} disabled={code.length !== 6}>Verify and continue</Button>
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => void onSignOut()}>Use a different account</button>
        <p className="tiny muted">Lost your phone? Ask the platform team to turn off two-step sign-in for your account.</p>
      </form>
    </main>
  );
}
