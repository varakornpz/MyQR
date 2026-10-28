'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import type { FileStorageReport } from '@/lib/file-storage-status';

export function TransferStatus({ assetId, initialReport }: { assetId: string; initialReport: FileStorageReport }) {
  const [report, setReport] = useState(initialReport);
  const [error, setError] = useState('');
  const [retrying, setRetrying] = useState(false);
  const router = useRouter();
  useEffect(() => { setReport(initialReport); }, [initialReport]);
  useEffect(() => {
    if (!report.polling) return;
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    async function poll() {
      try {
        const response = await fetch(`/api/uploads/${assetId}`, { cache: 'no-store' });
        if (!response.ok) throw new Error('Could not check file status.');
        const next: FileStorageReport = await response.json();
        if (!active) return;
        setError(''); setReport(next);
        if (next.status !== report.status) router.refresh();
        if (next.polling) timer = setTimeout(poll, 3000);
      } catch {
        if (active) { setError('Could not refresh storage status. Retrying…'); timer = setTimeout(poll, 5000); }
      }
    }
    timer = setTimeout(poll, 1000);
    return () => { active = false; clearTimeout(timer); };
  }, [assetId, report.polling, report.status, router]);

  async function retry() {
    if (retrying) return;
    setRetrying(true); setError('');
    try {
      const response = await fetch(`/api/uploads/${assetId}/complete`, { method: 'POST' });
      if (!response.ok) throw new Error('Retry failed. Upload again if the staging copy has expired.');
      const status = await fetch(`/api/uploads/${assetId}`, { cache: 'no-store' });
      if (!status.ok) throw new Error('Could not refresh storage status.');
      setReport(await status.json()); router.refresh();
    } catch (e) { setError(e instanceof Error ? e.message : 'Retry failed.'); }
    finally { setRetrying(false); }
  }
  return <section className="storage-panel" aria-label="File storage">
    <h3>File storage</h3>
    <p className="storage-phase" role="status" aria-live="polite">{report.phase}</p>
    <dl className="storage-locations"><div><dt>R2 staging</dt><dd>{report.r2}</dd></div><div><dt>SeaweedFS</dt><dd>{report.seaweedfs}</dd></div></dl>
    <p className="field-help">Last reported by the transfer worker.{report.updatedAt ? <> <time dateTime={report.updatedAt}>{new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Bangkok' }).format(new Date(report.updatedAt))} (GMT+7)</time></> : null}</p>
    {report.canRetry ? <button type="button" className="button secondary" disabled={retrying} onClick={retry}>{retrying ? 'Retrying…' : report.status === 'READY' ? 'Retry R2 cleanup' : 'Retry transfer'}</button> : null}
    {error ? <p className="form-error" role="alert">{error}</p> : null}
  </section>;
}
