export type Owner = { kind: 'stage' } | { kind: 'sprite'; name: string } | { kind: 'module' };

const HEADER = /^#\s*pyrite:\s*(.*)$/;

// Reads the "# pyrite: sprite=Player" line. Only leading comment lines are checked,
// so a header further down the file is ordinary text.
export function readOwner(source: string): Owner | null {
  // Read line by line, because this runs often and scripts can be long.
  for (let at = 0; at < source.length;) {
    const newline = source.indexOf('\n', at);
    const end = newline < 0 ? source.length : newline;
    const line = source.slice(at, end).trim();
    at = end + 1;
    if (!line) continue;
    if (!line.startsWith('#')) break;
    const m = HEADER.exec(line);
    if (!m) continue;
    const spec = (m[1] ?? '').trim();
    if (spec === 'stage') return { kind: 'stage' };
    if (spec === 'module') return { kind: 'module' };
    const sprite = /^sprite\s*=\s*(.+)$/.exec(spec);
    if (sprite?.[1]) return { kind: 'sprite', name: sprite[1].trim() };
  }
  return null;
}

export function ownerHeader(owner: Owner): string {
  if (owner.kind === 'stage') return '# pyrite: stage';
  if (owner.kind === 'module') return '# pyrite: module';
  return `# pyrite: sprite=${owner.name}`;
}

export function setOwner(source: string, owner: Owner): string {
  const header = ownerHeader(owner);
  const lines = source.split('\n');
  const index = lines.findIndex((l) => HEADER.test(l.trim()));
  if (index >= 0 && lines.slice(0, index).every((l) => !l.trim() || l.trim().startsWith('#'))) {
    lines[index] = header;
    return lines.join('\n');
  }
  return `${header}\n${source}`;
}
