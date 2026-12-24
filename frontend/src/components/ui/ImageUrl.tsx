import { useState } from 'react';
import { Icon } from './Icon';

export function normaliseImageUrl(raw: string) {
  let value = raw.trim();
  if (!value) return value;
  if (value.startsWith('//')) value = `https:${value}`;
  if (/^http:\/\//i.test(value)) value = value.replace(/^http:/i, 'https:');
  try {
    const url = new URL(value);
    const imgurl = url.searchParams.get('imgurl');
    if (/google\./.test(url.hostname) && imgurl) return normaliseImageUrl(imgurl);
    const drive = /drive\.google\.com$/.test(url.hostname) && (url.pathname.match(/\/file\/d\/([^/]+)/)?.[1] ?? url.searchParams.get('id'));
    if (drive) return `https://lh3.googleusercontent.com/d/${drive}`;
    if (/dropbox\.com$/.test(url.hostname)) {
      url.searchParams.delete('dl');
      url.searchParams.set('raw', '1');
      return url.toString();
    }
    return url.toString();
  } catch {
    return value;
  }
}

export function checkImage(url: string, timeout = 12000) {
  return new Promise<void>((resolve, reject) => {
    const img = new Image();
    const timer = setTimeout(() => reject(new Error('timeout')), timeout);
    img.onload = () => {
      clearTimeout(timer);
      img.naturalWidth > 0 ? resolve() : reject(new Error('empty'));
    };
    img.onerror = () => {
      clearTimeout(timer);
      reject(new Error('error'));
    };
    img.referrerPolicy = 'no-referrer';
    img.src = url;
  });
}

export const IMAGE_LINK_HELP = 'Open the picture, right-click it (or long-press on a phone) and choose "Copy image address", then paste it here.';

export function ImageUrlAdder({ onAdd, disabled, label = 'Add an image from a link' }: { onAdd: (url: string) => Promise<unknown> | void; disabled?: boolean; label?: string }) {
  const [value, setValue] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const add = async () => {
    const url = normaliseImageUrl(value);
    setError(null);
    if (!/^https:\/\/\S+\.\S+/i.test(url)) {
      setError('Paste a full link that starts with https://');
      return;
    }
    setBusy(true);
    try {
      await checkImage(url);
    } catch {
      setBusy(false);
      setError(`This link does not open a picture. ${IMAGE_LINK_HELP}`);
      return;
    }
    try {
      await onAdd(url);
      setValue('');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="url-adder">
      <label className="field-label" htmlFor="image-url-adder">{label}</label>
      <div className="url-adder-row">
        <div className="input-affix">
          <Icon name="image" size={18} className="input-affix-icon" />
          <input
            id="image-url-adder"
            className="input"
            type="url"
            inputMode="url"
            placeholder="https://example.com/photo.jpg"
            value={value}
            disabled={disabled}
            onChange={(e) => setValue(e.target.value)}
            onPaste={(e) => {
              const text = e.clipboardData.getData('text');
              if (text) {
                e.preventDefault();
                setValue(normaliseImageUrl(text));
              }
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                add();
              }
            }}
          />
        </div>
        <button type="button" className="btn btn-outline" onClick={add} disabled={disabled || busy || !value.trim()}>
          {busy ? <span className="spinner" aria-hidden="true" /> : <Icon name="plus" size={16} />}
          {busy ? 'Checking…' : 'Add'}
        </button>
      </div>
      <span className={error ? 'field-error' : 'field-hint'}>{error ?? 'Works with direct picture links, Google Drive files shared with anyone, and Dropbox links.'}</span>
    </div>
  );
}
