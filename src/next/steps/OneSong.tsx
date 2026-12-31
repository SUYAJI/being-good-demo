import { useFrame } from '@react-three/fiber';
import { useMemo, useRef, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react';
import type { Mesh } from 'three';
import type { Recording } from '../../types';
import {
  QUALITIES,
  nameOf,
  nearestSong,
  readingOf,
  scoreOf,
  spelled,
  stoneFacts,
  voiceOf,
  type Library,
  type Stone,
} from '../library';
import { calm } from '../motion';
import { mineralOf } from '../palette';
import { Credit, Heard } from '../parts';
import { Glyph } from '../scene/Glyph';
import { Scene, StoneMesh, onScreen, useWorld } from '../scene/Stone';
import { Scales } from '../Scales';
import { scale, useNarrow } from '../screen';
import { useExplorer } from '../store';

/** The block runs a little past the lowest and highest scores, as the stones do. */
const LOW = 0.75;
const SPAN = 4.5;
const HALF_POINTS = [1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5];

/**
 * One stone, turning slowly. On a wide screen it is large and stands to the right, behind the
 * words. On a phone it has a box of its own between the words, and sits in the middle of it.
 */
function Turning({
  stone,
  colour,
  edge,
  boxed,
}: {
  stone: Stone;
  colour: string;
  edge: string;
  boxed: boolean;
}) {
  const mesh = useRef<Mesh>(null);
  const world = useWorld();
  const wide = world.width > world.height * 1.15;
  useFrame((_, seconds) => {
    if (mesh.current && !calm()) mesh.current.rotation.y += seconds * 0.16;
  });
  return (
    <StoneMesh
      ref={mesh}
      stone={stone}
      colour={colour}
      edge={edge}
      rotation={[0.42, 0.6, 0.12]}
      position={boxed ? [0, 0, 0] : onScreen(world.width * (wide ? 0.2 : 0.14), wide ? 0.05 : 0.12)}
      scale={boxed ? 0.92 : wide ? 1.12 : 0.8}
    />
  );
}

/**
 * The pad is one face of the block: Rhythm across, Texture up, at the song's own level of Pitch.
 * Dragging the dot, or moving it with the arrow keys, goes to the song nearest that place.
 */
function Pad({ library, song }: { library: Library; song: Recording }) {
  const choose = useExplorer((state) => state.choose);
  const level = Math.round(song.raw_rtp.P * 2) / 2;
  const tiles = useMemo(
    () =>
      [...HALF_POINTS]
        .reverse()
        .flatMap((t) => HALF_POINTS.map((r) => mineralOf(library.moodAt(r, t, level)).ground)),
    [library, level],
  );
  const go = (r: number, t: number) => choose(nearestSong(library.songs, r, t, song.raw_rtp.P));
  const drag = (event: PointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const across = Math.min(1, Math.max(0, (event.clientX - box.left) / box.width));
    const down = Math.min(1, Math.max(0, (event.clientY - box.top) / box.height));
    go(LOW + across * SPAN, LOW + (1 - down) * SPAN);
  };
  const step = (event: KeyboardEvent<HTMLDivElement>) => {
    const moves: Record<string, [number, number]> = {
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
      ArrowUp: [0, 1],
      ArrowDown: [0, -1],
    };
    const move = moves[event.key];
    if (!move) return;
    event.preventDefault();
    // Reach further until the dot lands on a different song.
    for (let reach = 0.3; reach <= 2.4; reach += 0.3) {
      const next = nearestSong(
        library.songs,
        song.raw_rtp.R + move[0] * reach,
        song.raw_rtp.T + move[1] * reach,
        song.raw_rtp.P,
      );
      if (library.songs[next] !== song) return choose(next);
    }
  };
  return (
    <div
      className="pad"
      role="group"
      tabIndex={0}
      aria-label="Mood pad. Rhythm runs across and Texture runs up. Arrow keys move to the next song."
      aria-describedby="pad-hint"
      onPointerDown={(event) => {
        event.currentTarget.setPointerCapture(event.pointerId);
        drag(event);
      }}
      onPointerMove={(event) => {
        if (event.buttons) drag(event);
      }}
      onKeyDown={step}
    >
      {tiles.map((colour, i) => (
        <i key={i} style={{ background: colour }} />
      ))}
      <span
        className="dot"
        style={{
          left: `${((song.raw_rtp.R - LOW) / SPAN) * 100}%`,
          top: `${(1 - (song.raw_rtp.T - LOW) / SPAN) * 100}%`,
        }}
      />
    </div>
  );
}

const capital = (word: string) => word.charAt(0).toUpperCase() + word.slice(1);

/** Step 2. One song: its stone fills the screen, and its mood is the colour of everything. */
export function OneSong({ library }: { library: Library }) {
  const index = useExplorer((state) => state.song);
  const playing = useExplorer(
    (state) => state.sound && state.listening.playing && state.listening.song === state.song,
  );
  const togglePlay = useExplorer((state) => state.togglePlay);
  const goTo = useExplorer((state) => state.goTo);
  const seeAmong = useExplorer((state) => state.seeAmong);
  const song = library.songs[index];
  const mineral = mineralOf(song.mood.id);
  const facts = stoneFacts(library, index);
  const narrow = useNarrow();
  // What the engine heard is shown open where there is room for it clear of the stone: on a wide
  // screen that is also tall enough, judged at the size the explorer is drawn at.
  const roomy = typeof innerWidth === 'number' && innerWidth > 1000 && innerHeight / scale() >= 840;
  return (
    <section className="step one-song">
      <Scene
        units={2.6}
        flat={<Glyph stone={library.stones[index]} colour={mineral.stone} edge={mineral.type} />}
      >
        <Turning
          stone={library.stones[index]}
          colour={mineral.stone}
          edge={mineral.type}
          boxed={narrow}
        />
      </Scene>
      <h1
        className="hero"
        style={
          {
            '--letters': song.mood.label.length,
            '--longest': Math.max(...song.mood.label.split('-').map((part) => part.length + 1)),
          } as CSSProperties
        }
      >
        {song.mood.label}
      </h1>
      <div className="reading">
        <Scales song={song} />
        <p className="lines-say">
          Being Good scores every song from 1 to 5 on these three, and reads its mood from the three
          together.
        </p>
        {/* Open where there is room beside the stone. Elsewhere it is one press away. */}
        <details className="engine-heard" open={roomy}>
          <summary>What the engine heard</summary>
          <Heard song={song} feeling={false} />
        </details>
      </div>
      <div className="fact">
        <p>
          In the block, this song&rsquo;s stone touches {facts.touching} others. They are the songs
          nearest to it.{' '}
          {facts.elsewhere === 0
            ? `All of them are ${song.mood.label} too.`
            : `${capital(spelled(facts.elsewhere))} of them ${facts.elsewhere === 1 ? 'is' : 'are'} in ${
                facts.otherMoods === 1 ? 'another mood' : 'other moods'
              }.`}
        </p>
        <p className="fact-links">
          <button className="text" onClick={seeAmong}>
            See its neighbours
          </button>
          <button className="text" onClick={() => useExplorer.setState({ making: true })}>
            How a song becomes a stone
          </button>
        </p>
      </div>
      <div className="name-block">
        <Credit song={song} lead="Song by " />
        <p className="name" style={voiceOf(song)}>
          {nameOf(song)}
        </p>
      </div>
      <div className="controls">
        <figure className="pad-frame">
          <Pad library={library} song={song} />
          <figcaption className="pad-up" aria-hidden>
            Texture<span className="long">: sparse to dense</span>
          </figcaption>
          <figcaption className="pad-across" aria-hidden>
            Rhythm<span className="long">: still to driving</span>
          </figcaption>
        </figure>
        <div className="side">
          <p className="hint" id="pad-hint">
            Drag the dot to go to another song. Each square shows the mood found at that Rhythm and
            Texture, for songs near this one&rsquo;s Pitch.
          </p>
          <button className="play" onClick={togglePlay}>
            <i className="dot" />
            {playing ? 'Pause' : 'Play this song'}
          </button>
          <button className="play quiet" onClick={() => goTo(3)}>
            Next: three lessons
          </button>
        </div>
      </div>
      <p className="sr-only" aria-live="polite">
        {nameOf(song)}, {song.mood.label}
      </p>
    </section>
  );
}
