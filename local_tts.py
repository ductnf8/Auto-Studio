import os
import re
import subprocess
import threading
from pathlib import Path

import imageio_ffmpeg
import soundfile as sf

BASE_DIR = Path(__file__).resolve().parent
MODEL_DIR = BASE_DIR / "models" / "f5_vi"
VOICES_DIR = BASE_DIR / "voices"
CKPT_FILE = MODEL_DIR / "model_last.pt"
VOCAB_FILE = MODEL_DIR / "vocab.txt"

_lock = threading.Lock()
_engine = None

# Per-emotion prosody & audio shaping profiles
# speed_mul: multiplier on top of base speed
# pitch_add: semitones added on top of base pitch
# gain_db: volume/punch adjustment
# eq: optional ffmpeg audio filter for vocal color
# pause_ms: silence after segment
EMOTION_PROFILES = {
    "DEFAULT":   {"speed_mul": 1.00, "pitch_add":  0.0, "gain_db":  0.0, "eq": "", "pause_ms": 220},
    "SHOUTING":  {"speed_mul": 1.06, "pitch_add":  1.4, "gain_db":  3.5, "eq": "equalizer=f=2800:t=q:w=1.2:g=3.5,acompressor=threshold=-14dB:ratio=3.5:attack=5:release=60", "pause_ms": 180},
    "YELLING":   {"speed_mul": 1.06, "pitch_add":  1.4, "gain_db":  3.5, "eq": "equalizer=f=2800:t=q:w=1.2:g=3.5,acompressor=threshold=-14dB:ratio=3.5:attack=5:release=60", "pause_ms": 180},
    "ENERGETIC": {"speed_mul": 1.10, "pitch_add":  1.0, "gain_db":  2.0, "eq": "equalizer=f=3200:t=q:w=1.2:g=2.5", "pause_ms": 170},
    "EXCITED":   {"speed_mul": 1.10, "pitch_add":  1.1, "gain_db":  2.0, "eq": "equalizer=f=3200:t=q:w=1.2:g=2.5", "pause_ms": 170},
    "URGENT":    {"speed_mul": 1.12, "pitch_add":  0.8, "gain_db":  2.2, "eq": "equalizer=f=2500:t=q:w=1.2:g=2.5", "pause_ms": 140},
    "EMPHATIC":  {"speed_mul": 0.96, "pitch_add": -0.4, "gain_db":  2.4, "eq": "equalizer=f=180:t=q:w=1.0:g=2.5,equalizer=f=2400:t=q:w=1.2:g=2.0", "pause_ms": 250},
    "CONFIDENT": {"speed_mul": 0.98, "pitch_add": -0.8, "gain_db":  1.4, "eq": "equalizer=f=140:t=q:w=1.0:g=2.5", "pause_ms": 230},
    "PLAYFUL":   {"speed_mul": 1.04, "pitch_add":  0.7, "gain_db":  0.6, "eq": "equalizer=f=4000:t=q:w=1.5:g=1.5", "pause_ms": 210},
    "SERIOUS":   {"speed_mul": 0.93, "pitch_add": -1.2, "gain_db":  1.0, "eq": "equalizer=f=130:t=q:w=1.0:g=3.0", "pause_ms": 280},
    "CALM":      {"speed_mul": 0.92, "pitch_add": -0.4, "gain_db": -0.6, "eq": "", "pause_ms": 300},
    "WARM":      {"speed_mul": 0.94, "pitch_add": -0.5, "gain_db":  0.0, "eq": "equalizer=f=200:t=q:w=1.0:g=2.0", "pause_ms": 260},
    "WHISPER":      {"speed_mul": 0.90, "pitch_add": -0.5, "gain_db": -4.0, "eq": "highpass=f=300", "pause_ms": 260},
    "SOFT":         {"speed_mul": 0.92, "pitch_add": -0.3, "gain_db": -2.5, "eq": "", "pause_ms": 260},
    "STORYTELLING": {"speed_mul": 0.97, "pitch_add": -0.3, "gain_db":  0.4, "eq": "equalizer=f=220:t=q:w=1.0:g=1.8", "pause_ms": 260},
    "CURIOUS":      {"speed_mul": 1.02, "pitch_add":  0.6, "gain_db":  0.6, "eq": "equalizer=f=3600:t=q:w=1.4:g=1.5", "pause_ms": 220},
    "SURPRISED":    {"speed_mul": 1.08, "pitch_add":  1.2, "gain_db":  1.8, "eq": "equalizer=f=3000:t=q:w=1.2:g=2.5", "pause_ms": 200},
    "HAPPY":        {"speed_mul": 1.05, "pitch_add":  0.9, "gain_db":  1.0, "eq": "equalizer=f=3800:t=q:w=1.4:g=2.0", "pause_ms": 200},
    "ENCOURAGING":  {"speed_mul": 1.00, "pitch_add":  0.2, "gain_db":  1.2, "eq": "equalizer=f=250:t=q:w=1.0:g=1.8", "pause_ms": 230},
    "FRIENDLY":     {"speed_mul": 1.02, "pitch_add":  0.4, "gain_db":  0.5, "eq": "equalizer=f=3500:t=q:w=1.5:g=1.2", "pause_ms": 220},
}

TAG_REGEX = re.compile(r"\[([A-Za-z_]+)\]")


def parse_emotion_segments(raw_text: str):
    """Split script by [TAG] markers into [(emotion, text), ...]."""
    segments = []
    current_tag = "DEFAULT"
    parts = TAG_REGEX.split(raw_text)
    # parts = [before_first_tag, tag1, text1, tag2, text2, ...]
    if parts[0].strip():
        segments.append((current_tag, parts[0].strip()))
    for i in range(1, len(parts), 2):
        tag = parts[i].strip().upper()
        body = parts[i + 1].strip() if i + 1 < len(parts) else ""
        if body:
            segments.append((tag if tag in EMOTION_PROFILES else "DEFAULT", body))
    return segments


def _get_ffmpeg():
    return imageio_ffmpeg.get_ffmpeg_exe()


def _ensure_wav(src_path: Path, tmp_wav: Path) -> Path:
    if src_path.suffix.lower() == ".wav":
        return src_path
    cmd = [
        _get_ffmpeg(),
        "-y",
        "-i",
        str(src_path),
        "-ac",
        "1",
        "-ar",
        "24000",
        str(tmp_wav),
    ]
    res = subprocess.run(cmd, capture_output=True, text=True)
    if res.returncode != 0:
        raise RuntimeError(f"FFmpeg convert failed: {res.stderr[-200:]}")
    return tmp_wav


def shape_audio_segment(
    in_audio: Path,
    out_wav: Path,
    pitch_semitones: float = 0.0,
    tempo_mul: float = 1.0,
    gain_db: float = 0.0,
    eq_filter: str = "",
    pause_ms: int = 0,
    sr: int = 24000,
):
    filters = []
    eff_tempo = float(tempo_mul)
    if abs(pitch_semitones) >= 0.05:
        factor = 2.0 ** (pitch_semitones / 12.0)
        filters.append(f"asetrate={int(sr * factor)}")
        filters.append(f"aresample={sr}")
        eff_tempo = eff_tempo / factor
    eff_tempo = max(0.5, min(2.0, eff_tempo))
    if abs(eff_tempo - 1.0) >= 0.01:
        filters.append(f"atempo={eff_tempo:.5f}")
    if eq_filter:
        filters.append(eq_filter)
    if abs(gain_db) >= 0.1:
        filters.append(f"volume={gain_db:+.1f}dB")
    # Prevent clipping on shouting/loud boosts
    filters.append("alimiter=limit=0.95:attack=5:release=50")
    if pause_ms > 0:
        filters.append(f"apad=pad_dur={pause_ms / 1000.0:.3f}")

    cmd = [_get_ffmpeg(), "-y", "-i", str(in_audio), "-ac", "1", "-ar", str(sr)]
    if filters:
        cmd.extend(["-af", ",".join(filters)])
    cmd.append(str(out_wav))
    res = subprocess.run(cmd, capture_output=True, text=True)
    if res.returncode != 0:
        raise RuntimeError(f"FFmpeg segment filter failed: {res.stderr[-220:]}")


def concat_wavs_to_mp3(wav_paths: list[Path], out_mp3: Path):
    if len(wav_paths) == 1:
        cmd = [
            _get_ffmpeg(), "-y", "-i", str(wav_paths[0]),
            "-codec:a", "libmp3lame", "-qscale:a", "2", str(out_mp3),
        ]
        res = subprocess.run(cmd, capture_output=True, text=True)
        if res.returncode != 0:
            raise RuntimeError(f"FFmpeg mp3 encode failed: {res.stderr[-200:]}")
        return

    list_file = out_mp3.with_suffix(".concat.txt")
    try:
        lines = []
        for wp in wav_paths:
            escaped = str(wp.resolve()).replace("'", "'\\''")
            lines.append(f"file '{escaped}'")
        list_file.write_text("\n".join(lines), encoding="utf-8")
        cmd = [
            _get_ffmpeg(), "-y", "-f", "concat", "-safe", "0",
            "-i", str(list_file),
            "-codec:a", "libmp3lame", "-qscale:a", "2",
            str(out_mp3),
        ]
        res = subprocess.run(cmd, capture_output=True, text=True)
        if res.returncode != 0:
            raise RuntimeError(f"FFmpeg concat failed: {res.stderr[-200:]}")
    finally:
        if list_file.is_file():
            try:
                list_file.unlink()
            except OSError:
                pass


def get_engine():
    global _engine
    if _engine is not None:
        return _engine
    with _lock:
        if _engine is not None:
            return _engine
        if not CKPT_FILE.is_file() or not VOCAB_FILE.is_file():
            raise RuntimeError("Model F5-TTS tiếng Việt chưa sẵn sàng trong d:\\AUTO\\models\\f5_vi.")
        ffmpeg_exe = _get_ffmpeg()
        ffmpeg_dir = str(Path(ffmpeg_exe).parent)
        if ffmpeg_dir not in os.environ.get("PATH", ""):
            os.environ["PATH"] = ffmpeg_dir + os.pathsep + os.environ.get("PATH", "")
        import pydub
        pydub.AudioSegment.converter = ffmpeg_exe

        import torch
        from f5_tts.api import F5TTS

        device = "cuda" if torch.cuda.is_available() else "cpu"
        _engine = F5TTS(
            model="F5TTS_Base",
            ckpt_file=str(CKPT_FILE),
            vocab_file=str(VOCAB_FILE),
            device=device,
        )
        return _engine


def synthesize(
    gen_text: str,
    ref_audio_path: Path,
    ref_text: str,
    out_mp3_path: Path,
    speed: float = 1.0,
    pitch: float = 0.0,
    voices_meta: dict | None = None,
) -> Path:
    engine = get_engine()
    segments = parse_emotion_segments(gen_text)
    if not segments:
        raise RuntimeError("Nội dung cần đọc đang trống.")

    tmp_files = []
    shaped_wavs = []
    try:
        tmp_ref = out_mp3_path.with_suffix(".ref.wav")
        ref_wav = _ensure_wav(ref_audio_path, tmp_ref)
        if ref_wav == tmp_ref:
            tmp_files.append(tmp_ref)

        base_ref_text = (ref_text or "").strip().lower()

        for idx, (tag, seg_text) in enumerate(segments):
            prof = EMOTION_PROFILES.get(tag, EMOTION_PROFILES["DEFAULT"])

            # Optional emotion-specific reference clip (e.g. voices/adam_shouting.wav)
            seg_ref_wav = ref_wav
            seg_ref_text = base_ref_text
            if tag != "DEFAULT":
                alt_name = f"adam_{tag.lower()}.wav"
                alt_path = VOICES_DIR / alt_name
                if alt_path.is_file():
                    seg_ref_wav = alt_path
                    if voices_meta and alt_name in voices_meta:
                        seg_ref_text = voices_meta[alt_name].strip().lower()

            seg_speed = max(0.65, min(1.40, float(speed) * prof["speed_mul"]))
            seg_pitch = float(pitch) + prof["pitch_add"]
            clean_seg = seg_text.strip().lower()
            if tag in ("SHOUTING", "YELLING", "EXCITED") and not clean_seg.endswith(("!", "?")):
                clean_seg += "!"

            raw_wav = out_mp3_path.with_suffix(f".s{idx}.raw.wav")
            shaped_wav = out_mp3_path.with_suffix(f".s{idx}.wav")
            tmp_files.extend([raw_wav, shaped_wav])

            with _lock:
                wav, sr, _ = engine.infer(
                    ref_file=str(seg_ref_wav),
                    ref_text=seg_ref_text,
                    gen_text=clean_seg,
                    speed=seg_speed,
                    remove_silence=False,
                )
            sf.write(str(raw_wav), wav, sr)
            pause = prof["pause_ms"] if idx < len(segments) - 1 else 0
            shape_audio_segment(
                in_audio=raw_wav,
                out_wav=shaped_wav,
                pitch_semitones=seg_pitch,
                tempo_mul=1.0,
                gain_db=prof["gain_db"],
                eq_filter=prof["eq"],
                pause_ms=pause,
                sr=int(sr),
            )
            shaped_wavs.append(shaped_wav)

        concat_wavs_to_mp3(shaped_wavs, out_mp3_path)
        return out_mp3_path
    finally:
        for f in tmp_files:
            if f.is_file():
                try:
                    f.unlink()
                except OSError:
                    pass
