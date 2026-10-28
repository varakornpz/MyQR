import { describe, expect, it } from 'vitest';
import { fileStorageReport } from '../src/lib/file-storage-status';
const updatedAt = new Date('2026-10-29T00:00:00Z');
const asset = (status: string, state?: string) => ({ status, uploadStore: 'R2', transfer: state ? { state, attempts: 2, updatedAt } : null });
describe('persistent file storage reporting', () => {
  it('does not claim an unconfirmed upload is stored', () => {
    expect(fileStorageReport(asset('PENDING'))).toMatchObject({ r2: 'Not confirmed', seaweedfs: 'Not published', polling: false });
  });
  it('distinguishes staged, queued and actively transferring media', () => {
    expect(fileStorageReport(asset('PROCESSING', 'QUEUED'))).toMatchObject({ phase: 'Queued for transfer', r2: 'Staged (last reported)', polling: true });
    expect(fileStorageReport(asset('PROCESSING', 'RUNNING'))).toMatchObject({ phase: 'Transferring and verifying', seaweedfs: 'Receiving / verifying' });
  });
  it('keeps published media ready while R2 cleanup is pending or failed', () => {
    expect(fileStorageReport(asset('READY', 'QUEUED'))).toMatchObject({ status: 'READY', r2: 'Cleanup pending', seaweedfs: 'Ready', polling: true });
    expect(fileStorageReport(asset('READY', 'FAILED'))).toMatchObject({ status: 'READY', phase: 'Cleanup needs attention', seaweedfs: 'Ready', canRetry: true, polling: false });
  });
  it('retains a completed report after files become active', () => {
    expect(fileStorageReport(asset('READY', 'DONE'))).toMatchObject({ r2: 'Cleanup confirmed', seaweedfs: 'Ready', polling: false, canRetry: false, updatedAt: updatedAt.toISOString() });
  });
  it('does not invent an R2 copy for legacy direct SeaweedFS files', () => {
    expect(fileStorageReport({ status: 'READY', uploadStore: 'SEAWEEDFS' })).toMatchObject({ r2: 'Not used', seaweedfs: 'Ready' });
  });
});
