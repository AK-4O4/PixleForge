import cv2
import numpy as np


def apply_gamma(image: np.ndarray, gamma: float = 1.0) -> np.ndarray:
    """Apply gamma (power-law) correction for brightness adjustment."""
    gamma = max(0.01, gamma)
    inv_gamma = 1.0 / gamma
    table = np.array([((i / 255.0) ** inv_gamma) * 255 for i in np.arange(0, 256)]).astype("uint8")
    rgb = image[:, :, :3]
    alpha = image[:, :, 3]
    adjusted_rgb = cv2.LUT(rgb, table)
    return np.dstack((adjusted_rgb, alpha))


def apply_laplacian(image: np.ndarray) -> np.ndarray:
    """Apply raw Laplacian edge detection filter."""
    rgb = image[:, :, :3]
    alpha = image[:, :, 3]
    laplacian_64f = cv2.Laplacian(rgb, cv2.CV_64F)
    abs_laplacian = np.absolute(laplacian_64f)
    laplacian_8u = np.uint8(abs_laplacian)
    return np.dstack((laplacian_8u, alpha))


def apply_sharpen(image: np.ndarray, strength: float = 1.0) -> np.ndarray:
    """
    Apply Laplacian-based unsharp mask sharpening.
    strength: 0.0 (no effect) to 3.0 (heavy sharpening).
    """
    strength = max(0.0, min(strength, 5.0))
    rgb = image[:, :, :3].astype(np.float32)
    alpha = image[:, :, 3]

    # Gaussian blur for the low-frequency base
    blurred = cv2.GaussianBlur(rgb, (5, 5), 0)

    # Laplacian of the blurred image captures high-frequency edges
    lap = cv2.Laplacian(blurred, cv2.CV_32F)

    # Unsharp mask: original + strength * edge detail
    sharpened = rgb + strength * lap
    sharpened = np.clip(sharpened, 0, 255).astype(np.uint8)
    return np.dstack((sharpened, alpha))