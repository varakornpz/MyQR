// The transfer journal is the source of these labels. This is not a live HEAD
// inventory: expired staging objects or out-of-band storage changes may differ.
type Transfer = { state: string; attempts: number; updatedAt: Date | string };
export type StorageAsset = { status: string; uploadStore: string; transfer?: Transfer | null };
export type FileStorageReport = ReturnType<typeof fileStorageReport>;
export function fileStorageReport(asset: StorageAsset) {
  const job = asset.transfer;
  const ready = asset.status === 'READY';
  const usesR2 = asset.uploadStore === 'R2';
  const cleanup = ready && usesR2 && !!job && job.state !== 'DONE';
  const failed = job?.state === 'FAILED' || asset.status === 'FAILED';
  const polling = asset.status === 'PROCESSING' || (cleanup && !failed);
  const phase = cleanup ? failed ? 'Cleanup needs attention' : 'Cleaning up R2' : ready ? 'Ready' : failed ? 'Transfer failed' : job?.state === 'RUNNING' ? 'Transferring and verifying' : job ? 'Queued for transfer' : 'Awaiting upload confirmation';
  return {
    status: asset.status,
    phase,
    r2: !usesR2 ? 'Not used' : job?.state === 'DONE' ? 'Cleanup confirmed' : cleanup ? failed ? 'Cleanup needs attention' : 'Cleanup pending' : job ? 'Staged (last reported)' : ready ? 'Unknown' : 'Not confirmed',
    seaweedfs: ready ? 'Ready' : job?.state === 'RUNNING' ? 'Receiving / verifying' : 'Not published',
    polling,
    canRetry: usesR2 && job?.state === 'FAILED',
    attempts: job?.attempts ?? 0,
    updatedAt: job ? new Date(job.updatedAt).toISOString() : null,
  };
}
