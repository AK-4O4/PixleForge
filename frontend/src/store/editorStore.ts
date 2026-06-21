import { create } from "zustand";

// ─── History Entry ─────────────────────────────────────────────────────────
export interface HistoryEntry {
  imageData: ImageData;
  label: string;
}

export type ActiveMode = "edit" | "select";

// ─── State Shape ───────────────────────────────────────────────────────────
interface EditorState {
  // ── Active canvas mode ───────────────────────────────────────────────────
  activeMode: ActiveMode;
  setActiveMode: (mode: ActiveMode) => void;

  // ── Image History (Undo / Redo) ─────────────────────────────────────────
  history: HistoryEntry[];
  historyIndex: number;
  pushHistory: (entry: HistoryEntry) => void;
  undo: () => HistoryEntry | null;
  redo: () => HistoryEntry | null;
  canUndo: () => boolean;
  canRedo: () => boolean;

  // ── Transform ───────────────────────────────────────────────────────────
  rotation: number;
  setRotation: (val: number) => void;

  shearX: number;
  setShearX: (val: number) => void;

  shearY: number;
  setShearY: (val: number) => void;

  // ── Adjustments ─────────────────────────────────────────────────────────
  gamma: number;
  setGamma: (val: number) => void;

  sharpen: number;
  setSharpen: (val: number) => void;

  redScale: number;
  setRedScale: (val: number) => void;

  greenScale: number;
  setGreenScale: (val: number) => void;

  blueScale: number;
  setBlueScale: (val: number) => void;

  hueShift: number;
  setHueShift: (val: number) => void;

  saturation: number;
  setSaturation: (val: number) => void;

  // ── Segmentation ────────────────────────────────────────────────────────
  hueLower: number;
  setHueLower: (val: number) => void;

  hueUpper: number;
  setHueUpper: (val: number) => void;

  // ── Active Tool / Status ─────────────────────────────────────────────────
  hasImage: boolean;
  setHasImage: (val: boolean) => void;

  isProcessing: boolean;
  setIsProcessing: (val: boolean) => void;
}

const MAX_HISTORY = 30;

export const useEditorStore = create<EditorState>((set, get) => ({
  // ── Active mode ───────────────────────────────────────────────────────────
  activeMode: "edit" as ActiveMode,
  setActiveMode: (mode) => set({ activeMode: mode }),

  // ── History ───────────────────────────────────────────────────────────────
  history: [],
  historyIndex: -1,

  pushHistory: (entry) =>
    set((state) => {
      // Drop any future states if we branched from a past point
      const truncated = state.history.slice(0, state.historyIndex + 1);
      const newHistory = [...truncated, entry].slice(-MAX_HISTORY);
      return {
        history: newHistory,
        historyIndex: newHistory.length - 1,
      };
    }),

  undo: () => {
    const { history, historyIndex } = get();
    if (historyIndex <= 0) return null;
    const newIndex = historyIndex - 1;
    set({ historyIndex: newIndex });
    return history[newIndex];
  },

  redo: () => {
    const { history, historyIndex } = get();
    if (historyIndex >= history.length - 1) return null;
    const newIndex = historyIndex + 1;
    set({ historyIndex: newIndex });
    return history[newIndex];
  },

  canUndo: () => get().historyIndex > 0,
  canRedo: () => get().historyIndex < get().history.length - 1,

  // ── Transform ─────────────────────────────────────────────────────────────
  rotation: 0,
  setRotation: (val) => set({ rotation: val }),

  shearX: 0,
  setShearX: (val) => set({ shearX: val }),

  shearY: 0,
  setShearY: (val) => set({ shearY: val }),

  // ── Adjustments ───────────────────────────────────────────────────────────
  gamma: 1.0,
  setGamma: (val) => set({ gamma: val }),

  sharpen: 0.0,
  setSharpen: (val) => set({ sharpen: val }),

  redScale: 1.0,
  setRedScale: (val) => set({ redScale: val }),

  greenScale: 1.0,
  setGreenScale: (val) => set({ greenScale: val }),

  blueScale: 1.0,
  setBlueScale: (val) => set({ blueScale: val }),

  hueShift: 0,
  setHueShift: (val) => set({ hueShift: val }),

  saturation: 1.0,
  setSaturation: (val) => set({ saturation: val }),

  // ── Segmentation ──────────────────────────────────────────────────────────
  hueLower: 0,
  setHueLower: (val) => set({ hueLower: val }),

  hueUpper: 180,
  setHueUpper: (val) => set({ hueUpper: val }),

  // ── Status ────────────────────────────────────────────────────────────────
  hasImage: false,
  setHasImage: (val) => set({ hasImage: val }),

  isProcessing: false,
  setIsProcessing: (val) => set({ isProcessing: val }),
}));