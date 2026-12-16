import { describe, expect, it } from 'vitest';
import { decodeAll, decodeData, parseCsv } from './data-file';

const bytes = (s: string) => new TextEncoder().encode(s);

function npy(descr: string, body: Uint8Array): Uint8Array {
  const header = `{'descr': '${descr}', 'fortran_order': False, 'shape': (3,), }\n`;
  const out = new Uint8Array(10 + header.length + body.length);
  out.set([0x93, ...bytes('NUMPY'), 1, 0, header.length, 0]);
  out.set(bytes(header), 10);
  out.set(body, 10 + header.length);
  return out;
}

describe('data files', () => {
  it('flattens nested JSON lists and refuses anything else', () => {
    expect(decodeData('a.json', bytes('[[1, 2], ["x", true]]'))).toEqual([1, 2, 'x', true]);
    expect(() => decodeData('a.json', bytes('{"a": 1}'))).toThrow('should hold a list');
    expect(() => decodeData('a.json', bytes('[null]'))).toThrow('can only hold');
  });

  it('reads CSV cells, quotes and empty cells', () => {
    expect(parseCsv('1,2.5\r\n007,"a, ""b"""\n')).toEqual([1, 2.5, '007', 'a, "b"']);
    expect(parseCsv('1,,3')).toEqual([1, '', 3]);
    expect(parseCsv('1,')).toEqual([1, '']);
    expect(parseCsv('')).toEqual([]);
  });

  it('reads NumPy integer arrays', () => {
    const body = new Uint8Array(new Int16Array([1, -2, 300]).buffer);
    expect(decodeData('a.npy', npy('<i2', body))).toEqual([1, -2, 300]);
    expect(() => decodeData('a.npy', npy('>i2', body))).toThrow('little-endian');
  });

  it('reports files it cannot read by name', () => {
    const all = decodeAll({ 'assets/a.csv': bytes('1'), 'assets/b.json': bytes('nope') });
    expect(all.data).toEqual({ 'assets/a.csv': [1] });
    expect(Object.keys(all.dataErrors)).toEqual(['assets/b.json']);
  });
});
