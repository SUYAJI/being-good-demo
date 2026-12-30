import { useMemo, useState } from 'react';
import { artistOf, nameOf, voiceOf, type Library } from '../library';
import { INK, MOOD_ORDER, stoneColour } from '../palette';
import { Glyph } from '../scene/Glyph';
import { position } from '../sound';
import { useExplorer } from '../store';

/** Every stone on a shelf, a column to a mood. "Full" adds each stone's three scores. */
export function ShelfView({ library }: { library: Library }) {
  const song = useExplorer((state) => state.song);
  const pick = useExplorer((state) => state.pick);
  const [query, setQuery] = useState('');
  const [full, setFull] = useState(false);
  const columns = useMemo(() => {
    const asked = query.trim().toLocaleLowerCase();
    return MOOD_ORDER.map((mood) => {
      const all = library.songs
        .map((item, index) => ({ item, index }))
        .filter(({ item }) => item.mood.id === mood);
      return {
        mood,
        label: all[0]?.item.mood.label ?? mood,
        songs: all
          .filter(({ item }) =>
            `${nameOf(item)} ${artistOf(item)} ${item.mood.label}`
              .toLocaleLowerCase()
              .includes(asked),
          )
          .sort((a, b) => nameOf(a.item).localeCompare(nameOf(b.item))),
      };
    });
  }, [library, query]);
  const shown = columns.reduce((sum, column) => sum + column.songs.length, 0);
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
          {full ? 'Names and scores' : 'Names only'}
        </button>
        <p className="sr-only" aria-live="polite">
          {shown} songs shown
        </p>
      </div>
      <div className="shelf">
        {columns.map((column) => (
          <section key={column.mood} aria-label={`${column.label}, ${column.songs.length} songs`}>
            <h3>
              <i style={{ background: stoneColour(column.mood, null) }} />
              {column.label}
            </h3>
            <ul>
              {column.songs.map(({ item, index }) => (
                <li key={index}>
                  <button
                    className="shelf-stone"
                    aria-pressed={index === song}
                    title={nameOf(item)}
                    onClick={() => pick(index, position())}
                  >
                    <Glyph
                      stone={library.stones[index]}
                      colour={stoneColour(item.mood.id, null)}
                      edge={INK}
                    />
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
              ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}
