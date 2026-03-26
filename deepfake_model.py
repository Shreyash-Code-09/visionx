"""
DeepFake Detection Model
========================
Combines EfficientNet-B4 (spatial features) with FFT-based frequency domain analysis.
Ensemble of both branches for robust detection of AI-generated / manipulated images.
"""

import torch
import torch.nn as nn
import torch.nn.functional as F
import numpy as np
from torchvision import models
import cv2


# ─── Frequency Domain Branch ────────────────────────────────────────────────

class FrequencyBranch(nn.Module):
    """
    Analyzes artifacts in the frequency domain using FFT.
    AI-generated images often leave characteristic high-frequency signatures.
    """

    def __init__(self, out_features: int = 256):
        super().__init__()
        self.conv_block = nn.Sequential(
            nn.Conv2d(3, 32, kernel_size=3, padding=1),
            nn.BatchNorm2d(32),
            nn.ReLU(inplace=True),
            nn.MaxPool2d(2),

            nn.Conv2d(32, 64, kernel_size=3, padding=1),
            nn.BatchNorm2d(64),
            nn.ReLU(inplace=True),
            nn.MaxPool2d(2),

            nn.Conv2d(64, 128, kernel_size=3, padding=1),
            nn.BatchNorm2d(128),
            nn.ReLU(inplace=True),
            nn.AdaptiveAvgPool2d((8, 8)),
        )
        self.fc = nn.Sequential(
            nn.Linear(128 * 8 * 8, 512),
            nn.ReLU(inplace=True),
            nn.Dropout(0.3),
            nn.Linear(512, out_features),
        )

    def _compute_fft_features(self, x: torch.Tensor) -> torch.Tensor:
        """Convert image to frequency domain magnitude spectrum."""
        # x: (B, C, H, W), float in [0,1]
        fft = torch.fft.fft2(x, norm="ortho")
        fft_shifted = torch.fft.fftshift(fft)
        magnitude = torch.abs(fft_shifted) + 1e-8
        log_magnitude = torch.log(magnitude)
        # Normalize per-sample
        b = log_magnitude.shape[0]
        min_v = log_magnitude.view(b, -1).min(dim=1)[0].view(b, 1, 1, 1)
        max_v = log_magnitude.view(b, -1).max(dim=1)[0].view(b, 1, 1, 1)
        return (log_magnitude - min_v) / (max_v - min_v + 1e-8)

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        freq = self._compute_fft_features(x)   # (B, C, H, W)
        feat = self.conv_block(freq)            # (B, 128, 8, 8)
        feat = feat.view(feat.size(0), -1)
        return self.fc(feat)                    # (B, 256)


# ─── Spatial Branch (EfficientNet-B4) ───────────────────────────────────────

class SpatialBranch(nn.Module):
    """EfficientNet-B4 backbone for spatial artifact detection."""

    def __init__(self, out_features: int = 256, pretrained: bool = True):
        super().__init__()
        weights = models.EfficientNet_B4_Weights.DEFAULT if pretrained else None
        backbone = models.efficientnet_b4(weights=weights)
        # Remove classifier; keep feature extractor
        self.features = backbone.features
        self.pool = backbone.avgpool
        in_features = backbone.classifier[1].in_features
        self.head = nn.Sequential(
            nn.Dropout(0.4),
            nn.Linear(in_features, out_features),
        )

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        x = self.features(x)
        x = self.pool(x)
        x = torch.flatten(x, 1)
        return self.head(x)


# ─── Ensemble Classifier ────────────────────────────────────────────────────

class DeepFakeDetector(nn.Module):
    """
    Ensemble of spatial (EfficientNet-B4) + frequency domain branches.
    Outputs:
        logit  – raw classification score (fake=1, real=0)
        cam    – Class Activation Map for visualization
    """

    def __init__(self, pretrained: bool = True):
        super().__init__()
        self.spatial_branch = SpatialBranch(out_features=256, pretrained=pretrained)
        self.freq_branch = FrequencyBranch(out_features=256)

        self.fusion = nn.Sequential(
            nn.Linear(512, 256),
            nn.ReLU(inplace=True),
            nn.Dropout(0.3),
            nn.Linear(256, 128),
            nn.ReLU(inplace=True),
        )
        self.classifier = nn.Linear(128, 1)  # binary: real vs fake

    def forward(self, x: torch.Tensor):
        spatial_feat = self.spatial_branch(x)   # (B, 256)
        freq_feat = self.freq_branch(x)         # (B, 256)
        combined = torch.cat([spatial_feat, freq_feat], dim=1)  # (B, 512)
        fused = self.fusion(combined)           # (B, 128)
        logit = self.classifier(fused)          # (B, 1)
        return logit.squeeze(1)

    def predict(self, x: torch.Tensor):
        """Returns probability of being FAKE (0=real, 1=fake)."""
        self.eval()
        with torch.no_grad():
            logit = self.forward(x)
            prob = torch.sigmoid(logit)
        return prob


# ─── GradCAM for heatmap generation ─────────────────────────────────────────

class GradCAM:
    """
    Gradient-weighted Class Activation Mapping.
    Highlights regions the model focused on to make its decision.
    """

    def __init__(self, model: DeepFakeDetector):
        self.model = model
        self.gradients: torch.Tensor | None = None
        self.activations: torch.Tensor | None = None
        self._register_hooks()

    def _register_hooks(self):
        target_layer = self.model.spatial_branch.features[-1]

        def forward_hook(module, input, output):
            self.activations = output.detach()

        def backward_hook(module, grad_in, grad_out):
            self.gradients = grad_out[0].detach()

        target_layer.register_forward_hook(forward_hook)
        target_layer.register_full_backward_hook(backward_hook)

    def generate(self, x: torch.Tensor) -> np.ndarray:
        """
        Returns a heatmap (H×W, float32 in [0,1]) for the input image tensor.
        """
        self.model.eval()
        x = x.requires_grad_(True)
        logit = self.model(x)
        self.model.zero_grad()
        logit.sum().backward()

        grads = self.gradients          # (B, C, h, w)
        acts  = self.activations        # (B, C, h, w)
        weights = grads.mean(dim=(2, 3), keepdim=True)  # (B, C, 1, 1)
        cam = (weights * acts).sum(dim=1, keepdim=True)  # (B, 1, h, w)
        cam = F.relu(cam)
        cam = cam.squeeze().cpu().numpy()

        # Normalize to [0, 1]
        cam = (cam - cam.min()) / (cam.max() - cam.min() + 1e-8)
        return cam.astype(np.float32)
