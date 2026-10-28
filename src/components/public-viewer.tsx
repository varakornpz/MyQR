'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { ArrowUpRight, LoaderCircle, LockKeyhole } from 'lucide-react';
import type { Kind } from '@/lib/policy';
import { date } from '@/lib/format';

const VideoPlayer = dynamic(() => import('./video-player'), { ssr: false, loading: () => <p className="muted">Loading video…</p> });
type Content = { kind: Kind; url: string; contentType: string | null; ttl: number | null };

export function PublicViewer({ slug, title, expiresAt }: { slug: string; title: string; expiresAt: string }) {
  const [content, setContent] = useState<Content | null>(null);
  const [error, setError] = useState('');
  const opening = useRef<Promise<Content> | null>(null);
  const request = useCallback(async (action: 'open' | 'media') => {
    const response = await fetch(`/public/api/${slug}/${action}`, { method: action === 'open' ? 'POST' : 'GET', cache: 'no-store' });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error ?? 'Could not load content.');
    return result as Content;
  }, [slug]);
  useEffect(() => {
    let active = true;
    // Reuse the request during Strict Mode remount; do not count twice before a cookie exists.
    let timer: ReturnType<typeof setTimeout>;
    function load() {
      opening.current ??= request('open');
      opening.current.then(value => { if (active) { setError(''); setContent(value); } }).catch(e => {
        if (!active) return;
        setError(e.message);
        if (e.message.includes('processing') && Date.now() < new Date(expiresAt).getTime()) {
          opening.current = null; timer = setTimeout(load, 5000);
        }
      });
    }
    load();
    return () => { active = false; clearTimeout(timer); };
  }, [request, expiresAt]);
  useEffect(() => {
    if (!content?.ttl) return;
    let active = true;
    const timer = setTimeout(() => {
      request('media').then(value => { if (active) setContent(value); }).catch(e => { if (active) { setError(e.message); setContent(null); } });
    }, Math.max(1000, (content.ttl > 30 ? content.ttl - 30 : content.ttl) * 1000));
    return () => { active = false; clearTimeout(timer); };
  }, [content, request]);
  // Enforce the QR deadline in the viewer too; previously downloaded bytes cannot be revoked.
  useEffect(() => {
    const check = () => { if (Date.now() >= new Date(expiresAt).getTime()) { setContent(null); setError('This QR code has expired.'); } };
    const timer = setInterval(check, 1000);
    return () => clearInterval(timer);
  }, [expiresAt]);
  return <section className="public-content"><h1>{title}</h1>{error ? <div role="alert" className="notice"><LockKeyhole size={22}/><span>{error}</span></div> : !content ? <div className="notice" role="status"><LoaderCircle className="spin" size={20}/>Loading content…</div> : content.kind === 'LINK' ? <div className="public-link"><p>This link opens an external website.</p><p>{new URL(content.url).hostname}</p><a className="button primary" href={content.url} rel="noreferrer nofollow">Open website<ArrowUpRight size={19}/></a></div> : content.kind === 'IMAGE' ? <img className="public-image" src={content.url} alt={title}/> : <VideoPlayer src={content.url} type={content.contentType ?? 'video/mp4'}/>}<p className="public-expiry">Available until {date(expiresAt)} • Bangkok time</p></section>;
}
