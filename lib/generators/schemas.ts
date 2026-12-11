// lib/generators/schemas.ts
import { z } from 'zod';

export const CameraMoveSchema = z.enum([
  'push_in',
  'pull_out',
  'pan_left',
  'pan_right',
  'tilt_up',
  'drift',
]);

export const ShotSchema = z.object({
  id: z.number(),
  visual_prompt: z.string()
    .min(15, 'Scene description too short — expand with visual details (subject, setting, lighting, camera angle)')
    .max(900, 'Image prompt must be ≤900 chars'),
  caption_text: z
    .string()
    .describe('The exact verbatim text from the narrative. Natural flow, punctuated.')
    .refine(t => t.trim().split(/\s+/).length >= 1, 'Min 1 word')
    .refine(t => t.trim().split(/\s+/).length <= 40, 'Max 40 words')
    .refine(t => !/\[.*?\]/.test(t), 'No director tags in text'),
  spoken_text: z
    .string()
    .describe('Identical to caption_text except digits are written out as words.')
    .min(1, 'Must contain spoken phonetic text for TTS')
    .refine(t => t.trim().split(/\s+/).length <= 40, 'Max 40 words'),
  camera_move: CameraMoveSchema.optional(),
  beat_index: z.number().optional(),
  is_conclusion: z.boolean().default(false),
});

export const VoxMapSpecSchema = z.object({
  service: z.enum(['World_Imagery', 'World_Shaded_Relief']).default('World_Imagery'),
  z: z.number().min(2).max(11),
  lon_min: z.number(),
  lon_max: z.number(),
  lat_min: z.number(),
  lat_max: z.number(),
});

export const VoxPinSchema = z.object({
  lon: z.number(),
  lat: z.number(),
  label: z.string(),
  style: z.enum(['blue', 'red', 'dark', 'amber']).optional(),
  icon: z.enum(['chip', 'fab', 'city', 'oil', 'ship', 'none']).optional(),
  appear_frac: z.number().min(0).max(1).optional(),
});

export const VoxRouteSchema = z.object({
  from: z.tuple([z.number(), z.number()]),
  to: z.tuple([z.number(), z.number()]),
  label: z.string(),
  style: z.enum(['blue', 'red', 'dark', 'amber']).optional(),
  icon: z.enum(['chip', 'fab', 'city', 'oil', 'ship', 'none']).optional(),
  curve_y: z.number().optional(),
  start_frac: z.number().min(0).max(1).optional(),
  arrive_frac: z.number().min(0).max(1).optional(),
});

export const VoxBeatSchema = z.object({
  id: z.number(),
  mode: z.enum(['A_3D_TILT', 'B_PAPER_ATLAS', 'C_ARCHIVAL_SPLIT', 'D_CORRIDOR_ROUTES', 'E_CLIMAX_STAT']),
  spoken_text: z.string().min(3),
  caption_text: z.string().min(3),
  map_key: z.string().optional(),
  center: z.tuple([z.number(), z.number()]).optional(),
  zoom_start: z.number().optional(),
  zoom_end: z.number().optional(),
  pins: z.array(VoxPinSchema).optional(),
  median_line: z.array(z.tuple([z.number(), z.number()])).optional(),
  relief_key: z.string().optional(),
  highlight_countries: z.array(z.object({
    name: z.string(),
    color: z.string(),
    label: z.string().optional(),
    label_pos: z.tuple([z.number(), z.number()]).optional(),
    angle: z.number().optional(),
  })).optional(),
  archival_query: z.string().optional(),
  archival_caption: z.string().optional(),
  wash_theme: z.enum(['crimson', 'slate']).optional(),
  highlight_tokens: z.array(z.string()).optional(),
  big_stat: z.string().optional(),
  corridor_title: z.string().optional(),
  origin: z.object({ lon: z.number(), lat: z.number(), label: z.string() }).optional(),
  routes: z.array(VoxRouteSchema).optional(),
  climax_source: z.string().optional(),
  climax_top_tag: z.string().optional(),
  climax_number: z.string().optional(),
  climax_sub: z.string().optional(),
  climax_red: z.string().optional(),
  climax_ring_center: z.tuple([z.number(), z.number()]).optional(),
});

export const VoxBlueprintSchema = z.object({
  aspect_ratio: z.enum(['9:16', '16:9']).default('9:16'),
  maps: z.record(z.string(), VoxMapSpecSchema),
  archival_photos: z.array(z.object({
    key: z.string(),
    query: z.string(),
    caption: z.string(),
  })).default([]),
  beats: z.array(VoxBeatSchema).min(5).max(10),
});

export const SlideshowScriptSchema = z.object({
  fact_check_and_sources: z.array(z.object({
    claim: z.string().min(10),
    source: z.string().min(2),
  })).min(3),
  engine: z.enum(['history-shorts', 'vox-maps']).optional(),
  visual_world: z.enum([
    'history-painted-2d',
    'vox-maps',
    'history-cinematic',
    'learn-technical',
    'industrial-wealth',
    'raw-rebuild',
    'clinical-architectural',
  ]),
  format_template: z.enum([
    'HISTORY_STORY',
    'VOX_EXPLAINER',
    'RAPID_FIRE',
    'SLOW_BURN',
    'THE_LIST',
    'DEEP_DIVE',
  ]),
  title: z.string().min(5).max(100),
  description: z.string().min(30).max(1200),
  tags: z.array(z.string()).min(5).max(12),
  voiceName: z.string().min(1),
  cast_bible: z.string().optional(),
  shots: z.array(ShotSchema).min(5).max(36),
  thumbnailPrompt: z.string().min(30).max(600),
  vox_blueprint: VoxBlueprintSchema.optional(),
}).refine(data => data.shots.filter(s => s.is_conclusion).length === 1, {
  message: 'Exactly one shot must be marked as the conclusion',
}).refine(data => data.shots[data.shots.length - 1].is_conclusion, {
  message: 'The conclusion shot must be the last shot',
}).refine(data => /[.!?]$/.test(data.shots[data.shots.length - 1].spoken_text.trim()), {
  message: 'The final shot must end with terminal punctuation (. ! ?)',
});

export const QualityScoreSchema = z.object({
  specificity: z.number().min(0).max(10),
  hook_strength: z.number().min(0).max(10),
  information_density: z.number().min(0).max(10),
  tone_calibration: z.number().min(0).max(10),
  pacing: z.number().min(0).max(10),
  visual_entropy: z.number().min(0).max(10),
  visual_coherence: z.number().min(0).max(10),
  caption_flow: z.number().min(0).max(10),
  hook_payoff_match: z.number().min(0).max(10),
  overall: z.number().min(0).max(10),
  issues: z.array(z.string()),
  approved: z.boolean(),
});
export type QualityScore = z.infer<typeof QualityScoreSchema>;

export const QUALITY_SCORE_DIMENSIONS = [
  'specificity', 'hook_strength', 'information_density', 'tone_calibration',
  'pacing', 'visual_entropy', 'visual_coherence', 'caption_flow', 'hook_payoff_match',
] as const;

export const LongShotSchema = z.object({
  id: z.number(),
  visual_prompt: z.string()
    .min(15, 'Scene description too short — expand with visual details (lighting, mood, camera angle)')
    .max(900, 'Image prompt must be ≤900 chars'),
  caption_text: z.string()
    .refine(t => t.trim().split(/\s+/).length >= 1, 'Min 1 word')
    .refine(t => t.trim().split(/\s+/).length <= 50, 'Max 50 words')
    .refine(t => !/\[.*?\]/.test(t), 'No director tags in text'),
  spoken_text: z.string().min(1),
  is_conclusion: z.boolean().default(false),
});

export const LongFormScriptSchema = z.object({
  fact_check_and_sources: z.array(z.object({
    claim: z.string().min(10),
    source: z.string().min(2),
  })).min(5),
  visual_world: z.enum([
    'history-painted-2d',
    'vox-maps',
    'history-cinematic',
    'learn-technical',
    'industrial-wealth',
    'raw-rebuild',
    'clinical-architectural',
  ]),
  format_template: z.literal('DEEP_DIVE'),
  title: z.string().min(5).max(100),
  description: z.string().min(50).max(1200),
  tags: z.array(z.string()).min(5).max(15),
  voiceName: z.string().min(1),
  shots: z.array(LongShotSchema).min(30).max(60),
  thumbnailPrompt: z.string().min(30).max(600),
}).refine(data => data.shots.filter(s => s.is_conclusion).length === 1, {
  message: 'Exactly one shot must be marked as the conclusion',
}).refine(data => data.shots[data.shots.length - 1].is_conclusion, {
  message: 'The conclusion shot must be the last shot',
}).refine(data => /[.!?]$/.test(data.shots[data.shots.length - 1].spoken_text.trim()), {
  message: 'The final shot must end with terminal punctuation',
});

export const LongQualityScoreSchema = z.object({
  narrative_coherence:  z.number().min(0).max(10),
  factual_depth:        z.number().min(0).max(10),
  arc_satisfaction:     z.number().min(0).max(10),
  visual_variety:       z.number().min(0).max(10),
  information_density:  z.number().min(0).max(10),
  tone_calibration:     z.number().min(0).max(10),
  overall:  z.number().min(0).max(10),
  issues:   z.array(z.string()),
  approved: z.boolean(),
});
export type LongQualityScore = z.infer<typeof LongQualityScoreSchema>;

export const LONG_QUALITY_DIMENSIONS = [
  'narrative_coherence', 'factual_depth', 'arc_satisfaction',
  'visual_variety', 'information_density', 'tone_calibration',
] as const;

export function ensureTerminalPunctuation(script: any): any {
  const shots = script?.shots;
  const last = Array.isArray(shots) ? shots[shots.length - 1] : null;
  if (last && typeof last.spoken_text === 'string') {
    const trimmed = last.spoken_text.trim();
    if (trimmed && !/[.!?]$/.test(trimmed)) {
      last.spoken_text = `${trimmed}.`;
    }
  }
  return script;
}
