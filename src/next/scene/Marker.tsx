import { OrbitControls } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import { useLayoutEffect, useMemo, useRef, type RefObject } from 'react';
import { Vector3, type Group } from 'three';
import type { Place } from '../library';
import { scale } from '../screen';
import { useFittedZoom } from './Stone';

type Mark = RefObject<HTMLElement | null>;

/** How far a tag stands from its dot, and how near it may come to the edge of the scene, in pixels. */
const FROM_DOT = 20;
const EDGE = 6;

/**
 * Keeps ordinary page elements on top of a place in a 3D scene: the dot that means "where you
 * are" and the tag that names it. They are moved to the place each time the scene is drawn. The
 * tag sits to the right of the dot, and moves to its left when it would run off the screen.
 */
export function Marker({
  at,
  dot,
  tag,
  under = false,
}: {
  at: Place;
  dot: Mark;
  tag?: Mark;
  /** Stand the tag below the dot. For a scene with something lying over one of its sides. */
  under?: boolean;
}) {
  const anchor = useRef<Group>(null);
  const spot = useMemo(() => new Vector3(), []);
  const invalidate = useThree((state) => state.invalidate);
  useLayoutEffect(() => invalidate(), [at, invalidate]);
  useFrame(({ camera, size }) => {
    if (!anchor.current) return;
    anchor.current.updateWorldMatrix(true, false);
    // The camera's own matrices are only brought up to date when the scene is drawn, which is
    // after this. Without this line a mark is placed where the camera was one frame ago, and
    // trails the scene whenever the view moves.
    camera.updateMatrixWorld();
    spot.set(at[0], at[1], at[2]).applyMatrix4(anchor.current.matrixWorld).project(camera);
    const x = ((spot.x + 1) / 2) * size.width;
    const y = ((1 - spot.y) / 2) * size.height;
    if (dot.current) {
      // A word standing alone, such as the name of a scale, is kept wholly on screen. A dot is not:
      // it marks an exact place, and is simply out of view when that place is.
      const half = tag ? 0 : dot.current.offsetWidth / 2 + EDGE;
      const kept = tag ? x : Math.min(size.width - half, Math.max(half, x));
      dot.current.style.transform = `translate(${kept}px, ${y}px)`;
      dot.current.style.visibility = 'visible';
    }
    if (!tag?.current) return;
    // The tag stands to the right of the dot, or to its left when there is no room on the right.
    // A name too long for either side is kept on screen and dropped below the dot.
    const width = tag.current.offsetWidth;
    // The tag's own margin is in the stylesheet, which draws everything larger on a large display.
    const GAP = FROM_DOT * scale();
    const fitsRight = !under && x + GAP + width + EDGE <= size.width;
    const fitsLeft = !under && x - GAP - width >= EDGE;
    const left = fitsRight ? x + GAP : fitsLeft ? x - GAP - width : x - width / 2;
    const kept = Math.min(size.width - width - EDGE, Math.max(EDGE, left));
    const within = Math.min(size.height - 22, Math.max(22, y)) + (fitsRight || fitsLeft ? 0 : 34);
    tag.current.style.transform = `translate(${kept - GAP}px, ${within}px)`;
    tag.current.style.visibility = 'visible';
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
