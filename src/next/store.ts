import { create } from 'zustand';
import type { Quality } from './library';
import * as player from './player';
import type { Draft } from './playlist';
import { position } from './sound';

export type Step = 1 | 2 | 3 | 4 | 5 | 6;
/** The ways of looking at the library, and the poster a playlist becomes. */
export type View = 'block' | 'land' | 'shelf' | 'links' | 'poster';

const ENTERED = 'being-good-explorer.entered';
/** Whether this browser has been through the entrance before. */
export function cameBefore() {
  try {
    return localStorage.getItem(ENTERED) === 'yes';
  } catch {
    return false;
  }
}

/** How many earlier versions of a playlist can be gone back to. */
const REMEMBERED = 50;

type State = {
  step: Step;
  /** Whether the visitor chose to hear sound. Nothing plays until they have chosen. */
  sound: boolean;
  /** The song in focus, as its place in the song list. */
  song: number;
  /** What is loaded and whether it is playing. The rules for it are in player.ts. */
  listening: player.Listening;
  /** Seconds into the loaded song to begin from, when coming back to a playlist. */
  from: number;
  /** Said to the visitor when a song could not play. */
  trouble: string | null;
  quality: Quality;
  /** In a lesson: the stone pressed first, which the others are heard against, and the one pressed after it. */
  first: number | null;
  second: number | null;
  view: View;
  /** In the links view, the quality the joined songs share with the song in focus. */
  linkedBy: Quality;
  /** Whether the walk through how a recording becomes a stone is open. */
  making: boolean;
  /** The playlist being made or played, and the versions of it that undo and redo move between. */
  draft: Draft | null;
  past: Draft[];
  future: Draft[];
  enter: (sound: boolean) => void;
  goTo: (step: Step) => void;
  setSound: (sound: boolean) => void;
  choose: (song: number) => void;
  pick: (song: number) => void;
  hear: (song: number) => void;
  togglePlay: () => void;
  setPlaying: (playing: boolean) => void;
  setQuality: (quality: Quality) => void;
  press: (song: number) => void;
  setView: (view: View, linkedBy?: Quality) => void;
  startDraft: (draft: Draft | null) => void;
  editDraft: (draft: Draft) => void;
  undo: () => void;
  redo: () => void;
  playDraft: (at?: number) => void;
  skip: (by: number) => void;
  backToPlaylist: () => void;
  songEnded: () => void;
  songFailed: () => void;
};

export const useExplorer = create<State>((set, get) => ({
  step: 1,
  sound: false,
  song: 0,
  listening: player.silent,
  from: 0,
  trouble: null,
  quality: 'R',
  first: null,
  second: null,
  view: 'block',
  linkedBy: 'R',
  making: false,
  draft: null,
  past: [],
  future: [],
  enter: (sound) => {
    try {
      localStorage.setItem(ENTERED, 'yes');
    } catch {
      // A browser that will not remember simply shows the entrance in full next time.
    }
    set({
      sound,
      step: 2,
      from: 0,
      listening: sound ? player.tryOne(player.silent, get().song) : player.silent,
    });
  },
  // A playlist that is playing carries on through the steps that hold the whole library.
  // Anything else falls quiet when the step changes. Step 6 opens on the poster when there is one.
  goTo: (step) => {
    const { listening, draft } = get();
    set({
      step,
      first: null,
      second: null,
      trouble: null,
      view: step === 6 ? (draft ? 'poster' : 'shelf') : 'block',
      listening: listening.queue && step >= 4 ? listening : player.pause(listening),
    });
  },
  setSound: (sound) => set({ sound }),
  // Moving to another song keeps the music going if it was going.
  choose: (song) => {
    const { listening } = get();
    set({
      song,
      from: 0,
      listening: listening.playing ? player.tryOne(listening, song) : listening,
    });
  },
  // Picking a stone in the library plays it when sound is on, so the library can be browsed by
  // ear. While a playlist is playing, picking only looks: the playlist carries on, and pressing
  // Play on the stone is what sets it aside.
  pick: (song) => {
    const { listening, sound } = get();
    const busy = listening.queue !== null && listening.playing;
    set({
      song,
      from: 0,
      trouble: null,
      listening: sound && !busy ? player.tryOne(listening, song) : listening,
    });
  },
  // Hearing a song again without changing which one is in focus, as when switching between two in a lesson.
  hear: (song) =>
    set({ sound: true, from: 0, trouble: null, listening: player.tryOne(get().listening, song) }),
  togglePlay: () => {
    const { listening, song, sound } = get();
    if (sound && listening.playing && listening.song === song)
      return set({ listening: player.pause(listening) });
    set({
      sound: true,
      trouble: null,
      from: 0,
      listening:
        listening.song === song
          ? player.resume(listening)
          : player.tryOne(listening, song, position()),
    });
  },
  // The playbar's own button: it pauses or carries on whatever is loaded, and playing means sound.
  setPlaying: (playing) => {
    const { listening, sound } = get();
    set({
      sound: playing ? true : sound,
      trouble: null,
      listening: playing ? player.resume(listening) : player.pause(listening),
    });
  },
  setQuality: (quality) =>
    set({ quality, first: null, second: null, listening: player.pause(get().listening) }),
  // The first press picks a stone to compare from. Every press after that is heard against it.
  press: (song) => {
    const { first, sound, listening } = get();
    const heard = sound ? player.tryOne(listening, song) : listening;
    if (first === null || first === song)
      set({ first: song, second: null, from: 0, trouble: null, listening: heard });
    else set({ second: song, from: 0, trouble: null, listening: heard });
  },
  setView: (view, linkedBy) => set({ view, linkedBy: linkedBy ?? get().linkedBy }),
  // A new playlist, or none. What could be undone belongs to the playlist before it and is let go.
  startDraft: (draft) => set({ draft, past: [], future: [], listening: player.silent }),
  // A change to the playlist. It can be undone, and a playlist that is playing follows its song to
  // the new order, or stops if the song has gone.
  editDraft: (draft) => {
    const { draft: before, past, listening } = get();
    set({
      draft,
      past: before ? [...past, before].slice(-REMEMBERED) : past,
      future: [],
      listening: player.follow(listening, draft.songs),
    });
  },
  undo: () => {
    const { draft, past, future, listening } = get();
    const back = past.at(-1);
    if (!draft || !back) return;
    // What was saved stays saved: going back changes the songs, never which kept playlist this is.
    const restored = { ...back, saved: draft.saved };
    set({
      draft: restored,
      past: past.slice(0, -1),
      future: [draft, ...future],
      listening: player.follow(listening, restored.songs),
    });
  },
  redo: () => {
    const { draft, past, future, listening } = get();
    const [next, ...rest] = future;
    if (!draft || !next) return;
    const restored = { ...next, saved: draft.saved };
    set({
      draft: restored,
      past: [...past, draft],
      future: rest,
      listening: player.follow(listening, restored.songs),
    });
  },
  // Stepping to a place in the playlist does not turn sound on by itself. With sound off, the
  // playlist still moves from song to song when asked, in silence.
  playDraft: (at = 0) => {
    const { draft } = get();
    if (draft) set({ trouble: null, from: 0, listening: player.playAll(draft.songs, at) });
  },
  skip: (by) => set({ from: 0, trouble: null, listening: player.move(get().listening, by) }),
  backToPlaylist: () => {
    const { listening, time } = player.goBack(get().listening);
    set({ listening, from: time });
  },
  songEnded: () => set({ from: 0, listening: player.ended(get().listening) }),
  songFailed: () =>
    set({
      trouble: 'That song could not play. Try another.',
      listening: player.pause(get().listening),
    }),
}));
