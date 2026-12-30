import { useMemo, useRef } from 'react';
import { sourcesOf } from '../types';
import { nameOf, type Library } from './library';
import { Credit } from './parts';

/** What this is, where the songs come from, and the credit each one is owed. */
export function Credits({ library }: { library: Library }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const songs = useMemo(
    () => [...library.songs].sort((a, b) => nameOf(a).localeCompare(nameOf(b))),
    [library],
  );
  return (
    <>
      <button className="about-link" onClick={() => dialog.current?.showModal()}>
        About and credits
      </button>
      <dialog ref={dialog} className="about" aria-labelledby="about-title">
        <form method="dialog">
          <button className="chip">Close</button>
        </form>
        <h2 id="about-title">About and credits</h2>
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
        <p>
          The {library.songs.length} songs come from {sourcesOf(library.songs).join(' and ')}. Each is
          used noncommercially under its own licence, with credit to the artist and the source.
          Playlists you keep stay in this browser.
        </p>
        <ol className="credits">
          {songs.map((song) => (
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
