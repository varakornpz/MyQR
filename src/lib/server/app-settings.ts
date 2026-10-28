import 'server-only';
import { db } from './db';
import { currentUser } from './auth';
import { isAdmin } from '@/lib/admin';
import { HttpError } from './http';

export async function requireAdmin() {
  const user = await currentUser();
  if (!isAdmin(user.email)) throw new HttpError(403, 'Only the app owner can edit settings.');
  return user;
}
export async function getSettings() {
  return db().appSettings.findUniqueOrThrow({ where: { id: 'app' } });
}
