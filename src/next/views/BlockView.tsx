import { Line } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import {
  QUALITIES,
  nameOf,
  scoreOf,
  touching,
  type Library,
  type Place,
  type Quality,
} from '../library';
import { calm } from '../motion';
import { INK, MOOD_ORDER, PAPER, paleOf, stoneColour } from '../palette';
import { Block, type Look } from '../scene/Block';
import { StonesInPlace } from '../scene/Glyph';
import { Marker, Turn } from '../scene/Marker';
import { Scene } from '../scene/Stone';
import { scale } from '../screen';
import { useExplorer, useSounding, type Showing } from '../store';

const SHOWINGS: { key: Showing; name: string; full?: true }[] = [
  { key: 'open', name: 'Open at this song' },
  { key: 'neighbours', name: 'Its neighbours' },
  { key: 'slice', name: 'Sliced', full: true },
  { key: 'whole', name: 'Whole block' },
];
const HALF = 2.25;
const OUT = 0.22;
/** The twelve edges of the block, as pairs of corners. */
const EDGES: Place[] = [-HALF, HALF].flatMap((a) =>
  [-HALF, HALF].flatMap((b): Place[] => [
    [-HALF, a, b],
    [HALF, a, b],
    [a, -HALF, b],
    [a, HALF, b],
    [a, b, -HALF],
    [a, b, HALF],
  ]),
);
/** Where each quality runs along the block, as a line beside one of its edges, and where its name sits. */
const DIRECTIONS: { key: Quality; from: Place; to: Place; name: Place }[] = [
  {
    key: 'R',
    from: [-HALF, -HALF - OUT, HALF + OUT],
    to: [HALF, -HALF - OUT, HALF + OUT],
    name: [0, -HALF - OUT * 2.4, HALF + OUT],
  },
  {
    key: 'T',
    from: [HALF + OUT, -HALF - OUT, -HALF],
    to: [HALF + OUT, -HALF - OUT, HALF],
    name: [HALF + OUT * 2.4, -HALF - OUT, 0],
  },
  {
    key: 'P',
    from: [-HALF - OUT, -HALF, HALF + OUT],
    to: [-HALF - OUT, HALF, HALF + OUT],
    name: [-HALF - OUT * 2.4, 0, HALF + OUT],
  },
];
const GATHER_SECONDS = 1.5;

/**
 * Arriving from another step, the block gathers around the song the visitor has just met: that
 * stone first, then the stones nearest it, then the rest, closing in as they come.
 */
function Gathering({
  found,
  spread,
  total,
  rest,
}: {
  found: RefObject<number>;
  spread: RefObject<number>;
  total: number;
  rest: number;
}) {
  // Timed by the clock, not by counting frames, so it takes the same time however fast frames come.
  const started = useRef<number | null>(null);
  useFrame((state) => {
    started.current ??= performance.now();
    const done = Math.min(1, (performance.now() - started.current) / (GATHER_SECONDS * 1000));
    if (found.current >= total + 14) return;
    found.current = done * done * (3 - 2 * done) * (total + 14);
    spread.current = rest + (1 - done) ** 2 * 0.7;
    state.invalidate();
  });
  return null;
}

/**
 * The library as the solid block. Opened to the stone in focus, that stone always shows, the
 * stones touching it keep their colours, the rest go pale, and everything nearer to you than the
 * stone in focus is lifted away so nothing pale can stand in front of it. A mood can be shown on
 * its own. Hovering names a stone, and the three qualities are marked along the block's edges.
 */
export function BlockView({
  library,
  matched,
}: {
  library: Library;
  /**
   * Show only these songs' stones, with one of them marked as the song the rest are matched to.
   * This is the matching set of the Matches view, seen where it lies in the block.
   */
  matched?: { songs: number[]; reference: number };
}) {
  const song = useExplorer((state) => state.song);
  const showing = useExplorer((state) => state.showing);
  const moodShown = useExplorer((state) => state.moodShown);
  const full = useExplorer((state) => state.full);
  const pick = useExplorer((state) => state.pick);
  const setShowing = useExplorer((state) => state.setShowing);
  const [pulled, setPulled] = useState(1);
  // A slice keeps every song up to one level of one quality, and lifts the rest away.
  const [sliceBy, setSliceBy] = useState<Quality>('P');
  const [level, setLevel] = useState(3);
  const [hovered, setHovered] = useState<number | null>(null);
  const dot = useRef<HTMLElement>(null);
  const tag = useRef<HTMLParagraphElement>(null);
  const hoverTag = useRef<HTMLParagraphElement>(null);
  const ends = [
    useRef<HTMLSpanElement>(null),
    useRef<HTMLSpanElement>(null),
    useRef<HTMLSpanElement>(null),
  ];
  // Whether to gather is decided once, as the view opens.
  const [gathering] = useState(() => !matched && useExplorer.getState().gather && !calm());
  useEffect(() => useExplorer.setState({ gather: false }), []);
  const found = useRef(gathering ? 0 : library.songs.length + 14);
  const spread = useRef(pulled);
  if (!gathering) spread.current = pulled;
  const arrival = useMemo(() => {
    if (!gathering) return null;
    const here = library.middles[song];
    const order = library.middles
      .map((middle, index) => ({
        index,
        far: Math.hypot(middle[0] - here[0], middle[1] - here[1], middle[2] - here[2]),
      }))
      .sort((a, b) => a.far - b.far);
    const places = new Float32Array(order.length);
    order.forEach(({ index }, place) => (places[index] = place));
    return places;
    // The order is set for the song the visitor arrived with, and is not redone as they pick others.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [library, gathering]);

  const looks = useMemo(() => {
    const beside = new Set(touching(library, song));
    const only = matched ? new Set(matched.songs) : null;
    return library.songs.map((item, index): Look => {
      const colour = stoneColour(item.mood.id, null);
      if (only) return { colour, shown: only.has(index) ? 'always' : 'hidden' };
      if (showing === 'slice')
        return { colour, shown: scoreOf(item, sliceBy) <= level ? 'always' : 'hidden' };
      if (showing === 'mood')
        return { colour, shown: item.mood.id === moodShown ? 'always' : 'hidden' };
      if (showing === 'whole' || index === song) return { colour, shown: 'always' };
      if (beside.has(index)) return { colour, shown: showing === 'open' ? 'cut' : 'always' };
      return showing === 'open'
        ? { colour: paleOf(colour, PAPER), shown: 'behind' }
        : { colour, shown: 'hidden' };
    });
  }, [library, song, showing, moodShown, sliceBy, level, matched]);
  const showingStones = useMemo(
    () => library.songs.map((_, index) => index).filter((index) => looks[index].shown !== 'hidden'),
    [library, looks],
  );
  const moods = useMemo(
    () =>
      MOOD_ORDER.map((id) => {
        const songs = library.songs.filter((item) => item.mood.id === id);
        return { id, label: songs[0]?.mood.label ?? id, count: songs.length };
      }).filter((mood) => mood.count > 0),
    [library],
  );
  const at = library.middles[song].map((value) => value * pulled) as Place;
  const sounding = useSounding();
  const playingDot = useRef<HTMLElement>(null);
  const playingTag = useRef<HTMLParagraphElement>(null);
  // A song that is sounding but not selected is ringed, as long as its stone is in view.
  const elsewhere =
    sounding !== null && sounding !== song && looks[sounding].shown !== 'hidden' ? sounding : null;
  useEffect(() => () => useExplorer.setState({ pointed: null }), []);
  const near = !matched && showing === 'neighbours';
  // The song the others are matched to wears the ring, as it does on the panel's scales.
  const referenceDot = useRef<HTMLElement>(null);
  const reference = matched ? matched.reference : null;
  const shownCount = showingStones.length;
  const mood = moods.find((item) => item.id === moodShown);
  const says =
    showing === 'mood' && mood
      ? `${mood.count} songs are ${mood.label}. This is where they sit in the block.`
      : showing === 'neighbours'
        ? `${nameOf(library.songs[song])} touches ${shownCount - 1} stones. They are the songs nearest to it.`
        : showing === 'slice'
          ? `Every song with ${QUALITIES.find((quality) => quality.key === sliceBy)?.name} up to ${level.toFixed(1)}: ${shownCount} of ${library.songs.length}.`
          : null;
  return (
    <div className="stage">
      <div
        className="stage-view"
        onPointerMove={(event) => {
          if (!hoverTag.current) return;
          const box = event.currentTarget.getBoundingClientRect();
          hoverTag.current.style.transform = `translate(${event.clientX - box.left + 14}px, ${event.clientY - box.top + 14}px)`;
        }}
      >
        <Scene
          // A matching set is shown with the whole block's outline, which needs more room around it.
          units={matched ? 8.6 : near ? 3.6 * pulled : 6.6 * (1 + (pulled - 1) * 0.8)}
          still
          touch
          flat={
            <svg viewBox="0 0 600 600" aria-hidden>
              <StonesInPlace
                library={library}
                stones={showingStones}
                colourOf={(stone) => looks[stone].colour}
                edge={INK}
                width={600}
                height={600}
                here={song}
              />
            </svg>
          }
        >
          <Turn />
          {gathering && (
            <Gathering found={found} spread={spread} total={library.songs.length} rest={pulled} />
          )}
          {/* With only its neighbours showing, the view closes in on the stone in focus. */}
          <group position={near ? [-at[0], -at[1], -at[2]] : [0, 0, 0]}>
            <Block
              library={library}
              looks={looks}
              edge={INK}
              found={found}
              arrival={arrival}
              kept={gathering ? song : null}
              spread={spread}
              openTo={!matched && showing === 'open' ? song : null}
              onPick={pick}
              onHover={(index) => {
                setHovered(index);
                useExplorer.setState({ pointed: index });
              }}
            />
            <Marker at={at} dot={dot} tag={tag} />
            {reference !== null && (
              <Marker
                at={library.middles[reference].map((value) => value * pulled) as Place}
                dot={referenceDot}
              />
            )}
            {elsewhere !== null && (
              <Marker
                at={library.middles[elsewhere].map((value) => value * pulled) as Place}
                dot={playingDot}
                tag={playingTag}
              />
            )}
            {matched && (
              // The whole block's outline, so the few stones shown are seen in their place in it.
              <Line
                points={EDGES}
                segments
                color={INK}
                lineWidth={scale()}
                transparent
                opacity={0.4}
              />
            )}
            {!near &&
              DIRECTIONS.map((direction, i) => (
                <group key={direction.key}>
                  <Line
                    points={[direction.from, direction.to]}
                    color={INK}
                    lineWidth={scale()}
                    transparent
                    opacity={0.55}
                  />
                  <Marker at={direction.name} dot={ends[i]} />
                </group>
              ))}
          </group>
        </Scene>
        {!near &&
          DIRECTIONS.map((direction, i) => (
            <span key={direction.key} className="direction" ref={ends[i]} aria-hidden>
              {QUALITIES.find((quality) => quality.key === direction.key)?.name}
            </span>
          ))}
        <i className={sounding === song ? 'dot here sounding' : 'dot here'} ref={dot} aria-hidden />
        {reference !== null && <i className="dot reference" ref={referenceDot} aria-hidden />}
        {elsewhere !== null && (
          <>
            <i className="dot playing sounding" ref={playingDot} aria-hidden />
            <p className="tag playing-tag" ref={playingTag} aria-hidden>
              Playing · {nameOf(library.songs[elsewhere])}
            </p>
          </>
        )}
        <p className="tag" ref={tag} aria-hidden>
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
      {!matched && (
        <div className="stage-tools">
          <div className="tabs inline" role="group" aria-label="How much of the block shows">
            {SHOWINGS.filter((item) => full || !item.full).map((item) => (
              <button
                key={item.key}
                aria-pressed={item.key === showing}
                onClick={() => setShowing(item.key)}
              >
                {item.name}
              </button>
            ))}
          </div>
          {showing === 'slice' && (
            <div className="slice" role="group" aria-label="Where the block is sliced">
              <div className="tabs inline">
                {QUALITIES.map((quality) => (
                  <button
                    key={quality.key}
                    aria-pressed={quality.key === sliceBy}
                    onClick={() => setSliceBy(quality.key)}
                  >
                    {quality.name}
                  </button>
                ))}
              </div>
              <input
                type="range"
                min={1}
                max={5}
                step={0.1}
                value={level}
                aria-label={`${QUALITIES.find((quality) => quality.key === sliceBy)?.name} up to`}
                onChange={(event) => setLevel(Number(event.target.value))}
              />
            </div>
          )}
          {full && (
            <label className="pull">
              Pull apart
              <input
                type="range"
                min={1}
                max={1.8}
                step={0.02}
                value={pulled}
                onChange={(event) => setPulled(Number(event.target.value))}
              />
            </label>
          )}
        </div>
      )}
      {!matched && (
        <div className="stage-foot">
          <p className="stage-says" role="status">
            {says}
          </p>
          <div className="mood-places" role="group" aria-label="Go to a mood">
            {moods.map((item) => (
              <button
                key={item.id}
                className="chip"
                aria-pressed={showing === 'mood' && moodShown === item.id}
                onClick={() =>
                  showing === 'mood' && moodShown === item.id
                    ? setShowing('open')
                    : setShowing('mood', item.id)
                }
              >
                <i style={{ background: stoneColour(item.id, null) }} />
                {item.label}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
