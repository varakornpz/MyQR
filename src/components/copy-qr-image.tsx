'use client';
import { useState } from 'react';
import { Check, Copy, LoaderCircle } from 'lucide-react';
import { copyQrPng } from '@/lib/qr-clipboard';

export function CopyQrImage({ id }: { id: string }) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [copied, setCopied] = useState(false);
  async function copy() {
    setMessage(''); setCopied(false);
    setBusy(true);
    try {
      await copyQrPng(id);
      setCopied(true); setMessage('QR image copied.');
    } catch (error) {
      setMessage(error instanceof Error && error.message.startsWith('Image copy is unavailable') ? error.message : 'Could not copy the image. Allow clipboard access or download PNG instead.');
    } finally { setBusy(false); }
  }
  return <div className="copy-image-action"><button type="button" className="button secondary" onClick={copy} disabled={busy}>{busy ? <LoaderCircle size={17} className="spin"/> : copied ? <Check size={17}/> : <Copy size={17}/>}Copy QR image</button><p className={`clipboard-feedback ${message && !copied ? 'clipboard-error' : ''}`} role="status" aria-live="polite">{message}</p></div>;
}
