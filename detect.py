"""
Standalone Inference CLI
=========================
Detect deepfakes from the command line without a running server.

Usage:
    python detect.py --image path/to/image.jpg
    python detect.py --image path/to/image.jpg --weights checkpoints/best_model.pth
    python detect.py --folder path/to/images/ --output results.csv
"""

import argparse
import csv
import os
import sys
from pathlib import Path

import torch
import numpy as np
import cv2
from PIL import Image
from torchvision import transforms

sys.path.insert(0, str(Path(__file__).resolve().parent))
from model.deepfake_model import DeepFakeDetector, GradCAM

IMAGENET_MEAN = [0.485, 0.456, 0.406]
IMAGENET_STD  = [0.229, 0.224, 0.225]

transform = transforms.Compose([
    transforms.Resize((380, 380)),
    transforms.ToTensor(),
    transforms.Normalize(IMAGENET_MEAN, IMAGENET_STD),
])


def load_model(weights_path: str | None, device: torch.device) -> DeepFakeDetector:
    model = DeepFakeDetector(pretrained=False).to(device)
    if weights_path and os.path.exists(weights_path):
        model.load_state_dict(torch.load(weights_path, map_location=device))
        print(f"Loaded weights from {weights_path}")
    else:
        print("WARNING: No weights loaded. Results are random — train the model first.")
    model.eval()
    return model


def predict_single(model: DeepFakeDetector, gradcam: GradCAM,
                   image_path: str, device: torch.device,
                   save_heatmap: bool = False) -> dict:
    pil_img = Image.open(image_path).convert("RGB")
    tensor  = transform(pil_img).unsqueeze(0).to(device)

    with torch.no_grad():
        logit = model(tensor)
        fake_prob = torch.sigmoid(logit).item()

    verdict    = "FAKE" if fake_prob >= 0.5 else "REAL"
    confidence = fake_prob if verdict == "FAKE" else (1.0 - fake_prob)

    result = {
        "file": image_path,
        "verdict": verdict,
        "confidence": f"{confidence:.1%}",
        "fake_probability": f"{fake_prob:.4f}",
    }

    if save_heatmap:
        cam = gradcam.generate(tensor.clone().requires_grad_(True))
        original = np.array(pil_img)
        cam_resized = cv2.resize(cam, (original.shape[1], original.shape[0]))
        cam_uint8 = (cam_resized * 255).astype(np.uint8)
        heatmap_colored = cv2.applyColorMap(cam_uint8, cv2.COLORMAP_JET)
        heatmap_rgb = cv2.cvtColor(heatmap_colored, cv2.COLOR_BGR2RGB)
        overlay = cv2.addWeighted(original, 0.6, heatmap_rgb, 0.4, 0)
        out_path = str(Path(image_path).stem) + "_heatmap.png"
        cv2.imwrite(out_path, cv2.cvtColor(overlay, cv2.COLOR_RGB2BGR))
        result["heatmap_saved"] = out_path

    return result


def print_result(result: dict):
    verdict = result["verdict"]
    color   = "\033[91m" if verdict == "FAKE" else "\033[92m"
    reset   = "\033[0m"
    bar_len = int(float(result["fake_probability"]) * 30)
    bar     = "█" * bar_len + "░" * (30 - bar_len)

    print(f"\n{'─'*50}")
    print(f"  File     : {result['file']}")
    print(f"  Verdict  : {color}{verdict}{reset}")
    print(f"  Confidence: {result['confidence']}")
    print(f"  P(fake)  : [{bar}] {result['fake_probability']}")
    if "heatmap_saved" in result:
        print(f"  Heatmap  : {result['heatmap_saved']}")
    print(f"{'─'*50}\n")


def main():
    parser = argparse.ArgumentParser(description="DeepFake Detector CLI")
    parser.add_argument("--image",     help="Single image path")
    parser.add_argument("--folder",    help="Folder of images")
    parser.add_argument("--weights",   default="./checkpoints/best_model.pth")
    parser.add_argument("--output",    default=None, help="CSV output path for folder mode")
    parser.add_argument("--heatmap",   action="store_true", help="Save GradCAM heatmap")
    args = parser.parse_args()

    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    model  = load_model(args.weights, device)
    gradcam = GradCAM(model)

    if args.image:
        result = predict_single(model, gradcam, args.image, device, args.heatmap)
        print_result(result)

    elif args.folder:
        exts = {".jpg", ".jpeg", ".png", ".webp"}
        images = [p for p in Path(args.folder).iterdir() if p.suffix.lower() in exts]
        print(f"Processing {len(images)} images...")

        results = []
        for img_path in images:
            r = predict_single(model, gradcam, str(img_path), device, args.heatmap)
            print_result(r)
            results.append(r)

        if args.output:
            with open(args.output, "w", newline="") as f:
                writer = csv.DictWriter(f, fieldnames=results[0].keys())
                writer.writeheader()
                writer.writerows(results)
            print(f"Results saved to {args.output}")

        # Summary
        n_fake = sum(1 for r in results if r["verdict"] == "FAKE")
        print(f"\nSummary: {n_fake}/{len(results)} images flagged as FAKE")
    else:
        parser.print_help()


if __name__ == "__main__":
    main()
