import { useMemo } from 'react';
import {
  QUALITIES,
  SAME,
  nameOf,
  qualityOf,
  scoreOf,
  sharing,
  spelled,
  voiceOf,
  type Library,
  type Quality,
} from '../library';
import { stoneColour } from '../palette';
import { useExplorer, useSounding } from '../store';

/** How many of the matching songs are named on the chart. The rest are dots that can be clicked. */
const NAMED = 7;
/** The chart's drawing area, inside a square of 100: room is left for the two scales. */
const LEFT = 11;
const RIGHT = 97;
const TOP = 4;
const BOTTOM = 89;
const across = (score: number) => LEFT + ((score - 1) / 4) * (RIGHT - LEFT);
const up = (score: number) => BOTTOM - ((score - 1) / 4) * (BOTTOM - TOP);
const POINTS = [1, 2, 3, 4, 5];
/** Where a score falls along the strip, which is 400 wide and runs from 1 to 5. */
const stripAt = (score: number) => ((score - 1) / 4) * 400;

/**
 * The songs that match the selected song on one score, charted by their other two scores. It
 * shows what one score alone does not settle: songs with the same Rhythm can sit far apart in
 * Texture and Pitch, and so in different moods. Every song is a faint dot, the matches are
 * coloured by mood, and the selected song is the orange dot.
 */
export function LinksView({ library }: { library: Library }) {
  const song = useExplorer((state) => state.song);
  const linkedBy = useExplorer((state) => state.linkedBy);
  const pick = useExplorer((state) => state.pick);
  const setView = useExplorer((state) => state.setView);
  const sounding = useSounding();
  const [first, second] = QUALITIES.filter((quality) => quality.key !== linkedBy);
  const here = library.songs[song];
  const places = useMemo(
    () =>
      library.songs.map((item): [number, number] => [
        across(scoreOf(item, first.key)),
        up(scoreOf(item, second.key)),
      ]),
    [library, first.key, second.key],
  );
  const matches = useMemo(() => sharing(library, song, linkedBy), [library, song, linkedBy]);
  // Name the matches that have room to be read: each new name must stand clear of the others.
  const named = useMemo(() => {
    const chosen: number[] = [];
    for (const other of matches) {
      const [x, y] = places[other];
      const clear =
        (Math.abs(x - places[song][0]) > 24 || Math.abs(y - places[song][1]) > 6) &&
        chosen.every(
          (taken) => Math.abs(places[taken][0] - x) > 26 || Math.abs(places[taken][1] - y) > 6,
        );
      if (clear) chosen.push(other);
      if (chosen.length === NAMED) break;
    }
    return chosen;
  }, [matches, places, song]);
  const moods = new Set(matches.map((other) => library.songs[other].mood.id)).size;
  const matched = qualityOf(linkedBy);
  return (
    <div className="links-view">
      <div className="links-keys" role="group" aria-label="Which score the songs match on">
        <span className="by">Songs within {SAME} of its</span>
        {QUALITIES.map((quality) => (
          <button
            key={quality.key}
            className="chip"
            aria-pressed={quality.key === linkedBy}
            onClick={() => setView('links', quality.key as Quality)}
          >
            {quality.name}
          </button>
        ))}
      </div>
      <div
        className="strip"
        role="img"
        aria-label={`All ${library.songs.length} songs along ${matched.name}, with the ones within ${SAME} of ${nameOf(here)} marked`}
      >
        <span className="end">{matched.ends[0]}</span>
        <svg viewBox="0 0 400 22" preserveAspectRatio="none" aria-hidden>
          <rect
            x={stripAt(scoreOf(here, linkedBy) - SAME)}
            y="0"
            width={stripAt(1 + 2 * SAME)}
            height="22"
            fill="currentColor"
            fillOpacity="0.22"
          />
          {library.songs.map((item, index) => (
            <line
              key={index}
              x1={stripAt(scoreOf(item, linkedBy))}
              x2={stripAt(scoreOf(item, linkedBy))}
              y1={matches.includes(index) ? 2 : 6}
              y2={matches.includes(index) ? 20 : 16}
              stroke="currentColor"
              strokeOpacity={matches.includes(index) ? 1 : 0.35}
              vectorEffect="non-scaling-stroke"
            />
          ))}
          <line
            x1={stripAt(scoreOf(here, linkedBy))}
            x2={stripAt(scoreOf(here, linkedBy))}
            y1="0"
            y2="22"
            stroke="#e2471b"
            strokeWidth="3"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
        <span className="end">{matched.ends[1]}</span>
      </div>
      <div className="links-cell">
        <div className="links-map">
          <svg
            viewBox="0 0 100 100"
            role="img"
            aria-label={`Songs with the same ${matched.name} as ${nameOf(here)}, charted by ${first.name} and ${second.name}`}
          >
            <path
              d={`M${LEFT} ${TOP}V${BOTTOM}H${RIGHT}`}
              fill="none"
              stroke="currentColor"
              strokeOpacity="0.55"
              strokeWidth="0.22"
            />
            {POINTS.map((point) => (
              <g key={point} fill="currentColor" fontSize="2.3" fontWeight="600">
                <path
                  d={`M${across(point)} ${BOTTOM}v1.2M${LEFT} ${up(point)}h-1.2`}
                  stroke="currentColor"
                  strokeOpacity="0.55"
                  strokeWidth="0.22"
                />
                <text x={across(point)} y={BOTTOM + 4.2} textAnchor="middle">
                  {point}
                </text>
                <text x={LEFT - 2.4} y={up(point) + 0.8} textAnchor="end">
                  {point}
                </text>
              </g>
            ))}
            {places.map(([x, y], index) => (
              <circle key={index} cx={x} cy={y} r="0.5" fill="currentColor" fillOpacity="0.2" />
            ))}
            {matches.map((other) => (
              <circle
                key={other}
                className="match"
                cx={places[other][0]}
                cy={places[other][1]}
                r="1.25"
                fill={stoneColour(library.songs[other].mood.id, here.mood.id)}
                stroke="currentColor"
                strokeWidth="0.25"
                onClick={() => pick(other)}
                onPointerEnter={() => useExplorer.setState({ pointed: other })}
                onPointerLeave={() => useExplorer.setState({ pointed: null })}
              >
                <title>
                  {nameOf(library.songs[other])} · {library.songs[other].mood.label}
                </title>
              </circle>
            ))}
            {sounding !== null && sounding !== song && (
              <circle
                cx={places[sounding][0]}
                cy={places[sounding][1]}
                r="2.4"
                fill="none"
                stroke="#e2471b"
                strokeWidth="0.7"
              >
                <title>Playing: {nameOf(library.songs[sounding])}</title>
              </circle>
            )}
            <circle
              cx={places[song][0]}
              cy={places[song][1]}
              r="1.9"
              fill="#e2471b"
              stroke="#f3f1eb"
              strokeWidth="0.6"
            />
          </svg>
          <p className="axis across" aria-hidden>
            {first.name}: {first.ends[0].toLowerCase()} to {first.ends[1].toLowerCase()}
          </p>
          <p className="axis upward" aria-hidden>
            {second.name}: {second.ends[0].toLowerCase()} to {second.ends[1].toLowerCase()}
          </p>
          {named.map((other) => (
            <button
              key={other}
              className={places[other][0] > 70 ? 'linked left' : 'linked'}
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
          <p
            className={places[song][0] > 52 ? 'tag here-tag left' : 'tag here-tag'}
            style={{ left: `${places[song][0]}%`, top: `${places[song][1]}%` }}
            aria-hidden
          >
            {nameOf(here)}
          </p>
        </div>
      </div>
      <p className="links-say" role="status">
        {matches.length === 0
          ? `No other song is within ${SAME} of ${nameOf(here)} in ${matched.name}.`
          : `${matches.length === 1 ? 'One song is' : `${matches.length} songs are`} within ${SAME} of ${nameOf(here)} in ${matched.name}: the band on the strip above. ${
              matches.length === 1
                ? ''
                : `The chart shows how far apart they are in ${first.name} and ${second.name}. They fall in ${
                    moods === 1 ? 'one mood' : `${spelled(moods)} moods`
                  }.`
            }`}
      </p>
    </div>
  );
}
