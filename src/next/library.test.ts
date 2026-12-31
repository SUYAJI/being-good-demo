import { describe, expect, it } from 'vitest';
// The published data itself, read as text so the tests check what a visitor is served.
import atlasText from '../../public/data/atlas.json?raw';
import sceneText from '../../public/data/scene.json?raw';
import stonesText from '../../public/data/stones.json?raw';
import type { SceneData } from '../types';
import {
  apartSays,
  assemble,
  between,
  changed,
  lessonSongs,
  listenFor,
  nameOf,
  nearestSong,
  nextMood,
  type Quality,
  readingOf,
  SAME,
  scoreOf,
  sharing,
  spelled,
  type Stone,
  stoneFacts,
  touching,
} from './library';

const scene = JSON.parse(sceneText) as SceneData;
const cut = JSON.parse(stonesText) as {
  scene_revision: string;
  block: [number, number];
  stones: Stone[];
};

/** The volume of a stone, from its faces and a point inside it. */
function volume(stone: Stone) {
  const corner = (i: number) => stone.corners.slice(i * 3, i * 3 + 3);
  const count = stone.corners.length / 3;
  const middle = [0, 1, 2].map((axis) =>
    stone.corners.filter((_, i) => i % 3 === axis).reduce((sum, v) => sum + v / count, 0),
  );
  const from = (i: number) => corner(i).map((v, axis) => v - middle[axis]);
  let total = 0;
  for (const face of stone.faces)
    for (let i = 1; i < face.length - 1; i += 1) {
      const [a, b, c] = [from(face[0]), from(face[i]), from(face[i + 1])];
      total +=
        Math.abs(
          a[0] * (b[1] * c[2] - b[2] * c[1]) +
            a[1] * (b[2] * c[0] - b[0] * c[2]) +
            a[2] * (b[0] * c[1] - b[1] * c[0]),
        ) / 6;
    }
  return total;
}

describe('the stones', () => {
  it('were cut from the library that is published', () => {
    expect(cut.scene_revision).toBe(scene.revision);
    expect(cut.stones).toHaveLength(scene.records.length);
  });

  it('fill the block with no gaps', () => {
    const whole = (cut.block[1] - cut.block[0]) ** 3;
    const filled = cut.stones.reduce((sum, stone) => sum + volume(stone), 0);
    expect(Math.abs(filled - whole)).toBeLessThan(0.05);
  });

  it('agree about who touches whom', () => {
    cut.stones.forEach((stone, index) => {
      for (const other of stone.beyond)
        if (other >= 0) expect(cut.stones[other].beyond).toContain(index);
    });
  });
});

describe('a lesson', () => {
  it.each(['R', 'T', 'P'] as Quality[])('finds five songs that differ mostly on %s', (quality) => {
    const five = lessonSongs(scene.records, quality).map((index) => scene.records[index]);
    expect(five).toHaveLength(5);
    const values = five.map((song) => scoreOf(song, quality));
    expect(values[4] - values[0]).toBeGreaterThan(2.5);
    for (const other of (['R', 'T', 'P'] as Quality[]).filter((key) => key !== quality)) {
      const spread = five.map((song) => scoreOf(song, other));
      expect(Math.max(...spread) - Math.min(...spread)).toBeLessThanOrEqual(0.9 + 1e-9);
    }
  });
});

describe('the pad', () => {
  it('goes to the song at the place asked for', () => {
    const song = scene.records[40];
    expect(nearestSong(scene.records, song.raw_rtp.R, song.raw_rtp.T, song.raw_rtp.P)).toBe(40);
  });
});

describe('the library', () => {
  const library = assemble(scene, cut.stones, JSON.parse(atlasText).slices);

  it("reads every song's mood from its place, the same as the published mood", () => {
    for (const song of library.songs)
      expect(library.moodAt(song.raw_rtp.R, song.raw_rtp.T, song.raw_rtp.P)).toBe(song.mood.id);
  });

  it('finds the songs that share one quality, nearest first, without the song itself', () => {
    const same = sharing(library, 0, 'R');
    expect(same).not.toContain(0);
    const gaps = same.map((other) =>
      Math.abs(scoreOf(library.songs[other], 'R') - scoreOf(library.songs[0], 'R')),
    );
    expect(Math.max(...gaps)).toBeLessThanOrEqual(SAME);
    expect([...gaps].sort((a, b) => a - b)).toEqual(gaps);
  });

  it('says what changes from one song to the next, in the three names the lessons teach', () => {
    const [a, b] = library.songs;
    expect(changed(a, a)).toBe('Same rhythm · same texture · same pitch');
    expect(changed(a, b)).toMatch(
      /^(More|Less|Same) rhythm · (fuller|sparser|same) texture · (higher|lower|same) pitch$/,
    );
  });

  it('finds the smallest change that would give a song another mood', () => {
    for (const song of library.songs.slice(0, 60)) {
      const next = nextMood(library, song);
      if (!next) continue;
      expect(next.mood).not.toBe(song.mood.id);
      const half = (score: number) => Math.min(5, Math.max(1, Math.round(score * 2) / 2));
      const moved = { R: half(song.raw_rtp.R), T: half(song.raw_rtp.T), P: half(song.raw_rtp.P) };
      moved[next.quality] += (next.more ? 0.5 : -0.5) * next.steps;
      expect(library.moodAt(moved.R, moved.T, moved.P)).toBe(next.mood);
    }
  });

  it('says a small count as a word and leaves a large one as figures', () => {
    expect([0, 1, 4, 9, 10, 26].map(spelled)).toEqual(['no', 'one', 'four', 'nine', '10', '26']);
  });

  it('says what to listen for in the song that comes next', () => {
    const [a] = library.songs;
    expect(listenFor(a, a)).toBeNull();
    const livelier = { ...a, raw_rtp: { R: a.raw_rtp.R + 1, T: a.raw_rtp.T + 1, P: a.raw_rtp.P } };
    expect(listenFor(a, livelier)).toBe('more movement and a fuller sound');
  });

  it('reads a score off its own scale and no further', () => {
    expect(readingOf('R', 1.2)).toBe('Still');
    expect(readingOf('R', 2.2)).toBe('Fairly still');
    expect(readingOf('T', 3.0)).toBe('Between sparse and dense');
    expect(readingOf('P', 3.9)).toBe('Fairly high');
    expect(readingOf('P', 4.8)).toBe('High');
  });

  it('never writes a distance just past the limit as the limit', () => {
    // The published case: these two differ in Pitch by 0.154548, which is not a match, and which
    // two decimal places would show as 0.15, the very limit a match has to be within.
    const find = (name: string) => library.songs.findIndex((song) => nameOf(song) === name);
    const reference = find('Artificial Gravity (Gravity Mix)');
    const selected = find('Ancient Sounds');
    const apart = Math.abs(
      scoreOf(library.songs[selected], 'P') - scoreOf(library.songs[reference], 'P'),
    );
    expect(apart).toBeCloseTo(0.154548, 6);
    expect(sharing(library, reference, 'P')).not.toContain(selected);
    expect(sharing(library, reference, 'R')).toContain(selected);
    expect(apartSays(apart)).toBe('0.155');
    // Closer to the limit than three places can show, it takes as many places as it needs.
    expect(apartSays(0.15004)).toBe('0.15004');
    expect(apartSays(0.1504)).toBe('0.1504');
    // Closer than any figure here can show, it says which side it is on in words.
    expect(apartSays(0.15000004)).toBe('just over 0.15');
    // Within the limit, a distance that would round up past it is not written as past it.
    expect(apartSays(0.1496)).toBe('0.15');
    expect(apartSays(0.15)).toBe('0.15');
    expect(apartSays(0.2)).toBe('0.20');
    expect(apartSays(0.03)).toBe('0.03');
  });

  it('counts a stone\u2019s neighbours and how many are in another mood', () => {
    const index = library.songs.findIndex((song) => nameOf(song) === 'Surprise Me');
    expect(stoneFacts(library, index)).toEqual({ touching: 17, elsewhere: 4, otherMoods: 2 });
  });

  it('runs a vein between any two songs through stones that touch', () => {
    const far = library.songs.length - 1;
    for (const [from, to] of [
      [0, far],
      [17, 230],
      [300, 5],
    ]) {
      const chain = [from, ...between(library, from, to), to];
      expect(new Set(chain).size).toBe(chain.length);
      chain.slice(1).forEach((stone, i) => expect(touching(library, chain[i])).toContain(stone));
    }
  });
});
