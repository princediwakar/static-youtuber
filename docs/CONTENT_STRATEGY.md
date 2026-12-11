# Overhauled Channel Roster & Content Strategy

Five distinct channels powered by two proven, zero-slop visual & narrative engines (`finn-vox-maps` and `ai-history-shorts`). Built to eliminate the visual fatigue, B2B lecture tone, and static-slideshow drop-off that killed viewership.

---

## Engine Split

| Channel (`account_id`) | Engine | Niche Focus | Visual & Audio Signature | Duration & Pacing |
|---|---|---|---|---|
| **Canvas Center** (`canvas_center`) | **Vox Maps** (`finn-vox-maps`) | Geopolitics, Chokepoints, Borders, Infrastructure & Resource Maps | 3D tilted Esri `World_Imagery`, `World_Shaded_Relief` ivory paper atlas, Wikimedia Commons archival photo split-screens, kinetic word highlight boxes, glowing routes, climax typography; 102 BPM Rhodes/marimba minor-9th bed + paper/tick/boom foley; calm American narrator (`1.13x`) | **30–40s** (65–95 words, 6–8 dynamic WebGL/photo cuts every 2.5–5.5s) |
| **Canvas Area** (`canvas_area`) | **AI History Shorts** (`ai-history-shorts`) | Obscure Historical Cons, Forged Documents & Audacious Heists | Bold graphic cel-shaded 2D painted animation (`history-painted-2d`), consistent cast bible, dynamic camera push/pan/drift, 2-word `#F4C430` mustard-yellow centered low captions; calm British narrator (`1.08x`); subtle documentary music bed (`-14.5 LUFS`) | **75–95s** (220–250 words, 26–32 rapid cuts every 1.5–3s) |
| **Canvas Base** (`canvas_base`) | **AI History Shorts** (`ai-history-shorts`) | Impossible True Survival & Wartime Animal/Human Heroes | Same `history-painted-2d` cel-shaded world, 2-word `#F4C430` captions, `1.08x` British narrator | **75–95s** (220–250 words, 26–32 cuts) |
| **Canvas Station** (`canvas_station`) | **AI History Shorts** (`ai-history-shorts`) | Secret Operations, Cold War Espionage & Forgotten Inventions | Same `history-painted-2d` cel-shaded world, 2-word `#F4C430` captions, `1.08x` British narrator | **75–95s** (220–250 words, 26–32 cuts) |
| **The Clinic Playbook** (`clinic_playbook`) | **AI History Shorts** (`ai-history-shorts`) | Bizarre True Medical History & Shocking Historical Surgeries | Same `history-painted-2d` cel-shaded world (strict PG-13, zero gore), 2-word `#F4C430` captions, `1.08x` British narrator | **75–95s** (220–250 words, 26–32 cuts) |

---

## Mandatory Format Rules

### `finn-vox-maps` (`canvas_center`)
1. **Calm journalistic tone**: Zero YouTube hype, zero exclamation marks.
2. **5 Authentic Vox Modes**:
   - Mode A: 3D tilted satellite + shallow DoF tilt-shift + glowing border + `0.0px` projected pins
   - Mode B: Printed-atlas ivory paper cartography + Esri `World_Shaded_Relief` multiply hillshade + tilted black-strip labels
   - Mode C: Wikimedia Commons archival photo split-screen + word-by-word kinetic highlight boxes
   - Mode D: Desaturated monochrome relief + crisp `2.6px` glowing white routes + timed city pins
   - Mode E: Massive editorial climax typography (`$10 trillion`) over crimson-washed satellite zoom
3. **Anti-slop cartography**: Wide bleed padding (`+8°` to `+15°`) on every bounding box so steep 3D camera pitch never exposes a sky edge or tile seam; `2048×2048` power-of-two WebGL textures; local HTTP server during Chromium WebGL capture.
4. **Audio**: `atempo=1.13`, `highpass=f=75`, `+2.2dB` presence at `3.2kHz`, `2.5:1` compression, `-15 LUFS`, `silencedetect` + Whisper word alignment, 102 BPM Rhodes/marimba minor-9th bed + beat-synced paper flips, pin ticks, and climax sub-boom.

### `ai-history-shorts` (`canvas_area`, `canvas_base`, `canvas_station`, `clinic_playbook`)
1. **The 3 Story Checks**: (1) 100% true and backed by Wikipedia/archive, (2) almost nobody knows it, (3) one visual moment sounds impossible at second 0.
2. **Fact-checking**: Never invent facts. Prefix any debated/legendary claim with `"They say"`.
3. **Second-0 mid-action drop-in**: Start mid-scene on the impossible visual beat with zero intro, zero title card, zero preamble.
4. **Pacing**: 220–250 words, present tense, short punchy sentences (7–9 words avg), 26–32 shots changing every 1.5–3s with dynamic camera motion.
5. **Second-15 curiosity beat**: Sharp question or reveal pivot around words 35–50.
6. **Hold the hero's name**: Introduce roughly 1/3 in (words 65–85), and **never name the hero in the title**.
7. **Hard-stop ending**: One line of irony or modern tie-in, ending dead within 1s of last word (zero outro, zero CTA).
8. **Title formula**: 5–8 words, Title Case, one emoji at the end, hero unnamed (e.g., `"The Bear Who Fought In World War II 🐻"`).
9. **Captions**: Whole-card **2-word captions**, mustard yellow `#F4C430`, black stroke `#111111` width `6`, heavy geometric sans-serif `fontSize: 76` on `1080×1920`, centered horizontally and positioned low (~80% down).
