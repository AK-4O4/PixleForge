import { useState } from "react";
import { useEditorStore } from "@/store/editorStore";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { Separator } from "@/components/ui/separator";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Move,
  SlidersHorizontal,
  Wand2,
  Layers,
  RotateCcw,
  RotateCw,
  FlipHorizontal2,
  FlipVertical2,
  RefreshCw,
  Crop,
  Check,
  Crosshair,
  Pipette,
} from "lucide-react";

// ─── Helper: hex color → OpenCV hue (0-179) ──────────────────────────────────
function hexToOpenCvHue(hex: string): number {
  const r = parseInt(hex.slice(1, 3), 16) / 255;
  const g = parseInt(hex.slice(3, 5), 16) / 255;
  const b = parseInt(hex.slice(5, 7), 16) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const diff = max - min;
  if (diff === 0) return 0;
  let h = 0;
  if (max === r) h = ((g - b) / diff) % 6;
  else if (max === g) h = (b - r) / diff + 2;
  else h = (r - g) / diff + 4;
  h = h * 60;
  if (h < 0) h += 360;
  return Math.round(h / 2); // OpenCV uses 0-179
}

// ─── Types ────────────────────────────────────────────────────────────────────
interface SelectionRect { x: number; y: number; w: number; h: number; }

interface ToolbarProps {
  onRotate: (angle: number) => void;
  onFlip: (flipCode: number) => void;
  onShear: (shearX: number, shearY: number) => void;
  onCropNumeric: (x: number, y: number, w: number, h: number) => void;
  onGammaChange: (val: number) => void;
  onSharpenChange: (val: number) => void;
  onRGBAdjust: (r: number, g: number, b: number) => void;
  onHueShift: (val: number) => void;
  onSaturationChange: (val: number) => void;
  onFilterTrigger: (filter: "laplacian" | "grayscale") => void;
  onHsvChange: (lower: number, upper: number) => void;
  onApplySegmentation: () => void;
  onAdjustmentStart: () => void;
  onAdjustmentCommit: (label: string) => void;
  onEnterSelectMode: () => void;
  onApplySelectionCrop: () => void;
  selectionRect: SelectionRect | null;
}

// ─── Reusable: section heading ────────────────────────────────────────────────
function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <p className="text-[10px] font-semibold tracking-[0.1em] text-zinc-500 uppercase mb-3">
      {children}
    </p>
  );
}

// ─── Reusable: slider row with start/commit callbacks ────────────────────────
interface SliderRowProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  displayValue?: string;
  onChange: (val: number[]) => void;
  onStart?: () => void;
  onCommit?: () => void;
}

function SliderRow({ label, value, min, max, step, displayValue, onChange, onStart, onCommit }: SliderRowProps) {
  return (
    <div
      className="space-y-2"
      onPointerDown={onStart}
      onPointerUp={onCommit}
    >
      <div className="flex justify-between items-center">
        <span className="text-xs text-zinc-400">{label}</span>
        <span className="text-xs font-mono text-zinc-300 tabular-nums w-12 text-right">
          {displayValue ?? value.toFixed(step < 1 ? 2 : 0)}
        </span>
      </div>
      <Slider value={[value]} min={min} max={max} step={step} onValueChange={onChange} className="w-full" />
    </div>
  );
}

// ─── Main Toolbar ─────────────────────────────────────────────────────────────
export function Toolbar({
  onRotate, onFlip, onShear, onCropNumeric,
  onGammaChange, onSharpenChange, onRGBAdjust, onHueShift, onSaturationChange,
  onFilterTrigger, onHsvChange, onApplySegmentation,
  onAdjustmentStart, onAdjustmentCommit,
  onEnterSelectMode, onApplySelectionCrop, selectionRect,
}: ToolbarProps) {
  const {
    rotation, setRotation,
    shearX, setShearX, shearY, setShearY,
    gamma, setGamma,
    sharpen, setSharpen,
    redScale, setRedScale, greenScale, setGreenScale, blueScale, setBlueScale,
    hueShift, setHueShift,
    saturation, setSaturation,
    hueLower, setHueLower, hueUpper, setHueUpper,
    activeMode, hasImage,
  } = useEditorStore();

  const [cropX, setCropX] = useState(0);
  const [cropY, setCropY] = useState(0);
  const [cropW, setCropW] = useState(100);
  const [cropH, setCropH] = useState(100);
  const [bgColor, setBgColor] = useState("#00b140"); // default: green screen
  const [tolerance, setTolerance] = useState(20);     // hue tolerance ±degrees

  const disabled = !hasImage;
  const isSelecting = activeMode === "select";
  const hasValidSelection = selectionRect && selectionRect.w > 2 && selectionRect.h > 2;

  const NumInput = ({ value, onChange, min = 0, max = 9999 }: {
    value: number; onChange: (v: number) => void; min?: number; max?: number;
  }) => (
    <input
      type="number" value={value} min={min} max={max}
      onChange={(e) => onChange(Number(e.target.value))}
      className="w-16 text-xs bg-zinc-800/60 border border-white/10 rounded px-2 py-1 text-zinc-200 focus:outline-none focus:ring-1 focus:ring-violet-500/50 tabular-nums"
    />
  );

  return (
    <aside className="w-[280px] flex-shrink-0 border-l border-white/[0.06] bg-[#0f0f17] flex flex-col z-10">
      <Tabs defaultValue="transform" className="flex-1 flex flex-col h-full">

        {/* Tab bar */}
        <TabsList className="grid grid-cols-4 w-full rounded-none border-b border-white/[0.06] bg-transparent h-12 p-0 gap-0">
          {[
            { value: "transform", icon: Move, label: "Transform" },
            { value: "adjust", icon: SlidersHorizontal, label: "Adjust" },
            { value: "filters", icon: Wand2, label: "Filters" },
            { value: "segment", icon: Layers, label: "Segment" },
          ].map(({ value, icon: Icon, label }) => (
            <TabsTrigger
              key={value} value={value}
              className="flex flex-col gap-0.5 h-full rounded-none text-[10px] font-medium tracking-wide text-zinc-500 hover:text-zinc-300 transition-colors data-[state=active]:text-violet-300 data-[state=active]:border-b-2 data-[state=active]:border-violet-500 data-[state=active]:bg-violet-500/5"
            >
              <Icon className="w-3.5 h-3.5" />
              {label}
            </TabsTrigger>
          ))}
        </TabsList>

        {/* ═══════════════════════════════════════════════════════════════════
            TAB 1 — TRANSFORM
        ═══════════════════════════════════════════════════════════════════ */}
        <TabsContent value="transform" className="flex-1 outline-none m-0">
          <ScrollArea className="h-full">
            <div className="p-5 space-y-6">

              {/* Rotation */}
              <div className="space-y-3">
                <SectionLabel>Rotation</SectionLabel>
                <SliderRow
                  label="Angle" value={rotation} min={-180} max={180} step={1}
                  displayValue={`${rotation}°`}
                  onChange={([v]) => { setRotation(v); onRotate(v); }}
                  onStart={() => {}}
                  onCommit={() => {}}
                />
                <div className="grid grid-cols-4 gap-1.5 mt-2">
                  {[
                    { label: <RotateCcw className="w-3.5 h-3.5" />, angle: -90, title: "−90°" },
                    { label: <RefreshCw className="w-3.5 h-3.5" />, angle: 180, title: "180°" },
                    { label: <RotateCw className="w-3.5 h-3.5" />, angle: 90, title: "+90°" },
                    { label: <span className="text-[10px]">0°</span>, angle: 0, title: "Reset" },
                  ].map(({ label, angle, title }) => (
                    <Button
                      key={title} variant="secondary" size="sm" title={title} disabled={disabled}
                      className="h-8 bg-white/5 hover:bg-white/10 border border-white/5 text-zinc-400 hover:text-zinc-100 text-xs disabled:opacity-30"
                      onClick={() => { setRotation(angle); onRotate(angle); }}
                    >
                      {label}
                    </Button>
                  ))}
                </div>
              </div>

              <Separator className="bg-white/[0.06]" />

              {/* Flip */}
              <div className="space-y-3">
                <SectionLabel>Flip</SectionLabel>
                <div className="grid grid-cols-2 gap-2">
                  <Button variant="secondary" size="sm" disabled={disabled}
                    className="h-9 bg-white/5 hover:bg-white/10 border border-white/5 text-zinc-400 hover:text-zinc-100 text-xs gap-1.5 disabled:opacity-30"
                    onClick={() => onFlip(1)}
                  >
                    <FlipHorizontal2 className="w-3.5 h-3.5" /> Horizontal
                  </Button>
                  <Button variant="secondary" size="sm" disabled={disabled}
                    className="h-9 bg-white/5 hover:bg-white/10 border border-white/5 text-zinc-400 hover:text-zinc-100 text-xs gap-1.5 disabled:opacity-30"
                    onClick={() => onFlip(0)}
                  >
                    <FlipVertical2 className="w-3.5 h-3.5" /> Vertical
                  </Button>
                </div>
              </div>

              <Separator className="bg-white/[0.06]" />

              {/* Shear */}
              <div className="space-y-3">
                <SectionLabel>Shear</SectionLabel>
                <SliderRow
                  label="Shear X" value={shearX} min={-0.8} max={0.8} step={0.01}
                  onChange={([v]) => setShearX(v)}
                  onStart={() => {}} onCommit={() => {}}
                />
                <SliderRow
                  label="Shear Y" value={shearY} min={-0.8} max={0.8} step={0.01}
                  onChange={([v]) => setShearY(v)}
                  onStart={() => {}} onCommit={() => {}}
                />
                <Button variant="secondary" size="sm" disabled={disabled}
                  className="w-full h-8 bg-violet-600/20 hover:bg-violet-600/40 border border-violet-500/30 text-violet-300 hover:text-violet-100 text-xs gap-1.5 disabled:opacity-30"
                  onClick={() => onShear(shearX, shearY)}
                >
                  <Check className="w-3.5 h-3.5" /> Apply Shear
                </Button>
              </div>

              <Separator className="bg-white/[0.06]" />

              {/* Crop — visual + numeric */}
              <div className="space-y-3">
                <SectionLabel>Crop</SectionLabel>

                {/* Visual selection */}
                <Button
                  variant="secondary" size="sm" disabled={disabled}
                  className={`w-full h-9 border text-xs gap-1.5 disabled:opacity-30 transition-all ${
                    isSelecting
                      ? "bg-amber-500/20 border-amber-500/40 text-amber-300 hover:bg-amber-500/30"
                      : "bg-white/5 hover:bg-white/10 border-white/5 text-zinc-400 hover:text-zinc-100"
                  }`}
                  onClick={onEnterSelectMode}
                >
                  <Crosshair className="w-3.5 h-3.5" />
                  {isSelecting ? "Drawing selection…" : "Draw Selection on Canvas"}
                </Button>

                {/* Selection info + apply */}
                {hasValidSelection ? (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between p-2 rounded-lg bg-amber-500/10 border border-amber-500/20">
                      <span className="text-[11px] text-amber-300 font-mono">
                        {selectionRect!.w} × {selectionRect!.h}
                        <span className="text-amber-500 ml-1">@ {selectionRect!.x},{selectionRect!.y}</span>
                      </span>
                    </div>
                    <Button
                      variant="secondary" size="sm"
                      className="w-full h-8 bg-emerald-600/20 hover:bg-emerald-600/40 border border-emerald-500/30 text-emerald-300 hover:text-emerald-100 text-xs gap-1.5"
                      onClick={onApplySelectionCrop}
                    >
                      <Crop className="w-3.5 h-3.5" /> Apply Crop to Selection
                    </Button>
                  </div>
                ) : isSelecting ? (
                  <p className="text-[11px] text-zinc-500 text-center py-1">
                    Click and drag on the image
                  </p>
                ) : null}

                {/* Manual numeric crop */}
                <details className="group">
                  <summary className="text-[10px] text-zinc-600 hover:text-zinc-400 cursor-pointer select-none list-none flex items-center gap-1">
                    <span className="group-open:rotate-90 transition-transform inline-block">▶</span>
                    Manual coordinates
                  </summary>
                  <div className="mt-3 space-y-2">
                    <div className="grid grid-cols-2 gap-2">
                      {[
                        { label: "X", value: cropX, onChange: setCropX },
                        { label: "Y", value: cropY, onChange: setCropY },
                        { label: "W", value: cropW, onChange: setCropW },
                        { label: "H", value: cropH, onChange: setCropH },
                      ].map(({ label, value, onChange }) => (
                        <div key={label} className="flex items-center gap-2">
                          <span className="text-xs text-zinc-500 w-4 shrink-0">{label}</span>
                          <NumInput value={value} onChange={onChange} />
                        </div>
                      ))}
                    </div>
                    <Button variant="secondary" size="sm" disabled={disabled}
                      className="w-full h-8 bg-violet-600/20 hover:bg-violet-600/40 border border-violet-500/30 text-violet-300 hover:text-violet-100 text-xs gap-1.5 disabled:opacity-30"
                      onClick={() => onCropNumeric(cropX, cropY, cropW, cropH)}
                    >
                      <Crop className="w-3.5 h-3.5" /> Apply Numeric Crop
                    </Button>
                  </div>
                </details>
              </div>
            </div>
          </ScrollArea>
        </TabsContent>

        {/* ═══════════════════════════════════════════════════════════════════
            TAB 2 — ADJUSTMENTS
            All sliders use onStart / onCommit for the base-frame system.
        ═══════════════════════════════════════════════════════════════════ */}
        <TabsContent value="adjust" className="flex-1 outline-none m-0">
          <ScrollArea className="h-full">
            <div className="p-5 space-y-6">

              {/* Hint */}
              <p className="text-[11px] text-zinc-600 leading-relaxed -mb-2">
                Sliders preview on the original. Changes commit when you release.
              </p>

              {/* Brightness */}
              <div className="space-y-3">
                <SectionLabel>Brightness (Gamma Law)</SectionLabel>
                <SliderRow
                  label="Gamma" value={gamma} min={0.1} max={3.0} step={0.05}
                  onChange={([v]) => { setGamma(v); onGammaChange(v); }}
                  onStart={onAdjustmentStart}
                  onCommit={() => onAdjustmentCommit("Gamma")}
                />
                <div className="flex justify-between text-[10px] text-zinc-600 px-0.5">
                  <span>Darker</span><span>γ = 1.0</span><span>Brighter</span>
                </div>
              </div>

              <Separator className="bg-white/[0.06]" />

              {/* Sharpness */}
              <div className="space-y-3">
                <SectionLabel>Sharpness (Laplacian Unsharp)</SectionLabel>
                <SliderRow
                  label="Strength" value={sharpen} min={0} max={5} step={0.1}
                  onChange={([v]) => { setSharpen(v); onSharpenChange(v); }}
                  onStart={onAdjustmentStart}
                  onCommit={() => onAdjustmentCommit("Sharpen")}
                />
              </div>

              <Separator className="bg-white/[0.06]" />

              {/* RGB channels */}
              <div className="space-y-3">
                <SectionLabel>RGB Channel Levels</SectionLabel>
                {[
                  { label: "Red", value: redScale, setter: setRedScale, color: "text-red-400", key: "r" },
                  { label: "Green", value: greenScale, setter: setGreenScale, color: "text-green-400", key: "g" },
                  { label: "Blue", value: blueScale, setter: setBlueScale, color: "text-blue-400", key: "b" },
                ].map(({ label, value, setter, color, key }) => (
                  <div
                    key={key} className="space-y-2"
                    onPointerDown={onAdjustmentStart}
                    onPointerUp={() => onAdjustmentCommit("RGB")}
                  >
                    <div className="flex justify-between items-center">
                      <span className={`text-xs font-medium ${color}`}>{label}</span>
                      <span className="text-xs font-mono text-zinc-300 tabular-nums">{value.toFixed(2)}</span>
                    </div>
                    <Slider
                      value={[value]} min={0} max={2} step={0.02}
                      onValueChange={([v]) => {
                        setter(v);
                        const s = useEditorStore.getState();
                        onRGBAdjust(
                          key === "r" ? v : s.redScale,
                          key === "g" ? v : s.greenScale,
                          key === "b" ? v : s.blueScale,
                        );
                      }}
                    />
                  </div>
                ))}
              </div>

              <Separator className="bg-white/[0.06]" />

              {/* Hue & Saturation */}
              <div className="space-y-3">
                <SectionLabel>Hue & Saturation</SectionLabel>
                <SliderRow
                  label="Hue Shift" value={hueShift} min={-90} max={90} step={1}
                  displayValue={`${hueShift}°`}
                  onChange={([v]) => { setHueShift(v); onHueShift(v); }}
                  onStart={onAdjustmentStart}
                  onCommit={() => onAdjustmentCommit("Hue Shift")}
                />
                <SliderRow
                  label="Saturation" value={saturation} min={0} max={3} step={0.05}
                  onChange={([v]) => { setSaturation(v); onSaturationChange(v); }}
                  onStart={onAdjustmentStart}
                  onCommit={() => onAdjustmentCommit("Saturation")}
                />
              </div>
            </div>
          </ScrollArea>
        </TabsContent>

        {/* ═══════════════════════════════════════════════════════════════════
            TAB 3 — FILTERS
        ═══════════════════════════════════════════════════════════════════ */}
        <TabsContent value="filters" className="flex-1 outline-none m-0">
          <ScrollArea className="h-full">
            <div className="p-5 space-y-4">
              <SectionLabel>Apply Filter</SectionLabel>
              <p className="text-[11px] text-zinc-600 leading-relaxed -mt-2">
                Destructive — applied to the current state. Use Undo to revert.
              </p>
              {[
                {
                  id: "grayscale" as const,
                  label: "Grayscale",
                  description: "Luminance-weighted conversion. Preserves alpha channel.",
                  color: "from-zinc-600/20 to-zinc-700/20 border-zinc-600/30 hover:border-zinc-500/50 text-zinc-300",
                },
                {
                  id: "laplacian" as const,
                  label: "Laplacian Edge Detect",
                  description: "Highlights high-frequency edges using a 3×3 Laplacian kernel.",
                  color: "from-amber-600/10 to-orange-700/10 border-amber-600/20 hover:border-amber-500/40 text-amber-300",
                },
              ].map(({ id, label, description, color }) => (
                <button
                  key={id} disabled={disabled}
                  onClick={() => onFilterTrigger(id)}
                  className={`w-full text-left p-4 rounded-xl border bg-gradient-to-br transition-all duration-200 group disabled:opacity-30 disabled:cursor-not-allowed ${color}`}
                >
                  <p className="text-sm font-medium mb-1">{label}</p>
                  <p className="text-[11px] text-zinc-500 group-hover:text-zinc-400 transition-colors leading-relaxed">
                    {description}
                  </p>
                </button>
              ))}
            </div>
          </ScrollArea>
        </TabsContent>

        {/* ═══════════════════════════════════════════════════════════════════
            TAB 4 — BACKGROUND REMOVAL (Colored BG / HSV)
        ═══════════════════════════════════════════════════════════════════ */}
        <TabsContent value="segment" className="flex-1 outline-none m-0">
          <ScrollArea className="h-full">
            <div className="p-5 space-y-5">
              <SectionLabel>Background Removal</SectionLabel>

              <div className="p-3 rounded-lg bg-white/[0.03] border border-white/[0.06] text-[11px] text-zinc-500 leading-relaxed">
                Pick the background color in your image (e.g. green screen,
                blue sky, solid wall) and adjust the tolerance to match it.
              </div>

              {/* Color picker */}
              <div className="space-y-2">
                <span className="text-xs text-zinc-400">Background Color</span>
                <div className="flex items-center gap-3">
                  <label className="relative cursor-pointer group">
                    <input
                      type="color"
                      value={bgColor}
                      className="sr-only"
                      onChange={(e) => {
                        const hex = e.target.value;
                        setBgColor(hex);
                        const h = hexToOpenCvHue(hex);
                        const lo = Math.max(0, h - tolerance);
                        const hi = Math.min(179, h + tolerance);
                        setHueLower(lo);
                        setHueUpper(hi);
                        onAdjustmentStart();
                        onHsvChange(lo, hi);
                      }}
                    />
                    <div
                      className="w-10 h-10 rounded-lg border-2 border-white/20 group-hover:border-violet-400/60 transition-colors shadow-lg"
                      style={{ backgroundColor: bgColor }}
                    />
                    <div className="absolute -bottom-1 -right-1 w-4 h-4 bg-zinc-700 rounded-full border border-white/20 flex items-center justify-center">
                      <Pipette className="w-2.5 h-2.5 text-zinc-300" />
                    </div>
                  </label>
                  <div>
                    <p className="text-xs text-zinc-300 font-mono">{bgColor.toUpperCase()}</p>
                    <p className="text-[10px] text-zinc-600 mt-0.5">Click swatch to change</p>
                  </div>
                </div>
              </div>

              {/* Tolerance slider */}
              <div
                className="space-y-2"
                onPointerDown={onAdjustmentStart}
                onPointerUp={() => {}}
              >
                <div className="flex justify-between items-center">
                  <span className="text-xs text-zinc-400">Tolerance</span>
                  <span className="text-xs font-mono text-zinc-300">{tolerance}</span>
                </div>
                <Slider
                  value={[tolerance]} min={1} max={60} step={1}
                  onValueChange={([v]) => {
                    setTolerance(v);
                    const h = hexToOpenCvHue(bgColor);
                    const lo = Math.max(0, h - v);
                    const hi = Math.min(179, h + v);
                    setHueLower(lo);
                    setHueUpper(hi);
                    onHsvChange(lo, hi);
                  }}
                />
                <div className="flex justify-between text-[10px] text-zinc-600">
                  <span>Exact match</span>
                  <span>Wide range</span>
                </div>
              </div>

              {/* Live color preview bar */}
              <div className="flex items-center gap-2">
                <div className="flex-1 h-2 rounded-full" style={{
                  background: `linear-gradient(to right, hsl(${Math.max(0,(hexToOpenCvHue(bgColor)-tolerance)*2)},70%,50%), hsl(${hexToOpenCvHue(bgColor)*2},80%,55%), hsl(${Math.min(360,(hexToOpenCvHue(bgColor)+tolerance)*2)},70%,50%))`,
                }} />
                <span className="text-[10px] text-zinc-600">Target range</span>
              </div>

              <Button disabled={disabled} variant="secondary"
                className="w-full h-9 bg-violet-600/20 hover:bg-violet-600/40 border border-violet-500/30 text-violet-300 hover:text-violet-100 text-xs gap-1.5 disabled:opacity-30"
                onClick={() => onApplySegmentation()}
              >
                <Check className="w-3.5 h-3.5" /> Remove This Background
              </Button>
            </div>
          </ScrollArea>
        </TabsContent>
      </Tabs>
    </aside>
  );
}