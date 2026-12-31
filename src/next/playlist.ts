/**
 * Making a playlist. The choosing is done by the first explorer's rules, used as they are:
 * the songs are picked together along a shape so the whole set sits as close to it as it can,
 * and no song is used twice. This file only asks those rules the new explorer's questions.
 */
import { postJSON, readJSON } from '../api';
import { moodStarts, planJourney, presetWaypoints, type PresetId } from '../journeyDesign';
import { journeyTarget } from '../journeys';
import { moveEntry, type Playlist as Saved } from '../playlists';
import { rankReplacements } from '../stage/stageView';
import { interpolateTargets, regenerateUnlocked, rtpDistance } from '../trajectoryDesign';
import type { RTP } from '../types';
import { depthOf, type Library } from './library';

export type Draft = {
  name: string;
  /** The moods it starts and ends in. */
  start: string;
  end: string;
  /** The shape it follows through the block. */
  waypoints: RTP[];
  /** Its songs in order, each by its place in the song list. */
  songs: number[];
  /** A lasting name for each place, so a saved playlist stays itself through edits. */
  entries: string[];
  /** The places the visitor has pinned, which stay when different songs are asked for. */
  pinned: boolean[];
  /** Set once it has been saved in this browser. */
  saved: { id: string; revision: number } | null;
  /** The ready shape it was made along, when it was made here. */
  shape: Shape | null;
  /** True once the visitor has named it. A name of theirs is never changed for them. */
  titled: boolean;
};

/** How a playlist moves: to another mood, or one of the first explorer's ready shapes from where it starts. */
export type Shape = 'between' | 'build' | 'rise-settle' | 'wind-down' | 'drift';
export const SHAPES: { key: Shape; name: string; says: string }[] = [
  {
    key: 'between',
    name: 'To another mood',
    says: 'It goes from where it starts to the mood you choose below.',
  },
  { key: 'build', name: 'Build', says: 'Rhythm and Texture rise from the first song to the last.' },
  {
    key: 'rise-settle',
    name: 'Rise and settle',
    says: 'Rhythm and Texture rise to the middle, then come back down.',
  },
  {
    key: 'wind-down',
    name: 'Wind down',
    says: 'Rhythm and Texture fall from the first song to the last.',
  },
  { key: 'drift', name: 'Drift', says: 'It stays close to where it starts.' },
];
export const LENGTHS = [5, 7, 9];

/** A mood's name as it is written everywhere else, from its id. */
const moodName = (id: string) => id.charAt(0).toUpperCase() + id.slice(1);
const ENDINGS: Record<Exclude<Shape, 'between'>, string> = {
  build: 'building',
  'rise-settle': 'rising and settling',
  'wind-down': 'winding down',
  drift: 'drifting',
};
/**
 * The name a playlist is given when it is made. It uses the moods' own names, the ones the
 * visitor has already met, and it can be changed to anything.
 */
export function titleOf(start: string, end: string, shape: Shape = 'between') {
  if (shape !== 'between') return `${moodName(start)}, ${ENDINGS[shape]}`;
  return start === end ? `All ${moodName(start)}` : `${moodName(start)} to ${moodName(end)}`;
}

/**
 * A playlist with its name and its two ends brought up to date with its songs. The name says
 * where the playlist really starts and ends, so it is worked out again whenever the songs
 * change. A name the visitor gave it is left alone.
 */
function named(library: Library, draft: Draft): Draft {
  const start = library.songs[draft.songs[0]].mood.id;
  const end = library.songs[draft.songs[draft.songs.length - 1]].mood.id;
  return {
    ...draft,
    start,
    end,
    name: draft.titled ? draft.name : titleOf(start, end, draft.shape ?? 'between'),
  };
}

const places = new WeakMap<Library, Map<string, number>>();
function placeOf(library: Library) {
  let known = places.get(library);
  if (!known) {
    known = new Map(library.songs.map((song, index) => [song.recording_id, index]));
    places.set(library, known);
  }
  return known;
}

/** The moods a playlist can start or end in: those with enough songs to begin from. */
export const startsOf = (library: Library) =>
  moodStarts(library.songs, library.scene.categories ?? []);

/**
 * The song to stand at one end of a playlist: of the songs in that mood nearest the end of the
 * shape, the one that sits deepest in the mood. An end should sound like the mood that was asked
 * for, and a song at the mood's edge may not.
 */
function clearest(library: Library, mood: string, near: RTP): string | null {
  const close = library.songs
    .filter((song) => song.mood.id === mood && song.playback_status === 'available')
    .sort((a, b) => rtpDistance(a.raw_rtp, near) - rtpDistance(b.raw_rtp, near))
    .slice(0, 8);
  close.sort((a, b) => (depthOf(b) ?? 0) - (depthOf(a) ?? 0));
  return close[0]?.recording_id ?? null;
}

/** What was asked for. `from` is a song to begin with, when the playlist starts from one song and not from a mood. */
export type Asked = { start: string; end: string; shape: Shape; length: number; from?: number };

/** A playlist as asked for. Null when the library cannot fill it. */
export function makePlaylist(library: Library, asked: Asked): Draft | null {
  const moods = startsOf(library);
  const opening = asked.from === undefined ? null : library.songs[asked.from];
  const from = opening?.raw_rtp ?? moods.find((mood) => mood.id === asked.start)?.center;
  const to = moods.find((mood) => mood.id === asked.end)?.center;
  if (!from || (asked.shape === 'between' && !to)) return null;
  const between = asked.shape === 'between' && asked.start !== asked.end;
  const preset: PresetId =
    asked.shape === 'between' ? (between ? 'between' : 'drift') : asked.shape;
  const waypoints = presetWaypoints(preset, from, between ? (to ?? null) : null);
  const first = opening?.recording_id ?? clearest(library, asked.start, waypoints[0]);
  const last = between ? clearest(library, asked.end, waypoints[waypoints.length - 1]) : null;
  const made = planJourney(library.songs, {
    waypoints,
    length: asked.length,
    firstId: first,
    lastId: last === first ? null : last,
  });
  const place = placeOf(library);
  const songs = made.recordings.map((record) => place.get(record.recording_id) ?? -1);
  if (songs.length < 3 || songs.includes(-1) || new Set(songs).size !== songs.length) return null;
  return named(library, {
    name: '',
    start: asked.start,
    end: asked.end,
    waypoints: made.waypoints,
    songs,
    entries: songs.map(() => crypto.randomUUID()),
    pinned: songs.map(() => false),
    saved: null,
    shape: asked.shape,
    titled: false,
  });
}

/** Different songs near the same points, for every place that is not pinned. */
export function tryDifferent(library: Library, draft: Draft): Draft {
  const current = draft.songs.map((song) => library.songs[song]);
  const { recordings } = regenerateUnlocked(library.songs, draft.waypoints, current, draft.pinned);
  if (!recordings) return draft;
  const place = placeOf(library);
  const songs = recordings.map((record, at) =>
    record ? (place.get(record.recording_id) ?? draft.songs[at]) : draft.songs[at],
  );
  return named(library, {
    ...draft,
    songs,
    entries: draft.entries.map((entry, at) =>
      songs[at] === draft.songs[at] ? entry : crypto.randomUUID(),
    ),
  });
}

/** The next nearest song for one place that is not already in the playlist. */
export function swapOne(library: Library, draft: Draft, at: number): Draft {
  const target = interpolateTargets(draft.waypoints, draft.songs.length)[at];
  const place = placeOf(library);
  const next = rankReplacements(library.songs, library.songs[draft.songs[at]].recording_id, target)
    .map((item) => place.get(item.record.recording_id) ?? -1)
    .find((song) => song >= 0 && !draft.songs.includes(song));
  if (next === undefined) return draft;
  return named(library, {
    ...draft,
    songs: draft.songs.map((song, i) => (i === at ? next : song)),
    entries: draft.entries.map((entry, i) => (i === at ? crypto.randomUUID() : entry)),
  });
}

/** Moves one song to another place in the order. Its pin goes with it. */
export function reorder(library: Library, draft: Draft, from: number, to: number): Draft {
  if (to < 0 || to >= draft.songs.length || from === to) return draft;
  // The first explorer's own reordering works on a list of entries, so each place is handed to it whole.
  const rows = draft.entries.map((entry_id, at) => ({
    entry_id,
    recording_id: String(draft.songs[at]),
    title: draft.pinned[at] ? 'pinned' : '',
  }));
  const moved = moveEntry(rows, from, to);
  return named(library, {
    ...draft,
    entries: moved.map((row) => row.entry_id),
    songs: moved.map((row) => Number(row.recording_id)),
    pinned: moved.map((row) => row.title === 'pinned'),
  });
}

/** Saves the playlist in this browser, in the same store the first explorer uses. */
export async function save(library: Library, draft: Draft): Promise<Draft> {
  const saved = await postJSON<Saved>(draft.saved ? `playlists/${draft.saved.id}` : 'playlists', {
    name: draft.name,
    revision: draft.saved?.revision ?? 0,
    entries: draft.entries.map((entry_id, at) => ({
      entry_id,
      recording_id: library.songs[draft.songs[at]].recording_id,
    })),
    target: { ...journeyTarget(draft.waypoints, draft.songs.length), recipe: null },
  });
  return { ...draft, saved: { id: saved.id!, revision: saved.revision } };
}

export const savedPlaylists = async () =>
  (await readJSON<{ playlists: Saved[] }>('playlists')).playlists;

/** Opens a saved playlist, whichever explorer it was made in. Songs no longer in the library are left out. */
export function open(library: Library, saved: Saved): Draft | null {
  const place = placeOf(library);
  const found = saved.entries
    .map((entry) => ({ entry: entry.entry_id, song: place.get(entry.recording_id) ?? -1 }))
    .filter((item) => item.song >= 0);
  if (found.length < 2 || !saved.id) return null;
  const first = library.songs[found[0].song];
  const last = library.songs[found[found.length - 1].song];
  return {
    name: saved.name,
    start: first.mood.id,
    end: last.mood.id,
    waypoints: saved.target?.waypoints ?? [first.raw_rtp, last.raw_rtp],
    songs: found.map((item) => item.song),
    entries: found.map((item) => item.entry),
    pinned: found.map(() => false),
    saved: { id: saved.id, revision: saved.revision },
    // A saved playlist keeps the name it was saved under, whoever chose it.
    shape: null,
    titled: true,
  };
}
