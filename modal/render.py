# Path: modal/render.py
import modal
import os
import sys
import subprocess
import urllib.request
from urllib.error import HTTPError
import re
import shutil
from typing import Optional, Dict, List, Any
from concurrent.futures import ThreadPoolExecutor
from fastapi import Request, HTTPException

image = (
    modal.Image.debian_slim(python_version="3.11")
    .apt_install(
        "ffmpeg",
        "fontconfig",
        "curl",
        "chromium",
        "fonts-liberation",
        "fonts-dejavu-core",
        "ca-certificates",
    )
    .pip_install(
        "playwright",
        "openai-whisper",
        "whisper-timestamped",
        "requests",
        "cloudinary",
        "fastapi",
        "fonttools",
    )
    .run_commands(
        "mkdir -p /opt/vox_assets",
        "curl -L -o /opt/vox_assets/three.min.js 'https://cdn.jsdelivr.net/npm/three@0.128.0/build/three.min.js'",
        "python3 -c \"import json, urllib.request; url='https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_50m_admin_0_countries.geojson'; data=json.load(urllib.request.urlopen(url, timeout=60)); rnd=lambda c: [round(c[0],2), round(c[1],2)] if isinstance(c[0], (int,float)) else [rnd(x) for x in c]; out=[{'n':f['properties'].get('ADMIN',''),'i':f['properties'].get('ISO_A3',''),'t':f['geometry']['type'],'c':rnd(f['geometry']['coordinates'])} for f in data['features'] if f.get('geometry')]; open('/opt/vox_assets/world_data.js','w').write('window.WORLD_GEO='+json.dumps(out,separators=(',',':'))+';')\"",
    )
    .run_commands(
        "mkdir -p /usr/share/fonts/truetype/montserrat",
        "curl -L -o /usr/share/fonts/truetype/montserrat/Montserrat-Bold.ttf 'https://github.com/JulietaUla/Montserrat/raw/master/fonts/ttf/Montserrat-Bold.ttf'",
    )
    .run_commands(
        "mkdir -p /tmp/fontbuild /usr/share/fonts/truetype/custom",
        "curl -L -o /tmp/fontbuild/SpaceGrotesk.ttf 'https://raw.githubusercontent.com/google/fonts/main/ofl/spacegrotesk/SpaceGrotesk%5Bwght%5D.ttf'",
        "curl -L -o /tmp/fontbuild/Cinzel.ttf 'https://raw.githubusercontent.com/google/fonts/main/ofl/cinzel/Cinzel%5Bwght%5D.ttf'",
        "curl -L -o /tmp/fontbuild/BigShouldersStencilDisplay.ttf 'https://raw.githubusercontent.com/google/fonts/main/ofl/bigshouldersstencildisplay/BigShouldersStencilDisplay%5Bwght%5D.ttf'",
        "curl -L -o /tmp/fontbuild/Fraunces.ttf 'https://raw.githubusercontent.com/google/fonts/main/ofl/fraunces/Fraunces%5BSOFT,WONK,opsz,wght%5D.ttf'",
        "curl -L -o /usr/share/fonts/truetype/custom/Anton-Regular.ttf 'https://raw.githubusercontent.com/google/fonts/main/ofl/anton/Anton-Regular.ttf'",
        "curl -L -o /usr/share/fonts/truetype/custom/Inter-Bold.ttf 'https://raw.githubusercontent.com/google/fonts/main/ofl/inter/static/Inter-Bold.ttf'",
        "fonttools varLib.instancer /tmp/fontbuild/SpaceGrotesk.ttf wght=700 --update-name-table -o /usr/share/fonts/truetype/custom/SpaceGrotesk-Bold.ttf",
        "fonttools varLib.instancer /tmp/fontbuild/Cinzel.ttf wght=900 --update-name-table -o /usr/share/fonts/truetype/custom/Cinzel-Black.ttf",
        "fonttools varLib.instancer /tmp/fontbuild/BigShouldersStencilDisplay.ttf wght=700 --update-name-table -o /usr/share/fonts/truetype/custom/BigShouldersStencilDisplay-Bold.ttf",
        "fonttools varLib.instancer /tmp/fontbuild/Fraunces.ttf wght=900 opsz=72 SOFT=0 WONK=1 --update-name-table -o /usr/share/fonts/truetype/custom/Fraunces-Black.ttf",
        "fc-cache -f -v",
    )
    .add_local_file("templates/vox_dynamic_template.html", "/opt/vox_assets/vox_dynamic_template.html")
    .add_local_file("modal/vox_engine.py", "/opt/vox_assets/vox_engine.py")
)

app = modal.App("slideshow-render", image=image)

FPS = 30

# Default matches ai-history-shorts exact caption spec:
# 2-word mustard yellow #F4C430, black stroke #111111 width 6, Montserrat size 76, ~80% down.
DEFAULT_CAPTION_STYLE = {
    "fontFamily": "Montserrat",
    "textColor": "#F4C430",
    "strokeColor": "#111111",
    "fontSize": 76,
    "marginV": 320,
    "outlineWidth": 6,
    "wordsPerCard": 2,
    "revealMode": "whole_card",
    "caseMode": "sentence",
}


def get_render_config() -> dict:
    """Return shorts render settings: portrait 1080×1920."""
    return {
        "play_res_x": 1080,
        "play_res_y": 1920,
        "font_size": 76,
        "margin_l": 90,
        "margin_r": 90,
        "margin_v": 320,  # ~80% down on 1920px height (top ≈ 1490)
        "alignment": 2,
        "scale": "1080:1920",
        "size": "1080x1920",
        "cloudinary_folder": "ai-slideshow/rendered",
    }


def format_ass_time(seconds: float) -> str:
    if seconds < 0:
        seconds = 0.0
    hours = int(seconds // 3600)
    minutes = int((seconds % 3600) // 60)
    secs = int(seconds % 60)
    centisecs = int(round((seconds % 1) * 100))
    if centisecs == 100:
        centisecs = 99
    return f"{hours}:{minutes:02d}:{secs:02d}.{centisecs:02d}"


def hex_to_ass_color(hex_color: str, alpha: str = "00") -> str:
    h = (hex_color or "#F4C430").lstrip("#")
    if len(h) != 6:
        h = "F4C430"
    r, g, b = h[0:2], h[2:4], h[4:6]
    return f"&H{alpha}{b}{g}{r}".upper()


def get_audio_duration(path: str) -> float:
    result = subprocess.run(
        [
            "ffprobe",
            "-v",
            "error",
            "-show_entries",
            "format=duration",
            "-of",
            "default=noprint_wrappers=1:nokey=1",
            path,
        ],
        capture_output=True,
        text=True,
        check=True,
        timeout=30,
    )
    return float(result.stdout.strip())


def align_narration(audio_path: str) -> list:
    import whisper_timestamped as whisper

    model = whisper.load_model("small")
    results = whisper.transcribe(model, audio_path, language="en")

    words = []
    for segment in results.get("segments", []):
        for w in segment.get("words", []):
            words.append(w)
    return words


def align_caption_words_to_whisper(
    whisper_words: list,
    shots: list,
    shot_boundaries: Optional[list],
    total_duration: float,
) -> list:
    """
    Map exact author-written `caption_text` tokens onto Whisper word timestamps
    so captions always have 100% accurate historical spellings (names, dates, places)
    while staying millisecond-locked to the spoken audio.
    """
    target_words = []
    for s_idx, shot in enumerate(shots):
        cap_tokens = shot.get("caption_text", "").strip().split()
        spoken_tokens = shot.get("spoken_text", "").strip().split()
        # Use caption_text tokens for display; align using spoken_text clean strings when lengths match
        for w_idx_in_shot, c_tok in enumerate(cap_tokens):
            match_tok = spoken_tokens[w_idx_in_shot] if w_idx_in_shot < len(spoken_tokens) else c_tok
            target_words.append({
                "text": c_tok,
                "clean": re.sub(r"[^a-z0-9]", "", match_tok.lower()),
                "shot_idx": s_idx,
            })

    if not target_words:
        return []

    def is_match(target: str, candidate: str, allow_short: bool = True) -> bool:
        if not target or not candidate:
            return False
        if target == candidate:
            return allow_short or len(target) >= 4
        if len(target) >= 4 and len(candidate) >= 4:
            return target in candidate or candidate in target
        num_t = re.sub(r"[^0-9]", "", target)
        num_c = re.sub(r"[^0-9]", "", candidate)
        return bool(num_t and num_c and num_t == num_c)

    if whisper_words:
        w_idx = 0
        t_idx = 0
        RESYNC_WINDOW = 20
        while t_idx < len(target_words) and w_idx < len(whisper_words):
            t_clean = target_words[t_idx]["clean"]
            w_clean = re.sub(r"[^a-z0-9]", "", whisper_words[w_idx]["text"].lower())

            candidate = w_idx if is_match(t_clean, w_clean) else None
            if candidate is None:
                for look in range(1, RESYNC_WINDOW):
                    if w_idx + look < len(whisper_words):
                        cand_clean = re.sub(r"[^a-z0-9]", "", whisper_words[w_idx + look]["text"].lower())
                        if is_match(t_clean, cand_clean, allow_short=False):
                            candidate = w_idx + look
                            break

            if candidate is not None:
                w = whisper_words[candidate]
                prev_end = 0.0
                for j in range(t_idx - 1, -1, -1):
                    if "end" in target_words[j]:
                        prev_end = target_words[j]["end"]
                        break
                if w["start"] >= prev_end - 0.05 and (w["start"] - prev_end) <= 6.0:
                    target_words[t_idx]["start"] = w["start"]
                    target_words[t_idx]["end"] = w["end"]
                    w_idx = candidate + 1
            t_idx += 1

    # Interpolate any unmatched words cleanly inside their known shot boundary (or total_duration)
    if shot_boundaries and len(shot_boundaries) == len(shots):
        for s_idx in range(len(shots)):
            s_start, s_end = shot_boundaries[s_idx][0], shot_boundaries[s_idx][1]
            s_words = [tw for tw in target_words if tw["shot_idx"] == s_idx]
            if not s_words:
                continue
            for idx, tw in enumerate(s_words):
                if "start" not in tw:
                    prev_t = s_start
                    for k in range(idx - 1, -1, -1):
                        if "end" in s_words[k]:
                            prev_t = s_words[k]["end"]
                            break
                    next_t = s_end
                    next_i = len(s_words)
                    for k in range(idx + 1, len(s_words)):
                        if "start" in s_words[k]:
                            next_t = s_words[k]["start"]
                            next_i = k
                            break
                    span = max(0.08, next_t - prev_t)
                    count = next_i - idx
                    step = span / count
                    tw["start"] = prev_t
                    tw["end"] = min(s_end, prev_t + step)
    else:
        for i in range(len(target_words)):
            if "start" not in target_words[i]:
                prev_t = 0.0
                for j in range(i - 1, -1, -1):
                    if "end" in target_words[j]:
                        prev_t = target_words[j]["end"]
                        break
                next_t = total_duration
                next_i = len(target_words)
                for j in range(i + 1, len(target_words)):
                    if "start" in target_words[j]:
                        next_t = target_words[j]["start"]
                        next_i = j
                        break
                step = max(0.08, next_t - prev_t) / (next_i - i)
                target_words[i]["start"] = prev_t
                target_words[i]["end"] = prev_t + step

    return target_words


def proportional_split(shots: list, total_duration: float) -> list:
    word_counts = [max(len(shot["spoken_text"].split()), 1) for shot in shots]
    total_words = sum(word_counts)
    boundaries = []
    cursor = 0.0
    for count in word_counts:
        frac = count / total_words
        end = cursor + total_duration * frac
        boundaries.append([cursor, end, []])
        cursor = end
    if boundaries:
        boundaries[-1][1] = total_duration
    return boundaries


def build_two_word_ass(
    timed_words: list,
    shot_boundaries: list,
    shots: list,
    caption_style: Optional[Dict[str, Any]],
    play_res_x: int = 1080,
    play_res_y: int = 1920,
) -> str:
    style = {**DEFAULT_CAPTION_STYLE, **(caption_style or {})}

    text_color = style.get("textColor", "#F4C430")
    if not text_color or text_color.lower() in ("#000000", "#000", "black"):
        text_color = "#F4C430"
    primary_colour = hex_to_ass_color(text_color, alpha="00")

    stroke_color = style.get("strokeColor", "#111111")
    if not stroke_color or stroke_color.lower() in ("#ffffff", "#fff", "white"):
        stroke_color = "#111111"
    outline_colour = hex_to_ass_color(stroke_color, alpha="00")

    font_family = style.get("fontFamily") or "Montserrat"
    font_size = int(style.get("fontSize") or 76)
    margin_v = int(style.get("marginV") or 320)
    outline_w = int(style.get("outlineWidth") or 6)
    words_per_card = int(style.get("wordsPerCard") or 2)
    reveal_mode = style.get("revealMode") or "whole_card"
    case_mode = style.get("caseMode") or "sentence"

    ass_lines = [
        "[Script Info]",
        "ScriptType: v4.00+",
        f"PlayResX: {play_res_x}",
        f"PlayResY: {play_res_y}",
        "WrapStyle: 1",
        "",
        "[V4+ Styles]",
        "Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding",
        f"Style: Default,{font_family},{font_size},{primary_colour},&H000000FF,{outline_colour},&H80000000,-1,0,0,0,100,100,0,0,1,{outline_w},2,2,90,90,{margin_v},1",
        "",
        "[Events]",
        "Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text",
    ]

    if reveal_mode == "whole_card" and timed_words:
        # Group words into whole-card 2-word chunks (never split mid-card off-center)
        cards = []
        i = 0
        while i < len(timed_words):
            chunk = timed_words[i : i + words_per_card]
            start_t = float(chunk[0]["start"])
            end_t = float(chunk[-1]["end"])
            # First caption appears immediately on second 0 (~0.05s)
            if i == 0:
                start_t = min(start_t, 0.05)
            # Extend slightly until the next card begins so cards don't flicker
            if i + words_per_card < len(timed_words):
                next_start = float(timed_words[i + words_per_card]["start"])
                end_t = max(end_t, min(next_start, end_t + 0.18))
            text = " ".join(w["text"] for w in chunk)
            if case_mode == "upper":
                text = text.upper()
            cards.append((start_t, max(start_t + 0.12, end_t), text))
            i += words_per_card

        for idx, (st, en, txt) in enumerate(cards):
            if idx + 1 < len(cards) and en > cards[idx + 1][0]:
                en = max(st + 0.08, cards[idx + 1][0])
            ass_lines.append(f"Dialogue: 0,{format_ass_time(st)},{format_ass_time(en)},Default,,0,0,0,,{txt}")
    else:
        for i, (start_time, end_time, _) in enumerate(shot_boundaries):
            if i >= len(shots):
                break
            caption = shots[i].get("caption_text", "").strip()
            if case_mode == "upper":
                caption = caption.upper()
            if not caption:
                continue
            ass_lines.append(
                f"Dialogue: 0,{format_ass_time(start_time)},{format_ass_time(end_time)},Default,,0,0,0,,{caption}"
            )

    return "\n".join(ass_lines)


def build_camera_filter(move: str, frames: int, size: str = "1080x1920") -> str:
    """
    Build dynamic 30fps zoompan filter for each 1.5-3s painted frame so
    no shot ever feels static or frozen.
    Input image is pre-scaled to 1350x2400 (1.25x headroom) for smooth panning/zooming.
    """
    n = max(frames - 1, 1)
    w_out, h_out = size.split("x")
    base = f"scale=1350:2400:force_original_aspect_ratio=increase,crop=1350:2400"

    if move == "pull_out":
        z_expr = f"1.14-0.14*on/{n}"
        x_expr = "iw/2-(iw/zoom/2)"
        y_expr = "ih/2-(ih/zoom/2)"
    elif move == "pan_left":
        z_expr = "1.12"
        x_expr = f"(iw-iw/zoom)*(1-on/{n})"
        y_expr = "ih/2-(ih/zoom/2)"
    elif move == "pan_right":
        z_expr = "1.12"
        x_expr = f"(iw-iw/zoom)*(on/{n})"
        y_expr = "ih/2-(ih/zoom/2)"
    elif move == "tilt_up":
        z_expr = "1.12"
        x_expr = "iw/2-(iw/zoom/2)"
        y_expr = f"(ih-ih/zoom)*(1-on/{n})"
    elif move == "drift":
        z_expr = f"1.04+0.08*on/{n}"
        x_expr = f"(iw-iw/zoom)*(0.25+0.5*on/{n})"
        y_expr = f"(ih-ih/zoom)*(0.45+0.1*on/{n})"
    else:  # push_in (default)
        z_expr = f"1.0+0.14*on/{n}"
        x_expr = "iw/2-(iw/zoom/2)"
        y_expr = "ih/2-(ih/zoom/2)"

    return (
        f"{base},"
        f"zoompan=z='{z_expr}':x='{x_expr}':y='{y_expr}':d={frames}:s={w_out}x{h_out}:fps={FPS}"
    )


@app.function(cpu=8.0, timeout=1800, secrets=[modal.Secret.from_name("cloudinary")])
def render_video(
    job_id: str,
    account_id: str,
    shots: list,
    audio_url: str,
    music_url: str,
    callback_url: str,
    visual_world: Optional[str] = None,
    caption_style: Optional[Dict[str, Any]] = None,
    shot_audio_urls: Optional[List[str]] = None,
    payload_creds: Optional[Dict[str, Any]] = None,
    tempo: float = 1.08,
):
    import cloudinary.uploader
    import requests

    cfg = get_render_config()
    work_dir = f"/tmp/{job_id}"
    os.makedirs(work_dir, exist_ok=True)
    print(f"[{job_id}] Starting render — account={account_id}, visual_world={visual_world or 'default'}, shots={len(shots)}, tempo={tempo}")

    def send_failure_callback(error_msg: str):
        if not callback_url:
            return
        try:
            requests.post(callback_url, json={"jobId": job_id, "error": error_msg}, timeout=15)
        except Exception as cb_err:
            print(f"[{job_id}] CRITICAL: Could not send failure callback: {cb_err}")

    try:
        def download_asset(url, filename):
            try:
                urllib.request.urlretrieve(url, filename)
            except HTTPError as e:
                raise Exception(f"HTTPError {e.code} for URL: {url}") from None
            return filename

        img_paths = [f"{work_dir}/img_{i}.jpg" for i in range(len(shots))]
        bg_music_path = f"{work_dir}/bg_music.mp3"
        shot_audio_paths: List[str] = []

        with ThreadPoolExecutor(max_workers=10) as executor:
            tasks = [executor.submit(download_asset, shot["image_url"], img_paths[i]) for i, shot in enumerate(shots)]
            tasks.append(executor.submit(download_asset, music_url, bg_music_path))

            if shot_audio_urls and len(shot_audio_urls) == len(shots):
                shot_audio_paths = [f"{work_dir}/shot_audio_{i}.wav" for i in range(len(shots))]
                for i, url in enumerate(shot_audio_urls):
                    tasks.append(executor.submit(download_asset, url, shot_audio_paths[i]))
            else:
                master_audio_raw = f"{work_dir}/narration_raw.wav"
                tasks.append(executor.submit(download_asset, audio_url, master_audio_raw))

            for task in tasks:
                task.result()

        safe_tempo = max(0.85, min(float(tempo or 1.08), 1.30))

        if shot_audio_urls and len(shot_audio_urls) == len(shots):
            print(f"[{job_id}] Pacing {len(shot_audio_urls)} per-shot WAVs at {safe_tempo}x...")
            paced_paths = []
            shot_durations = []
            for i, raw_p in enumerate(shot_audio_paths):
                paced_p = f"{work_dir}/shot_paced_{i}.wav"
                # Trim long F5-TTS dead air (>0.18s) and pace at 1.08x (~160 WPM)
                af = (
                    f"silenceremove=start_periods=1:start_silence=0.04:start_threshold=-38dB,"
                    f"areverse,silenceremove=start_periods=1:start_silence=0.14:start_threshold=-38dB,areverse,"
                    f"atempo={safe_tempo},highpass=f=75"
                )
                subprocess.run(
                    ["ffmpeg", "-y", "-v", "error", "-i", raw_p, "-af", af, "-ar", "44100", "-ac", "1", paced_p],
                    check=True, capture_output=True, timeout=60,
                )
                dur = max(0.6, get_audio_duration(paced_p))
                shot_durations.append(dur)
                paced_paths.append(paced_p)

            cursor = 0.0
            shot_boundaries = []
            for dur in shot_durations:
                shot_boundaries.append([cursor, cursor + dur, []])
                cursor += dur

            concat_list = f"{work_dir}/narration_concat.txt"
            with open(concat_list, "w") as f:
                for p in paced_paths:
                    f.write(f"file '{p}'\n")

            master_audio = f"{work_dir}/narration_trimmed.mp3"
            subprocess.run(
                [
                    "ffmpeg", "-y", "-f", "concat", "-safe", "0", "-i", concat_list,
                    "-c:a", "libmp3lame", "-b:a", "192k", master_audio,
                ],
                check=True, capture_output=True, timeout=120,
            )
            actual_duration = get_audio_duration(master_audio)
            whisper_words = align_narration(master_audio)
        else:
            master_audio_raw = f"{work_dir}/narration_raw.wav"
            master_audio = f"{work_dir}/narration_trimmed.mp3"
            subprocess.run(
                [
                    "ffmpeg", "-y", "-i", master_audio_raw,
                    "-af", f"atempo={safe_tempo},highpass=f=75",
                    "-c:a", "libmp3lame", "-b:a", "192k", master_audio,
                ],
                check=True, capture_output=True, timeout=120,
            )
            actual_duration = get_audio_duration(master_audio)
            whisper_words = align_narration(master_audio)
            shot_boundaries = proportional_split(shots, actual_duration)

        # Hard-stop within ~0.45s of final spoken word
        total_video_duration = actual_duration + 0.45
        if shot_boundaries:
            shot_boundaries[-1][1] = max(shot_boundaries[-1][1], total_video_duration)

        timed_words = align_caption_words_to_whisper(whisper_words, shots, shot_boundaries, actual_duration)

        ass_path = f"{work_dir}/captions.ass"
        with open(ass_path, "w") as f:
            f.write(
                build_two_word_ass(
                    timed_words,
                    shot_boundaries,
                    shots,
                    caption_style,
                    play_res_x=cfg["play_res_x"],
                    play_res_y=cfg["play_res_y"],
                )
            )

        default_moves = ["push_in", "pan_right", "pull_out", "pan_left", "tilt_up", "drift"]
        rendered_shots = []
        for i, (shot, img_path) in enumerate(zip(shots, img_paths)):
            start_time, end_time, _ = shot_boundaries[i]
            duration = max(end_time - start_time, 0.5)
            frames = max(int(round(duration * FPS)), 1)
            move = shot.get("camera_move") or default_moves[i % len(default_moves)]
            if i == len(shots) - 1:
                move = "pull_out"

            vf = build_camera_filter(move, frames, cfg["size"])
            out_shot = f"{work_dir}/shot_rendered_{i}.mp4"
            subprocess.run(
                [
                    "ffmpeg", "-y", "-loop", "1", "-i", img_path,
                    "-vf", vf,
                    "-frames:v", str(frames), "-r", str(FPS),
                    "-c:v", "libx264", "-preset", "fast", "-crf", "21", "-pix_fmt", "yuv420p", "-an", out_shot,
                ],
                check=True, capture_output=True, timeout=120,
            )
            rendered_shots.append(out_shot)

        concat_list_path = f"{work_dir}/concat_list.txt"
        with open(concat_list_path, "w") as f:
            for s in rendered_shots:
                f.write(f"file '{s}'\n")

        concat_out = f"{work_dir}/concat_out.mp4"
        subprocess.run(
            ["ffmpeg", "-y", "-f", "concat", "-safe", "0", "-i", concat_list_path, "-c", "copy", concat_out],
            check=True, capture_output=True, timeout=120,
        )

        captioned_out = f"{work_dir}/captioned.mp4"
        subprocess.run(
            [
                "ffmpeg", "-y", "-i", concat_out, "-vf", f"ass='{ass_path}'",
                "-c:v", "libx264", "-preset", "medium", "-crf", "20", "-pix_fmt", "yuv420p", "-an", captioned_out,
            ],
            check=True, capture_output=True, timeout=180,
        )

        final_out = f"{work_dir}/final_{job_id}.mp4"
        fade_start = max(0.5, total_video_duration - 0.4)

        # Broadcast audio mix matching ai-history-shorts (-14.5 LUFS, quiet bed ducked cleanly under speech)
        filter_complex = (
            "[0:a]equalizer=f=3000:t=q:w=1.2:g=1.8,acompressor=threshold=-18dB:ratio=2.4:attack=10:release=120,"
            "volume=1.35,asplit=2[voice_main][voice_sc];"
            "[1:a]volume=0.22[bg_vol];"
            "[bg_vol][voice_sc]sidechaincompress=threshold=-24dB:ratio=4:attack=5:release=70[bg_ducked];"
            "[voice_main][bg_ducked]amix=inputs=2:duration=longest:dropout_transition=2:weights=2.2 1,"
            f"afade=t=out:st={fade_start:.2f}:d=0.35,"
            "loudnorm=I=-14.5:TP=-1.5:LRA=9[aout]"
        )

        subprocess.run(
            [
                "ffmpeg", "-y",
                "-i", master_audio,
                "-stream_loop", "-1", "-i", bg_music_path,
                "-i", captioned_out,
                "-filter_complex", filter_complex,
                "-map", "2:v", "-map", "[aout]",
                "-t", f"{total_video_duration:.2f}",
                "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-ar", "44100", "-ac", "2",
                "-movflags", "+faststart", final_out,
            ],
            check=True, timeout=180,
        )

        env_suffix = account_id.upper().replace("-", "_")
        cloud_name = payload_creds.get("cloud_name") if payload_creds else os.environ.get(f"CLOUDINARY_CLOUD_NAME_{env_suffix}")
        api_key = payload_creds.get("api_key") if payload_creds else os.environ.get(f"CLOUDINARY_API_KEY_{env_suffix}")
        api_secret = payload_creds.get("api_secret") if payload_creds else os.environ.get(f"CLOUDINARY_API_SECRET_{env_suffix}")

        if not (api_key and api_secret and cloud_name):
            raise Exception(f"[{job_id}] CRITICAL: No Cloudinary credentials found for account: {account_id}")

        cloudinary.config(cloud_name=cloud_name, api_key=api_key, api_secret=api_secret, secure=True)

        upload_result = cloudinary.uploader.upload(
            final_out,
            resource_type="video",
            folder=cfg["cloudinary_folder"],
        )

        video_url = upload_result["secure_url"]
        print(f"[{job_id}] Render complete. URL: {video_url}")

        if callback_url:
            try:
                response = requests.post(
                    callback_url,
                    json={"jobId": job_id, "mp4Url": video_url},
                    timeout=15,
                )
                response.raise_for_status()
            except Exception as e:
                print(f"[{job_id}] CRITICAL: Callback failed: {e}")

        return {"jobId": job_id, "videoUrl": video_url}

    except Exception as e:
        print(f"[{job_id}] CRITICAL: Render failed mid-execution: {e}")
        send_failure_callback(str(e))
        raise
    finally:
        shutil.rmtree(work_dir, ignore_errors=True)


@app.function(cpu=8.0, memory=8192, timeout=1800, secrets=[modal.Secret.from_name("cloudinary")])
def render_vox_video(
    job_id: str,
    account_id: str,
    title: str,
    vox_blueprint: Dict[str, Any],
    audio_url: str,
    callback_url: str,
    shot_audio_urls: Optional[List[str]] = None,
    payload_creds: Optional[Dict[str, Any]] = None,
):
    if "/opt/vox_assets" not in sys.path:
        sys.path.insert(0, "/opt/vox_assets")
    from vox_engine import run_vox_render

    return run_vox_render(
        job_id, account_id, title, vox_blueprint, audio_url, callback_url, shot_audio_urls, payload_creds
    )


@app.function(secrets=[modal.Secret.from_name("cloudinary")])
@modal.fastapi_endpoint(method="POST")
async def trigger_render(request: Request):
    payload = await request.json()
    job_id = payload.get("jobId")
    account_id = payload.get("accountId")
    shots = payload.get("shots")
    vox_blueprint = payload.get("vox_blueprint")
    engine = payload.get("engine")
    title = payload.get("title") or "Vox Map Explainer"
    audio_url = payload.get("audio_url")
    music_url = payload.get("music_url")
    callback_url = payload.get("callback_url")
    visual_world = payload.get("visual_world")
    caption_style = payload.get("caption_style")
    shot_audio_urls = payload.get("shot_audio_urls")
    payload_creds = payload.get("cloudinary_credentials")
    tempo = float(payload.get("tempo") or 1.08)
    sync = payload.get("sync", False)

    is_vox = bool(vox_blueprint) or engine == "vox-maps"

    if is_vox:
        if not all([job_id, account_id, vox_blueprint, callback_url]):
            raise HTTPException(status_code=400, detail="Missing required Vox Maps fields")
        if not shot_audio_urls and not audio_url:
            raise HTTPException(status_code=400, detail="Must provide either shot_audio_urls or audio_url")
        try:
            if sync:
                result = render_vox_video.remote(
                    job_id, account_id, title, vox_blueprint, audio_url, callback_url, shot_audio_urls, payload_creds
                )
                return {"status": "completed", "jobId": job_id, "videoUrl": result["videoUrl"]}
            render_vox_video.spawn(
                job_id, account_id, title, vox_blueprint, audio_url, callback_url, shot_audio_urls, payload_creds
            )
            return {"status": "queued", "jobId": job_id}
        except Exception as e:
            print(f"[trigger_render] render_vox_video failed: {e}")
            raise HTTPException(status_code=500, detail=str(e))

    if not all([job_id, account_id, shots, music_url, callback_url]):
        raise HTTPException(status_code=400, detail="Missing required fields")
    if not shot_audio_urls and not audio_url:
        raise HTTPException(status_code=400, detail="Must provide either shot_audio_urls or audio_url")

    try:
        if sync:
            print(f"[trigger_render] Running synchronously for job {job_id}")
            result = render_video.remote(
                job_id, account_id, shots, audio_url, music_url, callback_url,
                visual_world, caption_style, shot_audio_urls, payload_creds, tempo,
            )
            return {"status": "completed", "jobId": job_id, "videoUrl": result["videoUrl"]}
        else:
            render_video.spawn(
                job_id, account_id, shots, audio_url, music_url, callback_url,
                visual_world, caption_style, shot_audio_urls, payload_creds, tempo,
            )
            return {"status": "queued", "jobId": job_id}
    except Exception as e:
        print(f"[trigger_render] render_video failed: {e}")
        raise HTTPException(status_code=500, detail=str(e))
