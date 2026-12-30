import { useMemo, useRef, useState } from 'react';
import {
  QUALITIES,
  nameOf,
  scoreOf,
  touching,
  type Library,
  type Place,
  type Quality,
} from '../library';
import { INK, PAPER, paleOf, stoneColour } from '../palette';
import { Block, type Look } from '../scene/Block';
import { StonesInPlace } from '../scene/Glyph';
import { Marker, Turn } from '../scene/Marker';
import { Scene } from '../scene/Stone';
import { useExplorer } from '../store';

/** What of the block is showing: opened to the stone in focus, the whole of it, or only that stone and the ones touching it. */
type Showing = 'open' | 'whole' | 'neighbours' | 'slice';
const SHOWINGS: { key: Showing; name: string }[] = [
  { key: 'open', name: 'Opened to it' },
  { key: 'neighbours', name: 'Only its neighbours' },
  { key: 'slice', name: 'Sliced' },
  { key: 'whole', name: 'Whole block' },
];

/**
 * The library as the solid block. Opened to the stone in focus, that stone always shows, the
 * stones touching it keep their colours, the rest go pale, and everything nearer to you than the
 * stone in focus is lifted away so nothing pale can stand in front of it. The stones can also be
 * pulled apart to see how they fit.
 */
export function BlockView({ library }: { library: Library }) {
  const song = useExplorer((state) => state.song);
  const pick = useExplorer((state) => state.pick);
  const [showing, setShowing] = useState<Showing>('open');
  const [spread, setSpread] = useState(1);
  // A slice keeps every song up to one level of one quality, and lifts the rest away.
  const [sliceBy, setSliceBy] = useState<Quality>('P');
  const [level, setLevel] = useState(3);
  const dot = useRef<HTMLElement>(null);
  const tag = useRef<HTMLParagraphElement>(null);
  const looks = useMemo(() => {
    const beside = new Set(touching(library, song));
    return library.songs.map((item, index): Look => {
      const colour = stoneColour(item.mood.id, null);
      if (showing === 'slice')
        return { colour, shown: scoreOf(item, sliceBy) <= level ? 'always' : 'hidden' };
      if (showing === 'whole' || index === song) return { colour, shown: 'always' };
      if (beside.has(index)) return { colour, shown: showing === 'open' ? 'cut' : 'always' };
      return showing === 'open'
        ? { colour: paleOf(colour, PAPER), shown: 'behind' }
        : { colour, shown: 'hidden' };
    });
  }, [library, song, showing, sliceBy, level]);
  const showingStones = useMemo(
    () => library.songs.map((_, index) => index).filter((index) => looks[index].shown !== 'hidden'),
    [library, looks],
  );
  const at = library.middles[song].map((value) => value * spread) as Place;
  const near = showing === 'neighbours';
  return (
    <div className="stage">
      <Scene
        units={near ? 3.6 * spread : 7.4 * (1 + (spread - 1) * 0.8)}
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
        {/* With only its neighbours showing, the view closes in on the stone in focus. */}
        <group position={near ? [-at[0], -at[1], -at[2]] : [0, 0, 0]}>
          <Block
            library={library}
            looks={looks}
            edge={INK}
            spread={spread}
            openTo={showing === 'open' ? song : null}
            onPick={pick}
          />
          <Marker at={at} dot={dot} tag={tag} />
        </group>
      </Scene>
      <i className="dot here" ref={dot} aria-hidden />
      <p className="tag" ref={tag} aria-hidden>
        {nameOf(library.songs[song])}
      </p>
      <div className="stage-tools">
        <div className="tabs inline" role="group" aria-label="How much of the block shows">
          {SHOWINGS.map((item) => (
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
            <span role="status">
              Up to {level.toFixed(1)} · {looks.filter((look) => look.shown !== 'hidden').length} of{' '}
              {library.songs.length} songs
            </span>
          </div>
        )}
        <label className="pull">
          Pull apart
          <input
            type="range"
            min={1}
            max={1.8}
            step={0.02}
            value={spread}
            onChange={(event) => setSpread(Number(event.target.value))}
          />
        </label>
      </div>
    </div>
  );
}
