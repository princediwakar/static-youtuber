// Path: lib/constants.ts
import path from 'path';
import type { ContentEngine, FormatTemplate as TypeFormatTemplate } from './types';

export function getModalUrls(baseEnvVarName: string, fallback: string = ''): string[] {
  const urls: string[] = [];

  if (process.env[baseEnvVarName]) {
    urls.push(process.env[baseEnvVarName] as string);
  }

  let i = 2;
  while (process.env[`${baseEnvVarName}_${i}`]) {
    urls.push(process.env[`${baseEnvVarName}_${i}`] as string);
    i++;
  }

  if (fallback && !urls.includes(fallback)) {
    urls.push(fallback);
  }

  return urls;
}

export function getModalUrl(baseEnvVarName: string, fallback: string = ''): string {
  const urls = getModalUrls(baseEnvVarName);

  if (urls.length === 0) {
    return fallback;
  }

  const randomIndex = Math.floor(Math.random() * urls.length);
  return urls[randomIndex];
}

export const ACCOUNT_ID = process.env.ACCOUNT_ID || 'canvas_center';

export const NICHES = [
  'Vox Map Explainers',
  'History Shorts: Scandals & Cons',
  'History Shorts: Impossible Survival',
  'History Shorts: Secret Operations',
  'History Shorts: Medical Oddities',
] as const;

export const ACCOUNT_NICHE: Record<string, string> = {
  canvas_center: 'Vox Map Explainers',
  canvas_area: 'History Shorts: Scandals & Cons',
  canvas_base: 'History Shorts: Impossible Survival',
  canvas_station: 'History Shorts: Secret Operations',
  clinic_playbook: 'History Shorts: Medical Oddities',
  // Fallbacks for DB migration mismatch
  CanvasCenter: 'Vox Map Explainers',
  CanvasSquare: 'History Shorts: Scandals & Cons',
  CanvasBase: 'History Shorts: Impossible Survival',
  CanvasStation: 'History Shorts: Secret Operations',
};

export const CHANNEL_ENGINE: Record<string, ContentEngine> = {
  canvas_center: 'vox-maps',
  canvas_area: 'history-shorts',
  canvas_base: 'history-shorts',
  canvas_station: 'history-shorts',
  clinic_playbook: 'history-shorts',
};

export function getChannelEngine(accountId: string): ContentEngine {
  return CHANNEL_ENGINE[accountId] ?? 'history-shorts';
}

// Immutable YouTube channel IDs — handles can be renamed, these never change
export const ACCOUNT_YOUTUBE_CHANNEL_ID: Record<string, string> = {
  canvas_center: 'UCYJQqqRf4tMxc7ra5FF08eQ',
  canvas_area: 'UCzKvcGH7IyS684PQ4aCw2PQ',
  canvas_base: 'UC6gH91v6aGmQFdNwMFC5RwQ',
  canvas_station: 'UCnBL50AkM_6BmvrNlS1rxVw',
  clinic_playbook: 'UC29YBI6AEHANR5sad6P2sww',
};

// ─── Format templates ───────────────────────────────────────────────────────────
export const FORMAT_TEMPLATES = [
  'HISTORY_STORY',
  'VOX_EXPLAINER',
  'RAPID_FIRE',
  'SLOW_BURN',
  'THE_LIST',
  'DEEP_DIVE',
] as const;
export type FormatTemplate = TypeFormatTemplate;

export const FORMAT_TEMPLATE_WEIGHTS: Record<string, Record<FormatTemplate, number>> = {
  'Vox Map Explainers':                { VOX_EXPLAINER: 1.0, HISTORY_STORY: 0.0, RAPID_FIRE: 0.0, SLOW_BURN: 0.0, THE_LIST: 0.0, DEEP_DIVE: 0.0 },
  'History Shorts: Scandals & Cons':   { HISTORY_STORY: 1.0, VOX_EXPLAINER: 0.0, RAPID_FIRE: 0.0, SLOW_BURN: 0.0, THE_LIST: 0.0, DEEP_DIVE: 0.0 },
  'History Shorts: Impossible Survival': { HISTORY_STORY: 1.0, VOX_EXPLAINER: 0.0, RAPID_FIRE: 0.0, SLOW_BURN: 0.0, THE_LIST: 0.0, DEEP_DIVE: 0.0 },
  'History Shorts: Secret Operations': { HISTORY_STORY: 1.0, VOX_EXPLAINER: 0.0, RAPID_FIRE: 0.0, SLOW_BURN: 0.0, THE_LIST: 0.0, DEEP_DIVE: 0.0 },
  'History Shorts: Medical Oddities':  { HISTORY_STORY: 1.0, VOX_EXPLAINER: 0.0, RAPID_FIRE: 0.0, SLOW_BURN: 0.0, THE_LIST: 0.0, DEEP_DIVE: 0.0 },
  'The Case File':                     { HISTORY_STORY: 1.0, VOX_EXPLAINER: 0.0, RAPID_FIRE: 0.0, SLOW_BURN: 0.0, THE_LIST: 0.0, DEEP_DIVE: 0.0 },
};

export const TEMPLATE_SHOT_COUNTS: Record<FormatTemplate, { min: number; max: number }> = {
  HISTORY_STORY: { min: 26, max: 32 }, // 75-95s @ ~2.5s/shot (ai-history-shorts)
  VOX_EXPLAINER: { min: 6, max: 8 },   // 30-40s @ 5-8 map/archival beats (finn-vox-maps)
  RAPID_FIRE:    { min: 14, max: 20 },
  SLOW_BURN:     { min: 14, max: 20 },
  THE_LIST:      { min: 10, max: 16 },
  DEEP_DIVE:     { min: 30, max: 60 }, // long-form only
};

// LLM config (Modal vLLM endpoint)
export const getModalLlmUrl = () => getModalUrl('MODAL_LLM_URL', 'https://princediwakar25--llm-server-fastapi-app.modal.run');

// FLUX.1 [schnell] — fast + cheap.
export const CF_AI_IMAGE_MODEL = process.env.CF_AI_IMAGE_MODEL || '@cf/black-forest-labs/flux-1-schnell';
export const CF_AI_IMAGE_STEPS = Number(process.env.CF_AI_IMAGE_STEPS) || 8; // hard cap for flux-1-schnell

// Optional upgrade path: FLUX.2 [dev] (@cf/black-forest-labs/flux-2-dev)
export const CF_AI_IMAGE_STEPS_FLUX2 = Number(process.env.CF_AI_IMAGE_STEPS_FLUX2) || 20;
export const CF_AI_IMAGE_GUIDANCE_FLUX2 = Number(process.env.CF_AI_IMAGE_GUIDANCE_FLUX2) || 4;

export const CF_AI_SLIDE_WIDTH = 768;
export const CF_AI_SLIDE_HEIGHT = 1344;

// F5-TTS Modal endpoint (voice cloning)
export const getF5TtsUrl = () => getModalUrl('F5_TTS_URL', 'https://princediwakar25--f5-tts-f5ttsmodel-generate-speech.modal.run');
export const F5_TTS_API_KEY = process.env.F5_TTS_API_KEY || '';

// ACE-Step BGM Modal endpoint (instrumental music generation)
export const getAceStepBgmUrl = () => getModalUrl('ACE_STEP_BGM_URL', 'https://princediwakar25--bgm-generator-bgmgenerator-generate-bgm.modal.run');
export const ACE_STEP_API_KEY = process.env.ACE_STEP_API_KEY || '';
export const getAceStepWarmupUrl = () => {
  const explicitUrl = getModalUrl('ACE_STEP_WARMUP_URL');
  if (explicitUrl) return explicitUrl;
  const bgmUrl = getAceStepBgmUrl();
  return bgmUrl ? bgmUrl.replace('-generate-bgm', '-warmup') : '';
};

// ─── Music ─────────────────────────────────────────────────────────────────────
export const MUSIC_DIR = path.join(process.cwd(), 'assets', 'music');

export const FORMATS = FORMAT_TEMPLATES; // alias for backward compatibility

export const getModalRenderUrl = () =>
  getModalUrl('MODAL_RENDER_URL', 'https://princediwakar25--slideshow-render-trigger-render.modal.run');

export const getModalRenderUrls = () =>
  getModalUrls('MODAL_RENDER_URL', 'https://princediwakar25--slideshow-render-trigger-render.modal.run');

export const FFMPEG_CRF = '23';
export const FFMPEG_PRESET = 'medium';
export const FFMPEG_AUDIO_BITRATE = '128k';
export const VIDEO_WIDTH = 1080;
export const VIDEO_HEIGHT = 1920;
export const VIDEO_FPS = 30;

export const ZOOMPAN_ZOOM_IN_START = 1.0;
export const ZOOMPAN_ZOOM_IN_END = 1.12;
export const ZOOMPAN_ZOOM_OUT_START = 1.12;
export const ZOOMPAN_ZOOM_OUT_END = 1.0;
export const ZOOMPAN_SPEED = 0.0006;

export const MUSIC_VOLUME = 0.35;

// ─── Caption rendering ────────────────────────────────────────────────────────
export const CAPTION_MAX_CHARS_PER_LINE = 32;
export const CAPTION_MAX_CHARS = 150;

export const FONT_PATH = path.join(process.cwd(), 'assets', 'fonts', 'Montserrat-Bold.ttf');

export const THUMBNAIL_WIDTH = 1280;
export const THUMBNAIL_HEIGHT = 720;
export const CLOUDINARY_FOLDER = 'ai-slideshow';
export const CLOUDINARY_EXPIRE_DAYS = 7;

export type CaptionStyle = {
  fontFamily: string;
  fontFile: string;
  textColor: string;
  strokeColor: string;
  accentColor: string;
  maxCharsPerLine: number;
  maxChars: number;
  // ai-history-shorts exact caption spec fields
  wordsPerCard?: number;
  fontSize?: number;
  marginV?: number;
  outlineWidth?: number;
  revealMode?: 'whole_card' | 'shot';
  caseMode?: 'sentence' | 'upper';
};

export const CAPTION_STYLES: Record<string, CaptionStyle> = {
  // Exact spec from .agents/skills/ai-history-shorts/prompts/caption_spec.md:
  // 2-word centered whole-card captions, mustard yellow #F4C430, black stroke #111111 width 6,
  // heavy geometric sans-serif size 76, ~80% down (MarginV 320 on 1920px ≈ top: 1490).
  'history-painted-2d': {
    fontFamily: 'Montserrat',
    fontFile: 'Montserrat-Bold.ttf',
    textColor: '#F4C430',
    strokeColor: '#111111',
    accentColor: '#F4C430',
    maxCharsPerLine: 26,
    maxChars: 90,
    wordsPerCard: 2,
    fontSize: 76,
    marginV: 320,
    outlineWidth: 6,
    revealMode: 'whole_card',
    caseMode: 'sentence',
  },
  // Vox Maps renders kinetic typography directly inside WebGL/HTML; ASS fallback if needed:
  'vox-maps': {
    fontFamily: 'Inter',
    fontFile: 'Inter-Bold.ttf',
    textColor: '#F9F6F0',
    strokeColor: '#161B24',
    accentColor: '#F5D142',
    maxCharsPerLine: 30,
    maxChars: 110,
    wordsPerCard: 2,
    fontSize: 72,
    marginV: 320,
    outlineWidth: 5,
    revealMode: 'whole_card',
    caseMode: 'sentence',
  },
  'history-cinematic': {
    fontFamily: 'Cinzel Black',
    fontFile: 'Cinzel-Black.ttf',
    textColor: '#F4C430',
    strokeColor: '#111111',
    accentColor: '#F4C430',
    maxCharsPerLine: 28,
    maxChars: 90,
    wordsPerCard: 2,
    fontSize: 76,
    marginV: 320,
    outlineWidth: 6,
    revealMode: 'whole_card',
    caseMode: 'sentence',
  },
  'learn-technical': {
    fontFamily: 'Big Shoulders Stencil Display',
    fontFile: 'BigShouldersStencilDisplay-Bold.ttf',
    textColor: '#FFFFFF',
    strokeColor: '#000000',
    accentColor: '#FFC000',
    maxCharsPerLine: 42,
    maxChars: 120,
  },
  'industrial-wealth': {
    fontFamily: 'Anton',
    fontFile: 'Anton-Regular.ttf',
    textColor: '#FFC000',
    strokeColor: '#000000',
    accentColor: '#FFFFFF',
    maxCharsPerLine: 42,
    maxChars: 120,
  },
  'raw-rebuild': {
    fontFamily: 'Inter',
    fontFile: 'Inter-Bold.ttf',
    textColor: '#FFFFFF',
    strokeColor: '#000000',
    accentColor: '#4A90E2',
    maxCharsPerLine: 38,
    maxChars: 95,
  },
  'clinical-architectural': {
    fontFamily: 'Space Grotesk',
    fontFile: 'SpaceGrotesk-Bold.ttf',
    textColor: '#FFFFFF',
    strokeColor: '#000000',
    accentColor: '#00D15E',
    maxCharsPerLine: 34,
    maxChars: 85,
  },
};

export function getCaptionStyle(aestheticId: string): CaptionStyle {
  return CAPTION_STYLES[aestheticId] ?? CAPTION_STYLES['history-painted-2d'];
}

// ─── Content types ────────────────────────────────────────────────────────────
export const CONTENT_TYPES = { SHORTS: 'shorts', LONG: 'long' } as const;
export type ContentType = typeof CONTENT_TYPES[keyof typeof CONTENT_TYPES];

// ─── Long-form video + image dimensions ──────────────────────────────────────
export const LONG_VIDEO_WIDTH = 1920;
export const LONG_VIDEO_HEIGHT = 1080;
export const LONG_CF_AI_SLIDE_WIDTH = 1344;
export const LONG_CF_AI_SLIDE_HEIGHT = 768;
export const LONG_THUMBNAIL_WIDTH = 1920;
export const LONG_THUMBNAIL_HEIGHT = 1080;

export const LONG_FORM_CAPTION_STYLES: Record<string, CaptionStyle & { maxWords: number }> = {
  'history-painted-2d':     { ...CAPTION_STYLES['history-painted-2d'],     maxCharsPerLine: 48, maxChars: 140, maxWords: 20 },
  'vox-maps':               { ...CAPTION_STYLES['vox-maps'],               maxCharsPerLine: 52, maxChars: 160, maxWords: 20 },
  'history-cinematic':      { ...CAPTION_STYLES['history-cinematic'],      maxCharsPerLine: 48, maxChars: 120, maxWords: 20 },
  'learn-technical':        { ...CAPTION_STYLES['learn-technical'],        maxCharsPerLine: 80, maxChars: 200, maxWords: 20 },
  'industrial-wealth':      { ...CAPTION_STYLES['industrial-wealth'],      maxCharsPerLine: 60, maxChars: 150, maxWords: 20 },
  'raw-rebuild':            { ...CAPTION_STYLES['raw-rebuild'],            maxCharsPerLine: 70, maxChars: 175, maxWords: 20 },
  'clinical-architectural': { ...CAPTION_STYLES['clinical-architectural'], maxCharsPerLine: 65, maxChars: 160, maxWords: 20 },
};

export function getLongFormCaptionStyle(aestheticId: string): CaptionStyle & { maxWords: number } {
  return LONG_FORM_CAPTION_STYLES[aestheticId] ?? {
    ...getCaptionStyle(aestheticId),
    maxCharsPerLine: 55,
    maxChars: 150,
    maxWords: 20,
  };
}

export const LONG_FORM_PUBLISH_HOUR_UTC = 11;

// ─── Niche profiles ───────────────────────────────────────────────────────────
export type NicheProfile = {
  aestheticId: string;
  engine: ContentEngine;
  toneInstruction: string;
  minQualityScore: number;
  preferredVoice?: string;
};

const HISTORY_SHORTS_TONE_BASE = `You are a calm, authoritative documentary storyteller writing for a 75-95 second painted 2D history Short.

MANDATORY RULES:
1. PRESENT TENSE throughout — put the viewer right inside the scene as it happens.
2. SHORT PUNCHY SENTENCES averaging 7 to 9 words. Never write bloated multi-clause academic prose.
3. SECOND-0 DROP-IN: Open mid-scene on the single most impossible visual moment. Zero intro, zero "Have you ever wondered", zero "In history".
4. JUMP BACK & BUILD: Immediately jump back to where it started, then escalate chronologically.
5. SECOND-15 CURIOSITY BEAT: Place a sharp question or reveal pivot around words 35-50 to pull viewers into the middle act.
6. HOLD THE HERO'S NAME: Introduce the person or animal's name roughly a third of the way in (words 65-85).
7. FACT-CHECK STRICTLY: Use only facts backed by the research context. Prefix any debated or legendary claim with "They say".
8. HARD-STOP ENDING: Close on one sharp line of irony, modern tie-in, or moral. No outro, no CTA, no "follow for more".`;

export const NICHE_PROFILES: Record<string, NicheProfile> = {
  'Vox Map Explainers': {
    aestheticId: 'vox-maps',
    engine: 'vox-maps',
    minQualityScore: 6,
    preferredVoice: 'aaron-american-male',
    toneInstruction: `Calm, curious, journalistic Vox / Johnny Harris documentary tone. Zero YouTube hype, zero exclamation marks, zero clickbait yelling. Every sentence pairs a concrete geographic location with a staggering real-world number or strategic chokepoint.`,
  },
  'History Shorts: Scandals & Cons': {
    aestheticId: 'history-painted-2d',
    engine: 'history-shorts',
    minQualityScore: 6,
    preferredVoice: 'jon-british-male',
    toneInstruction: `${HISTORY_SHORTS_TONE_BASE}\nNiche focus: Audacious historical cons, forged documents, impossible heists, and forgotten financial frauds where one person outsmarted empires or markets.`,
  },
  'History Shorts: Impossible Survival': {
    aestheticId: 'history-painted-2d',
    engine: 'history-shorts',
    minQualityScore: 6,
    preferredVoice: 'jon-british-male',
    toneInstruction: `${HISTORY_SHORTS_TONE_BASE}\nNiche focus: True wartime animal/human heroes, impossible wilderness escapes, and against-all-odds survival stories.`,
  },
  'History Shorts: Secret Operations': {
    aestheticId: 'history-painted-2d',
    engine: 'history-shorts',
    minQualityScore: 6,
    preferredVoice: 'jon-british-male',
    toneInstruction: `${HISTORY_SHORTS_TONE_BASE}\nNiche focus: Forgotten Cold War espionage, bizarre secret inventions, wartime deceptions, and covert missions that almost nobody knows.`,
  },
  'History Shorts: Medical Oddities': {
    aestheticId: 'history-painted-2d',
    engine: 'history-shorts',
    minQualityScore: 6,
    preferredVoice: 'jon-british-male',
    toneInstruction: `${HISTORY_SHORTS_TONE_BASE}\nNiche focus: True historical medical miracles, impossible surgeries, strange epidemics, and forgotten breakthroughs (keep visuals strictly PG-13, zero blood or gore).`,
  },
  // Legacy alias fallback
  'The Case File': {
    aestheticId: 'history-painted-2d',
    engine: 'history-shorts',
    minQualityScore: 6,
    preferredVoice: 'jon-british-male',
    toneInstruction: HISTORY_SHORTS_TONE_BASE,
  },
};

export const LONG_NICHE_PROFILES: Record<string, NicheProfile> = {
  'Vox Map Explainers': {
    aestheticId: 'vox-maps',
    engine: 'vox-maps',
    minQualityScore: 6,
    preferredVoice: 'aaron-american-male',
    toneInstruction: `Write a deeply researched, calm, journalistic Vox-style geopolitical map documentary. Connect physical geography (straits, canals, mountain passes, subsea cables, mineral basins) to modern supply chains and economic leverage.`,
  },
  'History Shorts: Scandals & Cons': {
    aestheticId: 'history-painted-2d',
    engine: 'history-shorts',
    minQualityScore: 6,
    preferredVoice: 'jon-british-male',
    toneInstruction: `Write a deeply researched true-history documentary about an obscure heist, forgery, or financial deception. Present tense or crisp narrative, anchored in verified primary facts.`,
  },
  'History Shorts: Impossible Survival': {
    aestheticId: 'history-painted-2d',
    engine: 'history-shorts',
    minQualityScore: 6,
    preferredVoice: 'jon-british-male',
    toneInstruction: `Write a deeply researched true-history survival documentary anchored in exact dates, temperatures, distances, and decisions.`,
  },
  'History Shorts: Secret Operations': {
    aestheticId: 'history-painted-2d',
    engine: 'history-shorts',
    minQualityScore: 6,
    preferredVoice: 'jon-british-male',
    toneInstruction: `Write a deeply researched true-history espionage/covert operation documentary anchored in declassified timelines and primary sources.`,
  },
  'History Shorts: Medical Oddities': {
    aestheticId: 'history-painted-2d',
    engine: 'history-shorts',
    minQualityScore: 6,
    preferredVoice: 'jon-british-male',
    toneInstruction: `Write a deeply researched medical history documentary with strict PG-13 visual restraint (no blood/gore).`,
  },
  'The Case File': {
    aestheticId: 'history-painted-2d',
    engine: 'history-shorts',
    minQualityScore: 6,
    preferredVoice: 'jon-british-male',
    toneInstruction: `Write a deeply researched true-history documentary from verified archival sources.`,
  },
};

export const DEFAULT_NICHE_PROFILE: NicheProfile = NICHE_PROFILES['History Shorts: Impossible Survival'];

export type Aesthetic = {
  id: string;
  instruction: string;
  imagePrefix: string;
  thumbnailPrefix: string;
};

// Exact style line from .agents/skills/ai-history-shorts/prompts/style_line.md
export const HISTORY_PAINTED_STYLE_BASE =
  'hand-painted 2D animated history short. Style: bold graphic cel-shaded cartoon, thick dark ink outlines, flat bold colour shapes with soft painterly texture, chunky exaggerated proportions, big expressive eyes, rosy pink human skin with red cheeks, warm oranges and pinks against deep indigo-blue shadows, cinematic lighting with long shadows, painted background with soft depth.';

export const AESTHETICS: Record<string, Aesthetic> = {
  'history-painted-2d': {
    id: 'history-painted-2d',
    instruction:
      'Bold graphic cel-shaded painted 2D animation: thick dark ink outlines, flat bold colour shapes with soft painterly texture, chunky exaggerated proportions, big expressive eyes, rosy pink human skin with red cheeks, warm oranges and pinks against deep indigo-blue shadows, cinematic lighting with long shadows, painted background with soft depth. Keep recurring characters consistent across all shots. Never include blood, gore, or text.',
    imagePrefix: `${HISTORY_PAINTED_STYLE_BASE} `,
    thumbnailPrefix: `${HISTORY_PAINTED_STYLE_BASE} Dramatic wide 9:16/16:9 composition of the single most impossible visual moment from the story, bold silhouette and expressive eyes, warm oranges against deep indigo shadows. No text, no letters, no captions, no watermark. `,
  },
  'vox-maps': {
    id: 'vox-maps',
    instruction:
      'Broadcast Vox / Johnny Harris documentary map aesthetic: 3D tilted Esri satellite terrain with shallow depth-of-field, printed-atlas ivory paper cartography with shaded mountain relief, framed Wikimedia archival photos, and clean Helvetica Neue editorial highlights.',
    imagePrefix:
      'Editorial documentary cartography illustration, muted gouache printed atlas style, warm ivory paper and slate blue tones, shaded mountain relief, crisp ink coastlines. No text, no letters, no captions, no watermark. ',
    thumbnailPrefix:
      'Editorial Vox documentary map visual, tilted high-resolution satellite terrain with warm amber border highlight and subtle crimson atmospheric vignette, clean asymmetrical negative space. No text, no letters, no captions, no watermark. ',
  },
  'history-cinematic': {
    id: 'history-cinematic',
    instruction: 'Bold graphic cel-shaded painted 2D history illustration with thick dark ink outlines and warm-orange vs deep-indigo lighting.',
    imagePrefix: `${HISTORY_PAINTED_STYLE_BASE} `,
    thumbnailPrefix: `${HISTORY_PAINTED_STYLE_BASE} No text, no letters, no watermark. `,
  },
  'learn-technical': {
    id: 'learn-technical',
    instruction: 'Clean industrial schematic and editorial illustration.',
    imagePrefix: 'Industrial technical illustration, clean ink outlines, muted paper texture. No text, letters, or numbers. ',
    thumbnailPrefix: 'Industrial technical illustration, high-contrast clean composition, large negative space. No text. ',
  },
  'industrial-wealth': {
    id: 'industrial-wealth',
    instruction: 'Raw industrial photography and bold editorial framing.',
    imagePrefix: 'Raw industrial 35mm photography, high contrast, heavy metal texture. No text. ',
    thumbnailPrefix: 'Stark industrial macro photography, high contrast, negative space. No text. ',
  },
  'raw-rebuild': {
    id: 'raw-rebuild',
    instruction: 'Minimalist architectural natural light photography.',
    imagePrefix: 'Clean 35mm architectural photography, harsh sunlight, concrete and wood. No text. ',
    thumbnailPrefix: 'Clean architectural photography, strong shadows, negative space. No text. ',
  },
  'clinical-architectural': {
    id: 'clinical-architectural',
    instruction: 'Pristine clinical architectural framing.',
    imagePrefix: 'Clean clinical architectural photography, cool brushed steel and glass. No text. ',
    thumbnailPrefix: 'Sleek clinical photography, cool tones, high contrast. No text. ',
  },
};

export const QUALITY_GATE_MAX_RETRIES = 4;
