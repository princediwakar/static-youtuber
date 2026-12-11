// lib/captionValidator.ts
import { CAPTION_MAX_CHARS_PER_LINE, CAPTION_MAX_CHARS } from './constants';

export type CaptionValidationResult = {
  valid: boolean;
  warnings: string[];
  errors: string[];
};

export type CaptionWidthLimits = {
  maxCharsPerLine: number;
  maxChars: number;
  /** Maximum word count per shot. Defaults to 25 (shorts). Long-form uses 20. */
  maxWords?: number;
};

const DEFAULT_WIDTH_LIMITS: CaptionWidthLimits = {
  maxCharsPerLine: CAPTION_MAX_CHARS_PER_LINE,
  maxChars: CAPTION_MAX_CHARS,
};

type Shot = {
  caption_text: string;
  index: number;
};

function simulateWordWrap(text: string, maxCharsPerLine: number): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length > maxCharsPerLine) {
      if (current) lines.push(current);
      current = word;
    } else {
      current = candidate;
    }
  }
  if (current) lines.push(current);
  return lines;
}

function stripDirectorTags(text: string): string {
  return text.replace(/\[.*?\]\s*/g, '').trim();
}

export function validateShotCaption(
  shot: Shot,
  widthLimits: CaptionWidthLimits = DEFAULT_WIDTH_LIMITS,
): CaptionValidationResult {
  const { maxCharsPerLine, maxChars } = widthLimits;
  const warnings: string[] = [];
  const errors: string[] = [];

  const cleaned = stripDirectorTags(shot.caption_text);
  if (cleaned !== shot.caption_text) {
    warnings.push(`Shot ${shot.index}: contained director tags — stripped before caption render.`);
  }

  const words = cleaned.split(/\s+/).filter(Boolean);

  const overflowWords = words.filter(w => w.length > maxCharsPerLine);
  if (overflowWords.length > 0) {
    errors.push(
      `Shot ${shot.index}: words exceed caption width (${maxCharsPerLine} chars): ` +
      overflowWords.map(w => `"${w}" (${w.length})`).join(', ')
    );
  }

  if (cleaned.length > maxChars) {
    warnings.push(`Shot ${shot.index}: ${cleaned.length} chars — exceeds ${maxChars} char limit.`);
  }

  const maxWords = widthLimits.maxWords ?? 25;
  const warnWords = maxWords > 18 ? maxWords - 3 : 12;
  if (words.length > maxWords) {
    warnings.push(`Shot ${shot.index}: ${words.length} words — exceeds ${maxWords} target.`);
  } else if (words.length > warnWords) {
    warnings.push(`Shot ${shot.index}: ${words.length} words — target ≤${warnWords}.`);
  }

  const lines = simulateWordWrap(cleaned, maxCharsPerLine);
  if (lines.length > 4) {
    errors.push(`Shot ${shot.index}: wraps to ${lines.length} caption lines — max is 4.`);
  } else if (lines.length >= 3) {
    warnings.push(`Shot ${shot.index}: wraps to ${lines.length} caption lines — consider shortening.`);
  }

  if (/[<>{}[\]|\\]/.test(shot.caption_text)) {
    warnings.push(`Shot ${shot.index}: contains special characters that may affect TTS rendering.`);
  }

  return {
    valid: errors.length === 0,
    warnings,
    errors,
  };
}

export function validateAllCaptions(
  shots: Array<{ caption_text: string; spoken_text?: string }>,
  widthLimits: CaptionWidthLimits = DEFAULT_WIDTH_LIMITS,
): CaptionValidationResult {
  const allWarnings: string[] = [];
  const allErrors: string[] = [];
  const seenCaptions = new Set<string>();
  const seenSpoken = new Set<string>();

  shots.forEach((shot, i) => {
    const normCaption = stripDirectorTags(shot.caption_text).toLowerCase().replace(/[^a-z0-9]/g, '');
    if (normCaption.length > 10) {
      if (seenCaptions.has(normCaption)) {
        allErrors.push(`Shot ${i + 1}: EXACT DUPLICATE CAPTION. Advance the narrative, never repeat phrases to pad the shot count.`);
      }
      seenCaptions.add(normCaption);
    }

    if (shot.spoken_text) {
      const normSpoken = stripDirectorTags(shot.spoken_text).toLowerCase().replace(/[^a-z0-9]/g, '');
      if (normSpoken.length > 10) {
        if (seenSpoken.has(normSpoken)) {
          allErrors.push(`Shot ${i + 1}: EXACT DUPLICATE SPOKEN TEXT. Every shot must contain unique text.`);
        }
        seenSpoken.add(normSpoken);
      }
    }

    const result = validateShotCaption({ caption_text: shot.caption_text, index: i + 1 }, widthLimits);
    allWarnings.push(...result.warnings);
    allErrors.push(...result.errors);
  });

  if (allWarnings.length > 0) {
    console.warn('[CaptionValidator] Warnings:\n' + allWarnings.map(w => `  ⚠ ${w}`).join('\n'));
  }

  if (allErrors.length > 0) {
    console.error('[CaptionValidator] Errors (will block generation):\n' + allErrors.map(e => `  ✗ ${e}`).join('\n'));
  }

  return {
    valid: allErrors.length === 0,
    warnings: allWarnings,
    errors: allErrors,
  };
}
