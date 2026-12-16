import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import { AudioLines, Play, Scissors, Square, Undo2 } from 'lucide-react';
import { Button, IconButton } from '../components/ui/Button';
import { EmptyState } from '../components/ui/EmptyState';
import { formatBytes } from '../format';
import { errorText } from '../state/errors';
import { replaceFile } from '../state/model-actions';
import { useProjectStore } from '../state/project-store';
import { decodeAudio, encodeWav, normalise, peaks, trim, type Samples } from './audio';
import { useAsset } from './use-asset';
import styles from './Viewer.module.css';

const BARS = 400;

const seconds = (samples: number, rate: number) => `${(samples / rate).toFixed(2)} s`;

// Saves an edited sound. A WAV is rewritten in place; an MP3 gets a WAV next to it, and the
// sprites using the MP3 switch over, so the original is still there.
async function saveSound(path: string, samples: Samples): Promise<void> {
  const bytes = encodeWav(samples);
  const details = { rate: samples.rate, sampleCount: samples.data.length };
  const store = useProjectStore.getState();
  if (/\.wav$/i.test(path)) {
    await window.pyrite.invoke('project:writeBytes', path, bytes);
    replaceFile(path, path, details);
    await store.refresh();
    return;
  }
  const name = path.slice(path.lastIndexOf('/') + 1).replace(/\.[^.]*$/, '.wav');
  const { file } = await window.pyrite.invoke('assets:import', { kind: 'sound', name, bytes });
  replaceFile(path, file, details);
  await store.refresh();
  store.closeTab(path);
  await store.openFile(file);
}

// A sound's waveform, with playback, trimming to a dragged selection, and normalising.
export function SoundViewer({ path }: { path: string }) {
  const { bytes, size, error: readError } = useAsset(path);
  const [samples, setSamples] = useState<Samples | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Both ends as a fraction of the sound.
  const [selection, setSelection] = useState<{ from: number; to: number } | null>(null);
  const [history, setHistory] = useState<Samples[]>([]);
  const [playhead, setPlayhead] = useState<number | null>(null);
  const stopRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    if (!bytes) return;
    let current = true;
    decodeAudio(bytes).then(
      (s) => {
        if (current) setSamples(s);
      },
      () => {
        if (current) setError("It isn't a sound file Pyrite can decode.");
      },
    );
    return () => {
      current = false;
    };
  }, [bytes]);

  useEffect(() => () => stopRef.current?.(), []);

  const wave = useMemo(() => {
    if (!samples) return '';
    return [...peaks(samples.data, BARS)]
      .map((p, i) => {
        const h = Math.max(0.5, p * 48);
        return `M${i + 0.5} ${50 - h}V${50 + h}`;
      })
      .join('');
  }, [samples]);

  const failed = readError ?? error;
  if (failed) return <EmptyState message={`This sound couldn't be opened. ${failed}`} />;
  if (!samples) return <div className={styles['viewer']} />;

  const from = selection ? Math.min(selection.from, selection.to) : 0;
  const to = selection ? Math.max(selection.from, selection.to) : 1;
  // A plain click selects nothing, and means the whole sound.
  const selected = to - from > 0.002 && to - from < 1;
  const part = selected
    ? trim(samples, Math.floor(from * samples.data.length), Math.ceil(to * samples.data.length))
    : samples;

  const play = () => {
    if (!part.data.length) return;
    const start = selected ? from : 0;
    const end = selected ? to : 1;
    const context = new AudioContext();
    const buffer = context.createBuffer(1, part.data.length, part.rate);
    buffer.copyToChannel(part.data.slice(), 0);
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.connect(context.destination);
    let frame = 0;
    const stop = () => {
      cancelAnimationFrame(frame);
      stopRef.current = null;
      setPlayhead(null);
      void context.close();
    };
    const tick = () => {
      setPlayhead(start + (end - start) * Math.min(1, context.currentTime / buffer.duration));
      frame = requestAnimationFrame(tick);
    };
    source.onended = () => {
      if (stopRef.current === stop) stop();
    };
    stopRef.current = stop;
    source.start();
    tick();
  };

  const change = (next: Samples, undo: Samples[]) => {
    stopRef.current?.();
    setSelection(null);
    saveSound(path, next).then(
      () => setHistory(undo),
      (err: unknown) => useProjectStore.setState({ lastError: `Couldn't save ${path}: ${errorText(err)}` }),
    );
  };

  const fraction = (e: PointerEvent<SVGSVGElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    return Math.min(1, Math.max(0, (e.clientX - box.left) / box.width));
  };

  return (
    <div className={styles['viewer']} data-testid="sound-viewer">
      <div className={styles['toolbar']}>
        {playhead === null ? (
          <IconButton label={selected ? 'Play selection' : 'Play sound'} icon={<Play size={15} />} onClick={play} />
        ) : (
          <IconButton label="Stop sound" icon={<Square size={13} />} onClick={() => stopRef.current?.()} />
        )}
        <span className={styles['divider']} />
        <Button
          size="sm"
          variant="ghost"
          icon={<Scissors size={14} />}
          disabled={!selected}
          onClick={() => change(part, [...history, samples])}
        >
          Trim to selection
        </Button>
        <Button
          size="sm"
          variant="ghost"
          icon={<AudioLines size={14} />}
          onClick={() => change(normalise(samples), [...history, samples])}
        >
          Normalise
        </Button>
        <IconButton
          label="Undo sound edit"
          icon={<Undo2 size={15} />}
          disabled={!history.length}
          onClick={() => change(history[history.length - 1] as Samples, history.slice(0, -1))}
        />
        <span className={`${styles['info']} tabular`}>
          {selected && `${seconds(part.data.length, samples.rate)} of `}
          {seconds(samples.data.length, samples.rate)}, {formatBytes(size)}
        </span>
      </div>
      <div className={styles['waveBox']}>
        <svg
          className={styles['wave']}
          viewBox={`0 0 ${BARS} 100`}
          preserveAspectRatio="none"
          role="img"
          aria-label="Waveform"
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            const at = fraction(e);
            setSelection({ from: at, to: at });
          }}
          onPointerMove={(e) => {
            if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
            const at = fraction(e);
            setSelection((s) => s && { ...s, to: at });
          }}
        >
          {selected && (
            <rect x={from * BARS} width={(to - from) * BARS} y={0} height={100} className={styles['range']} />
          )}
          <path d={wave} className={styles['bars']} />
          {playhead !== null && (
            <line x1={playhead * BARS} x2={playhead * BARS} y1={0} y2={100} className={styles['playhead']} />
          )}
        </svg>
      </div>
      <p className={styles['note']}>Drag across the waveform to select a part to play or keep.</p>
    </div>
  );
}
