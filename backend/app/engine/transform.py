import cv2
import numpy as np


def apply_rotation(image: np.ndarray, angle: float) -> np.ndarray:
    h, w = image.shape[:2]
    center = (w // 2, h // 2)
    matrix = cv2.getRotationMatrix2D(center, angle, 1.0)
    rotated = cv2.warpAffine(
        image, matrix, (w, h),
        flags=cv2.INTER_LINEAR,
        borderMode=cv2.BORDER_CONSTANT,
        borderValue=(0, 0, 0, 0)
    )
    return rotated


def apply_flip(image: np.ndarray, flip_code: int) -> np.ndarray:
    # flip_code: 1 for horizontal, 0 for vertical, -1 for both
    return cv2.flip(image, flip_code)


def apply_shear(image: np.ndarray, shear_x: float, shear_y: float) -> np.ndarray:
    """Apply shear transformation. shear_x and shear_y are shear factors (-1 to 1)."""
    h, w = image.shape[:2]
    # Build affine shear matrix
    M = np.float32([
        [1, shear_x, -shear_x * h / 2],
        [shear_y, 1, -shear_y * w / 2]
    ])
    sheared = cv2.warpAffine(
        image, M, (w, h),
        flags=cv2.INTER_LINEAR,
        borderMode=cv2.BORDER_CONSTANT,
        borderValue=(0, 0, 0, 0)
    )
    return sheared


def apply_crop(image: np.ndarray, x: int, y: int, w: int, h: int) -> np.ndarray:
    """Crop the image to the given rectangle and resize back to original dimensions."""
    img_h, img_w = image.shape[:2]
    # Clamp to image bounds
    x = max(0, min(x, img_w - 1))
    y = max(0, min(y, img_h - 1))
    x2 = max(x + 1, min(x + w, img_w))
    y2 = max(y + 1, min(y + h, img_h))

    cropped = image[y:y2, x:x2]
    # Resize back to original canvas size
    resized = cv2.resize(cropped, (img_w, img_h), interpolation=cv2.INTER_LINEAR)
    return resized