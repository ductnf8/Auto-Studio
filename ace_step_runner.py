import argparse
import os
from pathlib import Path

os.environ["HF_HUB_DISABLE_XET"] = "1"


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--prompt", type=str, required=True)
    parser.add_argument("--lyrics", type=str, required=True)
    parser.add_argument("--duration", type=float, default=30.0)
    parser.add_argument("--steps", type=int, default=30)
    parser.add_argument("--ref_audio", type=str, default="")
    parser.add_argument("--ref_strength", type=float, default=0.55)
    parser.add_argument("--output", type=str, required=True)
    args = parser.parse_args()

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
        eff_duration = float(sf.info(args.ref_audio).duration)
        # FlowEdit (task="edit"): keeps exact melody/beat cleanly with zero static noise
        # Higher ref_strength -> tighter adherence to original music (smaller edit window)
        strength = max(0.2, min(0.85, float(args.ref_strength)))
        n_min = round(0.15 + strength * 0.25, 2)  # ~0.20..0.36
        n_max = round(0.92 - strength * 0.20, 2)  # ~0.75..0.88
        pipe(
            task="edit",
            src_audio_path=args.ref_audio,
            audio_duration=eff_duration,
            prompt=args.prompt,
            lyrics="[verse]\nOriginal song",
            edit_target_prompt=args.prompt,
            edit_target_lyrics=args.lyrics,
            edit_n_min=n_min,
            edit_n_max=n_max,
            infer_step=int(args.steps),
            guidance_scale=12.0,
            scheduler_type="euler",
            save_path=args.output,
        )
    else:
        pipe(
            task="text2music",
            audio_duration=float(args.duration),
            prompt=args.prompt,
            lyrics=args.lyrics,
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
