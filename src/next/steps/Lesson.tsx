import { useMemo } from 'react';
import {
  QUALITIES,
  along,
  lessonSongs,
  nameOf,
  qualityOf,
  saysOf,
  scoreOf,
  voiceOf,
  type Library,
  type Quality,
} from '../library';
import { INK, stoneColour } from '../palette';
import { Glyph } from '../scene/Glyph';
import { Scene, StoneMesh, useWorld } from '../scene/Stone';
import { useExplorer } from '../store';

/** The edge takes the middle four fifths of the row, so the end stones have room. */
const INSET = 0.1;
const acrossRow = (place: number) => INSET + place * (1 - 2 * INSET);

/** The five stones, standing along the edge at the places their scores give them. */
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
  const size = Math.min(world.width * 0.085, world.height * 0.3);
  return (
    <>
      {five.map((index) => (
        <StoneMesh
          key={index}
          stone={library.stones[index]}
          colour={stoneColour(library.songs[index].mood.id, groundMood)}
          edge={INK}
          rotation={[0.42, 0.6, 0.12]}
          position={[
            (acrossRow(along(library.songs[index], quality)) - 0.5) * world.width,
            // The edge is drawn six tenths of the way down the row. Each stone stands just above it.
            -0.1 * world.height + size * 1.3,
            0,
          ]}
          scale={size}
        />
      ))}
    </>
  );
}

/** Step 3. A lesson by ear: five stones along one quality, pressed two at a time. */
export function Lesson({ library }: { library: Library }) {
  const quality = useExplorer((state) => state.quality);
  const first = useExplorer((state) => state.first);
  const second = useExplorer((state) => state.second);
  const sound = useExplorer((state) => state.sound);
  const press = useExplorer((state) => state.press);
  const setQuality = useExplorer((state) => state.setQuality);
  const goTo = useExplorer((state) => state.goTo);
  const five = useMemo(() => lessonSongs(library.songs, quality), [library, quality]);
  const lesson = qualityOf(quality);
  const heardIndex = second ?? first;
  const heard = heardIndex === null ? null : library.songs[heardIndex];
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
      <h1 className="hero ask">{lesson.ask}</h1>
      <p className="blurb">
        {lesson.note} Five stones stand along one edge of the block, from{' '}
        {lesson.ends[0].toLowerCase()} to {lesson.ends[1].toLowerCase()}. Press two, one after the
        other, and hear them apart.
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
            <i key={tick} style={{ left: `${tick * 25}%` }} />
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
              onClick={() => press(index)}
            >
              <span className="mark" />
              <span className="name" style={voiceOf(song)}>
                {nameOf(song)}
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
              <span className="unit">{lesson.name}</span>
            </p>
            <p className="says">{saysOf(quality, scoreOf(heard, quality))}</p>
          </>
        ) : (
          <p className="says">Press a stone to begin.</p>
        )}
      </div>
      <div className="playing">
        {heard && (
          <>
            <p className="by">
              {sound ? 'Playing' : 'Chosen, with sound off'}
              {second !== null && first !== null ? `, after ${nameOf(library.songs[first])}` : ''}
            </p>
            <p className="name" style={voiceOf(heard)}>
              {nameOf(heard)}
            </p>
          </>
        )}
        {next ? (
          <button className="play quiet" onClick={() => setQuality(next.key)}>
            Next: {next.ask.toLowerCase().replace('.', '')}
          </button>
        ) : (
          <button className="play quiet" onClick={() => goTo(4)}>
            Next: the whole block
          </button>
        )}
      </div>
    </section>
  );
}
