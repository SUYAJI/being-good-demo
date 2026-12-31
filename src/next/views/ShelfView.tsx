import { useEffect, useMemo, useState, useRef } from 'react';
import { postJSON } from '../../api';
import {
  clearFilters,
  filterPayload,
  filtersActive,
  toggleMood,
  type FilterState,
} from '../../FilterPanel';
import type { Recording } from '../../types';
import { QUALITIES, artistOf, nameOf, voiceOf, type Library } from '../library';
import { INK, MOOD_ORDER, stoneColour } from '../palette';
import { Glyph } from '../scene/Glyph';
import { useNarrow } from '../screen';
import { useExplorer, useSounding } from '../store';

type Shelved = { item: Recording; index: number };
const HALF_POINTS = ['1', '1.5', '2', '2.5', '3', '3.5', '4', '4.5', '5'];

/**
 * Every stone on a shelf. On a wide screen each mood has a column. On a narrow one a mood is
 * shown at a time. A search or a filter always answers with one list of the songs that match,
 * whatever their mood. The filtering itself is done by the first explorer's rules, used as they are.
 */
export function ShelfView({ library }: { library: Library }) {
  const song = useExplorer((state) => state.song);
  const pick = useExplorer((state) => state.pick);
  const sounding = useSounding();
  const narrow = useNarrow();
  const tools = useExplorer((state) => state.full);
  const [query, setQuery] = useState('');
  const [full, setFull] = useState(false);
  const [open, setOpen] = useState(false);
  const [filters, setFilters] = useState<FilterState>(clearFilters);
  const [passing, setPassing] = useState<Set<string> | null>(null);
  const [mood, setMood] = useState(library.songs[song].mood.id);
  const asked = query.trim().toLocaleLowerCase();
  const categories = useMemo(() => library.scene.categories ?? [], [library]);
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
  const filtering = filtersActive(filters);
  useEffect(() => {
    if (!filtering) return setPassing(null);
    let current = true;
    postJSON<{ recording_ids: string[] }>('query', {
      scope: library.scene.scope,
      revision: library.scene.revision,
      ...filterPayload(filters, categories, library.scene.intensity_available ?? true),
    }).then(
      (answer) => current && setPassing(new Set(answer.recording_ids)),
      () => current && setPassing(new Set()),
    );
    return () => {
      current = false;
    };
  }, [library, filters, filtering, categories]);
  const found = useMemo(
    () =>
      asked || filtering
        ? moods
            .flatMap((column) => column.songs)
            .filter(
              ({ item }) =>
                (!filtering || (passing?.has(item.recording_id) ?? false)) &&
                `${nameOf(item)} ${artistOf(item)} ${item.mood.label}`
                  .toLocaleLowerCase()
                  .includes(asked),
            )
            .sort((a, b) => nameOf(a.item).localeCompare(nameOf(b.item)))
        : null,
    [moods, asked, filtering, passing],
  );
  const bound = (axis: number, end: 0 | 1, value: string) =>
    setFilters({
      ...filters,
      bounds: filters.bounds.map((pair, at) =>
        at === axis
          ? ((end === 0 ? [value, pair[1]] : [pair[0], value]) as [string, string])
          : pair,
      ),
    });
  // The selected song's stone is brought into view when the shelf opens and when the selection changes.
  const shelf = useRef<HTMLDivElement>(null);
  useEffect(() => {
    shelf.current
      ?.querySelector('.shelf-stone[aria-pressed="true"]')
      ?.scrollIntoView?.({ block: 'center', inline: 'nearest' });
  }, [song]);
  const stone = ({ item, index }: Shelved) => (
    <li key={index}>
      <button
        className={sounding === index ? 'shelf-stone sounding' : 'shelf-stone'}
        aria-pressed={index === song}
        onPointerEnter={() => useExplorer.setState({ pointed: index })}
        onPointerLeave={() => useExplorer.setState({ pointed: null })}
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
    <div className="shelf-view" ref={shelf}>
      <div className="shelf-tools">
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={`Search ${library.songs.length} songs`}
          aria-label="Search the songs by name, artist or mood"
        />
        {tools && (
          <>
            <button
              className="chip"
              aria-pressed={open || filtering}
              aria-expanded={open}
              onClick={() => setOpen(!open)}
            >
              Filters
            </button>
            <button className="chip" aria-pressed={full} onClick={() => setFull(!full)}>
              Scores
            </button>
          </>
        )}
        {found && (
          <p className="by" role="status">
            {found.length === 0
              ? 'No song matches that.'
              : `${found.length} ${found.length === 1 ? 'song matches' : 'songs match'}.`}
          </p>
        )}
      </div>
      {open && (
        <div className="filters" role="group" aria-label="Filters">
          <div className="filter-moods">
            {moods.map((column) => (
              <button
                key={column.id}
                className="chip"
                aria-pressed={filters.moods === null || filters.moods.includes(column.id)}
                onClick={() => setFilters(toggleMood(filters, column.id, categories))}
              >
                <i style={{ background: stoneColour(column.id, null) }} />
                {column.label}
              </button>
            ))}
          </div>
          {QUALITIES.map((quality, axis) => (
            <label key={quality.key} className="filter-range">
              <b>{quality.name}</b> from
              <select
                value={filters.bounds[axis][0]}
                aria-label={`${quality.name} from`}
                onChange={(event) => bound(axis, 0, event.target.value)}
              >
                <option value="">any</option>
                {HALF_POINTS.map((point) => (
                  <option key={point}>{point}</option>
                ))}
              </select>
              to
              <select
                value={filters.bounds[axis][1]}
                aria-label={`${quality.name} to`}
                onChange={(event) => bound(axis, 1, event.target.value)}
              >
                <option value="">any</option>
                {HALF_POINTS.map((point) => (
                  <option key={point}>{point}</option>
                ))}
              </select>
            </label>
          ))}
          <label className="filter-range">
            <b>How deep in its mood</b>
            <input
              type="range"
              min={1}
              max={9}
              step={1}
              value={filters.minimum}
              onChange={(event) => setFilters({ ...filters, minimum: Number(event.target.value) })}
            />
            {filters.minimum === 1 ? 'any' : `at least ${filters.minimum} of 10`}
          </label>
          <button className="text" disabled={!filtering} onClick={() => setFilters(clearFilters())}>
            Clear filters
          </button>
        </div>
      )}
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
