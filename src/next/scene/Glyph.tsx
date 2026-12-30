import { memo, useMemo } from 'react';
import type { Library, Stone } from '../library';
import { glyphOf, inPlace, tint, type Facet } from './flatStones';

function Faces({ facets, colour, edge }: { facets: Facet[]; colour: string; edge: string }) {
  return (
    <>
      {facets.map((facet, i) => (
        <polygon
          key={i}
          points={facet.points}
          fill={tint(colour, facet.shade)}
          stroke={edge}
          strokeOpacity={0.5}
          strokeWidth={1}
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
        />
      ))}
    </>
  );
}

/** One stone as a flat drawing. It is decoration: the name beside it says what it is. */
export const Glyph = memo(function Glyph({
  stone,
  colour,
  edge,
}: {
  stone: Stone;
  colour: string;
  edge: string;
}) {
  return (
    <svg className="glyph" viewBox="-1.06 -1.06 2.12 2.12" aria-hidden>
      <Faces facets={glyphOf(stone)} colour={colour} edge={edge} />
    </svg>
  );
});

/** Several stones where they sit in the block, as a flat drawing. */
export function StonesInPlace({
  library,
  stones,
  colourOf,
  edge,
  width,
  height,
  here,
}: {
  library: Library;
  stones: number[];
  colourOf: (stone: number) => string;
  edge: string;
  width: number;
  height: number;
  /** A stone to mark with the dot that means "where you are". */
  here?: number | null;
}) {
  // Working out where every face falls is the costly part, so it is done again only when the stones change.
  const placed = useMemo(
    () => inPlace(library, stones, width, height),
    [library, stones, width, height],
  );
  const marked = placed.find((item) => item.stone === here);
  return (
    <g>
      {placed.map((item) => (
        <Faces key={item.stone} facets={item.facets} colour={colourOf(item.stone)} edge={edge} />
      ))}
      {marked && (
        <circle
          cx={marked.at[0]}
          cy={marked.at[1]}
          r={Math.min(width, height) * 0.028}
          fill="#e2471b"
          stroke="#f3f1eb"
          strokeWidth={Math.min(width, height) * 0.009}
        />
      )}
    </g>
  );
}
