import { describe, expect, it } from 'vitest';
// The published data itself, read as text so the tests check what a visitor is served.
import sceneText from '../../public/data/scene.json?raw';
import stonesText from '../../public/data/stones.json?raw';
import type { SceneData } from '../types';
import { lessonSongs, nearestSong, scoreOf, type Quality, type Stone } from './library';

const scene = JSON.parse(sceneText) as SceneData;
const cut = JSON.parse(stonesText) as { scene_revision: string; block: [number, number]; stones: Stone[] };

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
      for (const other of stone.beyond) if (other >= 0) expect(cut.stones[other].beyond).toContain(index);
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
