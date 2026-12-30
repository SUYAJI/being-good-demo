// @vitest-environment jsdom
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { loadLibrary, type Library } from './library';
import {
  keep,
  keptPlaylists,
  makePlaylist,
  open,
  swapOne,
  titleOf,
  tryDifferent,
} from './playlist';
import { servePublishedLibrary } from './testing';

let library: Library;
beforeAll(async () => {
  servePublishedLibrary();
  library = await loadLibrary();
});
beforeEach(() => localStorage.clear());

describe('a playlist', () => {
  it('is named for where it goes', () => {
    expect(titleOf('excited', 'manic')).toBe('Bright to wild');
    expect(titleOf('peaceful', 'peaceful')).toBe('All calm');
  });

  it('is seven different songs, starting near one mood and ending near the other', () => {
    const made = makePlaylist(library, 'peaceful', 'manic')!;
    expect(made.name).toBe('Calm to wild');
    expect(made.songs).toHaveLength(7);
    expect(new Set(made.songs).size).toBe(7);
    const energy = (song: number) => library.songs[song].raw_rtp.R + library.songs[song].raw_rtp.T;
    expect(energy(made.songs[6])).toBeGreaterThan(energy(made.songs[0]));
  });

  it('keeps the songs marked to keep and changes the rest when asked for different ones', () => {
    const made = makePlaylist(library, 'sad', 'happy')!;
    const kept = { ...made, kept: made.kept.map((_, at) => at === 0 || at === 3) };
    const next = tryDifferent(library, kept);
    expect(next.songs[0]).toBe(made.songs[0]);
    expect(next.songs[3]).toBe(made.songs[3]);
    expect(next.entries[0]).toBe(made.entries[0]);
    for (const at of [1, 2, 4, 5, 6]) expect(next.songs[at]).not.toBe(made.songs[at]);
    expect(new Set(next.songs).size).toBe(7);
  });

  it('swaps one song for another that is not already in it', () => {
    const made = makePlaylist(library, 'happy', 'peaceful')!;
    const next = swapOne(library, made, 2);
    expect(next.songs[2]).not.toBe(made.songs[2]);
    expect(next.songs.filter((_, at) => at !== 2)).toEqual(made.songs.filter((_, at) => at !== 2));
    expect(new Set(next.songs).size).toBe(7);
  });

  it('is kept in the browser store the first explorer uses, and opens again as it was', async () => {
    const made = makePlaylist(library, 'excited', 'manic')!;
    const saved = await keep(library, made);
    expect(saved.saved?.revision).toBe(1);
    // The first explorer reads its saved playlists from this same place.
    const stored = JSON.parse(localStorage.getItem('being-good-demo.playlists.v1') ?? '[]');
    expect(stored).toHaveLength(1);
    expect(stored[0].name).toBe('Bright to wild');
    const again = await keep(library, swapOne(library, saved, 1));
    expect(again.saved).toEqual({ id: saved.saved?.id, revision: 2 });
    const [listed] = await keptPlaylists();
    expect(open(library, listed)).toMatchObject({
      name: 'Bright to wild',
      songs: again.songs,
      saved: again.saved,
    });
  });
});
