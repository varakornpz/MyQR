import 'server-only';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { appOrigin, publicOrigin } from './config';

import { HttpError } from '../errors';
export { HttpError };

export function json(data: unknown, status = 200) {
  return NextResponse.json(data, { status, headers: { 'Cache-Control': 'private, no-store' } });
}

export async function endpoint(fn: () => Promise<Response>): Promise<Response> {
  try { return await fn(); }
  catch (error) {
    if (error instanceof HttpError) return json({ error: error.message }, error.status);
    if (error instanceof z.ZodError) return json({ error: error.issues[0]?.message ?? 'Invalid input.' }, 400);
    // Never return SDK errors, SQL, connection strings, or signed URLs to clients/logs.
    console.error('Request failed', error instanceof Error ? error.name : 'UnknownError');
    return json({ error: 'Request failed. Check server configuration.' }, 500);
  }
}

export function sameOrigin(request: Request, publicRoute = false) {
  if (request.headers.get('origin') !== (publicRoute ? publicOrigin() : appOrigin())) throw new HttpError(403, 'Cross-origin requests are not allowed.');
}

export async function body(request: Request) {
  if (!request.headers.get('content-type')?.includes('application/json')) throw new HttpError(415, 'Expected JSON.');
  const reader = request.body?.getReader();
  if (!reader) throw new HttpError(400, 'Request body is missing.');
  let size = 0;
  const chunks: Uint8Array[] = [];
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > 16_384) { await reader.cancel(); throw new HttpError(413, 'Request body is too large.'); }
    chunks.push(value);
  }
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8')) as unknown; }
  catch { throw new HttpError(400, 'Invalid JSON.'); }
}
