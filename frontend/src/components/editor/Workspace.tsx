import { useEffect, useCallback, useRef, useState } from "react";
import { useCanvasEngine } from "@/hooks/useCanvasEngine";
import { useImageStream } from "@/hooks/useImageStream";
import { packEnginePayload } from "@/lib/protocol";
import { Toolbar } from "@/components/editor/Toolbar";
import { Button } from "@/components/ui/button";
import { useEditorStore } from "@/store/editorStore";
import {
  Download,
  Upload,
  Undo2,
  Redo2,
  Cpu,
  ImageIcon,
  Crosshair,
  X,
} from "lucide-react";

// ─── Selection state ────────────────────────────────────────────────────────
interface SelectionRect {
  x: number; // canvas pixel coords
  y: number;
  w: number;
  h: number;
}

export function Workspace() {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const canvasWrapperRef = useRef<HTMLDivElement>(null);

  const {
    canvasRef,
    initCanvas,
    loadImage,
    getRawBinaryFrame,
    getDispatchFrame,
    captureBaseFrame,
    commitBaseFrame,
    discardBaseFrame,
    paintBinaryFrame,
    saveToHistory,
    restoreFromHistory,
    downloadCanvas,
    getCanvasDimensions,
  } = useCanvasEngine();

  const {
    undo,
    redo,
    canUndo,
    canRedo,
    hasImage,
    isProcessing,
    setIsProcessing,
    activeMode,
    setActiveMode,
  } = useEditorStore();

  // ─── Selection drag state ─────────────────────────────────────────────────
  const [selectionRect, setSelectionRect] = useState<SelectionRect | null>(null);
  const dragStartRef = useRef<{ x: number; y: number } | null>(null);
  const isDraggingRef = useRef(false);

  // ─── Frame handler ────────────────────────────────────────────────────────
  const handleIncomingFrame = useCallback(
    (buffer: ArrayBuffer) => {
      const { width, height } = getCanvasDimensions();
      paintBinaryFrame(buffer, width, height);
      setIsProcessing(false);
    },
    [paintBinaryFrame, getCanvasDimensions, setIsProcessing]
  );

  const { isConnected, streamFrame } = useImageStream(
    "ws://localhost:8000/ws/process",
    handleIncomingFrame
  );

  useEffect(() => {
    initCanvas();
  }, [initCanvas]);

  // ─── Keyboard shortcuts ───────────────────────────────────────────────────
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "z" && !e.shiftKey) {
        e.preventDefault();
        handleUndo();
      }
      if ((e.ctrlKey || e.metaKey) && (e.key === "y" || (e.key === "z" && e.shiftKey))) {
        e.preventDefault();
        handleRedo();
      }
      if (e.key === "Escape") {
        setSelectionRect(null);
        setActiveMode("edit");
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // ─── Coordinate helper ────────────────────────────────────────────────────
  /** Convert a mouse event position to canvas pixel coordinates */
  const getCanvasCoords = useCallback(
    (e: React.MouseEvent): { x: number; y: number } => {
      const canvas = canvasRef.current;
      if (!canvas) return { x: 0, y: 0 };
      const rect = canvas.getBoundingClientRect();
      const scaleX = canvas.width / rect.width;
      const scaleY = canvas.height / rect.height;
      return {
        x: Math.round((e.clientX - rect.left) * scaleX),
        y: Math.round((e.clientY - rect.top) * scaleY),
      };
    },
    [canvasRef]
  );

  // ─── Dispatch helpers ─────────────────────────────────────────────────────

  /**
   * LIVE PREVIEW — uses the base frame (captured once per slider session).
   * Adjustments never stack on each other.
   */
  const dispatchLive = useCallback(
    (metadata: Record<string, unknown>) => {
      captureBaseFrame();
      const buffer = getDispatchFrame();
      const { width, height } = getCanvasDimensions();
      if (!buffer) return;
      setIsProcessing(true);
      streamFrame(packEnginePayload({ ...metadata, width, height }, buffer));
    },
    [captureBaseFrame, getDispatchFrame, getCanvasDimensions, streamFrame, setIsProcessing]
  );

  /**
   * DESTRUCTIVE — uses current canvas pixels, saves to history before sending.
   * Used for transforms, filters, and apply-mask buttons.
   */
  const dispatch = useCallback(
    (metadata: Record<string, unknown>) => {
      const buffer = getRawBinaryFrame();
      const { width, height } = getCanvasDimensions();
      if (!buffer) return;
      setIsProcessing(true);
      streamFrame(packEnginePayload({ ...metadata, width, height }, buffer));
    },
    [getRawBinaryFrame, getCanvasDimensions, streamFrame, setIsProcessing]
  );

  // ─── Undo / Redo ──────────────────────────────────────────────────────────
  const handleUndo = useCallback(() => {
    const entry = undo();
    if (entry) restoreFromHistory(entry);
  }, [undo, restoreFromHistory]);

  const handleRedo = useCallback(() => {
    const entry = redo();
    if (entry) restoreFromHistory(entry);
  }, [redo, restoreFromHistory]);

  // ─── File I/O ─────────────────────────────────────────────────────────────
  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      loadImage(file);
      setSelectionRect(null);
      setActiveMode("edit");
    }
    event.target.value = "";
  };

  // ─── Canvas selection (drag-to-crop) ─────────────────────────────────────
  const handleCanvasMouseDown = useCallback(
    (e: React.MouseEvent) => {
      if (activeMode !== "select") return;
      e.preventDefault();
      const coords = getCanvasCoords(e);
      dragStartRef.current = coords;
      isDraggingRef.current = true;
      setSelectionRect({ x: coords.x, y: coords.y, w: 0, h: 0 });
    },
    [activeMode, getCanvasCoords]
  );

  const handleCanvasMouseMove = useCallback(
    (e: React.MouseEvent) => {
      if (!isDraggingRef.current || !dragStartRef.current) return;
      const { width, height } = getCanvasDimensions();
      const coords = getCanvasCoords(e);
      const x = Math.min(dragStartRef.current.x, coords.x);
      const y = Math.min(dragStartRef.current.y, coords.y);
      const w = Math.min(Math.abs(coords.x - dragStartRef.current.x), width - x);
      const h = Math.min(Math.abs(coords.y - dragStartRef.current.y), height - y);
      setSelectionRect({ x, y, w, h });
    },
    [getCanvasCoords, getCanvasDimensions]
  );

  const handleCanvasMouseUp = useCallback(() => {
    isDraggingRef.current = false;
    dragStartRef.current = null;
  }, []);

  const handleEnterSelectMode = useCallback(() => {
    setActiveMode("select");
    setSelectionRect(null);
  }, [setActiveMode]);

  const handleExitSelectMode = useCallback(() => {
    setActiveMode("edit");
    setSelectionRect(null);
  }, [setActiveMode]);

  const handleApplySelectionCrop = useCallback(() => {
    if (!selectionRect || selectionRect.w < 2 || selectionRect.h < 2) return;
    saveToHistory("Crop");
    dispatch({
      action: "crop",
      x: selectionRect.x,
      y: selectionRect.y,
      w: selectionRect.w,
      h: selectionRect.h,
    });
    setSelectionRect(null);
    setActiveMode("edit");
  }, [selectionRect, saveToHistory, dispatch, setActiveMode]);

  // ─── Transform handlers (destructive — save history first) ────────────────
  const handleRotate = useCallback(
    (angle: number) => { saveToHistory("Rotate"); dispatch({ action: "rotate", angle }); },
    [saveToHistory, dispatch]
  );

  const handleFlip = useCallback(
    (flipCode: number) => { saveToHistory("Flip"); dispatch({ action: "flip", flip_code: flipCode }); },
    [saveToHistory, dispatch]
  );

  const handleShear = useCallback(
    (shearX: number, shearY: number) => { saveToHistory("Shear"); dispatch({ action: "shear", shear_x: shearX, shear_y: shearY }); },
    [saveToHistory, dispatch]
  );

  const handleCropNumeric = useCallback(
    (x: number, y: number, w: number, h: number) => {
      saveToHistory("Crop");
      dispatch({ action: "crop", x, y, w, h });
    },
    [saveToHistory, dispatch]
  );

  // ─── Adjustment handlers (live preview — uses base frame) ─────────────────
  const handleAdjustmentStart = useCallback(() => {
    captureBaseFrame();
  }, [captureBaseFrame]);

  const handleAdjustmentCommit = useCallback(
    (label: string) => { commitBaseFrame(label); },
    [commitBaseFrame]
  );

  const handleGamma = useCallback(
    (value: number) => dispatchLive({ action: "gamma", value }),
    [dispatchLive]
  );

  const handleSharpen = useCallback(
    (strength: number) => dispatchLive({ action: "sharpen", strength }),
    [dispatchLive]
  );

  const handleRGBAdjust = useCallback(
    (r: number, g: number, b: number) =>
      dispatchLive({ action: "rgb_adjust", r_scale: r, g_scale: g, b_scale: b }),
    [dispatchLive]
  );

  const handleHueShift = useCallback(
    (hueShift: number) => dispatchLive({ action: "hue_shift", hue_shift: hueShift }),
    [dispatchLive]
  );

  const handleSaturation = useCallback(
    (saturation: number) => dispatchLive({ action: "saturation", saturation }),
    [dispatchLive]
  );

  // ─── Filter handlers (destructive) ────────────────────────────────────────
  const handleFilter = useCallback(
    (filterType: "laplacian" | "grayscale") => {
      saveToHistory(filterType === "laplacian" ? "Laplacian" : "Grayscale");
      dispatch({ action: filterType });
    },
    [saveToHistory, dispatch]
  );

  // ─── Segmentation handlers (live preview — uses base frame) ───────────────
  const handleHsvMask = useCallback(
    (lower: number, upper: number) =>
      dispatchLive({ action: "hsv_mask", hue_lower: lower, hue_upper: upper }),
    [dispatchLive]
  );

  const handleApplySegmentation = useCallback(
    () => {
      const state = useEditorStore.getState();
      // Commit the current live preview result as the new history entry
      commitBaseFrame("Segmentation");
      // If base was already clear (no preview), run destructive dispatch
      if (!getDispatchFrame()) {
        dispatch({ action: "hsv_mask", hue_lower: state.hueLower, hue_upper: state.hueUpper });
      }
    },
    [commitBaseFrame, getDispatchFrame, dispatch]
  );

  // ─── Compute selection overlay in DOM coords ──────────────────────────────
  const getSelectionStyle = useCallback((): React.CSSProperties | null => {
    if (!selectionRect || selectionRect.w < 2 || selectionRect.h < 2) return null;
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const { width, height } = getCanvasDimensions();
    const leftPct = (selectionRect.x / width) * 100;
    const topPct = (selectionRect.y / height) * 100;
    const wPct = (selectionRect.w / width) * 100;
    const hPct = (selectionRect.h / height) * 100;
    return { left: `${leftPct}%`, top: `${topPct}%`, width: `${wPct}%`, height: `${hPct}%` };
  }, [selectionRect, canvasRef, getCanvasDimensions]);

  const selectionStyle = getSelectionStyle();

  return (
    <div className="flex h-screen w-full bg-[#0a0a0f] text-zinc-100 overflow-hidden select-none">
      {/* ── Main area ───────────────────────────────────────────────────── */}
      <main className="flex-1 flex flex-col min-w-0">
        {/* Header */}
        <header className="h-14 border-b border-white/[0.06] flex items-center justify-between px-5 bg-[#0f0f17]/80 backdrop-blur-sm flex-shrink-0">
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-violet-500 to-indigo-600 flex items-center justify-center shadow-lg">
                <ImageIcon className="w-4 h-4 text-white" />
              </div>
              <span className="text-sm font-bold tracking-tight text-white">
                Pixel<span className="text-violet-400">Forge</span>
              </span>
            </div>

            <div className="w-px h-4 bg-white/10" />

            <div className="flex items-center gap-1.5">
              <div
                className={`w-1.5 h-1.5 rounded-full transition-colors ${
                  isConnected
                    ? "bg-emerald-400 shadow-[0_0_6px_theme(colors.emerald.400)]"
                    : "bg-red-500"
                }`}
              />
              <span className="text-[11px] text-zinc-500">
                {isConnected ? "Engine Online" : "Engine Offline"}
              </span>
            </div>

            {isProcessing && (
              <div className="flex items-center gap-1.5">
                <Cpu className="w-3 h-3 text-violet-400 animate-pulse" />
                <span className="text-[11px] text-violet-400 animate-pulse">Processing…</span>
              </div>
            )}

            {/* Select mode indicator */}
            {activeMode === "select" && (
              <div className="flex items-center gap-1.5 px-2 py-0.5 rounded bg-amber-500/10 border border-amber-500/30">
                <Crosshair className="w-3 h-3 text-amber-400" />
                <span className="text-[11px] text-amber-400 font-medium">Draw selection</span>
                <button onClick={handleExitSelectMode} className="text-amber-500 hover:text-amber-300 ml-1">
                  <X className="w-3 h-3" />
                </button>
              </div>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            <Button
              variant="ghost" size="sm"
              className="h-8 px-2.5 text-zinc-400 hover:text-zinc-100 hover:bg-white/10 disabled:opacity-30 disabled:cursor-not-allowed"
              onClick={handleUndo} disabled={!canUndo()} title="Undo (Ctrl+Z)"
            >
              <Undo2 className="w-4 h-4" />
            </Button>
            <Button
              variant="ghost" size="sm"
              className="h-8 px-2.5 text-zinc-400 hover:text-zinc-100 hover:bg-white/10 disabled:opacity-30 disabled:cursor-not-allowed"
              onClick={handleRedo} disabled={!canRedo()} title="Redo (Ctrl+Y)"
            >
              <Redo2 className="w-4 h-4" />
            </Button>

            <div className="w-px h-4 bg-white/10" />

            <input type="file" accept="image/*" className="hidden" ref={fileInputRef} onChange={handleFileChange} />
            <Button
              variant="ghost" size="sm"
              className="h-8 px-3 text-zinc-400 hover:text-zinc-100 hover:bg-white/10 text-xs gap-1.5"
              onClick={() => fileInputRef.current?.click()}
            >
              <Upload className="w-3.5 h-3.5" /> Open
            </Button>

            <Button
              variant="outline" size="sm"
              className="h-8 px-3 bg-violet-600/20 border-violet-500/40 hover:bg-violet-600/40 text-violet-300 hover:text-violet-100 text-xs gap-1.5 disabled:opacity-30"
              onClick={() => downloadCanvas()} disabled={!hasImage}
            >
              <Download className="w-3.5 h-3.5" /> Export PNG
            </Button>
          </div>
        </header>

        {/* Canvas area */}
        <div className="flex-1 flex items-center justify-center p-8 overflow-auto canvas-workspace relative">
          {/* Canvas — always in DOM so canvasRef is never null on mount */}
          <div
            ref={canvasWrapperRef}
            className={`relative transition-opacity duration-300 ${hasImage ? "opacity-100" : "opacity-0 pointer-events-none"}`}
          >
            <div className="absolute -inset-1 rounded-lg bg-violet-500/10 blur-xl opacity-0 hover:opacity-100 transition-opacity duration-500 pointer-events-none" />

            <canvas
              ref={canvasRef}
              className="relative checkerboard shadow-2xl ring-1 ring-white/10 rounded-md block"
              style={{
                maxWidth: "100%",
                maxHeight: "calc(100vh - 120px)",
                cursor: activeMode === "select" ? "crosshair" : "default",
              }}
              onMouseDown={handleCanvasMouseDown}
              onMouseMove={handleCanvasMouseMove}
              onMouseUp={handleCanvasMouseUp}
              onMouseLeave={handleCanvasMouseUp}
            />

            {/* Selection overlay */}
            {activeMode === "select" && (
              <div className="absolute inset-0 rounded-md overflow-hidden pointer-events-none">
                {/* Dark mask — four sides around the selection */}
                {selectionStyle ? (
                  <>
                    <div className="absolute inset-0 bg-black/50" />
                    {/* Punch-through: clear the selection area */}
                    <div
                      className="absolute bg-transparent"
                      style={{
                        ...selectionStyle,
                        boxShadow: "0 0 0 9999px rgba(0,0,0,0.5)",
                        border: "2px dashed rgba(255,255,255,0.85)",
                        zIndex: 10,
                      }}
                    >
                      {/* Corner handles */}
                      {[
                        "top-0 left-0 -translate-x-1 -translate-y-1",
                        "top-0 right-0 translate-x-1 -translate-y-1",
                        "bottom-0 left-0 -translate-x-1 translate-y-1",
                        "bottom-0 right-0 translate-x-1 translate-y-1",
                      ].map((cls) => (
                        <div key={cls} className={`absolute ${cls} w-2.5 h-2.5 bg-white rounded-sm shadow-md`} />
                      ))}

                      {/* Dimension label */}
                      {selectionRect && selectionRect.w > 40 && selectionRect.h > 20 && (
                        <div className="absolute top-1 left-1 bg-black/70 text-white text-[10px] px-1 py-0.5 rounded font-mono">
                          {selectionRect.w} × {selectionRect.h}
                        </div>
                      )}
                    </div>
                  </>
                ) : (
                  /* No selection yet — just show crosshair hint */
                  <div className="absolute inset-0 bg-black/20" />
                )}
              </div>
            )}
          </div>

          {/* Empty state overlay */}
          {!hasImage && (
            <button
              className="absolute flex flex-col items-center gap-4 p-16 rounded-2xl border-2 border-dashed border-white/10 hover:border-violet-500/40 hover:bg-violet-500/5 transition-all duration-300 cursor-pointer group"
              onClick={() => fileInputRef.current?.click()}
            >
              <div className="w-16 h-16 rounded-2xl bg-white/5 group-hover:bg-violet-500/10 flex items-center justify-center transition-colors">
                <Upload className="w-7 h-7 text-zinc-600 group-hover:text-violet-400 transition-colors" />
              </div>
              <div className="text-center">
                <p className="text-zinc-400 font-medium group-hover:text-zinc-300 transition-colors">Open an image to get started</p>
                <p className="text-zinc-600 text-sm mt-1">PNG, JPEG, WebP, GIF supported</p>
              </div>
            </button>
          )}
        </div>
      </main>

      {/* ── Toolbar ──────────────────────────────────────────────────────── */}
      <Toolbar
        onRotate={handleRotate}
        onFlip={handleFlip}
        onShear={handleShear}
        onCropNumeric={handleCropNumeric}
        onGammaChange={handleGamma}
        onSharpenChange={handleSharpen}
        onRGBAdjust={handleRGBAdjust}
        onHueShift={handleHueShift}
        onSaturationChange={handleSaturation}
        onFilterTrigger={handleFilter}
        onHsvChange={handleHsvMask}
        onApplySegmentation={handleApplySegmentation}
        onAdjustmentStart={handleAdjustmentStart}
        onAdjustmentCommit={handleAdjustmentCommit}
        onEnterSelectMode={handleEnterSelectMode}
        onApplySelectionCrop={handleApplySelectionCrop}
        selectionRect={selectionRect}
      />
    </div>
  );
}