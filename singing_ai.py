import os
import shutil
import subprocess
import sys
from pathlib import Path

import imageio_ffmpeg
import numpy as np
import soundfile as sf

BASE_DIR = Path(__file__).resolve().parent
SEED_VC_DIR = BASE_DIR / "seed_vc"
VOICES_DIR = BASE_DIR / "voices"


def _ffmpeg_env():
    env = os.environ.copy()
    env["HF_HUB_DISABLE_XET"] = "1"
    env["PYTHONIOENCODING"] = "utf-8"
    ffmpeg_exe = imageio_ffmpeg.get_ffmpeg_exe()
    ffmpeg_dir = str(Path(ffmpeg_exe).parent)
    if ffmpeg_dir not in env.get("PATH", ""):
        env["PATH"] = ffmpeg_dir + os.pathsep + env.get("PATH", "")
    return ffmpeg_exe, env


def _run_cmd(cmd, cwd=None, env=None):
    return subprocess.run(
        cmd,
        cwd=cwd,
        env=env,
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
    )


def _to_wav(src: Path, dst_wav: Path, sr: int = 44100, channels: int = 2, max_sec: float | None = None):
    ffmpeg_exe, env = _ffmpeg_env()
    cmd = [ffmpeg_exe, "-y", "-i", str(src)]
    if max_sec is not None:
        cmd.extend(["-t", str(float(max_sec))])
    cmd.extend(["-ac", str(channels), "-ar", str(sr), str(dst_wav)])
    res = _run_cmd(cmd, env=env)
    if res.returncode != 0:
        raise RuntimeError(f"FFmpeg convert failed: {(res.stderr or '')[-240:]}")


def _to_mp3(src_wav: Path, dst_mp3: Path):
    ffmpeg_exe, env = _ffmpeg_env()
    cmd = [ffmpeg_exe, "-y", "-i", str(src_wav), "-codec:a", "libmp3lame", "-qscale:a", "2", str(dst_mp3)]
    res = _run_cmd(cmd, env=env)
    if res.returncode != 0:
        raise RuntimeError(f"FFmpeg mp3 failed: {(res.stderr or '')[-240:]}")


def _audio_rms(wav_path: Path) -> float:
    try:
        data, _ = sf.read(str(wav_path))
        if data.size == 0:
            return 0.0
        return float(np.sqrt(np.mean(np.square(data, dtype=np.float64))))
    except Exception:
        return 0.0


def separate_song(input_audio: Path, job_dir: Path) -> tuple[Path, Path]:
    """Use Demucs (htdemucs, 2 stems) on GPU to separate vocals and instrumental beat."""
    job_dir.mkdir(parents=True, exist_ok=True)
    src_wav = job_dir / "source_song.wav"
    _to_wav(input_audio, src_wav, sr=44100, channels=2)

    _, env = _ffmpeg_env()
    demucs_out = job_dir / "demucs_out"
    cmd = [
        sys.executable, "-m", "demucs",
        "-n", "htdemucs",
        "--two-stems", "vocals",
        "-o", str(demucs_out),
        str(src_wav),
    ]
    res = _run_cmd(cmd, env=env)
    if res.returncode != 0:
        raise RuntimeError(f"Demucs tách beat lỗi: {(res.stderr or res.stdout or '')[-300:]}")

    stem_dir = demucs_out / "htdemucs" / src_wav.stem
    vocals_wav = stem_dir / "vocals.wav"
    beat_wav = stem_dir / "no_vocals.wav"
    if not vocals_wav.is_file() or not beat_wav.is_file():
        raise RuntimeError("Không tìm thấy file tách giọng/beat sau khi chạy Demucs.")

    final_vocal_wav = job_dir / "vocals.wav"
    final_beat_wav = job_dir / "beat.wav"
    final_vocal_mp3 = job_dir / "vocals.mp3"
    final_beat_mp3 = job_dir / "beat.mp3"

    shutil.copy2(vocals_wav, final_vocal_wav)
    shutil.copy2(beat_wav, final_beat_wav)
    _to_mp3(final_vocal_wav, final_vocal_mp3)
    _to_mp3(final_beat_wav, final_beat_mp3)

    shutil.rmtree(demucs_out, ignore_errors=True)
    src_wav.unlink(missing_ok=True)
    return final_vocal_mp3, final_beat_mp3


def convert_singing_voice(
    source_vocal: Path,
    target_voice: Path,
    out_wav: Path,
    pitch_shift: int = 0,
    auto_f0: bool = True,
    diffusion_steps: int = 25,
) -> Path:
    """Convert singing vocals to target voice using Seed-VC 44kHz singing model on GPU."""
    if not (SEED_VC_DIR / "inference.py").is_file():
        raise RuntimeError("Chưa cài Seed-VC trong d:\\AUTO\\seed_vc.")

    work_dir = out_wav.parent / "_seedvc_tmp"
    work_dir.mkdir(parents=True, exist_ok=True)
    src_clean = work_dir / "src_vocal.wav"
    _to_wav(source_vocal, src_clean, sr=44100, channels=1)

    _, env = _ffmpeg_env()
    vc_out_dir = work_dir / "out"
    vc_out_dir.mkdir(exist_ok=True)

    cmd = [
        sys.executable, str(SEED_VC_DIR / "inference.py"),
        "--source", str(src_clean),
        "--target", str(target_voice),
        "--output", str(vc_out_dir),
        "--f0-condition", "True",
        "--auto-f0-adjust", "True" if auto_f0 else "False",
        "--semi-tone-shift", str(int(pitch_shift)),
        "--diffusion-steps", str(int(diffusion_steps)),
        "--fp16", "True",
    ]
    res = _run_cmd(cmd, cwd=str(SEED_VC_DIR), env=env)
    if res.returncode != 0:
        raise RuntimeError(f"Seed-VC đổi giọng hát lỗi: {(res.stderr or res.stdout or '')[-350:]}")

    wavs = sorted(vc_out_dir.glob("*.wav"), key=lambda p: p.stat().st_mtime, reverse=True)
    if not wavs:
        raise RuntimeError("Seed-VC không xuất ra file âm thanh.")
    shutil.copy2(wavs[0], out_wav)
    shutil.rmtree(work_dir, ignore_errors=True)
    return out_wav


def mix_vocal_and_beat(
    vocal_wav: Path,
    beat_path: Path | None,
    out_mp3: Path,
    vocal_db: float = 1.0,
    beat_db: float = -1.5,
    reverb: bool = True,
) -> Path:
    """Mix converted vocals with instrumental beat + optional studio reverb."""
    ffmpeg_exe, env = _ffmpeg_env()

    v_filters = [f"volume={vocal_db:+.1f}dB", "highpass=f=80"]
    if reverb:
        v_filters.append("aecho=0.8:0.85:45|75:0.22|0.12")
    v_chain = ",".join(v_filters)

    if beat_path is None or not beat_path.is_file():
        cmd = [
            ffmpeg_exe, "-y", "-i", str(vocal_wav),
            "-af", f"{v_chain},alimiter=limit=0.95",
            "-codec:a", "libmp3lame", "-qscale:a", "2",
            str(out_mp3),
        ]
    else:
        fc = (
            f"[0:a]{v_chain}[v];"
            f"[1:a]volume={beat_db:+.1f}dB[b];"
            f"[v][b]amix=inputs=2:duration=longest:dropout_transition=2:normalize=0,"
            f"alimiter=limit=0.95[out]"
        )
        cmd = [
            ffmpeg_exe, "-y",
            "-i", str(vocal_wav),
            "-i", str(beat_path),
            "-filter_complex", fc,
            "-map", "[out]",
            "-codec:a", "libmp3lame", "-qscale:a", "2",
            str(out_mp3),
        ]
    res = _run_cmd(cmd, env=env)
    if res.returncode != 0:
        raise RuntimeError(f"FFmpeg mix nhạc lỗi: {(res.stderr or '')[-240:]}")
    return out_mp3


def get_target_voice_path(voice_mode: str) -> Path | None:
    """Return reference voice WAV path for 'adam' or 'google' (auto-creates google.wav once)."""
    mode = (voice_mode or "original").lower()
    if mode == "original":
        return None
    if mode == "google":
        g_wav = VOICES_DIR / "google.wav"
        if not g_wav.is_file():
            from gtts import gTTS
            tmp_mp3 = VOICES_DIR / "_google_tmp.mp3"
            gTTS(
                text="Xin chào mọi người, hôm nay trời rất đẹp và mình sẽ hát tặng các bạn một bài hát thật hay nhé.",
                lang="vi",
            ).save(str(tmp_mp3))
            _to_wav(tmp_mp3, g_wav, sr=24000, channels=1)
            tmp_mp3.unlink(missing_ok=True)
        return g_wav
    adam_wav = VOICES_DIR / "adam.wav"
    return adam_wav if adam_wav.is_file() else None


def generate_song_from_text(
    lyrics: str,
    style_prompt: str,
    job_dir: Path,
    out_mp3: Path,
    duration: float = 30.0,
    steps: int = 30,
    voice_mode: str = "adam",
    pitch_shift: int = 0,
    ref_audio_path: Path | None = None,
    ref_strength: float = 0.60,
    src_lyrics: str = "",
) -> Path:
    """Generate a full song locally via ACE-Step (FlowEdit when ref audio is given),
    optionally convert vocals to Adam or Google via Demucs + Seed-VC, and clean temp WAVs."""
    job_dir.mkdir(parents=True, exist_ok=True)
    raw_wav = job_dir / "acestep_raw.wav"
    lyrics_file = job_dir / "lyrics.txt"
    lyrics_file.write_text(lyrics.strip(), encoding="utf-8")
    src_lyrics_arg = ""
    if src_lyrics and src_lyrics.strip():
        src_lyrics_file = job_dir / "src_lyrics.txt"
        src_lyrics_file.write_text(src_lyrics.strip(), encoding="utf-8")
        src_lyrics_arg = str(src_lyrics_file)
    _, env = _ffmpeg_env()

    ref_wav_arg = ""
    if ref_audio_path is not None and ref_audio_path.is_file():
        ref_wav = job_dir / "ref_music.wav"
        # Convert to ACE-Step's native 48kHz stereo, capped at 120s for safe 8GB VRAM
        _to_wav(ref_audio_path, ref_wav, sr=48000, channels=2, max_sec=120.0)
        ref_wav_arg = str(ref_wav)

    runner = BASE_DIR / "ace_step_runner.py"
    cmd = [
        sys.executable, str(runner),
        "--prompt", style_prompt.strip() or "vietnamese pop, male vocal, emotional, melodic",
        "--lyrics_file", str(lyrics_file),
        "--src_lyrics_file", src_lyrics_arg,
        "--duration", str(float(duration)),
        "--steps", str(int(steps)),
        "--ref_audio", ref_wav_arg,
        "--ref_strength", str(float(ref_strength)),
        "--output", str(raw_wav),
    ]
    res = _run_cmd(cmd, cwd=str(BASE_DIR), env=env)
    if res.returncode != 0 or not raw_wav.is_file():
        raise RuntimeError(f"ACE-Step tạo bài hát lỗi: {(res.stderr or res.stdout or '')[-400:]}")

    try:
        target_voice = get_target_voice_path(voice_mode)
        if target_voice is None:
            _to_mp3(raw_wav, out_mp3)
            return out_mp3

        separate_song(raw_wav, job_dir)
        # Skip Seed-VC if Demucs found virtually no vocals (prevents converting silence to noise)
        if _audio_rms(job_dir / "vocals.wav") < 0.003:
            _to_mp3(raw_wav, out_mp3)
            return out_mp3

        converted_vocal = job_dir / "converted_vocal.wav"
        convert_singing_voice(
            source_vocal=job_dir / "vocals.wav",
            target_voice=target_voice,
            out_wav=converted_vocal,
            pitch_shift=pitch_shift,
            auto_f0=True,
            diffusion_steps=25,
        )
        mix_vocal_and_beat(
            vocal_wav=converted_vocal,
            beat_path=job_dir / "beat.wav",
            out_mp3=out_mp3,
            vocal_db=1.0,
            beat_db=-1.5,
            reverb=True,
        )
        return out_mp3
    finally:
        # Clean up large temporary WAV/JSON files to save disk space (keep final MP3)
        for p in job_dir.iterdir():
            if p.resolve() == out_mp3.resolve():
                continue
            if p.is_file():
                p.unlink(missing_ok=True)
            elif p.is_dir():
                shutil.rmtree(p, ignore_errors=True)
