import { Edges } from '@react-three/drei';
import { Canvas, useThree, type ThreeElements } from '@react-three/fiber';
import { createContext, useContext, useLayoutEffect, useMemo, type ReactNode } from 'react';
import { BufferGeometry, Float32BufferAttribute } from 'three';
import type { Stone } from '../library';

const BLOCK_CENTRE = 3;

type Shape = { geometry: BufferGeometry; middle: [number, number, number] };
const shapes = new WeakMap<Stone, { unit?: Shape; real?: Shape }>();

/**
 * A stone's geometry, centred on its own middle. `unit` sizes it so its widest reach is 1,
 * for a stone shown on its own. `real` keeps its true size, for a stone in the block.
 * `middle` is where the stone sits, measured from the centre of the block.
 */
export function shapeOf(stone: Stone, size: 'unit' | 'real'): Shape {
  const cached = shapes.get(stone) ?? {};
  if (cached[size]) return cached[size];
  const count = stone.corners.length / 3;
  const middle: [number, number, number] = [0, 0, 0];
  for (let i = 0; i < stone.corners.length; i += 1) middle[i % 3] += stone.corners[i] / count;
  let reach = 0;
  for (let i = 0; i < count; i += 1)
    reach = Math.max(
      reach,
      Math.hypot(
        stone.corners[i * 3] - middle[0],
        stone.corners[i * 3 + 1] - middle[1],
        stone.corners[i * 3 + 2] - middle[2],
      ),
    );
  const scale = size === 'unit' ? 1 / reach : 1;
  const positions: number[] = [];
  for (const face of stone.faces)
    for (let i = 1; i < face.length - 1; i += 1)
      for (const corner of [face[0], face[i], face[i + 1]])
        for (let axis = 0; axis < 3; axis += 1)
          positions.push((stone.corners[corner * 3 + axis] - middle[axis]) * scale);
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.computeVertexNormals();
  const shape: Shape = {
    geometry,
    middle: [middle[0] - BLOCK_CENTRE, middle[1] - BLOCK_CENTRE, middle[2] - BLOCK_CENTRE],
  };
  shapes.set(stone, { ...cached, [size]: shape });
  return shape;
}

type StoneMeshProps = Omit<ThreeElements['mesh'], 'geometry'> & {
  stone: Stone;
  size: 'unit' | 'real';
  colour: string;
  edge: string;
};

/** A stone in solid mineral: one colour, flat faces, a fine line along each edge. */
export function StoneMesh({ stone, size, colour, edge, ...mesh }: StoneMeshProps) {
  const { geometry } = useMemo(() => shapeOf(stone, size), [stone, size]);
  return (
    <mesh geometry={geometry} {...mesh}>
      <meshStandardMaterial color={colour} flatShading roughness={0.75} />
      <Edges threshold={1} color={edge} transparent opacity={0.45} />
    </mesh>
  );
}

/** How many scene units a scene keeps in view across its shorter side. */
const Units = createContext(1);
const zoomFor = (size: { width: number; height: number }, units: number) =>
  Math.min(size.height, size.width * 1.2) / units;

/** Keeps a set number of scene units in view, whatever the shape of the screen. */
function Fit() {
  const units = useContext(Units);
  const camera = useThree((state) => state.camera);
  const size = useThree((state) => state.size);
  useLayoutEffect(() => {
    camera.zoom = zoomFor(size, units);
    camera.updateProjectionMatrix();
  }, [camera, size, units]);
  return null;
}

/**
 * The size of the screen in scene units, for placing things in a scene. It is worked out from
 * the screen itself, so it is right on the first frame and after every resize.
 */
export function useWorld() {
  const units = useContext(Units);
  const size = useThree((state) => state.size);
  const zoom = zoomFor(size, units);
  return { width: size.width / zoom, height: size.height / zoom };
}

// One camera setting for every scene, kept as one object so a re-render never resets the view.
const CAMERA = { position: [26, 22, 48] as [number, number, number], near: 0.1, far: 200 };

/**
 * The 3D picture behind a step. It is decoration for a screen reader: the words beside it say the same.
 * Colours are drawn as given, with no film-style tone curve, so a stone matches its mood's palette.
 */
export function Scene({ units, children }: { units: number; children: ReactNode }) {
  return (
    <Canvas
      className="scene"
      orthographic
      flat
      camera={CAMERA}
      dpr={[1, 2]}
      aria-hidden
    >
      <Units value={units}>
        <Fit />
        <hemisphereLight args={['#ffffff', '#d9d5c8', 2.1]} />
        <directionalLight position={[-6, 14, 8]} intensity={2.3} />
        {children}
      </Units>
    </Canvas>
  );
}
