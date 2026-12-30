import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef, type RefObject } from 'react';
import { Vector3, type Group, type Mesh } from 'three';
import { nameOf, voiceOf, type Library, type Stone } from '../library';
import { calm } from '../motion';
import { INK, stoneColour } from '../palette';
import { Scene, StoneMesh, shapeOf, useWorld } from '../scene/Stone';
import { useExplorer } from '../store';

/** How far the stones stand apart while the block is still opening. 1 would be closed. */
const SPREAD = 1.42;
const ARRIVAL_SECONDS = 7;
/** The room a stone's name needs on screen, across and down, in pixels. */
const NAME_ROOM = [120, 26];

type Found = RefObject<number>;

/** A stone that takes its place once the count reaches it. */
function Arriving({ stone, colour, order, found }: { stone: Stone; colour: string; order: number; found: Found }) {
  const mesh = useRef<Mesh>(null);
  const { middle } = shapeOf(stone, 'real');
  useFrame(() => {
    if (!mesh.current) return;
    const size = mesh.current.scale.x + ((found.current > order ? 1 : 0) - mesh.current.scale.x) * 0.16;
    mesh.current.scale.setScalar(size);
    mesh.current.visible = size > 0.01;
  });
  return (
    <StoneMesh
      ref={mesh}
      stone={stone}
      size="real"
      colour={colour}
      edge={INK}
      position={[middle[0] * SPREAD, middle[1] * SPREAD, middle[2] * SPREAD]}
      scale={0}
      visible={false}
    />
  );
}

type Names = RefObject<(HTMLParagraphElement | null)[]>;

/**
 * The block as it opens. A few of its stones are named: each name is an ordinary element on the
 * page, and every frame it is moved to where its stone now is on screen.
 */
function OpeningBlock({ library, named, names, found }: { library: Library; named: number[]; names: Names; found: Found }) {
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
      const { middle } = shapeOf(library.stones[index], 'real');
      spot.set(middle[0] * SPREAD, middle[1] * SPREAD, middle[2] * SPREAD);
      spot.applyMatrix4(turning.current!.matrixWorld).project(camera);
      const x = ((spot.x + 1) / 2) * size.width;
      const y = ((1 - spot.y) / 2) * size.height;
      // A name gives way when it would sit on one already shown.
      const clear = placed.every(([px, py]) => Math.abs(px - x) > NAME_ROOM[0] || Math.abs(py - y) > NAME_ROOM[1]);
      const shown = found.current > index && clear;
      if (shown) placed.push([x, y]);
      label.style.transform = `translate(-50%, -50%) translate(${x}px, ${y}px)`;
      label.style.opacity = shown ? '1' : '0';
    });
  });
  return (
    <group position={[world.width * (wide ? 0.2 : 0.1), wide ? 0 : -world.height * 0.14, 0]}>
      <group ref={turning}>
        {library.stones.map((stone, index) => (
          <Arriving
            key={index}
            stone={stone}
            colour={stoneColour(library.songs[index].mood.id, null)}
            order={index}
            found={found}
          />
        ))}
      </group>
    </group>
  );
}

/** Step 1. The library arrives a song at a time, and the block is seen filling in. */
export function Entrance({ library }: { library: Library }) {
  const total = library.songs.length;
  const found = useRef(calm() ? total : 0);
  const count = useRef<HTMLElement>(null);
  const names = useRef<(HTMLParagraphElement | null)[]>([]);
  const enter = useExplorer((state) => state.enter);
  // A handful of short, plain names, on the stones furthest from the middle of the block,
  // where a name has room to be read.
  const named = useMemo(() => {
    const reach = (index: number) => Math.hypot(...shapeOf(library.stones[index], 'real').middle);
    return library.songs
      .map((song, index) => ({ song, index }))
      .filter(({ song }) => /^[A-Za-z' ]{3,14}$/.test(nameOf(song)))
      .sort((a, b) => reach(b.index) - reach(a.index))
      .slice(0, 8)
      .map(({ index }) => index);
  }, [library]);

  // The count runs up as the stones arrive. It writes straight to the page, so the 3D scene
  // is not redrawn by React on every frame.
  useEffect(() => {
    if (calm()) return;
    const started = performance.now();
    let frame = 0;
    const tick = (now: number) => {
      const done = Math.min(1, (now - started) / (ARRIVAL_SECONDS * 1000));
      found.current = (1 - (1 - done) ** 2) * total;
      if (count.current) count.current.textContent = String(Math.round(found.current));
      if (done < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [total]);

  return (
    <section className="step entrance">
      <Scene units={12.6}>
        <OpeningBlock library={library} named={named} names={names} found={found} />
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
        <b ref={count}>{Math.round(found.current)}</b>
        <span>
          of {total} songs found. The library is one solid block, and every song is a stone inside it.
        </span>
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
