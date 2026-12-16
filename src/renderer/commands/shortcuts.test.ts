import { describe, expect, it } from 'vitest';
import { search, shortcutOf } from './shortcuts';

const press = (key: string, ...held: ('ctrlKey' | 'shiftKey' | 'altKey' | 'metaKey')[]) =>
  shortcutOf({
    key,
    ctrlKey: held.includes('ctrlKey'),
    shiftKey: held.includes('shiftKey'),
    altKey: held.includes('altKey'),
    metaKey: held.includes('metaKey'),
  });

describe('shortcutOf', () => {
  it('names what was pressed', () => {
    expect(press('F5')).toBe('F5');
    expect(press('F5', 'shiftKey')).toBe('Shift+F5');
    expect(press('p', 'ctrlKey')).toBe('Ctrl+P');
    expect(press('P', 'ctrlKey', 'shiftKey')).toBe('Ctrl+Shift+P');
    expect(press(',', 'ctrlKey')).toBe('Ctrl+,');
  });

  it('zooms in with or without Shift', () => {
    expect(press('=', 'ctrlKey')).toBe('Ctrl+=');
    expect(press('+', 'ctrlKey', 'shiftKey')).toBe('Ctrl+=');
  });
});

describe('search', () => {
  const find = (q: string) => search(['Stop', 'Export for Scratch', 'Settings', 'Split view'], q, (s) => s);

  it('lists everything for an empty search', () => expect(find(' ')).toHaveLength(4));
  it('puts whole matches first', () => expect(find('sp').map((m) => m.item)[0]).toBe('Split view'));
  it('finds initials', () => expect(find('efs')[0]).toMatchObject({ item: 'Export for Scratch', at: [0, 7, 11] }));
  it('leaves out what does not match', () => expect(find('zz')).toEqual([]));
});
