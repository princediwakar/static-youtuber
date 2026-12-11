// Path: app/api/admin/jobs/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { query } from '@/lib/database';
import { isAdminAuthorized } from '@/lib/adminAuth';
import { SEEDS } from '@/scripts/seed-data';

export const runtime = 'nodejs';
export const maxDuration = 60;

export async function GET(request: NextRequest) {
  if (!isAdminAuthorized(request)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const accountId = request.nextUrl.searchParams.get('accountId');
  const limit = Math.min(Number(request.nextUrl.searchParams.get('limit') || 15), 50);

  const jobsRes = accountId
    ? await query(
        `SELECT id, account_id, topic, niche, format_template, status, error_message, video_url, youtube_video_id, created_at, updated_at
         FROM slideshow_jobs
         WHERE account_id = $1
         ORDER BY updated_at DESC
         LIMIT $2`,
        [accountId, limit]
      )
    : await query(
        `SELECT id, account_id, topic, niche, format_template, status, error_message, video_url, youtube_video_id, created_at, updated_at
         FROM slideshow_jobs
         ORDER BY updated_at DESC
         LIMIT $1`,
        [limit]
      );

  const topicsRes = accountId
    ? await query(
        `SELECT account_id, niche, COUNT(*) FILTER (WHERE used = FALSE) AS unused, COUNT(*) AS total
         FROM slideshow_topics
         WHERE account_id = $1
         GROUP BY account_id, niche`,
        [accountId]
      )
    : await query(
        `SELECT account_id, niche, COUNT(*) FILTER (WHERE used = FALSE) AS unused, COUNT(*) AS total
         FROM slideshow_topics
         GROUP BY account_id, niche
         ORDER BY account_id`
      );

  return NextResponse.json({
    ok: true,
    jobs: jobsRes.rows,
    topics: topicsRes.rows,
  });
}

export async function POST(request: NextRequest) {
  let body: Record<string, any> = {};
  try {
    body = await request.json();
  } catch {
    body = {};
  }

  if (!isAdminAuthorized(request, body.key)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  if (body.action === 'seed-topics') {
    const retireOld = body.retireOld !== false;
    let inserted = 0;
    let retired = 0;

    for (const [niche, accountId, topics] of SEEDS) {
      if (retireOld) {
        const titles = topics.map((t) => t.title);
        const retRes = await query(
          `UPDATE slideshow_topics
           SET used = TRUE, used_at = NOW()
           WHERE account_id = $1 AND used = FALSE AND NOT (topic = ANY($2))`,
          [accountId, titles]
        );
        retired += retRes.rowCount ?? 0;
      }

      for (const data of topics) {
        const res = await query(
          `INSERT INTO slideshow_topics (topic, research_context, niche, account_id, used, used_at)
           VALUES ($1, $2, $3, $4, FALSE, NULL)
           ON CONFLICT (topic, account_id) DO UPDATE
           SET research_context = EXCLUDED.research_context,
               niche = EXCLUDED.niche`,
          [data.title, data.research_context, niche, accountId]
        );
        if ((res.rowCount ?? 0) > 0) inserted++;
      }
    }

    return NextResponse.json({ ok: true, action: 'seed-topics', inserted, retired });
  }

  if (body.action === 'fail-stale') {
    const accountId = body.accountId ? String(body.accountId) : null;
    const res = accountId
      ? await query(
          `UPDATE slideshow_jobs
           SET status = 'failed', error_message = COALESCE(error_message, 'Cleared stale incomplete job via admin')
           WHERE account_id = $1 AND status NOT IN ('published', 'failed')
           RETURNING id, account_id, topic`,
          [accountId]
        )
      : await query(
          `UPDATE slideshow_jobs
           SET status = 'failed', error_message = COALESCE(error_message, 'Cleared stale incomplete job via admin')
           WHERE status NOT IN ('published', 'failed') AND created_at < NOW() - INTERVAL '2 hours'
           RETURNING id, account_id, topic`
        );
    return NextResponse.json({ ok: true, cleared: res.rows });
  }

  return NextResponse.json({ error: 'Unknown action' }, { status: 400 });
}
