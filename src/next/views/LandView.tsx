import { Line } from '@react-three/drei';
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  BufferAttribute,
  BufferGeometry,
  Color,
  MeshStandardMaterial,
  Object3D,
  Vector3,
  type InstancedMesh,
} from 'three';
import { BLOCK_CENTRE, nameOf, type Library, type Place } from '../library';
import { calm } from '../motion';
import { NIGHT, mineralOf, paleOf } from '../palette';
import { Marker, Turn } from '../scene/Marker';
import { Scene } from '../scene/Stone';
import { scale } from '../screen';
import { useExplorer } from '../store';

const GRID = 88;
const HALF = 2.25;
/** How much taller than true the land is drawn, so its levels can be read. */
const LIFT = 1.7;

type Land = { geometry: BufferGeometry; heightAt: (r: number, t: number) => number };
const lands = new WeakMap<Library, Land>();

/**
 * The block read from above as land. Rhythm runs one way and Texture the other, and the ground
 * rises to the Pitch of the songs around each place. Every song pulls on the ground near it,
 * more strongly the closer it is. The colour at each place is the mood the mood map gives it.
 */
function landOf(library: Library): Land {
  const known = lands.get(library);
  if (known) return known;
  const pulled = (r: number, t: number) => {
    let total = 0;
    let weight = 0;
    for (const { raw_rtp } of library.songs) {
      const pull = ((raw_rtp.R - r) ** 2 + (raw_rtp.T - t) ** 2 + 0.1) ** -1.5;
      total += pull * raw_rtp.P;
      weight += pull;
    }
    return total / weight;
  };
  const side = GRID + 1;
  const heights = new Float32Array(side * side);
  // The height anywhere is read off the same grid the ground is drawn from, so a song's bead
  // and a playlist's path sit on the ground as drawn and never under it.
  const heightAt = (r: number, t: number) => {
    const across = Math.min(
      GRID - 1e-6,
      Math.max(0, ((r - BLOCK_CENTRE + HALF) / (2 * HALF)) * GRID),
    );
    const along = Math.min(
      GRID - 1e-6,
      Math.max(0, ((t - BLOCK_CENTRE + HALF) / (2 * HALF)) * GRID),
    );
    const column = Math.floor(across);
    const row = Math.floor(along);
    const x = across - column;
    const z = along - row;
    const at = row * side + column;
    return (
      heights[at] * (1 - x) * (1 - z) +
      heights[at + 1] * x * (1 - z) +
      heights[at + side] * (1 - x) * z +
      heights[at + side + 1] * x * z
    );
  };
  const positions = new Float32Array(side * side * 3);
  const colours = new Float32Array(side * side * 3);
  const colour = new Color();
  for (let row = 0; row < side; row += 1)
    for (let column = 0; column < side; column += 1) {
      const r = BLOCK_CENTRE - HALF + (2 * HALF * column) / GRID;
      const t = BLOCK_CENTRE - HALF + (2 * HALF * row) / GRID;
      const height = pulled(r, t);
      heights[row * side + column] = height;
      const at = (row * side + column) * 3;
      positions.set([r - BLOCK_CENTRE, (height - BLOCK_CENTRE) * LIFT, t - BLOCK_CENTRE], at);
      colour.set(paleOf(mineralOf(library.moodAt(r, t, height)).ground, NIGHT, 0.5));
      colours.set([colour.r, colour.g, colour.b], at);
    }
  const index: number[] = [];
  for (let row = 0; row < GRID; row += 1)
    for (let column = 0; column < GRID; column += 1) {
      const corner = row * side + column;
      index.push(corner, corner + side, corner + 1, corner + 1, corner + side, corner + side + 1);
    }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(positions, 3));
  geometry.setAttribute('color', new BufferAttribute(colours, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  const land = { geometry, heightAt };
  lands.set(library, land);
  return land;
}

/** A material for the land that draws a line at each level of Pitch: strong at every half point, faint between. */
function contoured() {
  const material = new MeshStandardMaterial({ vertexColors: true, roughness: 1 });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying float vLevel;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>\nvLevel = position.y / ${LIFT.toFixed(2)} + ${BLOCK_CENTRE.toFixed(1)};`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vLevel;')
      .replace(
        '#include <dithering_fragment>',
        `#include <dithering_fragment>
        float half_point = abs(fract(vLevel * 2.0 + 0.5) - 0.5) / fwidth(vLevel * 2.0);
        float tenth = abs(fract(vLevel * 10.0 + 0.5) - 0.5) / fwidth(vLevel * 10.0);
        float line = max(1.0 - smoothstep(0.7, 1.7, half_point), 0.42 * (1.0 - smoothstep(0.4, 1.2, tenth)));
        gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(0.93, 0.92, 0.89), line * 0.72);`,
      );
  };
  material.customProgramCacheKey = () => 'explorer-land';
  return material;
}

const onLand = (land: Land, r: number, t: number, lift = 0.04): Place => [
  r - BLOCK_CENTRE,
  (land.heightAt(r, t) - BLOCK_CENTRE) * LIFT + lift,
  t - BLOCK_CENTRE,
];

const night = new Color(NIGHT);

/** The room the whole land and its two named edges need, across and up, when it is seen as it first appears. */
const LAND_BOX: [number, number] = [8.2, 4.1];

/**
 * The land's two near edges, a little outside it, and what is written along them. The land is
 * turned a quarter in the scene, so the edges nearest the viewer are these two.
 */
const OUT = 2.25 + 0.3;
const LOW = -0.75;
const EDGES: Place[][] = [
  [
    [-2.25, LOW, OUT],
    [2.25, LOW, OUT],
  ],
  [
    [-OUT, LOW, -2.25],
    [-OUT, LOW, 2.25],
  ],
];
const FAR = OUT + 0.36;
const AXES: { text: string; at: Place; name?: boolean }[] = [
  { text: 'Rhythm', at: [0, LOW, FAR], name: true },
  { text: 'still', at: [-2.0, LOW, FAR] },
  { text: 'driving', at: [2.0, LOW, FAR] },
  { text: 'Texture', at: [-FAR, LOW, 0], name: true },
  { text: 'sparse', at: [-FAR, LOW, -2.0] },
  { text: 'dense', at: [-FAR, LOW, 2.0] },
];

/** Every song as a small bead on the land, in its mood's colour. */
function Songs({
  library,
  land,
  route,
  onHover,
}: {
  library: Library;
  land: Land;
  route?: number[];
  onHover?: (song: number | null) => void;
}) {
  const beads = useRef<InstancedMesh>(null);
  const pick = useExplorer((state) => state.pick);
  useLayoutEffect(() => {
    const mesh = beads.current;
    if (!mesh) return;
    const placer = new Object3D();
    const colour = new Color();
    // On a walk, the songs that are not part of the playlist step back: smaller, and sunk toward the dark.
    const walked = route ? new Set(route) : null;
    library.songs.forEach((song, index) => {
      const quiet = walked !== null && !walked.has(index);
      placer.position.set(...onLand(land, song.raw_rtp.R, song.raw_rtp.T));
      placer.scale.setScalar(quiet ? 0.42 : 1);
      placer.updateMatrix();
      mesh.setMatrixAt(index, placer.matrix);
      colour.set(mineralOf(song.mood.id).ground);
      mesh.setColorAt(index, quiet ? colour.lerp(night, 0.7) : colour);
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, [library, land, route]);
  return (
    <instancedMesh
      ref={beads}
      args={[undefined, undefined, library.songs.length]}
      onClick={(event: ThreeEvent<MouseEvent>) => {
        if (event.delta > 6 || event.instanceId === undefined) return;
        event.stopPropagation();
        pick(event.instanceId);
      }}
      onPointerMove={(event: ThreeEvent<PointerEvent>) => onHover?.(event.instanceId ?? null)}
      onPointerOut={() => onHover?.(null)}
    >
      <sphereGeometry args={[0.04, 10, 8]} />
      <meshBasicMaterial />
    </instancedMesh>
  );
}

/** Where a place inside the turned land is in the scene itself. The land is turned a quarter about its upright. */
const inScene = ([x, y, z]: Place): Place => [z, y, -x];

/**
 * Keeps the view on one place as a playlist is walked: when the place changes, the point the
 * view looks at glides there, and the viewer glides with it.
 */
function Follow({ at }: { at: Place }) {
  const controls = useThree((state) => state.controls) as unknown as {
    target: Vector3;
    update: () => void;
  } | null;
  const goal = useMemo(() => new Vector3(), []);
  const step = useMemo(() => new Vector3(), []);
  const invalidate = useThree((state) => state.invalidate);
  useLayoutEffect(() => {
    goal.set(...inScene(at));
    invalidate();
  }, [at, goal, invalidate]);
  useFrame(({ camera, invalidate: again }) => {
    if (!controls) return;
    step.subVectors(goal, controls.target);
    if (step.lengthSq() < 1e-6) return;
    step.multiplyScalar(calm() ? 1 : 0.08);
    controls.target.add(step);
    camera.position.add(step);
    controls.update();
    again();
  });
  return null;
}

/**
 * The land view: the one dark scene. A playlist that has been made is drawn across it as a path,
 * with a bead at each of its songs. Given a walk, the view closes in and follows the playlist
 * from song to song as it plays: the songs behind are bright, the ones ahead are faint.
 */
export function LandView({
  library,
  walk,
}: {
  library: Library;
  walk?: { songs: number[]; at: number };
}) {
  const focus = useExplorer((state) => state.song);
  const draft = useExplorer((state) => state.draft);
  const land = useMemo(() => landOf(library), [library]);
  const ground = useMemo(contoured, []);
  useEffect(() => () => ground.dispose(), [ground]);
  const dot = useRef<HTMLElement>(null);
  const tag = useRef<HTMLParagraphElement>(null);
  const hoverTag = useRef<HTMLParagraphElement>(null);
  const [hovered, setHovered] = useState<number | null>(null);
  const labels = useRef<(HTMLElement | null)[]>([]);
  const ends = useMemo(
    () =>
      AXES.map((_, i) => ({
        get current() {
          return labels.current[i] ?? null;
        },
      })),
    [],
  );
  const song = walk ? walk.songs[walk.at] : focus;
  const here = library.songs[song].raw_rtp;
  const route = walk?.songs ?? draft?.songs ?? null;
  const stops = useMemo(
    () =>
      (route ?? []).map((stop) =>
        onLand(land, library.songs[stop].raw_rtp.R, library.songs[stop].raw_rtp.T, 0.07),
      ),
    [route, library, land],
  );
  const path = useMemo(() => {
    if (!route || route.length < 2) return null;
    const points: Place[] = [];
    route.slice(1).forEach((next, i) => {
      const from = library.songs[route[i]].raw_rtp;
      const to = library.songs[next].raw_rtp;
      for (let step = i === 0 ? 0 : 1; step <= 12; step += 1)
        points.push(
          onLand(
            land,
            from.R + ((to.R - from.R) * step) / 12,
            from.T + ((to.T - from.T) * step) / 12,
            0.07,
          ),
        );
    });
    return points;
  }, [route, library, land]);
  const spot = onLand(land, here.R, here.T, 0.08);
  return (
    <div
      className="stage"
      onPointerMove={(event) => {
        if (!hoverTag.current) return;
        const box = event.currentTarget.getBoundingClientRect();
        hoverTag.current.style.transform = `translate(${event.clientX - box.left + 14 * scale()}px, ${event.clientY - box.top + 14 * scale()}px)`;
      }}
    >
      <Scene
        units={walk ? 2.3 : LAND_BOX}
        still
        touch
        flat={
          <p className="no-3d">
            This view needs 3D, which this device does not have. The shelf shows the same songs.
          </p>
        }
      >
        <Turn aboveGround />
        {walk && <Follow at={spot} />}
        {/* Turned a quarter, so a playlist that climbs in both Rhythm and Texture runs across the screen, not toward it. */}
        <group rotation={[0, Math.PI / 2, 0]}>
          <mesh geometry={land.geometry} material={ground} dispose={null} />
          <Songs library={library} land={land} route={walk?.songs} onHover={setHovered} />
          {/* The two directions the land is laid out in, drawn along its near edges and named at both ends. */}
          {!walk &&
            EDGES.map((edge, i) => (
              <Line
                key={i}
                points={edge}
                color="#f3f1eb"
                lineWidth={scale()}
                transparent
                opacity={0.55}
              />
            ))}
          {!walk && AXES.map((axis, i) => <Marker key={axis.text} at={axis.at} dot={ends[i]} />)}
          {path && <Line points={path} color="#f3f1eb" lineWidth={(walk ? 2.5 : 3.5) * scale()} />}
          {stops.map((stop, i) => (
            <mesh key={i} position={stop}>
              <sphereGeometry args={[walk ? 0.036 : 0.075, 14, 10]} />
              <meshBasicMaterial
                color="#f3f1eb"
                transparent
                opacity={walk && i > walk.at ? 0.4 : 1}
              />
            </mesh>
          ))}
          {/* On a walk the song list lies over one side of the land, so the name stands under its dot. */}
          <Marker at={spot} dot={dot} tag={tag} under={!!walk} />
        </group>
      </Scene>
      {!walk &&
        AXES.map((axis, i) => (
          <span
            key={axis.text}
            className={axis.name ? 'direction' : 'direction end'}
            ref={(element) => {
              labels.current[i] = element;
            }}
            aria-hidden
          >
            {axis.text}
          </span>
        ))}
      <i className="dot here" ref={dot} aria-hidden />
      <p className="tag" ref={tag} aria-hidden>
        {walk ? `${String(walk.at + 1).padStart(2, '0')} · ` : ''}
        {nameOf(library.songs[song])}
      </p>
      <p
        className="tag hover-tag"
        ref={hoverTag}
        aria-hidden
        hidden={hovered === null || hovered === song}
      >
        {hovered !== null && (
          <>
            {nameOf(library.songs[hovered])} · {library.songs[hovered].mood.label}
          </>
        )}
      </p>
    </div>
  );
}
