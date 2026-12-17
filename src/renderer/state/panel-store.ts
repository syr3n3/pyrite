import { create } from 'zustand';

export type BottomTab = 'problems' | 'output' | 'variables' | 'performance' | 'backpack';

// Which bottom panel tab is showing. Shared so Play can bring Output forward.
interface PanelState {
  bottomTab: BottomTab;
  show: (tab: BottomTab) => void;
  // The dialog for adding something to the project, opened from its panel or the palette.
  adding: 'sprite' | 'script' | 'level' | 'art' | 'sheet' | 'tilemap' | 'sound' | 'song' | null;
  add: (what: PanelState['adding']) => void;
  palette: 'commands' | 'files' | null;
  setPalette: (palette: PanelState['palette']) => void;
}

export const usePanelStore = create<PanelState>((set) => ({
  bottomTab: 'problems',
  show: (tab) => set({ bottomTab: tab }),
  adding: null,
  add: (adding) => set({ adding }),
  palette: null,
  setPalette: (palette) => set({ palette }),
}));
