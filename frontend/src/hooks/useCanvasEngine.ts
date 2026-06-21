import { useRef, useCallback } from "react";
import { useEditorStore } from "@/store/editorStore";
import type { HistoryEntry } from "@/store/editorStore";

export function useCanvasEngine() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const contextRef = useRef<CanvasRenderingContext2D | null>(null);

  /**
   * The "base frame" is a snapshot taken the first time a live-preview slider
   * is touched.  Every subsequent slider move applies its filter on this base —
   * never on the already-filtered canvas — so effects don't stack.
   * Cleared when the user releases the slider (commits) or presses Undo/Redo.
   */
  const baseFrameRef = useRef<ArrayBuffer | null>(null);

  // ─── Initialisation ────────────────────────────────────────────────────────
  const initCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    contextRef.current = canvas.getContext("2d", { willReadFrequently: true });
  }, []);

  // ─── Base-frame management ─────────────────────────────────────────────────

  /** Capture current pixels as the live-preview base (idempotent). */
  const captureBaseFrame = useCallback(() => {
    if (baseFrameRef.current) return; // already captured, don't overwrite
    const canvas = canvasRef.current;
    const ctx = contextRef.current;
    if (!canvas || !ctx) return;
    const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    // Clone the buffer so subsequent canvas writes don't mutate it
    baseFrameRef.current = imageData.data.buffer.slice(0);
  }, []);

  /**
   * Returns the base frame if one exists, otherwise the current canvas pixels.
   * Used by all live-preview dispatches so they always work from the same source.
   */
  const getDispatchFrame = useCallback((): ArrayBuffer | null => {
    if (baseFrameRef.current) return baseFrameRef.current;
    const canvas = canvasRef.current;
    const ctx = contextRef.current;
    if (!canvas || !ctx) return null;
    return ctx.getImageData(0, 0, canvas.width, canvas.height).data.buffer;
  }, []);

  /**
   * Commit the current canvas result as a history entry and clear the base.
   * Called when the user releases a slider.
   */
  const commitBaseFrame = useCallback((label: string) => {
    const canvas = canvasRef.current;
    const ctx = contextRef.current;
    if (canvas && ctx) {
      const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      useEditorStore.getState().pushHistory({ imageData, label });
    }
    baseFrameRef.current = null;
  }, []);

  /**
   * Revert the canvas to the base frame and discard it (cancel live preview).
   */
  const discardBaseFrame = useCallback(() => {
    if (!baseFrameRef.current) return;
    const canvas = canvasRef.current;
    const ctx = contextRef.current;
    if (canvas && ctx) {
      const clampedArray = new Uint8ClampedArray(baseFrameRef.current);
      const imageData = new ImageData(clampedArray, canvas.width, canvas.height);
      ctx.putImageData(imageData, 0, 0);
    }
    baseFrameRef.current = null;
  }, []);

  // ─── History ───────────────────────────────────────────────────────────────

  const saveToHistory = useCallback((label = "Edit") => {
    const canvas = canvasRef.current;
    const ctx = contextRef.current;
    if (!canvas || !ctx) return;
    const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    useEditorStore.getState().pushHistory({ imageData, label });
  }, []);

  const restoreFromHistory = useCallback((entry: HistoryEntry) => {
    const canvas = canvasRef.current;
    const ctx = contextRef.current;
    if (!ctx || !canvas) return;
    if (canvas.width !== entry.imageData.width || canvas.height !== entry.imageData.height) {
      canvas.width = entry.imageData.width;
      canvas.height = entry.imageData.height;
    }
    ctx.putImageData(entry.imageData, 0, 0);
    baseFrameRef.current = null; // always clear base on history jump
  }, []);

  // ─── Image loading ─────────────────────────────────────────────────────────

  const loadImage = useCallback((file: File) => {
    const canvas = canvasRef.current;
    const ctx = contextRef.current;
    if (!canvas || !ctx) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const img = new Image();
      img.onload = () => {
        const maxW = 900;
        const maxH = 650;
        const scale = Math.min(maxW / img.naturalWidth, maxH / img.naturalHeight, 1);
        canvas.width = Math.round(img.naturalWidth * scale);
        canvas.height = Math.round(img.naturalHeight * scale);

        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

        baseFrameRef.current = null;
        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        useEditorStore.getState().pushHistory({ imageData, label: "Original" });
        useEditorStore.getState().setHasImage(true);
      };
      if (typeof event.target?.result === "string") img.src = event.target.result;
    };
    reader.readAsDataURL(file);
  }, []);

  // ─── Frame I/O ─────────────────────────────────────────────────────────────

  const getRawBinaryFrame = useCallback((): ArrayBuffer | null => {
    const canvas = canvasRef.current;
    const ctx = contextRef.current;
    if (!canvas || !ctx) return null;
    return ctx.getImageData(0, 0, canvas.width, canvas.height).data.buffer;
  }, []);

  const paintBinaryFrame = useCallback(
    (buffer: ArrayBuffer, width: number, height: number) => {
      const ctx = contextRef.current;
      if (!ctx) return;
      const clampedArray = new Uint8ClampedArray(buffer);
      ctx.putImageData(new ImageData(clampedArray, width, height), 0, 0);
    },
    []
  );

  const downloadCanvas = useCallback((filename = "pixelforge-export.png") => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const link = document.createElement("a");
    link.download = filename;
    link.href = canvas.toDataURL("image/png");
    link.click();
  }, []);

  const getCanvasDimensions = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return { width: 800, height: 600 };
    return { width: canvas.width, height: canvas.height };
  }, []);

  return {
    canvasRef,
    initCanvas,
    captureBaseFrame,
    getDispatchFrame,
    commitBaseFrame,
    discardBaseFrame,
    saveToHistory,
    restoreFromHistory,
    loadImage,
    getRawBinaryFrame,
    paintBinaryFrame,
    downloadCanvas,
    getCanvasDimensions,
  };
}