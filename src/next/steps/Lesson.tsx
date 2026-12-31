import { useMemo } from 'react';
import {
  QUALITIES,
  along,
  lessonSongs,
  nameOf,
  qualityOf,
  measuredFor,
  readingOf,
  scoreOf,
  voiceOf,
  type Library,
  type Quality,
} from '../library';
import { SongName } from '../SongName';
import { INK, stoneColour } from '../palette';
import { Glyph } from '../scene/Glyph';
import { Scene, StoneMesh, onScreen, useWorld } from '../scene/Stone';
import { useExplorer } from '../store';

/** The edge takes the middle four fifths of the row, so the end stones have room. */
const INSET = 0.1;
const acrossRow = (place: number) => INSET + place * (1 - 2 * INSET);

/** The five stones, each standing just above the edge, over its own mark. */
function Row({
  library,
  five,
  quality,
  groundMood,
}: {
  library: Library;
  five: number[];
  quality: Quality;
  groundMood: string | null;
}) {
  const world = useWorld();
  const size = Math.min(world.width * 0.092, world.height * 0.31);
  return (
    <>
      {five.map((index) => (
        <StoneMesh
          key={index}
          stone={library.stones[index]}
          colour={stoneColour(library.songs[index].mood.id, groundMood)}
          edge={INK}
          rotation={[0.42, 0.6, 0.12]}
          // The edge is drawn six tenths of the way down the row.
          position={onScreen(
            (acrossRow(along(library.songs[index], quality)) - 0.5) * world.width,
            -0.1 * world.height + size * 1.3,
          )}
          scale={size}
        />
      ))}
    </>
  );
}

/** Step 3. A lesson by ear: five stones along one quality. The first one pressed is the reference the others are heard against. */
export function Lesson({ library }: { library: Library }) {
  const quality = useExplorer((state) => state.quality);
  const first = useExplorer((state) => state.first);
  const second = useExplorer((state) => state.second);
  const sound = useExplorer((state) => state.sound);
  const audible = useExplorer((state) =>
    state.sound && state.listening.playing ? state.listening.song : null,
  );
  const setSound = useExplorer((state) => state.setSound);
  const press = useExplorer((state) => state.press);
  const hear = useExplorer((state) => state.hear);
  const setQuality = useExplorer((state) => state.setQuality);
  const goTo = useExplorer((state) => state.goTo);
  const five = useMemo(() => lessonSongs(library.songs, quality), [library, quality]);
  const lesson = qualityOf(quality);
  // The readout follows the song that is sounding. With nothing sounding, it stays on the stone pressed last.
  const pressed = second ?? first;
  const heardIndex =
    audible !== null && (audible === first || audible === second) ? audible : pressed;
  const heard = heardIndex === null ? null : library.songs[heardIndex];
  const others = QUALITIES.filter((item) => item !== lesson).map((item) => item.name);
  const next = QUALITIES[QUALITIES.indexOf(lesson) + 1];
  return (
    <section className="step lesson">
      <div className="tabs" role="tablist" aria-label="Which quality this lesson is on">
        {QUALITIES.map((item) => (
          <button
            key={item.key}
            role="tab"
            aria-selected={item.key === quality}
            onClick={() => setQuality(item.key)}
          >
            {item.name}
          </button>
        ))}
      </div>
      <h1 className="hero ask">{lesson.name}</h1>
      <p className="blurb">
        {lesson.means} These five songs are close to one another in {others[0]} and {others[1]}, so{' '}
        {lesson.name} is most of what changes between them. Press one, then another, and compare.{' '}
        {lesson.type}
      </p>
      <div className="edge-row">
        <Scene
          units={3}
          still
          flat={
            <div className="flat-row">
              {five.map((index) => (
                <span
                  key={index}
                  style={{ left: `${acrossRow(along(library.songs[index], quality)) * 100}%` }}
                >
                  <Glyph
                    stone={library.stones[index]}
                    colour={stoneColour(library.songs[index].mood.id, heard?.mood.id ?? null)}
                    edge={INK}
                  />
                </span>
              ))}
            </div>
          }
        >
          <Row
            library={library}
            five={five}
            quality={quality}
            groundMood={heard?.mood.id ?? null}
          />
        </Scene>
        <div className="edge" aria-hidden>
          {[0, 1, 2, 3, 4].map((tick) => (
            <i key={tick} style={{ left: `${tick * 25}%` }}>
              <b>{tick + 1}</b>
            </i>
          ))}
        </div>
        {five.map((index) => {
          const song = library.songs[index];
          const mark = index === second ? 'now' : index === first ? 'first' : '';
          return (
            <button
              key={index}
              className={`stop ${mark}`}
              style={{ left: `${acrossRow(along(song, quality)) * 100}%` }}
              aria-pressed={mark !== ''}
              aria-label={`${nameOf(song)}, ${lesson.name} ${scoreOf(song, quality).toFixed(1)}`}
              onClick={() => press(index)}
            >
              <span className="mark" />
              <span className="name" style={voiceOf(song)}>
                {nameOf(song)}
              </span>
              <span className="score" aria-hidden>
                {scoreOf(song, quality).toFixed(1)}
              </span>
            </button>
          );
        })}
        <p className="ends" aria-hidden>
          <span>{lesson.ends[0]}</span>
          <span>{lesson.ends[1]}</span>
        </p>
      </div>
      <div className="readout" aria-live="polite">
        {heard ? (
          <>
            <p>
              <span className="num">{scoreOf(heard, quality).toFixed(1)}</span>
              <span className="unit">{lesson.name}, out of 5</span>
            </p>
            <p className="says">{readingOf(quality, scoreOf(heard, quality))}.</p>
            {measuredFor(heard, quality).length > 0 && (
              // What the engine published about this song that bears on this score, each under its own name.
              <div className="measured">
                <p>The engine also heard</p>
                <dl aria-label="What the engine also heard in this song">
                  {measuredFor(heard, quality).map((row) => (
                    <div key={row.name}>
                      <dt>{row.name}</dt>
                      <dd>{row.value}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            )}
          </>
        ) : (
          <p className="says">
            {sound ? (
              'Press a stone to hear it.'
            ) : (
              <>
                Sound is off.{' '}
                <button className="text" onClick={() => setSound(true)}>
                  Turn it on
                </button>{' '}
                to hear these songs, or press a stone to see its score.
              </>
            )}
          </p>
        )}
      </div>
      <div className="playing">
        {heard && (
          <>
            <p className="by">
              {audible === heardIndex ? 'Playing' : sound ? 'Paused' : 'Sound is off'}
            </p>
            <p className="name" style={voiceOf(heard)}>
              {nameOf(heard)}
            </p>
          </>
        )}
        {first !== null && second === null && (
          <p className="by">Now press another stone and compare the two.</p>
        )}
        {heard && !sound && second === null && (
          <button className="chip" onClick={() => hear(heardIndex as number)}>
            Turn sound on and play it
          </button>
        )}
        {first !== null && second !== null && (
          <div className="ab" role="group" aria-label="Hear either of the two again">
            <span aria-hidden>Hear again</span>
            {[first, second].map((index) => (
              <button
                key={index}
                className="chip"
                aria-pressed={audible === index}
                onClick={() => hear(index)}
              >
                <SongName library={library} song={index} by={false} />
              </button>
            ))}
          </div>
        )}
        {next ? (
          <button className="play quiet" onClick={() => setQuality(next.key)}>
            Next: {next.name}
          </button>
        ) : (
          <button className="play quiet" onClick={() => goTo(4)}>
            Next: the library
          </button>
        )}
      </div>
    </section>
  );
}
