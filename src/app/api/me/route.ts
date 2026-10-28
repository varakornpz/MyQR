import { identity } from '@/lib/server/auth';
import { endpoint, json } from '@/lib/server/http';

export async function GET() {
  return endpoint(async () => {
    const who = await identity();
    return json({ email: who.email, development: who.development });
  });
}
