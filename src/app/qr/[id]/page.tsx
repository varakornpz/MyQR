import Link from 'next/link';
import { notFound } from 'next/navigation';
import QRCode from 'qrcode';
import { ArrowLeft, Download, ExternalLink, MousePointerClick } from 'lucide-react';
import { currentUser } from '@/lib/server/auth';
import { db } from '@/lib/server/db';
import { publicOrigin } from '@/lib/server/config';
import { Shell } from '@/components/shell';
import { Setup } from '@/components/setup';
import { TransferStatus } from '@/components/transfer-status';
import { QrControls } from '@/components/qr-controls';
import { CopyQrImage } from '@/components/copy-qr-image';
import { date, number, kindLabel } from '@/lib/format';
import { DAY } from '@/lib/policy';
import { fileStorageReport } from '@/lib/file-storage-status';
import { qrStatus } from '@/lib/qr-status';
import { HttpError } from '@/lib/server/http';

export const dynamic = 'force-dynamic';
export default async function QrDetail({ params }: { params: Promise<{ id: string }> }) {
  let user;
  try { user = await currentUser(); } catch(e) { return <Setup auth={e instanceof HttpError} message={e instanceof HttpError ? e.message : 'Could not connect to the database.'}/>; }
  const { id } = await params;
  const qr = await db().qrCode.findFirst({ where: { id, ownerId: user.id }, include: { asset: { select: { id: true, status: true, uploadStore: true, transfer: { select: { state: true, attempts: true, updatedAt: true } } } }, _count: { select: { opens: true } } } });
  if (!qr) notFound();
  const url = `${publicOrigin()}/public/${qr.slug}`;
  // Calendar days in Bangkok, independent of server timezone.
  const today = Math.floor((Date.now() + 7 * 3600_000) / DAY) * DAY - 7 * 3600_000;
  const [image, chart] = await Promise.all([
    QRCode.toDataURL(url, { width: 600, margin: 4, errorCorrectionLevel: 'M' }),
    Promise.all(Array.from({ length: 7 }, async (_, i) => {
      const start = new Date(today - (6 - i) * DAY);
      const count = await db().openEvent.count({ where: { qrId: qr.id, createdAt: { gte: start, lt: new Date(start.getTime() + DAY) } } });
      return { label: new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'Asia/Bangkok' }).format(start), count };
    })),
  ]);
  const status = qrStatus(qr);
  const max = Math.max(1, ...chart.map(c => c.count));
  return <Shell email={user.email} development={user.development}><Link className="text-link" href="/"><ArrowLeft size={17}/>Back to QR codes</Link><div className="page-heading" style={{ marginTop: 20 }}><div><h1>{qr.title}</h1><p>{kindLabel[qr.kind]} • Created by {user.email}</p></div><span className={`badge ${status === 'Active' ? 'active' : 'inactive'}`}>{status}</span></div><div className="detail-grid"><div><section className="detail-card"><h2>QR details</h2>{qr.asset ? <TransferStatus assetId={qr.asset.id} initialReport={fileStorageReport(qr.asset)}/> : null}<p className="muted">Created {date(qr.createdAt)} · Expires {date(qr.expiresAt)}</p><div style={{ marginTop: 25 }}><QrControls id={qr.id} title={qr.title} enabled={qr.enabled}/></div></section><section className="detail-card" style={{ marginTop: 24 }}><h2>Opens in the last 7 days</h2><div className="detail-summary"><MousePointerClick size={22}/><strong style={{ fontSize: 30 }}>{number(qr._count.opens)}</strong><span className="muted">total opens</span></div><div className="chart" role="img" aria-label={chart.map(c => `${c.label}: ${c.count} opens`).join(', ')}>{chart.map(c => <div className="chart-item" key={c.label}><span className="chart-value">{c.count}</span><div className="chart-bar" style={{ height: `${(c.count / max) * 120 + 3}px` }}/><span>{c.label}</span></div>)}</div><p className="field-help">One open per browser per 30-minute window. This is not a unique visitor count.</p></section></div><section className="detail-card detail-qr"><h2>Download and share</h2><img src={image} width={260} height={260} alt={`QR code for ${qr.title}`}/><div className="download-row"><a className="button primary" href={`/api/qr/${qr.id}/download`}><Download size={17}/>PNG</a><a className="button secondary" href={`/api/qr/${qr.id}/download?format=svg`}><Download size={17}/>SVG</a></div><CopyQrImage id={qr.id}/><a className="public-url" style={{ display: 'block' }} href={url} target="_blank" rel="noreferrer">{url}</a><div style={{ marginTop: 18 }}><a className="text-link" href={url} target="_blank" rel="noreferrer"><ExternalLink size={16}/>Open public page</a></div><p>This QR code links to your site.<br/>Renew expiry without reprinting the QR code.</p></section></div></Shell>;
}
