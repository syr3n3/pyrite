import { describe, expect, it } from 'vitest';
import { formatAgo, formatBytes } from './format';

describe('formatAgo', () => {
  const now = Date.UTC(2026, 11, 16, 12);
  it('reads naturally at each scale', () => {
    expect(formatAgo(now - 5_000, now)).toBe('just now');
    expect(formatAgo(now - 5 * 60_000, now)).toBe('5 min ago');
    expect(formatAgo(now - 3 * 3_600_000, now)).toBe('3 h ago');
    expect(formatAgo(now - 30 * 3_600_000, now)).toBe('yesterday');
    expect(formatAgo(now - 5 * 86_400_000, now)).toBe('5 days ago');
    expect(formatAgo(now - 60 * 86_400_000, now)).toMatch(/2026/);
  });
});

describe('formatBytes', () => {
  it('picks a unit', () => {
    expect(formatBytes(512)).toBe('512 B');
    expect(formatBytes(2048)).toBe('2.0 KB');
    expect(formatBytes(5 * 1024 * 1024)).toBe('5.0 MB');
  });
});
