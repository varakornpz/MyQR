'use client';

import { useEffect, useState, useRef, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { Link2, Image as ImageIcon, Film, ArrowUpRight, UploadCloud, LoaderCircle, QrCode } from 'lucide-react';
import { uploadMime, type Kind } from '@/lib/policy';
import { kindLabel } from '@/lib/format';

async function api<T>(url: string, body?: unknown): Promise<T> {
  const response = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body ?? {}), cache: 'no-store' });
  const value = await response.json();
  if (!response.ok) throw new Error(value.error ?? 'Request failed.');
  return value as T;
}

export function CreateQr({ origin, storageReady, maxImageMb, maxVideoMb, defaultValidityDays }: { origin: string; storageReady: boolean; maxImageMb: number; maxVideoMb: number; defaultValidityDays: number }) {
  const router = useRouter();
  const [kind, setKind] = useState<Kind>('LINK');
  const [title, setTitle] = useState('');
  const [destination, setDestination] = useState('');
  const [validDays, setDays] = useState(defaultValidityDays);
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');
  const submitting = useRef(false);
  const [qrImage, setQrImage] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const url = `${origin}/public/preview`;
  useEffect(() => {
    let active = true;
    import('qrcode').then(qr => qr.toDataURL(url, { width: 480, margin: 4, errorCorrectionLevel: 'M', color: { dark: '#162547', light: '#ffffff' } })).then(value => { if (active) setQrImage(value); });
    return () => { active = false; };
  }, [url]);

  function chooseKind(value: Kind) { setKind(value); setFile(null); setError(''); if (fileRef.current) fileRef.current.value = ''; }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current) return;
    submitting.current = true;
    setError('');
    try {
      let assetId: string | undefined;
      if (kind !== 'LINK') {
        if (!file) throw new Error('Choose a file first.');
        const contentType = uploadMime(file);
        if (!contentType || (kind === 'IMAGE' ? !contentType.startsWith('image/') : !contentType.startsWith('video/'))) throw new Error('This file type is not supported.');
        if (file.size > (kind === 'IMAGE' ? maxImageMb : maxVideoMb) * 1024 * 1024) throw new Error('The file exceeds the size limit.');
        setBusy('Preparing upload…');
        const upload = await api<{ assetId: string; uploadUrl: string }>('/api/uploads', { filename: file.name, contentType, size: file.size });
        setBusy('Uploading…');
        const result = await fetch(upload.uploadUrl, { method: 'PUT', headers: { 'Content-Type': contentType }, body: file });
        if (!result.ok) throw new Error('Upload failed. Check storage CORS and try again.');
        setBusy('Checking file…');
        await api(`/api/uploads/${upload.assetId}/complete`);
        assetId = upload.assetId;
      }
      setBusy('Creating QR code…');
      const result = await api<{ id: string; slug: string }>('/api/qr', { title, kind, validDays, ...(kind === 'LINK' ? { destination } : { assetId }) });
      setBusy('Opening QR details…');
      router.replace(`/qr/${result.id}`);
    } catch (e) {
      submitting.current = false; setBusy('');
      setError(e instanceof Error ? e.message : 'Could not create the QR code.');
    }
  }

  return <section id="create" className="create-section">
    <div className="create-grid">
      <form onSubmit={submit} className="create-form">
        <fieldset disabled={Boolean(busy)}><legend className="sr-only">QR details</legend>
          <div className="type-switch" role="group" aria-label="Content type">{([{ value: 'LINK', icon: Link2 }, { value: 'IMAGE', icon: ImageIcon }, { value: 'VIDEO', icon: Film }] as const).map(({ value, icon: Icon }) => <button key={value} type="button" aria-pressed={kind === value} onClick={() => chooseKind(value)} className={kind === value ? 'selected' : ''}><Icon size={19}/>{kindLabel[value]}</button>)}</div>
          <div className="field"><label htmlFor="qr-title">Name <span>*</span></label><input id="qr-title" value={title} onChange={e => { setTitle(e.target.value); }} required maxLength={120} placeholder="e.g. Product catalog"/><span className="field-help">A name for your reference.</span></div>
          {kind === 'LINK' ? <div className="field"><label htmlFor="qr-url">Destination URL <span>*</span></label><div className="input-icon"><Link2 size={18}/><input id="qr-url" type="url" value={destination} onChange={e => { setDestination(e.target.value); }} required maxLength={2048} placeholder="https://example.com"/></div></div> : <div className="field"><label htmlFor="qr-file">{kind === 'IMAGE' ? 'Image' : 'Video'} <span>*</span></label><label className={`upload-zone ${!storageReady ? 'unavailable' : ''}`} htmlFor="qr-file"><UploadCloud size={30}/><strong>{file ? file.name : 'Choose a file'}</strong><span>{kind === 'IMAGE' ? `JPG, PNG, WebP up to ${maxImageMb} MB` : `MP4, WebM, MOV up to ${maxVideoMb} MB`}</span><input ref={fileRef} id="qr-file" type="file" disabled={!storageReady} accept={kind === 'IMAGE' ? 'image/jpeg,image/png,image/webp' : 'video/mp4,video/webm,video/quicktime,.mov'} onChange={e => { setFile(e.target.files?.[0] ?? null); }} className="sr-only"/></label>{kind === 'VIDEO' ? <p className="field-help">MOV playback depends on the browser and codec. MP4 (H.264/AAC) works best.</p> : null}{!storageReady ? <p className="inline-warning">File storage is not configured. <a href="/settings">View settings</a></p> : null}</div>}
          <div className="field expiry-field"><label htmlFor="qr-days">Valid for</label><div className="expiry-controls"><select id="qr-days" value={validDays} onChange={e => { setDays(Number(e.target.value)); }}>{[...new Set([defaultValidityDays, 1, 7, 30, 90, 365])].sort((a,b) => a-b).map(days => <option key={days} value={days}>{days} {days === 1 ? 'day' : 'days'}</option>)}</select><span>Starts when you create the QR code.</span></div><p className="field-help">Content is unavailable after expiry.</p></div>
          <div aria-live="polite">{error ? <p className="form-error" role="alert">{error}</p> : null}</div>
          <button className="button primary create-button" disabled={Boolean(busy) || (kind !== 'LINK' && !storageReady)}>{busy ? <LoaderCircle className="spin" size={19}/> : <QrCode size={19}/>}<span>{busy || 'Create QR code'}</span>{!busy ? <ArrowUpRight size={19}/> : null}</button>
        </fieldset>
      </form>
      <div className="preview-panel"><div className="preview-header"><span>QR preview</span><span className="preview-tag">Sample</span></div><div className="qr-stage"><div className="qr-paper is-sample"><span className="sample-ribbon">SAMPLE</span>{qrImage ? <img src={qrImage} alt="Sample QR code. Create your QR code before sharing." width={240} height={240}/> : <QrCode size={180}/>}</div></div><h3>{title || 'Your QR code'}</h3><p className="preview-description">Example only. Create a QR code before sharing.</p><div className="preview-meta"><span><span className="status-dot"/>{kindLabel[kind]}</span><span>Valid for {validDays} days</span></div><div className="preview-placeholder">Create to view, copy, and download your QR code.</div></div>
    </div>
  </section>;
}
