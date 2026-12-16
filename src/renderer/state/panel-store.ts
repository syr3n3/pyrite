import { create } from 'zustand';

export type BottomTab = 'problems' | 'output' | 'variables' | 'performance';

// Which bottom panel tab is showing. Shared so Play can bring Output forward.
interface PanelState {
  bottomTab: BottomTab;
  show: (tab: BottomTab) => void;
}

export const usePanelStore = create<PanelState>((set) => ({
  bottomTab: 'problems',
  show: (tab) => set({ bottomTab: tab }),
}));
