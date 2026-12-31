import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { audioURL } from '../api';
import { loadOutline } from '../waveform';
import { Credits, PORTFOLIO } from './Credits';
import { Making } from './Making';
import { Playbar } from './Playbar';
import { useScale } from './screen';
import { typicalStart } from './starts';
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
  'The library',
  'A playlist',
  'Explore and keep',
];
/** The song the visitor meets first. */
const FIRST_SONG = 'Whale Watcher';

const ON_PAPER = { ground: PAPER, type: INK };
const AT_NIGHT = { ground: NIGHT, type: PAPER };

/** The ground and the type for what is on screen. One song: its mood. The whole library: paper. The land: dark. */
function useGround(library: Library | null) {
  return useExplorer((state) => {
    const paper = ON_PAPER;
    if (!library) return paper;
    // As the first stone lifts out of the block, its colour is already filling the screen.
    if (state.step === 1)
      return state.entering ? mineralOf(library.songs[state.song].mood.id) : paper;
    const of = (song: number | null | undefined) =>
      song === null || song === undefined ? paper : mineralOf(library.songs[song].mood.id);
    if (state.step === 2) return of(state.song);
    if (state.step === 3) return of(state.second ?? state.first);
    if (state.step === 5) {
      const queue = state.listening.queue ?? state.listening.aside;
      if (!state.draft) return paper;
      // The walk across the land is the one dark scene, wherever it is shown.
      if (state.listView === 'land') return AT_NIGHT;
      return of(state.draft.songs[Math.min(queue?.at ?? 0, state.draft.songs.length - 1)]);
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
  const from = useExplorer((state) => state.from);
  const trouble = useExplorer((state) => state.trouble);
  const root = useRef<HTMLDivElement>(null);
  useScale(root);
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

  // Whatever the steps decide should be heard, this plays it. A score is for a whole song and an
  // opening is often its least typical part, so every song starts at the first stretch that is
  // typical of it. Coming back to a playlist is the exception: that carries on where it left off.
  useEffect(() => {
    if (!library || loaded === null || !playing || !sound) return pause();
    const record = library.songs[loaded];
    const url = audioURL(record);
    play(url, from);
    if (from > 0) return;
    const asking = new AbortController();
    loadOutline(record.recording_id, asking.signal).then(
      (outline) => startFrom(url, typicalStart(outline, record.duration_seconds)),
      // With no outline to read, the song starts at its beginning. Being given up on is not that.
      () => asking.signal.aborted || startFrom(url, 0),
    );
    return () => asking.abort();
  }, [library, loaded, playing, sound, from]);

  // A new step puts the keyboard and a screen reader at its heading, once it has faded in.
  const arrived = useRef(false);
  useEffect(() => {
    if (!library) return;
    if (!arrived.current) return void (arrived.current = true);
    const timer = setTimeout(
      () => {
        const heading = document.querySelector<HTMLElement>('.explorer-next main h1');
        if (!heading) return;
        heading.tabIndex = -1;
        heading.focus({ preventScroll: true });
      },
      calm() ? 0 : 380,
    );
    return () => clearTimeout(timer);
  }, [library, step]);

  const barred = library !== null && loaded !== null && step > 1;
  return (
    <div
      ref={root}
      className={barred ? 'explorer-next with-bar' : 'explorer-next'}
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
      {library && barred && <Playbar library={library} />}
      {library && <Making library={library} />}
      <footer className="powered">
        {library && <Credits library={library} />}
        <span className="made-by">
          by{' '}
          <a href={PORTFOLIO} target="_blank" rel="noopener">
            Sky Fuzell-Casey
          </a>
        </span>
        <span>
          <span className="powered-by">powered by </span>
          <b>
            being good
            <i className="dot" />
          </b>
        </span>
      </footer>
    </div>
  );
}
