import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export type ScriptView = 'blocks' | 'python' | 'split';
export type PanelId = 'left' | 'right' | 'bottom' | 'preview';

interface LayoutState {
  sizes: Record<PanelId, number>;
  collapsed: Record<PanelId, boolean>;
  setSize: (panel: PanelId, size: number) => void;
  toggle: (panel: PanelId) => void;
  scriptView: ScriptView;
  setScriptView: (view: ScriptView) => void;
  // How much of the Split view the blocks take.
  split: number;
  setSplit: (share: number) => void;
}

export const PANEL_LIMITS: Record<PanelId, { min: number; max: number }> = {
  left: { min: 180, max: 480 },
  right: { min: 220, max: 520 },
  bottom: { min: 100, max: 600 },
  preview: { min: 240, max: 960 },
};

export const useLayoutStore = create<LayoutState>()(
  persist(
    (set) => ({
      sizes: { left: 240, right: 320, bottom: 200, preview: 280 },
      collapsed: { left: false, right: false, bottom: false, preview: false },
      setSize: (panel, size) =>
        set((s) => {
          const { min, max } = PANEL_LIMITS[panel];
          return { sizes: { ...s.sizes, [panel]: Math.round(Math.min(max, Math.max(min, size))) } };
        }),
      toggle: (panel) => set((s) => ({ collapsed: { ...s.collapsed, [panel]: !s.collapsed[panel] } })),
      scriptView: 'python',
      setScriptView: (scriptView) => set({ scriptView }),
      split: 0.55,
      setSplit: (share) => set({ split: Math.min(0.8, Math.max(0.2, share)) }),
    }),
    { name: 'pyrite.layout', version: 1 },
  ),
);
