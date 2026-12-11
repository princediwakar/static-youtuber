// lib/generators/voxMap.ts
import { NonRetriableError } from 'inngest';
import { chatCompletion, extractJson } from '../llm';
import type { SlideshowScript, VoxBlueprint, VoxBeat, VoxMapSpec } from '../types';
import {
  AESTHETICS,
  NICHE_PROFILES,
  DEFAULT_NICHE_PROFILE,
  QUALITY_GATE_MAX_RETRIES,
} from '../constants';
import {
  SlideshowScriptSchema,
  VoxBlueprintSchema,
  ensureTerminalPunctuation,
} from './schemas';
import { reserveTopic, releaseTopic } from './topic';
import { selectExperimentStrategy, buildExperimentSystemPrompt, ExperimentConfig } from '../experimentEngine';

/**
 * Enforce wide-bleed padding (+8° to +15°) on every Esri satellite/relief map spec
 * so steep 3D WebGL camera pitches NEVER expose a tile boundary or black sky seam.
 */
function enforceWideBleed(spec: VoxMapSpec, isOceanWide = false): VoxMapSpec {
  const padLon = isOceanWide ? 14 : 8;
  const padLat = isOceanWide ? 12 : 7;
  const lonMin = Math.max(-180, spec.lon_min - padLon);
  const lonMax = Math.min(360, spec.lon_max + padLon);
  const latMin = Math.max(-72, spec.lat_min - padLat);
  const latMax = Math.min(82, spec.lat_max + padLat);

  // Guard span minimum so z-level never creates tiny slivers
  const minSpanLon = Math.max(4, lonMax - lonMin);
  const minSpanLat = Math.max(4, latMax - latMin);

  // Clamp zoom to keep tile count bounded (<= ~14x14 tiles)
  let z = Math.round(spec.z || 6);
  const tilesAcross = (minSpanLon / 360) * Math.pow(2, z);
  if (tilesAcross > 14) {
    z = Math.max(3, Math.floor(Math.log2((14 * 360) / minSpanLon)));
  }

  return {
    service: spec.service === 'World_Shaded_Relief' ? 'World_Shaded_Relief' : 'World_Imagery',
    z: Math.max(3, Math.min(10, z)),
    lon_min: Number(lonMin.toFixed(2)),
    lon_max: Number((lonMin + minSpanLon).toFixed(2)),
    lat_min: Number(latMin.toFixed(2)),
    lat_max: Number((latMin + minSpanLat).toFixed(2)),
  };
}

function sanitizeVoxBlueprint(rawBp: any): VoxBlueprint {
  const rawMaps = rawBp?.maps || {};
  const maps: Record<string, VoxMapSpec> = {};
  for (const [k, v] of Object.entries(rawMaps)) {
    const spec = v as VoxMapSpec;
    const isOcean = (spec.lon_max - spec.lon_min) > 60;
    maps[k] = enforceWideBleed(spec, isOcean);
  }

  // Guarantee at least one World_Imagery and one World_Shaded_Relief map exist
  const mapEntries = Object.entries(maps);
  if (mapEntries.length === 0) {
    maps.overview = enforceWideBleed({ service: 'World_Imagery', z: 5, lon_min: 100, lon_max: 135, lat_min: 10, lat_max: 35 });
  }
  const hasRelief = Object.values(maps).some(m => m.service === 'World_Shaded_Relief');
  if (!hasRelief) {
    const first = Object.values(maps)[0];
    maps.relief = { ...first, service: 'World_Shaded_Relief', z: Math.min(first.z, 6) };
  }

  const beats = Array.isArray(rawBp?.beats) ? rawBp.beats : [];
  const primarySatKey = Object.keys(maps).find(k => maps[k].service === 'World_Imagery') || Object.keys(maps)[0];
  const reliefKey = Object.keys(maps).find(k => maps[k].service === 'World_Shaded_Relief') || primarySatKey;

  const normalizedBeats: VoxBeat[] = beats.map((b: any, idx: number) => ({
    ...b,
    id: idx + 1,
    map_key: b.map_key && maps[b.map_key] ? b.map_key : primarySatKey,
    relief_key: b.relief_key && maps[b.relief_key] ? b.relief_key : reliefKey,
  }));

  return VoxBlueprintSchema.parse({
    aspect_ratio: '9:16',
    maps,
    archival_photos: Array.isArray(rawBp?.archival_photos) ? rawBp.archival_photos.slice(0, 4) : [],
    beats: normalizedBeats,
  });
}

async function generateVoxScriptAndBlueprint(
  topic: string,
  researchContext: string,
  toneInstruction: string,
  expConfig: ExperimentConfig,
  validationFeedback?: string,
  attempt = 0,
): Promise<unknown> {
  const systemPrompt = `You are the lead producer and cartographer for a Vox / Johnny Harris documentary map channel.
Your job is to turn the topic and ground-truth research into a deterministic 30-40 second vertical (9:16) Vox Map Explainer JSON blueprint.

${buildExperimentSystemPrompt(expConfig, 'canvas_center')}

${toneInstruction}

CORE VOX VISUAL GRAMMAR (6-8 BEATS TOTAL):
Cut cleanly every 3 to 5.5 seconds across these authentic Vox modes (use at least 4 distinct modes across the 6-8 beats):
1. "A_3D_TILT" — 3D tilted Esri satellite terrain with glowing median/border line and upright pins.
2. "B_PAPER_ATLAS" — Printed-atlas ivory paper cartography + Esri World_Shaded_Relief mountain hillshade + country highlight fills (Natural Earth ADMIN country names like "China", "Taiwan", "Iran", "Oman", "Egypt", "United States of America", "Russia", "Ukraine", "Netherlands", "Singapore", "Indonesia", "Malaysia", "Chile", "Panama", "Colombia").
3. "C_ARCHIVAL_SPLIT" — Wikimedia Commons documentary photo (top/left ivory frame) + bold kinetic word-by-word text with inverted ivory/crimson highlight boxes (include "highlight_tokens" and optional "big_stat").
4. "D_CORRIDOR_ROUTES" — Desaturated monochrome relief + crisp thin glowing white route curves + timed city destination pins + Georgia serif "corridor_title".
5. "E_CLIMAX_STAT" — Final beat ONLY. Crimson-washed zoomed satellite + pulsing dashed ring + massive editorial climax figure ("climax_number" e.g. "$10 trillion", "climax_top_tag" e.g. "Bloomberg Economics", "climax_sub", "climax_red", "climax_source").

NARRATION RULES (CRITICAL):
- Total spoken words across all beats: 65 to 95 words total (30-40s at ~155 WPM).
- Calm, curious, journalistic prose — ZERO exclamation marks (!), ZERO YouTube hype ("insane", "crazy", "you won't believe").
- Each beat's "caption_text" = exact verbatim slice; "spoken_text" = identical except numbers/symbols spelled out for TTS ("92%" -> "ninety-two percent", "$10 trillion" -> "ten trillion dollars").
- Final beat must have "is_conclusion": true and end with a period.

MAPS RULES (CRITICAL):
- Define 2-3 Esri "World_Imagery" maps (e.g. "overview", "zoom", "corridor") + 1 "World_Shaded_Relief" map (e.g. "relief").
- Use accurate real-world decimal lon/lat bounding boxes. For trans-Pacific routes crossing the antimeridian, use lon_max > 180 (e.g. 75 to 290).
- Choose zoom z between 4 and 8 (4 for continent/ocean, 6-7 for country/strait, 8 for city/canal).

ARCHIVAL PHOTOS RULES:
- Include 2-3 Wikimedia Commons search queries in "archival_photos" matching concrete real-world infrastructure/landmarks (e.g. "Oil tanker aerial", "Suez Canal container ship", "Silicon wafer cleanroom"). Keep queries simple, 2-4 nouns.
- Reference matching "archival_query" in "C_ARCHIVAL_SPLIT" beats.

VOICE: Pick "aaron-american-male" or "greg-american-conversational-male".

OUTPUT STRICT JSON MATCHING THIS SCHEMA:
{
  "fact_check_and_sources": [
    { "claim": "Exact verified fact 1", "source": "Source 1" },
    { "claim": "Exact verified fact 2", "source": "Source 2" },
    { "claim": "Exact verified fact 3", "source": "Source 3" }
  ],
  "engine": "vox-maps",
  "visual_world": "vox-maps",
  "format_template": "VOX_EXPLAINER",
  "voiceName": "aaron-american-male",
  "title": "5-9 word editorial headline with concrete place/number (no period, no #Shorts)",
  "description": "2 concise journalistic paragraphs summarizing the geographic chokepoint and numbers.",
  "tags": ["geopolitics", "maps", "geography", "vox", "explainer", "shorts"],
  "thumbnailPrompt": "Editorial tilted satellite map description of the chokepoint with warm amber highlight border, no text.",
  "vox_blueprint": {
    "aspect_ratio": "9:16",
    "maps": {
      "overview": { "service": "World_Imagery", "z": 6, "lon_min": 44, "lon_max": 66, "lat_min": 18, "lat_max": 34 },
      "zoom": { "service": "World_Imagery", "z": 8, "lon_min": 53, "lon_max": 59, "lat_min": 24, "lat_max": 28 },
      "relief": { "service": "World_Shaded_Relief", "z": 5, "lon_min": 40, "lon_max": 68, "lat_min": 16, "lat_max": 36 }
    },
    "archival_photos": [
      { "key": "photo_1", "query": "Oil supertanker aerial", "caption": "CRUDE OIL SUPERTANKER · STRAIT OF HORMUZ" },
      { "key": "photo_2", "query": "Oil refinery night", "caption": "GLOBAL PETROLEUM REFINING INFRASTRUCTURE" }
    ],
    "beats": [
      {
        "id": 1,
        "mode": "A_3D_TILT",
        "map_key": "overview",
        "center": [56.3, 26.5],
        "zoom_start": 7.5,
        "zoom_end": 5.2,
        "caption_text": "20% of the planet's oil squeezes through one narrow strait.",
        "spoken_text": "Twenty percent of the planet's oil squeezes through one narrow strait.",
        "pins": [
          { "lon": 56.3, "lat": 26.5, "label": "Strait of Hormuz", "style": "amber", "icon": "oil", "appear_frac": 0.25 }
        ]
      }
    ]
  },
  "shots": [
    {
      "id": 1,
      "beat_index": 1,
      "visual_prompt": "3D tilted satellite map of the region, editorial documentary cartography",
      "caption_text": "20% of the planet's oil squeezes through one narrow strait.",
      "spoken_text": "Twenty percent of the planet's oil squeezes through one narrow strait.",
      "camera_move": "push_in",
      "is_conclusion": false
    }
  ]
}
Ensure "shots" has one entry per beat (matching beat spoken_text & caption_text in order) and ONLY the last shot has "is_conclusion": true.`;

  let userPrompt = `TOPIC: ${topic}\n\nRESEARCH CONTEXT (ABSOLUTE TRUTH):\n${researchContext}`;
  if (validationFeedback) {
    userPrompt += `\n\nPREVIOUS VALIDATION ERRORS TO FIX:\n${validationFeedback}`;
  }

  const raw = await chatCompletion(
    [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userPrompt },
    ],
    { temperature: Math.min(0.7, 0.25 + attempt * 0.15), maxTokens: 4096, responseJson: true, timeout: 600_000 }
  );

  return ensureTerminalPunctuation(extractJson(raw));
}

export async function generateVoxMapScript(
  step: any,
  niche: string,
  accountId: string,
): Promise<{ script: SlideshowScript; topic: string; formatTemplate: string }> {
  const profile = NICHE_PROFILES[niche] ?? DEFAULT_NICHE_PROFILE;
  const aesthetic = AESTHETICS['vox-maps'];

  const { expConfig, reserved } = await step.run('init-topic', async () => {
    const exp = selectExperimentStrategy(accountId, niche);
    const res = await reserveTopic(niche, accountId);
    return { expConfig: exp, reserved: res };
  });

  try {
    let validationFeedback = '';

    for (let attempt = 0; attempt <= QUALITY_GATE_MAX_RETRIES; attempt++) {
      const parsed = await step.run(`vox-script-attempt-${attempt}`, () =>
        generateVoxScriptAndBlueprint(
          reserved.topic,
          reserved.research_context,
          profile.toneInstruction,
          expConfig,
          validationFeedback || undefined,
          attempt,
        )
      );

      validationFeedback = '';

      try {
        const obj = parsed as Record<string, any>;
        obj.engine = 'vox-maps';
        obj.visual_world = 'vox-maps';
        obj.format_template = 'VOX_EXPLAINER';

        const sanitizedBp = sanitizeVoxBlueprint(obj.vox_blueprint);
        obj.vox_blueprint = sanitizedBp;

        // Sync shots 1-to-1 with sanitized beats if LLM drifted
        obj.shots = sanitizedBp.beats.map((b, i) => ({
          id: i + 1,
          beat_index: b.id,
          visual_prompt: `${aesthetic.imagePrefix}${b.mode} documentary map scene for ${reserved.topic}: ${b.caption_text}`,
          caption_text: b.caption_text,
          spoken_text: b.spoken_text,
          camera_move: i % 2 === 0 ? 'push_in' : 'drift',
          is_conclusion: i === sanitizedBp.beats.length - 1,
        }));

        const validated = SlideshowScriptSchema.parse(ensureTerminalPunctuation(obj));
        const hookWords = validated.shots[0].caption_text.split(/\s+/).slice(0, 4).join(' ');
        const hook_intro = hookWords.replace(/[.!?:;,]/g, '');

        return {
          script: {
            title: validated.title.replace(/\s*#shorts\b/gi, '').trim(),
            description: `${validated.description}\n\n#shorts #maps #geopolitics`,
            engine: 'vox-maps',
            visual_world: 'vox-maps',
            format_template: 'VOX_EXPLAINER',
            voiceName: profile.preferredVoice || validated.voiceName || 'aaron-american-male',
            fact_check_and_sources: validated.fact_check_and_sources.map(f => `${f.claim} → ${f.source}`).join('\n'),
            tags: Array.from(new Set([...validated.tags, 'maps', 'geopolitics', 'shorts'])),
            shots: validated.shots,
            thumbnailPrompt: `${aesthetic.thumbnailPrefix}${validated.thumbnailPrompt}`,
            hook_intro,
            vox_blueprint: sanitizedBp,
            experiment_id: expConfig.id,
            experiment_config: expConfig,
          },
          topic: reserved.topic,
          formatTemplate: 'VOX_EXPLAINER',
        };
      } catch (err: any) {
        validationFeedback = err?.issues
          ? err.issues.map((i: any) => `${i.path?.join('.')}: ${i.message}`).join('\n')
          : err?.message || String(err);
        if (attempt >= QUALITY_GATE_MAX_RETRIES) {
          throw new NonRetriableError(`Vox Map script generation failed: ${validationFeedback}`);
        }
      }
    }

    throw new NonRetriableError('Vox Map script generation exhausted retries');
  } catch (err) {
    await step.run('release-topic', () => releaseTopic(reserved.id));
    throw err;
  }
}
