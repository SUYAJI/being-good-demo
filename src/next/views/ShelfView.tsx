import { useMemo, useState } from 'react';
import type { Recording } from '../../types';
import { artistOf, nameOf, voiceOf, type Library } from '../library';
import { INK, MOOD_ORDER, stoneColour } from '../palette';
import { Glyph } from '../scene/Glyph';
import { useNarrow } from '../screen';
import { useExplorer } from '../store';

type Shelved = { item: Recording; index: number };

/**
 * Every stone on a shelf. On a wide screen each mood has a column. On a narrow one a mood is
 * shown at a time. A search always answers with one list of the songs that match, whatever their mood.
 */
export function ShelfView({ library }: { library: Library }) {
  const song = useExplorer((state) => state.song);
  const pick = useExplorer((state) => state.pick);
  const narrow = useNarrow();
  const [query, setQuery] = useState('');
  const [full, setFull] = useState(false);
  const [mood, setMood] = useState(library.songs[song].mood.id);
  const asked = query.trim().toLocaleLowerCase();
  const moods = useMemo(
    () =>
      MOOD_ORDER.map((id) => {
        const songs = library.songs
          .map((item, index) => ({ item, index }))
          .filter(({ item }) => item.mood.id === id)
          .sort((a, b) => nameOf(a.item).localeCompare(nameOf(b.item)));
        return { id, label: songs[0]?.item.mood.label ?? id, songs };
      }),
    [library],
  );
  const found = useMemo(
    () =>
      asked
        ? moods
            .flatMap((column) => column.songs)
            .filter(({ item }) =>
              `${nameOf(item)} ${artistOf(item)} ${item.mood.label}`
                .toLocaleLowerCase()
                .includes(asked),
            )
            .sort((a, b) => nameOf(a.item).localeCompare(nameOf(b.item)))
        : null,
    [moods, asked],
  );
  const stone = ({ item, index }: Shelved) => (
    <li key={index}>
      <button
        className="shelf-stone"
        aria-pressed={index === song}
        title={nameOf(item)}
        onClick={() => pick(index)}
      >
        <Glyph stone={library.stones[index]} colour={stoneColour(item.mood.id, null)} edge={INK} />
        <span className="name" style={voiceOf(item)}>
          {nameOf(item)}
        </span>
        {full && (
          <span className="scores">
            <span>Rhythm {item.raw_rtp.R.toFixed(1)}</span>
            <span>Texture {item.raw_rtp.T.toFixed(1)}</span>
            <span>Pitch {item.raw_rtp.P.toFixed(1)}</span>
          </span>
        )}
      </button>
    </li>
  );
  const shown = moods.find((column) => column.id === mood) ?? moods[0];
  return (
    <div className="shelf-view">
      <div className="shelf-tools">
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={`Search ${library.songs.length} songs`}
          aria-label="Search the songs by name, artist or mood"
        />
        <button className="chip" aria-pressed={full} onClick={() => setFull(!full)}>
          Scores
        </button>
        {found && (
          <p className="by" role="status">
            {found.length === 0
              ? 'No song matches that.'
              : `${found.length} ${found.length === 1 ? 'song matches' : 'songs match'}.`}
          </p>
        )}
      </div>
      {found ? (
        <ul className="shelf-grid">{found.map(stone)}</ul>
      ) : narrow ? (
        <>
          <div className="mood-chips" role="tablist" aria-label="Which mood's shelf to show">
            {moods.map((column) => (
              <button
                key={column.id}
                role="tab"
                className="chip"
                aria-selected={column.id === shown.id}
                onClick={() => setMood(column.id)}
              >
                <i style={{ background: stoneColour(column.id, null) }} />
                {column.label}
              </button>
            ))}
          </div>
          <ul className="shelf-grid" aria-label={`${shown.label}, ${shown.songs.length} songs`}>
            {shown.songs.map(stone)}
          </ul>
        </>
      ) : (
        <div className="shelf">
          {moods.map((column) => (
            <section key={column.id} aria-label={`${column.label}, ${column.songs.length} songs`}>
              <h3>
                <i style={{ background: stoneColour(column.id, null) }} />
                {column.label}
              </h3>
              <ul>{column.songs.map(stone)}</ul>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
