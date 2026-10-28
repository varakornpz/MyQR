'use client';
import { useState } from 'react';
import { Check, Copy, LoaderCircle } from 'lucide-react';

export function CopyQrImage({ id }: { id: string }) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [copied, setCopied] = useState(false);
  async function copy() {
    setMessage(''); setCopied(false);
    if (!navigator.clipboard?.write || typeof ClipboardItem === 'undefined') {
      setMessage('Image copy is unavailable in this browser. Download PNG instead.');
      return;
    }
    setBusy(true);
    try {
      // Start the clipboard operation during the click. Safari requires the user
      // gesture to remain active, so pass a promise rather than awaiting fetch.
      const png = fetch(`/api/qr/${id}/download`, { cache: 'no-store' }).then(async response => {
        if (!response.ok || !response.headers.get('content-type')?.startsWith('image/png')) throw new Error('Could not load the QR image.');
        return response.blob();
      });
      // Handle a fetch rejection even if clipboard permissions reject first.
      void png.catch(() => {});
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': png })]);
      setCopied(true); setMessage('QR image copied.');
    } catch {
      setMessage('Could not copy the image. Allow clipboard access or download PNG instead.');
    } finally { setBusy(false); }
  }
  return <div className="copy-image-action"><button type="button" className="button secondary" onClick={copy} disabled={busy}>{busy ? <LoaderCircle size={17} className="spin"/> : copied ? <Check size={17}/> : <Copy size={17}/>}Copy QR image</button><p className={`clipboard-feedback ${message && !copied ? 'clipboard-error' : ''}`} role="status" aria-live="polite">{message}</p></div>;
}
