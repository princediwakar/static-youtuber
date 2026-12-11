// Path: lib/musicSelector.ts
import fs from 'fs';
import path from 'path';
import { getAceStepBgmUrl, ACE_STEP_API_KEY } from './constants';
import type { FormatTemplate } from './constants';

const FETCH_TIMEOUT_MS = 8 * 60 * 1000;

const NICHE_MUSIC_PROMPTS: Record<string, Partial<Record<FormatTemplate, string[]>>> = {
  'Vox Map Explainers': {
    VOX_EXPLAINER: [
      'warm editorial documentary underscore, Rhodes electric piano minor 9th chords, subtle marimba pulse, gentle brush percussion, restrained journalistic mood, no vocals, 102bpm',
    ],
  },
  'History Shorts: Scandals & Cons': {
    HISTORY_STORY: [
      'quiet cinematic documentary instrumental bed, muted piano, soft pizzicato strings, restrained intrigue, subtle tension, sits quietly under speech, no vocals, no loud drops, 86bpm',
    ],
  },
  'History Shorts: Impossible Survival': {
    HISTORY_STORY: [
      'quiet cinematic documentary instrumental bed, warm acoustic strings, soft felt piano, subtle atmospheric pulse, hopeful restraint, sits quietly under speech, no vocals, 84bpm',
    ],
  },
  'History Shorts: Secret Operations': {
    HISTORY_STORY: [
      'quiet espionage documentary instrumental bed, muted analog pulse, soft low strings, subtle ticking texture, restrained tension, sits quietly under speech, no vocals, 90bpm',
    ],
  },
  'History Shorts: Medical Oddities': {
    HISTORY_STORY: [
      'quiet historical documentary instrumental bed, soft chamber strings, subtle felt piano, curious understated tension, sits quietly under speech, no vocals, 82bpm',
    ],
  },
  'The Case File': {
    HISTORY_STORY: [
      'quiet cinematic documentary instrumental bed, muted felt piano, soft strings, subtle tension, sits quietly under speech, no vocals, 86bpm',
    ],
  },
};

const GENERIC_PROMPTS: string[] = [
  'quiet cinematic documentary instrumental bed, soft felt piano and muted strings, subtle rhythm, sits quietly under speech, no vocals, 85bpm',
  'warm editorial instrumental underscore, gentle Rhodes chords, subtle pulse, restrained documentary mood, no vocals, 92bpm',
];

function pickMusicPrompt(niche: string, formatTemplate: FormatTemplate, title: string, visualWorld: string, narrationText: string): string {
  const nicheMap = NICHE_MUSIC_PROMPTS[niche];
  const prompts = nicheMap?.[formatTemplate] ?? Object.values(nicheMap ?? {})[0] ?? GENERIC_PROMPTS;
  const base = prompts[Math.floor(Math.random() * prompts.length)];
  const narrationSnippet = narrationText.split(/\s+/).slice(0, 18).join(' ');
  const fullPrompt = `${base} — underscore for: ${title}, visual world: ${visualWorld}, mood: ${narrationSnippet}`;
  return fullPrompt.length > 950 ? fullPrompt.slice(0, 950) + '...' : fullPrompt;
}

async function generateWithAceStep(prompt: string, duration: number): Promise<Buffer> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

  try {
    const aceStepBgmUrl = getAceStepBgmUrl();
    const response = await fetch(aceStepBgmUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(ACE_STEP_API_KEY && { Authorization: `Bearer ${ACE_STEP_API_KEY}` }),
      },
      body: JSON.stringify({ prompt, duration, format: 'mp3' }),
      signal: controller.signal,
    });

    if (!response.ok) {
      const body = await response.text().catch(() => '');
      throw new Error(`ACE-Step responded ${response.status}: ${body.slice(0, 400)}`);
    }

    const arrayBuffer = await response.arrayBuffer();
    if (arrayBuffer.byteLength < 100) {
      throw new Error(`ACE-Step returned suspiciously small audio (${arrayBuffer.byteLength} bytes)`);
    }

    return Buffer.from(arrayBuffer);
  } catch (err: unknown) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw new Error(`ACE-Step request timed out after ${FETCH_TIMEOUT_MS / 1000}s`);
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

function getFallbackMusic(formatTemplate: FormatTemplate): Buffer {
  const assetsDir = path.join(process.cwd(), 'assets', 'music');
  let filename = 'ambient-01.mp3';
  if (formatTemplate === 'RAPID_FIRE') {
    filename = 'tension-01.mp3';
  } else if (formatTemplate === 'VOX_EXPLAINER' || formatTemplate === 'THE_LIST') {
    filename = 'focus-01.mp3';
  }
  const fullPath = path.join(assetsDir, filename);
  if (fs.existsSync(fullPath)) {
    console.log(`[MusicSelector] Loaded bundled fallback BGM: ${filename}`);
    return fs.readFileSync(fullPath);
  }
  const files = fs.readdirSync(assetsDir).filter(f => f.endsWith('.mp3'));
  if (files.length > 0) {
    return fs.readFileSync(path.join(assetsDir, files[0]));
  }
  throw new Error('[MusicSelector] No BGM audio available');
}

export async function selectMusicTrack(
  scriptTitle: string,
  niche: string,
  formatTemplate: FormatTemplate,
  visualWorld: string,
  narrationText: string,
  durationSeconds: number,
): Promise<{ buffer: Buffer; filename: string; title: string }> {
  const aceStepBgmUrl = getAceStepBgmUrl();
  const prompt = pickMusicPrompt(niche, formatTemplate, scriptTitle, visualWorld, narrationText);
  // Allow up to 110s for 75-105s AI History Shorts (ACE-Step supports up to 300s)
  const duration = Math.max(30, Math.min(durationSeconds, 300));

  if (aceStepBgmUrl && !aceStepBgmUrl.includes('example-modal-url')) {
    try {
      console.log(`[MusicSelector] ${niche}/${formatTemplate} → ${duration}s ACE-Step BGM: "${prompt.slice(0, 100)}..."`);
      const buffer = await generateWithAceStep(prompt, duration);
      return { buffer, filename: 'acestep-bgm.mp3', title: scriptTitle };
    } catch (err: any) {
      console.warn(`[MusicSelector] ACE-Step generation failed (${err.message}). Falling back to bundled CC-BY track.`);
    }
  } else {
    console.warn(`[MusicSelector] ACE_STEP_BGM_URL not configured. Using bundled CC-BY track.`);
  }

  const fallbackBuffer = getFallbackMusic(formatTemplate);
  return { buffer: fallbackBuffer, filename: 'fallback-bgm.mp3', title: scriptTitle };
}
