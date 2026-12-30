import { useMemo } from 'react';
import { QUALITIES, nameOf, sharing, voiceOf, type Library, type Quality } from '../library';
import { seen } from '../scene/flatStones';
import { useExplorer } from '../store';

/** How each quality is spoken of when songs share it: for one song, for several, and how the map draws its lines. */
export const SHARES: Record<
  Quality,
  { one: string; many: string; line: string | undefined; differs: string }
> = {
  R: {
    one: 'moves like it',
    many: 'move like it',
    line: undefined,
    differs: 'how full they sound and where they sit',
  },
  T: {
    one: 'sounds as full',
    many: 'sound as full',
    line: '1.6 1.1',
    differs: 'how they move and where they sit',
  },
  P: {
    one: 'sits as high',
    many: 'sit as high',
    line: '0.2 1',
    differs: 'how they move and how full they sound',
  },
};

/** How many of the joined songs are named on the map. The rest are dots. */
const NAMED = 9;

/**
 * A map with the song in focus at its middle. Every song is a dot, placed by how far it is from
 * this one. The songs that share one quality with it are joined to it by lines.
 */
export function LinksView({ library }: { library: Library }) {
  const song = useExplorer((state) => state.song);
  const linkedBy = useExplorer((state) => state.linkedBy);
  const pick = useExplorer((state) => state.pick);
  const setView = useExplorer((state) => state.setView);
  const places = useMemo(() => {
    const here = library.songs[song].raw_rtp;
    const flat = library.songs.map(({ raw_rtp }) =>
      seen(raw_rtp.R - here.R, raw_rtp.P - here.P, raw_rtp.T - here.T),
    );
    const reach = Math.max(...flat.map(([x, y]) => Math.hypot(x, y)), 0.01);
    return flat.map(([x, y]): [number, number] => [50 + (x / reach) * 46, 50 + (y / reach) * 46]);
  }, [library, song]);
  const linked = useMemo(() => sharing(library, song, linkedBy), [library, song, linkedBy]);
  // Name the joined songs that have room to be read: each new name must stand clear of the others.
  const named = useMemo(() => {
    const chosen: number[] = [];
    for (const other of linked) {
      const [x, y] = places[other];
      const clear =
        Math.hypot(x - 50, y - 50) > 9 &&
        chosen.every(
          (taken) => Math.abs(places[taken][0] - x) > 17 || Math.abs(places[taken][1] - y) > 5,
        );
      if (clear) chosen.push(other);
      if (chosen.length === NAMED) break;
    }
    return chosen;
  }, [linked, places]);
  const share = SHARES[linkedBy];
  return (
    <div className="links-view">
      <div className="links-keys" role="group" aria-label="Which quality the joined songs share">
        {QUALITIES.map((quality) => (
          <button
            key={quality.key}
            className="chip"
            aria-pressed={quality.key === linkedBy}
            onClick={() => setView('links', quality.key)}
          >
            Same {quality.name.toLowerCase()}
          </button>
        ))}
      </div>
      <div className="links-map">
        <svg viewBox="0 0 100 100" aria-hidden>
          <circle
            cx="50"
            cy="50"
            r="46"
            fill="none"
            stroke="currentColor"
            strokeOpacity="0.25"
            strokeWidth="0.2"
          />
          <path
            d="M4 50H96M50 4V96"
            stroke="currentColor"
            strokeOpacity="0.18"
            strokeWidth="0.15"
          />
          {places.map(([x, y], index) => (
            <circle key={index} cx={x} cy={y} r="0.55" fill="currentColor" fillOpacity="0.26" />
          ))}
          {named.map((other) => (
            <line
              key={other}
              x1="50"
              y1="50"
              x2={places[other][0]}
              y2={places[other][1]}
              stroke="currentColor"
              strokeWidth="0.28"
              strokeDasharray={share.line}
              strokeLinecap="round"
            />
          ))}
          {linked.map((other) => (
            <circle
              key={other}
              cx={places[other][0]}
              cy={places[other][1]}
              r="0.9"
              fill="currentColor"
            />
          ))}
          <circle cx="50" cy="50" r="1.9" fill="#e2471b" stroke="#f3f1eb" strokeWidth="0.6" />
        </svg>
        {named.map((other) => (
          <button
            key={other}
            className={places[other][0] < 50 ? 'linked left' : 'linked'}
            style={{
              left: `${places[other][0]}%`,
              top: `${places[other][1]}%`,
              ...voiceOf(library.songs[other]),
            }}
            onClick={() => pick(other)}
          >
            {nameOf(library.songs[other])}
          </button>
        ))}
        <p className="tag centre" aria-hidden>
          {nameOf(library.songs[song])}
        </p>
      </div>
      <p className="links-say">
        {linked.length} {linked.length === 1 ? 'song shares' : 'songs share'} this with it. Among
        themselves they differ in {share.differs}.
      </p>
    </div>
  );
}
