// lib/viralContentEngine.ts
/**
 * Viral Content Engine
 *
 * Enforces strict story-quality gates (ai-history-shorts 3 checks & finn-vox-maps
 * geopolitical chokepoint rules) and provides autonomous topic synthesis so the
 * pipeline NEVER posts boring B2B/advisory content or textbook staples.
 */

import { chatCompletion, extractJson } from './llm';
import { getChannelEngine } from './constants';

export interface ChannelEditorialProfile {
  name: string;
  engine: 'vox-maps' | 'history-shorts';
  theme: string;
  coreHook: string;
  forbiddenTopics: string[];
  mandatoryElements: string[];
  exampleWinners: string[];
}

export const CHANNEL_EDITORIAL_PROFILES: Record<string, ChannelEditorialProfile> = {
  canvas_center: {
    name: 'Canvas Center (Vox Maps)',
    engine: 'vox-maps',
    theme: 'Geopolitical Chokepoints, Disputed Borders, Resource Maps & Strategic Corridors',
    coreHook: 'Pair a concrete map boundary or physical bottleneck with one staggering real-world economic or strategic number.',
    forbiddenTopics: ['business', 'accounting', 'taxes', 'leases', 'marketing', 'software tools', 'clinics', 'self-help'],
    mandatoryElements: ['specific geographic coordinates/region', 'verified global percentage or dollar figure', 'physical terrain or route contrast'],
    exampleWinners: [
      "Taiwan Strait — The $10 Trillion Chip Chokepoint",
      "Strait of Hormuz — The 21-Mile Oil Chokepoint",
      "Undersea Cables — 99% of the Internet on Ocean-Floor Glass",
      "Suez Canal — How One Ship Froze $9.6 Billion a Day",
    ],
  },
  canvas_area: {
    name: 'Canvas Area (History Shorts)',
    engine: 'history-shorts',
    theme: 'Obscure Historical Cons, Forged Documents & Audacious Heists',
    coreHook: 'Drop straight into the impossible moment of the con or heist at second 0 with zero preamble.',
    forbiddenTopics: ['general budgeting', 'how to invest', 'accounting tutorials', 'small business tips', 'well-known textbook wars'],
    mandatoryElements: ['100% true Wikipedia/archive source', 'almost nobody knows it', 'impossible visual beat at second 0', 'hero unnamed in title'],
    exampleWinners: [
      "The Man Who Sold The Eiffel Tower Twice 🗼",
      "The Fake Banker Who Printed A Country's Money 💵",
      "The Painter Who Forged Museums For Nazis 🎨",
    ],
  },
  canvas_base: {
    name: 'Canvas Base (History Shorts)',
    engine: 'history-shorts',
    theme: 'True Wartime Heroes, Animal Soldiers & Impossible Survival',
    coreHook: 'Open mid-scene on the single visual beat that sounds completely made up (like a bear carrying artillery shells).',
    forbiddenTopics: ['motivational self-help', 'morning routines', 'productivity tips', 'corporate resilience'],
    mandatoryElements: ['100% true Wikipedia/archive source', 'almost nobody knows it', 'impossible visual beat at second 0', 'hero unnamed in title'],
    exampleWinners: [
      "The Bear Who Fought In World War II 🐻",
      "The Girl Who Fell Two Miles Alone 🌿",
      "The Diver Who Lived Without Air 🌊",
    ],
  },
  canvas_station: {
    name: 'Canvas Station (History Shorts)',
    engine: 'history-shorts',
    theme: 'Forgotten Espionage, Secret Wartime Operations & Lost Tech Lore',
    coreHook: 'Start on the weirdest physical artifact, broadcast, or operation in motion before explaining who built it.',
    forbiddenTopics: ['how to code', 'software product demos', 'upload scripts', 'API tutorials', 'SaaS ads'],
    mandatoryElements: ['100% true Wikipedia/archive source', 'almost nobody knows it', 'impossible visual beat at second 0', 'hero unnamed in title'],
    exampleWinners: [
      "The Typo That Stopped A Billion Dollar Heist 🏦",
      "The Radio That Never Stopped Broadcasting 📻",
      "The Pigeon That Saved Two Hundred Soldiers 🕊️",
    ],
  },
  clinic_playbook: {
    name: 'The Clinic Playbook (History Shorts)',
    engine: 'history-shorts',
    theme: 'True Medical Miracles, Bizarre Historical Cases & Forgotten Pioneers',
    coreHook: 'Open mid-scene on an unbelievable historical medical dilemma (strictly PG-13, zero gore).',
    forbiddenTopics: ['clinic leases', 'UPI reconciliation', 'appointment booking software', 'staff hiring tips', 'consultation fees'],
    mandatoryElements: ['100% true Wikipedia/archive source', 'almost nobody knows it', 'impossible visual beat at second 0', 'hero unnamed in title'],
    exampleWinners: [
      "The Doctor Who Operated On Himself In Antarctica ❄️",
      "The Town That Danced Until They Collapsed 💃",
      "The Surgery With Three Hundred Percent Mortality 🩺",
    ],
  },
};

// ─── Content Boringness Filter ────────────────────────────────────────────────

const BANNED_PATTERNS = [
  /\bconsultation fee\b/i,
  /\bclinic lease\b/i,
  /\breconciliation\b/i,
  /\bcommercial real estate\b/i,
  /\bappointment-first\b/i,
  /\bsoftware uploader\b/i,
  /\byoutube metadata\b/i,
  /\bwriting youtube titles\b/i,
  /\bwrite titles\b/i,
  /\bapprentice as a subcontractor\b/i,
  /\btax advice\b/i,
  /\bllc vs s-corp\b/i,
  /\bcompeting on price\b/i,
  /\btime management\b/i,
  /\bbusiness structure\b/i,
  /\bhow to hire\b/i,
  /\bcontent creator\b/i,
  /\bcontent creation\b/i,
  /\bautomated metadata\b/i,
  /\bmarketing strategy\b/i,
  /\bworkflow breakdown\b/i,
  /\bplaylist organization\b/i,
];

export function isContentInteresting(topic: string, context?: string): { isInteresting: boolean; reason?: string } {
  const combined = `${topic} ${context || ''}`;

  for (const pattern of BANNED_PATTERNS) {
    if (pattern.test(combined)) {
      return {
        isInteresting: false,
        reason: `Matched banned boring pattern: ${pattern.toString()}`,
      };
    }
  }

  // Must have rich factual context (>120 chars) and concrete specificity (dates, numbers, geography, or story stakes)
  const contextText = (context || '').trim();
  if (contextText.length >= 120 && /\b(1[0-9]{3}|20[0-2][0-9]|\d+%|\$\d+)/.test(contextText)) {
    return { isInteresting: true };
  }

  const curiositySignals = [
    /\b(mystery|secret|only|never|impossible|shortest|longest|deadliest|bizarre|curious|unclaimed|disaster|heist|swindle|stole|vanished|trapped|fell|survived|miracle|hack|glitch|plague|poison|submerged|banned|forbidden|anomaly|accident|surgery|mortality|brain|epidemic|crash|collapsed|exploded|unsolved|radiation|lethal|fatal|killed|destroyed|weapon|malware|radioactive|catastrophe|extreme|frozen|buried|lost|robbery|scandal|fraud|shocking|unbelievable|miraculous|escape|strangest|strange|border|island|strait|canal|chokepoint|trillion|billion|million|bear|pigeon|forged|sold|operated|danced|soldier|spy|submarine|antimatter|vault|exclave|dam|cable|desert|ice)\b/i,
    /(?:\$|₹|€|£)\s*\d+/i,
    /\b\d+(?:,\d+)*(?:\.\d+)?%/i,
    /\b\d+(?:,\d+)*(?:\.\d+)?\s*(?:billion|million|trillion|k|m|b|thousand|days?|hours?|miles?|percent|feet|years?|mins?|minutes?|tons?|meters?|km|degrees?)\b/i,
  ];

  const hasSignal = curiositySignals.some(s => s.test(combined));
  if (!hasSignal) {
    return {
      isInteresting: false,
      reason: 'Lacks concrete historical/geographic specificity, numbers, or narrative hook.',
    };
  }

  return { isInteresting: true };
}

// ─── Autonomous Viral Topic Generator ─────────────────────────────────────────

export async function generateAutonomousViralTopic(
  niche: string,
  accountId: string,
): Promise<{ topic: string; research_context: string }> {
  const profile = CHANNEL_EDITORIAL_PROFILES[accountId] ?? CHANNEL_EDITORIAL_PROFILES.canvas_base;
  const engine = getChannelEngine(accountId);

  console.log(`[ViralContentEngine] Synthesizing fresh ${engine} topic for [${accountId}] (${profile.theme})...`);

  const prompt = engine === 'vox-maps'
    ? `You are the senior cartography and geopolitics producer for a Vox / Johnny Harris documentary map channel.
Pick ONE real, high-stakes geographic chokepoint, disputed border, global infrastructure corridor, or resource anomaly.

CHANNEL PROFILE: ${profile.name}
THEME: ${profile.theme}
PROVEN BLUEPRINT EXAMPLES:
${profile.exampleWinners.map(w => `- ${w}`).join('\n')}

MANDATORY RULES:
- Must be 100% real and verifiable.
- Must center on physical geography (a strait, canal, island, border, undersea cable, mountain pass, or resource basin) with real percentages, dollar figures, and countries involved.
- Calm, curious journalistic framing — NO exclamation marks, NO clickbait hype.

OUTPUT STRICT JSON ONLY:
{
  "topic": "Concise 5-9 word Vox-style title (e.g. 'The 21-Mile Chokepoint Controlling Global Oil')",
  "research_context": "2-3 dense factual paragraphs including exact lat/lon bounds or region names, key countries, verified global stats (%, $, tonnage), real historical/geopolitical trigger, and 1-2 scale comparisons."
}`
    : `You are the lead researcher for a viral painted-2D AI History Shorts channel.
Select ONE true historical story that passes ALL 3 CHECKS:
1. IT IS TRUE: backed by Wikipedia or a reliable historical archive.
2. ALMOST NOBODY KNOWS IT: skip textbook staples everyone knows (no Titanic, no Moon Landing, no Napoleon Waterloo).
3. ONE MOMENT SOUNDS IMPOSSIBLE: contains a single jaw-dropping visual beat that stops a viewer cold at second 0.

CHANNEL PROFILE: ${profile.name}
THEME: ${profile.theme}
EXAMPLE TITLES (5-8 words, Title Case, 1 emoji at end, HERO UNNAMED):
${profile.exampleWinners.map(w => `- ${w}`).join('\n')}

STRICT FORBIDDEN CONTENT:
${profile.forbiddenTopics.map(f => `- ${f}`).join('\n')}
- NEVER put the hero's proper name in the title.
- NEVER invent facts. If a detail is legendary or debated, explicitly note it in research_context so the writer prefixes it with "They say".

OUTPUT STRICT JSON ONLY:
{
  "topic": "5 to 8 words, Title Case, hero UNNAMED, ending with one fitting emoji (no #Shorts tag)",
  "research_context": "3 dense paragraphs packed with exact dates, full names, locations, numbers, the impossible second-0 visual moment, where the story started, and a modern tie-in or ironic ending. Include Wikipedia/archive grounding."
}`;

  try {
    const response = await chatCompletion(
      [{ role: 'user', content: prompt }],
      { temperature: 0.85, maxTokens: 1000, responseJson: true, timeout: 120_000 }
    );

    if (!response) {
      throw new Error('[ViralContentEngine] LLM returned empty response for autonomous topic');
    }

    const parsed = extractJson(response) as Record<string, unknown>;
    const topic = String(parsed?.topic || '').trim().replace(/\s*#shorts\b/gi, '').trim();
    const research_context = String(parsed?.research_context || '').trim();

    if (!topic || !research_context) {
      throw new Error('Missing topic or research_context fields');
    }

    console.log(`[ViralContentEngine] Generated ${engine} topic: "${topic}"`);
    return { topic, research_context };
  } catch (err: any) {
    console.error('[ViralContentEngine] Autonomous topic generation failed, using emergency fallback:', err.message);
    return getEmergencyFallbackTopic(accountId);
  }
}

// ─── Bulletproof Fallback Topics ──────────────────────────────────────────────

const EMERGENCY_TOPIC_BANK: Record<string, Array<{ topic: string; research_context: string }>> = {
  canvas_center: [
    {
      topic: 'Taiwan Strait — The $10 Trillion Chip Chokepoint',
      research_context:
        "Taiwan sits 100 miles off China's coast and is smaller than the US state of Maryland. Inside the single city of Hsinchu, TSMC manufactures roughly 92% of the world's most advanced sub-5nm microchips powering Nvidia GPUs, iPhones, and frontier AI systems. Bloomberg Economics estimates that a blockade or closure of the Taiwan Strait would wipe out roughly $10 trillion — about 10% of global GDP — almost overnight. Key map bounds: Taiwan Strait (108..134E, 14..34N), Hsinchu (118.2..124.2E, 22.4..26.8N), Pacific corridor (75..290E, -24..72N). Source: https://en.wikipedia.org/wiki/TSMC",
    },
    {
      topic: 'Strait of Hormuz — The 21-Mile Oil Chokepoint',
      research_context:
        "Roughly 20% of the entire planet's petroleum and liquefied natural gas squeezes through the Strait of Hormuz between Iran and Oman — a shipping lane whose navigable channels narrow to just 21 miles wide (roughly the length of Manhattan). Around 20 million barrels of crude pass daily toward Asia and Europe. Any closure would spike crude toward $150 per barrel and freeze global energy supply chains. Key map bounds: Persian Gulf (44..66E, 18..34N), Hormuz zoom (53.5..58.5E, 24.5..28.0N). Source: https://en.wikipedia.org/wiki/Strait_of_Hormuz",
    },
  ],
  canvas_area: [
    {
      topic: 'The Man Who Sold The Eiffel Tower Twice 🗼',
      research_context:
        "In May 1925, Austro-Hungarian con artist Victor Lustig read a Paris newspaper article about how expensive it was to maintain the Eiffel Tower. Posing as Deputy Director General of the Ministry of Posts and Telegraphs on forged government stationery, Lustig invited six scrap metal dealers to a secret meeting at the Hotel de Crillon. He claimed Paris was secretly selling the 7,300-ton iron tower for scrap. Dealer Andre Poisson fell for it and paid both the purchase price and a hefty bribe in cash. Too humiliated to go to the police, Poisson stayed silent — so Lustig returned to Paris months later and tried to sell the tower a second time. Source: https://en.wikipedia.org/wiki/Victor_Lustig",
    },
  ],
  canvas_base: [
    {
      topic: 'The Bear Who Fought In World War II 🐻',
      research_context:
        "In 1942 in Iran, a barefoot boy found an orphaned Syrian brown bear cub whose mother had been shot by hunters, and traded him to Polish soldiers of the 2nd Corps for a few tins of meat. The soldiers named him Wojtek, raised him on condensed milk from an empty vodka bottle, and taught him to wrestle and salute. When the unit boarded a British troop ship in Egypt bound for Italy, pets were banned — so the Poles officially enlisted Wojtek as Private with his own pay book, serial number, and rations. During the brutal Battle of Monte Cassino in 1944, Wojtek carried heavy crates of artillery shells to the front lines without dropping a single one. Promoted to Corporal, he retired to Edinburgh Zoo after the war, where a bronze statue of him still stands today. Source: https://en.wikipedia.org/wiki/Wojtek_(bear)",
    },
  ],
  canvas_station: [
    {
      topic: 'The Typo That Stopped A Billion Dollar Heist 🏦',
      research_context:
        "In February 2016, state-sponsored hackers breached Bangladesh Bank's internal network and sent 35 fraudulent SWIFT transfer instructions totaling $951 million to the Federal Reserve Bank of New York. Four transfers totaling $81 million cleared into Manila casinos. On the fifth instruction for $20 million meant for a Sri Lankan non-profit, the hackers misspelled 'foundation' as 'fandation'. Routing clerks at Deutsche Bank flagged the typo and froze the remaining $850 million in pending transfers — turning a single spelling mistake into the difference between an $81 million breach and a $1 billion catastrophe. Source: https://en.wikipedia.org/wiki/Bangladesh_Bank_robbery",
    },
  ],
  clinic_playbook: [
    {
      topic: 'The Doctor Who Operated On Himself In Antarctica ❄️',
      research_context:
        "In April 1961, 27-year-old Soviet physician Leonid Rogozov was the only doctor among 13 men stationed at Novolazarevskaya Station in Antarctica during polar winter. Cut off from ships and planes by raging blizzards, Rogozov woke with acute appendicitis, fever, and dangerous abdominal pain. Knowing a rupture would kill him, he planned his own surgery. Using local novocaine, a small mirror held by a meteorologist, and a mechanic handing him instruments, Rogozov stayed awake for 1 hour and 45 minutes, removed his own inflamed appendix, stitched himself shut, and returned to full duty two weeks later. Source: https://en.wikipedia.org/wiki/Leonid_Rogozov",
    },
  ],
};

function getEmergencyFallbackTopic(accountId: string): { topic: string; research_context: string } {
  const list = EMERGENCY_TOPIC_BANK[accountId] || EMERGENCY_TOPIC_BANK.canvas_base;
  return list[Math.floor(Math.random() * list.length)];
}
