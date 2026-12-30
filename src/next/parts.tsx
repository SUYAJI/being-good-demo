import type { Recording } from '../types';

/** What the engine heard in a song, in its own plain words. */
export function Heard({ song }: { song: Recording }) {
  if (!song.heard?.length) return null;
  return (
    <dl className="heard">
      {song.heard.map((row) => (
        <div key={row.name}>
          <dt>{row.name}</dt>
          <dd>{row.value}</dd>
        </div>
      ))}
    </dl>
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
