import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useState, type CSSProperties } from 'react';
import { audioURL } from '../api';
import { loadOutline } from '../waveform';
import { Credits } from './Credits';
import { loadLibrary, nameOf, type Library } from './library';
import { calm } from './motion';
import { INK, NIGHT, PAPER, mineralOf } from './palette';
import { listenFor, pause, play, startFrom } from './sound';
import { useExplorer, type Step } from './store';
import { Entrance } from './steps/Entrance';
import { Lesson } from './steps/Lesson';
import { LibraryStep } from './steps/Library';
import { OneSong } from './steps/OneSong';
import { PlaylistStep } from './steps/Playlist';

const STEPS = [
  'Entrance',
  'One song',
  'Three lessons',
  'The whole block',
  'A playlist',
  'Explore and keep',
];
/** The song the visitor meets first. */
const FIRST_SONG = 'Surprise Me';

const ON_PAPER = { ground: PAPER, type: INK };
const AT_NIGHT = { ground: NIGHT, type: PAPER };

/** The ground and the type for what is on screen. One song: its mood. The whole library: paper. The land: dark. */
function useGround(library: Library | null) {
  return useExplorer((state) => {
    const paper = ON_PAPER;
    if (!library || state.step === 1) return paper;
    const of = (song: number | null | undefined) =>
      song === null || song === undefined ? paper : mineralOf(library.songs[song].mood.id);
    if (state.step === 2) return of(state.song);
    if (state.step === 3) return of(state.second ?? state.first);
    if (state.step === 5) {
      const queue = state.listening.queue ?? state.listening.aside;
      return state.draft
        ? of(state.draft.songs[Math.min(queue?.at ?? 0, state.draft.songs.length - 1)])
        : paper;
    }
    if (state.view === 'land') return AT_NIGHT;
    return state.view === 'links' ? of(state.song) : paper;
  });
}

export function ExplorerNext() {
  const [library, setLibrary] = useState<Library | null>(null);
  const [failed, setFailed] = useState(false);
  const step = useExplorer((state) => state.step);
  const sound = useExplorer((state) => state.sound);
  const loaded = useExplorer((state) => state.listening.song);
  const playing = useExplorer((state) => state.listening.playing);
  const trying = useExplorer((state) => state.listening.queue === null);
  const from = useExplorer((state) => state.from);
  const trouble = useExplorer((state) => state.trouble);
  const goTo = useExplorer((state) => state.goTo);
  const setSound = useExplorer((state) => state.setSound);
  const colours = useGround(library);

  useEffect(() => {
    loadLibrary().then(
      (opened) => {
        useExplorer.setState({
          song: Math.max(
            0,
            opened.songs.findIndex((item) => nameOf(item) === FIRST_SONG),
          ),
        });
        setLibrary(opened);
      },
      () => setFailed(true),
    );
    const { songEnded, songFailed } = useExplorer.getState();
    listenFor({ ended: songEnded, failed: songFailed });
    return () => listenFor(null);
  }, []);

  // Whatever the steps decide should be heard, this plays it. A song that is being tried, not
  // played as part of a playlist, starts at its measured starting point, past a quiet opening.
  // The first song a visitor meets is the exception: it is heard from its beginning.
  const measured = trying && step !== 2;
  useEffect(() => {
    if (!library || loaded === null || !playing || !sound) return pause();
    const record = library.songs[loaded];
    const url = audioURL(record);
    play(url, from);
    if (!measured) return;
    const asking = new AbortController();
    loadOutline(record.recording_id, asking.signal).then(
      (outline) => outline.suggestion !== null && startFrom(url, outline.suggestion),
      () => undefined,
    );
    return () => asking.abort();
  }, [library, loaded, playing, sound, from, measured]);

  return (
    <div
      className="explorer-next"
      style={{ '--ground': colours.ground, '--type': colours.type } as CSSProperties}
    >
      <header className="chrome">
        <nav aria-label="Steps">
          <ol className="steps">
            {STEPS.map((label, i) => (
              <li key={label}>
                <button
                  disabled={!library}
                  aria-current={step === i + 1 ? 'step' : undefined}
                  title={label}
                  onClick={() => goTo((i + 1) as Step)}
                >
                  <span className="sr-only">
                    Step {i + 1}: {label}
                  </span>
                </button>
              </li>
            ))}
          </ol>
          <span className="where">
            {step} of 6 · {STEPS[step - 1]}
          </span>
        </nav>
        <p className="trouble" role="status">
          {trouble}
        </p>
        <button className="chip" aria-pressed={sound} onClick={() => setSound(!sound)}>
          {sound ? 'Sound on' : 'Sound off'}
        </button>
      </header>
      <AnimatePresence mode="wait">
        <motion.main
          key={library ? step : 'opening'}
          initial={calm() ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={calm() ? undefined : { opacity: 0 }}
          transition={{ duration: 0.3 }}
        >
          {failed ? (
            <p className="notice">
              The library could not be loaded. Check your connection and reload.
            </p>
          ) : !library ? (
            <p className="notice">Opening the library.</p>
          ) : step === 1 ? (
            <Entrance library={library} />
          ) : step === 2 ? (
            <OneSong library={library} />
          ) : step === 3 ? (
            <Lesson library={library} />
          ) : step === 5 ? (
            <PlaylistStep library={library} />
          ) : (
            <LibraryStep library={library} keeping={step === 6} />
          )}
        </motion.main>
      </AnimatePresence>
      <footer className="powered">
        {library && <Credits library={library} />}
        <span>
          powered by{' '}
          <b>
            being good
            <i className="dot" />
          </b>
        </span>
      </footer>
    </div>
  );
}
