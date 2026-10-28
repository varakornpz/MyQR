import Link from 'next/link';
import { QrCode, MousePointerClick, Clock3, ArrowUpRight, Search, Link2, Image as ImageIcon, Film, Plus, ChevronLeft, ChevronRight } from 'lucide-react';
import { currentUser } from '@/lib/server/auth';
import { db } from '@/lib/server/db';
import { publicOrigin, storageConfigured } from '@/lib/server/config';
import { HttpError } from '@/lib/server/http';
import { Shell } from '@/components/shell';
import { Setup } from '@/components/setup';
import { CreateQr } from '@/components/create-qr';
import { date, number, kindLabel } from '@/lib/format';
import { isAvailable } from '@/lib/policy';
import { getSettings } from '@/lib/server/app-settings';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export default async function Dashboard({ searchParams }: { searchParams: Promise<{ page?: string; q?: string }> }) {
  let user;
  try { user = await currentUser(); }
  catch (e) { return <Setup auth={e instanceof HttpError} message={e instanceof HttpError ? e.message : 'Could not connect to PostgreSQL.'}/>; }
  const [params, settings] = await Promise.all([searchParams, getSettings()]);
  const page = Math.max(1, Math.min(10000, Math.floor(Number(params.page) || 1)));
  const query = params.q?.slice(0, 120) ?? '';
  const where = { ownerId: user.id, ...(query ? { title: { contains: query, mode: 'insensitive' as const } } : {}) };
  const [rows, filtered, total, active, opens] = await Promise.all([
    db().qrCode.findMany({ where, orderBy: { createdAt: 'desc' }, take: 12, skip: (page - 1) * 12, include: { asset: { select: { status: true } }, _count: { select: { opens: true } } } }),
    db().qrCode.count({ where }), db().qrCode.count({ where: { ownerId: user.id } }),
    db().qrCode.count({ where: { ownerId: user.id, enabled: true, expiresAt: { gt: new Date() }, OR: [{ kind: 'LINK' }, { asset: { status: 'READY' } }] } }),
    db().openEvent.count({ where: { qr: { ownerId: user.id } } }),
  ]);
  const icon = { LINK: Link2, IMAGE: ImageIcon, VIDEO: Film };
  return <Shell email={user.email} development={user.development}>
    <section className="page-heading"><div><h1>QR codes</h1><p>Links, images, and videos.</p></div><a className="button secondary" href="#library"><span>View all QR codes</span><ArrowUpRight size={17}/></a></section>
    <section className="stats-grid" aria-label="QR overview"><div className="stat"><span className="stat-icon"><QrCode size={21}/></span><div><span>Total QR codes</span><strong>{number(total)}<small>codes</small></strong></div></div><div className="stat"><span className="stat-icon blue"><MousePointerClick size={21}/></span><div><span>Total opens</span><strong>{number(opens)}<small>opens</small></strong></div></div><div className="stat"><span className="stat-icon green"><Clock3 size={21}/></span><div><span>Active QR codes</span><strong>{number(active)}<small>codes</small></strong></div><span className="live-label"><span className="status-dot"/>Active</span></div></section>
    <CreateQr origin={publicOrigin()} storageReady={storageConfigured()} maxImageMb={settings.maxImageMb} maxVideoMb={settings.maxVideoMb} defaultValidityDays={settings.defaultValidityDays}/>
    <section id="library" className="library"><div className="section-heading"><div><h2>Your QR codes <span className="count-tag">{number(total)}</span></h2><p>Manage content, expiry, and opens.</p></div><form className="search-form" action="/#library"><Search size={17}/><input type="search" name="q" aria-label="Search QR codes" defaultValue={query} placeholder="Search by name…"/><button type="submit" className="sr-only">Search</button></form></div>
      {rows.length ? <div className="table-wrap"><table><thead><tr><th>Name and type</th><th>Status</th><th>Expires</th><th>Opens</th><th><span className="sr-only">Manage</span></th></tr></thead><tbody>{rows.map(qr => { const Icon = icon[qr.kind]; const available = isAvailable(qr) && (!qr.asset || qr.asset.status === 'READY'); return <tr key={qr.id}><td><Link href={`/qr/${qr.id}`} prefetch={false} className="qr-row-name"><span className={`file-icon ${qr.kind.toLowerCase()}`}><Icon size={21}/></span><span><strong>{qr.title}</strong><small>{kindLabel[qr.kind]} <span>•</span> Created {date(qr.createdAt)}</small></span></Link></td><td><span className={`badge ${available ? 'active' : 'inactive'}`}><span className="status-dot"/>{qr.asset?.status === 'PROCESSING' ? 'Processing' : qr.asset?.status === 'FAILED' ? 'Failed' : available ? 'Active' : qr.enabled ? 'Expired' : 'Paused'}</span></td><td className="date-cell">{date(qr.expiresAt)}</td><td className="opens-cell">{number(qr._count.opens)}<small> opens</small></td><td><Link href={`/qr/${qr.id}`} prefetch={false} className="icon-button" aria-label={`Manage ${qr.title}`}><ArrowUpRight size={20}/></Link></td></tr>; })}</tbody></table></div> : <div className="empty-state"><QrCode size={38}/><h3>{query ? 'No matching QR codes' : 'No QR codes yet'}</h3><p>{query ? 'Try another search.' : 'Create a QR code to get started.'}</p><a href={query ? '/' : '#create'} className="button secondary"><Plus size={17}/>{query ? 'View all' : 'Create QR code'}</a></div>}
      <div className="table-footer"><span>One open per browser per 30-minute window.</span><div className="pagination"><Link aria-disabled={page <= 1} href={`/?page=${Math.max(1, page - 1)}&q=${encodeURIComponent(query)}#library`} aria-label="Previous page"><ChevronLeft size={18}/></Link><span>{page} / {Math.max(1, Math.ceil(filtered / 12))}</span><Link aria-disabled={page * 12 >= filtered} href={`/?page=${page + 1}&q=${encodeURIComponent(query)}#library`} aria-label="Next page"><ChevronRight size={18}/></Link></div></div>
    </section>
  </Shell>;
}
