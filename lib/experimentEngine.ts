// lib/experimentEngine.ts
/**
 * Autonomous Experiment Engine
 *
 * Aligns generation parameters strictly to the two production engines:
 *   1. 'history-shorts' (ai-history-shorts): 75-95s, 220-250 words, 26-32 shots,
 *      second-0 mid-action drop-in, second-15 curiosity beat, hero unnamed in title.
 *   2. 'vox-maps' (finn-vox-maps): 30-40s, 65-95 words, 6-8 WebGL/atlas/archival cuts,
 *      calm journalistic Vox tone, zero hype.
 */

import { FormatTemplate, getChannelEngine } from './constants';

export type DurationBracket = 'history_90' | 'vox_35' | 'snappy_25' | 'balanced_35' | 'standard_45';
export type HookStyle = 'second_0_impossible' | 'vox_chokepoint' | 'curiosity_gap' | 'heist_scandal' | 'paradox_anomaly';
export type PacingMode = 'history_painted' | 'vox_journalistic' | 'rapid' | 'storyteller';
export type TitleFormula = 'unnamed_hero_emoji' | 'vox_headline';

export interface ExperimentConfig {
  id: string;
  engine: 'history-shorts' | 'vox-maps';
  durationBracket: DurationBracket;
  targetSeconds: number;
  wordCountRange: { min: number; max: number };
  shotCountRange: { min: number; max: number };
  hookStyle: HookStyle;
  pacingMode: PacingMode;
  titleFormula: TitleFormula;
  formatTemplate: FormatTemplate;
  hypothesis: string;
}

export interface ChannelPerformanceMetric {
  videoId: string;
  title: string;
  views: number;
  lengthSeconds?: number;
  uploadDate?: string;
  durationBracket?: DurationBracket;
  hookStyle?: HookStyle;
}

export const DURATION_SPECS: Record<DurationBracket, {
  targetSeconds: number;
  wordCountRange: { min: number; max: number };
  shotCountRange: { min: number; max: number };
  description: string;
}> = {
  history_90: {
    targetSeconds: 82,
    wordCountRange: { min: 215, max: 250 },
    shotCountRange: { min: 26, max: 32 },
    description: 'ai-history-shorts native 75-95s painted 2D story: 220-250 words @ 160 WPM, 26-32 rapid cuts (1.5-3s each).',
  },
  vox_35: {
    targetSeconds: 34,
    wordCountRange: { min: 65, max: 95 },
    shotCountRange: { min: 6, max: 8 },
    description: 'finn-vox-maps native 30-40s documentary map explainer: 65-95 words @ 155 WPM across 6-8 dynamic WebGL/photo cuts.',
  },
  snappy_25: {
    targetSeconds: 26,
    wordCountRange: { min: 65, max: 88 },
    shotCountRange: { min: 7, max: 10 },
    description: 'Legacy snappy 25s Short.',
  },
  balanced_35: {
    targetSeconds: 35,
    wordCountRange: { min: 90, max: 115 },
    shotCountRange: { min: 9, max: 13 },
    description: 'Legacy 35s Short.',
  },
  standard_45: {
    targetSeconds: 45,
    wordCountRange: { min: 118, max: 138 },
    shotCountRange: { min: 12, max: 16 },
    description: 'Legacy 45s Short.',
  },
};

export const HOOK_INSTRUCTIONS: Record<HookStyle, { label: string; instruction: string; example: string }> = {
  second_0_impossible: {
    label: 'Second-0 Mid-Action Impossible Moment',
    instruction: 'Start mid-scene at second 0 on the single visual beat that sounds impossible, in present tense, with zero intro or preamble.',
    example: "A bear is carrying artillery shells into a battle, and the soldiers around him don't even look up.",
  },
  vox_chokepoint: {
    label: 'Vox Geographic Hook & Concrete Number',
    instruction: 'Open with one undeniable geographic fact paired with a staggering global percentage or dollar figure in calm journalistic prose.',
    example: "92% of the world's most advanced AI chips come from one island smaller than Maryland.",
  },
  curiosity_gap: {
    label: 'Curiosity Gap / Impossible Anomaly',
    instruction: 'Open IMMEDIATELY with an astonishing unexplained fact in the first 7 words.',
    example: "The world's shortest international border is only 85 meters long.",
  },
  heist_scandal: {
    label: 'Audacious Heist / Mastermind Fraud',
    instruction: 'Open mid-scene on the deception in motion.',
    example: "A con artist sits in a luxury Paris hotel selling the Eiffel Tower for scrap metal.",
  },
  paradox_anomaly: {
    label: 'Bizarre Reality Paradox',
    instruction: 'Open with a paradoxical true situation that stops the viewer cold.',
    example: "A doctor lies awake on an operating table in Antarctica, cutting open his own abdomen.",
  },
};

export const HISTORICAL_BENCHMARKS = [
  { id: 'wojtek-ref', title: 'The Bear Who Fought In World War II 🐻', views: 0, lengthSeconds: 76, channel: 'canvas_base', hookStyle: 'second_0_impossible', duration: 'history_90' },
  { id: 'taiwan-vox', title: 'Taiwan Strait — The $10 Trillion Chip Chokepoint', views: 0, lengthSeconds: 34, channel: 'canvas_center', hookStyle: 'vox_chokepoint', duration: 'vox_35' },
];

export function selectExperimentStrategy(channelId: string, _niche: string): ExperimentConfig {
  const engine = getChannelEngine(channelId);

  if (engine === 'vox-maps') {
    const specs = DURATION_SPECS.vox_35;
    return {
      id: `exp_${channelId}_vox_35_${Date.now().toString(36)}`,
      engine: 'vox-maps',
      durationBracket: 'vox_35',
      targetSeconds: specs.targetSeconds,
      wordCountRange: specs.wordCountRange,
      shotCountRange: specs.shotCountRange,
      hookStyle: 'vox_chokepoint',
      pacingMode: 'vox_journalistic',
      titleFormula: 'vox_headline',
      formatTemplate: 'VOX_EXPLAINER',
      hypothesis: 'Deterministic 3D satellite + hillshade atlas + archival split-screen explainer (30-40s) eliminates AI visual fatigue.',
    };
  }

  const specs = DURATION_SPECS.history_90;
  return {
    id: `exp_${channelId}_history_90_${Date.now().toString(36)}`,
    engine: 'history-shorts',
    durationBracket: 'history_90',
    targetSeconds: specs.targetSeconds,
    wordCountRange: specs.wordCountRange,
    shotCountRange: specs.shotCountRange,
    hookStyle: 'second_0_impossible',
    pacingMode: 'history_painted',
    titleFormula: 'unnamed_hero_emoji',
    formatTemplate: 'HISTORY_STORY',
    hypothesis: 'Painted 2D cel-shaded story (75-95s, 26-32 shots, 2-word #F4C430 low captions, second-0 drop-in, second-15 pivot) drives completion and replay.',
  };
}

export function buildExperimentSystemPrompt(exp: ExperimentConfig, _channelId: string): string {
  const hook = HOOK_INSTRUCTIONS[exp.hookStyle];
  const specs = DURATION_SPECS[exp.durationBracket];

  if (exp.engine === 'vox-maps') {
    return `
=== VOX MAP EXPLAINER SPECIFICATION ===
EXPERIMENT ID: ${exp.id}
TARGET DURATION: ${specs.targetSeconds}s (30-40s total)
WORD COUNT: ${specs.wordCountRange.min}-${specs.wordCountRange.max} spoken words (150-160 WPM, clear 0.25-0.45s breath pauses).
BEATS: ${specs.shotCountRange.min}-${specs.shotCountRange.max} visual beats.
TONE: Calm, curious, journalistic (Vox / Johnny Harris). Zero exclamation marks. Zero YouTube hype.
HOOK STYLE: ${hook.label} — "${hook.example}"
TITLE RULE: Concise 5-9 word editorial headline with concrete number/place (no #Shorts spam).
======================================`;
  }

  return `
=== AI HISTORY SHORTS SPECIFICATION (9 MANDATORY RULES) ===
EXPERIMENT ID: ${exp.id}
1. LENGTH: 75 to 95 seconds (${specs.wordCountRange.min}-${specs.wordCountRange.max} spoken words, present tense, short punchy sentences averaging 7-9 words).
2. SECOND-0 DROP-IN: Start mid-scene on the single most impossible moment (${hook.example}). Zero intro, zero logo, zero preamble.
3. VISUAL RHYTHM: Exactly ${specs.shotCountRange.min}-${specs.shotCountRange.max} shots (1.5-3s per cut) so no frame ever sits still.
4. NARRATOR PACE: Calm British documentary narrator (~160 WPM at 1.08x).
5. SECOND-15 CURIOSITY BEAT: Place a sharp question or reveal pivot around words 35-50 to pull viewers into Act 2.
6. HOLD THE HERO'S NAME: Introduce the person or animal's name roughly 1/3 of the way in (words 65-85).
7. FACT-CHECK STRICTLY: Only facts backed by research_context. Prefix any debated/legendary claim with "They say".
8. HARD-STOP ENDING: Close on one sharp line of irony or modern tie-in. Zero outro, zero CTA, zero "follow for more".
9. TITLE FORMULA: 5 to 8 words, Title Case, ending with ONE emoji, NEVER naming the hero (e.g. "The Bear Who Fought In World War II 🐻").
============================================================`;
}

export interface ChannelAuditReport {
  channelKey: string;
  channelId: string;
  totalShorts: number;
  topVideo?: { title: string; views: string; videoId: string };
  lowestVideo?: { title: string; views: string; videoId: string };
  diagnosis: string;
  recommendedAction: string;
}

export function diagnoseChannel(channelKey: string, shortsCount: number, topViews: number): { diagnosis: string; recommendation: string } {
  const engine = getChannelEngine(channelKey);
  if (shortsCount === 0) {
    return {
      diagnosis: 'No shorts published yet.',
      recommendation: engine === 'vox-maps'
        ? 'Run finn-vox-maps 3D satellite + hillshade atlas explainers.'
        : 'Run ai-history-shorts 75-95s painted 2D true-history Shorts.',
    };
  }
  if (topViews < 50) {
    return {
      diagnosis: 'Severe underperformance on legacy static FLUX slideshows.',
      recommendation: engine === 'vox-maps'
        ? 'Switch canvas_center to finn-vox-maps (Esri WebGL 3D maps + Wikimedia archival splits + Rhodes audio).'
        : 'Switch to ai-history-shorts (26-32 painted cel-shaded cuts, second-0 drop-in, 2-word #F4C430 low captions, 1.08x British VO).',
    };
  }
  return {
    diagnosis: 'Active channel — tracking retention across overhauled format.',
    recommendation: 'Monitor retention and swipe rate in YouTube Analytics sync.',
  };
}
