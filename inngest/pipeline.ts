// inngest/pipeline.ts
import { inngest } from './client';
import { NonRetriableError } from 'inngest';
import { generateScript } from '@/lib/generators';
import type { Shot } from '@/lib/types';
import type { FormatTemplate } from '@/lib/constants';
import { generateImage } from '@/lib/cloudflareAi';
import { generateShotSpeech, concatWavs } from '@/lib/audioEngine';
import { selectMusicTrack } from '@/lib/musicSelector';
import {
  uploadSlideImage,
  uploadSlideAudio,
  uploadMusicTrack,
  uploadThumbnail,
  cleanupJobArtifacts,
} from '@/lib/cloudinary';
import { db, query } from '@/lib/database';
import {
  CF_AI_SLIDE_WIDTH,
  CF_AI_SLIDE_HEIGHT,
  NICHE_PROFILES,
  DEFAULT_NICHE_PROFILE,
  NICHES,
  ACCOUNT_NICHE,
  getModalRenderUrls,
  getCaptionStyle,
} from '@/lib/constants';
import { getAccountCredentials } from '@/lib/accountService';
import { uploadToYouTube } from '@/lib/youtubeUpload';
import { generateThumbnail } from '@/lib/thumbnailGenerator';
import { syncAnalytics, recordPublishedVideo } from '@/lib/analyticsSync';

// --- HELPER FUNCTION: ASSET PIPELINE ---
async function executeAssetPipeline(
  step: any,
  accountId: string,
  jobId: string,
  script: any,
  format_template: string,
  niche: string,
  _topic: string,
  skipPublish: boolean,
  _variant: string | null = null,
) {
  const isVoxMaps = script.engine === 'vox-maps' && Boolean(script.vox_blueprint);
  const totalWords = script.shots.reduce((acc: number, s: Shot) => acc + s.spoken_text.split(/\s+/).length, 0);
  const estimatedDurationSec = Math.ceil(totalWords / 2.5) + 8;

  const slideWidth = CF_AI_SLIDE_WIDTH;
  const slideHeight = CF_AI_SLIDE_HEIGHT;
  const musicDurationLimit = 110; // Supports 75-105s AI History Shorts

  // ── Task A: Generate Per-Shot Narration + Concatenated Master WAV ───────────
  let audioUrl = '';
  let shotAudioUrls: string[] = [];
  let durationMs = 0;

  const jobA = await step.run('check-narration-resume', () => db.getJob(jobId));
  if (
    jobA?.narration_audio_url &&
    Array.isArray(jobA?.shot_audio_urls) &&
    jobA.shot_audio_urls.length === script.shots.length
  ) {
    audioUrl = jobA.narration_audio_url;
    shotAudioUrls = jobA.shot_audio_urls;
  } else {
    const res = await step.run('generate-audio-narrative', async () => {
      const creds = await getAccountCredentials(accountId);
      const buffers: Buffer[] = [];
      const perShotUrls: string[] = [];
      let totalDurationMs = 0;

      // Process in batches of 4 to stay fast and respect F5-TTS concurrency
      const TTS_BATCH = 4;
      for (let start = 0; start < script.shots.length; start += TTS_BATCH) {
        const batch = script.shots.slice(start, start + TTS_BATCH);
        const batchResults = await Promise.all(
          batch.map(async (s: Shot, offset: number) => {
            const idx = start + offset;
            let text = s.spoken_text.trim();
            if (!/[.!?]$/.test(text)) text += '.';

            const sanitized = text
              .replace(/[‘’`]/g, "'")
              .replace(/[“”]/g, '"')
              .replace(/[\u2014—]/g, '... ')
              .replace(/[^\x00-\x7F]/g, '');

            const ttsRes = await generateShotSpeech(sanitized, script.voiceName, idx + 1);
            const shotUrl = await uploadSlideAudio(ttsRes.audioBuffer, jobId, String(idx), creds);
            return { audioBuffer: ttsRes.audioBuffer, durationMs: ttsRes.durationMs, shotUrl };
          })
        );

        for (const r of batchResults) {
          buffers.push(r.audioBuffer);
          perShotUrls.push(r.shotUrl);
          totalDurationMs += r.durationMs;
        }
      }

      const combinedBuffer = concatWavs(buffers);
      const url = await uploadSlideAudio(combinedBuffer, jobId, 'full', creds);
      return { url, perShotUrls, durationMs: totalDurationMs };
    });

    audioUrl = res.url;
    shotAudioUrls = res.perShotUrls;
    durationMs = res.durationMs;
    await step.run('save-narration', () =>
      db.updateJob(jobId, { narration_audio_url: audioUrl, shot_audio_urls: shotAudioUrls })
    );
  }

  const narrationDurationSec = durationMs > 0
    ? Math.ceil(durationMs / 1000)
    : estimatedDurationSec;

  // ── Task B: Generate Slide Images (AI History Shorts only — Vox Maps uses Esri + Wikimedia)
  const imageUrls = isVoxMaps
    ? []
    : await (async () => {
        const job = await step.run('check-images-resume', () => db.getJob(jobId));
        const existingUrls = job?.shot_image_urls || [];
        const urls: string[] = [...existingUrls];

        if (urls.length >= script.shots.length && urls.slice(0, script.shots.length).every(Boolean)) {
          return urls.slice(0, script.shots.length);
        }

        const CONCURRENCY_LIMIT = 4;

        for (let batchStart = 0; batchStart < script.shots.length; batchStart += CONCURRENCY_LIMIT) {
          const batchUrls = await step.run(`generate-images-batch-${batchStart}`, async () => {
            const creds = await getAccountCredentials(accountId);
            const batchEnd = Math.min(batchStart + CONCURRENCY_LIMIT, script.shots.length);
            const batch = script.shots.slice(batchStart, batchEnd);

            return Promise.all(
              batch.map(async (shot: Shot, offset: number) => {
                const globalIndex = batchStart + offset;
                if (urls[globalIndex]) return urls[globalIndex];
                const rawImageBuffer = await generateImage(shot.visual_prompt, slideWidth, slideHeight);
                return uploadSlideImage(rawImageBuffer, jobId, globalIndex, creds);
              })
            );
          });
          batchUrls.forEach((url: string, offset: number) => { urls[batchStart + offset] = url; });
          await step.run(`save-images-batch-${batchStart}`, () => db.updateJob(jobId, { shot_image_urls: urls }));
        }

        return urls;
      })();

  // ── Task D: Generate Thumbnail ─────────────────────────────────────────────
  await step.run('generate-thumbnail', async () => {
    const job = await db.getJob(jobId);
    if (job?.thumbnail_url) return job.thumbnail_url;

    const creds = await getAccountCredentials(accountId);
    const thumbText = script.hook_intro || script.title;
    const thumbBuffer = await generateThumbnail(thumbText, script.thumbnailPrompt, niche);

    const url = await uploadThumbnail(thumbBuffer, jobId, creds);
    await db.updateJob(jobId, { thumbnail_url: url });
    return url;
  });

  // ── Task C: Select Background Music (History Shorts only — Vox Maps synthesizes Rhodes/marimba)
  const musicUrl = isVoxMaps
    ? ''
    : await step.run('select-music', async () => {
        const job = await db.getJob(jobId);
        if (job?.music_url) return job.music_url;

        const creds = await getAccountCredentials(accountId);
        const duration = Math.min(narrationDurationSec, musicDurationLimit);
        const narrationText = script.shots.map((s: Shot) => s.spoken_text).join(' ');

        const { buffer } = await selectMusicTrack(
          script.title,
          niche,
          format_template as FormatTemplate,
          script.visual_world,
          narrationText,
          duration,
        );

        const url = await uploadMusicTrack(buffer, jobId, creds);
        await db.updateJob(jobId, { music_url: url });
        return url;
      });

  await step.run('update-assets-ready', async () => {
    await db.updateJob(jobId, { status: 'assets_ready' });
  });

  // ── Step 3: Render (single MODAL_RENDER_URL handles both Vox Maps & History Shorts)
  const videoUrl = await step.run('render-video', async () => {
    const job = await db.getJob(jobId);
    if (job?.video_url) return job.video_url;

    const renderEndpoints = getModalRenderUrls().filter(
      (u) => u && !u.includes('example-modal-url')
    );
    if (renderEndpoints.length === 0) {
      throw new Error('MODAL_RENDER_URL is not configured');
    }

    const isLocalDev = process.env.INNGEST_DEV === '1' || process.env.NODE_ENV === 'development';
    const timeoutDuration = isLocalDev ? 600_000 : 30_000;

    const baseUrl = process.env.NEXTAUTH_URL
      || (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : null)
      || (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : null)
      || 'http://localhost:3000';
    const callbackUrl = new URL('/api/webhooks/modal', baseUrl);
    callbackUrl.searchParams.set('accountId', accountId);
    callbackUrl.searchParams.set('skipPublish', String(skipPublish));

    const creds = await getAccountCredentials(accountId);

    const requestBody = isVoxMaps
      ? {
          jobId,
          accountId,
          engine: 'vox-maps',
          title: script.title,
          vox_blueprint: script.vox_blueprint,
          audio_url: audioUrl,
          shot_audio_urls: shotAudioUrls,
          callback_url: callbackUrl.toString(),
          sync: isLocalDev,
          cloudinary_credentials: {
            cloud_name: creds.cloudinaryCloudName,
            api_key: creds.cloudinaryApiKey,
            api_secret: creds.cloudinaryApiSecret,
          },
        }
      : {
          jobId,
          accountId,
          content_type: 'shorts',
          visual_world: script.visual_world,
          caption_style: getCaptionStyle(script.visual_world),
          tempo: 1.08,
          shots: script.shots.map((shot: Shot, i: number) => ({
            image_url: imageUrls[i],
            caption_text: shot.caption_text,
            spoken_text: shot.spoken_text,
            camera_move: shot.camera_move,
          })),
          audio_url: audioUrl,
          shot_audio_urls: shotAudioUrls,
          music_url: musicUrl,
          callback_url: callbackUrl.toString(),
          sync: isLocalDev,
          cloudinary_credentials: {
            cloud_name: creds.cloudinaryCloudName,
            api_key: creds.cloudinaryApiKey,
            api_secret: creds.cloudinaryApiSecret,
          },
        };

    // Prefer the primary updated Modal render endpoint first; fall back to secondary endpoints on failure
    const orderedEndpoints = renderEndpoints;

    let lastError: Error | null = null;
    for (let idx = 0; idx < orderedEndpoints.length; idx++) {
      const renderEndpoint = orderedEndpoints[idx];
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), timeoutDuration);

      try {
        const response = await fetch(renderEndpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(requestBody),
          signal: controller.signal,
        });
        clearTimeout(timeout);

        if (!response.ok) {
          const errorBody = await response.text().catch(() => '');
          const msg = `Modal returned HTTP ${response.status}: ${errorBody.slice(0, 200)}`;
          const isStaleEndpoint = response.status === 400 && errorBody.includes('Missing required fields');
          if ((isStaleEndpoint || response.status >= 500) && idx < orderedEndpoints.length - 1) {
            console.warn(`[Pipeline] Render endpoint ${idx + 1}/${orderedEndpoints.length} failed (${msg}), trying next endpoint...`);
            lastError = new Error(msg);
            continue;
          }
          if (response.status >= 400 && response.status < 500) throw new NonRetriableError(msg);
          throw new Error(msg);
        }

        const body = await response.json();
        if (body.error) throw new NonRetriableError(`Modal render failed: ${body.error}`);

        if (body.videoUrl || body.mp4Url) {
          const url = body.videoUrl || body.mp4Url;
          console.log(`[Pipeline] Modal returned video immediately: ${url}`);
          await db.updateJob(jobId, { video_url: url, status: 'assembled' });
          return url;
        }

        console.log(`[Pipeline] Modal queued ${isVoxMaps ? 'Vox Maps' : 'History Shorts'} render via endpoint ${idx + 1}, awaiting webhook`);
        return;
      } catch (e: any) {
        clearTimeout(timeout);
        if (e instanceof NonRetriableError) throw e;
        lastError = e instanceof Error ? e : new Error(String(e));
        if (idx < orderedEndpoints.length - 1) {
          console.warn(`[Pipeline] Render endpoint ${idx + 1}/${orderedEndpoints.length} error (${lastError.message}), trying next endpoint...`);
          continue;
        }
        throw lastError;
      }
    }

    if (lastError) throw lastError;
  });

  if (videoUrl && !skipPublish) {
    await step.sendEvent('trigger-publish', {
      name: 'slideshow/publish',
      data: { jobId, accountId },
    });
    console.log(`[Pipeline] Sync Modal render — triggered publish for job ${jobId}`);
  }
}

export const publishVideo = inngest.createFunction(
  {
    id: 'publish-video',
    retries: 1,
    timeouts: { finish: '30m' },
    triggers: [{ event: 'slideshow/publish' }],
    onFailure: async ({ error, event }) => {
      console.error(`[CRITICAL] Publish failed: ${error.message}`);
      const explicitJobId = (event as any)?.data?.event?.data?.jobId;
      const accountId = (event as any)?.data?.event?.data?.accountId;
      if (explicitJobId) {
        try {
          await db.updateJob(explicitJobId, { status: 'failed', error_message: `Publish failed: ${error.message}` });
          if (accountId) {
            const creds = await getAccountCredentials(accountId);
            await cleanupJobArtifacts(explicitJobId, creds);
          }
        } catch (dbErr: any) {
          console.error(`[CRITICAL] Failed to update job failure status or cleanup: ${dbErr.message}`);
        }
      }
    },
  },
  async ({ step, event }) => {
    const accountId: string = event.data.accountId;
    const jobId: string = event.data.jobId;

    const job = await db.getJob(jobId);
    if (!job) throw new NonRetriableError(`Job not found: ${jobId}`);
    if (job.status === 'published') {
      console.log(`[Pipeline] Job ${jobId} is already published, skipping.`);
      return;
    }
    if (job.status !== 'assembled' || !job.video_url) {
      throw new Error(`Job ${jobId} is not assembled yet or missing video_url. Current status: ${job.status}`);
    }

    await step.run('publish', async () => {
      const creds = await getAccountCredentials(accountId);

      let thumbBuffer: Buffer = Buffer.alloc(0);
      if (job.thumbnail_url) {
        for (let t = 0; t < 3; t++) {
          try {
            const thumbRes = await fetch(job.thumbnail_url);
            if (thumbRes.ok) {
              thumbBuffer = Buffer.from(await thumbRes.arrayBuffer());
              break;
            }
          } catch {}
          await new Promise(res => setTimeout(res, 1000));
        }
      }
      if (thumbBuffer.length === 0) {
        console.warn(`[Pipeline] Thumbnail fetch failed or empty for job ${jobId}. Proceeding with default video frame.`);
      }

      const script = typeof job.script === 'string' ? JSON.parse(job.script) : job.script;
      const labelAsSynthetic = script?.engine !== 'vox-maps';
      const result = await uploadToYouTube(job.video_url, thumbBuffer, script, creds, labelAsSynthetic);

      await query(
        `INSERT INTO slideshow_uploads (job_id, youtube_video_id, title, description, tags, variant)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [jobId, result.youtubeVideoId, result.title, result.description, JSON.stringify(script.tags), job.variant]
      );

      const topicRes = await query<{ id: number }>(
        'SELECT id FROM slideshow_topics WHERE topic = $1 AND account_id = $2',
        [job.topic, accountId]
      );
      if (topicRes.rows.length > 0) {
        const profile = NICHE_PROFILES[job.niche] ?? DEFAULT_NICHE_PROFILE;
        await recordPublishedVideo({
          topicId: topicRes.rows[0].id,
          youtubeId: result.youtubeVideoId,
          aestheticId: script?.visual_world || profile.aestheticId,
          format: job.format_template,
          qualityScore: 8,
        });
      }

      await db.updateJob(jobId, { status: 'published', youtube_video_id: result.youtubeVideoId });
      await cleanupJobArtifacts(jobId, creds);
    });
  },
);

// ─────────────────────────────────────────────────────────────────────────────
// PIPELINES & SCHEDULERS
// ─────────────────────────────────────────────────────────────────────────────

export const generateShort = inngest.createFunction(
  {
    id: 'generate-short',
    retries: 1,
    timeouts: { finish: '25m' },
    concurrency: { key: 'event.data.accountId', limit: 1 },
    triggers: [{ event: 'slideshow/trigger' }],
    onFailure: async ({ error, event }) => {
      console.error(`[CRITICAL] Pipeline failed: ${error.message}`);
      const accountId = (event as any)?.data?.event?.data?.accountId;
      const explicitJobId = (event as any)?.data?.event?.data?.jobId;
      try {
        let job;
        if (explicitJobId) {
          job = await db.getJob(explicitJobId);
        } else if (accountId) {
          const res = await query<{ id: string }>(
            `SELECT id FROM slideshow_jobs WHERE account_id = $1 AND content_type = 'shorts' AND status NOT IN ('published', 'failed') ORDER BY created_at DESC LIMIT 1`,
            [accountId]
          );
          job = res.rows[0] ? await db.getJob(res.rows[0].id) : null;
        }
        if (job?.id) {
          await db.updateJob(job.id, { status: 'failed', error_message: error.message });
          if (accountId) {
            const creds = await getAccountCredentials(accountId);
            await cleanupJobArtifacts(job.id, creds);
          }
        }
      } catch (dbErr: any) {
        console.error(`[CRITICAL] Failed to update job failure status or cleanup: ${dbErr.message}`);
      }
    },
  },
  async ({ step, event }) => {
    const accountId: string = event.data.accountId;
    const explicitJobId: string | undefined = event.data.jobId;
    const skipPublish: boolean = event.data.skipPublish === true;

    const generateScriptTask = async () => {
      const jobToResume = await step.run('check-resume', async () => {
        const job = explicitJobId ? await db.getJob(explicitJobId) : await db.getIncompleteJob(accountId);
        if (job && !explicitJobId) {
          const ageMs = Date.now() - new Date(job.created_at).getTime();
          const maxAgeMs = job.script ? 2 * 60 * 60 * 1000 : 45 * 60 * 1000;
          if (ageMs > maxAgeMs) {
            await db.updateJob(job.id, {
              status: 'failed',
              error_message: `Abandoned stale incomplete job (>${Math.round(maxAgeMs / 60_000)}m old)`,
            });
            return null;
          }
          if (!job.script) {
            console.log(`[Pipeline] Reusing active pending job ${job.id} (created ${(ageMs / 1000).toFixed(0)}s ago)`);
            return { id: job.id, reusePending: true };
          }
        }
        if (job && job.script) {
          return job;
        }
        return null;
      });

      if (jobToResume && !jobToResume.reusePending && jobToResume.script) {
        return {
          script: jobToResume.script,
          jobId: jobToResume.id,
          format_template: jobToResume.format_template,
          niche: jobToResume.niche,
          variant: jobToResume.variant ?? 'A',
          topic: jobToResume.topic,
        };
      }

      const niche = ACCOUNT_NICHE[accountId] ?? NICHES[Math.floor(Math.random() * NICHES.length)];
      const variant = Math.random() < 0.5 ? 'A' : 'B';

      const jobId: string = await step.run('create-job', async () => {
        if (explicitJobId) return explicitJobId;
        if (jobToResume?.reusePending && jobToResume.id) return jobToResume.id;
        return await db.createJob({
          account_id: accountId,
          topic: 'Generating Script...',
          niche,
          format_template: 'pending',
          script: null,
          status: 'pending',
          variant,
        });
      });

      const { script, topic, formatTemplate: chosenFormat } = await generateScript(step, niche, accountId);

      await step.run('update-job', () =>
        db.updateJob(jobId, { topic, format_template: chosenFormat, script, status: 'script_ready' })
      );

      return { script, jobId, format_template: chosenFormat, niche, variant, topic };
    };

    const scriptResult = await generateScriptTask();

    await executeAssetPipeline(
      step,
      accountId,
      scriptResult.jobId,
      scriptResult.script,
      scriptResult.format_template,
      scriptResult.niche,
      scriptResult.topic,
      skipPublish,
      scriptResult.variant,
    );
  },
);

export const channelScheduler = inngest.createFunction(
  {
    id: 'channel-scheduler',
    retries: 1,
    triggers: [
      { cron: '0 15 * * *' },
      { cron: '0 17 * * *' },
      { cron: '0 19 * * *' },
      { cron: '0 21 * * *' },
    ],
    onFailure: async ({ error }) => {
      console.error(`[CRITICAL] Channel scheduler failed: ${error.message}`);
    },
  },
  async ({ step }) => {
    const channels = await step.run('get-and-shuffle-channels', async () => {
      const result = await query<{ id: string }>("SELECT id FROM accounts WHERE status = 'active'");
      const activeChannels = result.rows.map(r => ({ account_id: r.id, niche: ACCOUNT_NICHE[r.id] }));
      for (let i = activeChannels.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [activeChannels[i], activeChannels[j]] = [activeChannels[j], activeChannels[i]];
      }
      return activeChannels;
    });

    if (channels.length === 0) return { accountsTriggered: 0, accountsSkipped: 0 };

    let triggeredAccountId: string | null = null;
    let skipped = 0;

    for (const channel of channels) {
      const isCoolingDown = await step.run(`check-throttle-${channel.account_id}`, async () => {
        const recent = await query<{ id: string }>(
          `SELECT id FROM slideshow_jobs WHERE account_id = $1 AND created_at > NOW() - INTERVAL '16 hours' LIMIT 1`,
          [channel.account_id]
        );
        return recent.rows.length > 0;
      });

      if (!isCoolingDown) {
        await step.sendEvent(`trigger-${channel.account_id}`, {
          name: 'slideshow/trigger',
          data: { accountId: channel.account_id },
        });
        triggeredAccountId = channel.account_id;
        break;
      } else {
        skipped++;
      }
    }
    return { accountsTriggered: triggeredAccountId ? 1 : 0, accountsSkipped: skipped };
  },
);

export const syncAnalyticsCron = inngest.createFunction(
  {
    id: 'sync-analytics',
    retries: 2,
    triggers: [{ cron: '0 5 * * *' }],
    onFailure: async ({ error }) => {
      console.error(`[CRITICAL] Analytics sync failed: ${error.message}`);
    },
  },
  async () => {
    await syncAnalytics();
  },
);
