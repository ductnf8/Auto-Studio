import argparse
import os
import sys
from pathlib import Path

os.environ["HF_HUB_DISABLE_XET"] = "1"


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--prompt", type=str, required=True)
    parser.add_argument("--lyrics", type=str, required=True)
    parser.add_argument("--duration", type=float, default=30.0)
    parser.add_argument("--steps", type=int, default=27)
    parser.add_argument("--ref_audio", type=str, default="")
    parser.add_argument("--ref_strength", type=float, default=0.55)
    parser.add_argument("--output", type=str, required=True)
    args = parser.parse_args()

    from acestep.pipeline_ace_step import ACEStepPipeline

    base_ckpt = Path(__file__).resolve().parent / "models" / "ace_step"
    base_ckpt.mkdir(parents=True, exist_ok=True)
    # If HuggingFace snapshot is already complete locally, load directly offline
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
    pipe(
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
        audio2audio_enable=use_ref,
        ref_audio_input=args.ref_audio if use_ref else None,
        ref_audio_strength=float(args.ref_strength),
        save_path=args.output,
    )


if __name__ == "__main__":
    main()
