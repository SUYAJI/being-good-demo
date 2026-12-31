import { describe, expect, it } from 'vitest';
import { typicalStart } from './starts';

/** An outline with one level a second: each pair is how many seconds, and at what level. */
const outline = (parts: [number, number][], suggestion: number | null = null) => ({
  peaks: parts.flatMap(([seconds, level]) => Array.from({ length: seconds }, () => level)),
  suggestion,
});
const length = (parts: [number, number][]) => parts.reduce((sum, [seconds]) => sum + seconds, 0);

describe('where a song starts', () => {
  it('skips a quiet opening and begins where the song reaches its usual level', () => {
    const wild: [number, number][] = [
      [40, 0.1],
      [200, 0.8],
    ];
    expect(typicalStart(outline(wild), length(wild))).toBe(40);
  });

  it('does not jump to the loudest part of a calm song', () => {
    const calm: [number, number][] = [
      [10, 0.02],
      [120, 0.3],
      [30, 0.95],
      [120, 0.3],
    ];
    const start = typicalStart(outline(calm), length(calm));
    expect(start).toBeGreaterThanOrEqual(10);
    expect(start).toBeLessThan(110);
  });

  it('does not start deep into a song that only settles late', () => {
    const slow: [number, number][] = [
      [200, 0.2],
      [300, 0.8],
    ];
    expect(typicalStart(outline(slow), length(slow))).toBeLessThanOrEqual(75);
  });

  it('never starts before the measured point past a quiet opening', () => {
    const even: [number, number][] = [[240, 0.5]];
    expect(typicalStart(outline(even, 15), length(even))).toBe(15);
  });

  it('falls back to the measured point, then the beginning, when nothing settles', () => {
    const restless = {
      peaks: Array.from({ length: 200 }, (_, i) => (i % 2 ? 0.9 : 0.1)),
      suggestion: 12,
    };
    expect(typicalStart(restless, 200)).toBe(12);
    expect(typicalStart({ ...restless, suggestion: null }, 200)).toBe(0);
    expect(typicalStart({ peaks: [], suggestion: null }, 200)).toBe(0);
  });
});
