// Path: app/api/admin/cleanup-low-views/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { cleanupLowViewVideos } from '@/lib/youtubeCleanup';
import { isAdminAuthorized } from '@/lib/adminAuth';

export const runtime = 'nodejs';
export const maxDuration = 300;

export async function POST(request: NextRequest) {
  let body: Record<string, any> = {};
  try {
    body = await request.json();
  } catch {
    body = {};
  }

  if (!isAdminAuthorized(request, body.key)) {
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
