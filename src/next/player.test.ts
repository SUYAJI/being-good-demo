import { describe, expect, it } from 'vitest';
import { ended, follow, goBack, move, playAll, silent, tryOne } from './player';

describe('listening', () => {
  it('plays a playlist in order and rests after its last song', () => {
    let now = playAll([10, 20, 30]);
    expect(now).toMatchObject({ song: 10, playing: true, queue: { at: 0 } });
    now = ended(now);
    expect(now).toMatchObject({ song: 20, queue: { at: 1 } });
    now = ended(ended(now));
    expect(now).toMatchObject({ song: 30, playing: false, queue: { at: 2 } });
  });

  it('does not move past either end of a playlist', () => {
    const start = playAll([10, 20]);
    expect(move(start, -1)).toBe(start);
    expect(move(move(start, 1), 1).queue?.at).toBe(1);
  });

  it('sets a playlist aside to try one song, and comes back to the same song and time', () => {
    const trying = tryOne(move(playAll([10, 20, 30]), 1), 99, 42);
    expect(trying).toMatchObject({ song: 99, queue: null, aside: { at: 1, time: 42 } });
    // Trying a second song keeps the first place that was set aside.
    const again = tryOne(trying, 77, 5);
    expect(again.aside).toMatchObject({ at: 1, time: 42 });
    const back = goBack(again);
    expect(back.time).toBe(42);
    expect(back.listening).toMatchObject({
      song: 20,
      playing: true,
      queue: { at: 1 },
      aside: null,
    });
  });

  it('rests after a song that was only being tried', () => {
    expect(ended(tryOne(silent, 5))).toMatchObject({ song: 5, playing: false });
  });

  it('follows the playing song through an edit, and takes up its replacement if it was swapped out', () => {
    const playing = move(playAll([10, 20, 30]), 1);
    const reordered = follow(playing, [20, 10, 30]);
    expect(reordered).toMatchObject({
      song: 20,
      playing: true,
      queue: { songs: [20, 10, 30], at: 0 },
    });
    // The song that was playing has been replaced: the one now in its place plays, so the player
    // never holds a song the playlist no longer has.
    const replaced = follow(playing, [10, 55, 30]);
    expect(replaced).toMatchObject({
      song: 55,
      playing: true,
      queue: { songs: [10, 55, 30], at: 1 },
    });
  });
});
