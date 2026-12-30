import argparse
import os
import re
import unicodedata
from pathlib import Path

os.environ["HF_HUB_DISABLE_XET"] = "1"
os.environ["PYTHONIOENCODING"] = "utf-8"


def _strip_vi_diacritics(text: str) -> str:
    text = text.replace("đ", "d").replace("Đ", "D")
    nfkd = unicodedata.normalize("NFKD", text)
    return "".join(ch for ch in nfkd if not unicodedata.combining(ch))


def _normalize_lyrics(raw: str, strip_diacritics: bool = False) -> str:
    txt = (raw or "").strip()
    if not txt:
        return "[instrumental]"
    # Remove syllable-splitting hyphens inside words (e.g. "On-ly" -> "Only")
    txt = re.sub(r"(?<=[A-Za-z])-(?=[A-Za-z])", "", txt)
    if strip_diacritics:
        txt = _strip_vi_diacritics(txt)
    low = txt.lower()
    if not any(tag in low for tag in ("[verse]", "[chorus]", "[bridge]", "[intro]", "[outro]", "[instrumental]")):
        txt = "[verse]\n" + txt
    return txt


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--prompt", type=str, required=True)
    parser.add_argument("--lyrics", type=str, default="")
    parser.add_argument("--lyrics_file", type=str, default="")
    parser.add_argument("--src_lyrics_file", type=str, default="")
    parser.add_argument("--duration", type=float, default=30.0)
    parser.add_argument("--steps", type=int, default=30)
    parser.add_argument("--ref_audio", type=str, default="")
    parser.add_argument("--ref_strength", type=float, default=0.60)
    parser.add_argument("--output", type=str, required=True)
    args = parser.parse_args()

    raw_lyrics = args.lyrics
    if args.lyrics_file and Path(args.lyrics_file).is_file():
        raw_lyrics = Path(args.lyrics_file).read_text(encoding="utf-8")
    lyrics = _normalize_lyrics(raw_lyrics, strip_diacritics=False)

    raw_src_lyrics = ""
    if args.src_lyrics_file and Path(args.src_lyrics_file).is_file():
        raw_src_lyrics = Path(args.src_lyrics_file).read_text(encoding="utf-8").strip()
    src_lyrics = _normalize_lyrics(raw_src_lyrics, strip_diacritics=True) if raw_src_lyrics else "[verse]\nOriginal song"

    from acestep.pipeline_ace_step import ACEStepPipeline

    base_ckpt = Path(__file__).resolve().parent / "models" / "ace_step"
    base_ckpt.mkdir(parents=True, exist_ok=True)
    ckpt_dir = str(base_ckpt)
    snaps = list((base_ckpt / "models--ACE-Step--ACE-Step-v1-3.5B" / "snapshots").glob("*"))
    for s in snaps:
        if (s / "ace_step_transformer" / "diffusion_pytorch_model.safetensors").is_file():
            ckpt_dir = str(s)
            break

    pipe = ACEStepPipeline(
        checkpoint_dir=ckpt_dir,
        dtype="bfloat16",
        torch_compile=False,
        cpu_offload=True,
        overlapped_decode=True,
    )

    use_ref = bool(args.ref_audio and Path(args.ref_audio).is_file())
    if use_ref:
        import soundfile as sf
        eff_duration = min(120.0, max(5.0, float(sf.info(args.ref_audio).duration)))
        # FlowEdit lyric-only mode:
        # - Steps [0 .. n_min) are SKIPPED -> locks original melody, beat & instruments.
        # - Steps [n_min .. n_max=1.0) run FlowEdit (Vt_tar - Vt_src) -> swaps lyrics cleanly.
        # - Never let n_max < 1.0, otherwise steps [n_max .. 1.0) fall into unguided generation.
        strength = max(0.20, min(0.85, float(args.ref_strength)))
        n_min = round(max(0.42, min(0.75, 0.35 + strength * 0.42)), 2)
        n_max = 1.0
        eff_steps = max(35, int(args.steps))
        neutral_prompt = "keep original music, keep original beat and melody, vocal"
        pipe(
            task="edit",
            src_audio_path=args.ref_audio,
            audio_duration=eff_duration,
            prompt=neutral_prompt,
            lyrics=src_lyrics,
            edit_target_prompt=neutral_prompt,
            edit_target_lyrics=lyrics,
            edit_n_min=n_min,
            edit_n_max=n_max,
            infer_step=eff_steps,
            guidance_scale=15.0,
            scheduler_type="euler",
            save_path=args.output,
        )
    else:
        pipe(
            task="text2music",
            audio_duration=min(120.0, max(10.0, float(args.duration))),
            prompt=args.prompt,
            lyrics=lyrics,
            infer_step=int(args.steps),
            guidance_scale=15.0,
            scheduler_type="euler",
            cfg_type="apg",
            omega_scale=10.0,
            guidance_interval=0.5,
            guidance_interval_decay=0.0,
            min_guidance_scale=3.0,
            use_erg_tag=True,
            use_erg_lyric=True,
            use_erg_diffusion=True,
            save_path=args.output,
        )


if __name__ == "__main__":
    main()
