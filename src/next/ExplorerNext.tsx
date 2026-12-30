import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useState, type CSSProperties } from 'react';
import { audioURL } from '../api';
import { loadLibrary, nameOf, type Library } from './library';
import { calm } from './motion';
import { mineralOf } from './palette';
import { play, stop } from './sound';
import { useExplorer, type Step } from './store';
import { Entrance } from './steps/Entrance';
import { Lesson } from './steps/Lesson';
import { OneSong } from './steps/OneSong';

const STEPS = ['Entrance', 'One song', 'Three lessons', 'The whole block', 'A playlist', 'Explore and keep'];
/** How many of the six steps this build has. */
const BUILT = 3;
/** The song the visitor meets first. */
const FIRST_SONG = 'Surprise Me';

export function ExplorerNext() {
  const [library, setLibrary] = useState<Library | null>(null);
  const [failed, setFailed] = useState(false);
  const step = useExplorer((state) => state.step);
  const sound = useExplorer((state) => state.sound);
  const song = useExplorer((state) => state.song);
  const sounding = useExplorer((state) => state.sounding);
  const heardInLesson = useExplorer((state) => state.second ?? state.first);
  const goTo = useExplorer((state) => state.goTo);
  const setSound = useExplorer((state) => state.setSound);

  useEffect(() => {
    loadLibrary().then(
      (loaded) => {
        useExplorer.setState({
          song: Math.max(0, loaded.songs.findIndex((item) => nameOf(item) === FIRST_SONG)),
        });
        setLibrary(loaded);
      },
      () => setFailed(true),
    );
  }, []);

  // Whatever the steps decide should be heard, this plays it. A lesson starts part of the way
  // into a song, so a comparison is not two quiet openings.
  useEffect(() => {
    if (!library || sounding === null || !sound) return stop();
    const record = library.songs[sounding];
    play(audioURL(record), step === 3 ? Math.min(40, record.duration_seconds * 0.25) : 0);
  }, [library, sounding, sound, step]);

  // With one song, its mood is the ground. With the whole library, the ground is paper.
  const mood =
    !library || step === 1
      ? null
      : step === 2
        ? library.songs[song].mood.id
        : heardInLesson === null
          ? null
          : library.songs[heardInLesson].mood.id;
  const mineral = mineralOf(mood);

  return (
    <div
      className="explorer-next"
      style={{ '--ground': mineral.ground, '--type': mineral.type } as CSSProperties}
    >
      <header className="chrome">
        <nav aria-label="Steps">
          <ol className="steps">
            {STEPS.map((label, i) => (
              <li key={label}>
                <button
                  disabled={!library || i >= BUILT}
                  aria-current={step === i + 1 ? 'step' : undefined}
                  title={i >= BUILT ? `${label}. Not built yet.` : label}
                  onClick={() => goTo((i + 1) as Step)}
                >
                  <span className="sr-only">
                    Step {i + 1}: {label}
                    {i >= BUILT ? ', not built yet' : ''}
                  </span>
                </button>
              </li>
            ))}
          </ol>
          <span className="where">
            {step} of 6 · {STEPS[step - 1]}
          </span>
        </nav>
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
            <p className="notice">The library could not be loaded. Check your connection and reload.</p>
          ) : !library ? (
            <p className="notice">Opening the library.</p>
          ) : step === 1 ? (
            <Entrance library={library} />
          ) : step === 2 ? (
            <OneSong library={library} />
          ) : (
            <Lesson library={library} />
          )}
        </motion.main>
      </AnimatePresence>
      <footer className="powered">
        powered by{' '}
        <b>
          being good
          <i className="dot" />
        </b>
      </footer>
    </div>
  );
}
