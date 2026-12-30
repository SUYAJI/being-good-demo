import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef, type RefObject } from 'react';
import { Vector3, type Group } from 'three';
import { nameOf, voiceOf, type Library } from '../library';
import { calm } from '../motion';
import { INK, stoneColour } from '../palette';
import { Block, type Look } from '../scene/Block';
import { StonesInPlace } from '../scene/Glyph';
import { Scene, onScreen, useWorld } from '../scene/Stone';
import { cameBefore, useExplorer } from '../store';

/** How far apart the stones stand when they first appear, and once the block has come to rest. 1 is closed. */
const SCATTERED = 1.9;
const RESTING = 1.07;
const ARRIVAL_SECONDS = 7;
const SETTLE_SECONDS = 1.6;
/** The count runs a little past the last stone, so that stone has time to finish growing. */
const OVERRUN = 14;
/** The room a stone's name needs on screen, across and down, in pixels. */
const NAME_ROOM = [150, 30];

type Moving = RefObject<number>;
type Names = RefObject<(HTMLParagraphElement | null)[]>;

/**
 * The block as it comes together. A few of its stones are named: each name is an ordinary
 * element on the page, and every frame it is moved to where its stone now is on screen.
 */
function OpeningBlock({
  library,
  looks,
  named,
  names,
  found,
  spread,
}: {
  library: Library;
  looks: Look[];
  named: number[];
  names: Names;
  found: Moving;
  spread: Moving;
}) {
  const turning = useRef<Group>(null);
  const world = useWorld();
  const wide = world.width > world.height * 1.35;
  const spot = useMemo(() => new Vector3(), []);
  const placed = useMemo<[number, number][]>(() => [], []);
  useFrame(({ camera, size }, seconds) => {
    if (!turning.current) return;
    if (!calm()) turning.current.rotation.y += seconds * 0.07;
    turning.current.updateWorldMatrix(true, false);
    placed.length = 0;
    named.forEach((index, i) => {
      const label = names.current[i];
      if (!label) return;
      const middle = library.middles[index];
      spot
        .set(middle[0], middle[1], middle[2])
        .multiplyScalar(spread.current)
        .applyMatrix4(turning.current!.matrixWorld)
        .project(camera);
      const x = ((spot.x + 1) / 2) * size.width;
      const y = ((1 - spot.y) / 2) * size.height;
      // A name gives way when it would sit on one already shown, or run off the screen.
      const clear =
        x > 80 &&
        x < size.width - 80 &&
        placed.every(
          ([px, py]) => Math.abs(px - x) > NAME_ROOM[0] || Math.abs(py - y) > NAME_ROOM[1],
        );
      const shown = found.current > index && clear;
      if (shown) placed.push([x, y]);
      label.style.transform = `translate(-50%, -50%) translate(${x}px, ${y}px)`;
      label.style.opacity = shown ? '1' : '0';
    });
  });
  // The block is big enough that the screen crops it.
  return (
    <group
      position={onScreen(
        world.width * (wide ? 0.27 : 0.14),
        wide ? -world.height * 0.06 : -world.height * 0.22,
      )}
    >
      <group ref={turning}>
        <Block library={library} looks={looks} edge={INK} found={found} spread={spread} />
      </group>
    </group>
  );
}

/**
 * Step 1. The songs arrive scattered, a stone at a time, and come together into one solid block.
 * Then the block eases open a little, so its seams show.
 */
export function Entrance({ library }: { library: Library }) {
  const total = library.songs.length;
  // Someone who has been in before sees the block already together, not the arrival again.
  const settled = calm() || cameBefore();
  const found = useRef(settled ? total + OVERRUN : 0);
  const spread = useRef(settled ? RESTING : SCATTERED);
  const count = useRef<HTMLElement>(null);
  const names = useRef<(HTMLParagraphElement | null)[]>([]);
  const enter = useExplorer((state) => state.enter);
  const looks = useMemo<Look[]>(
    () =>
      library.songs.map((song) => ({ colour: stoneColour(song.mood.id, null), shown: 'always' })),
    [library],
  );
  const everyStone = useMemo(() => library.songs.map((_, index) => index), [library]);
  // A handful of short, plain names, on the stones furthest from the middle of the block,
  // where a name has room to be read.
  const named = useMemo(() => {
    const reach = (index: number) => Math.hypot(...library.middles[index]);
    return library.songs
      .map((song, index) => ({ song, index }))
      .filter(({ song }) => /^[A-Za-z' ]{3,14}$/.test(nameOf(song)))
      .sort((a, b) => reach(b.index) - reach(a.index))
      .slice(0, 6)
      .map(({ index }) => index);
  }, [library]);

  // The count and the closing of the block are written straight to the page and the scene, so
  // React does not redraw anything on every frame.
  useEffect(() => {
    if (settled) return;
    const started = performance.now();
    let frame = 0;
    const ease = (t: number) => t * t * (3 - 2 * t);
    const tick = (now: number) => {
      const arriving = Math.min(1, (now - started) / (ARRIVAL_SECONDS * 1000));
      const settling = Math.min(
        1,
        Math.max(0, (now - started) / 1000 - ARRIVAL_SECONDS) / SETTLE_SECONDS,
      );
      found.current = (1 - (1 - arriving) ** 2) * (total + OVERRUN);
      spread.current =
        arriving < 1
          ? SCATTERED - (SCATTERED - 1) * ease(arriving)
          : 1 + (RESTING - 1) * ease(settling);
      if (count.current)
        count.current.textContent = String(Math.min(total, Math.round(found.current)));
      if (settling < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [total, settled]);

  return (
    <section className="step entrance">
      <Scene
        units={9.2}
        flat={
          <svg viewBox="0 0 600 600" aria-hidden>
            <StonesInPlace
              library={library}
              stones={everyStone}
              colourOf={(stone) => looks[stone].colour}
              edge={INK}
              width={600}
              height={600}
            />
          </svg>
        }
      >
        <OpeningBlock
          library={library}
          looks={looks}
          named={named}
          names={names}
          found={found}
          spread={spread}
        />
      </Scene>
      <div className="found-names" aria-hidden>
        {named.map((index, i) => (
          <p
            key={index}
            ref={(element) => {
              names.current[i] = element;
            }}
            style={voiceOf(library.songs[index])}
          >
            {nameOf(library.songs[index])}
          </p>
        ))}
      </div>
      <h1 className="word">explorer</h1>
      <p className="count">
        <b ref={count}>{settled ? total : 0}</b>
        <span>songs, organized by how they sound.</span>
      </p>
      <p className="lede">
        Every song has a place set by its rhythm, texture and pitch. Together they form one solid
        block you can explore.
      </p>
      <div className="enter">
        <button className="play" onClick={() => enter(true)}>
          <i className="dot" />
          Enter with sound
        </button>
        <button className="play quiet" onClick={() => enter(false)}>
          Enter quietly
        </button>
      </div>
    </section>
  );
}
