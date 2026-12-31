import type { Recording } from '../types';

/**
 * What the engine heard in a song, in its own plain words. Its last line is of a different kind
 * from the rest: it says which feelings this song shows more of than most other songs in the
 * library. That is a second reading, apart from the song's mood, which comes only from its three
 * scores. The two are shown apart so that one is never taken for the other.
 */
export function Heard({ song }: { song: Recording }) {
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
      {feels && (
        <p className="stands-out">
          {feels === 'nothing stands out'
            ? 'Beside the other songs here, no feeling stands out in it.'
            : `Beside the other songs here, it stands out as ${feels}.`}{' '}
          Its mood, {song.mood.label}, is a separate reading: it comes from the three scores alone.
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
export function Credit({ song }: { song: Recording }) {
  const credit = song.credit;
  if (!credit) return <p className="credit">Credit unavailable</p>;
  return (
    <p className="credit">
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
