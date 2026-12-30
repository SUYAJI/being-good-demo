import { formatHex, interpolate } from 'culori';
import { Euler, Matrix4, Vector3 } from 'three';
import { BLOCK_CENTRE, type Library, type Stone } from '../library';

/**
 * Stones drawn flat, as plain shapes. The shelf, the poster and any device without 3D use these.
 * A stone has no dents, so the faces turned toward the viewer never overlap and can be drawn as they come.
 */
export type Facet = { points: string; shade: number };

/** The same view the 3D scenes take, and the same turn a stone shown alone is given. */
const VIEW = new Matrix4()
  .lookAt(new Vector3(26, 22, 48), new Vector3(), new Vector3(0, 1, 0))
  .invert();
const TURN = new Matrix4().makeRotationFromEuler(new Euler(0.42, 0.6, 0.12));
const LIGHT = new Vector3(-6, 14, 8).normalize();

const a = new Vector3();
const b = new Vector3();
const normal = new Vector3();

/** The faces of one solid that face the viewer, in view space, y down. */
function facets(
  corners: Vector3[],
  faces: number[][],
  scale: number,
  shift: [number, number],
): Facet[] {
  const seen = corners.map((corner) => corner.clone().applyMatrix4(VIEW));
  const out: Facet[] = [];
  for (const face of faces) {
    a.subVectors(corners[face[1]], corners[face[0]]);
    b.subVectors(corners[face[2]], corners[face[0]]);
    normal.crossVectors(a, b).normalize();
    const lit = Math.max(0, normal.dot(LIGHT));
    if (normal.clone().transformDirection(VIEW).z <= 0) continue;
    out.push({
      points: face
        .map(
          (at) =>
            `${(seen[at].x * scale + shift[0]).toFixed(2)},${(-seen[at].y * scale + shift[1]).toFixed(2)}`,
        )
        .join(' '),
      shade: 0.74 + 0.3 * lit + 0.06 * normal.y,
    });
  }
  return out;
}

const glyphs = new WeakMap<Stone, Facet[]>();
/** One stone alone, sized to fit a square that runs from -1 to 1. */
export function glyphOf(stone: Stone): Facet[] {
  const known = glyphs.get(stone);
  if (known) return known;
  const count = stone.corners.length / 3;
  const middle = new Vector3();
  const corners = Array.from(
    { length: count },
    (_, i) => new Vector3(...stone.corners.slice(i * 3, i * 3 + 3)),
  );
  for (const corner of corners) middle.addScaledVector(corner, 1 / count);
  let reach = 0;
  for (const corner of corners) reach = Math.max(reach, corner.sub(middle).length());
  for (const corner of corners) corner.multiplyScalar(1 / reach).applyMatrix4(TURN);
  const made = facets(corners, stone.faces, 1, [0, 0]);
  glyphs.set(stone, made);
  return made;
}

export type Placed = { stone: number; facets: Facet[]; at: [number, number] };
/**
 * Several stones where they sit in the block, fitted to a box of the given size. They come back
 * farthest first. Each stone is the part of the block nearest its own song, so sorting by where
 * the songs are along the line of sight is always the right drawing order.
 */
export function inPlace(
  library: Library,
  stones: number[],
  width: number,
  height: number,
): Placed[] {
  const solids = stones.map((stone) => {
    const { corners } = library.stones[stone];
    return {
      stone,
      corners: Array.from(
        { length: corners.length / 3 },
        (_, i) =>
          new Vector3(
            corners[i * 3] - BLOCK_CENTRE,
            corners[i * 3 + 1] - BLOCK_CENTRE,
            corners[i * 3 + 2] - BLOCK_CENTRE,
          ),
      ),
    };
  });
  let left = Infinity;
  let right = -Infinity;
  let top = -Infinity;
  let bottom = Infinity;
  for (const solid of solids)
    for (const corner of solid.corners) {
      a.copy(corner).applyMatrix4(VIEW);
      left = Math.min(left, a.x);
      right = Math.max(right, a.x);
      bottom = Math.min(bottom, a.y);
      top = Math.max(top, a.y);
    }
  const scale = Math.min(width / (right - left || 1), height / (top - bottom || 1));
  const shift: [number, number] = [
    width / 2 - ((left + right) / 2) * scale,
    height / 2 + ((top + bottom) / 2) * scale,
  ];
  const depth = (stone: number) => {
    const { R, T, P } = library.songs[stone].raw_rtp;
    return a.set(R - BLOCK_CENTRE, P - BLOCK_CENTRE, T - BLOCK_CENTRE).applyMatrix4(VIEW).z;
  };
  return solids
    .map((solid) => {
      const [x, y, z] = library.middles[solid.stone];
      a.set(x, y, z).applyMatrix4(VIEW);
      return {
        stone: solid.stone,
        facets: facets(solid.corners, library.stones[solid.stone].faces, scale, shift),
        at: [a.x * scale + shift[0], -a.y * scale + shift[1]] as [number, number],
      };
    })
    .sort((one, other) => depth(one.stone) - depth(other.stone));
}

/** Where a place in the block lands on a flat page, seen from the same side as the 3D scenes. */
export function seen(x: number, y: number, z: number): [number, number] {
  a.set(x, y, z).applyMatrix4(VIEW);
  return [a.x, -a.y];
}

const tints = new Map<string, string>();
/** A face's colour: the stone's colour, darker or lighter by how the light falls on it. */
export function tint(colour: string, shade: number) {
  const step = Math.round(shade * 20);
  const key = `${colour}/${step}`;
  let made = tints.get(key);
  if (!made) {
    const by = step / 20;
    made =
      formatHex(
        by < 1
          ? interpolate([colour, '#000000'], 'oklab')((1 - by) * 0.75)
          : interpolate([colour, '#ffffff'], 'oklab')((by - 1) * 0.75),
      ) ?? colour;
    tints.set(key, made);
  }
  return made;
}
