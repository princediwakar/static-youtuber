# Path: modal/vox_engine.py
"""
Pure-Python Vox Maps documentary rendering engine (invoked inside modal/render.py).

Renders Three.js WebGL 3D tilted satellite maps, Esri World_Shaded_Relief
printed-atlas hillshading, Wikimedia Commons archival photo split-screens,
and 102 BPM Rhodes/marimba editorial audio over a local HTTP server via headless Chromium.
"""
import http.server
import json
import math
import os
import random
import re
import shutil
import socketserver
import struct
import subprocess
import tempfile
import threading
import time
import urllib.parse
import urllib.request
import wave
from concurrent.futures import ThreadPoolExecutor
from typing import Any, Dict, List, Optional

FPS = 30
SR = 44100


def get_audio_duration(path: str) -> float:
    res = subprocess.run(
        ["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "default=noprint_wrappers=1:nokey=1", path],
        capture_output=True, text=True, check=True, timeout=30,
    )
    return float(res.stdout.strip())


def deg2tile(lat: float, lon: float, z: int):
    lat_r = math.radians(max(-82.0, min(82.0, lat)))
    n = 2 ** z
    x = int((lon + 180.0) / 360.0 * n)
    y = int((1.0 - math.asinh(math.tan(lat_r)) / math.pi) / 2.0 * n)
    return x, y


def stitch_map(out_dir: str, name: str, service: str, z: int, lon_min: float, lon_max: float, lat_min: float, lat_max: float):
    n = 2 ** z
    x0 = int((lon_min + 180.0) / 360.0 * n)
    x1 = int((lon_max + 180.0) / 360.0 * n)
    _, y0 = deg2tile(lat_max, lon_min, z)
    _, y1 = deg2tile(lat_min, lon_min, z)
    cols, rows = max(1, x1 - x0 + 1), max(1, y1 - y0 + 1)
    out_path = os.path.join(out_dir, f"{name}.jpg")

    def dl(args):
        tz, tx, ty, dst = args
        url = f"https://server.arcgisonline.com/ArcGIS/rest/services/{service}/MapServer/tile/{tz}/{ty}/{tx % n}"
        for attempt in range(4):
            try:
                req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
                with urllib.request.urlopen(req, timeout=15) as r:
                    with open(dst, "wb") as f:
                        f.write(r.read())
                return
            except Exception:
                time.sleep(0.4 * (attempt + 1))
        raise RuntimeError(f"Failed to download Esri tile: {url}")

    with tempfile.TemporaryDirectory() as td:
        jobs, idx = [], 0
        for y in range(y0, y1 + 1):
            for x in range(x0, x1 + 1):
                jobs.append((z, x, y, os.path.join(td, f"t_{idx:04d}.jpg")))
                idx += 1
        with ThreadPoolExecutor(max_workers=4) as ex:
            list(ex.map(dl, jobs))
        subprocess.run([
            "ffmpeg", "-y", "-v", "error",
            "-framerate", "1", "-i", os.path.join(td, "t_%04d.jpg"),
            "-vf", f"tile={cols}x{rows}", "-q:v", "2", "-frames:v", "1", out_path,
        ], check=True)
    return {"file": f"./assets/{name}.jpg", "w": cols * 256, "h": rows * 256, "z": z, "x0": x0, "x1": x1 + 1, "y0": y0, "y1": y1 + 1, "n": n}


def fetch_wikimedia_photo(query_str: str, dst_path: str, fallback_src: str) -> str:
    try:
        url = "https://commons.wikimedia.org/w/api.php?" + urllib.parse.urlencode({
            "action": "query", "generator": "search", "gsrnamespace": 6,
            "gsrsearch": query_str, "gsrlimit": 8, "prop": "imageinfo",
            "iiprop": "url|mime|size", "iiurlwidth": 1280, "format": "json",
        })
        req = urllib.request.Request(url, headers={"User-Agent": "VoxMapStudio/1.0"})
        with urllib.request.urlopen(req, timeout=15) as r:
            data = json.load(r)
        for p in data.get("query", {}).get("pages", {}).values():
            ii = (p.get("imageinfo") or [{}])[0]
            if ii.get("mime") in ("image/jpeg", "image/png") and ii.get("width", 0) >= 640:
                img_url = ii.get("thumburl") or ii.get("url")
                r2 = urllib.request.Request(img_url, headers={"User-Agent": "VoxMapStudio/1.0"})
                with urllib.request.urlopen(r2, timeout=20) as resp:
                    with open(dst_path, "wb") as f:
                        f.write(resp.read())
                return dst_path
    except Exception as e:
        print(f"[Vox] Wikimedia fetch failed for '{query_str}': {e}")
    shutil.copyfile(fallback_src, dst_path)
    return dst_path


def synth_vox_audio(vo_wav: str, out_dir: str, duration: float, events: list) -> str:
    N = int(SR * duration)
    bed = [0.0] * N

    def add_note(t0, dur, freq, amp, attack=0.015):
        i0, i1 = max(0, int(t0 * SR)), min(N, int((t0 + dur) * SR))
        for i in range(i0, i1):
            u = (i - i0) / max(1, i1 - i0)
            t = (i - i0) / SR
            env = min(1.0, (i - i0) / max(1, int(attack * SR))) * math.exp(-u * 2.8)
            s = math.sin(2 * math.pi * freq * t) * 0.72 + math.sin(4 * math.pi * freq * t) * 0.20 + math.sin(6 * math.pi * freq * t) * 0.08
            bed[i] += s * amp * env

    def add_tick(t0, amp=0.08, freq=2200):
        i0, L = max(0, int(t0 * SR)), int(0.022 * SR)
        for k in range(L):
            if i0 + k >= N:
                break
            u = k / L
            bed[i0 + k] += (math.sin(2 * math.pi * freq * (k / SR)) * 0.45 + random.uniform(-1, 1) * 0.55) * amp * math.exp(-u * 18.0)

    def add_paper(t0, dur=0.22, amp=0.14):
        i0, i1 = max(0, int(t0 * SR)), min(N, int((t0 + dur) * SR))
        hp, prev = 0.0, 0.0
        for i in range(i0, i1):
            u = (i - i0) / max(1, i1 - i0)
            r = random.uniform(-1, 1)
            hp = 0.72 * (hp + r - prev)
            prev = r
            bed[i] += hp * amp * (math.sin(math.pi * u) ** 1.3)

    def add_boom(t0, dur=1.8, f0=104.0, f1=36.0, amp=0.42):
        i0, i1 = max(0, int(t0 * SR)), min(N, int((t0 + dur) * SR))
        ph = 0.0
        for i in range(i0, i1):
            u = (i - i0) / max(1, i1 - i0)
            ph += 2 * math.pi * (f0 + (f1 - f0) * u) / SR
            env = min(1.0, (i - i0) / max(1, int(0.01 * SR))) * ((1.0 - u) ** 2.0)
            bed[i] += math.sin(ph) * amp * env

    step = 60.0 / 102.0
    chords = [
        [146.83, 220.00, 261.63, 329.63],
        [116.54, 174.61, 220.00, 293.66],
        [130.81, 196.00, 261.63, 329.63],
        [110.00, 164.81, 220.00, 261.63],
    ]
    b = 0
    while b * step < duration - 0.6:
        t = b * step
        ch = chords[(b // 4) % len(chords)]
        if b % 4 == 0:
            for f in ch:
                add_note(t, step * 4.2, f, 0.042, attack=0.08)
            add_note(t, step * 1.8, ch[0] * 0.5, 0.13, attack=0.015)
        if b % 2 == 1:
            add_note(t, 0.18, ch[(b % 3) + 1] * 2.0, 0.028, attack=0.004)
        add_tick(t, amp=0.032 if b % 2 == 0 else 0.018, freq=2600 if b % 2 == 0 else 3400)
        b += 1

    for ev in events:
        kind, t0 = ev["type"], float(ev["t"])
        if kind == "paper":
            add_paper(t0, ev.get("dur", 0.22), ev.get("amp", 0.15))
        elif kind == "tick":
            add_tick(t0, ev.get("amp", 0.12), ev.get("freq", 1700))
        elif kind == "boom":
            add_boom(t0, ev.get("dur", 1.8), ev.get("f0", 104.0), ev.get("f1", 36.0), ev.get("amp", 0.42))

    for i in range(N):
        t = i / SR
        bed[i] *= min(1.0, t / 0.4) * min(1.0, (duration - t) / 0.8)

    bed_wav = os.path.join(out_dir, "vox_bed.wav")
    with wave.open(bed_wav, "w") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(b"".join(struct.pack("<h", int(math.tanh(x * 1.1) * 0.9 * 32767)) for x in bed))

    final_wav = os.path.join(out_dir, "vox_mix.wav")
    subprocess.run([
        "ffmpeg", "-y", "-v", "error", "-i", vo_wav, "-i", bed_wav,
        "-filter_complex", "[0:a]adelay=180|180,volume=1.08[vo];[1:a]volume=0.34[bed];"
                           "[vo][bed]amix=inputs=2:duration=longest:dropout_transition=2,alimiter=limit=0.95[out]",
        "-map", "[out]", "-ar", "44100", "-ac", "2", final_wav,
    ], check=True)
    return final_wav


def align_vox_beats(audio_path: str, beats: list, total_dur: float) -> list:
    import whisper_timestamped as whisper

    model = whisper.load_model("small")
    res = whisper.transcribe(model, audio_path, language="en")
    w_words = []
    for seg in res.get("segments", []):
        for w in seg.get("words", []):
            w_words.append(w)

    word_counts = [max(len(b.get("spoken_text", "").split()), 1) for b in beats]
    total_wc = sum(word_counts)

    target_words = []
    for b_idx, b in enumerate(beats):
        cap_tokens = b.get("caption_text", "").split()
        spk_tokens = b.get("spoken_text", "").split()
        for j, ctok in enumerate(cap_tokens):
            mtok = spk_tokens[j] if j < len(spk_tokens) else ctok
            target_words.append({
                "clean": re.sub(r"[^a-z0-9]", "", mtok.lower()),
                "beat_idx": b_idx,
            })

    if w_words and target_words:
        w_i = 0
        for tw in target_words:
            tc = tw["clean"]
            for look in range(w_i, min(len(w_words), w_i + 18)):
                wc = re.sub(r"[^a-z0-9]", "", w_words[look]["text"].lower())
                if tc and wc and (tc == wc or (len(tc) >= 4 and (tc in wc or wc in tc))):
                    tw["start"] = float(w_words[look]["start"]) + 0.18
                    tw["end"] = float(w_words[look]["end"]) + 0.18
                    w_i = look + 1
                    break

    cursor = 0.0
    timed_beats = []
    for b_idx, b in enumerate(beats):
        prop_dur = total_dur * (word_counts[b_idx] / total_wc)
        b_words = [tw for tw in target_words if tw["beat_idx"] == b_idx]
        matched = [tw["start"] for tw in b_words if "start" in tw]

        start_t = cursor
        if b_idx > 0 and matched:
            start_t = max(cursor + 0.3, min(matched[0] - 0.08, cursor + prop_dur * 1.6))

        timed_beats.append({**b, "start": start_t, "_prop_dur": prop_dur, "_words": b_words})
        cursor = start_t + prop_dur

    for i in range(len(timed_beats)):
        if i + 1 < len(timed_beats):
            timed_beats[i]["end"] = max(timed_beats[i]["start"] + 0.8, timed_beats[i + 1]["start"])
            timed_beats[i + 1]["start"] = timed_beats[i]["end"]
        else:
            timed_beats[i]["end"] = max(timed_beats[i]["start"] + 0.8, total_dur + 0.65)

        bw = timed_beats[i]["_words"]
        bs, be = timed_beats[i]["start"], timed_beats[i]["end"]
        wt = []
        for k, w in enumerate(bw):
            t_val = w.get("start")
            if t_val is None or t_val < bs or t_val > be:
                t_val = bs + (be - bs - 0.3) * (k / max(1, len(bw)))
            wt.append(round(float(t_val), 3))
        timed_beats[i]["word_times"] = wt
        timed_beats[i].pop("_prop_dur", None)
        timed_beats[i].pop("_words", None)

    return timed_beats


def start_http_server(root_dir: str):
    class QuietHandler(http.server.SimpleHTTPRequestHandler):
        def __init__(self, *args, **kwargs):
            super().__init__(*args, directory=root_dir, **kwargs)

        def log_message(self, format, *args):
            pass

    httpd = socketserver.TCPServer(("127.0.0.1", 0), QuietHandler)
    port = httpd.server_address[1]
    thread = threading.Thread(target=httpd.serve_forever, daemon=True)
    thread.start()
    return httpd, port


def run_vox_render(
    job_id: str,
    account_id: str,
    title: str,
    vox_blueprint: Dict[str, Any],
    audio_url: str,
    callback_url: str,
    shot_audio_urls: Optional[List[str]] = None,
    payload_creds: Optional[Dict[str, Any]] = None,
) -> Dict[str, str]:
    import cloudinary.uploader
    import requests
    from playwright.sync_api import sync_playwright

    work_dir = f"/tmp/vox_{job_id}"
    assets_dir = os.path.join(work_dir, "assets")
    os.makedirs(assets_dir, exist_ok=True)
    print(f"[{job_id}] Starting Vox Maps WebGL render (account={account_id})")

    def send_failure_callback(error_msg: str):
        if not callback_url:
            return
        try:
            requests.post(callback_url, json={"jobId": job_id, "error": error_msg}, timeout=15)
        except Exception as cb_err:
            print(f"[{job_id}] Callback failed: {cb_err}")

    try:
        shutil.copyfile("/opt/vox_assets/three.min.js", os.path.join(assets_dir, "three.min.js"))
        shutil.copyfile("/opt/vox_assets/world_data.js", os.path.join(assets_dir, "world_data.js"))
        shutil.copyfile("/opt/vox_assets/vox_dynamic_template.html", os.path.join(work_dir, "scene.html"))

        raw_vo = os.path.join(work_dir, "raw_vo.wav")
        if shot_audio_urls:
            shot_paths = []
            for idx, u in enumerate(shot_audio_urls):
                p = os.path.join(work_dir, f"vo_{idx}.wav")
                urllib.request.urlretrieve(u, p)
                shot_paths.append(p)
            clist = os.path.join(work_dir, "vo_concat.txt")
            with open(clist, "w") as fp:
                for p in shot_paths:
                    fp.write(f"file '{p}'\n")
            subprocess.run(
                ["ffmpeg", "-y", "-f", "concat", "-safe", "0", "-i", clist, "-c:a", "pcm_s16le", raw_vo],
                check=True, capture_output=True, timeout=60,
            )
        else:
            urllib.request.urlretrieve(audio_url, raw_vo)

        paced_vo = os.path.join(work_dir, "vo_paced.wav")
        subprocess.run([
            "ffmpeg", "-y", "-v", "error", "-i", raw_vo,
            "-af", "silenceremove=start_periods=1:start_silence=0.05:start_threshold=-38dB,"
                   "atempo=1.13,highpass=f=75,equalizer=f=3200:t=q:w=1.2:g=2.2,"
                   "acompressor=threshold=-18dB:ratio=2.5:attack=10:release=120,loudnorm=I=-15:TP=-1.5:LRA=9",
            paced_vo,
        ], check=True)
        vo_dur = get_audio_duration(paced_vo)
        total_dur = vo_dur + 0.75

        timed_beats = align_vox_beats(paced_vo, vox_blueprint.get("beats", []), vo_dur)
        events = []
        for b in timed_beats:
            if b["mode"] == "B_PAPER_ATLAS":
                events.append({"type": "paper", "t": b["start"]})
            elif b["mode"] == "E_CLIMAX_STAT":
                events.append({"type": "boom", "t": b["start"]})
            elif b["mode"] in ("A_3D_TILT", "D_CORRIDOR_ROUTES"):
                events.append({"type": "tick", "t": b["start"] + 0.2})

        mix_wav = synth_vox_audio(paced_vo, work_dir, total_dur, events)

        metas = {}
        for key, spec in (vox_blueprint.get("maps") or {}).items():
            metas[key] = stitch_map(
                assets_dir, key, spec.get("service", "World_Imagery"),
                int(spec.get("z", 6)), float(spec["lon_min"]), float(spec["lon_max"]),
                float(spec["lat_min"]), float(spec["lat_max"]),
            )
        with open(os.path.join(assets_dir, "sat_meta.js"), "w") as fp:
            fp.write("window.SAT_META_V3 = " + json.dumps(metas) + ";")

        fallback_map_img = os.path.join(assets_dir, f"{list(metas.keys())[0]}.jpg")

        archival_files = {}
        for idx, item in enumerate(vox_blueprint.get("archival_photos") or []):
            akey = item.get("key") or f"photo_{idx}"
            fname = f"archival_{idx}.jpg"
            fetch_wikimedia_photo(item.get("query", title), os.path.join(assets_dir, fname), fallback_map_img)
            archival_files[akey] = f"./assets/{fname}"
            if item.get("query"):
                archival_files[item["query"]] = f"./assets/{fname}"

        for b in timed_beats:
            if b["mode"] == "C_ARCHIVAL_SPLIT" and not b.get("archival_key"):
                b["archival_key"] = b.get("archival_query") or (list(archival_files.keys())[0] if archival_files else "")

        aspect = vox_blueprint.get("aspect_ratio", "9:16")
        width, height = (1920, 1080) if aspect == "16:9" else (1080, 1920)
        vox_cfg = {
            "width": width,
            "height": height,
            "title": title,
            "archival_files": archival_files,
            "beats": timed_beats,
        }
        with open(os.path.join(assets_dir, "vox_config.js"), "w") as fp:
            fp.write("window.VOX_CONFIG = " + json.dumps(vox_cfg) + ";")

        httpd, port = start_http_server(work_dir)
        out_mp4 = os.path.join(work_dir, f"vox_{job_id}.mp4")

        try:
            with sync_playwright() as p:
                browser = p.chromium.launch(
                    executable_path="/usr/bin/chromium",
                    headless=True,
                    args=[
                        "--no-sandbox",
                        "--disable-setuid-sandbox",
                        "--use-gl=angle",
                        "--use-angle=swiftshader",
                        "--enable-webgl",
                        "--ignore-gpu-blocklist",
                        f"--window-size={width},{height}",
                    ],
                )
                page = browser.new_page(viewport={"width": width, "height": height, "device_scale_factor": 1})
                page.goto(f"http://127.0.0.1:{port}/scene.html", wait_until="load")
                page.evaluate("() => window.__ASSETS_READY")

                total_frames = int(round(total_dur * FPS))
                ff_proc = subprocess.Popen(
                    [
                        "ffmpeg", "-y", "-f", "image2pipe", "-vcodec", "mjpeg", "-framerate", str(FPS),
                        "-i", "pipe:0", "-i", mix_wav,
                        "-c:v", "libx264", "-preset", "medium", "-crf", "18", "-pix_fmt", "yuv420p",
                        "-c:a", "aac", "-b:a", "192k", "-shortest", "-movflags", "+faststart", out_mp4,
                    ],
                    stdin=subprocess.PIPE,
                    stderr=subprocess.PIPE,
                )

                for i in range(total_frames):
                    page.evaluate(f"window.renderAtTime({i / FPS:.4f})")
                    frame_bytes = page.screenshot(type="jpeg", quality=92)
                    ff_proc.stdin.write(frame_bytes)

                ff_proc.stdin.close()
                stderr_out = ff_proc.stderr.read().decode(errors="ignore")
                ret = ff_proc.wait()
                browser.close()
                if ret != 0:
                    raise RuntimeError(f"FFmpeg mux failed ({ret}): {stderr_out[-1000:]}")
        finally:
            httpd.shutdown()

        env_suffix = account_id.upper().replace("-", "_")
        cloud_name = payload_creds.get("cloud_name") if payload_creds else os.environ.get(f"CLOUDINARY_CLOUD_NAME_{env_suffix}")
        api_key = payload_creds.get("api_key") if payload_creds else os.environ.get(f"CLOUDINARY_API_KEY_{env_suffix}")
        api_secret = payload_creds.get("api_secret") if payload_creds else os.environ.get(f"CLOUDINARY_API_SECRET_{env_suffix}")

        if not (api_key and api_secret and cloud_name):
            raise Exception(f"[{job_id}] CRITICAL: No Cloudinary credentials found for {account_id}")

        cloudinary.config(cloud_name=cloud_name, api_key=api_key, api_secret=api_secret, secure=True)
        upload_res = cloudinary.uploader.upload(out_mp4, resource_type="video", folder="ai-slideshow/rendered")
        video_url = upload_res["secure_url"]
        print(f"[{job_id}] Vox Maps render complete: {video_url}")

        if callback_url:
            requests.post(callback_url, json={"jobId": job_id, "mp4Url": video_url}, timeout=15).raise_for_status()

        return {"jobId": job_id, "videoUrl": video_url}

    except Exception as e:
        print(f"[{job_id}] CRITICAL: Vox Maps render failed: {e}")
        send_failure_callback(str(e))
        raise
    finally:
        shutil.rmtree(work_dir, ignore_errors=True)
