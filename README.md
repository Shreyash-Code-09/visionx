# 👁 VisionX — AI Deepfake Forensics

> Detect AI-generated and manipulated images using **EfficientNet-B4** + **Frequency Domain Analysis** with a sleek React frontend powered by **VisionX**.

![Python](https://img.shields.io/badge/Python-3.10+-blue)
![PyTorch](https://img.shields.io/badge/PyTorch-2.1+-orange)
![FastAPI](https://img.shields.io/badge/FastAPI-0.104+-green)
![React](https://img.shields.io/badge/React-18+-61DAFB?logo=react)
![Vite](https://img.shields.io/badge/Vite-5+-646CFF?logo=vite)
![License](https://img.shields.io/badge/License-MIT-lightgrey)

---

## 🎬 Demo

<!-- Add your demo GIF or video here after recording -->
> 📹 _Record a screen capture using Win+G (Windows) or Cmd+Shift+5 (Mac), then add it here._

---

## 🧠 How It Works

The model uses a **dual-branch ensemble** architecture:

```
Input Image
     │
     ├─── Spatial Branch (EfficientNet-B4) ──→ 256-dim features
     │     └── Detects visual artefacts: blurring, unnatural textures
     │
     └─── Frequency Branch (FFT + CNN) ──────→ 256-dim features
           └── Detects high-freq fingerprints left by GANs/diffusion

              [Fusion Layer: 512 → 256 → 128]
                          │
                    Binary Classifier
                    REAL  vs  FAKE
```

**GradCAM** highlights which regions of the image influenced the decision most.

---

## 📁 Project Structure

```
visionx/
├── src/
│   ├── main.jsx               # React entry point
│   └── VisionX.jsx            # ✨ New VisionX frontend (replaces old index.html)
├── index.html                 # Vite HTML shell
├── vite.config.js             # Vite configuration
├── package.json               # Frontend dependencies
├── deepfake_model.py          # EfficientNet + FFT model + GradCAM
├── server.py                  # FastAPI inference server
├── train.py                   # Training script
├── detect.py                  # CLI inference tool
├── prepare_dataset.py         # Download & prepare datasets
├── requirements.txt           # Python dependencies
└── README.md
```

---

## 🚀 Quick Start

### Frontend (VisionX UI)

```bash
# Install Node dependencies
npm install

# Start dev server
npm run dev
# → Open http://localhost:5173
```

```bash
# Build for production
npm run build
npm run preview
```

### Backend (Python API)

```bash
# Install Python dependencies
pip install -r requirements.txt
```

#### Prepare dataset

```bash
# Demo mode (no login needed, ~200 images)
python prepare_dataset.py --source demo --n_demo 200

# Kaggle dataset (140k faces)
python prepare_dataset.py --source kaggle

# Your own dataset
python prepare_dataset.py --source custom \
    --real_dir /path/to/real \
    --fake_dir /path/to/fake
```

#### Train

```bash
python train.py --data_dir ./dataset --epochs 20 --batch_size 16
# Weights saved to: checkpoints/best_model.pth
```

#### Run inference

```bash
# CLI — single image
python detect.py --image path/to/image.jpg --heatmap

# CLI — folder
python detect.py --folder ./test_images/ --output results.csv

# API server
uvicorn server:app --host 0.0.0.0 --port 8000 --reload
# Swagger UI → http://localhost:8000/docs
```

---

## 📊 Recommended Datasets

| Dataset | Size | Link |
|---------|------|------|
| 140k Real & Fake Faces | ~300 MB | [Kaggle](https://www.kaggle.com/datasets/xhlulu/140k-real-and-fake-faces) |
| FaceForensics++ | ~200 GB | [GitHub](https://github.com/ondyari/FaceForensics) |
| DFDC (Facebook) | ~470 GB | [Kaggle](https://www.kaggle.com/c/deepfake-detection-challenge) |
| Celeb-DF | ~2 GB | [GitHub](https://github.com/yuezunli/celeb-deepfakeforensics) |

---

## 🏗️ Architecture Details

### Spatial Branch
- **Backbone**: EfficientNet-B4 (pretrained on ImageNet)
- **Input**: 380×380 RGB images
- **Output**: 256-dimensional feature vector

### Frequency Branch
- **Transform**: 2D FFT → log magnitude spectrum
- **Architecture**: 3-block CNN on the spectrum
- **Output**: 256-dimensional feature vector

### Fusion
- Concatenated 512-dim → FC(256) → ReLU → FC(128) → sigmoid

### Loss
- Binary Focal Loss (α=0.75, γ=2.0) for class imbalance

---

## 📈 Expected Performance

Trained on 140k dataset with 20 epochs:

| Metric | Score |
|--------|-------|
| AUC-ROC | ~0.97 |
| Accuracy | ~95% |
| F1 Score | ~0.94 |

---

## 🌐 API Reference

### `POST /predict`

**Request**: `multipart/form-data` with `file` field

**Response**:
```json
{
  "verdict": "FAKE",
  "confidence": 0.923,
  "fake_probability": 0.923,
  "heatmap_b64": "<base64 PNG>",
  "fft_b64": "<base64 PNG>",
  "analysis": {
    "model_version": "EfficientNet-B4 + FFT ensemble",
    "image_size": [512, 512],
    "attention_peak": 0.98,
    "freq_anomaly_score": 0.34
  }
}
```

---

## 📝 License

MIT License.

---

## 🙏 References

- [EfficientNet](https://arxiv.org/abs/1905.11946) — Tan & Le, 2019
- [FaceForensics++](https://arxiv.org/abs/1901.08971) — Rössler et al., 2019
- [Frequency-domain analysis for deepfake detection](https://arxiv.org/abs/2003.08685)
- [GradCAM](https://arxiv.org/abs/1610.02391) — Selvaraju et al., 2017
