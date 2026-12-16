import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export type ScriptView = 'blocks' | 'python' | 'split';
export type PanelId = 'left' | 'right' | 'bottom' | 'preview';
// The preview shares the right side with the Inspector, so it doesn't close on its own.
export type SideId = Exclude<PanelId, 'preview'>;

interface LayoutState {
  sizes: Record<PanelId, number>;
  closed: Record<SideId, boolean>;
  setSize: (panel: PanelId, size: number) => void;
  resetSize: (panel: PanelId) => void;
  setClosed: (side: SideId, closed: boolean) => void;
  toggle: (side: SideId) => void;
  reset: () => void;
  scriptView: ScriptView;
  setScriptView: (view: ScriptView) => void;
  // How much of the Split view the blocks take.
  split: number;
  setSplit: (share: number) => void;
}

export const DEFAULT_SIZES: Record<PanelId, number> = { left: 240, right: 320, bottom: 200, preview: 280 };
const ALL_OPEN = { left: false, right: false, bottom: false };

export const PANEL_LIMITS: Record<PanelId, { min: number; max: number }> = {
  left: { min: 180, max: 560 },
  right: { min: 240, max: 1200 },
  bottom: { min: 100, max: 800 },
  preview: { min: 160, max: 1000 },
};

const isSide = (panel: PanelId): panel is SideId => panel !== 'preview';

export const useLayoutStore = create<LayoutState>()(
  persist(
    (set) => ({
      sizes: DEFAULT_SIZES,
      closed: ALL_OPEN,
      // Dragging a side to less than half its smallest size closes it, and dragging back opens it.
      setSize: (panel, size) =>
        set((s) => {
          const { min, max } = PANEL_LIMITS[panel];
          const closed = isSide(panel) ? { ...s.closed, [panel]: size < min / 2 } : s.closed;
          const next = Math.round(Math.min(max, Math.max(min, size)));
          return { closed, sizes: size < min / 2 ? s.sizes : { ...s.sizes, [panel]: next } };
        }),
      resetSize: (panel) => set((s) => ({ sizes: { ...s.sizes, [panel]: DEFAULT_SIZES[panel] } })),
      setClosed: (side, closed) => set((s) => ({ closed: { ...s.closed, [side]: closed } })),
      toggle: (side) => set((s) => ({ closed: { ...s.closed, [side]: !s.closed[side] } })),
      reset: () => set({ sizes: DEFAULT_SIZES, closed: ALL_OPEN, split: 0.55 }),
      scriptView: 'python',
      setScriptView: (scriptView) => set({ scriptView }),
      split: 0.55,
      setSplit: (share) => set({ split: Math.min(0.8, Math.max(0.2, share)) }),
    }),
    {
      name: 'pyrite.layout',
      version: 2,
      // Version 1 had the same sizes and views, and no way to close a side.
      migrate: (old) => old as LayoutState,
    },
  ),
);
