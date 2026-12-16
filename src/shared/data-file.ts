// Reads the files load_list() can use: JSON arrays, CSV and NumPy's .npy. All of them end up
// as one flat list, since that is all Scratch has; nested rows are joined end to end.

export type DataValue = number | string | boolean;

// A number is kept as a number only if it would print the same way, so "007" stays text.
function cell(text: string): DataValue {
  const trimmed = text.trim();
  if (trimmed === '') return '';
  const n = Number(trimmed);
  return Number.isFinite(n) && String(n) === trimmed ? n : text;
}

export function parseCsv(text: string): DataValue[] {
  const out: DataValue[] = [];
  const source = text.replace(/\r\n?/g, '\n').replace(/\n+$/, '');
  if (source === '') return out;
  let i = 0;
  while (i <= source.length) {
    if (source[i] === '"') {
      let value = '';
      for (i++; i < source.length; i++) {
        if (source[i] !== '"') value += source[i];
        else if (source[i + 1] === '"') value += source[++i];
        else break;
      }
      // Skip the closing quote and the separator after it. Quoted cells are always text.
      i += 2;
      out.push(value);
      continue;
    }
    let end = i;
    while (end < source.length && source[end] !== ',' && source[end] !== '\n') end++;
    out.push(cell(source.slice(i, end)));
    i = end + 1;
  }
  return out;
}

function parseJson(text: string): DataValue[] {
  const root: unknown = JSON.parse(text);
  if (!Array.isArray(root)) throw new Error('the file should hold a list, like [1, 2, 3].');
  return (root.flat(Infinity) as unknown[]).map((v) => {
    if (typeof v === 'number' || typeof v === 'string' || typeof v === 'boolean') return v;
    throw new Error('lists can only hold numbers, text and true or false.');
  });
}

type Reader = (view: DataView, at: number) => number;

const NPY_TYPES: Record<string, [size: number, read: Reader]> = {
  i1: [1, (v, at) => v.getInt8(at)],
  u1: [1, (v, at) => v.getUint8(at)],
  b1: [1, (v, at) => v.getUint8(at)],
  i2: [2, (v, at) => v.getInt16(at, true)],
  u2: [2, (v, at) => v.getUint16(at, true)],
  i4: [4, (v, at) => v.getInt32(at, true)],
  u4: [4, (v, at) => v.getUint32(at, true)],
  i8: [8, (v, at) => Number(v.getBigInt64(at, true))],
  u8: [8, (v, at) => Number(v.getBigUint64(at, true))],
  f4: [4, (v, at) => v.getFloat32(at, true)],
  f8: [8, (v, at) => v.getFloat64(at, true)],
};

// https://numpy.org/doc/stable/reference/generated/numpy.lib.format.html
function parseNpy(bytes: Uint8Array): DataValue[] {
  const latin = (from: number, to: number) => String.fromCharCode(...bytes.subarray(from, to));
  if (bytes.length < 12 || bytes[0] !== 0x93 || latin(1, 6) !== 'NUMPY') throw new Error("it isn't a .npy file.");
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const wide = (bytes[6] as number) >= 2;
  const start = wide ? 12 : 10;
  const body = start + (wide ? view.getUint32(8, true) : view.getUint16(8, true));
  const header = latin(start, body);
  const type = /'descr':\s*'([<|=>])(\w+)'/.exec(header);
  const reader = type && type[1] !== '>' ? NPY_TYPES[type[2] as string] : undefined;
  if (!reader) throw new Error('only little-endian whole number and float arrays are supported.');
  if (/'fortran_order':\s*True/.test(header)) throw new Error('save the array in C order first.');
  const [size, read] = reader;
  return Array.from({ length: Math.floor((bytes.length - body) / size) }, (_, i) => read(view, body + i * size));
}

export function decodeData(path: string, bytes: Uint8Array): DataValue[] {
  if (/\.npy$/i.test(path)) return parseNpy(bytes);
  const text = new TextDecoder().decode(bytes);
  return /\.csv$/i.test(path) ? parseCsv(text) : parseJson(text);
}

// What every data file holds, with a reason for each one that couldn't be read.
export interface ProjectData {
  data: Record<string, DataValue[]>;
  dataErrors: Record<string, string>;
}

export function decodeAll(files: Record<string, Uint8Array>): ProjectData {
  const result: ProjectData = { data: {}, dataErrors: {} };
  for (const [path, bytes] of Object.entries(files)) {
    try {
      result.data[path] = decodeData(path, bytes);
    } catch (err) {
      result.dataErrors[path] = err instanceof Error ? err.message : String(err);
    }
  }
  return result;
}
