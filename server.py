import asyncio
import base64
import hashlib
import hmac
import io
import json
import os
import re
import shutil
import time
import urllib.error
import urllib.request
import webbrowser
import zipfile
from datetime import datetime, timedelta
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlparse

BASE_DIR = Path(__file__).resolve().parent
STATIC_DIR = BASE_DIR / "static"
INPUT_DIR = BASE_DIR / "input"
OUTPUT_DIR = BASE_DIR / "output"
FILE_SAVE_DIR = BASE_DIR / "fileSave"
HISTORY_DIR = BASE_DIR / "history"
HISTORY_META = HISTORY_DIR / "meta.json"
SING_DIR = BASE_DIR / "singing"
SING_HISTORY_META = SING_DIR / "history.json"
VOICES_DIR = BASE_DIR / "voices"
VOICES_META = VOICES_DIR / "meta.json"
PAYOS_CONFIG = BASE_DIR / "payos_config.json"
PORT = 8765


def _load_payos_config():
    if PAYOS_CONFIG.is_file():
        try:
            return json.loads(PAYOS_CONFIG.read_text(encoding="utf-8"))
        except Exception:
            return {}
    return {}


def _load_history():
    if HISTORY_META.is_file():
        try:
            items = json.loads(HISTORY_META.read_text(encoding="utf-8"))
            return [it for it in items if (HISTORY_DIR / it.get("file", "")).is_file()]
        except Exception:
            return []
    return []


def _renumber_video_group(items: list, date_label: str, video_group: str):
    """Renumber all items in the same (dateLabel, videoGroup) from 1..N in display order (oldest first)."""
    # Display order is reversed(items)
    group_indices = [
        i for i, it in enumerate(items)
        if (it.get("dateLabel") or "") == date_label and (it.get("videoGroup") or "Video 1") == video_group
    ]
    # group_indices is newest-first; reverse to get Frame 1..N order
    for seq, idx in enumerate(reversed(group_indices), start=1):
        it = items[idx]
        old_base = it.get("baseName") or "frame"
        # Strip leading "<number>_" if present
        tail = re.sub(r"^\d+_", "", old_base).strip() or old_base
        new_base = f"{seq}_{tail}"
        it["baseName"] = new_base
        it["displayName"] = f"{new_base}.mp3"


def _save_history(items: list):
    HISTORY_META.write_text(json.dumps(items, ensure_ascii=False, indent=2), encoding="utf-8")


def _load_sing_history():
    if SING_HISTORY_META.is_file():
        try:
            items = json.loads(SING_HISTORY_META.read_text(encoding="utf-8"))
            return [it for it in items if (SING_DIR / it.get("relPath", "")).is_file()]
        except Exception:
            return []
    return []


def _save_sing_history(items: list):
    SING_HISTORY_META.write_text(json.dumps(items, ensure_ascii=False, indent=2), encoding="utf-8")


INPUT_DIR.mkdir(exist_ok=True)
OUTPUT_DIR.mkdir(exist_ok=True)
FILE_SAVE_DIR.mkdir(exist_ok=True)
HISTORY_DIR.mkdir(exist_ok=True)
SING_DIR.mkdir(exist_ok=True)
VOICES_DIR.mkdir(exist_ok=True)

ELEVENLABS_ADAM_ID = "pNInz6obpgDQGcFmaJgB"


def _get_session_folder(now: datetime | None = None) -> Path:
    """Night-session rule:
    - 18:00..23:59 -> next day's folder (e.g. 23:00 on 28/12 -> video_29-12-2026)
    - 00:00..17:59 (including before 5:00 AM) -> current day's folder (e.g. 01:27 on 29/12 -> video_29-12-2026)
    """
    now = now or datetime.now()
    target_date = (now + timedelta(days=1)) if now.hour >= 18 else now
    folder = FILE_SAVE_DIR / f"video_{target_date.strftime('%d-%m-%Y')}"
    folder.mkdir(parents=True, exist_ok=True)
    return folder


def _sanitize_filename(name: str, fallback: str = "audio") -> str:
    # Keep Vietnamese Unicode letters and spaces; strip only illegal Windows filename chars
    cleaned = re.sub(r'[<>:"/\\|?*\x00-\x1f]', "", (name or "").strip())
    cleaned = re.sub(r"\s+", " ", cleaned).strip(" .")
    return cleaned or fallback


def _resolve_unique_path(folder: Path, prefix: str, ext: str) -> Path:
    safe_name = _sanitize_filename(prefix, fallback="")
    if not safe_name:
        idx = 1
        while (folder / f"video_{idx:02d}{ext}").exists():
            idx += 1
        return folder / f"video_{idx:02d}{ext}"

    candidate = folder / f"{safe_name}{ext}"
    if not candidate.exists():
        return candidate
    idx = 2
    while (folder / f"{safe_name}_{idx}{ext}").exists():
        idx += 1
    return folder / f"{safe_name}_{idx}{ext}"


def _load_voices_meta():
    if VOICES_META.is_file():
        try:
            return json.loads(VOICES_META.read_text(encoding="utf-8"))
        except Exception:
            return {}
    return {}


def _save_voices_meta(meta: dict):
    VOICES_META.write_text(json.dumps(meta, ensure_ascii=False, indent=2), encoding="utf-8")


async def _edge_tts_generate(text: str, voice: str, rate: str, pitch: str, out_path: Path):
    import edge_tts

    kwargs = {"text": text, "voice": voice}
    if rate and rate != "+0%":
        kwargs["rate"] = rate
    if pitch and pitch != "+0Hz":
        kwargs["pitch"] = pitch

    communicate = edge_tts.Communicate(**kwargs)
    await asyncio.wait_for(communicate.save(str(out_path)), timeout=10)
    if not (out_path.is_file() and out_path.stat().st_size > 0):
        raise RuntimeError("Empty audio from Edge TTS")


def _gtts_generate(text: str, lang: str, out_path: Path, speed: float = 1.0, pitch: float = 0.0):
    from gtts import gTTS
    import local_tts

    segments = local_tts.parse_emotion_segments(text)
    if not segments:
        raise RuntimeError("Nội dung cần đọc đang trống.")

    tmp_files = []
    shaped_wavs = []
    try:
        for idx, (tag, seg_text) in enumerate(segments):
            prof = local_tts.EMOTION_PROFILES.get(tag, local_tts.EMOTION_PROFILES["DEFAULT"])
            raw_mp3 = out_path.with_suffix(f".g{idx}.mp3")
            shaped_wav = out_path.with_suffix(f".g{idx}.wav")
            tmp_files.extend([raw_mp3, shaped_wav])

            gTTS(text=seg_text, lang=lang).save(str(raw_mp3))
            pause = prof["pause_ms"] if idx < len(segments) - 1 else 0
            local_tts.shape_audio_segment(
                in_audio=raw_mp3,
                out_wav=shaped_wav,
                pitch_semitones=float(pitch) + prof["pitch_add"],
                tempo_mul=float(speed) * prof["speed_mul"],
                gain_db=prof["gain_db"],
                eq_filter=prof["eq"],
                pause_ms=pause,
                sr=24000,
            )
            shaped_wavs.append(shaped_wav)
        local_tts.concat_wavs_to_mp3(shaped_wavs, out_path)
    finally:
        for f in tmp_files:
            if f.is_file():
                try:
                    f.unlink()
                except OSError:
                    pass


def _payos_request(method: str, path: str, client_id: str, api_key: str, body: dict | None = None):
    import requests

    url = f"https://api-merchant.payos.vn{path}"
    headers = {
        "x-client-id": client_id.strip(),
        "x-api-key": api_key.strip(),
        "Content-Type": "application/json",
        "Accept": "application/json",
        "User-Agent": "AutoStudio/1.0",
    }
    resp = requests.request(method, url, headers=headers, json=body, timeout=20)
    if resp.status_code >= 400:
        raise RuntimeError(f"PayOS HTTP {resp.status_code}: {resp.text[:240]}")
    return resp.json()


def _make_qr_data_url(qr_text: str) -> str:
    import io
    import qrcode

    qr = qrcode.QRCode(
        version=None,
        error_correction=qrcode.constants.ERROR_CORRECT_M,
        box_size=10,
        border=2,
    )
    qr.add_data(qr_text)
    qr.make(fit=True)
    img = qr.make_image(fill_color="#09090b", back_color="#ffffff").convert("RGB")
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    b64 = base64.b64encode(buf.getvalue()).decode("ascii")
    return f"data:image/png;base64,{b64}"


def _payos_create_qr(client_id: str, api_key: str, checksum_key: str, amount: int, description: str):
    order_code = int(time.time() * 1000) % 9007199254740991
    cancel_url = f"http://127.0.0.1:{PORT}/"
    return_url = f"http://127.0.0.1:{PORT}/"
    desc = (description or "Thanh toan").strip()[:25]
    raw_sig = (
        f"amount={amount}"
        f"&cancelUrl={cancel_url}"
        f"&description={desc}"
        f"&orderCode={order_code}"
        f"&returnUrl={return_url}"
    )
    signature = hmac.new(
        checksum_key.strip().encode("utf-8"),
        raw_sig.encode("utf-8"),
        hashlib.sha256,
    ).hexdigest()
    body = {
        "orderCode": order_code,
        "amount": amount,
        "description": desc,
        "cancelUrl": cancel_url,
        "returnUrl": return_url,
        "signature": signature,
    }
    res = _payos_request("POST", "/v2/payment-requests", client_id, api_key, body)
    if res.get("code") != "00" or not res.get("data"):
        raise RuntimeError(res.get("desc") or "PayOS không tạo được mã QR.")
    return res["data"]


def _elevenlabs_generate(text: str, api_key: str, voice_id: str, stability: float, similarity: float, out_path: Path):
    url = f"https://api.elevenlabs.io/v1/text-to-speech/{voice_id}"
    payload = json.dumps({
        "text": text,
        "model_id": "eleven_multilingual_v2",
        "voice_settings": {
            "stability": stability,
            "similarity_boost": similarity,
        },
    }).encode("utf-8")
    req = urllib.request.Request(
        url,
        data=payload,
        headers={
            "xi-api-key": api_key.strip(),
            "Content-Type": "application/json",
            "Accept": "audio/mpeg",
        },
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=60) as resp:
            out_path.write_bytes(resp.read())
    except urllib.error.HTTPError as e:
        detail = e.read().decode("utf-8", errors="ignore")
        raise RuntimeError(f"ElevenLabs API ({e.code}): {detail[:240]}")


class AutoEditorHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(STATIC_DIR), **kwargs)

    def end_headers(self):
        self.send_header("Cache-Control", "no-store, no-cache, must-revalidate, max-age=0")
        super().end_headers()

    def log_message(self, format, *args):
        pass

    def _send_json(self, data, status=200):
        body = json.dumps(data, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def _serve_file(self, target: Path, base: Path):
        resolved = target.resolve()
        try:
            resolved.relative_to(base.resolve())
        except ValueError:
            self.send_error(403)
            return
        if not resolved.is_file():
            self.send_error(404)
            return
        ext = resolved.suffix.lower()
        mime = {
            ".png": "image/png",
            ".jpg": "image/jpeg",
            ".jpeg": "image/jpeg",
            ".webp": "image/webp",
            ".mp3": "audio/mpeg",
            ".wav": "audio/wav",
        }.get(ext, "application/octet-stream")
        data = resolved.read_bytes()
        total = len(data)
        range_hdr = self.headers.get("Range")
        if range_hdr and range_hdr.startswith("bytes="):
            try:
                spec = range_hdr[len("bytes="):].split(",")[0].strip()
                start_s, end_s = spec.split("-", 1)
                start = int(start_s) if start_s else 0
                end = int(end_s) if end_s else total - 1
                start = max(0, min(start, total - 1))
                end = max(start, min(end, total - 1))
                chunk = data[start:end + 1]
                self.send_response(206)
                self.send_header("Content-Type", mime)
                self.send_header("Accept-Ranges", "bytes")
                self.send_header("Content-Range", f"bytes {start}-{end}/{total}")
                self.send_header("Content-Length", str(len(chunk)))
                self.end_headers()
                self.wfile.write(chunk)
                return
            except Exception:
                pass
        self.send_response(200)
        self.send_header("Content-Type", mime)
        self.send_header("Accept-Ranges", "bytes")
        self.send_header("Content-Length", str(total))
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        parsed = urlparse(self.path)
        if parsed.path == "/api/static-version":
            mtimes = [int(f.stat().st_mtime * 1000) for f in STATIC_DIR.iterdir() if f.is_file()]
            return self._send_json({"v": max(mtimes) if mtimes else 0})
        if parsed.path == "/api/payos/config-status":
            cfg = _load_payos_config()
            ok = bool(cfg.get("clientId") and cfg.get("apiKey") and cfg.get("checksumKey"))
            return self._send_json({"configured": ok})
        if parsed.path == "/api/health":
            model_ready = (BASE_DIR / "models" / "f5_vi" / "model_last.pt").is_file()
            return self._send_json({
                "ok": True,
                "input_dir": str(INPUT_DIR),
                "output_dir": str(OUTPUT_DIR),
                "voices_dir": str(VOICES_DIR),
                "local_tts_ready": model_ready,
            })
        if parsed.path == "/api/input-files":
            exts = {".jpg", ".jpeg", ".png", ".webp"}
            files = sorted([f.name for f in INPUT_DIR.iterdir() if f.is_file() and f.suffix.lower() in exts])
            return self._send_json({"files": files})
        if parsed.path == "/api/voices":
            exts = {".mp3", ".wav", ".m4a", ".ogg", ".flac"}
            meta = _load_voices_meta()
            voices = []
            for f in sorted(VOICES_DIR.iterdir()):
                if f.is_file() and f.suffix.lower() in exts:
                    voices.append({
                        "filename": f.name,
                        "refText": meta.get(f.name, ""),
                    })
            return self._send_json({"voices": voices})
        if parsed.path.startswith("/input-file/"):
            filename = os.path.basename(parsed.path[len("/input-file/"):])
            return self._serve_file(INPUT_DIR / filename, INPUT_DIR)
        if parsed.path.startswith("/output-file/"):
            filename = os.path.basename(parsed.path[len("/output-file/"):])
            return self._serve_file(OUTPUT_DIR / filename, OUTPUT_DIR)
        if parsed.path == "/api/history":
            return self._send_json({"items": _load_history()})
        if parsed.path == "/api/sing/history":
            return self._send_json({"items": _load_sing_history()})
        if parsed.path.startswith("/history-file/"):
            filename = os.path.basename(parsed.path[len("/history-file/"):])
            return self._serve_file(HISTORY_DIR / filename, HISTORY_DIR)
        if parsed.path.startswith("/saved-file/"):
            rel = parsed.path[len("/saved-file/"):].lstrip("/")
            return self._serve_file(FILE_SAVE_DIR / rel, FILE_SAVE_DIR)
        if parsed.path.startswith("/sing-file/"):
            rel = parsed.path[len("/sing-file/"):].lstrip("/")
            return self._serve_file(SING_DIR / rel, SING_DIR)
        return super().do_GET()

    def do_POST(self):
        parsed = urlparse(self.path)
        length = int(self.headers.get("Content-Length", "0"))
        raw = self.rfile.read(length) if length > 0 else b"{}"
        try:
            payload = json.loads(raw.decode("utf-8"))
        except Exception:
            return self._send_json({"ok": False, "error": "Invalid JSON"}, 400)

        if parsed.path == "/api/save":
            try:
                data_url = payload.get("imageData", "")
                prefix = payload.get("filename", "")
                if "," not in data_url:
                    return self._send_json({"ok": False, "error": "Invalid image data"}, 400)
                header, b64 = data_url.split(",", 1)
                ext = ".jpg" if "jpeg" in header else ".png"
                session_dir = _get_session_folder()
                out_path = _resolve_unique_path(session_dir, prefix, ext)
                out_path.write_bytes(base64.b64decode(b64))
                return self._send_json({
                    "ok": True,
                    "path": str(out_path),
                    "folder": session_dir.name,
                    "filename": out_path.name,
                })
            except Exception as exc:
                return self._send_json({"ok": False, "error": str(exc)}, 500)

        if parsed.path == "/api/upload-voice":
            try:
                filename = os.path.basename(payload.get("filename", "adam_sample.mp3"))
                safe_stem = re.sub(r"[^a-zA-Z0-9_\-]", "_", Path(filename).stem).strip("_") or "voice_sample"
                ext = Path(filename).suffix.lower()
                if ext not in {".mp3", ".wav", ".m4a", ".ogg", ".flac"}:
                    ext = ".mp3"
                final_name = f"{safe_stem}{ext}"
                data_url = payload.get("audioData", "")
                if "," in data_url:
                    _, b64 = data_url.split(",", 1)
                else:
                    b64 = data_url
                if not b64:
                    return self._send_json({"ok": False, "error": "Thiếu file âm thanh."}, 400)
                target = VOICES_DIR / final_name
                target.write_bytes(base64.b64decode(b64))
                meta = _load_voices_meta()
                meta[final_name] = (payload.get("refText") or "").strip()
                _save_voices_meta(meta)
                return self._send_json({"ok": True, "filename": final_name})
            except Exception as exc:
                return self._send_json({"ok": False, "error": str(exc)}, 500)

        if parsed.path == "/api/tts":
            try:
                text = (payload.get("text") or "").strip()
                if not text:
                    return self._send_json({"ok": False, "error": "Vui lòng nhập nội dung cần đọc."}, 400)
                voice_mode = payload.get("voiceMode", "adam")
                prefix = (payload.get("filename") or "").strip()
                save_history = bool(payload.get("saveHistory", True))
                edit_id = (payload.get("editId") or "").strip()
                safe_base = _sanitize_filename(prefix, fallback=f"{voice_mode}_voice")

                speed = float(payload.get("speed", 1.0))
                pitch = float(payload.get("pitch", 0.0))

                items = _load_history()
                edit_idx = next((i for i, x in enumerate(items) if x.get("id") == edit_id), None) if edit_id else None

                if edit_idx is not None:
                    item_id = items[edit_idx]["id"]
                    stored_name = items[edit_idx]["file"]
                    out_path = HISTORY_DIR / stored_name
                elif save_history:
                    item_id = f"h_{datetime.now().strftime('%Y%m%d_%H%M%S')}_{int(time.time() * 1000) % 1000:03d}"
                    stored_name = f"{item_id}.mp3"
                    out_path = HISTORY_DIR / stored_name
                else:
                    item_id = None
                    stored_name = "_preview.mp3"
                    out_path = HISTORY_DIR / stored_name

                if voice_mode == "google":
                    _gtts_generate(text, "vi", out_path, speed=speed, pitch=pitch)
                else:
                    ref_path = VOICES_DIR / "adam.wav"
                    if not ref_path.is_file():
                        return self._send_json(
                            {"ok": False, "error": "Không tìm thấy file giọng mẫu adam.wav."},
                            400,
                        )
                    meta = _load_voices_meta()
                    ref_text = meta.get("adam.wav", "")
                    import local_tts

                    local_tts.synthesize(
                        gen_text=text,
                        ref_audio_path=ref_path,
                        ref_text=ref_text,
                        out_mp3_path=out_path,
                        speed=speed,
                        pitch=pitch,
                        voices_meta=meta,
                    )

                display_name = f"{safe_base}.mp3"
                rel_url = f"/history-file/{stored_name}"

                if edit_idx is not None:
                    it = items[edit_idx]
                    old_base = it.get("baseName") or "1_frame"
                    m_seq = re.match(r"^(\d+)_", old_base)
                    tail = re.sub(r"^\d+_", "", safe_base).strip() or safe_base
                    new_base = f"{m_seq.group(1)}_{tail}" if m_seq else safe_base
                    it["baseName"] = new_base
                    it["displayName"] = f"{new_base}.mp3"
                    it["voiceMode"] = voice_mode
                    it["fullText"] = text
                    it["preview"] = text[:90].replace("\n", " ")
                    it["speed"] = speed
                    it["pitch"] = pitch
                    it["edited"] = True
                    display_name = it["displayName"]
                    _save_history(items)
                elif save_history:
                    now = datetime.now()
                    target_date = (now + timedelta(days=1)) if now.hour >= 18 else now
                    date_label = (payload.get("dateLabel") or "").strip() or target_date.strftime("%d/%m/%Y")
                    date_key = target_date.strftime("%Y-%m-%d")
                    video_group = (payload.get("videoGroup") or "").strip() or prefix or "Video 1"
                    insert_after_id = (payload.get("insertAfterId") or "").strip()

                    new_item = {
                        "id": item_id,
                        "file": stored_name,
                        "displayName": display_name,
                        "baseName": safe_base,
                        "voiceMode": voice_mode,
                        "fullText": text,
                        "preview": text[:90].replace("\n", " "),
                        "speed": speed,
                        "pitch": pitch,
                        "edited": False,
                        "createdAt": now.strftime("%H:%M"),
                        "dateKey": date_key,
                        "dateLabel": date_label,
                        "videoGroup": video_group,
                        "url": rel_url,
                    }

                    if insert_after_id:
                        pos = next((i for i, x in enumerate(items) if x.get("id") == insert_after_id), None)
                        if pos is not None:
                            ref_it = items[pos]
                            new_item["dateKey"] = ref_it.get("dateKey") or date_key
                            new_item["dateLabel"] = ref_it.get("dateLabel") or date_label
                            new_item["videoGroup"] = ref_it.get("videoGroup") or video_group
                            items.insert(pos, new_item)
                            _renumber_video_group(items, new_item["dateLabel"], new_item["videoGroup"])
                            display_name = new_item["displayName"]
                        else:
                            items.insert(0, new_item)
                    else:
                        items.insert(0, new_item)
                        # If adding to an existing video group with numbered frames, renumber cleanly
                        if any(
                            (x.get("dateLabel") or "") == date_label and (x.get("videoGroup") or "") == video_group
                            for x in items[1:]
                        ):
                            _renumber_video_group(items, date_label, video_group)
                            display_name = new_item["displayName"]
                    _save_history(items[:200])

                return self._send_json({
                    "ok": True,
                    "savedToHistory": save_history or (edit_idx is not None),
                    "edited": edit_idx is not None,
                    "id": item_id,
                    "filename": display_name,
                    "url": rel_url,
                })
            except Exception as exc:
                return self._send_json({"ok": False, "error": str(exc)}, 500)

        if parsed.path == "/api/history/delete":
            try:
                ids = set(payload.get("ids") or [])
                items = _load_history()
                kept = []
                for it in items:
                    if it.get("id") in ids:
                        p = HISTORY_DIR / it.get("file", "")
                        if p.is_file():
                            p.unlink(missing_ok=True)
                    else:
                        kept.append(it)
                _save_history(kept)
                return self._send_json({"ok": True, "items": kept})
            except Exception as exc:
                return self._send_json({"ok": False, "error": str(exc)}, 500)

        if parsed.path == "/api/history/save-to-folder":
            try:
                ids = set(payload.get("ids") or [])
                items = _load_history()
                session_dir = _get_session_folder()
                saved_files = []
                for it in items:
                    if it.get("id") in ids:
                        src = HISTORY_DIR / it.get("file", "")
                        if src.is_file():
                            dst = _resolve_unique_path(session_dir, it.get("baseName", ""), ".mp3")
                            shutil.copy2(src, dst)
                            saved_files.append(dst.name)
                return self._send_json({
                    "ok": True,
                    "folder": session_dir.name,
                    "files": saved_files,
                })
            except Exception as exc:
                return self._send_json({"ok": False, "error": str(exc)}, 500)

        if parsed.path == "/api/history/download-zip":
            try:
                ids = set(payload.get("ids") or [])
                items = [it for it in _load_history() if it.get("id") in ids]
                if not items:
                    return self._send_json({"ok": False, "error": "Chưa chọn file nào."}, 400)
                buf = io.BytesIO()
                used_names = {}
                with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as zf:
                    for it in items:
                        src = HISTORY_DIR / it.get("file", "")
                        if not src.is_file():
                            continue
                        grp = _sanitize_filename(it.get("videoGroup") or "Video", fallback="Video")
                        base = _sanitize_filename(it.get("baseName") or "audio", fallback="audio")
                        key = f"{grp}/{base}"
                        cnt = used_names.get(key, 0) + 1
                        used_names[key] = cnt
                        fname = f"{base}.mp3" if cnt == 1 else f"{base}_{cnt}.mp3"
                        arcname = f"{grp}/{fname}"
                        zf.write(src, arcname=arcname)
                data = buf.getvalue()
                self.send_response(200)
                self.send_header("Content-Type", "application/zip")
                self.send_header("Content-Disposition", 'attachment; filename="audio_selected.zip"')
                self.send_header("Content-Length", str(len(data)))
                self.end_headers()
                self.wfile.write(data)
                return
            except Exception as exc:
                return self._send_json({"ok": False, "error": str(exc)}, 500)

        if parsed.path == "/api/payos/create":
            try:
                cfg = _load_payos_config()
                client_id = (payload.get("clientId") or cfg.get("clientId") or "").strip()
                api_key = (payload.get("apiKey") or cfg.get("apiKey") or "").strip()
                checksum_key = (payload.get("checksumKey") or cfg.get("checksumKey") or "").strip()
                if not client_id or not api_key or not checksum_key:
                    return self._send_json(
                        {"ok": False, "error": "Thiếu Client ID, API Key hoặc Checksum Key của PayOS."},
                        400,
                    )
                amount = int(payload.get("amount") or 0)
                if amount < 2000:
                    return self._send_json({"ok": False, "error": "Số tiền tối thiểu trên PayOS là 2.000đ."}, 400)
                description = (payload.get("description") or "Thanh toan").strip()
                data = _payos_create_qr(client_id, api_key, checksum_key, amount, description)
                if data.get("qrCode"):
                    data["qrImage"] = _make_qr_data_url(data["qrCode"])
                return self._send_json({"ok": True, "data": data})
            except Exception as exc:
                return self._send_json({"ok": False, "error": str(exc)}, 500)

        if parsed.path == "/api/payos/status":
            try:
                cfg = _load_payos_config()
                client_id = (payload.get("clientId") or cfg.get("clientId") or "").strip()
                api_key = (payload.get("apiKey") or cfg.get("apiKey") or "").strip()
                order_code = payload.get("orderCode")
                if not client_id or not api_key or not order_code:
                    return self._send_json({"ok": False, "error": "Thiếu thông tin kiểm tra đơn."}, 400)
                res = _payos_request("GET", f"/v2/payment-requests/{order_code}", client_id, api_key)
                if res.get("code") != "00" or not res.get("data"):
                    return self._send_json({"ok": False, "error": res.get("desc") or "Không kiểm tra được trạng thái."}, 400)
                return self._send_json({"ok": True, "data": res["data"]})
            except Exception as exc:
                return self._send_json({"ok": False, "error": str(exc)}, 500)

        if parsed.path == "/api/sing/text-to-song":
            try:
                lyrics = (payload.get("lyrics") or "").strip()
                if not lyrics:
                    return self._send_json({"ok": False, "error": "Vui lòng nhập lời bài hát."}, 400)
                style_prompt = (payload.get("stylePrompt") or "vietnamese pop, male vocal, emotional, melodic").strip()
                duration = max(10.0, min(90.0, float(payload.get("duration", 30))))
                voice_mode = (payload.get("voiceMode") or "adam").strip().lower()
                pitch_shift = int(payload.get("pitchShift", 0))
                ref_strength = max(0.20, min(0.85, float(payload.get("refStrength", 0.55))))
                out_name = _sanitize_filename(payload.get("outputName") or "bai_hat_ai", fallback="bai_hat_ai")
                save_history = bool(payload.get("saveHistory", True))

                job_id = f"songgen_{datetime.now().strftime('%Y%m%d_%H%M%S')}"
                job_dir = SING_DIR / job_id
                job_dir.mkdir(parents=True, exist_ok=True)
                final_mp3 = job_dir / f"{out_name}.mp3"

                ref_audio_path = None
                ref_data = payload.get("refAudioData") or ""
                if ref_data:
                    _, b64 = ref_data.split(",", 1) if "," in ref_data else ("", ref_data)
                    if b64:
                        ref_name = os.path.basename(payload.get("refAudioName") or "ref.mp3")
                        ref_ext = Path(ref_name).suffix.lower() or ".mp3"
                        ref_audio_path = job_dir / f"upload_ref{ref_ext}"
                        ref_audio_path.write_bytes(base64.b64decode(b64))

                import singing_ai
                src_lyrics = str(payload.get("srcLyrics") or "").strip()
                singing_ai.generate_song_from_text(
                    lyrics=lyrics,
                    style_prompt=style_prompt,
                    job_dir=job_dir,
                    out_mp3=final_mp3,
                    duration=duration,
                    steps=30,
                    voice_mode=voice_mode,
                    pitch_shift=pitch_shift,
                    ref_audio_path=ref_audio_path,
                    ref_strength=ref_strength,
                    src_lyrics=src_lyrics,
                )
                rel_path = f"{job_id}/{final_mp3.name}"
                rel_url = f"/sing-file/{rel_path}"

                if save_history:
                    now = datetime.now()
                    target_date = (now + timedelta(days=1)) if now.hour >= 18 else now
                    voice_label = {"adam": "Adam", "google": "Chị Google", "original": "AI Gốc"}.get(voice_mode, "Adam")
                    s_items = _load_sing_history()
                    s_items.insert(0, {
                        "id": job_id,
                        "relPath": rel_path,
                        "displayName": final_mp3.name,
                        "baseName": out_name,
                        "voiceLabel": voice_label,
                        "preview": lyrics[:90].replace("\n", " "),
                        "dateLabel": target_date.strftime("%d/%m/%Y"),
                        "url": rel_url,
                    })
                    _save_sing_history(s_items[:100])

                return self._send_json({
                    "ok": True,
                    "savedToHistory": save_history,
                    "filename": final_mp3.name,
                    "url": rel_url,
                })
            except Exception as exc:
                return self._send_json({"ok": False, "error": str(exc)}, 500)

        if parsed.path == "/api/sing/history/delete":
            try:
                ids = set(payload.get("ids") or [])
                items = _load_sing_history()
                kept = []
                for it in items:
                    if it.get("id") in ids:
                        p = SING_DIR / it.get("relPath", "")
                        if p.is_file():
                            p.unlink(missing_ok=True)
                    else:
                        kept.append(it)
                _save_sing_history(kept)
                return self._send_json({"ok": True, "items": kept})
            except Exception as exc:
                return self._send_json({"ok": False, "error": str(exc)}, 500)

        if parsed.path == "/api/sing/history/save-to-folder":
            try:
                ids = set(payload.get("ids") or [])
                items = _load_sing_history()
                session_dir = _get_session_folder()
                saved = []
                for it in items:
                    if it.get("id") in ids:
                        src = SING_DIR / it.get("relPath", "")
                        if src.is_file():
                            dst = _resolve_unique_path(session_dir, it.get("baseName", "song"), ".mp3")
                            shutil.copy2(src, dst)
                            saved.append(dst.name)
                return self._send_json({"ok": True, "folder": session_dir.name, "files": saved})
            except Exception as exc:
                return self._send_json({"ok": False, "error": str(exc)}, 500)

        if parsed.path == "/api/sing/history/download-zip":
            try:
                ids = set(payload.get("ids") or [])
                items = [it for it in _load_sing_history() if it.get("id") in ids]
                if not items:
                    return self._send_json({"ok": False, "error": "Chưa chọn file nào."}, 400)
                buf = io.BytesIO()
                used = {}
                with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as zf:
                    for it in items:
                        src = SING_DIR / it.get("relPath", "")
                        if not src.is_file():
                            continue
                        base = _sanitize_filename(it.get("baseName") or "song", fallback="song")
                        cnt = used.get(base, 0) + 1
                        used[base] = cnt
                        arc = f"{base}.mp3" if cnt == 1 else f"{base}_{cnt}.mp3"
                        zf.write(src, arcname=arc)
                data = buf.getvalue()
                self.send_response(200)
                self.send_header("Content-Type", "application/zip")
                self.send_header("Content-Disposition", 'attachment; filename="songs_selected.zip"')
                self.send_header("Content-Length", str(len(data)))
                self.end_headers()
                self.wfile.write(data)
                return
            except Exception as exc:
                return self._send_json({"ok": False, "error": str(exc)}, 500)

        if parsed.path == "/api/sing/separate":
            try:
                audio_data = payload.get("audioData", "")
                raw_name = os.path.basename(payload.get("filename") or "song.mp3")
                if "," in audio_data:
                    _, b64 = audio_data.split(",", 1)
                else:
                    b64 = audio_data
                if not b64:
                    return self._send_json({"ok": False, "error": "Chưa chọn file bài hát."}, 400)
                job_id = f"song_{datetime.now().strftime('%Y%m%d_%H%M%S')}"
                job_dir = SING_DIR / job_id
                job_dir.mkdir(parents=True, exist_ok=True)
                ext = Path(raw_name).suffix.lower() or ".mp3"
                in_path = job_dir / f"upload{ext}"
                in_path.write_bytes(base64.b64decode(b64))

                import singing_ai
                vocal_mp3, beat_mp3 = singing_ai.separate_song(in_path, job_dir)
                in_path.unlink(missing_ok=True)
                return self._send_json({
                    "ok": True,
                    "jobId": job_id,
                    "songName": Path(raw_name).stem,
                    "vocalUrl": f"/sing-file/{job_id}/{vocal_mp3.name}",
                    "beatUrl": f"/sing-file/{job_id}/{beat_mp3.name}",
                })
            except Exception as exc:
                return self._send_json({"ok": False, "error": str(exc)}, 500)

        if parsed.path == "/api/sing/convert":
            try:
                job_id = os.path.basename(payload.get("jobId") or "")
                mode = payload.get("vocalSource", "separated")  # 'separated' or 'custom'
                mix_beat = bool(payload.get("mixBeat", True))
                pitch_shift = int(payload.get("pitchShift", 0))
                auto_f0 = bool(payload.get("autoF0", True))
                vocal_db = float(payload.get("vocalDb", 1.0))
                beat_db = float(payload.get("beatDb", -1.5))
                reverb = bool(payload.get("reverb", True))
                out_name = _sanitize_filename(payload.get("outputName") or "adam_cover", fallback="adam_cover")

                if job_id and (SING_DIR / job_id).is_dir():
                    job_dir = SING_DIR / job_id
                else:
                    job_id = f"cover_{datetime.now().strftime('%Y%m%d_%H%M%S')}"
                    job_dir = SING_DIR / job_id
                    job_dir.mkdir(parents=True, exist_ok=True)

                if mode == "custom":
                    custom_data = payload.get("customVocalData", "")
                    if "," in custom_data:
                        _, b64 = custom_data.split(",", 1)
                    else:
                        b64 = custom_data
                    if not b64:
                        return self._send_json({"ok": False, "error": "Chưa tải file hát nháp lời chế lên."}, 400)
                    c_ext = Path(os.path.basename(payload.get("customVocalName") or "vocal.mp3")).suffix.lower() or ".mp3"
                    src_vocal = job_dir / f"custom_vocal{c_ext}"
                    src_vocal.write_bytes(base64.b64decode(b64))
                else:
                    src_vocal = job_dir / "vocals.wav"
                    if not src_vocal.is_file():
                        return self._send_json({"ok": False, "error": "Hãy tách beat bài hát ở Bước 1 trước, hoặc tải file hát nháp của bạn."}, 400)

                import singing_ai
                voice_mode = (payload.get("voiceMode") or "adam").strip().lower()
                target_voice = singing_ai.get_target_voice_path(voice_mode)
                if target_voice is None:
                    return self._send_json({"ok": False, "error": "Không tìm thấy file giọng mẫu."}, 400)

                adam_vocal_wav = job_dir / "adam_vocal.wav"
                singing_ai.convert_singing_voice(
                    source_vocal=src_vocal,
                    target_voice=target_voice,
                    out_wav=adam_vocal_wav,
                    pitch_shift=pitch_shift,
                    auto_f0=auto_f0,
                    diffusion_steps=35,
                )

                beat_wav = (job_dir / "beat.wav") if (mix_beat and (job_dir / "beat.wav").is_file()) else None
                final_mp3 = job_dir / f"{out_name}.mp3"
                singing_ai.mix_vocal_and_beat(
                    vocal_wav=adam_vocal_wav,
                    beat_path=beat_wav,
                    out_mp3=final_mp3,
                    vocal_db=vocal_db,
                    beat_db=beat_db,
                    reverb=reverb,
                )
                rel_path = f"{job_id}/{final_mp3.name}"
                rel_url = f"/sing-file/{rel_path}"

                now = datetime.now()
                target_date = (now + timedelta(days=1)) if now.hour >= 18 else now
                voice_label = "Chị Google" if voice_mode == "google" else "Adam"
                s_items = _load_sing_history()
                s_items.insert(0, {
                    "id": f"cv_{datetime.now().strftime('%Y%m%d_%H%M%S')}",
                    "relPath": rel_path,
                    "displayName": final_mp3.name,
                    "baseName": out_name,
                    "voiceLabel": f"Cover • {voice_label}",
                    "preview": out_name,
                    "dateLabel": target_date.strftime("%d/%m/%Y"),
                    "url": rel_url,
                })
                _save_sing_history(s_items[:100])

                return self._send_json({
                    "ok": True,
                    "filename": final_mp3.name,
                    "url": rel_url,
                })
            except Exception as exc:
                return self._send_json({"ok": False, "error": str(exc)}, 500)

        self.send_error(404)


def main():
    server = ThreadingHTTPServer(("127.0.0.1", PORT), AutoEditorHandler)
    url = f"http://127.0.0.1:{PORT}"
    print(f"Studio running at {url}")
    if os.environ.get("NO_BROWSER") != "1":
        webbrowser.open(url)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
