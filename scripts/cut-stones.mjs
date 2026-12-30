// Cuts the library into stones and writes public/data/stones.json.
//
// The library is one block: every recording sits at the place its Rhythm, Pitch and Texture
// give it. A recording's stone is the part of the block nearer to it than to any other
// recording. The stones fill the block with no gaps, and this script checks that they do.
//
// Run it again whenever scene.json changes:  node scripts/cut-stones.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const LO = 0.75;
const HI = 5.25;
const EPS = 1e-7;

const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const scale = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const length = (a) => Math.hypot(a[0], a[1], a[2]);
const unit = (a) => scale(a, 1 / (length(a) || 1));
const middleOf = (points) => scale(points.reduce(add, [0, 0, 0]), 1 / points.length);

// Rhythm runs left to right, Pitch runs up, Texture runs front to back.
const place = (record) => [record.raw_rtp.R, record.raw_rtp.P, record.raw_rtp.T];

function block() {
  const corner = (i, j, k) => [i ? HI : LO, j ? HI : LO, k ? HI : LO];
  const side = (ring) => ({ points: ring.map((c) => corner(...c)), beyond: null });
  return [
    side([
      [0, 0, 0],
      [0, 0, 1],
      [0, 1, 1],
      [0, 1, 0],
    ]),
    side([
      [1, 0, 0],
      [1, 1, 0],
      [1, 1, 1],
      [1, 0, 1],
    ]),
    side([
      [0, 0, 0],
      [1, 0, 0],
      [1, 0, 1],
      [0, 0, 1],
    ]),
    side([
      [0, 1, 0],
      [0, 1, 1],
      [1, 1, 1],
      [1, 1, 0],
    ]),
    side([
      [0, 0, 0],
      [0, 1, 0],
      [1, 1, 0],
      [1, 0, 0],
    ]),
    side([
      [0, 0, 1],
      [1, 0, 1],
      [1, 1, 1],
      [0, 1, 1],
    ]),
  ];
}

/** Keeps the part of a solid on the near side of a flat cut, and closes the opening with a new face. */
function slice(faces, normal, offset, beyond) {
  const kept = [];
  const rim = [];
  for (const face of faces) {
    const points = [];
    face.points.forEach((a, i) => {
      const b = face.points[(i + 1) % face.points.length];
      const da = dot(normal, a) - offset;
      const db = dot(normal, b) - offset;
      if (da <= EPS) points.push(a);
      if ((da < -EPS && db > EPS) || (da > EPS && db < -EPS)) {
        const crossing = add(a, scale(sub(b, a), da / (da - db)));
        points.push(crossing);
        rim.push(crossing);
      }
    });
    if (points.length >= 3) kept.push({ ...face, points });
  }
  const corners = rim.filter((p, i) => rim.findIndex((q) => length(sub(p, q)) < 1e-5) === i);
  if (corners.length < 3) return kept;
  const n = unit(normal);
  const middle = middleOf(corners);
  const u = unit(cross(n, Math.abs(n[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0]));
  const v = cross(n, u);
  const angle = (p) => Math.atan2(dot(sub(p, middle), v), dot(sub(p, middle), u));
  kept.push({ points: [...corners].sort((a, b) => angle(a) - angle(b)), beyond });
  return kept;
}

function cut(record, records) {
  const here = place(record);
  // Nearest first, so most of the cutting is done early and later cuts find little left to remove.
  const others = records
    .filter((other) => length(sub(place(other), here)) > 1e-4)
    .sort((a, b) => length(sub(place(a), here)) - length(sub(place(b), here)));
  let faces = block();
  for (const other of others) {
    const normal = sub(place(other), here);
    faces = slice(
      faces,
      normal,
      dot(normal, scale(add(here, place(other)), 0.5)),
      records.indexOf(other),
    );
  }
  return faces;
}

function volume(faces) {
  const middle = middleOf(faces.flatMap((face) => face.points));
  let total = 0;
  for (const face of faces)
    for (let i = 1; i < face.points.length - 1; i += 1)
      total +=
        Math.abs(
          dot(
            sub(face.points[0], middle),
            cross(sub(face.points[i], middle), sub(face.points[i + 1], middle)),
          ),
        ) / 6;
  return total;
}

/** One stone as a short list of corners and faces that point to them. Every face is wound to face outward. */
function pack(faces) {
  const round = (n) => Math.round(n * 1e4) / 1e4;
  const centre = middleOf(faces.flatMap((face) => face.points));
  const corners = [];
  const indexOf = (point) => {
    const found = corners.findIndex((c) => length(sub(c, point)) < 1e-5);
    return found >= 0 ? found : corners.push(point) - 1;
  };
  const packed = faces.map((face) => {
    const normal = cross(sub(face.points[1], face.points[0]), sub(face.points[2], face.points[0]));
    const outward = dot(normal, sub(middleOf(face.points), centre)) >= 0;
    const ring = (outward ? face.points : [...face.points].reverse()).map(indexOf);
    return { ring, beyond: face.beyond };
  });
  return {
    corners: corners.flat().map(round),
    faces: packed.map((face) => face.ring),
    // For each face: where in scene.records the recording on its other side is, or -1 where
    // the face is the outside of the block.
    beyond: packed.map((face) => (face.beyond === null ? -1 : face.beyond)),
  };
}

const dataDir = new URL('../public/data/', import.meta.url);
const scene = JSON.parse(readFileSync(new URL('scene.json', dataDir), 'utf8'));
// One stone for each recording, in the same order as scene.records.
const stones = [];
let filled = 0;
for (const record of scene.records) {
  const faces = cut(record, scene.records);
  filled += volume(faces);
  stones.push(pack(faces));
}

const whole = (HI - LO) ** 3;
if (Math.abs(filled - whole) > 0.05)
  throw new Error(
    `The stones fill ${filled.toFixed(3)} of a block of ${whole.toFixed(3)}. They should fill it.`,
  );

const out = {
  schema_id: 'bg.explorer-stones.v1',
  scene_revision: scene.revision,
  block: [LO, HI],
  stones,
};
writeFileSync(fileURLToPath(new URL('stones.json', dataDir)), JSON.stringify(out));
console.log(
  `${scene.records.length} stones cut. They fill ${filled.toFixed(2)} of the block's ${whole.toFixed(2)}.`,
);
