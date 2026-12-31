import type { Recording } from '../types';
import { QUALITIES, nameOf, readingOf, scoreOf, type Quality } from './library';

const along = (score: number) => `${((score - 1) / 4) * 100}%`;

/**
 * A song's three scores, each drawn on its own scale from 1 to 5 with the scale's two ends named.
 * Given a second song, that song is marked on the same three scales with a ring, so the two are
 * compared by where they sit and nothing has to be said about it. Given counts, each scale also
 * offers the songs that sit within the matching distance of this one on that score.
 */
export function Scales({
  song,
  other = null,
  matches,
  active,
  onOpen,
}: {
  song: Recording;
  other?: Recording | null;
  matches?: Record<Quality, number>;
  active?: Quality;
  onOpen?: (quality: Quality) => void;
}) {
  return (
    <dl className={other ? 'scales-of comparing' : 'scales-of'}>
      {QUALITIES.map((quality) => {
        const score = scoreOf(song, quality.key);
        const against = other ? scoreOf(other, quality.key) : null;
        return (
          <div key={quality.key}>
            <dt>{quality.name}</dt>
            <dd>
              <b>{score.toFixed(1)}</b>
              <span className="track" aria-hidden>
                <span className="end">{quality.ends[0]}</span>
                <span className="scale-line">
                  {against !== null && <i className="ring" style={{ left: along(against) }} />}
                  <i style={{ left: along(score) }} />
                </span>
                <span className="end">{quality.ends[1]}</span>
              </span>
              {against !== null && (
                <span className="against" aria-hidden>
                  {against.toFixed(1)}
                </span>
              )}
              <span className="sr-only">
                out of 5. {readingOf(quality.key, score)}.
                {other && against !== null && ` ${nameOf(other)}: ${against.toFixed(1)}.`}
              </span>
              {matches && onOpen && (
                <button
                  className="match-link"
                  aria-pressed={active === quality.key}
                  aria-label={`${matches[quality.key]} ${matches[quality.key] === 1 ? 'song matches' : 'songs match'} its ${quality.name}. Show them.`}
                  onClick={() => onOpen(quality.key)}
                >
                  {matches[quality.key]} {matches[quality.key] === 1 ? 'match' : 'match'}
                  <span aria-hidden> →</span>
                </button>
              )}
            </dd>
          </div>
        );
      })}
    </dl>
  );
}
