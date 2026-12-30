import { create } from 'zustand';
import type { Quality } from './library';

export type Step = 1 | 2 | 3;

type State = {
  step: Step;
  /** Whether the visitor chose to hear sound. Nothing plays until they have chosen. */
  sound: boolean;
  /** The song in focus in step 2, as its place in the song list. */
  song: number;
  /** The song that should be audible now, or null for silence. */
  sounding: number | null;
  quality: Quality;
  /** In a lesson: the stone pressed first, and the one pressed after it. */
  first: number | null;
  second: number | null;
  enter: (sound: boolean) => void;
  goTo: (step: Step) => void;
  setSound: (sound: boolean) => void;
  choose: (song: number) => void;
  togglePlay: () => void;
  setQuality: (quality: Quality) => void;
  press: (song: number) => void;
};

export const useExplorer = create<State>((set, get) => ({
  step: 1,
  sound: false,
  song: 0,
  sounding: null,
  quality: 'R',
  first: null,
  second: null,
  enter: (sound) => set({ sound, step: 2, sounding: sound ? get().song : null }),
  goTo: (step) => set({ step, sounding: null, first: null, second: null }),
  setSound: (sound) => set({ sound, sounding: sound ? get().sounding : null }),
  // Moving to another song keeps the music going if it was going.
  choose: (song) => set({ song, sounding: get().sounding === null ? null : song }),
  togglePlay: () =>
    set({ sound: true, sounding: get().sounding === null ? get().song : null }),
  setQuality: (quality) => set({ quality, first: null, second: null, sounding: null }),
  // The first press picks a stone to compare from. Every press after that is heard against it.
  press: (song) => {
    const { first, sound } = get();
    const sounding = sound ? song : null;
    if (first === null || first === song) set({ first: song, second: null, sounding });
    else set({ second: song, sounding });
  },
}));
