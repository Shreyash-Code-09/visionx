"""
FastAPI Inference Server
========================
POST /predict  — Upload an image → returns verdict + confidence + heatmap

Run:
    uvicorn api.server:app --host 0.0.0.0 --port 8000 --reload
"""

import io
import base64
import os
from pathlib import Path

import cv2
import numpy as np
import torch
from torchvision import transforms
from PIL import Image
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import matplotlib.cm as cm

from fastapi import FastAPI, File, UploadFile, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pydantic import BaseModel

# ─── Lazy imports (avoid circular) ──────────────────────────────────────────
import sys
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from model.deepfake_model import DeepFakeDetector, GradCAM

# ─── Config ─────────────────────────────────────────────────────────────────

DEVICE = torch.device("cuda" if torch.cuda.is_available() else "cpu")
MODEL_PATH = os.environ.get("MODEL_PATH", "./checkpoints/best_model.pth")
IMG_SIZE   = 380

IMAGENET_MEAN = [0.485, 0.456, 0.406]
IMAGENET_STD  = [0.229, 0.224, 0.225]

transform = transforms.Compose([
    transforms.Resize((IMG_SIZE, IMG_SIZE)),
    transforms.ToTensor(),
    transforms.Normalize(IMAGENET_MEAN, IMAGENET_STD),
])

# ─── Model Loader (singleton) ────────────────────────────────────────────────

_model: DeepFakeDetector | None = None
_gradcam: GradCAM | None = None

def get_model() -> tuple[DeepFakeDetector, GradCAM]:
    global _model, _gradcam
    if _model is None:
        _model = DeepFakeDetector(pretrained=False).to(DEVICE)
        if os.path.exists(MODEL_PATH):
            _model.load_state_dict(torch.load(MODEL_PATH, map_location=DEVICE))
            print(f"[Server] Loaded weights from {MODEL_PATH}")
        else:
            print(f"[Server] WARNING: No weights found at {MODEL_PATH}. Using random init.")
        _model.eval()
        _gradcam = GradCAM(_model)
    return _model, _gradcam


# ─── Heatmap Overlay ─────────────────────────────────────────────────────────

def overlay_heatmap(original_img: np.ndarray, cam: np.ndarray,
                    alpha: float = 0.45) -> str:
    """
    Blend GradCAM heatmap onto original image.
    Returns base64-encoded PNG string.
    """
    h, w = original_img.shape[:2]
    cam_resized = cv2.resize(cam, (w, h))

    # Colormap: blue (safe/real) → red (fake/manipulated)
    colormap = cm.get_cmap("RdBu_r")
    heatmap = colormap(cam_resized)[:, :, :3]  # drop alpha
    heatmap = (heatmap * 255).astype(np.uint8)

    # Weighted blend
    overlay = cv2.addWeighted(original_img, 1 - alpha, heatmap, alpha, 0)

    # Encode to base64
    _, buffer = cv2.imencode(".png", cv2.cvtColor(overlay, cv2.COLOR_RGB2BGR))
    return base64.b64encode(buffer).decode("utf-8")


def fft_spectrum_b64(tensor: torch.Tensor) -> str:
    """Return base64 PNG of FFT magnitude spectrum for the input image."""
    img = tensor.squeeze(0).cpu()  # (C, H, W)
    # Un-normalise
    mean = torch.tensor(IMAGENET_MEAN).view(3, 1, 1)
    std  = torch.tensor(IMAGENET_STD).view(3, 1, 1)
    img = (img * std + mean).clamp(0, 1)

    fft = torch.fft.fft2(img, norm="ortho")
    fft_shifted = torch.fft.fftshift(fft)
    magnitude = torch.abs(fft_shifted) + 1e-8
    log_mag = torch.log(magnitude).mean(dim=0).numpy()  # grayscale avg

    log_mag = (log_mag - log_mag.min()) / (log_mag.max() - log_mag.min() + 1e-8)
    fig, ax = plt.subplots(figsize=(4, 4))
    ax.imshow(log_mag, cmap="inferno")
    ax.axis("off")
    ax.set_title("FFT Spectrum", color="white", fontsize=10)
    fig.patch.set_facecolor("#0a0a0a")
    buf = io.BytesIO()
    plt.savefig(buf, format="png", bbox_inches="tight", facecolor="#0a0a0a")
    plt.close()
    return base64.b64encode(buf.getvalue()).decode("utf-8")


# ─── FastAPI App ─────────────────────────────────────────────────────────────

app = FastAPI(
    title="DeepFake Detector API",
    version="1.0.0",
    description="EfficientNet-B4 + Frequency Domain ensemble for AI image detection",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


class PredictionResponse(BaseModel):
    verdict: str            # "REAL" or "FAKE"
    confidence: float       # 0.0 – 1.0 (confidence in verdict)
    fake_probability: float # raw P(fake)
    heatmap_b64: str        # base64 PNG of attention overlay
    fft_b64: str            # base64 PNG of FFT spectrum
    analysis: dict          # extra details


@app.get("/")
def root():
    return {"status": "ok", "model": "DeepFakeDetector v1.0"}


@app.post("/predict", response_model=PredictionResponse)
async def predict(file: UploadFile = File(...)):
    # ── Validate
    if file.content_type not in {"image/jpeg", "image/png", "image/webp", "image/bmp"}:
        raise HTTPException(400, "Unsupported image format. Use JPEG, PNG, or WebP.")

    raw = await file.read()
    if len(raw) > 20 * 1024 * 1024:
        raise HTTPException(413, "Image too large (max 20 MB).")

    # ── Load image
    try:
        pil_img = Image.open(io.BytesIO(raw)).convert("RGB")
    except Exception:
        raise HTTPException(400, "Could not decode image.")

    original_np = np.array(pil_img)
    tensor = transform(pil_img).unsqueeze(0).to(DEVICE)

    model, gradcam = get_model()

    # ── Inference
    with torch.no_grad():
        logit = model(tensor)
        fake_prob = torch.sigmoid(logit).item()

    # ── GradCAM heatmap
    cam = gradcam.generate(tensor.clone().requires_grad_(True))
    heatmap_b64 = overlay_heatmap(original_np, cam)

    # ── FFT spectrum
    fft_b64 = fft_spectrum_b64(tensor)

    # ── Verdict
    verdict = "FAKE" if fake_prob >= 0.5 else "REAL"
    confidence = fake_prob if verdict == "FAKE" else (1.0 - fake_prob)

    # ── Analysis details
    analysis = {
        "model_version": "EfficientNet-B4 + FFT ensemble",
        "image_size": list(pil_img.size),
        "attention_peak": float(cam.max()),
        "freq_anomaly_score": float(cam.mean()),
        "threshold_used": 0.5,
    }

    return PredictionResponse(
        verdict=verdict,
        confidence=round(confidence, 4),
        fake_probability=round(fake_prob, 4),
        heatmap_b64=heatmap_b64,
        fft_b64=fft_b64,
        analysis=analysis,
    )


@app.get("/health")
def health():
    model, _ = get_model()
    total_params = sum(p.numel() for p in model.parameters())
    return {
        "status": "healthy",
        "device": str(DEVICE),
        "model_params": total_params,
        "weights_loaded": os.path.exists(MODEL_PATH),
    }
