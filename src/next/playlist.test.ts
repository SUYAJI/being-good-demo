// @vitest-environment jsdom
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { depthOf, loadLibrary, type Library } from './library';
import {
  makePlaylist,
  open,
  reorder,
  save,
  savedPlaylists,
  swapOne,
  titleOf,
  tryDifferent,
  type Asked,
} from './playlist';
import { servePublishedLibrary } from './testing';

let library: Library;
beforeAll(async () => {
  servePublishedLibrary();
  library = await loadLibrary();
});
beforeEach(() => localStorage.clear());

const between = (start: string, end: string, length = 7): Asked => ({
  start,
  end,
  shape: 'between',
  length,
});

describe('a playlist', () => {
  it('is named for where it goes', () => {
    expect(titleOf('excited', 'manic')).toBe('Excited to Manic');
    expect(titleOf('peaceful', 'peaceful')).toBe('All Peaceful');
    expect(titleOf('peaceful', 'peaceful', 'rise-settle')).toBe('Peaceful, rising and settling');
  });

  it('is as many different songs as asked for, and starts and ends in the moods asked for', () => {
    for (const count of [5, 7, 9]) {
      const made = makePlaylist(library, between('peaceful', 'manic', count))!;
      expect(made.songs).toHaveLength(count);
      expect(new Set(made.songs).size).toBe(count);
      expect(library.songs[made.songs[0]].mood.id).toBe('peaceful');
      expect(library.songs[made.songs[count - 1]].mood.id).toBe('manic');
    }
  });

  it('puts a song that sits well inside its mood at each end, not one at the edge', () => {
    const made = makePlaylist(library, between('sad', 'happy'))!;
    for (const end of [made.songs[0], made.songs[6]])
      expect(depthOf(library.songs[end])).toBeGreaterThan(3);
  });

  it('can follow one of the ready shapes from where it starts', () => {
    const energy = (song: number) => library.songs[song].raw_rtp.R + library.songs[song].raw_rtp.T;
    const build = makePlaylist(library, {
      start: 'peaceful',
      end: 'peaceful',
      shape: 'build',
      length: 7,
    })!;
    expect(build.name).toBe('Peaceful, building');
    expect(energy(build.songs[6])).toBeGreaterThan(energy(build.songs[0]));
    const down = makePlaylist(library, {
      start: 'manic',
      end: 'manic',
      shape: 'wind-down',
      length: 7,
    })!;
    expect(energy(down.songs[6])).toBeLessThan(energy(down.songs[0]));
  });

  it('keeps the pinned songs and changes the rest when asked for different ones', () => {
    const made = makePlaylist(library, between('sad', 'happy'))!;
    const pinned = { ...made, pinned: made.pinned.map((_, at) => at === 0 || at === 3) };
    const next = tryDifferent(library, pinned);
    expect(next.songs[0]).toBe(made.songs[0]);
    expect(next.songs[3]).toBe(made.songs[3]);
    expect(next.entries[0]).toBe(made.entries[0]);
    for (const at of [1, 2, 4, 5, 6]) expect(next.songs[at]).not.toBe(made.songs[at]);
    expect(new Set(next.songs).size).toBe(7);
  });

  it('swaps one song for another that is not already in it', () => {
    const made = makePlaylist(library, between('happy', 'peaceful'))!;
    const next = swapOne(library, made, 2);
    expect(next.songs[2]).not.toBe(made.songs[2]);
    expect(next.songs.filter((_, at) => at !== 2)).toEqual(made.songs.filter((_, at) => at !== 2));
    expect(new Set(next.songs).size).toBe(7);
  });

  it('is renamed when an edit changes where it starts or ends, unless the visitor named it', () => {
    const made = makePlaylist(library, {
      start: 'peaceful',
      end: 'manic',
      shape: 'between',
      length: 7,
    })!;
    expect(made.name).toBe('Peaceful to Manic');
    // Its first song and its last change places: it now starts in Manic and ends in Peaceful.
    const turned = reorder(library, reorder(library, made, 0, 6), 5, 0);
    expect(library.songs[turned.songs[0]].mood.label).toBe('Manic');
    expect(turned.name).toBe(`Manic to ${library.songs[turned.songs[6]].mood.label}`);
    // A name the visitor chose is theirs, and stays whatever is done to the songs.
    const own = { ...made, name: 'Sunday afternoon', titled: true };
    expect(reorder(library, reorder(library, own, 0, 6), 5, 0).name).toBe('Sunday afternoon');
  });

  it('moves a song to another place, and its pin goes with it', () => {
    const made = makePlaylist(library, between('happy', 'peaceful'))!;
    const pinned = { ...made, pinned: made.pinned.map((_, at) => at === 1) };
    const moved = reorder(library, pinned, 1, 4);
    expect(moved.songs[4]).toBe(made.songs[1]);
    expect(moved.entries[4]).toBe(made.entries[1]);
    expect(moved.pinned).toEqual([false, false, false, false, true, false, false]);
    expect([...moved.songs].sort()).toEqual([...made.songs].sort());
    expect(reorder(library, pinned, 0, -1)).toBe(pinned);
  });

  it('is saved in the browser store the first explorer uses, and opens again as it was', async () => {
    const made = makePlaylist(library, between('excited', 'manic'))!;
    const saved = await save(library, made);
    expect(saved.saved?.revision).toBe(1);
    // The first explorer reads its saved playlists from this same place.
    const stored = JSON.parse(localStorage.getItem('being-good-demo.playlists.v1') ?? '[]');
    expect(stored).toHaveLength(1);
    expect(stored[0].name).toBe('Excited to Manic');
    const again = await save(library, swapOne(library, saved, 1));
    expect(again.saved).toEqual({ id: saved.saved?.id, revision: 2 });
    const [listed] = await savedPlaylists();
    expect(open(library, listed)).toMatchObject({
      name: 'Excited to Manic',
      songs: again.songs,
      saved: again.saved,
    });
  });
});
