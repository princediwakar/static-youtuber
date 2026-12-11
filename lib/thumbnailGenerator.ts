// Path: lib/thumbnailGenerator.ts
import { generateImage } from './cloudflareAi';
import { THUMBNAIL_WIDTH, THUMBNAIL_HEIGHT, AESTHETICS, NICHE_PROFILES, DEFAULT_NICHE_PROFILE } from './constants';

export function buildThumbnailPrompt(
  rawThumbnailPrompt: string,
  niche: string,
): string {
  const profile = NICHE_PROFILES[niche] ?? DEFAULT_NICHE_PROFILE;
  const aesthetic = AESTHETICS[profile.aestheticId] ?? AESTHETICS['history-painted-2d'];

  return `${aesthetic.thumbnailPrefix}${rawThumbnailPrompt}

THUMBNAIL COMPOSITION RULES:
- Single, dominant focal point with clear foreground/background depth.
- Clean negative space near the bottom third for overlay legibility.
- CRITICAL: NO text, watermarks, logos, numbers, or lettering anywhere in the artwork.`;
}

function stripNonAsciiEmoji(text: string): string {
  return text.replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, '').replace(/\s+/g, ' ').trim();
}

function wordWrap(text: string, maxChars = 24, maxLines = 2): string[] {
  const words = text.split(' ');
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    if (lines.length >= maxLines) break;
    if (word.length > maxChars) {
      if (current.trim()) lines.push(current.trim());
      if (lines.length < maxLines) lines.push(word);
      current = '';
      continue;
    }
    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length > maxChars) {
      if (current.trim()) lines.push(current.trim());
      current = word;
    } else {
      current = candidate;
    }
  }
  if (current.trim() && lines.length < maxLines) lines.push(current.trim());
  return lines;
}

async function addTextOverlay(imageBuffer: Buffer, title: string, width: number, height: number): Promise<Buffer> {
  try {
    const sharpModule = await import('sharp');
    const sharp = (sharpModule as any).default || sharpModule;

    const cleanTitle = stripNonAsciiEmoji(title);
    const displayTitle = cleanTitle.length > 52 ? cleanTitle.substring(0, 49) + '…' : cleanTitle;
    const maxCharsPerLine = Math.floor(width / (height > width ? 32 : 22));
    const lines = wordWrap(displayTitle, maxCharsPerLine, 2);

    const lineHeight = Math.round(height * 0.10);
    const fontSize = Math.round(height * 0.075);
    const yStart = height * 0.78;

    const svgLines = lines.map((line, i) => {
      const y = yStart + i * lineHeight;
      return `
        <text
          x="50%"
          y="${y}"
          text-anchor="middle"
          dominant-baseline="middle"
          font-family="Montserrat, Inter, system-ui, -apple-system, sans-serif"
          font-size="${fontSize}"
          font-weight="800"
          fill="#F4C430"
          stroke="#111111"
          stroke-width="6"
          stroke-linejoin="round"
          paint-order="stroke"
          letter-spacing="-0.5"
        >${escapeXml(line)}</text>`;
    });

    const svg = `<svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg">${svgLines.join('')}</svg>`;

    return await sharp(imageBuffer)
      .resize(width, height, { fit: 'cover', position: 'centre' })
      .composite([{ input: Buffer.from(svg), blend: 'over' }])
      .jpeg({ quality: 92 })
      .toBuffer();
  } catch (err: any) {
    console.warn(`[Thumbnail] sharp processing failed (${err.message}). Using raw image buffer.`);
    return imageBuffer;
  }
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export async function generateThumbnail(
  title: string,
  rawThumbnailPrompt: string,
  niche: string,
  width: number = THUMBNAIL_WIDTH,
  height: number = THUMBNAIL_HEIGHT,
): Promise<Buffer> {
  console.log(`[Thumbnail] Generating for: "${title}" (${width}×${height})`);
  const fullPrompt = buildThumbnailPrompt(rawThumbnailPrompt, niche);
  const rawBuffer = await generateImage(fullPrompt, width, height, 8);
  const withText = await addTextOverlay(rawBuffer, title, width, height);
  console.log(`[Thumbnail] Generated: ${(withText.length / 1024).toFixed(0)} KB`);
  return withText;
}
