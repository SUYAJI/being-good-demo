// @vitest-environment jsdom
import { expect, test, vi } from 'vitest';
import { loadOutline } from './waveform';
import { generateSequence, regenerateUnlocked } from './trajectoryDesign';
import type { Recording } from './types';

test('the playbar outline is read from the saved file, scaled to 0 to 1, and fetched once', async () => {
  const fetched = vi.fn(
    async (_url: string) => new Response(JSON.stringify({ peaks: [0, 51, 255], suggestion: 12.5 })),
  );
  vi.stubGlobal('fetch', fetched);
  const first = await loadOutline('a'.repeat(64), new AbortController().signal);
  expect(first.peaks).toEqual([0, 0.2, 1]);
  expect(first.suggestion).toBe(12.5);
  expect(fetched.mock.calls[0][0]).toMatch(/\/data\/outlines\/a{64}\.json$/);
  expect(await loadOutline('a'.repeat(64), new AbortController().signal)).toBe(first);
  expect(fetched).toHaveBeenCalledTimes(1);
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response(JSON.stringify({ peaks: [] }))),
  );
  await expect(loadOutline('b'.repeat(64), new AbortController().signal)).rejects.toThrow(
    'Waveform unavailable',
  );
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response('', { status: 404 })),
  );
  await expect(loadOutline('c'.repeat(64), new AbortController().signal)).rejects.toThrow(
    'Waveform unavailable',
  );
  vi.unstubAllGlobals();
});

const record = (id: string, R: number, playable = true) =>
  ({
    recording_id: id,
    title: id,
    raw_rtp: { R, T: 3, P: 3 },
    playback_status: playable ? 'available' : 'unavailable',
  }) as Recording;
const records = [1, 2, 3, 4, 5].map((R) => record(`r${R}`, R));
const shape = [
  { R: 1, T: 3, P: 3 },
  { R: 5, T: 3, P: 3 },
];

test('regenerating with nothing locked reproduces full generation', () => {
  const full = generateSequence(records, shape, 3).recordings.map((r) => r.recording_id);
  const refill = regenerateUnlocked(
    records,
    shape,
    [undefined, undefined, undefined],
    [false, false, false],
  );
  expect(refill.recordings!.map((r) => r!.recording_id)).toEqual(full);
});

test('locked positions stay fixed and are never repeated by the refill', () => {
  const current = [records[4], records[1], records[0]];
  const refill = regenerateUnlocked(records, shape, current, [true, false, false]);
  expect(refill.recordings!.map((r) => r!.recording_id)).toEqual(['r5', 'r3', 'r4']);
  expect(new Set(refill.recordings!.map((r) => r!.recording_id)).size).toBe(3);
});

test('refill respects candidate availability and leaves the playlist unchanged when short', () => {
  const few = [records[0], records[1], record('gone', 5, false)];
  const short = regenerateUnlocked(few, shape, [few[0], few[1], few[0]], [true, false, false]);
  expect(short.recordings).toBeNull();
  expect(short.notices.join(' ')).toMatch(
    /Only 1 distinct playable recordings are free for 2 unlocked positions/,
  );
  const refill = regenerateUnlocked(
    [...few, records[3]],
    shape,
    [few[0], undefined, undefined],
    [true, false, false],
  );
  expect(refill.recordings!.map((r) => r!.recording_id)).not.toContain('gone');
  expect(regenerateUnlocked(records, shape, [records[0]], [true]).recordings).toBeNull();
});

test('trying different recordings puts other music near the same points in every unkept position', () => {
  const many = [1, 1.2, 2.8, 3, 3.2, 4.8, 5].map((R, i) => record(`m${i}`, R));
  const first = generateSequence(many, shape, 3).recordings;
  const refill = regenerateUnlocked(many, shape, first, [false, true, false]).recordings!.map(
    (r) => r!.recording_id,
  );
  expect(refill).toEqual([many[1], first[1], many[5]].map((r) => r.recording_id));
  // Only a collection too small to fill the positions brings the replaced recordings back.
  expect(
    regenerateUnlocked(records.slice(0, 3), shape, records.slice(0, 3), [false, false, false])
      .recordings,
  ).not.toBeNull();
});
