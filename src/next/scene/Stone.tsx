import { Edges } from '@react-three/drei';
import { Canvas, useThree, type ThreeElements } from '@react-three/fiber';
import { createContext, useContext, useLayoutEffect, useMemo, type ReactNode } from 'react';
import { BufferGeometry, Float32BufferAttribute, Vector3 } from 'three';
import type { Stone } from '../library';

const shapes = new WeakMap<Stone, BufferGeometry>();

/** A stone's geometry for showing it alone: centred on its own middle, and sized so its widest reach is 1. */
function shapeOf(stone: Stone): BufferGeometry {
  const known = shapes.get(stone);
  if (known) return known;
  const count = stone.corners.length / 3;
  const middle = [0, 0, 0];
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
  const positions: number[] = [];
  for (const face of stone.faces)
    for (let i = 1; i < face.length - 1; i += 1)
      for (const corner of [face[0], face[i], face[i + 1]])
        for (let axis = 0; axis < 3; axis += 1)
          positions.push((stone.corners[corner * 3 + axis] - middle[axis]) / reach);
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.computeVertexNormals();
  shapes.set(stone, geometry);
  return geometry;
}

type StoneMeshProps = Omit<ThreeElements['mesh'], 'geometry'> & {
  stone: Stone;
  colour: string;
  edge: string;
};

/** One stone alone, in solid mineral: one colour, flat faces, a fine line along each edge. */
export function StoneMesh({ stone, colour, edge, ...mesh }: StoneMeshProps) {
  const geometry = useMemo(() => shapeOf(stone), [stone]);
  return (
    <mesh geometry={geometry} {...mesh}>
      <meshStandardMaterial color={colour} flatShading roughness={0.75} />
      <Edges threshold={1} color={edge} transparent opacity={0.45} />
    </mesh>
  );
}

/**
 * How much of the scene is kept in view: a number of scene units across the screen's shorter
 * side, or a box, as width and height in scene units, that must fit whatever the screen's shape.
 */
type Reach = number | [number, number];
const Units = createContext<Reach>(1);
const zoomFor = (size: { width: number; height: number }, reach: Reach) =>
  typeof reach === 'number'
    ? Math.min(size.height, size.width * 1.2) / reach
    : Math.min(size.width / reach[0], size.height / reach[1]);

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
/** The zoom that fits a scene to its screen, for limits on how far a visitor can zoom. */
export function useFittedZoom() {
  const units = useContext(Units);
  const size = useThree((state) => state.size);
  return zoomFor(size, units);
}

export function useWorld() {
  const units = useContext(Units);
  const size = useThree((state) => state.size);
  const zoom = zoomFor(size, units);
  return { width: size.width / zoom, height: size.height / zoom };
}

const SEEN_FROM: [number, number, number] = [26, 22, 48];
const back = new Vector3(...SEEN_FROM).normalize();
const right = new Vector3(0, 1, 0).cross(back).normalize();
const up = back.clone().cross(right);
/**
 * A place in a scene given as it should appear on screen: so far across and so far up from the
 * middle. The view looks down from one side, so across and up on screen are not the scene's own
 * left-right and up-down. Things laid out against the page, like a row of stones over a ruled
 * line, are placed with this.
 */
export function onScreen(across: number, upward: number): [number, number, number] {
  return [
    right.x * across + up.x * upward,
    right.y * across + up.y * upward,
    right.z * across + up.z * upward,
  ];
}

// One camera setting for every scene, kept as one object so a re-render never resets the view.
const CAMERA = { position: SEEN_FROM, near: 0.1, far: 200 };

let able: boolean | undefined;
/** Whether this device can draw in 3D at all. */
function has3D() {
  if (able === undefined) {
    try {
      const canvas = document.createElement('canvas');
      able = !!(canvas.getContext('webgl2') ?? canvas.getContext('webgl'));
    } catch {
      able = false;
    }
  }
  return able;
}

type SceneProps = {
  units: Reach;
  children: ReactNode;
  /** A scene that only changes when touched is drawn on demand, not sixty times a second. */
  still?: boolean;
  /** A scene the visitor can turn and press. Others let presses pass through to the page. */
  touch?: boolean;
  /** What to show in its place on a device without 3D. */
  flat?: ReactNode;
};

/**
 * The 3D picture behind a step. It is decoration for a screen reader: the words beside it say the same.
 * Colours are drawn as given, with no film-style tone curve, so a stone matches its mood's palette.
 */
export function Scene({ units, children, still = false, touch = false, flat = null }: SceneProps) {
  if (!has3D()) return <div className="scene flat-scene">{flat}</div>;
  return (
    <Canvas
      className={touch ? 'scene touch' : 'scene'}
      orthographic
      flat
      frameloop={still ? 'demand' : 'always'}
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
