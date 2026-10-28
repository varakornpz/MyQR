export function qrStatus(qr: { enabled: boolean; expiresAt: Date; kind: string; asset?: { status: string } | null }, now = new Date()) {
  if (!qr.enabled) return 'Paused';
  if (qr.expiresAt <= now) return 'Expired';
  if (qr.kind !== 'LINK') {
    if (qr.asset?.status === 'FAILED') return 'Failed';
    if (qr.asset?.status === 'PROCESSING') return 'Processing';
    if (qr.asset?.status !== 'READY') return 'Pending';
  }
  return 'Active';
}
