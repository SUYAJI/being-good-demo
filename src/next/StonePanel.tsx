import { timeLabel } from '../types';
import {
  QUALITIES,
  artistOf,
  compared,
  depthOf,
  depthSays,
  listed,
  nameOf,
  nextMood,
  qualityOf,
  sharing,
  spelled,
  touching,
  voiceOf,
  type Library,
} from './library';
import { Credit, Heard } from './parts';
import { useExplorer } from './store';

const isPlain = (name: string) => /^[A-Za-z' ]{1,18}$/.test(name);

/**
 * The selected song: what it is, its mood and how far inside that mood it sits, how it compares
 * with the song selected before it, its three scores and the songs that match each one, its
 * neighbours in the block, what the engine heard, and the credit it is owed.
 */
export function StonePanel({ library }: { library: Library }) {
  const index = useExplorer((state) => state.song);
  const before = useExplorer((state) => state.before);
  const sounding = useExplorer((state) =>
    state.sound && state.listening.playing ? state.listening.song : null,
  );
  const linkedBy = useExplorer((state) => state.linkedBy);
  const togglePlay = useExplorer((state) => state.togglePlay);
  const pick = useExplorer((state) => state.pick);
  const setView = useExplorer((state) => state.setView);
  const song = library.songs[index];
  const depth = depthOf(song);
  const beside = touching(library, index);
  const next = nextMood(library, song);
  const matches = sharing(library, index, linkedBy);
  const near = matches.filter((other) => beside.includes(other)).length;
  const matched = qualityOf(linkedBy);
  const rest = QUALITIES.filter((quality) => quality.key !== linkedBy).map(
    (quality) => quality.name,
  );
  return (
    <aside className="panel" aria-label="The selected song">
      <p className="by">
        {artistOf(song)} · {timeLabel(song.duration_seconds)}
      </p>
      <h2 className={nameOf(song).length > 20 ? 'name long' : 'name'} style={voiceOf(song)}>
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
          With {next.steps === 1 ? 'a little' : next.steps === 2 ? 'somewhat' : 'much'}{' '}
          {next.more ? 'more' : 'less'} {qualityOf(next.quality).name} it would be{' '}
          {library.scene.categories?.find((mood) => mood.id === next.mood)?.label ?? next.mood}.
        </p>
      )}
      <button className="play" onClick={togglePlay}>
        <i className="dot" />
        {sounding === index ? 'Pause' : 'Play this song'}
      </button>
      {/* What is sounding and what is selected can differ. When they do, the panel says so. */}
      {sounding !== null && sounding !== index && (
        <p className="now-playing">
          Playing now: {nameOf(library.songs[sounding])}.{' '}
          <button className="text" onClick={() => pick(sounding)}>
            Select it
          </button>
        </p>
      )}
      {before !== null && before !== index && (
        <div className="compare">
          <h3>Compared with {nameOf(library.songs[before])}</h3>
          <p>{compared(song, library.songs[before])}</p>
          <button className="text" onClick={() => pick(before)}>
            Go back to {nameOf(library.songs[before])}
          </button>
        </div>
      )}
      <ul className="bars">
        {QUALITIES.map((quality) => {
          const same = sharing(library, index, quality.key);
          return (
            <li key={quality.key}>
              <button
                className="bar"
                aria-pressed={quality.key === linkedBy}
                onClick={() => setView('links', quality.key)}
              >
                <span>
                  <b>
                    {quality.name} {song.raw_rtp[quality.key].toFixed(1)}
                  </b>{' '}
                  · {same.length === 1 ? '1 song matches' : `${same.length} songs match`}
                </span>
                <span aria-hidden>→</span>
              </button>
              {quality.key === linkedBy && same.length > 0 && (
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
        {matches.length === 0
          ? `No other song matches its ${matched.name}.`
          : `${matches.length === 1 ? 'One song matches' : `${matches.length} songs match`} its ${matched.name}. ${
              near === matches.length
                ? matches.length === 1
                  ? 'It is also a neighbour in the block.'
                  : 'All of them are also its neighbours in the block.'
                : `${
                    near === 0
                      ? 'None of them is a neighbour in the block'
                      : near === 1
                        ? 'Only one of them is a neighbour in the block'
                        : `Only ${spelled(near)} of them are neighbours in the block`
                  }. The others differ from it in ${listed(rest)}, which places them elsewhere.`
            }`}
      </p>
      <details className="engine">
        <summary>
          {beside.length === 1 ? 'Its 1 neighbour' : `Its ${beside.length} neighbours`} in the block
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
      </details>
      <button className="text" onClick={() => useExplorer.setState({ making: true })}>
        How a song becomes a stone
      </button>
      <Credit song={song} />
    </aside>
  );
}
