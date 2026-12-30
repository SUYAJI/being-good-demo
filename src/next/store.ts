import { create } from 'zustand';
import type { Quality } from './library';
import * as player from './player';
import type { Draft } from './playlist';

export type Step = 1 | 2 | 3 | 4 | 5 | 6;
/** The four ways of looking at the library. */
export type View = 'block' | 'land' | 'shelf' | 'links';

const ENTERED = 'being-good-explorer.entered';
/** Whether this browser has been through the entrance before. */
export function cameBefore() {
  try {
    return localStorage.getItem(ENTERED) === 'yes';
  } catch {
    return false;
  }
}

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
  /** In a lesson: the stone pressed first, and the one pressed after it. */
  first: number | null;
  second: number | null;
  view: View;
  /** In the links view, the quality the joined songs share with the song in focus. */
  linkedBy: Quality;
  /** The playlist being made or played. */
  draft: Draft | null;
  enter: (sound: boolean) => void;
  goTo: (step: Step) => void;
  setSound: (sound: boolean) => void;
  choose: (song: number) => void;
  pick: (song: number, time?: number) => void;
  togglePlay: () => void;
  setQuality: (quality: Quality) => void;
  press: (song: number) => void;
  setView: (view: View, linkedBy?: Quality) => void;
  setDraft: (draft: Draft | null) => void;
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
  draft: null,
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
  // Anything else falls quiet when the step changes.
  goTo: (step) => {
    const { listening } = get();
    set({
      step,
      first: null,
      second: null,
      trouble: null,
      view: step === 6 ? 'shelf' : 'block',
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
  // Picking a stone in the library plays it when sound is on. A playlist that was playing is set aside.
  pick: (song, time = 0) => {
    const { listening, sound } = get();
    set({
      song,
      from: 0,
      trouble: null,
      listening: sound ? player.tryOne(listening, song, time) : listening,
    });
  },
  togglePlay: () => {
    const { listening, song, sound } = get();
    if (sound && listening.playing && listening.song === song)
      return set({ listening: player.pause(listening) });
    set({
      sound: true,
      trouble: null,
      from: 0,
      listening:
        listening.song === song ? player.resume(listening) : player.tryOne(listening, song),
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
  // An edited playlist that is playing follows its song to the new order, or stops if the song has gone.
  setDraft: (draft) =>
    set({ draft, listening: draft ? player.follow(get().listening, draft.songs) : player.silent }),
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
