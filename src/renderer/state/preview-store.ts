import { create } from 'zustand';
import type { Diagnostic } from '@pyrite/compiler';
import type { PlayFrom } from '@shared/libraries/sector3d';
import type { FromFrame, PerfStats, PreviewSettings, ToFrame, VariableValue } from '../preview/protocol';
import { currentTexts } from './code-store';
import { useLayoutStore } from './layout-store';
import { usePanelStore } from './panel-store';
import { useProjectStore } from './project-store';

// Runs the game in the preview frame and collects what it reports: print() output,
// warnings, variable values and frame timings.

export type PreviewStatus = 'idle' | 'building' | 'running' | 'stopped';

export interface OutputLine {
  id: number;
  kind: 'log' | 'info' | 'warning' | 'error';
  text: string;
  file?: string;
  line?: number;
  col?: number;
}

interface PreviewState {
  status: PreviewStatus;
  output: OutputLine[];
  variables: VariableValue[];
  perf: PerfStats | null;
  // Recent script time per frame, oldest first, for the Performance graph.
  frameHistory: number[];
  turbo: boolean;
  checks: boolean;
  play: (from?: PlayFrom) => Promise<void>;
  stop: () => void;
  setTurbo: (on: boolean) => void;
  setChecks: (on: boolean) => void;
  clearOutput: () => void;
}

// Enough to scroll back through a long run without the panel slowing down.
const MAX_OUTPUT = 5000;
const HISTORY = 60;

let frame: Window | null = null;
let frameReady: Promise<void> = new Promise(() => undefined);
let markReady: () => void = () => undefined;
let nextLine = 0;

const send = (message: ToFrame, transfer: Transferable[] = []) => frame?.postMessage(message, '*', transfer);

export function appendOutput(lines: Omit<OutputLine, 'id'>[]): void {
  if (!lines.length) return;
  usePreviewStore.setState((s) => {
    const output = [...s.output, ...lines.map((l) => ({ ...l, id: nextLine++ }))];
    return { output: output.length > MAX_OUTPUT ? output.slice(output.length - MAX_OUTPUT) : output };
  });
}

const diagnosticLine = (d: Diagnostic): Omit<OutputLine, 'id'> => ({
  kind: d.severity === 'error' ? 'error' : 'warning',
  text: d.message,
  file: d.file,
  line: d.line,
  col: d.col,
});

// The preview frame registers itself here when it mounts, and again if it reloads.
export function attachFrame(win: Window | null): void {
  frame = win;
  frameReady = new Promise((resolve) => {
    markReady = resolve;
  });
}

window.addEventListener('message', (event: MessageEvent<FromFrame>) => {
  if (!frame || event.source !== frame) return;
  const message = event.data;
  switch (message.type) {
    case 'ready':
      markReady();
      return;
    case 'started':
      usePreviewStore.setState({ status: 'running' });
      return;
    case 'stopped':
      usePreviewStore.setState({ status: 'stopped' });
      return;
    case 'error':
      usePreviewStore.setState({ status: 'stopped' });
      appendOutput([{ kind: 'error', text: `The game couldn't start: ${message.message}` }]);
      return;
    case 'picture':
      // Only decoration, so a project that has just closed doesn't matter.
      window.pyrite.invoke('recent:picture', message.url).catch(() => undefined);
      return;
    case 'log':
      appendOutput(message.lines.map((text) => ({ kind: 'log', text })));
      return;
    case 'variables':
      usePreviewStore.setState({ variables: message.values });
      return;
    case 'perf':
      usePreviewStore.setState((s) => ({
        perf: message.stats,
        frameHistory: [...s.frameHistory, message.stats.frameMs].slice(-HISTORY),
      }));
      return;
    case 'shortcut': {
      const { key, ctrlKey, shiftKey, altKey } = message;
      window.dispatchEvent(new KeyboardEvent('keydown', { key, ctrlKey, shiftKey, altKey, cancelable: true }));
      return;
    }
    case 'warning': {
      const w = message.warning;
      const line: Omit<OutputLine, 'id'> = { kind: 'warning', text: w.message };
      if (w.file !== undefined) Object.assign(line, { file: w.file, line: w.line, col: w.col });
      appendOutput([line]);
      return;
    }
  }
});

export const usePreviewStore = create<PreviewState>((set, get) => ({
  status: 'idle',
  output: [],
  variables: [],
  perf: null,
  frameHistory: [],
  turbo: false,
  checks: true,
  play: async (from) => {
    const { snapshot } = useProjectStore.getState();
    if (!snapshot || get().status === 'building') return;
    set({ status: 'building', variables: [], perf: null, frameHistory: [] });
    usePanelStore.getState().show('output');
    useLayoutStore.getState().setClosed('right', false);
    const started = performance.now();
    const { manifest, stage, sprites } = snapshot;
    const result = await window.pyrite
      .invoke('preview:build', {
        model: { manifest, stage, sprites },
        texts: currentTexts(),
        ...(from && { playFrom: from }),
      })
      .catch((err: unknown) => {
        appendOutput([{ kind: 'error', text: `Build failed: ${err instanceof Error ? err.message : String(err)}` }]);
        return null;
      });
    if (!result) {
      set({ status: 'idle' });
      return;
    }
    if (!result.ok) {
      // The reasons are in Output, so it has to be in sight.
      useLayoutStore.getState().setClosed('bottom', false);
      const errors = result.diagnostics.filter((d) => d.severity === 'error');
      appendOutput([
        { kind: 'error', text: `Build failed with ${errors.length} ${errors.length === 1 ? 'error' : 'errors'}.` },
        ...errors.map(diagnosticLine),
      ]);
      set({ status: 'idle' });
      return;
    }
    appendOutput([{ kind: 'info', text: `Built in ${Math.round(performance.now() - started)} ms. Running.` }]);
    const settings: PreviewSettings = {
      width: manifest.stage.width,
      height: manifest.stage.height,
      fps: manifest.settings.fps,
      highQualityPen: manifest.settings.highQualityPen,
      removeLimits: manifest.settings.removeLimits,
      turbo: get().turbo,
      checks: get().checks,
    };
    await frameReady;
    // Transferred rather than cloned, so a large project isn't held twice while it loads.
    const sb3 = result.sb3.slice().buffer;
    send({ type: 'load', sb3, settings, sourceMap: result.sourceMap }, [sb3]);
  },
  stop: () => {
    send({ type: 'stop' });
    if (get().status === 'running') set({ status: 'stopped' });
  },
  setTurbo: (on) => {
    set({ turbo: on });
    send({ type: 'turbo', on });
  },
  setChecks: (on) => set({ checks: on }),
  clearOutput: () => set({ output: [] }),
}));

useProjectStore.subscribe((state, prev) => {
  if (state.snapshot?.root === prev.snapshot?.root) return;
  send({ type: 'stop' });
  usePreviewStore.setState({ status: 'idle', output: [], variables: [], perf: null, frameHistory: [] });
});
