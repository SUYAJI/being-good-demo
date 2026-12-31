import type { CSSProperties } from 'react';
import { bootstrap } from '../api';
import { dataURL, loadData } from '../staticBackend';
import type { Recording, SceneData } from '../types';

/** One recording's stone: its corners as x, y, z triples, and faces that point to them. */
export type Stone = {
  corners: number[];
  faces: number[][];
  /** For each face, where in the song list its neighbour is, or -1 on the outside of the block. */
  beyond: number[];
};
export type Quality = 'R' | 'T' | 'P';
export type Place = [number, number, number];
export type Library = {
  /** The published library as the first explorer reads it. Its playlist rules take this. */
  scene: SceneData;
  songs: Recording[];
  stones: Stone[];
  /** The middle of each stone, measured from the centre of the block: Rhythm, Pitch, Texture. */
  middles: Place[];
  /** The mood the published mood map gives a place in the block. */
  moodAt: (r: number, t: number, p: number) => string;
};

type StonesFile = { schema_id: string; scene_revision: string; stones: Stone[] };
type MoodCells = { ticks: [number, number, number]; mood_id: string }[];

/** The centre of the block on every axis. Scores run from 1 to 5. */
export const BLOCK_CENTRE = 3;

async function loadStones(): Promise<StonesFile> {
  const response = await fetch(dataURL('stones.json'));
  if (!response.ok) throw new Error('The stones could not be loaded.');
  return response.json() as Promise<StonesFile>;
}

function middleOf(stone: Stone): Place {
  const count = stone.corners.length / 3;
  const middle: Place = [0, 0, 0];
  for (let i = 0; i < stone.corners.length; i += 1) middle[i % 3] += stone.corners[i] / count;
  return [middle[0] - BLOCK_CENTRE, middle[1] - BLOCK_CENTRE, middle[2] - BLOCK_CENTRE];
}

/** Puts a library together from its published parts. */
export function assemble(
  scene: SceneData,
  stones: Stone[],
  slices: Record<string, MoodCells>,
): Library {
  const moods = new Map<string, string>();
  for (const cells of Object.values(slices))
    for (const cell of cells) moods.set(cell.ticks.join(), cell.mood_id);
  const tick = (score: number) => Math.min(10, Math.max(2, Math.round(score * 2)));
  return {
    scene,
    songs: scene.records,
    stones,
    middles: stones.map(middleOf),
    moodAt: (r, t, p) => moods.get([tick(r), tick(t), tick(p)].join()) ?? 'peaceful',
  };
}

/** The songs and the mood map come through the first explorer's own loader, so each is fetched once. */
export async function loadLibrary(): Promise<Library> {
  const [scene, cut, { atlas }] = await Promise.all([bootstrap(), loadStones(), loadData()]);
  if (cut.scene_revision !== scene.revision || cut.stones.length !== scene.records.length)
    throw new Error('The stones were cut from a different library. Run the stones script again.');
  return assemble(scene, cut.stones, atlas.slices);
}

export const nameOf = (song: Recording) => song.song ?? song.title;
export const artistOf = (song: Recording) => song.credit?.artist ?? '';
export const scoreOf = (song: Recording, quality: Quality) => song.raw_rtp[quality];
const unit = (score: number) => Math.min(1, Math.max(0, (score - 1) / 4));
export const along = (song: Recording, quality: Quality) => unit(scoreOf(song, quality));

/** A song's name set in its own scores: wide when it is still, narrow when it drives, light when sparse, heavy when dense. */
export const voiceOf = (song: Recording): CSSProperties => ({
  fontStretch: `${Math.round(125 - 63 * unit(song.raw_rtp.R))}%`,
  fontWeight: Math.round(220 + 680 * unit(song.raw_rtp.T)),
});

export const QUALITIES: {
  key: Quality;
  name: string;
  ask: string;
  /** The first explorer's own words for what the quality is, and what it is not. */
  note: string;
  /** What to listen for when two songs are heard against each other. */
  listen: string;
  /** What the song names show about this quality, when their type shows it at all. */
  type: string;
  ends: [string, string];
  says: [string, string, string, string];
}[] = [
  {
    key: 'R',
    name: 'Rhythm',
    ask: 'How it moves.',
    note: 'Driving or still, regular or loose. It is not simply tempo.',
    listen: 'Listen for the pulse.',
    type: 'Each name is set by its own song: wide when it is still, narrow when it drives.',
    ends: ['Still', 'Driving'],
    says: [
      'Still. It hardly moves.',
      'Unhurried. It walks.',
      'Moving. A steady push.',
      'Driving. It will not let up.',
    ],
  },
  {
    key: 'T',
    name: 'Texture',
    ask: 'How full it sounds.',
    note: 'Sparse and airy at one end, dense and layered at the other.',
    listen: 'Listen for how much is going on at once.',
    type: 'Each name is set by its own song: light when it is sparse, heavy when it is dense.',
    ends: ['Sparse', 'Dense'],
    says: [
      'Sparse. You can hear the room.',
      'Open. A few parts, with air.',
      'Full. Most of the space is taken.',
      'Dense. Wall to wall.',
    ],
  },
  {
    key: 'P',
    name: 'Pitch',
    ask: 'Where it sits.',
    note: 'Low and dark through bright and high. It is not the musical key.',
    listen: 'Listen for how high the sound sits.',
    type: '',
    ends: ['Low', 'High'],
    says: [
      'Low. It sits in the chest.',
      'Middle. About where a voice speaks.',
      'High. Up where it is bright.',
      'Very high. Right at the top.',
    ],
  },
];
export const qualityOf = (key: Quality) => QUALITIES.find((q) => q.key === key)!;
/** The plain sentence for a score on one quality. */
export const saysOf = (key: Quality, score: number) =>
  qualityOf(key).says[score < 2 ? 0 : score < 3 ? 1 : score < 4 ? 2 : 3];

const isPlain = (song: Recording) => /^[A-Za-z' ]{1,16}$/.test(nameOf(song));

/**
 * Five songs for a lesson: they spread across one quality while the other two stay within
 * half a point, so the difference you hear is that quality. Returned from low to high.
 */
export function lessonSongs(songs: Recording[], quality: Quality): number[] {
  const others = (['R', 'T', 'P'] as Quality[]).filter((key) => key !== quality);
  const pool = songs.map((song, index) => ({ song, index })).filter(({ song }) => isPlain(song));
  const targets = [1.4, 2.2, 3.0, 3.8, 4.6];
  let best: { score: number; picks: number[] } | null = null;
  for (const centre of pool) {
    const near = pool.filter(({ song }) =>
      others.every((key) => Math.abs(scoreOf(song, key) - scoreOf(centre.song, key)) <= 0.45),
    );
    const picks: typeof near = [];
    for (const target of targets) {
      const candidate = near
        .filter((item) => !picks.includes(item))
        .sort(
          (a, b) =>
            Math.abs(scoreOf(a.song, quality) - target) -
            Math.abs(scoreOf(b.song, quality) - target),
        )[0];
      if (candidate) picks.push(candidate);
    }
    if (picks.length < 5) continue;
    const values = picks.map(({ song }) => scoreOf(song, quality)).sort((a, b) => a - b);
    const smallestGap = Math.min(...values.slice(1).map((value, i) => value - values[i]));
    const score = values[4] - values[0] + smallestGap * 2;
    if (!best || score > best.score)
      best = {
        score,
        picks: picks
          .sort((a, b) => scoreOf(a.song, quality) - scoreOf(b.song, quality))
          .map((item) => item.index),
      };
  }
  return best?.picks ?? [];
}

/** The song nearest a place on the pad. The pad is flat, so Pitch counts for less than the other two. */
export function nearestSong(songs: Recording[], r: number, t: number, p: number): number {
  let nearest = 0;
  let least = Infinity;
  songs.forEach((song, index) => {
    const distance =
      (song.raw_rtp.R - r) ** 2 + (song.raw_rtp.T - t) ** 2 + 0.35 * (song.raw_rtp.P - p) ** 2;
    if (distance < least) {
      least = distance;
      nearest = index;
    }
  });
  return nearest;
}

/** What a stone is, in plain counts from the cut itself. */
export function stoneFacts(library: Library, index: number) {
  const stone = library.stones[index];
  const touching = stone.beyond.filter((other) => other >= 0);
  const own = library.songs[index].mood.id;
  const otherMoods = new Set(
    touching.map((other) => library.songs[other].mood.id).filter((mood) => mood !== own),
  );
  return { faces: stone.faces.length, touching: touching.length, otherMoods: otherMoods.size };
}

/** The songs whose stones share a face with this one. */
export const touching = (library: Library, index: number) =>
  library.stones[index].beyond.filter((other) => other >= 0);

/** How close two scores must be to count as the same on one quality. */
const SAME = 0.12;
/** Songs that match this one closely on one quality, whatever the other two do. Nearest first. */
export function sharing(library: Library, index: number, quality: Quality): number[] {
  const score = scoreOf(library.songs[index], quality);
  return library.songs
    .map((song, other) => ({ other, apart: Math.abs(scoreOf(song, quality) - score) }))
    .filter(({ other, apart }) => other !== index && apart <= SAME)
    .sort((a, b) => a.apart - b.apart)
    .map(({ other }) => other);
}

/** What changes from one song to the next, in the three names the lessons teach. */
export function changed(before: Recording, song: Recording) {
  const say = (quality: Quality, more: string, less: string) => {
    const step = scoreOf(song, quality) - scoreOf(before, quality);
    return `${Math.abs(step) < 0.2 ? 'same' : step > 0 ? more : less} ${qualityOf(quality).name.toLowerCase()}`;
  };
  const line = `${say('R', 'more', 'less')} · ${say('T', 'fuller', 'sparser')} · ${say('P', 'higher', 'lower')}`;
  return line[0].toUpperCase() + line.slice(1);
}

/** How deep a song sits in its mood, from 1 at the very edge to 10 at the heart of it. */
export const depthOf = (song: Recording) => song.mood.intensity;
export const depthSays = (depth: number) =>
  depth < 3 ? 'At the edge of' : depth < 6 ? 'Well inside' : 'Deep in';

const apart = (a: Recording, b: Recording) =>
  Math.hypot(a.raw_rtp.R - b.raw_rtp.R, a.raw_rtp.T - b.raw_rtp.T, a.raw_rtp.P - b.raw_rtp.P);

/**
 * The stones a vein passes through on its way from one song to another: at each stone it steps
 * to the touching stone nearest the song it is heading for. The two ends are not included.
 */
export function between(library: Library, from: number, to: number): number[] {
  const passed: number[] = [];
  let at = from;
  while (at !== to && passed.length < library.songs.length) {
    let next = at;
    let least = apart(library.songs[at], library.songs[to]);
    for (const other of touching(library, at)) {
      const distance = apart(library.songs[other], library.songs[to]);
      if (distance < least) {
        least = distance;
        next = other;
      }
    }
    if (next === at || next === to) break;
    passed.push(next);
    at = next;
  }
  return passed;
}

/**
 * The smallest change to one score that would give a song a different mood, read off the mood
 * map: which quality, which way, how many half points, and the mood it would become. It answers
 * "why this mood and not the next one". Null when no single quality changes the mood.
 */
export function nextMood(library: Library, song: Recording) {
  const half = (score: number) => Math.min(5, Math.max(1, Math.round(score * 2) / 2));
  const at = { R: half(song.raw_rtp.R), T: half(song.raw_rtp.T), P: half(song.raw_rtp.P) };
  let found: { quality: Quality; more: boolean; steps: number; mood: string } | null = null;
  for (const quality of ['R', 'T', 'P'] as Quality[])
    for (const more of [true, false])
      for (let steps = 1; steps <= 8; steps += 1) {
        const moved = { ...at, [quality]: at[quality] + (more ? 0.5 : -0.5) * steps };
        if (moved[quality] < 1 || moved[quality] > 5) break;
        const mood = library.moodAt(moved.R, moved.T, moved.P);
        if (mood === song.mood.id) continue;
        if (!found || steps < found.steps) found = { quality, more, steps, mood };
        break;
      }
  return found;
}

/** What to listen for in the song that comes next: the qualities that change, in plain words. */
export function listenFor(before: Recording, next: Recording) {
  const heard: string[] = [];
  const step = (quality: Quality) => scoreOf(next, quality) - scoreOf(before, quality);
  if (Math.abs(step('R')) >= 0.2) heard.push(step('R') > 0 ? 'more movement' : 'less movement');
  if (Math.abs(step('T')) >= 0.2) heard.push(step('T') > 0 ? 'a fuller sound' : 'a sparser sound');
  if (Math.abs(step('P')) >= 0.2) heard.push(step('P') > 0 ? 'a higher sound' : 'a lower sound');
  if (!heard.length) return 'how little changes';
  return heard.length === 1 ? heard[0] : `${heard.slice(0, -1).join(', ')} and ${heard.at(-1)}`;
}

const NUMBERS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];
/** A small count as a word, the way a sentence says it. Ten and over stay as figures. */
export const spelled = (count: number) => NUMBERS[count] ?? String(count);
