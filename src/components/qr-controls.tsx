'use client';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { Save, Pause, Play, LoaderCircle } from 'lucide-react';

export function QrControls({ id, title: original, enabled }: { id: string; title: string; enabled: boolean }) {
  const [title, setTitle] = useState(original);
  const [days, setDays] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const router = useRouter();
  async function update(data: object) {
    setBusy(true); setError(''); setMessage('');
    try {
      const response = await fetch(`/api/qr/${id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error);
      setMessage('Changes saved.'); setDays(''); router.refresh();
    } catch(e) { setError(e instanceof Error ? e.message : 'Could not save changes.'); }
    finally { setBusy(false); }
  }
  function submit(e: FormEvent<HTMLFormElement>) { e.preventDefault(); void update({ title, ...(days ? { validDays: Number(days) } : {}) }); }
  return <form onSubmit={submit}><fieldset disabled={busy}><legend className="sr-only">Edit QR code</legend><div className="field"><label htmlFor="edit-title">Name</label><input id="edit-title" value={title} onChange={e => setTitle(e.target.value)} required maxLength={120}/></div><div className="field"><label htmlFor="edit-days">Renew expiry</label><select id="edit-days" value={days} onChange={e => setDays(e.target.value)}><option value="">Keep current expiry</option>{[1,7,30,90,365].map(d => <option value={d} key={d}>{d} days from saving</option>)}</select></div><div className="download-row"><button className="button primary">{busy ? <LoaderCircle className="spin" size={17}/> : <Save size={17}/>}Save changes</button><button type="button" className="button secondary" onClick={() => update({ enabled: !enabled })}>{enabled ? <Pause size={17}/> : <Play size={17}/>} {enabled ? 'Pause QR code' : 'Enable QR code'}</button></div><div aria-live="polite">{error ? <p className="form-error" role="alert">{error}</p> : null}{message ? <p className="form-success">{message}</p> : null}</div></fieldset></form>;
}
