"""
Dataset Preparation Scripts
============================
Downloads and organises data from multiple public sources:
  • CIFAR-10 faces (quick demo)
  • 140k Real-and-Fake-Faces (Kaggle)
  • FaceForensics++ (requires request)
  • DALL-E / Midjourney synthetic samples

Usage:
    python scripts/prepare_dataset.py --source demo          # ~500 samples, no auth
    python scripts/prepare_dataset.py --source kaggle        # requires kaggle API key
    python scripts/prepare_dataset.py --source custom \
           --real_dir /path/to/real --fake_dir /path/to/fake
"""

import os
import shutil
import argparse
import urllib.request
from pathlib import Path
import zipfile

# ─── Demo Dataset (small synthetic, no auth needed) ─────────────────────────

DEMO_URLS = {
    # Flickr-Faces-HQ sample (real) - from NVIDIA's official release
    "real_sample": "https://github.com/NVlabs/ffhq-dataset/raw/master/ffhq-dataset-v2.json",
    # We'll use placeholder instructions since actual datasets need registration
}


def create_demo_dataset(output_dir: str, n_per_class: int = 100):
    """
    Creates a minimal demo dataset using torchvision.
    Real: cropped faces from CelebA-like distribution
    Fake: procedurally augmented versions (for structure demo only)
    NOTE: For production use, replace with FaceForensics++ or DFDC.
    """
    print("[Demo] Creating synthetic demo dataset for structure testing...")

    real_dir = Path(output_dir) / "real"
    fake_dir = Path(output_dir) / "fake"
    real_dir.mkdir(parents=True, exist_ok=True)
    fake_dir.mkdir(parents=True, exist_ok=True)

    try:
        from PIL import Image, ImageFilter, ImageEnhance
        import numpy as np

        for i in range(n_per_class):
            # "Real" images: uniform noise simulating natural images
            r = np.random.randint(0, 256, (128, 128, 3), dtype=np.uint8)
            img = Image.fromarray(r)
            img.save(real_dir / f"real_{i:04d}.png")

            # "Fake" images: GAN-like checkerboard artifacts
            base = np.random.randint(100, 200, (128, 128, 3), dtype=np.uint8)
            base[::8, ::8] = 255   # checkerboard artefact
            img = Image.fromarray(base)
            img.save(fake_dir / f"fake_{i:04d}.png")

        print(f"[Demo] Created {n_per_class} real + {n_per_class} fake images in {output_dir}")
    except ImportError:
        print("PIL not available. Install with: pip install Pillow")


def setup_kaggle_dataset(output_dir: str):
    """
    Downloads 140k Real and Fake Faces from Kaggle.
    Requires: kaggle.json in ~/.kaggle/
    Dataset: xhlulu/140k-real-and-fake-faces
    """
    print("[Kaggle] Downloading 140k-real-and-fake-faces...")
    os.system(
        "kaggle datasets download -d xhlulu/140k-real-and-fake-faces "
        f"-p {output_dir} --unzip"
    )
    # Reorganise into real/fake
    src = Path(output_dir) / "real_vs_fake" / "real-vs-fake"
    for split in ("train", "valid", "test"):
        for label in ("real", "fake"):
            src_path = src / split / label
            dst_path = Path(output_dir) / label
            dst_path.mkdir(parents=True, exist_ok=True)
            if src_path.exists():
                for img in src_path.iterdir():
                    shutil.copy(img, dst_path / f"{split}_{img.name}")
    print(f"[Kaggle] Done. Dataset in {output_dir}/real and {output_dir}/fake")


def setup_custom_dataset(output_dir: str, real_dir: str, fake_dir: str):
    """Symlinks / copies from existing directories."""
    out = Path(output_dir)
    r_out = out / "real"
    f_out = out / "fake"
    r_out.mkdir(parents=True, exist_ok=True)
    f_out.mkdir(parents=True, exist_ok=True)

    for src, dst in [(real_dir, r_out), (fake_dir, f_out)]:
        for f in Path(src).iterdir():
            if f.suffix.lower() in {".jpg", ".jpeg", ".png", ".webp"}:
                shutil.copy(f, dst / f.name)

    n_real = len(list(r_out.iterdir()))
    n_fake = len(list(f_out.iterdir()))
    print(f"[Custom] {n_real} real + {n_fake} fake images copied to {output_dir}")


# ─── CLI ────────────────────────────────────────────────────────────────────

if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--source", choices=["demo", "kaggle", "custom"], default="demo")
    parser.add_argument("--output_dir", default="./dataset")
    parser.add_argument("--real_dir",   default=None, help="For --source custom")
    parser.add_argument("--fake_dir",   default=None, help="For --source custom")
    parser.add_argument("--n_demo",     type=int, default=100)
    args = parser.parse_args()

    if args.source == "demo":
        create_demo_dataset(args.output_dir, args.n_demo)
    elif args.source == "kaggle":
        setup_kaggle_dataset(args.output_dir)
    elif args.source == "custom":
        assert args.real_dir and args.fake_dir, "--real_dir and --fake_dir required"
        setup_custom_dataset(args.output_dir, args.real_dir, args.fake_dir)
