import { useEffect, useRef, useState, type RefObject } from 'react';
import type { Playlist as Saved } from '../../playlists';
import { nameOf, voiceOf, type Library } from '../library';
import { open, save, savedPlaylists, type Draft } from '../playlist';
import { Poster, keepPoster } from '../Poster';
import { StonePanel } from '../StonePanel';
import { useExplorer, type View } from '../store';
import { BlockView } from '../views/BlockView';
import { LandView } from '../views/LandView';
import { LinksView } from '../views/LinksView';
import { ShelfView } from '../views/ShelfView';

/**
 * The ways to look at the library. Each has a plain title and a sentence or two that say what it
 * shows and what can be done in it, so a view makes sense to someone who arrives at it first.
 */
const VIEWS: { key: View; name: string; title: string; hint: (count: number) => string }[] = [
  {
    key: 'poster',
    name: 'Poster',
    title: 'Your poster',
    hint: () =>
      'Your playlist as a poster: its stones as they sit in the block, and each song\u2019s name set by its scores.',
  },
  {
    key: 'block',
    name: 'Block',
    title: 'The block',
    hint: (count) =>
      `All ${count} songs, each a stone placed by its three scores and coloured by its mood. Songs that score alike sit side by side. Drag to turn the block. Click a stone to open the block at that song.`,
  },
  {
    key: 'land',
    name: 'Land',
    title: 'The land',
    hint: () =>
      'The same songs laid flat. A song\u2019s position is its Rhythm and Texture. The ground is higher where the songs nearby have higher Pitch, and each line marks a level. Drag to turn it. Click a dot to select that song.',
  },
  {
    key: 'shelf',
    name: 'Shelf',
    title: 'The shelf',
    hint: (count) =>
      `All ${count} songs in rows, grouped by mood. Search by song or artist, or click a stone to select it.`,
  },
  {
    key: 'links',
    name: 'Matches',
    title: 'Matching scores',
    hint: () =>
      'Songs that match the selected song on one score, drawn by their other two scores. Click any dot to select that song and compare the two.',
  },
];

/** Beside the poster: the playlist it was made from, and what can be done with it. */
function PosterSide({
  library,
  draft,
  poster,
}: {
  library: Library;
  draft: Draft;
  poster: RefObject<SVGSVGElement | null>;
}) {
  const startDraft = useExplorer((state) => state.startDraft);
  const goTo = useExplorer((state) => state.goTo);
  const setView = useExplorer((state) => state.setView);
  const pick = useExplorer((state) => state.pick);
  const [others, setOthers] = useState<Saved[]>([]);
  const [said, setSaid] = useState('');
  useEffect(() => {
    savedPlaylists().then(
      (all) => setOthers(all.filter((item) => item.id !== draft.saved?.id)),
      () => setOthers([]),
    );
  }, [draft.saved?.id, draft.saved?.revision]);
  const first = library.songs[draft.songs[0]];
  const last = library.songs[draft.songs[draft.songs.length - 1]];
  return (
    <aside className="panel poster-side" aria-label="Your playlist">
      <p className="by">
        {first.mood.label} → {last.mood.label} · {draft.songs.length} songs
      </p>
      <h2 className="name">{draft.name}</h2>
      <ol className="poster-songs">
        {draft.songs.map((song, i) => (
          <li key={draft.entries[i]}>
            <button style={voiceOf(library.songs[song])} onClick={() => pick(song)}>
              {nameOf(library.songs[song])}
            </button>
          </li>
        ))}
      </ol>
      <button
        className="play"
        onClick={() =>
          poster.current &&
          keepPoster(poster.current, draft.name).then(
            () => setSaid('The poster was downloaded as a picture.'),
            () => setSaid('The poster could not be made into a picture.'),
          )
        }
      >
        Download poster
      </button>
      {!draft.saved && (
        <button
          className="play quiet"
          onClick={() =>
            save(library, draft).then(
              (kept) => {
                useExplorer.setState({ draft: kept });
                setSaid('Saved in this browser.');
              },
              (error: Error) => setSaid(error.message),
            )
          }
        >
          Save playlist
        </button>
      )}
      <p className="by" role="status">
        {said}
      </p>
      <button className="play quiet" onClick={() => goTo(5)}>
        Back to the playlist
      </button>
      <button className="play quiet" onClick={() => setView('shelf')}>
        Explore the library
      </button>
      {others.length > 0 && (
        <div className="kept">
          <h3>Your saved playlists</h3>
          <ul>
            {others.slice(0, 6).map((item) => (
              <li key={item.id}>
                <button
                  onClick={() => {
                    const opened = open(library, item);
                    if (!opened)
                      return setSaid(
                        'That playlist has too few songs left in this library to open.',
                      );
                    startDraft(opened);
                  }}
                >
                  {item.name}
                </button>
                <span> · {item.entries.length} songs</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </aside>
  );
}

/** Steps 4 and 6. The whole library, looked at four ways. Step 6 adds the poster of a playlist that was made. */
export function LibraryStep({ library, keeping }: { library: Library; keeping: boolean }) {
  const view = useExplorer((state) => state.view);
  const draft = useExplorer((state) => state.draft);
  const full = useExplorer((state) => state.full);
  const setView = useExplorer((state) => state.setView);
  const goTo = useExplorer((state) => state.goTo);
  const poster = useRef<SVGSVGElement>(null);
  const hasPoster = keeping && draft !== null;
  const views = VIEWS.filter((item) => item.key !== 'poster' || hasPoster);
  const showing = views.find((item) => item.key === view) ?? views[0];
  return (
    <section className={`step library view-${showing.key}`}>
      <div className="tabs" role="tablist" aria-label="Ways to look at the library">
        {views.map((item) => (
          <button
            key={item.key}
            role="tab"
            aria-selected={item.key === showing.key}
            onClick={() => setView(item.key)}
          >
            {item.name}
          </button>
        ))}
      </div>
      {/* Only the block and the shelf have more to show, so only they offer it. */}
      {(showing.key === 'block' || showing.key === 'shelf') && (
        <div className="tabs inline detail" role="group" aria-label="How much is shown">
          <button aria-pressed={!full} onClick={() => useExplorer.setState({ full: false })}>
            Simple
          </button>
          <button aria-pressed={full} onClick={() => useExplorer.setState({ full: true })}>
            Full
          </button>
        </div>
      )}
      <div className="view" role="tabpanel" aria-label={showing.name}>
        {showing.key === 'poster' && draft ? (
          <div className="poster-stage">
            <Poster ref={poster} library={library} draft={draft} />
          </div>
        ) : showing.key === 'land' ? (
          <LandView library={library} />
        ) : showing.key === 'shelf' ? (
          <ShelfView library={library} />
        ) : showing.key === 'links' ? (
          <LinksView library={library} />
        ) : (
          <BlockView library={library} />
        )}
      </div>
      <div className="words">
        <h1 className="hero">{showing.title}</h1>
        <p className="hint">{showing.hint(library.songs.length)}</p>
      </div>
      <div className="beside">
        {showing.key === 'poster' && draft ? (
          <PosterSide library={library} draft={draft} poster={poster} />
        ) : (
          <StonePanel library={library} />
        )}
        <div className="onward">
          {!keeping && (
            <button className="play quiet" onClick={() => goTo(5)}>
              Next: a playlist
            </button>
          )}
          {keeping && !draft && (
            <button className="play quiet" onClick={() => goTo(5)}>
              Make a playlist to keep
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
