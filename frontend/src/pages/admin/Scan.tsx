import { useQueryClient } from '@tanstack/react-query';
import { FormEvent, useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { Button } from '@/components/ui/Button';
import { ProductImage } from '@/components/ui/Display';
import { Alert, useToast } from '@/components/ui/Feedback';
import { Icon } from '@/components/ui/Icon';
import { api } from '@/lib/api';
import { money } from '@/lib/format';
import { codeFromScan } from '@/lib/scan';
import { AdminPageHead } from './shared';

interface Match {
  variant_id: string;
  sku: string;
  barcode: string | null;
  variant_title: string;
  stock: number;
  low_stock_threshold: number;
  price: number;
  product_id: string;
  title: string;
  status: string;
  image: string | null;
}

interface Detector {
  detect(source: HTMLVideoElement): Promise<{ rawValue: string }[]>;
}

declare global {
  interface Window {
    BarcodeDetector?: { new (options?: { formats?: string[] }): Detector; getSupportedFormats?: () => Promise<string[]> };
  }
}

const FORMATS = ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128', 'code_39', 'qr_code'];

function beep(ok: boolean) {
  try {
    const ctx = new AudioContext();
    const osc = ctx.createOscillator();
    osc.frequency.value = ok ? 880 : 220;
    osc.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.08);
    osc.onended = () => void ctx.close();
  } catch {
    return;
  }
}

export function Scan() {
  const toast = useToast();
  const queryClient = useQueryClient();
  const [code, setCode] = useState('');
  const [match, setMatch] = useState<Match | null>(null);
  const [choices, setChoices] = useState<Match[]>([]);
  const [missing, setMissing] = useState<string | null>(null);
  const [mode, setMode] = useState<'find' | 'receive' | 'sell'>('find');
  const [count, setCount] = useState('');
  const [busy, setBusy] = useState(false);
  const [camera, setCamera] = useState<'off' | 'on' | 'unsupported' | 'denied'>('off');
  const [log, setLog] = useState<{ title: string; change: string; at: number }[]>([]);
  const inputRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const lastRef = useRef<{ value: string; at: number }>({ value: '', at: 0 });

  const adjust = useCallback(async (m: Match, body: { delta?: number; set?: number }, label: string) => {
    setBusy(true);
    try {
      await api(`/admin/inventory/${m.variant_id}/adjust`, { method: 'POST', body: { ...body, reason: 'scan' } });
      const stock = body.set ?? m.stock + (body.delta ?? 0);
      setMatch({ ...m, stock });
      setLog((l) => [{ title: `${m.title}${m.variant_title !== 'Default' ? ` · ${m.variant_title}` : ''}`, change: label, at: Date.now() }, ...l].slice(0, 30));
      queryClient.invalidateQueries({ queryKey: ['admin'] });
    } catch (err) {
      toast((err as Error).message, 'error');
      beep(false);
    } finally {
      setBusy(false);
    }
  }, [queryClient, toast]);

  const find = useCallback(async (raw: string) => {
    const parsed = codeFromScan(raw);
    setMissing(null);
    setChoices([]);
    try {
      const res = await api<{ match: Match | null; matches: Match[] }>('/admin/products/lookup', { query: { code: parsed.slug ?? parsed.code } });
      if (res.match) {
        beep(true);
        setMatch(res.match);
        setCount(String(res.match.stock));
        if (mode === 'receive') await adjust(res.match, { delta: 1 }, '+1 received');
        if (mode === 'sell') await adjust(res.match, { delta: -1 }, '−1 sold');
      } else if (res.matches.length) {
        setMatch(null);
        setChoices(res.matches);
      } else {
        beep(false);
        setMatch(null);
        setMissing(parsed.code ?? parsed.slug ?? raw);
      }
    } catch (err) {
      toast((err as Error).message, 'error');
    }
  }, [adjust, mode, toast]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!code.trim()) return;
    void find(code);
    setCode('');
    inputRef.current?.focus();
  };

  const stopCamera = () => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setCamera((c) => (c === 'on' ? 'off' : c));
  };

  const startCamera = async () => {
    if (!window.BarcodeDetector || !navigator.mediaDevices?.getUserMedia) return setCamera('unsupported');
    try {
      const supported = (await window.BarcodeDetector.getSupportedFormats?.()) ?? FORMATS;
      const detector = new window.BarcodeDetector({ formats: FORMATS.filter((f) => supported.includes(f)) });
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      streamRef.current = stream;
      setCamera('on');
      requestAnimationFrame(async () => {
        const video = videoRef.current;
        if (!video) return;
        video.srcObject = stream;
        await video.play().catch(() => undefined);
        const tick = async () => {
          if (!streamRef.current) return;
          try {
            const found = await detector.detect(video);
            const value = found[0]?.rawValue;
            if (value && (value !== lastRef.current.value || Date.now() - lastRef.current.at > 2500)) {
              lastRef.current = { value, at: Date.now() };
              void find(value);
            }
          } catch {
            return;
          }
          setTimeout(() => void tick(), 250);
        };
        void tick();
      });
    } catch {
      setCamera('denied');
    }
  };

  useEffect(() => () => streamRef.current?.getTracks().forEach((t) => t.stop()), []);
  useEffect(() => inputRef.current?.focus(), [mode]);

  return (
    <>
      <AdminPageHead title="Scan" description="Scan a barcode or QR label to find an item, count stock or receive a delivery. Works with your phone camera, a USB or Bluetooth scanner, or by typing the code." />
      <div className="scan-layout">
        <section className="card stack">
          <div className="seg" role="group" aria-label="What happens on each scan">
            <button type="button" aria-pressed={mode === 'find'} onClick={() => setMode('find')}><Icon name="search" size={13} />Find and count</button>
            <button type="button" aria-pressed={mode === 'receive'} onClick={() => setMode('receive')}><Icon name="plus" size={13} />Receive +1</button>
            <button type="button" aria-pressed={mode === 'sell'} onClick={() => setMode('sell')}><Icon name="minus" size={13} />Sell −1</button>
          </div>
          <form className="scan-input" onSubmit={submit}>
            <Icon name="grid" size={18} />
            <input ref={inputRef} className="input" placeholder="Scan or type a barcode or SKU" value={code} onChange={(e) => setCode(e.target.value)} autoComplete="off" aria-label="Barcode or SKU" />
            <Button type="submit" disabled={!code.trim()}>Find</Button>
          </form>
          {camera === 'on' ? (
            <div className="scan-video">
              <video ref={videoRef} muted playsInline />
              <span className="scan-frame" aria-hidden="true" />
              <Button size="sm" variant="outline" onClick={stopCamera}>Stop camera</Button>
            </div>
          ) : (
            <Button variant="outline" icon="phone" onClick={startCamera}>Use the camera</Button>
          )}
          {camera === 'unsupported' && <Alert kind="info">This browser cannot read barcodes from the camera. Use Chrome on Android, or plug in a USB or Bluetooth scanner. They type the code into the box above.</Alert>}
          {camera === 'denied' && <Alert kind="warning">The camera is blocked. Allow camera access for this site in your browser settings, then try again.</Alert>}
          <p className="tiny muted" style={{ margin: 0 }}>{mode === 'find' ? 'Each scan shows the item so you can check or correct its stock.' : mode === 'receive' ? 'Each scan adds 1 to stock. Scan every item in the delivery.' : 'Each scan takes 1 off stock, for sales in your shop.'}</p>
        </section>

        <section className="stack">
          {match && (
            <div className="card scan-result">
              <div className="scan-item">
                <div className="scan-thumb"><ProductImage image={match.image ? { url: match.image, alt: match.title } : null} seed={match.title} title={match.title} sizes="72px" /></div>
                <div>
                  <Link to={`/admin/products/${match.product_id}`} className="h4">{match.title}</Link>
                  <div className="small muted">{match.variant_title !== 'Default' && `${match.variant_title} · `}<span className="mono">{match.sku}</span>{match.barcode && <> · <span className="mono">{match.barcode}</span></>}</div>
                  <div className="small">{money(match.price)}{match.status !== 'active' && <span className="badge" style={{ marginLeft: 6 }}>{match.status}</span>}</div>
                </div>
                <div className="scan-stock" data-low={match.stock <= match.low_stock_threshold || undefined}><span className="tiny muted">In stock</span><strong>{match.stock}</strong></div>
              </div>
              <div className="cluster">
                <Button variant="outline" icon="minus" disabled={busy || match.stock === 0} onClick={() => adjust(match, { delta: -1 }, '−1')}>1</Button>
                <Button variant="outline" icon="plus" disabled={busy} onClick={() => adjust(match, { delta: 1 }, '+1')}>1</Button>
                <form className="cluster" onSubmit={(e) => { e.preventDefault(); const n = Number(count); if (Number.isInteger(n) && n >= 0) void adjust(match, { set: n }, `counted ${n}`); }}>
                  <input className="input input-sm" style={{ width: 90 }} inputMode="numeric" aria-label="Counted stock" value={count} onChange={(e) => setCount(e.target.value.replace(/\D/g, ''))} />
                  <Button type="submit" size="sm" loading={busy}>Set count</Button>
                </form>
              </div>
            </div>
          )}
          {choices.length > 0 && (
            <div className="card stack">
              <strong>More than one item uses this code. Pick one:</strong>
              {choices.map((c) => <button key={c.variant_id} type="button" className="picker-item" onClick={() => { setMatch(c); setChoices([]); setCount(String(c.stock)); }}><span><strong className="small">{c.title}</strong><br /><span className="tiny muted mono">{c.sku} · {c.stock} in stock</span></span></button>)}
            </div>
          )}
          {missing && (
            <Alert kind="warning">
              <span className="spread" style={{ width: '100%' }}>
                <span>Nothing in your store has the code <span className="mono">{missing}</span>.</span>
                <Link className="btn btn-sm btn-outline" to={`/admin/products/new?barcode=${encodeURIComponent(missing)}`}>Add it as a new product</Link>
              </span>
            </Alert>
          )}
          {!match && !missing && !choices.length && <div className="card scan-empty"><Icon name="grid" size={30} /><strong>Ready to scan</strong><span className="small muted">Point the camera at a barcode, or scan with your scanner.</span></div>}
          {log.length > 0 && (
            <div className="card">
              <h2 className="card-title">This session</h2>
              <ul className="scan-log">{log.map((l) => <li key={l.at}><span>{l.title}</span><strong className="mono small">{l.change}</strong></li>)}</ul>
            </div>
          )}
        </section>
      </div>
    </>
  );
}
