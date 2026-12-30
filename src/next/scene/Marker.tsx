import { OrbitControls } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import { useLayoutEffect, useMemo, useRef, type RefObject } from 'react';
import { Vector3, type Group } from 'three';
import type { Place } from '../library';
import { useFittedZoom } from './Stone';

type Mark = RefObject<HTMLElement | null>;

/**
 * Keeps ordinary page elements on top of a place in a 3D scene: the dot that means "where you
 * are" and the tag that names it. They are moved to the place each time the scene is drawn. The
 * tag sits to the right of the dot, and moves to its left when it would run off the screen.
 */
export function Marker({ at, dot, tag }: { at: Place; dot: Mark; tag?: Mark }) {
  const anchor = useRef<Group>(null);
  const spot = useMemo(() => new Vector3(), []);
  const invalidate = useThree((state) => state.invalidate);
  useLayoutEffect(() => invalidate(), [at, invalidate]);
  useFrame(({ camera, size }) => {
    if (!anchor.current) return;
    anchor.current.updateWorldMatrix(true, false);
    spot.set(at[0], at[1], at[2]).applyMatrix4(anchor.current.matrixWorld).project(camera);
    const x = ((spot.x + 1) / 2) * size.width;
    const y = ((1 - spot.y) / 2) * size.height;
    if (dot.current) dot.current.style.transform = `translate(${x}px, ${y}px)`;
    if (!tag?.current) return;
    const flipped = x + tag.current.offsetWidth + 34 > size.width;
    const within = Math.min(size.height - 22, Math.max(22, y));
    tag.current.style.transform = `translate(${x}px, ${within}px)${flipped ? ' translate(calc(-100% - 40px), 0)' : ''}`;
  });
  return <group ref={anchor} />;
}

/** Lets the visitor turn and zoom a scene by dragging, pinching or scrolling. */
export function Turn({ aboveGround = false }: { aboveGround?: boolean }) {
  const fitted = useFittedZoom();
  return (
    <OrbitControls
      makeDefault
      enablePan={false}
      enableDamping
      dampingFactor={0.14}
      minZoom={fitted * 0.6}
      maxZoom={fitted * 6}
      maxPolarAngle={aboveGround ? 1.42 : Math.PI}
    />
  );
}
