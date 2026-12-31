import type { Recording } from '../types';

/**
 * What the engine heard in a song: the observations it publishes about each recording. The last
 * of them is of a different kind from the rest. It says which feelings this song shows more of
 * than most other songs in the library, and it is measured separately from the song's mood,
 * which comes only from the three scores. The two are kept apart so one is never taken for the other.
 */
export function Heard({ song, feeling = true }: { song: Recording; feeling?: boolean }) {
  if (!song.heard?.length) return null;
  const facts = song.heard.filter((row) => row.name !== 'Feels');
  const feels = song.heard.find((row) => row.name === 'Feels')?.value;
  return (
    <>
      <dl className="heard">
        {facts.map((row) => (
          <div key={row.name}>
            <dt>{row.name}</dt>
            <dd>{row.value}</dd>
          </div>
        ))}
      </dl>
      <p className="heard-note">
        Pace and note starts are measured outright. The rest are relative to the other songs here.
      </p>
      {feeling && feels && (
        <p className="stands-out">
          {feels === 'nothing stands out'
            ? 'No feeling shows more strongly in it than in most of the other songs here.'
            : `Compared with the other songs here, it reads as more ${feels} than most.`}{' '}
          That is measured separately from its mood. {song.mood.label} comes from the three scores
          alone.
        </p>
      )}
    </>
  );
}

const Linked = ({ href, children }: { href: string; children: string }) =>
  href ? (
    <a href={href} target="_blank" rel="noreferrer">
      {children}
    </a>
  ) : (
    <>{children}</>
  );

/** Who made a song, where it comes from and the licence it is used under. */
export function Credit({ song, lead = '' }: { song: Recording; lead?: string }) {
  const credit = song.credit;
  if (!credit) return <p className="credit">Credit unavailable</p>;
  return (
    <p className="credit">
      {lead}
      {credit.artist} · <Linked href={credit.source_url}>{credit.source}</Linked>
      {credit.license_name && (
        <>
          {' · '}
          <Linked href={credit.license_url}>{credit.license_name}</Linked>
        </>
      )}
    </p>
  );
}
