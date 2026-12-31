import time
from pathlib import Path
from contextlib import ExitStack
from unittest.mock import patch
from typing import Literal

import torch
from PIL import Image
from safetensors.torch import load_file
from fashn_vton import TryOnPipeline
import fashn_vton.pipeline as pipeline_module


Category = Literal["tops", "bottoms", "one-pieces"]
GarmentPhotoType = Literal["model", "flat-lay"]

DIFFUSION_STEPS = 30

original_pose = pipeline_module.DWposeDetector
original_parser = pipeline_module.FashnHumanParser


def cpu_pose(*args, **kwargs):
    kwargs["device"] = "cpu"
    return original_pose(*args, **kwargs)


def cpu_parser(*args, **kwargs):
    kwargs["device"] = "cpu"
    return original_parser(*args, **kwargs)


def load_checkpoint_cpu(checkpoint_path, device="cpu"):
    return load_file(
        checkpoint_path,
        device="cpu",
        backend="pread"
    )


class TryOnEngine:

    def __init__(self, weights_dir: Path):
        if not torch.cuda.is_available():
            raise RuntimeError("CUDA GPU is not available")

        if not weights_dir.is_dir():
            raise FileNotFoundError("FASHN weights directory not found")

        if not (weights_dir / "model.safetensors").is_file():
            raise FileNotFoundError("FASHN model weights not found")

        print("=" * 50, flush=True)
        print("Initializing FashionFit AI Engine", flush=True)
        print("GPU:", torch.cuda.get_device_name(0), flush=True)
        print("Weights:", weights_dir, flush=True)
        print("Preprocessing: CPU", flush=True)
        print("Diffusion: CUDA", flush=True)

        start = time.perf_counter()

        with ExitStack() as stack:
            stack.enter_context(
                patch.object(
                    pipeline_module,
                    "load_checkpoint",
                    load_checkpoint_cpu
                )
            )

            stack.enter_context(
                patch.object(
                    pipeline_module,
                    "DWposeDetector",
                    cpu_pose
                )
            )

            stack.enter_context(
                patch.object(
                    pipeline_module,
                    "FashnHumanParser",
                    cpu_parser
                )
            )

            self.pipeline = TryOnPipeline(
                weights_dir=str(weights_dir),
                device="cuda"
            )

        torch.cuda.synchronize()

        elapsed = time.perf_counter() - start

        torch.cuda.empty_cache()

        print(f"AI Engine ready in {elapsed:.2f} seconds", flush=True)
        print("=" * 50, flush=True)

    def generate(
        self,
        person_image: Image.Image,
        garment_image: Image.Image,
        category: Category = "tops",
        garment_photo_type: GarmentPhotoType = "flat-lay",
        segmentation_free: bool = False
    ) -> Image.Image:

        start = time.perf_counter()

        print(
            f"Generating try-on: {category}, {DIFFUSION_STEPS} steps",
            flush=True
        )

        try:
            with torch.inference_mode():
                result = self.pipeline(
                    person_image=person_image,
                    garment_image=garment_image,
                    category=category,
                    garment_photo_type=garment_photo_type,
                    num_samples=1,
                    num_timesteps=DIFFUSION_STEPS,
                    guidance_scale=1.5,
                    skip_cfg_last_n_steps=1,
                    seed=42,
                    segmentation_free=segmentation_free
                )

            torch.cuda.synchronize()

            if not result.images:
                raise RuntimeError("FASHN returned no images")

            output = result.images[0].convert("RGB")

            elapsed = time.perf_counter() - start

            print(
                f"Try-on completed in {elapsed:.2f} seconds",
                flush=True
            )

            return output

        finally:
            torch.cuda.empty_cache()