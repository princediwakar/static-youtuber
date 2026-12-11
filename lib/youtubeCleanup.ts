// Path: lib/youtubeCleanup.ts
import { google } from 'googleapis';
import { query } from './database';
import { getAccountCredentials } from './accountService';
import { buildOAuth2Client } from './youtubeUpload';

export interface LowViewVideo {
  id: string;
  title: string;
  publishedAt: string;
  ageHours: number;
  viewCount: number;
  url: string;
}

export interface ChannelCleanupResult {
  accountId: string;
  channelId?: string;
  totalVideos: number;
  matchedCount: number;
  deletedCount: number;
  failedDeletes: Array<{ id: string; title: string; error: string }>;
  matchedVideos: LowViewVideo[];
  error?: string;
}

export interface CleanupOptions {
  maxViews?: number;
  minAgeHours?: number;
  dryRun?: boolean;
  accounts?: string[];
}

async function listChannelVideosWithStats(
  youtube: ReturnType<typeof google.youtube>,
  fallbackChannelId: string
): Promise<{ channelId: string; videos: LowViewVideo[] }> {
  let channelRes = await youtube.channels.list({
    part: ['contentDetails'],
    mine: true,
  });

  if (!channelRes.data.items?.length && fallbackChannelId) {
    channelRes = await youtube.channels.list({
      part: ['contentDetails'],
      id: [fallbackChannelId],
    });
  }

  const channel = channelRes.data.items?.[0];
  const channelId = channel?.id || fallbackChannelId;
  const uploadsPlaylistId = channel?.contentDetails?.relatedPlaylists?.uploads;
  if (!uploadsPlaylistId) {
    throw new Error(`Could not resolve uploads playlist for channel ${channelId}`);
  }

  const videoIds: string[] = [];
  let pageToken: string | undefined;

  do {
    const plRes = await youtube.playlistItems.list({
      part: ['contentDetails'],
      playlistId: uploadsPlaylistId,
      maxResults: 50,
      pageToken,
    });
    for (const item of plRes.data.items || []) {
      const vid = item.contentDetails?.videoId;
      if (vid) videoIds.push(vid);
    }
    pageToken = plRes.data.nextPageToken || undefined;
  } while (pageToken && videoIds.length < 2000);

  const nowMs = Date.now();
  const videos: LowViewVideo[] = [];

  for (let i = 0; i < videoIds.length; i += 50) {
    const batch = videoIds.slice(i, i + 50);
    const vRes = await youtube.videos.list({
      part: ['snippet', 'statistics'],
      id: batch,
    });
    for (const v of vRes.data.items || []) {
      if (!v.id) continue;
      const publishedAt = v.snippet?.publishedAt || '';
      const publishedMs = publishedAt ? new Date(publishedAt).getTime() : nowMs;
      const ageHours = Number(((nowMs - publishedMs) / 3_600_000).toFixed(1));
      const viewCount = Number(v.statistics?.viewCount ?? 0);
      videos.push({
        id: v.id,
        title: v.snippet?.title || '(untitled)',
        publishedAt,
        ageHours,
        viewCount,
        url: `https://www.youtube.com/watch?v=${v.id}`,
      });
    }
  }

  return { channelId, videos };
}

/**
 * Scans active YouTube channels for videos below `maxViews` (and at least `minAgeHours` old).
 * Defaults to `dryRun = true` so callers must opt in explicitly to delete.
 */
export async function cleanupLowViewVideos(options: CleanupOptions = {}): Promise<{
  dryRun: boolean;
  maxViews: number;
  minAgeHours: number;
  results: ChannelCleanupResult[];
}> {
  const maxViews = typeof options.maxViews === 'number' ? options.maxViews : 10;
  const minAgeHours = typeof options.minAgeHours === 'number' ? options.minAgeHours : 0;
  const dryRun = options.dryRun !== false;

  const activeRows = await query<{ id: string }>("SELECT id FROM accounts WHERE status = 'active' ORDER BY id");
  const activeIds = activeRows.rows.map((r) => r.id);
  const targetAccounts = options.accounts?.length
    ? options.accounts.filter((id) => activeIds.includes(id))
    : activeIds;

  const results: ChannelCleanupResult[] = [];

  for (const accountId of targetAccounts) {
    try {
      const creds = await getAccountCredentials(accountId);
      const oauth2 = buildOAuth2Client(creds);
      const youtube = google.youtube({ version: 'v3', auth: oauth2 });

      const { channelId, videos } = await listChannelVideosWithStats(youtube, creds.youtubeChannelId);
      const matched = videos.filter((v) => v.viewCount < maxViews && v.ageHours >= minAgeHours);

      let deletedCount = 0;
      const failedDeletes: Array<{ id: string; title: string; error: string }> = [];

      if (!dryRun) {
        for (const video of matched) {
          try {
            await youtube.videos.delete({ id: video.id });
            deletedCount++;
          } catch (delErr: any) {
            failedDeletes.push({
              id: video.id,
              title: video.title,
              error: delErr?.message || String(delErr),
            });
          }
        }
      }

      results.push({
        accountId,
        channelId,
        totalVideos: videos.length,
        matchedCount: matched.length,
        deletedCount,
        failedDeletes,
        matchedVideos: matched,
      });
    } catch (err: any) {
      results.push({
        accountId,
        totalVideos: 0,
        matchedCount: 0,
        deletedCount: 0,
        failedDeletes: [],
        matchedVideos: [],
        error: err?.message || String(err),
      });
    }
  }

  return { dryRun, maxViews, minAgeHours, results };
}
