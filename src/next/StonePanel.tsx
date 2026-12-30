import { QUALITIES, artistOf, nameOf, sharing, touching, voiceOf, type Library } from './library';
import { Credit, Heard } from './parts';
import { position } from './sound';
import { useExplorer } from './store';
import { SHARES } from './views/LinksView';

const isPlain = (name: string) => /^[A-Za-z' ]{1,18}$/.test(name);

/**
 * The song in focus: what it is, what the engine heard in it, the songs that share a quality
 * with it, and the credit it is owed. Each bar opens the map of the songs that share that quality.
 */
export function StonePanel({ library }: { library: Library }) {
  const index = useExplorer((state) => state.song);
  const playing = useExplorer(
    (state) => state.sound && state.listening.playing && state.listening.song === state.song,
  );
  const linkedBy = useExplorer((state) => state.linkedBy);
  const togglePlay = useExplorer((state) => state.togglePlay);
  const pick = useExplorer((state) => state.pick);
  const setView = useExplorer((state) => state.setView);
  const song = library.songs[index];
  return (
    <aside className="panel" aria-label="The song in focus">
      <p className="by">
        {artistOf(song)} · touches {touching(library, index).length} stones
      </p>
      <h2 className="name" style={voiceOf(song)}>
        {nameOf(song)}
      </h2>
      <p className="mood">
        <i className="dot" />
        {song.mood.label}
      </p>
      <button className="play" onClick={togglePlay}>
        <i className="dot" />
        {playing ? 'Stop' : 'Play this song'}
      </button>
      <ul className="bars">
        {QUALITIES.map((quality) => {
          const same = sharing(library, index, quality.key);
          return (
            <li key={quality.key}>
              <button className="bar" onClick={() => setView('links', quality.key)}>
                <span>
                  {SHARES[quality.key].bar} · {same.length} {same.length === 1 ? 'song' : 'songs'}
                </span>
                <span aria-hidden>→</span>
              </button>
              {quality.key === linkedBy && (
                <p className="like">
                  {same
                    .filter((other) => isPlain(nameOf(library.songs[other])))
                    .slice(0, 3)
                    .map((other) => (
                      <button key={other} onClick={() => pick(other, position())}>
                        {nameOf(library.songs[other])}
                      </button>
                    ))}
                </p>
              )}
            </li>
          );
        })}
      </ul>
      <details className="engine">
        <summary>What the engine heard</summary>
        <Heard song={song} />
        <p className="scores">
          {QUALITIES.map((quality) => (
            <span key={quality.key}>
              {quality.name} {song.raw_rtp[quality.key].toFixed(1)}
            </span>
          ))}
        </p>
      </details>
      <Credit song={song} />
    </aside>
  );
}
