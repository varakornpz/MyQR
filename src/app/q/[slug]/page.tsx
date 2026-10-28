import { notFound } from 'next/navigation';
import { QrCode, Clock3 } from 'lucide-react';
import { db } from '@/lib/server/db';
import { isAvailable } from '@/lib/policy';
import { PublicViewer } from '@/components/public-viewer';

export const dynamic = 'force-dynamic';
export default async function PublicQr({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (!/^[A-Za-z0-9_-]{24}$/.test(slug)) notFound();
  const qr = await db().qrCode.findUnique({ where: { slug }, select: { slug: true, title: true, enabled: true, expiresAt: true } });
  if (!qr) notFound();
  return <main className="public-container"><div className="public-brand"><span className="brand-icon"><QrCode size={24}/></span>my QR</div>{isAvailable(qr) ? <PublicViewer slug={qr.slug} title={qr.title} expiresAt={qr.expiresAt.toISOString()}/> : <section className="public-content"><Clock3 size={38}/><h1 style={{ marginTop: 18 }}>This QR code is unavailable.</h1><p>It has expired or been paused. Contact the creator for a new link.</p></section>}</main>;
}
