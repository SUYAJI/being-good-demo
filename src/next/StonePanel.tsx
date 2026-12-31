import { useMemo } from 'react';
import { timeLabel } from '../types';
import {
  SAME,
  artistOf,
  depthOf,
  depthSays,
  nameOf,
  nextMood,
  qualityOf,
  sharing,
  spelled,
  touching,
  voiceOf,
  type Library,
  type Quality,
} from './library';
import { Credit, Heard } from './parts';
import { Scales } from './Scales';
import { SongName } from './SongName';
import { useExplorer, useSounding } from './store';

const capital = (word: string) => word.charAt(0).toUpperCase() + word.slice(1);

/**
 * How many of the songs that match on one score are also neighbours in the block. It is the one
 * thing the scales cannot show: matching on one score does not make two songs near.
 */
function matchSays(matches: number, near: number, score: string) {
  const same = `about the same for ${score}`;
  if (matches === 0) return `No other song scores ${same}.`;
  if (matches === 1)
    return `One song scores ${same}, and it is ${near ? '' : 'not '}one of its neighbours in the block.`;
  if (near === matches)
    return `All ${spelled(matches)} songs that score ${same} are also its neighbours in the block.`;
  if (near === 0)
    return `${matches} songs score ${same}. None of them is a neighbour in the block.`;
  return `${matches} songs score ${same}. ${capital(spelled(near))} of them ${
    near === 1 ? 'is also a neighbour' : 'are also neighbours'
  } in the block.`;
}

/**
 * The selected song: what it is, its mood and how far inside that mood it sits, its three scores
 * on their scales, the song selected before it marked on the same scales, its neighbours in the
 * block, what the engine heard, and the credit it is owed.
 */
export function StonePanel({ library }: { library: Library }) {
  const index = useExplorer((state) => state.song);
  const before = useExplorer((state) => state.before);
  const draft = useExplorer((state) => state.draft);
  const sounding = useSounding();
  const linkedBy = useExplorer((state) => state.linkedBy);
  const togglePlay = useExplorer((state) => state.togglePlay);
  const pick = useExplorer((state) => state.pick);
  const setView = useExplorer((state) => state.setView);
  const stopComparing = useExplorer((state) => state.stopComparing);
  const goTo = useExplorer((state) => state.goTo);
  const playDraft = useExplorer((state) => state.playDraft);
  const song = library.songs[index];
  const pointed = useExplorer((state) => state.pointed);
  // The song under the pointer takes the rings while the pointer is on it. Otherwise they stand
  // for the song that was selected before this one.
  // The song being matched is the one compared against only while Matches is the view in front.
  const inMatches = useExplorer((state) => state.view === 'links');
  const anchor = useExplorer((state) => (state.view === 'links' ? state.anchor : null));
  // In Matches the rings stay on the song being matched, whichever match is selected.
  const held = anchor !== null && anchor !== index ? anchor : before !== index ? before : null;
  const against = pointed !== null && pointed !== index ? pointed : held;
  const other = against === null ? null : library.songs[against];
  const depth = depthOf(song);
  const beside = touching(library, index);
  const next = nextMood(library, song);
  const matching = useMemo(
    () =>
      Object.fromEntries(
        (['R', 'T', 'P'] as Quality[]).map((quality) => [
          quality,
          sharing(library, index, quality),
        ]),
      ) as Record<Quality, number[]>,
    [library, index],
  );
  const matches = matching[linkedBy];
  const near = matches.filter((match) => beside.includes(match)).length;
  const place = draft ? draft.songs.indexOf(index) : -1;
  return (
    <aside className="panel" aria-label="The selected song">
      <p className="by">
        Song by {artistOf(song)} · {timeLabel(song.duration_seconds)}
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
      <button className={sounding === index ? 'play sounding' : 'play'} onClick={togglePlay}>
        <i className="dot" />
        {sounding === index ? 'Pause' : 'Play this song'}
      </button>
      {/* What is sounding and what is selected can differ. When they do, the panel says so. */}
      {sounding !== null && sounding !== index && (
        <p className="now-playing">
          <i className="ring sounding" aria-hidden />
          Playing: <SongName library={library} song={sounding} stone={false} />.{' '}
          <button className="text" onClick={() => pick(sounding)}>
            Select it
          </button>
        </p>
      )}
      {draft && place >= 0 && (
        <p className="now-playing">
          Song {place + 1} of {draft.songs.length} in {draft.name}.{' '}
          <button
            className="text"
            onClick={() => {
              goTo(5);
              playDraft(place);
            }}
          >
            Play the playlist from here
          </button>
        </p>
      )}
      {/* One line that is always here. It says which song the rings on the scales stand for. */}
      <p className="comparing-with">
        <i className="ring" aria-hidden />
        {other === null ? (
          <span>Point at another song, or choose one, to see it on these scales.</span>
        ) : against === pointed ? (
          <span>
            <SongName library={library} song={against as number} stone={false} />,{' '}
            {other.mood.label}
          </span>
        ) : (
          <>
            <span>
              Compared with{' '}
              <button className="text" onClick={() => held !== null && pick(held)}>
                <SongName library={library} song={against as number} stone={false} by={false} />
              </button>
              , {other.mood.label}
            </span>
            {/* The song being matched is not something to stop comparing with: Matches is about it. */}
            {held !== anchor && (
              <button className="text" onClick={stopComparing}>
                Stop comparing
              </button>
            )}
          </>
        )}
      </p>
      <Scales
        song={song}
        other={other}
        // Matches is already about one song's matches. This song's own counts are left out
        // there, so two sets of numbers are never on screen together.
        matches={
          inMatches
            ? undefined
            : { R: matching.R.length, T: matching.T.length, P: matching.P.length }
        }
        active={linkedBy}
        onOpen={(quality) => {
          // A score's matches are always this song's own: it becomes the song being matched.
          useExplorer.setState({ anchor: index });
          setView('links', quality);
        }}
      />
      {!inMatches && (
        <p className="answers" role="status">
          {matchSays(matches.length, near, qualityOf(linkedBy).name)}
        </p>
      )}
      <details className="engine">
        <summary>
          {beside.length === 1 ? 'Its 1 neighbour' : `Its ${beside.length} neighbours`} in the block
        </summary>
        <p className="like">
          {beside.map((neighbour) => (
            <button key={neighbour} onClick={() => pick(neighbour)}>
              {nameOf(library.songs[neighbour])}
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
