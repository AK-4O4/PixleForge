import struct
import json
import numpy as np
from fastapi import APIRouter, WebSocket
from app.engine import filters, color, transform

router = APIRouter()


@router.websocket("/ws/process")
async def process_binary_stream(websocket: WebSocket):
    await websocket.accept()

    try:
        while True:
            raw_bytes = await websocket.receive_bytes()

            # 1. Unpack Header (First 4 bytes = metadata length as little-endian uint32)
            header_bytes = raw_bytes[:4]
            metadata_length = struct.unpack('<I', header_bytes)[0]

            # 2. Extract and decode Metadata JSON
            metadata_bytes = raw_bytes[4: 4 + metadata_length]
            metadata = json.loads(metadata_bytes.decode('utf-8'))

            # 3. Extract Image Payload (raw RGBA bytes)
            image_bytes = raw_bytes[4 + metadata_length:]

            # Reconstruct the exact Canvas 2D matrix: [Height, Width, 4 (RGBA)]
            width = metadata.get("width", 800)
            height = metadata.get("height", 600)
            frame = np.frombuffer(image_bytes, dtype=np.uint8).reshape((height, width, 4))

            # ─── ENGINE SWITCHBOARD ───────────────────────────────────────────
            action = metadata.get("action")

            # ── Brightness / Tone ──────────────────────────────────────────────
            if action == "gamma":
                frame = filters.apply_gamma(frame, metadata.get("value", 1.0))

            # ── Sharpness ─────────────────────────────────────────────────────
            elif action == "sharpen":
                frame = filters.apply_sharpen(frame, metadata.get("strength", 1.0))

            elif action == "laplacian":
                frame = filters.apply_laplacian(frame)

            # ── Color Adjustments ─────────────────────────────────────────────
            elif action == "grayscale":
                frame = color.apply_grayscale(frame)

            elif action == "rgb_adjust":
                frame = color.apply_rgb_adjust(
                    frame,
                    metadata.get("r_scale", 1.0),
                    metadata.get("g_scale", 1.0),
                    metadata.get("b_scale", 1.0),
                )

            elif action == "hue_shift":
                frame = color.apply_hue_shift(frame, metadata.get("hue_shift", 0))

            elif action == "saturation":
                frame = color.apply_saturation(frame, metadata.get("saturation", 1.0))

            # ── Transforms ────────────────────────────────────────────────────
            elif action == "rotate":
                frame = transform.apply_rotation(frame, metadata.get("angle", 0.0))

            elif action == "flip":
                frame = transform.apply_flip(frame, metadata.get("flip_code", 1))

            elif action == "shear":
                frame = transform.apply_shear(
                    frame,
                    metadata.get("shear_x", 0.0),
                    metadata.get("shear_y", 0.0),
                )

            elif action == "crop":
                frame = transform.apply_crop(
                    frame,
                    metadata.get("x", 0),
                    metadata.get("y", 0),
                    metadata.get("w", width),
                    metadata.get("h", height),
                )

            # ── Segmentation / Background Removal ─────────────────────────────
            elif action == "hsv_mask":
                frame = color.apply_hsv_mask(
                    frame,
                    metadata.get("hue_lower", 0),
                    metadata.get("hue_upper", 180),
                )

            # ─────────────────────────────────────────────────────────────────

            # Flatten the multi-dimensional array back to a continuous C-style byte buffer
            processed_bytes = frame.tobytes()

            # Stream it instantly back to the client
            await websocket.send_bytes(processed_bytes)

    except Exception as e:
        print(f"Engine stream closed: {e}")