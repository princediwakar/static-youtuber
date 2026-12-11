// lib/generators/short.ts
import { z } from 'zod';
import { NonRetriableError } from 'inngest';
import { chatCompletion, extractJson } from '../llm';
import { SlideshowScript } from '../types';
import { validateAllCaptions } from '../captionValidator';
import {
  AESTHETICS,
  NICHE_PROFILES,
  DEFAULT_NICHE_PROFILE,
  QUALITY_GATE_MAX_RETRIES,
  HISTORY_PAINTED_STYLE_BASE,
  getCaptionStyle,
  getChannelEngine,
} from '../constants';
import {
  SlideshowScriptSchema,
  QualityScoreSchema,
  QualityScore,
  ensureTerminalPunctuation,
} from './schemas';
import { reserveTopic, releaseTopic } from './topic';
import { selectExperimentStrategy, buildExperimentSystemPrompt, ExperimentConfig } from '../experimentEngine';
import { generateVoxMapScript } from './voxMap';

// ─── PASS 1: NARRATIVE GENERATION (ai-history-shorts 9 rules) ─────────────────
async function generateNarrative(
  topic: string,
  researchContext: string,
  toneInstruction: string,
  expConfig: ExperimentConfig,
  channelId: string,
): Promise<string> {
  const experimentDirectives = buildExperimentSystemPrompt(expConfig, channelId);

  const systemPrompt = `You are a master documentary scriptwriter crafting a 75 to 95 second painted 2D history Short.
Write a true, riveting narrative script grounded strictly in the provided research context.

${experimentDirectives}

THE 9 MANDATORY RULES:
1. LENGTH & VOICE: Target ${expConfig.wordCountRange.min}-${expConfig.wordCountRange.max} spoken words (about 75-95 seconds at ~160 WPM).
2. PRESENT TENSE & PUNCHY LINES: Write in PRESENT TENSE throughout. Keep sentences short and punchy, averaging 7 to 9 words. Mix sharp 3-5 word fragments ("A rank. A number. A pay book.") with vivid action beats.
3. SECOND-0 DROP-IN: Start mid-scene on the single most surprising visual moment. ZERO intro, ZERO "Have you ever wondered", ZERO "In 1942...", ZERO title card. Then immediately jump back to where the story started.
4. SECOND-15 CURIOSITY BEAT: Around words 35 to 55 (second 15-18), place a sharp question or reveal pivot that pulls viewers into the middle act.
5. HOLD THE HERO'S NAME: Do NOT name the hero in the first third of the script. Introduce their name roughly a third of the way in (around words 65 to 85).
6. FACT-CHECK STRICTLY: Use ONLY facts backed by the research context. Never invent details. Prefix any debated or legendary claim with "They say".
7. NO GRAPHIC GORE: Never describe blood, severed limbs, exposed anatomy, or corpses. Imply danger cleanly (silhouettes, smoke, shadows, urgency).
8. HARD-STOP ENDING: Close on one sharp line of irony, modern tie-in, or moral (e.g. a statue people walk past today without knowing). ZERO outro, ZERO "subscribe", ZERO "follow for more".
9. CLEAN TEXT: Pure spoken prose only. No stage directions, no shot numbers, no markdown, no URLs.

NICHE DIRECTION:
${toneInstruction}`;

  const userPrompt = `TOPIC IDEA: ${topic}\n\nRESEARCH CONTEXT (ABSOLUTE TRUTH):\n${researchContext}`;

  const raw = await chatCompletion(
    [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userPrompt },
    ],
    { temperature: 0.7, maxTokens: 1400, responseJson: false, timeout: 600_000 }
  );

  if (!raw) throw new Error('Pass 1: LLM returned empty narrative');
  return raw.trim();
}

// ─── PASS 2: SHOT TABLE + CAST BIBLE + STYLE LINE ─────────────────────────────
async function chunkScriptToJSON(
  narrative: string,
  topic: string,
  researchContext: string,
  niche: string,
  expConfig: ExperimentConfig,
  validationFeedback?: string,
  attempt: number = 0,
): Promise<unknown> {
  const shotCounts = expConfig.shotCountRange;

  const systemPrompt = `You are a master animation director and precision editor building a ${shotCounts.min}-${shotCounts.max} shot painted 2D history Short.

CRITICAL TASK:
1. Define a concise "cast_bible" (max 180 chars) describing the exact recurring look of the Lead and 2-3 Supporting characters (e.g. "Lead: chunky brown bear in olive Polish army beret; Cast: three rosy-cheeked Polish soldiers in khaki uniforms and wool caps").
2. Slice the NARRATIVE verbatim into EXACTLY ${shotCounts.min}-${shotCounts.max} consecutive shots (1.5 to 3 seconds of speech per shot, roughly 5-10 words per shot) so NO frame ever sits still.

DUAL-TEXT MANDATE:
1. "caption_text" — Exact verbatim slice of the narrative in natural Sentence Case with all punctuation preserved. Max 12 words per shot. Never repeat any phrase.
2. "spoken_text" — Identical to caption_text EXCEPT digit numbers/currency become spoken words ("1944" -> "nineteen forty-four", "$10M" -> "ten million dollars", "92%" -> "ninety-two percent"). Final shot MUST end with terminal punctuation (. ! ?).

VISUAL SHOT TABLE RULES (CRITICAL):
For every shot's "visual_prompt":
- Describe the exact 9:16 vertical scene (subject action, setting, lighting, camera framing: close-up, wide establishing, low-angle, over-shoulder, silhouette).
- Keep the recurring characters matching your "cast_bible" in every frame they appear.
- NO blood, NO gore, NO weapons wounding bodies, NO text/letters/signs/watermarks inside the artwork.
- Pick a distinct "camera_move" per shot ("push_in", "pull_out", "pan_left", "pan_right", "tilt_up", "drift") and avoid repeating the same move back-to-back.

TITLE & METADATA RULES (CRITICAL):
- "title": 5 to 8 words, Title Case, ending with ONE fitting emoji, and NEVER naming the hero (e.g. "The Bear Who Fought In World War II 🐻"). Do NOT append "#Shorts" to the title.
- "description": 1-2 engaging SEO paragraphs summarizing the true historical story without spoilers on the punchline.
- "voiceName": Use "jon-british-male" (calm British documentary narrator).

JSON SCHEMA:
{
  "fact_check_and_sources": [
    { "claim": "Exact verified fact 1", "source": "Source 1" },
    { "claim": "Exact verified fact 2", "source": "Source 2" },
    { "claim": "Exact verified fact 3", "source": "Source 3" }
  ],
  "engine": "history-shorts",
  "visual_world": "history-painted-2d",
  "format_template": "HISTORY_STORY",
  "voiceName": "jon-british-male",
  "cast_bible": "Concise visual description of Lead + Supporting cast kept consistent across all frames",
  "title": "5 To 8 Word Title Case Hero Unnamed 🐻",
  "description": "1-2 SEO paragraphs describing the true historical event.",
  "tags": ["history", "true story", "documentary", "shorts", "untold history"],
  "shots": [
    {
      "id": 1,
      "visual_prompt": "Wide low-angle shot of the cast on a smoky hillside, warm sunset flares against deep indigo shadows. No text, no gore.",
      "caption_text": "Exact verbatim slice from narrative.",
      "spoken_text": "Exact verbatim slice with numbers as words.",
      "camera_move": "push_in",
      "is_conclusion": false
    }
  ],
  "thumbnailPrompt": "Dramatic 16:9 cel-shaded painted illustration of the impossible opening scene, no text or letters."
}
Only the LAST shot has "is_conclusion": true.`;

  let userPrompt = `TOPIC: ${topic}
RESEARCH CONTEXT: ${researchContext}

NARRATIVE TO SLICE VERBATIM:
${narrative}

Produce ${shotCounts.min}-${shotCounts.max} shots in strict JSON.`;

  if (validationFeedback) {
    userPrompt += `\n\nPREVIOUS ATTEMPT ERRORS:\n${validationFeedback}\n\nFIX INSTRUCTIONS:\n- Split long sentences verbatim across consecutive shots instead of paraphrasing or repeating.\n- Ensure shot count is between ${shotCounts.min} and ${shotCounts.max}.\n- Ensure visual_prompt is 20-500 chars with zero gore and zero text.\n- Ensure title is 5-8 words with one emoji and hero unnamed.`;
  }

  const raw = await chatCompletion(
    [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userPrompt },
    ],
    { temperature: Math.min(0.75, 0.2 + attempt * 0.15), maxTokens: 6000, responseJson: true, timeout: 600_000 }
  );

  return ensureTerminalPunctuation(extractJson(raw));
}

// ─── QUALITY GATE ────────────────────────────────────────────────────────────
async function scoreScript(
  script: z.infer<typeof SlideshowScriptSchema>,
  researchContext: string,
  niche: string,
  minScore: number,
): Promise<QualityScore> {
  const prompt = `You are the quality director for a ${niche} painted-2D history Shorts channel.
Evaluate this script against the research context and the 9 ai-history-shorts rules.

RESEARCH CONTEXT (TRUTH):
${researchContext}

SCRIPT:
${JSON.stringify({
  title: script.title,
  cast_bible: script.cast_bible,
  shots: script.shots.map(s => ({ caption_text: s.caption_text, visual_prompt: s.visual_prompt })),
}, null, 2)}

SCORING RUBRIC (0-10):
- specificity: Real dates, locations, and details match research_context?
- hook_strength: Does shot 1 drop straight into an impossible moment with zero preamble?
- information_density: Does every shot advance the story in short, punchy present-tense lines?
- tone_calibration: Calm documentary storyteller, no hype/CTAs, "They say" on debated claims?
- pacing: 26-32 tight shots, curiosity beat around shot 5-8, hard-stop ending?
- visual_entropy: Every frame changes framing/angle/action?
- visual_coherence: Recurring cast and painted world stay consistent?
- caption_flow: Captions read smoothly in sequence without duplicates?
- hook_payoff_match: Title (5-8 words, hero unnamed, 1 emoji) matches the payoff?
- overall: Composite average. MUST be 0 if gore/blood or text-in-frame appears.

Set approved=true ONLY IF overall >= ${minScore}.
Output JSON:
{ "specificity": 0, "hook_strength": 0, "information_density": 0, "tone_calibration": 0, "pacing": 0, "visual_entropy": 0, "visual_coherence": 0, "caption_flow": 0, "hook_payoff_match": 0, "overall": 0, "issues": ["string"], "approved": false }`;

  const raw = await chatCompletion(
    [{ role: 'user', content: prompt }],
    { temperature: 0.1, maxTokens: 1500, responseJson: true },
  );

  if (!raw) throw new Error('Quality gate returned empty response');
  return QualityScoreSchema.parse(extractJson(raw));
}

function buildFinalHistoryScript(
  validated: z.infer<typeof SlideshowScriptSchema>,
  expConfig: ExperimentConfig,
  preferredVoice?: string,
): SlideshowScript {
  const aesthetic = AESTHETICS['history-painted-2d'];
  const castLine = validated.cast_bible
    ? `Keep characters consistent: ${validated.cast_bible.trim().replace(/\.$/, '')}.`
    : 'Keep all recurring characters consistent across every scene.';

  const hookWords = validated.shots[0].caption_text.split(/\s+/).slice(0, 4).join(' ');
  const hook_intro = hookWords.replace(/[.!?:;,]/g, '');

  return {
    title: validated.title.replace(/\s*#shorts\b/gi, '').trim(),
    description: `${validated.description}\n\n#shorts #history #truestory`,
    engine: 'history-shorts',
    visual_world: 'history-painted-2d',
    format_template: 'HISTORY_STORY',
    voiceName: preferredVoice || validated.voiceName || 'jon-british-male',
    cast_bible: validated.cast_bible,
    fact_check_and_sources: validated.fact_check_and_sources.map(f => `${f.claim} → ${f.source}`).join('\n'),
    tags: Array.from(new Set([...validated.tags, 'history', 'shorts', 'story'])),
    shots: validated.shots.map((shot, idx) => {
      const moves = ['push_in', 'pan_right', 'pull_out', 'pan_left', 'tilt_up', 'drift'] as const;
      return {
        id: shot.id,
        visual_prompt: `${HISTORY_PAINTED_STYLE_BASE} ${castLine} ${shot.visual_prompt} No text, no letters, no captions, no watermark.`,
        caption_text: shot.caption_text,
        spoken_text: shot.spoken_text,
        camera_move: shot.camera_move || moves[idx % moves.length],
        is_conclusion: shot.is_conclusion,
      };
    }),
    thumbnailPrompt: `${aesthetic.thumbnailPrefix}${validated.thumbnailPrompt}`,
    hook_intro,
    experiment_id: expConfig.id,
    experiment_config: expConfig,
  };
}

// ─── MAIN GENERATION PIPELINE ────────────────────────────────────────────────
export async function generateScript(
  step: any,
  niche: string,
  accountId: string,
): Promise<{ script: SlideshowScript; topic: string; formatTemplate: string }> {
  const engine = getChannelEngine(accountId);
  if (engine === 'vox-maps') {
    return generateVoxMapScript(step, niche, accountId);
  }

  const profile = NICHE_PROFILES[niche] ?? DEFAULT_NICHE_PROFILE;
  const aesthetic = AESTHETICS[profile.aestheticId] ?? AESTHETICS['history-painted-2d'];

  const { expConfig, reserved } = await step.run('init-topic', async () => {
    const exp = selectExperimentStrategy(accountId, niche);
    const res = await reserveTopic(niche, accountId);
    return { expConfig: exp, reserved: res };
  });

  try {
    const narrative = await step.run('generate-narrative', () =>
      generateNarrative(
        reserved.topic,
        reserved.research_context,
        profile.toneInstruction,
        expConfig,
        accountId,
      )
    );

    let lastScore: QualityScore | null = null;
    let validationFeedback = '';
    let bestValidatedScript: z.infer<typeof SlideshowScriptSchema> | null = null;
    let bestScoreValue = -1;

    for (let attempt = 0; attempt <= QUALITY_GATE_MAX_RETRIES; attempt++) {
      const parsed = await step.run(`script-attempt-${attempt}`, () =>
        chunkScriptToJSON(
          narrative,
          reserved.topic,
          reserved.research_context,
          niche,
          expConfig,
          validationFeedback || undefined,
          attempt,
        )
      );

      validationFeedback = '';

      if (parsed && typeof parsed === 'object') {
        (parsed as any).engine = 'history-shorts';
        (parsed as any).visual_world = 'history-painted-2d';
        (parsed as any).format_template = 'HISTORY_STORY';
        (parsed as any).voiceName = profile.preferredVoice || (parsed as any).voiceName || 'jon-british-male';
      }

      let validated: z.infer<typeof SlideshowScriptSchema>;
      try {
        validated = SlideshowScriptSchema.parse(parsed);
      } catch (zodErr) {
        if (zodErr instanceof z.ZodError) {
          validationFeedback = zodErr.issues.map(i =>
            `${i.path.length > 0 ? i.path.join('.') + ': ' : ''}${i.message}`
          ).join('\n');
          if (attempt < QUALITY_GATE_MAX_RETRIES) continue;
          throw new NonRetriableError(`Script validation failed:\n${validationFeedback}`);
        }
        throw zodErr;
      }

      const captionValidation = validateAllCaptions(
        validated.shots.map(s => ({ caption_text: s.caption_text, spoken_text: s.spoken_text })),
        getCaptionStyle(aesthetic.id),
      );
      if (!captionValidation.valid) {
        validationFeedback = captionValidation.errors.join('\n');
        if (attempt < QUALITY_GATE_MAX_RETRIES) continue;
        throw new NonRetriableError(`Caption validation failed:\n${validationFeedback}`);
      }

      const score = await step.run(`score-script-${attempt}`, () =>
        scoreScript(validated, reserved.research_context, niche, profile.minQualityScore)
      );

      if (score.overall > bestScoreValue) {
        bestScoreValue = score.overall;
        bestValidatedScript = validated;
      }

      const passesFloor = score.overall >= profile.minQualityScore;
      if (score.approved && passesFloor) {
        return {
          script: buildFinalHistoryScript(validated, expConfig, profile.preferredVoice),
          topic: reserved.topic,
          formatTemplate: 'HISTORY_STORY',
        };
      }

      lastScore = score;
      validationFeedback = `Quality Gate Failed (score=${score.overall}). Issues: ${score.issues.join(' | ')}`;
    }

    if (bestValidatedScript) {
      console.warn(`[QualityGate] Adopting best candidate (score=${bestScoreValue}) for delivery.`);
      return {
        script: buildFinalHistoryScript(bestValidatedScript, expConfig, profile.preferredVoice),
        topic: reserved.topic,
        formatTemplate: 'HISTORY_STORY',
      };
    }

    if (lastScore) {
      throw new NonRetriableError(`Script generation failed after all retries: ${lastScore.issues.join(' | ')}`);
    }
    throw new NonRetriableError('Script generation failed after all retries');
  } catch (err) {
    await step.run('release-topic', () => releaseTopic(reserved.id));
    throw err;
  }
}
