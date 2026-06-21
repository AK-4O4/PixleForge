import cv2
import numpy as np


def apply_grayscale(image: np.ndarray) -> np.ndarray:
    gray = cv2.cvtColor(image, cv2.COLOR_RGBA2GRAY)
    gray_rgba = cv2.cvtColor(gray, cv2.COLOR_GRAY2RGBA)
    gray_rgba[:, :, 3] = image[:, :, 3]
    return gray_rgba


def apply_hsv_mask(image: np.ndarray, hue_lower: int, hue_upper: int) -> np.ndarray:
    """Remove background by keeping only pixels within the HSV hue range."""
    rgb = image[:, :, :3]
    hsv = cv2.cvtColor(rgb, cv2.COLOR_RGB2HSV)
    lower_bound = np.array([hue_lower, 50, 50])
    upper_bound = np.array([hue_upper, 255, 255])
    mask = cv2.inRange(hsv, lower_bound, upper_bound)
    result = image.copy()
    # mask == 255 → pixel IS the background color → make transparent
    # mask == 0   → pixel is NOT background (subject) → keep it
    result[mask != 0, 3] = 0
    return result



def apply_rgb_adjust(image: np.ndarray, r_scale: float, g_scale: float, b_scale: float) -> np.ndarray:
    """
    Scale each RGB channel independently.
    r_scale, g_scale, b_scale: 0.0 to 2.0 (1.0 = no change).
    """
    result = image.copy().astype(np.float32)
    result[:, :, 0] = np.clip(result[:, :, 0] * r_scale, 0, 255)
    result[:, :, 1] = np.clip(result[:, :, 1] * g_scale, 0, 255)
    result[:, :, 2] = np.clip(result[:, :, 2] * b_scale, 0, 255)
    return result.astype(np.uint8)


def apply_hue_shift(image: np.ndarray, hue_shift: int) -> np.ndarray:
    """
    Rotate the hue channel by hue_shift degrees (-180 to 180).
    OpenCV HSV hue range is 0–179, so we shift accordingly.
    """
    rgb = image[:, :, :3]
    alpha = image[:, :, 3]
    hsv = cv2.cvtColor(rgb, cv2.COLOR_RGB2HSV).astype(np.int32)
    # Shift hue (OpenCV hue is 0-179, representing 0-360 degrees)
    hsv[:, :, 0] = (hsv[:, :, 0] + hue_shift) % 180
    hsv = hsv.astype(np.uint8)
    shifted_rgb = cv2.cvtColor(hsv, cv2.COLOR_HSV2RGB)
    return np.dstack((shifted_rgb, alpha))


def apply_saturation(image: np.ndarray, saturation: float) -> np.ndarray:
    """
    Scale saturation channel. saturation: 0.0 (grayscale) to 3.0 (hyper-saturated).
    1.0 = no change.
    """
    rgb = image[:, :, :3]
    alpha = image[:, :, 3]
    hsv = cv2.cvtColor(rgb, cv2.COLOR_RGB2HSV).astype(np.float32)
    hsv[:, :, 1] = np.clip(hsv[:, :, 1] * saturation, 0, 255)
    hsv = hsv.astype(np.uint8)
    adjusted_rgb = cv2.cvtColor(hsv, cv2.COLOR_HSV2RGB)
    return np.dstack((adjusted_rgb, alpha))
