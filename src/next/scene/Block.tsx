import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo, useRef, type RefObject } from 'react';
import {
  BufferAttribute,
  BufferGeometry,
  Color,
  DataTexture,
  FloatType,
  LineBasicMaterial,
  Matrix4,
  MeshStandardMaterial,
  Ray,
  RedFormat,
  Vector3,
  Vector4,
  type Material,
  type Mesh,
} from 'three';
import { BLOCK_CENTRE, type Library } from '../library';

/**
 * How one stone is drawn: its colour, and when it shows. `behind` shows only while the whole
 * stone lies behind the cut, so it can never cover the stone the block is opened to. `cut` shows
 * while its middle lies behind the cut. `always` shows whatever the cut.
 */
export type Look = { colour: string; shown: 'hidden' | 'behind' | 'cut' | 'always' };
const SHOWN = { hidden: 0, behind: 1, cut: 2, always: 3 };

type Parts = {
  faces: BufferGeometry;
  edges: BufferGeometry;
  /** Where each stone's corners begin in the faces and in the edges. One longer than the stones. */
  faceSpan: Uint32Array;
  edgeSpan: Uint32Array;
};
const built = new WeakMap<Library, Parts>();

/**
 * Every stone in the library as two drawings, one of faces and one of edges, so the whole block
 * costs the graphics card two calls however many stones it has. Each corner remembers which stone
 * it belongs to and where that stone's middle is, which is what lets a stone grow, spread or hide.
 */
function partsOf(library: Library): Parts {
  const known = built.get(library);
  if (known) return known;
  const face = { position: [] as number[], middle: [] as number[], order: [] as number[] };
  const edge = { position: [] as number[], middle: [] as number[], order: [] as number[] };
  const faceSpan = [0];
  const edgeSpan = [0];
  const corner = (into: typeof face, stone: number, at: number) => {
    const { corners } = library.stones[stone];
    into.position.push(
      corners[at * 3] - BLOCK_CENTRE,
      corners[at * 3 + 1] - BLOCK_CENTRE,
      corners[at * 3 + 2] - BLOCK_CENTRE,
    );
    into.middle.push(...library.middles[stone]);
    into.order.push(stone);
  };
  library.stones.forEach((stone, index) => {
    const drawn = new Set<number>();
    for (const side of stone.faces) {
      for (let i = 1; i < side.length - 1; i += 1) {
        for (const at of [side[0], side[i], side[i + 1]]) corner(face, index, at);
      }
      side.forEach((from, i) => {
        const to = side[(i + 1) % side.length];
        const key = Math.min(from, to) * 4096 + Math.max(from, to);
        if (drawn.has(key)) return;
        drawn.add(key);
        corner(edge, index, from);
        corner(edge, index, to);
      });
    }
    faceSpan.push(face.order.length);
    edgeSpan.push(edge.order.length);
  });
  const geometry = (from: typeof face, coloured: boolean) => {
    const made = new BufferGeometry();
    made.setAttribute('position', new BufferAttribute(new Float32Array(from.position), 3));
    made.setAttribute('aMiddle', new BufferAttribute(new Float32Array(from.middle), 3));
    made.setAttribute('aOrder', new BufferAttribute(new Float32Array(from.order), 1));
    made.setAttribute('aRank', new BufferAttribute(new Float32Array(from.order), 1));
    made.setAttribute(
      'aShown',
      new BufferAttribute(new Float32Array(from.order.length).fill(SHOWN.always), 1),
    );
    if (coloured)
      made.setAttribute('color', new BufferAttribute(new Float32Array(from.position.length), 3));
    return made;
  };
  const parts: Parts = {
    faces: geometry(face, true),
    edges: geometry(edge, false),
    faceSpan: Uint32Array.from(faceSpan),
    edgeSpan: Uint32Array.from(edgeSpan),
  };
  built.set(library, parts);
  return parts;
}

const colour = new Color();
function paint(parts: Parts, looks: Look[]) {
  const tint = parts.faces.getAttribute('color') as BufferAttribute;
  const faceShown = parts.faces.getAttribute('aShown') as BufferAttribute;
  const edgeShown = parts.edges.getAttribute('aShown') as BufferAttribute;
  looks.forEach((look, stone) => {
    colour.set(look.colour);
    for (let i = parts.faceSpan[stone]; i < parts.faceSpan[stone + 1]; i += 1) {
      tint.setXYZ(i, colour.r, colour.g, colour.b);
      faceShown.setX(i, SHOWN[look.shown]);
    }
    for (let i = parts.edgeSpan[stone]; i < parts.edgeSpan[stone + 1]; i += 1)
      edgeShown.setX(i, SHOWN[look.shown]);
  });
  tint.needsUpdate = true;
  faceShown.needsUpdate = true;
  edgeShown.needsUpdate = true;
}

/** Sets the order the stones arrive in: each stone's place in the queue, counted from 0. */
function rank(parts: Parts, places: ArrayLike<number> | null) {
  for (const [geometry, span] of [
    [parts.faces, parts.faceSpan],
    [parts.edges, parts.edgeSpan],
  ] as const) {
    const ranks = geometry.getAttribute('aRank') as BufferAttribute;
    for (let stone = 0; stone + 1 < span.length; stone += 1)
      for (let i = span[stone]; i < span[stone + 1]; i += 1)
        ranks.setX(i, places ? places[stone] : stone);
    ranks.needsUpdate = true;
  }
}

type Uniforms = {
  uFound: { value: number };
  uSpread: { value: number };
  uCut: { value: Vector4 };
  /** One number for each stone: how near the viewer its nearest corner is. */
  uNearest: { value: DataTexture };
  /** One stone that stays whole while the others come and go, and how much larger it is drawn. */
  uKept: { value: number };
  uLift: { value: number };
};

/**
 * Teaches a stock material what stones do. A stone grows from nothing once the count reaches it.
 * Stones can stand apart from each other. A stone is left out when it is hidden, or when the cut
 * takes it: see Look for which stones the cut takes. And one stone can be kept whole and lifted
 * larger while the rest come and go around it.
 */
function forStones<M extends Material>(material: M, uniforms: Uniforms): M {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        attribute vec3 aMiddle;
        attribute float aOrder;
        attribute float aRank;
        attribute float aShown;
        uniform float uFound;
        uniform float uSpread;
        uniform vec4 uCut;
        uniform sampler2D uNearest;
        uniform float uKept;
        uniform float uLift;`,
      )
      .replace(
        '#include <begin_vertex>',
        `float grown = clamp((uFound - aRank) / 14.0, 0.0, 1.0);
        grown = grown * grown * (3.0 - 2.0 * grown);
        if (abs(aOrder - uKept) < 0.5) grown = 1.0 + uLift;
        vec3 transformed = aMiddle * uSpread + (position - aMiddle) * grown;`,
      )
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
        float nearness = aShown < 1.5
          ? texelFetch(uNearest, ivec2(int(aOrder + 0.5), 0), 0).r
          : dot(aMiddle, uCut.xyz);
        if (aShown < 0.5 || grown <= 0.0 || (aShown < 2.5 && nearness > uCut.w))
          gl_Position = vec4(2.0, 2.0, 2.0, 1.0);`,
      );
  };
  material.customProgramCacheKey = () => 'explorer-stones';
  return material;
}

const NO_CUT = 1e9;

type BlockProps = {
  library: Library;
  looks: Look[];
  edge: string;
  /** The count of stones that have arrived. Without it, all are there. */
  found?: RefObject<number>;
  /** Each stone's place in the order of arrival. Without it, they arrive in the order of the song list. */
  arrival?: ArrayLike<number> | null;
  /** How far apart the stones stand. 1 is the closed block. A changing amount is given as a ref. */
  spread?: number | RefObject<number>;
  /** The stone the block is cut open to: everything nearer to the viewer than it is lifted away. */
  openTo?: number | null;
  /** A stone that stays whole while the count of stones runs up or down around it. */
  kept?: number | null;
  /** How much larger than true the kept stone is drawn, as a changing amount. 0 is its true size. */
  lift?: RefObject<number>;
  onPick?: (stone: number) => void;
  /** Told which stone the pointer is over, or null when it is over none. */
  onHover?: (stone: number | null) => void;
};

/** The whole library as one block. */
export function Block({
  library,
  looks,
  edge,
  found,
  arrival = null,
  spread = 1,
  openTo = null,
  kept = null,
  lift,
  onPick,
  onHover,
}: BlockProps) {
  const parts = useMemo(() => partsOf(library), [library]);
  const mesh = useRef<Mesh>(null);
  const invalidate = useThree((state) => state.invalidate);
  const drawn = useMemo(() => {
    const count = library.stones.length;
    const uniforms: Uniforms = {
      uFound: { value: NO_CUT },
      uSpread: { value: 1 },
      uCut: { value: new Vector4(0, 0, 1, NO_CUT) },
      uNearest: { value: new DataTexture(new Float32Array(count), count, 1, RedFormat, FloatType) },
      uKept: { value: -1 },
      uLift: { value: 0 },
    };
    return {
      uniforms,
      faces: forStones(
        new MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.75 }),
        uniforms,
      ),
      edges: forStones(new LineBasicMaterial({ transparent: true, opacity: 0.45 }), uniforms),
    };
  }, [library]);
  useEffect(
    () => () => {
      drawn.faces.dispose();
      drawn.edges.dispose();
      drawn.uniforms.uNearest.value.dispose();
    },
    [drawn],
  );
  useLayoutEffect(() => {
    paint(parts, looks);
    drawn.edges.color.set(edge);
    invalidate();
  }, [parts, looks, edge, drawn, invalidate]);
  useLayoutEffect(() => rank(parts, arrival), [parts, arrival]);
  useLayoutEffect(() => invalidate(), [openTo, spread, invalidate]);

  // The cut faces the viewer, so it is worked out again whenever the view turns: where the cut
  // is, and for every stone how near the viewer its nearest corner comes.
  const toward = useMemo(() => new Vector3(), []);
  const [aim, shifted, one, two, three, where] = useMemo(
    () =>
      [new Ray(), new Ray(), new Vector3(), new Vector3(), new Vector3(), new Vector3()] as const,
    [],
  );
  const facing = useMemo(() => new Vector3(), []);
  const inward = useMemo(() => new Matrix4(), []);
  useFrame(({ camera }) => {
    drawn.uniforms.uFound.value = found ? found.current : NO_CUT;
    drawn.uniforms.uSpread.value = typeof spread === 'number' ? spread : spread.current;
    drawn.uniforms.uKept.value = kept ?? -1;
    drawn.uniforms.uLift.value = lift ? lift.current : 0;
    if (openTo === null || !mesh.current)
      return void drawn.uniforms.uCut.value.set(0, 0, 1, NO_CUT);
    toward
      .set(0, 0, 1)
      .transformDirection(camera.matrixWorld)
      .transformDirection(inward.copy(mesh.current.matrixWorld).invert());
    const [x, y, z] = library.middles[openTo];
    drawn.uniforms.uCut.value.set(
      toward.x,
      toward.y,
      toward.z,
      toward.x * x + toward.y * y + toward.z * z + 0.02,
    );
    if (facing.distanceToSquared(toward) < 1e-9) return;
    facing.copy(toward);
    const nearest = drawn.uniforms.uNearest.value;
    const values = nearest.image.data as Float32Array;
    const centre = BLOCK_CENTRE * (toward.x + toward.y + toward.z);
    library.stones.forEach(({ corners }, stone) => {
      let most = -Infinity;
      for (let i = 0; i < corners.length; i += 3)
        most = Math.max(
          most,
          corners[i] * toward.x + corners[i + 1] * toward.y + corners[i + 2] * toward.z,
        );
      values[stone] = most - centre;
    });
    nearest.needsUpdate = true;
  });

  // The nearest stone under a ray that is actually showing, which may be behind ones cut away.
  // Each stone is tried where it is drawn, so this still holds when they are pulled apart.
  const stoneUnder = (from: Ray) => {
    if (!mesh.current) return -1;
    const cut = drawn.uniforms.uCut.value;
    const nearestCorner = drawn.uniforms.uNearest.value.image.data as Float32Array;
    const apart = drawn.uniforms.uSpread.value - 1;
    const ray = aim.copy(from).applyMatrix4(inward.copy(mesh.current.matrixWorld).invert());
    const corners = parts.faces.getAttribute('position') as BufferAttribute;
    let chosen = -1;
    let least = Infinity;
    looks.forEach(({ shown }, stone) => {
      const [x, y, z] = library.middles[stone];
      const nearness =
        shown === 'behind' ? nearestCorner[stone] : cut.x * x + cut.y * y + cut.z * z;
      if (shown === 'hidden' || (shown !== 'always' && nearness > cut.w)) return;
      shifted.copy(ray);
      shifted.origin.set(
        ray.origin.x - x * apart,
        ray.origin.y - y * apart,
        ray.origin.z - z * apart,
      );
      for (let i = parts.faceSpan[stone]; i < parts.faceSpan[stone + 1]; i += 3) {
        const hit = shifted.intersectTriangle(
          one.fromBufferAttribute(corners, i),
          two.fromBufferAttribute(corners, i + 1),
          three.fromBufferAttribute(corners, i + 2),
          true,
          where,
        );
        if (!hit) continue;
        const distance = where.distanceToSquared(shifted.origin);
        if (distance < least) {
          least = distance;
          chosen = stone;
        }
      }
    });
    return chosen;
  };
  const pick = (event: ThreeEvent<MouseEvent>) => {
    if (!onPick || event.delta > 6) return;
    const stone = stoneUnder(event.ray);
    if (stone < 0) return;
    event.stopPropagation();
    onPick(stone);
  };
  // Hovering is answered at most once a frame, and only when the stone under the pointer changes.
  const over = useRef(-1);
  const hover = (event: ThreeEvent<PointerEvent>) => {
    // A touch has no pointing, and a stone passing under the pointer while the block is being
    // dragged is not being pointed at.
    if (!onHover || event.pointerType === 'touch' || event.buttons) return;
    const stone = stoneUnder(event.ray);
    if (stone === over.current) return;
    over.current = stone;
    onHover(stone < 0 ? null : stone);
  };
  const leave = () => {
    if (!onHover || over.current < 0) return;
    over.current = -1;
    onHover(null);
  };

  return (
    <>
      <mesh
        ref={mesh}
        geometry={parts.faces}
        material={drawn.faces}
        dispose={null}
        onClick={pick}
        onPointerMove={onHover ? hover : undefined}
        onPointerOut={onHover ? leave : undefined}
      />
      <lineSegments geometry={parts.edges} material={drawn.edges} dispose={null} />
    </>
  );
}
