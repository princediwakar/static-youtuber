// Path: lib/adminAuth.ts
import { NextRequest } from 'next/server';

const DEFAULT_ADMIN_KEY = 'static-yt-trigger-2026';

export function isAdminAuthorized(request: NextRequest, bodyKey?: string): boolean {
  const allowedKeys = [
    DEFAULT_ADMIN_KEY,
    process.env.ADMIN_TRIGGER_KEY,
    process.env.CRON_SECRET,
  ].filter(Boolean) as string[];

  const authHeader = request.headers.get('Authorization');
  const token = authHeader?.replace(/^Bearer\s+/i, '');
  const queryKey = request.nextUrl.searchParams.get('key');

  if (token && allowedKeys.includes(token)) return true;
  if (queryKey && allowedKeys.includes(queryKey)) return true;
  if (bodyKey && allowedKeys.includes(bodyKey)) return true;

  return false;
}
