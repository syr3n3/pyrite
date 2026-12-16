// What surrounds the cursor on its line: open calls, strings and comments. Works on raw
// text because the code being typed is usually not valid yet.

export interface CallFrame {
  // The callee as written, e.g. "move", "math.sin" or "items.append". Empty for brackets.
  name: string;
  arg: number;
  // Column (1-based) just after the opening parenthesis.
  openCol: number;
}

export interface LineContext {
  calls: CallFrame[];
  // Set when the cursor is inside a string: its quote and the column where its text starts.
  string: { quote: string; startCol: number } | null;
  inComment: boolean;
}

export function lineContext(before: string): LineContext {
  const calls: CallFrame[] = [];
  let string: LineContext['string'] = null;
  for (let i = 0; i < before.length; i++) {
    const c = before[i] as string;
    if (string) {
      if (c === '\\') i++;
      else if (before.startsWith(string.quote, i)) {
        i += string.quote.length - 1;
        string = null;
      }
      continue;
    }
    if (c === '#') return { calls, string: null, inComment: true };
    if (c === '"' || c === "'") {
      const triple = before.startsWith(c.repeat(3), i);
      const quote = triple ? c.repeat(3) : c;
      string = { quote, startCol: i + quote.length + 1 };
      i += quote.length - 1;
    } else if (c === '(' || c === '[') {
      const name = c === '(' ? (/([A-Za-z_][\w.]*)\s*$/.exec(before.slice(0, i))?.[1] ?? '') : '';
      calls.push({ name, arg: 0, openCol: i + 2 });
    } else if (c === ')' || c === ']') calls.pop();
    else if (c === ',' && calls.length) (calls[calls.length - 1] as CallFrame).arg++;
  }
  return { calls, string, inComment: false };
}

export function wordBefore(before: string): string {
  return /[A-Za-z_]\w*$/.exec(before)?.[0] ?? '';
}
