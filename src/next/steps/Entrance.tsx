import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef, type RefObject } from 'react';
import { Vector3, type Group } from 'three';
import { nameOf, voiceOf, type Library } from '../library';
import { calm } from '../motion';
import { INK, stoneColour } from '../palette';
import { Block, type Look } from '../scene/Block';
import { StonesInPlace } from '../scene/Glyph';
import { Scene, onScreen, useWorld } from '../scene/Stone';
import { scale } from '../screen';
import { cameBefore, useExplorer } from '../store';

/** How far apart the stones stand when they first appear, and once the block has come to rest. 1 is closed. */
const SCATTERED = 1.9;
const RESTING = 1.2;
/** The arrival is told in full once. Someone who has been in before gets it in a breath. */
const FIRST_ARRIVAL = 6.5;
const LATER_ARRIVAL = 2.2;
const SETTLE_SECONDS = 1.4;
const LEAVE_SECONDS = 1.0;
/** The count runs a little past the last stone, so that stone has time to finish growing. */
const OVERRUN = 14;
/** How many stones may carry their names at once, halved on an upright screen, and the room a name needs on screen in pixels. */
const NAMES = 12;
const NAME_ROOM = [170, 34];

type Moving = RefObject<number>;
type Names = RefObject<(HTMLParagraphElement | null)[]>;

/**
 * The block as it comes together. It turns slowly by itself until the visitor takes hold of it,
 * and then it turns with their hand. Stones that face the visitor carry their songs' names: each
 * name is an ordinary element on the page, moved every frame to where its stone now is.
 */
function OpeningBlock({
  library,
  looks,
  named,
  names,
  found,
  spread,
  lift,
  kept,
}: {
  library: Library;
  looks: Look[];
  named: number[];
  names: Names;
  found: Moving;
  spread: Moving;
  lift: Moving;
  kept: number;
}) {
  const turning = useRef<Group>(null);
  const world = useWorld();
  const canvas = useThree((state) => state.gl.domElement);
  const wide = world.width > world.height * 1.35;
  const spot = useMemo(() => new Vector3(), []);
  const facing = useMemo(() => new Vector3(), []);
  const placed = useMemo<[number, number][]>(() => [], []);
  const held = useRef(false);
  const idle = useRef(0);

  // Dragging turns the block. After it is let go, it waits a moment and takes up its slow turn again.
  useEffect(() => {
    let last: [number, number] | null = null;
    const down = (event: PointerEvent) => {
      last = [event.clientX, event.clientY];
      held.current = true;
      canvas.setPointerCapture(event.pointerId);
    };
    const move = (event: PointerEvent) => {
      if (!last || !turning.current) return;
      turning.current.rotation.y += (event.clientX - last[0]) * 0.008;
      turning.current.rotation.x = Math.max(
        -0.7,
        Math.min(0.7, turning.current.rotation.x + (event.clientY - last[1]) * 0.006),
      );
      last = [event.clientX, event.clientY];
    };
    const up = () => {
      last = null;
      held.current = false;
      idle.current = 0;
    };
    canvas.addEventListener('pointerdown', down);
    canvas.addEventListener('pointermove', move);
    canvas.addEventListener('pointerup', up);
    canvas.addEventListener('pointercancel', up);
    return () => {
      canvas.removeEventListener('pointerdown', down);
      canvas.removeEventListener('pointermove', move);
      canvas.removeEventListener('pointerup', up);
      canvas.removeEventListener('pointercancel', up);
    };
  }, [canvas]);

  useFrame(({ camera, size }, seconds) => {
    if (!turning.current) return;
    idle.current += seconds;
    if (!calm() && !held.current && idle.current > 1.6)
      turning.current.rotation.y += seconds * 0.07;
    turning.current.updateWorldMatrix(true, false);
    placed.length = 0;
    const leaving = lift.current > 0;
    named.forEach((index, i) => {
      const label = names.current[i];
      if (!label) return;
      const middle = library.middles[index];
      facing
        .set(middle[0], middle[1], middle[2])
        .normalize()
        .transformDirection(turning.current!.matrixWorld);
      spot
        .set(middle[0], middle[1], middle[2])
        .multiplyScalar(spread.current)
        .applyMatrix4(turning.current!.matrixWorld)
        .project(camera);
      const x = ((spot.x + 1) / 2) * size.width;
      const y = ((1 - spot.y) / 2) * size.height;
      // A name shows only on a stone that has arrived and is turned toward the visitor, and gives
      // way when it would sit on a name already shown or run off the screen.
      const toward = facing.dot(spot.set(0, 0, 1).transformDirection(camera.matrixWorld));
      const shown =
        !leaving &&
        placed.length < (wide ? NAMES : NAMES / 2) &&
        found.current > index &&
        toward > 0.45 &&
        x > 90 &&
        x < size.width - 90 &&
        y > 70 &&
        y < size.height - 60 &&
        placed.every(
          ([px, py]) =>
            Math.abs(px - x) > NAME_ROOM[0] * scale() || Math.abs(py - y) > NAME_ROOM[1] * scale(),
        );
      if (shown) placed.push([x, y]);
      label.style.transform = `translate(-50%, -50%) translate(${x}px, ${y}px)`;
      label.style.opacity = shown ? '1' : '0';
    });
  });
  // The block is big enough that the screen crops it.
  return (
    <group
      position={onScreen(
        world.width * (wide ? 0.25 : 0.14),
        // On a tall screen the block stands between the words above it and the way in below.
        wide ? -world.height * 0.05 : -world.height * 0.1,
      )}
      // And is drawn smaller there, so the words and the way in are clear of it.
      scale={wide ? 1 : 0.8}
    >
      <group ref={turning}>
        <Block
          library={library}
          looks={looks}
          edge={INK}
          found={found}
          spread={spread}
          kept={kept}
          lift={lift}
        />
      </group>
    </group>
  );
}

/**
 * Step 1. The songs arrive scattered, a stone at a time, and come together into one solid block,
 * which then eases open so its seams show. Any press or key cuts the arrival short. Pressing
 * Enter sends the other stones away, and the first song's stone lifts out and grows as its
 * colour fills the screen.
 */
export function Entrance({ library }: { library: Library }) {
  const total = library.songs.length;
  const first = useExplorer((state) => state.song);
  const entering = useExplorer((state) => state.entering);
  const begin = useExplorer((state) => state.begin);
  const arrive = useExplorer((state) => state.arrive);
  const still = calm();
  const arrival = cameBefore() ? LATER_ARRIVAL : FIRST_ARRIVAL;
  const found = useRef(still ? total + OVERRUN : 0);
  const spread = useRef(still ? RESTING : SCATTERED);
  const lift = useRef(0);
  const phase = useRef<'arriving' | 'resting' | 'leaving'>(still ? 'resting' : 'arriving');
  const since = useRef(0);
  const count = useRef<HTMLElement>(null);
  const names = useRef<(HTMLParagraphElement | null)[]>([]);
  const looks = useMemo<Look[]>(
    () =>
      library.songs.map((song) => ({ colour: stoneColour(song.mood.id, null), shown: 'always' })),
    [library],
  );
  const everyStone = useMemo(() => library.songs.map((_, index) => index), [library]);
  // Short, plain names on the stones furthest from the middle of the block, where a name can be read.
  const named = useMemo(() => {
    const reach = (index: number) => Math.hypot(...library.middles[index]);
    return library.songs
      .map((song, index) => ({ song, index }))
      .filter(({ song }) => /^[A-Za-z' ]{3,16}$/.test(nameOf(song)))
      .sort((a, b) => reach(b.index) - reach(a.index))
      .slice(0, 60)
      .map(({ index }) => index);
  }, [library]);

  // The count, the closing of the block and the lift of the first stone are written straight to
  // the page and the scene, so React does not redraw anything on every frame.
  useEffect(() => {
    since.current = performance.now();
    let frame = 0;
    const ease = (t: number) => t * t * (3 - 2 * t);
    const tick = (now: number) => {
      const spent = (now - since.current) / 1000;
      if (phase.current === 'arriving') {
        const arriving = Math.min(1, spent / arrival);
        const settling = Math.min(1, Math.max(0, spent - arrival) / SETTLE_SECONDS);
        found.current = (1 - (1 - arriving) ** 2) * (total + OVERRUN);
        spread.current =
          arriving < 1
            ? SCATTERED - (SCATTERED - 1) * ease(arriving)
            : 1 + (RESTING - 1) * ease(settling);
        if (count.current)
          count.current.textContent = String(Math.min(total, Math.round(found.current)));
        if (settling >= 1) phase.current = 'resting';
      } else if (phase.current === 'leaving') {
        const leaving = Math.min(1, spent / LEAVE_SECONDS);
        found.current = (1 - ease(leaving)) * (total + OVERRUN);
        spread.current = RESTING + ease(leaving) * 0.6;
        lift.current = ease(leaving) * 2.6;
        if (leaving >= 1) return arrive();
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [total, arrival, arrive]);

  // Pressing Enter starts the leaving. Where movement is turned down, the next step simply opens.
  useEffect(() => {
    if (!entering) return;
    if (still) return arrive();
    found.current = total + OVERRUN;
    if (count.current) count.current.textContent = String(total);
    phase.current = 'leaving';
    since.current = performance.now();
  }, [entering, still, total, arrive]);

  // Any press or key takes the arrival straight to its end.
  const skip = () => {
    if (phase.current === 'arriving')
      since.current = performance.now() - (arrival + SETTLE_SECONDS) * 1000;
  };
  useEffect(() => {
    addEventListener('keydown', skip);
    return () => removeEventListener('keydown', skip);
    // The arrival's length is fixed for the life of this screen.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <section className={entering ? 'step entrance leaving' : 'step entrance'} onPointerDown={skip}>
      <Scene
        // A little room is kept round the block, so its names clear the foot of the screen as it turns.
        units={10.2}
        touch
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
          lift={lift}
          kept={entering ? first : -1}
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
      <h1 className="word">
        being good
        <i className="dot" aria-hidden />
      </h1>
      <p className="count">
        <b ref={count}>{still ? total : 0}</b>
        <span>songs, sorted by how they feel.</span>
      </p>
      <p className="lede">
        Being Good scores every song for its rhythm, texture and pitch. Those three scores give the
        song a place, and the {total} places together make this block.
      </p>
      <div className="enter">
        <p className="how">Drag the block to turn it. The six steps take about three minutes.</p>
        <div className="ways">
          <button className="play" disabled={entering} onClick={() => begin(true)}>
            <i className="dot" />
            Enter with sound
          </button>
          <button className="play quiet" disabled={entering} onClick={() => begin(false)}>
            Enter quietly
          </button>
        </div>
      </div>
    </section>
  );
}
