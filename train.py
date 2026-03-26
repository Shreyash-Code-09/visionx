"""
Training Script for DeepFake Detector
======================================
Supports FaceForensics++, DFDC, and custom real/fake folder datasets.

Usage:
    python train.py --data_dir ./dataset --epochs 20 --batch_size 32
"""

import os
import argparse
import json
from pathlib import Path

import torch
import torch.nn as nn
from torch.utils.data import Dataset, DataLoader, random_split
from torch.optim import AdamW
from torch.optim.lr_scheduler import CosineAnnealingLR
from torchvision import transforms
from PIL import Image
import numpy as np
from sklearn.metrics import roc_auc_score, confusion_matrix
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt

from model.deepfake_model import DeepFakeDetector

# ─── Dataset ────────────────────────────────────────────────────────────────

IMAGENET_MEAN = [0.485, 0.456, 0.406]
IMAGENET_STD  = [0.229, 0.224, 0.225]

def get_transforms(split: str):
    if split == "train":
        return transforms.Compose([
            transforms.Resize((380, 380)),
            transforms.RandomHorizontalFlip(),
            transforms.RandomRotation(10),
            transforms.ColorJitter(brightness=0.2, contrast=0.2, saturation=0.1),
            transforms.RandomGrayscale(p=0.05),
            transforms.ToTensor(),
            transforms.Normalize(IMAGENET_MEAN, IMAGENET_STD),
        ])
    else:
        return transforms.Compose([
            transforms.Resize((380, 380)),
            transforms.ToTensor(),
            transforms.Normalize(IMAGENET_MEAN, IMAGENET_STD),
        ])


class DeepFakeDataset(Dataset):
    """
    Expects the following folder structure:
        data_dir/
            real/   ← genuine images
            fake/   ← AI-generated / deepfake images
    """

    def __init__(self, data_dir: str, split: str = "train"):
        self.transform = get_transforms(split)
        self.samples: list[tuple[Path, int]] = []

        real_dir = Path(data_dir) / "real"
        fake_dir = Path(data_dir) / "fake"

        exts = {".jpg", ".jpeg", ".png", ".webp", ".bmp"}
        for p in sorted(real_dir.iterdir()):
            if p.suffix.lower() in exts:
                self.samples.append((p, 0))   # 0 = real
        for p in sorted(fake_dir.iterdir()):
            if p.suffix.lower() in exts:
                self.samples.append((p, 1))   # 1 = fake

        print(f"[Dataset/{split}] {sum(1 for _,l in self.samples if l==0)} real | "
              f"{sum(1 for _,l in self.samples if l==1)} fake")

    def __len__(self):
        return len(self.samples)

    def __getitem__(self, idx):
        path, label = self.samples[idx]
        img = Image.open(path).convert("RGB")
        return self.transform(img), torch.tensor(label, dtype=torch.float32)


# ─── Focal Loss ─────────────────────────────────────────────────────────────

class FocalLoss(nn.Module):
    """Binary focal loss — handles class imbalance well."""

    def __init__(self, alpha: float = 0.75, gamma: float = 2.0):
        super().__init__()
        self.alpha = alpha
        self.gamma = gamma

    def forward(self, logits, targets):
        bce = F.binary_cross_entropy_with_logits(logits, targets, reduction="none")
        pt = torch.exp(-bce)
        focal = self.alpha * (1 - pt) ** self.gamma * bce
        return focal.mean()


# ─── Metrics ────────────────────────────────────────────────────────────────

def compute_metrics(labels, probs, threshold=0.5):
    preds = (probs >= threshold).astype(int)
    cm = confusion_matrix(labels, preds)
    tn, fp, fn, tp = cm.ravel()
    acc  = (tp + tn) / (tp + tn + fp + fn + 1e-8)
    prec = tp / (tp + fp + 1e-8)
    rec  = tp / (tp + fn + 1e-8)
    f1   = 2 * prec * rec / (prec + rec + 1e-8)
    auc  = roc_auc_score(labels, probs)
    return dict(accuracy=acc, precision=prec, recall=rec, f1=f1, auc=auc)


# ─── Training Loop ──────────────────────────────────────────────────────────

def train(args):
    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    print(f"Device: {device}")

    # ── Data
    full_dataset = DeepFakeDataset(args.data_dir, split="train")
    val_size  = int(len(full_dataset) * 0.15)
    train_size = len(full_dataset) - val_size
    train_ds, val_ds = random_split(full_dataset, [train_size, val_size],
                                    generator=torch.Generator().manual_seed(42))

    train_loader = DataLoader(train_ds, batch_size=args.batch_size,
                              shuffle=True,  num_workers=4, pin_memory=True)
    val_loader   = DataLoader(val_ds,   batch_size=args.batch_size,
                              shuffle=False, num_workers=4, pin_memory=True)

    # ── Model
    model = DeepFakeDetector(pretrained=True).to(device)

    # ── Optimizer
    optimizer = AdamW(model.parameters(), lr=args.lr, weight_decay=1e-4)
    scheduler = CosineAnnealingLR(optimizer, T_max=args.epochs, eta_min=1e-6)
    criterion = FocalLoss(alpha=0.75, gamma=2.0)

    # ── Training
    best_auc = 0.0
    history = {"train_loss": [], "val_loss": [], "val_auc": [], "val_acc": []}
    os.makedirs(args.output_dir, exist_ok=True)

    for epoch in range(1, args.epochs + 1):
        model.train()
        running_loss = 0.0
        for imgs, labels in train_loader:
            imgs, labels = imgs.to(device), labels.to(device)
            optimizer.zero_grad()
            logits = model(imgs)
            loss = criterion(logits, labels)
            loss.backward()
            nn.utils.clip_grad_norm_(model.parameters(), 1.0)
            optimizer.step()
            running_loss += loss.item() * imgs.size(0)

        train_loss = running_loss / train_size
        scheduler.step()

        # ── Validation
        model.eval()
        all_probs, all_labels = [], []
        val_loss = 0.0
        with torch.no_grad():
            for imgs, labels in val_loader:
                imgs, labels = imgs.to(device), labels.to(device)
                logits = model(imgs)
                loss = criterion(logits, labels)
                val_loss += loss.item() * imgs.size(0)
                probs = torch.sigmoid(logits).cpu().numpy()
                all_probs.extend(probs.tolist())
                all_labels.extend(labels.cpu().numpy().tolist())

        val_loss /= val_size
        metrics = compute_metrics(np.array(all_labels), np.array(all_probs))

        print(f"Epoch {epoch:03d}/{args.epochs} | "
              f"train_loss={train_loss:.4f} val_loss={val_loss:.4f} | "
              f"AUC={metrics['auc']:.4f} ACC={metrics['accuracy']:.4f}")

        history["train_loss"].append(train_loss)
        history["val_loss"].append(val_loss)
        history["val_auc"].append(metrics["auc"])
        history["val_acc"].append(metrics["accuracy"])

        if metrics["auc"] > best_auc:
            best_auc = metrics["auc"]
            torch.save(model.state_dict(),
                       os.path.join(args.output_dir, "best_model.pth"))
            print(f"  ✓ Saved best model (AUC={best_auc:.4f})")

    # ── Save last model + history
    torch.save(model.state_dict(), os.path.join(args.output_dir, "last_model.pth"))
    with open(os.path.join(args.output_dir, "history.json"), "w") as f:
        json.dump(history, f, indent=2)

    _plot_history(history, args.output_dir)
    print(f"\nTraining complete. Best AUC: {best_auc:.4f}")


def _plot_history(history, output_dir):
    fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(12, 4))
    ax1.plot(history["train_loss"], label="Train Loss")
    ax1.plot(history["val_loss"],   label="Val Loss")
    ax1.set_title("Loss"); ax1.legend()
    ax2.plot(history["val_auc"],  label="Val AUC")
    ax2.plot(history["val_acc"],  label="Val Accuracy")
    ax2.set_title("Metrics"); ax2.legend()
    plt.tight_layout()
    plt.savefig(os.path.join(output_dir, "training_curves.png"), dpi=150)
    plt.close()


# ─── CLI ────────────────────────────────────────────────────────────────────

if __name__ == "__main__":
    import torch.nn.functional as F   # needed for FocalLoss

    parser = argparse.ArgumentParser(description="Train DeepFake Detector")
    parser.add_argument("--data_dir",   default="./dataset",    help="Root of real/fake dataset")
    parser.add_argument("--output_dir", default="./checkpoints",help="Where to save models")
    parser.add_argument("--epochs",     type=int, default=20)
    parser.add_argument("--batch_size", type=int, default=16)
    parser.add_argument("--lr",         type=float, default=3e-4)
    args = parser.parse_args()
    train(args)
