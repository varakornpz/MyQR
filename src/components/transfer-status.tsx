'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
export function TransferStatus({ assetId, initial = 'PROCESSING' }: { assetId: string; initial?: string }) {
  const [status, setStatus] = useState(initial); const [error, setError] = useState(''); const router = useRouter();
  useEffect(() => {
    if (status !== 'PROCESSING') return;
    let active = true; let timer: ReturnType<typeof setTimeout>;
    async function poll() {
      try {
        const response = await fetch(`/api/uploads/${assetId}`, { cache: 'no-store' });
        if (!response.ok) throw new Error('Could not check file status.');
        const data = await response.json();
        if (!active) return;
        setError(''); setStatus(data.status);
        if (data.status !== 'PROCESSING') router.refresh();
        else timer = setTimeout(poll, 3000);
      } catch { if (active) { setError('Checking connection…'); timer = setTimeout(poll, 5000); } }
    }
    timer = setTimeout(poll, 1000);
    return () => { active = false; clearTimeout(timer); };
  }, [assetId, status, router]);
  async function retry() {
    setError('');
    try {
      const response = await fetch(`/api/uploads/${assetId}/complete`, { method: 'POST' });
      if (!response.ok) throw new Error('Retry failed. Upload the file again if the staging copy has expired.');
      setStatus('PROCESSING'); router.refresh();
    } catch(e) { setError(e instanceof Error ? e.message : 'Retry failed.'); }
  }
  return <div role="status" aria-live="polite" className="notice"><span>{status === 'READY' ? 'File ready.' : status === 'FAILED' ? 'File transfer failed.' : 'Processing file. You can leave this page.'}{error ? ` ${error}` : ''}</span>{status === 'FAILED' ? <button type="button" className="button secondary" onClick={retry}>Retry transfer</button> : null}</div>;
}
