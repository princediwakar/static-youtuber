// Path: app/api/admin/cleanup-low-views/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { cleanupLowViewVideos } from '@/lib/youtubeCleanup';

export const runtime = 'nodejs';
export const maxDuration = 300;

const DEFAULT_ADMIN_KEY = 'static-yt-trigger-2026';

function isAuthorized(request: NextRequest, bodyKey?: string): boolean {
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

export async function POST(request: NextRequest) {
  let body: Record<string, any> = {};
  try {
    body = await request.json();
  } catch {
    body = {};
  }

  if (!isAuthorized(request, body.key)) {
    return NextResponse.json({ error: 'Unauthorized. Provide valid key.' }, { status: 401 });
  }

  const maxViews = typeof body.maxViews === 'number' ? body.maxViews : 10;
  const minAgeHours = typeof body.minAgeHours === 'number' ? body.minAgeHours : 0;
  const dryRun = body.dryRun !== false;
  const accounts = Array.isArray(body.accounts)
    ? body.accounts
    : body.accountId
      ? [String(body.accountId)]
      : undefined;

  const summary = await cleanupLowViewVideos({
    maxViews,
    minAgeHours,
    dryRun,
    accounts,
  });

  return NextResponse.json({ ok: true, ...summary });
}
