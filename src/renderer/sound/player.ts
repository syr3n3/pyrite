import { useEffect, useState } from 'react';

// Plays generated sound in the editor. One sound at a time: starting another stops the last.

let context: AudioContext | null = null;
let current: { source: AudioBufferSourceNode; started: number; length: number; loop: boolean } | null = null;
const listeners = new Set<() => void>();
const changed = () => listeners.forEach((l) => l());

export function playSamples(data: Float32Array, rate: number, loop = false): void {
  stopSound();
  context ??= new AudioContext();
  const buffer = context.createBuffer(1, Math.max(1, data.length), rate);
  buffer.copyToChannel(data.slice(), 0);
  const source = context.createBufferSource();
  source.buffer = buffer;
  source.loop = loop;
  source.connect(context.destination);
  source.onended = () => {
    if (current?.source === source) {
      current = null;
      changed();
    }
  };
  source.start();
  current = { source, started: context.currentTime, length: data.length / rate, loop };
  changed();
}

export function stopSound(): void {
  if (!current) return;
  const { source } = current;
  current = null;
  source.stop();
  changed();
}

// How far into the sound playing now, in seconds, or null.
export function playingAt(): number | null {
  if (!current || !context) return null;
  const passed = context.currentTime - current.started;
  return current.loop ? passed % current.length : Math.min(passed, current.length);
}

export function usePlaying(): boolean {
  const [playing, setPlaying] = useState(current !== null);
  useEffect(() => {
    const update = () => setPlaying(current !== null);
    listeners.add(update);
    return () => {
      listeners.delete(update);
      stopSound();
    };
  }, []);
  return playing;
}
