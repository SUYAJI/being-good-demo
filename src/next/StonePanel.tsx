import { timeLabel } from '../types';
import {
  QUALITIES,
  artistOf,
  depthOf,
  depthSays,
  nameOf,
  nextMood,
  sharing,
  spelled,
  touching,
  voiceOf,
  type Library,
} from './library';
import { Credit, Heard } from './parts';
import { useExplorer } from './store';
import { SHARES } from './views/LinksView';

const isPlain = (name: string) => /^[A-Za-z' ]{1,18}$/.test(name);

/**
 * The song in focus: what it is, how deep it sits in its mood, the songs that share a quality
 * with it, the stones touching it, what the engine heard, and the credit it is owed.
 */
const capital = (word: string) => word.charAt(0).toUpperCase() + word.slice(1);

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
  const depth = depthOf(song);
  const beside = touching(library, index);
  const next = nextMood(library, song);
  const shared = sharing(library, index, linkedBy);
  const touched = shared.filter((other) => beside.includes(other)).length;
  return (
    <aside className="panel" aria-label="The song in focus">
      <p className="by">
        {artistOf(song)} · {timeLabel(song.duration_seconds)}
      </p>
      <h2 className="name" style={voiceOf(song)}>
        {nameOf(song)}
      </h2>
      <p className="mood">
        <i className="dot" />
        {song.mood.label}
      </p>
      {depth !== null && (
        <p className="depth">
          {depthSays(depth)} {song.mood.label}
          <span className="meter" aria-hidden>
            <i style={{ width: `${depth * 10}%` }} />
          </span>
          <span className="sr-only">, {depth.toFixed(1)} of 10</span>
        </p>
      )}
      {next && (
        <p className="why">
          {next.steps === 1 ? 'A little' : next.steps === 2 ? 'Somewhat' : 'Much'}{' '}
          {next.more ? 'more' : 'less'}{' '}
          {QUALITIES.find((quality) => quality.key === next.quality)?.name} and it would be{' '}
          {library.scene.categories?.find((mood) => mood.id === next.mood)?.label ?? next.mood}.
        </p>
      )}
      <button className="play" onClick={togglePlay}>
        <i className="dot" />
        {playing ? 'Pause' : 'Play this song'}
      </button>
      <ul className="bars">
        {QUALITIES.map((quality) => {
          const same = sharing(library, index, quality.key);
          const share = SHARES[quality.key];
          return (
            <li key={quality.key}>
              <button className="bar" onClick={() => setView('links', quality.key)}>
                <span>
                  <b>{quality.name}</b> · {same.length} {same.length === 1 ? share.one : share.many}
                </span>
                <span aria-hidden>→</span>
              </button>
              {quality.key === linkedBy && (
                <p className="like">
                  {same
                    .filter((other) => isPlain(nameOf(library.songs[other])))
                    .slice(0, 3)
                    .map((other) => (
                      <button key={other} onClick={() => pick(other)}>
                        {nameOf(library.songs[other])}
                      </button>
                    ))}
                </p>
              )}
            </li>
          );
        })}
      </ul>
      <p className="answers" role="status">
        {shared.length === 0
          ? `No other song ${SHARES[linkedBy].one}.`
          : `${shared.length === 1 ? 'One song' : `${shared.length} songs`} ${SHARES[linkedBy][shared.length === 1 ? 'one' : 'many']}. ${
              touched === 0
                ? 'None of them touches it'
                : touched === 1
                  ? shared.length === 1
                    ? 'It touches it too'
                    : 'One of them touches it'
                  : `${capital(spelled(touched))} of them touch it`
            }.`}{' '}
        Sharing one quality is not the same as sitting near.
      </p>
      <details className="engine">
        <summary>
          Touches {beside.length} {beside.length === 1 ? 'stone' : 'stones'}
        </summary>
        <p className="like">
          {beside.map((other) => (
            <button key={other} onClick={() => pick(other)}>
              {nameOf(library.songs[other])}
            </button>
          ))}
        </p>
      </details>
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
      <button className="text" onClick={() => useExplorer.setState({ making: true })}>
        How this stone was made
      </button>
      <Credit song={song} />
    </aside>
  );
}
