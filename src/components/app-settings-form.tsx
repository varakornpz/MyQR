'use client';
import { useState, type FormEvent } from 'react';
import { Save, LoaderCircle } from 'lucide-react';
import { useRouter } from 'next/navigation';

type Settings = { defaultValidityDays: number; maxImageMb: number; maxVideoMb: number; mediaUrlTtlSeconds: number; version: number };
export function AppSettingsForm({ initial }: { initial: Settings }) {
  const [value, setValue] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const router = useRouter();
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); setBusy(true); setError(''); setSaved(false);
    try {
      const response = await fetch('/api/settings', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(value) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error);
      setValue({ defaultValidityDays: result.defaultValidityDays, maxImageMb: result.maxImageMb, maxVideoMb: result.maxVideoMb, mediaUrlTtlSeconds: result.mediaUrlTtlSeconds, version: result.version });
      setSaved(true); router.refresh();
    } catch(e) { setError(e instanceof Error ? e.message : 'Could not save settings.'); }
    finally { setBusy(false); }
  }
  const fields = [
    { key: 'defaultValidityDays', label: 'Default QR validity (days)', min: 1, max: 365 },
    { key: 'maxImageMb', label: 'Maximum image size (MB)', min: 1, max: 100 },
    { key: 'maxVideoMb', label: 'Maximum video size (MB)', min: 1, max: 1024 },
    { key: 'mediaUrlTtlSeconds', label: 'Media link lifetime (seconds)', min: 60, max: 3600 },
  ] as const;
  return <form onSubmit={submit}><fieldset disabled={busy}><legend className="sr-only">App settings</legend><div className="settings-fields">{fields.map(f => <div className="field" key={f.key}><label htmlFor={f.key}>{f.label}</label><input id={f.key} type="number" min={f.min} max={f.max} required value={value[f.key]} onChange={e => setValue({ ...value, [f.key]: Number(e.target.value) })}/></div>)}</div><p className="field-help">Changes apply to new uploads and media links. Existing QR expiry dates stay the same.</p><button className="button primary" style={{ marginTop: 18 }}>{busy ? <LoaderCircle size={17} className="spin"/> : <Save size={17}/>}Save settings</button><div aria-live="polite">{saved ? <p className="form-success">Settings saved.</p> : null}{error ? <p className="form-error" role="alert">{error}</p> : null}</div></fieldset></form>;
}
