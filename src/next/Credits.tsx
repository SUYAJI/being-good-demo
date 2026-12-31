import { useMemo, useRef, useState } from 'react';
import { sourcesOf } from '../types';
import { nameOf, type Library } from './library';
import { Credit } from './parts';
import { useExplorer } from './store';

/** Where the rest of Sky Fuzell-Casey's work is. */
export const PORTFOLIO = 'https://skyfuzellcasey.studio/';

/** What Being Good is, who made the Explorer, and the credit each song is owed. */
export function Credits({ library }: { library: Library }) {
  const dialog = useRef<HTMLDialogElement>(null);
  // The list of every song is long, so it is only put on the page once it has been asked for.
  const [asked, setAsked] = useState(false);
  const songs = useMemo(
    () => [...library.songs].sort((a, b) => nameOf(a).localeCompare(nameOf(b))),
    [library],
  );
  return (
    <>
      <button
        className="about-link"
        onClick={() => {
          setAsked(true);
          dialog.current?.showModal?.();
        }}
      >
        About and credits
      </button>
      <dialog ref={dialog} className="about" aria-labelledby="about-title">
        <form method="dialog">
          <button className="chip">Close</button>
        </form>
        <h2 id="about-title">About and credits</h2>
        <h3>Being Good</h3>
        <p>
          Being Good describes music by how it sounds, not by genre or tags. Every song gets three
          scores from 1 to 5, for Rhythm, Texture and Pitch. Those scores give it a place in the
          block, and its mood is read from that place.
        </p>
        <p>
          Being Good was a research project, from 2013 to 2024, that led to granted U.S. patents on
          describing and organizing music by Rhythm, Texture and Pitch. Every score here was worked
          out ahead of time by the Being Good engine from each song's own audio.
        </p>
        <button
          className="text"
          onClick={() => {
            dialog.current?.close();
            useExplorer.setState({ making: true });
          }}
        >
          See how a song becomes a stone
        </button>
        <h3>What it cannot tell you</h3>
        <p>
          The scores are estimates. The engine was fitted to scores that people gave a reference set
          of recordings, and it can be wrong about a song. A score describes a whole recording, so a
          song that changes a great deal is still given one place. A mood names a region of the
          block. It is not a promise of what you will feel.
        </p>
        <h3>The Explorer</h3>
        <p>
          The Explorer was designed and built by{' '}
          <a href={PORTFOLIO} target="_blank" rel="noopener">
            Sky Fuzell-Casey
          </a>
          , one of the inventors of Being Good. It shows the engine's results. The engine itself is
          not part of it. More of Sky's work is at{' '}
          <a href={PORTFOLIO} target="_blank" rel="noopener">
            skyfuzellcasey.studio
          </a>
          .
        </p>
        <h3>The music</h3>
        <p>
          The {library.songs.length} songs come from {sourcesOf(library.songs).join(' and ')}. Each
          is used noncommercially under its own licence, with credit to the artist and the source.
          Playlists you save stay in this browser.
        </p>
        <ol className="credits">
          {asked &&
            songs.map((song) => (
              <li key={song.recording_id}>
                <b>{nameOf(song)}</b>
                <Credit song={song} />
              </li>
            ))}
        </ol>
      </dialog>
    </>
  );
}
