import { Line } from '@react-three/drei';
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react';
import {
  BufferAttribute,
  BufferGeometry,
  Color,
  MeshStandardMaterial,
  Object3D,
  Vector3,
  type Group,
  type InstancedMesh,
} from 'three';
import { BLOCK_CENTRE, nameOf, type Library, type Place } from '../library';
import { calm } from '../motion';
import { NIGHT, mineralOf, paleOf } from '../palette';
import { Marker, Turn } from '../scene/Marker';
import { Scene } from '../scene/Stone';
import { scale, useNarrow } from '../screen';
import { useExplorer, useSounding } from '../store';

const GRID = 88;
const HALF = 2.25;
/** How much taller than true the land is drawn, so its levels can be read. */
const LIFT = 1.7;

type Land = {
  geometry: BufferGeometry;
  heightAt: (r: number, t: number) => number;
  /** The lowest and highest the ground goes, as levels of Pitch. */
  lowest: number;
  highest: number;
};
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
  const land = {
    geometry,
    heightAt,
    lowest: heights.reduce((least, height) => Math.min(least, height), Infinity),
    highest: heights.reduce((most, height) => Math.max(most, height), -Infinity),
  };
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
const PALE = '#f3f1eb';

/** The room the whole land and its three named edges need, across and up, when it is seen as it first appears. */
const LAND_BOX: [number, number] = [7.7, 4.9];
/** A narrow screen keeps more room around the land, since the words along its edges do not shrink with it. */
const LAND_BOX_NARROW: [number, number] = [9.2, 5.4];
/** Seen whole, the land sits a little above the middle of its stage, clear of the title in the lower corner. */
const WHOLE_AT: Place = [0, -0.55, 0];
/**
 * How much of the land is in view, across the screen's shorter side, once the view has closed in
 * on a song: as many times the reach of its named neighbours, kept between a closest and a widest.
 * Where songs crowd together the view comes in closer, so they can still be told apart.
 */
const REACHES = 5.5;
const CLOSEST = 1.15;
const WIDEST = 3.4;
const WALKING = 2.3;
/** How many of the nearest songs are named when the view has closed in. */
const NAMED = 8;

const OUT = HALF + 0.3;
const FAR = OUT + 0.36;
/** How far out the upright scale stands: just off the land's own left corner. */
const CORNER = HALF + 0.12;
const levelOf = (pitch: number) => (pitch - BLOCK_CENTRE) * LIFT;

/**
 * The land's three scales, drawn just outside it: Rhythm and Texture along its two near edges
 * and Pitch as an upright at its left corner. They are the same three the block has. Each is
 * named, with a word at either end. The land is turned a quarter in the scene, so the edges
 * nearest the viewer are these two.
 */
function scalesOf(land: Land) {
  const floor = levelOf(land.lowest) - 0.18;
  const top = levelOf(land.highest) + 0.12;
  const lines: Place[][] = [
    [
      [-HALF, floor, OUT],
      [HALF, floor, OUT],
    ],
    [
      [-OUT, floor, -HALF],
      [-OUT, floor, HALF],
    ],
    [
      [-CORNER, floor, -CORNER],
      [-CORNER, top, -CORNER],
    ],
  ];
  const words: { text: string; at: Place; name?: boolean }[] = [
    { text: 'Rhythm', at: [0, floor, FAR], name: true },
    { text: 'still', at: [-2.0, floor, FAR] },
    { text: 'driving', at: [2.0, floor, FAR] },
    { text: 'Texture', at: [-FAR, floor, 0], name: true },
    { text: 'sparse', at: [-FAR, floor, -2.0] },
    { text: 'dense', at: [-FAR, floor, 2.0] },
    { text: 'Pitch', at: [-CORNER - 0.3, (floor + top) / 2, -CORNER - 0.3], name: true },
    { text: 'low', at: [-CORNER - 0.24, floor + 0.12, -CORNER - 0.24] },
    { text: 'high', at: [-CORNER - 0.24, top, -CORNER - 0.24] },
  ];
  return { floor, top, lines, words };
}

/**
 * Every song as a small bead on the land, in its mood's colour. Given a set of songs to bring
 * forward, those are drawn larger and the rest step back, smaller and sunk toward the dark.
 */
function Songs({
  library,
  land,
  forward,
  drawn = 1,
  onPick,
  onHover,
}: {
  library: Library;
  land: Land;
  forward: Set<number> | null;
  /** How large the beads are drawn. Closed in on a crowd they are drawn smaller, so they stay apart. */
  drawn?: number;
  onPick: (song: number) => void;
  onHover: (song: number | null) => void;
}) {
  const beads = useRef<InstancedMesh>(null);
  const invalidate = useThree((state) => state.invalidate);
  useLayoutEffect(() => {
    const mesh = beads.current;
    if (!mesh) return;
    const placer = new Object3D();
    const colour = new Color();
    library.songs.forEach((song, index) => {
      const quiet = forward !== null && !forward.has(index);
      placer.position.set(...onLand(land, song.raw_rtp.R, song.raw_rtp.T));
      placer.scale.setScalar((forward === null ? 1 : quiet ? 0.45 : 1.25) * drawn);
      placer.updateMatrix();
      mesh.setMatrixAt(index, placer.matrix);
      colour.set(mineralOf(song.mood.id).ground);
      mesh.setColorAt(index, quiet ? colour.lerp(night, 0.68) : colour);
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    invalidate();
  }, [library, land, forward, drawn, invalidate]);
  return (
    <instancedMesh
      ref={beads}
      args={[undefined, undefined, library.songs.length]}
      onClick={(event: ThreeEvent<MouseEvent>) => {
        if (event.delta > 6 || event.instanceId === undefined) return;
        event.stopPropagation();
        onPick(event.instanceId);
      }}
      // While the land is being dragged, the songs passing under the pointer are not being pointed at.
      onPointerMove={(event: ThreeEvent<PointerEvent>) =>
        onHover(event.buttons ? null : (event.instanceId ?? null))
      }
      onPointerOut={() => onHover(null)}
    >
      <sphereGeometry args={[0.04, 12, 10]} />
      <meshBasicMaterial />
    </instancedMesh>
  );
}

/** Where a place inside the turned land is in the scene itself. The land is turned a quarter about its upright. */
const inScene = ([x, y, z]: Place): Place => [z, y, -x];

/**
 * Where the view looks and how close it stands. Closed in, it glides to the song and nearer to
 * the ground. Let go, it glides back to the whole land. The visitor taking hold of the view ends
 * a glide at once, so the view never fights the hand that is turning it.
 */
function Framing({
  at,
  close,
  units,
  box,
}: {
  at: Place;
  close: boolean;
  units: number;
  box: [number, number];
}) {
  const controls = useThree((state) => state.controls) as unknown as {
    target: Vector3;
    update: () => void;
    addEventListener: (type: string, heard: () => void) => void;
    removeEventListener: (type: string, heard: () => void) => void;
  } | null;
  const size = useThree((state) => state.size);
  const invalidate = useThree((state) => state.invalidate);
  const goal = useMemo(() => new Vector3(), []);
  const step = useMemo(() => new Vector3(), []);
  const gliding = useRef(false);
  const [x, y, z] = at;
  const zoom = close
    ? Math.min(size.height, size.width * 1.2) / units
    : Math.min(size.width / box[0], size.height / box[1]);
  useLayoutEffect(() => {
    if (close) goal.set(...inScene([x, y, z]));
    else goal.set(...WHOLE_AT);
    gliding.current = true;
    invalidate();
  }, [x, y, z, close, zoom, goal, invalidate]);
  useEffect(() => {
    if (!controls) return;
    const taken = () => {
      gliding.current = false;
    };
    controls.addEventListener('start', taken);
    return () => controls.removeEventListener('start', taken);
  }, [controls]);
  useFrame(({ camera, invalidate: again }) => {
    if (!controls || !gliding.current) return;
    step.subVectors(goal, controls.target);
    const further = zoom - camera.zoom;
    if (step.lengthSq() < 1e-6 && Math.abs(further) < zoom * 0.002) {
      gliding.current = false;
      return;
    }
    const ease = calm() ? 1 : 0.1;
    step.multiplyScalar(ease);
    controls.target.add(step);
    camera.position.add(step);
    camera.zoom += further * ease;
    camera.updateProjectionMatrix();
    controls.update();
    again();
  });
  return null;
}

type Box = [number, number, number, number];

/**
 * Names for the songs around the selected one. Where songs crowd together their names cannot
 * stand beside them, so the names are set out in a column to either side of the cluster, in the
 * order the songs appear from top to bottom, each joined to its song by a thin line. Each name
 * is an ordinary button on the page, moved every frame to where it belongs.
 */
function Names({
  centre,
  places,
  names,
  leaders,
  clear,
}: {
  centre: Place;
  places: Place[];
  names: RefObject<(HTMLElement | null)[]>;
  leaders: RefObject<(SVGLineElement | null)[]>;
  clear: RefObject<HTMLElement | null>[];
}) {
  const anchor = useRef<Group>(null);
  const spot = useMemo(() => new Vector3(), []);
  useFrame(({ camera, size }) => {
    const host = names.current.find((name) => name)?.offsetParent;
    if (!anchor.current || !host || !places.length) return;
    anchor.current.updateWorldMatrix(true, false);
    // As for every mark placed from a scene: the camera as it is in the frame being drawn.
    camera.updateMatrixWorld();
    const world = anchor.current.matrixWorld;
    const seen = (place: Place): [number, number] => {
      spot.set(place[0], place[1], place[2]).applyMatrix4(world).project(camera);
      return [((spot.x + 1) / 2) * size.width, ((1 - spot.y) / 2) * size.height];
    };
    const frame = host.getBoundingClientRect();
    const kept: Box[] = [];
    for (const one of clear) {
      const element = one.current;
      if (!element || element.hidden) continue;
      const box = element.getBoundingClientRect();
      kept.push([
        box.left - frame.left,
        box.top - frame.top,
        box.right - frame.left,
        box.bottom - frame.top,
      ]);
    }
    const [middle] = seen(centre);
    const points = places.map((place, i) => ({ i, at: seen(place) }));
    const reach = 46 * scale();
    for (const side of [-1, 1]) {
      const mine = points
        .filter((point) => (point.at[0] < middle ? -1 : 1) === side)
        .sort((a, b) => a.at[1] - b.at[1]);
      if (!mine.length) continue;
      const across = mine.map((point) => point.at[0]);
      const edge =
        side > 0 ? Math.max(middle, ...across) + reach : Math.min(middle, ...across) - reach;
      let next = 6;
      for (const point of mine) {
        const name = names.current[point.i];
        if (!name) continue;
        const width = name.offsetWidth;
        const height = name.offsetHeight;
        const left = side > 0 ? Math.min(edge, size.width - width - 6) : Math.max(6, edge - width);
        let top = Math.max(next, point.at[1] - height / 2);
        for (const box of kept)
          if (
            left < box[2] + 6 &&
            left + width > box[0] - 6 &&
            top < box[3] + 4 &&
            top + height > box[1] - 4
          )
            top = box[3] + 6;
        top = Math.min(top, size.height - height - 6);
        next = top + height + 4 * scale();
        name.style.transform = `translate(${left}px, ${top}px)`;
        const line = leaders.current[point.i];
        if (!line) continue;
        line.setAttribute('x1', point.at[0].toFixed(1));
        line.setAttribute('y1', point.at[1].toFixed(1));
        line.setAttribute('x2', (side > 0 ? left : left + width).toFixed(1));
        line.setAttribute('y2', (top + height / 2).toFixed(1));
      }
    }
  });
  return <group ref={anchor} />;
}

/**
 * The land view: the one dark scene. Rhythm and Texture place a song on it, and the ground is as
 * high as the Pitch of the songs around each place.
 *
 * Seen whole, the selected song is marked and its three scores are drawn onto the land's three
 * scales. Choosing a song closes the view in on it: the rest step back, and its nearest songs
 * are named and can be chosen in turn.
 *
 * Given a walk, it is a playlist's own view: it follows the playlist from song to song as it
 * plays, and choosing a song on the route plays the playlist from there.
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
  const pick = useExplorer((state) => state.pick);
  const playDraft = useExplorer((state) => state.playDraft);
  const sounding = useSounding();
  const land = useMemo(() => landOf(library), [library]);
  const scales = useMemo(() => scalesOf(land), [land]);
  const ground = useMemo(contoured, []);
  useEffect(() => () => ground.dispose(), [ground]);
  const [close, setClose] = useState(false);
  const narrow = useNarrow();
  const box = narrow ? LAND_BOX_NARROW : LAND_BOX;
  const [hovered, setHovered] = useState<number | null>(null);
  const dot = useRef<HTMLElement>(null);
  const tag = useRef<HTMLParagraphElement>(null);
  const playingDot = useRef<HTMLElement>(null);
  const playingTag = useRef<HTMLParagraphElement>(null);
  const hoverTag = useRef<HTMLParagraphElement>(null);
  const words = useRef<(HTMLElement | null)[]>([]);
  const wordRefs = useMemo(
    () =>
      Array.from({ length: 12 }, (_, i) => ({
        get current() {
          return words.current[i] ?? null;
        },
      })),
    [],
  );
  const names = useRef<(HTMLElement | null)[]>([]);
  const leaders = useRef<(SVGLineElement | null)[]>([]);
  const point = (index: number | null) => {
    setHovered(index);
    useExplorer.setState({ pointed: index });
  };
  useEffect(() => () => useExplorer.setState({ pointed: null }), []);
  // The scales belong to the whole land. Closed in on one song they are out of sight, and are not drawn.
  const ruled = !walk && !close;
  const song = walk ? walk.songs[walk.at] : focus;
  const here = library.songs[song].raw_rtp;
  const route = walk?.songs ?? draft?.songs ?? null;
  // The songs nearest the selected one on the land, which is to say nearest in Rhythm and Texture.
  const around = useMemo(() => {
    if (walk || !close) return { songs: [] as number[], reach: 0 };
    const ranked = library.songs
      .map((item, index) => ({
        index,
        apart: Math.hypot(item.raw_rtp.R - here.R, item.raw_rtp.T - here.T),
      }))
      .filter((item) => item.index !== song)
      .sort((a, b) => a.apart - b.apart)
      .slice(0, NAMED);
    return { songs: ranked.map((item) => item.index), reach: ranked.at(-1)?.apart ?? 0 };
  }, [library, walk, close, song, here.R, here.T]);
  const nearest = around.songs;
  const nearUnits = Math.min(WIDEST, Math.max(CLOSEST, around.reach * REACHES));
  const forward = useMemo(
    () => (walk ? new Set(walk.songs) : close ? new Set([song, ...nearest]) : null),
    [walk, close, song, nearest],
  );
  const placeOf = (index: number, lift = 0.07) =>
    onLand(land, library.songs[index].raw_rtp.R, library.songs[index].raw_rtp.T, lift);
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
  // The selected song's Rhythm and Texture, drawn as two lines over the ground from the song to
  // the scale each is read on. Its own Pitch is marked on the upright.
  const guides = useMemo(() => {
    const across: Place[] = [];
    const along: Place[] = [];
    for (let step = 0; step <= 16; step += 1) {
      const t = here.T + ((BLOCK_CENTRE + HALF - here.T) * step) / 16;
      const r = here.R + ((BLOCK_CENTRE - HALF - here.R) * step) / 16;
      across.push(onLand(land, here.R, t, 0.03));
      along.push(onLand(land, r, here.T, 0.03));
    }
    const rhythmAt: Place = [here.R - BLOCK_CENTRE, scales.floor, OUT];
    const textureAt: Place = [-OUT, scales.floor, here.T - BLOCK_CENTRE];
    // A song can sit higher or lower than any ground on the land. Its mark then stands at the end
    // of the upright, with its true score written on it.
    const own = library.songs[song].raw_rtp.P;
    const pitchAt: Place = [
      -CORNER,
      levelOf(Math.min(land.highest + 0.07, Math.max(land.lowest - 0.1, own))),
      -CORNER,
    ];
    return {
      across: [...across, rhythmAt],
      along: [...along, textureAt],
      values: [rhythmAt, textureAt, pitchAt],
    };
  }, [land, scales.floor, here.R, here.T, library, song]);
  const valueRefs = useMemo(() => wordRefs.slice(9), [wordRefs]);
  const choose = (index: number) => {
    if (!walk) {
      pick(index);
      setClose(true);
      return;
    }
    // On a playlist's own land, choosing one of its songs plays the playlist from that song.
    const stop = walk.songs.indexOf(index);
    if (stop >= 0) playDraft(stop);
  };
  const playingElsewhere = !walk && sounding !== null && sounding !== song ? sounding : null;
  const scores = library.songs[song].raw_rtp;
  return (
    <div
      className="stage land-stage"
      onPointerMove={(event) => {
        const label = hoverTag.current;
        if (!label) return;
        const frame = event.currentTarget.getBoundingClientRect();
        const reach = 14 * scale();
        let left = event.clientX - frame.left + reach;
        let top = event.clientY - frame.top + reach;
        // The name under the pointer keeps clear of the selected song's own mark and name.
        for (const kept of [tag.current, dot.current]) {
          if (!kept) continue;
          const box = kept.getBoundingClientRect();
          const overlaps =
            left < box.right - frame.left + 6 &&
            left + label.offsetWidth > box.left - frame.left - 6 &&
            top < box.bottom - frame.top + 6 &&
            top + label.offsetHeight > box.top - frame.top - 6;
          if (overlaps) {
            left = event.clientX - frame.left - reach - label.offsetWidth;
            top = event.clientY - frame.top - reach - label.offsetHeight;
          }
        }
        label.style.transform = `translate(${Math.max(4, left)}px, ${Math.max(4, top)}px)`;
      }}
    >
      <Scene
        units={walk ? WALKING : box}
        still
        touch
        flat={
          <p className="no-3d">
            This view needs 3D, which this device does not have. The shelf shows the same songs.
          </p>
        }
      >
        <Turn aboveGround />
        <Framing
          at={spot}
          close={walk ? true : close}
          units={walk ? WALKING : nearUnits}
          box={box}
        />
        {/* Turned a quarter, so a playlist that climbs in both Rhythm and Texture runs across the screen, not toward it. */}
        <group rotation={[0, Math.PI / 2, 0]}>
          <mesh geometry={land.geometry} material={ground} dispose={null} />
          <Songs
            library={library}
            land={land}
            forward={forward}
            drawn={walk || !close ? 1 : Math.min(1, Math.max(0.42, nearUnits / 2.6))}
            onPick={choose}
            onHover={point}
          />
          {ruled &&
            scales.lines.map((line, i) => (
              <Line
                key={i}
                points={line}
                color={PALE}
                lineWidth={scale()}
                transparent
                opacity={0.55}
              />
            ))}
          {ruled &&
            scales.words.map((word, i) => (
              <Marker key={word.text} at={word.at} dot={wordRefs[i]} />
            ))}
          {ruled && (
            <>
              <Line
                points={guides.across}
                color={PALE}
                lineWidth={1.5 * scale()}
                dashed
                dashSize={0.06}
                gapSize={0.05}
              />
              <Line
                points={guides.along}
                color={PALE}
                lineWidth={1.5 * scale()}
                dashed
                dashSize={0.06}
                gapSize={0.05}
              />
              {guides.values.map((at, i) => (
                <Marker key={i} at={at} dot={valueRefs[i]} />
              ))}
            </>
          )}
          {path && (
            <Line
              points={path}
              color={PALE}
              lineWidth={(walk ? 2.5 : 2) * scale()}
              transparent
              opacity={walk ? 1 : 0.7}
            />
          )}
          {stops.map((stop, i) => (
            <mesh key={i} position={stop}>
              <sphereGeometry args={[walk ? 0.036 : 0.05, 14, 10]} />
              <meshBasicMaterial color={PALE} transparent opacity={walk && i > walk.at ? 0.4 : 1} />
            </mesh>
          ))}
          {/* On a walk the song list lies over one side of the land, so the name stands under its dot. */}
          <Marker at={spot} dot={dot} tag={tag} under={!!walk || close} />
          {playingElsewhere !== null && (
            <Marker at={placeOf(playingElsewhere, 0.08)} dot={playingDot} tag={playingTag} />
          )}
          <Names
            centre={spot}
            places={nearest.map((index) => placeOf(index))}
            names={names}
            leaders={leaders}
            clear={[tag, playingTag]}
          />
        </group>
      </Scene>
      {!walk && (
        <div className="stage-tools">
          <div className="tabs inline" role="group" aria-label="How much of the land shows">
            <button aria-pressed={close} onClick={() => setClose(true)}>
              Around this song
            </button>
            <button aria-pressed={!close} onClick={() => setClose(false)}>
              Whole land
            </button>
          </div>
        </div>
      )}
      {ruled &&
        scales.words.map((word, i) => (
          <span
            key={word.text}
            className={word.name ? 'direction' : 'direction end'}
            ref={(element) => {
              words.current[i] = element;
            }}
            aria-hidden
          >
            {word.text}
          </span>
        ))}
      {ruled &&
        (['R', 'T', 'P'] as const).map((quality, i) => (
          <span
            key={quality}
            className="direction value"
            ref={(element) => {
              words.current[9 + i] = element;
            }}
            aria-hidden
          >
            {scores[quality].toFixed(1)}
          </span>
        ))}
      <svg className="leaders" aria-hidden>
        {nearest.map((index, i) => (
          <line
            key={index}
            ref={(element) => {
              leaders.current[i] = element;
            }}
          />
        ))}
      </svg>
      {nearest.map((index, i) => (
        <button
          key={index}
          className={hovered === index ? 'near-name hot' : 'near-name'}
          ref={(element) => {
            names.current[i] = element;
          }}
          onClick={() => choose(index)}
        >
          {nameOf(library.songs[index])}
        </button>
      ))}
      <i className={sounding === song ? 'dot here sounding' : 'dot here'} ref={dot} aria-hidden />
      <p className="tag" ref={tag} aria-hidden>
        {walk ? `${String(walk.at + 1).padStart(2, '0')} · ` : ''}
        {nameOf(library.songs[song])}
      </p>
      {playingElsewhere !== null && (
        <>
          <i className="dot playing sounding" ref={playingDot} aria-hidden />
          <p className="tag playing-tag" ref={playingTag} aria-hidden>
            Playing · {nameOf(library.songs[playingElsewhere])}
          </p>
        </>
      )}
      <p
        className="tag hover-tag"
        ref={hoverTag}
        aria-hidden
        hidden={hovered === null || hovered === song || nearest.includes(hovered)}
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
