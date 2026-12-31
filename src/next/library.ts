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
  /** The question the score answers. It heads the score's lesson. */
  ask: string;
  /** What the score describes, with what it is not where that is often assumed. */
  means: string;
  /** What the song names show about this score, when their type shows it at all. */
  type: string;
  /** The two ends of the scale, at 1 and at 5. */
  ends: [string, string];
  /** Which of the engine's published observations about a song are shown beside this score. */
  measured: string[];
}[] = [
  {
    key: 'R',
    name: 'Rhythm',
    ask: 'How it moves.',
    means:
      'Rhythm is how a song moves: driving or still, regular or loose. It is not the same as tempo.',
    type: 'Their names are set wider for a stiller song and narrower for a more driving one.',
    ends: ['Still', 'Driving'],
    measured: ['Pace', 'Note starts'],
  },
  {
    key: 'T',
    name: 'Texture',
    ask: 'How full it sounds.',
    means: 'Texture is how full a song sounds, from sparse and airy to dense and layered.',
    type: 'Their names are set lighter for a sparser song and heavier for a denser one.',
    ends: ['Sparse', 'Dense'],
    measured: ['Fullness', 'Loudness'],
  },
  {
    key: 'P',
    name: 'Pitch',
    ask: 'How high it sits.',
    means:
      'Pitch is how high or low a song sits, and how bright or dark it sounds. It is not the musical key.',
    type: '',
    ends: ['Low', 'High'],
    measured: ['Notes sit', 'Brightness'],
  },
];
export const qualityOf = (key: Quality) => QUALITIES.find((q) => q.key === key)!;

/**
 * Where a score falls on its scale, in the scale's own two words. This reads the number and
 * nothing more: it makes no claim about what the song sounds like beyond the score itself.
 */
export function readingOf(key: Quality, score: number) {
  const [low, high] = qualityOf(key).ends;
  if (score < 1.8) return low;
  if (score < 2.6) return `Fairly ${low.toLowerCase()}`;
  if (score < 3.4) return `Between ${low.toLowerCase()} and ${high.toLowerCase()}`;
  if (score < 4.2) return `Fairly ${high.toLowerCase()}`;
  return high;
}

/** What the engine published about a song that is shown beside one score, as "name: value" pairs. */
export const measuredFor = (song: Recording, key: Quality) =>
  (song.heard ?? []).filter((row) => qualityOf(key).measured.includes(row.name));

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

/** A stone's neighbours, counted: how many stones it touches, and how many of those are in another mood. */
export function stoneFacts(library: Library, index: number) {
  const beside = library.stones[index].beyond.filter((other) => other >= 0);
  const own = library.songs[index].mood.id;
  const elsewhere = beside.filter((other) => library.songs[other].mood.id !== own);
  return {
    touching: beside.length,
    elsewhere: elsewhere.length,
    otherMoods: new Set(elsewhere.map((other) => library.songs[other].mood.id)).size,
  };
}

/** The songs whose stones share a face with this one. */
export const touching = (library: Library, index: number) =>
  library.stones[index].beyond.filter((other) => other >= 0);

/**
 * How close two scores must be to count as the same. One measure, used everywhere the explorer
 * says "the same": in the songs that match on a score, and in what changes between two songs.
 */
export const SAME = 0.15;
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
    return `${Math.abs(step) <= SAME ? 'same' : step > 0 ? more : less} ${qualityOf(quality).name.toLowerCase()}`;
  };
  const line = `${say('R', 'more', 'less')} · ${say('T', 'fuller', 'sparser')} · ${say('P', 'higher', 'lower')}`;
  return line[0].toUpperCase() + line.slice(1);
}

/** How deep a song sits in its mood, from 1 at the very edge to 10 at the heart of it. */
export const depthOf = (song: Recording) => song.mood.intensity;
export const depthSays = (depth: number) =>
  depth < 3 ? 'Near the edge of' : depth < 6 ? 'Well inside' : 'Deep inside';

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

/**
 * What to listen for in the song that comes next: the scores that change, in plain words. Null
 * when all three stay the same.
 */
export function listenFor(before: Recording, next: Recording) {
  const heard: string[] = [];
  const step = (quality: Quality) => scoreOf(next, quality) - scoreOf(before, quality);
  if (Math.abs(step('R')) > SAME) heard.push(step('R') > 0 ? 'more movement' : 'less movement');
  if (Math.abs(step('T')) > SAME) heard.push(step('T') > 0 ? 'a fuller sound' : 'a sparser sound');
  if (Math.abs(step('P')) > SAME) heard.push(step('P') > 0 ? 'a higher sound' : 'a lower sound');
  return heard.length ? listed(heard) : null;
}

/** Several things as one phrase: "a", "a and b", "a, b and c". */
export const listed = (things: string[]) =>
  things.length < 2 ? (things[0] ?? '') : `${things.slice(0, -1).join(', ')} and ${things.at(-1)}`;

/**
 * How one song differs from another, from their scores and moods alone: which scores they
 * share, which way the others differ and by how much, and whether the mood is the same.
 */
export function compared(song: Recording, other: Recording) {
  const same: string[] = [];
  const differs: string[] = [];
  for (const quality of QUALITIES) {
    const step = scoreOf(song, quality.key) - scoreOf(other, quality.key);
    if (Math.abs(step) <= SAME) {
      same.push(quality.name);
      continue;
    }
    const size = Math.abs(step) < 0.6 ? 'a little ' : Math.abs(step) < 1.3 ? '' : 'much ';
    const way = quality.key === 'P' ? (step > 0 ? 'higher' : 'lower') : step > 0 ? 'more' : 'less';
    differs.push(`${size}${way} ${quality.name}`);
  }
  const moods =
    song.mood.id === other.mood.id
      ? `Both are ${song.mood.label}.`
      : `It is ${song.mood.label}, and ${nameOf(other)} is ${other.mood.label}.`;
  if (!differs.length)
    return `${nameOf(song)} and ${nameOf(other)} have almost the same three scores. ${moods}`;
  const shares = same.length ? `the same ${listed(same)} as ${nameOf(other)}, with ` : '';
  const than = same.length ? '' : ` than ${nameOf(other)}`;
  return `${nameOf(song)} has ${shares}${listed(differs)}${than}. ${moods}`;
}

const NUMBERS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];
/** A small count as a word, the way a sentence says it. Ten and over stay as figures. */
export const spelled = (count: number) => NUMBERS[count] ?? String(count);
