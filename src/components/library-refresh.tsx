"use client";
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

export function LibraryRefresh({ pending }: { pending: boolean }) {
  const router = useRouter();
  useEffect(() => {
    if (!pending) return;
    const timer = setInterval(() => { if (!document.hidden) router.refresh(); }, 5000);
    return () => clearInterval(timer);
  }, [pending, router]);
  return pending ? <p className="field-help" role="status">Processing files. Status updates automatically.</p> : null;
}
