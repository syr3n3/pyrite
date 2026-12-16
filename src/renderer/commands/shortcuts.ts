// Shortcuts are written the way they are shown: "Ctrl+Shift+P".

export type KeyPress = Pick<KeyboardEvent, 'key' | 'ctrlKey' | 'shiftKey' | 'altKey' | 'metaKey'>;

const NAMES: Record<string, string> = { ' ': 'Space', ArrowUp: 'Up', ArrowDown: 'Down' };

// The shifted character is the same key, and which one it is depends on the keyboard.
const UNSHIFTED: Record<string, string> = { '+': '=', _: '-', ')': '0' };

export function shortcutOf(e: KeyPress): string {
  const plain = e.ctrlKey ? (UNSHIFTED[e.key] ?? e.key) : e.key;
  const name = NAMES[plain] ?? (plain.length === 1 ? plain.toUpperCase() : plain);
  // Zooming in is Ctrl and the + key, with or without Shift.
  const shift = e.shiftKey && !(e.ctrlKey && e.key in UNSHIFTED);
  return [(e.ctrlKey || e.metaKey) && 'Ctrl', shift && 'Shift', e.altKey && 'Alt', name].filter(Boolean).join('+');
}

export interface Match<T> {
  item: T;
  // Which characters of the text matched, for showing them in bold.
  at: number[];
  score: number;
}

const startsWord = (text: string, i: number) => i === 0 || /[\s/_.\-:(]/.test(text[i - 1] as string);

function matchFrom(text: string, query: string): { at: number[]; score: number } | null {
  const lower = text.toLowerCase();
  const whole = lower.indexOf(query);
  if (whole >= 0) {
    const bonus = startsWord(lower, whole) ? 50 : 0;
    return { at: Array.from(query, (_, i) => whole + i), score: 100 + bonus - whole };
  }
  const at: number[] = [];
  let from = 0;
  let score = 0;
  for (const letter of query) {
    if (letter === ' ') continue;
    // Prefer the start of a word, so "es" finds "Export for Scratch" by its initials.
    let next = -1;
    for (let i = lower.indexOf(letter, from); i >= 0; i = lower.indexOf(letter, i + 1)) {
      if (next < 0) next = i;
      if (startsWord(lower, i)) {
        next = i;
        score += 5;
        break;
      }
    }
    if (next < 0) return null;
    at.push(next);
    from = next + 1;
  }
  return { at, score: score - (at.at(-1) ?? 0) + (at[0] ?? 0) };
}

// The items whose text has the query's letters in order, best first.
export function search<T>(items: readonly T[], query: string, textOf: (item: T) => string): Match<T>[] {
  const q = query.trim().toLowerCase();
  if (!q) return items.map((item) => ({ item, at: [], score: 0 }));
  return items
    .flatMap((item): Match<T>[] => {
      const found = matchFrom(textOf(item), q);
      return found ? [{ item, ...found }] : [];
    })
    .sort((a, b) => b.score - a.score);
}
