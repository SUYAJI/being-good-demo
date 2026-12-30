import { useEffect, useRef, useState } from 'react';
import type { Playlist as Saved } from '../../playlists';
import type { Library } from '../library';
import { keptPlaylists, open } from '../playlist';
import { Poster, keepPoster } from '../Poster';
import { StonePanel } from '../StonePanel';
import { useExplorer, type View } from '../store';
import { BlockView } from '../views/BlockView';
import { LandView } from '../views/LandView';
import { LinksView } from '../views/LinksView';
import { ShelfView } from '../views/ShelfView';

const VIEWS: { key: View; name: string; hero: (count: number) => string[]; hint: string }[] = [
  {
    key: 'block',
    name: 'Block',
    hero: (count) => [`${count} stones.`, 'One block.'],
    hint: 'Drag to turn it. Pick a stone and it opens to that stone.',
  },
  {
    key: 'land',
    name: 'Land',
    hero: () => ['The block,', 'as land.'],
    hint: 'Rhythm runs one way and Texture the other. The ground rises with Pitch, and each line is a level of it.',
  },
  {
    key: 'shelf',
    name: 'Shelf',
    hero: () => ['Every stone,', 'on a shelf.'],
    hint: 'A column to a mood. Pick any stone to hear it.',
  },
  {
    key: 'links',
    name: 'Links',
    hero: () => ['What it', 'shares.'],
    hint: 'Every song is a dot. The ones joined to the middle share one quality with the song in focus.',
  },
];

/** The poster of the playlist that was made, and the playlists kept in this browser. */
function Keepsake({ library }: { library: Library }) {
  const draft = useExplorer((state) => state.draft);
  const setDraft = useExplorer((state) => state.setDraft);
  const goTo = useExplorer((state) => state.goTo);
  const poster = useRef<SVGSVGElement>(null);
  const [kept, setKept] = useState<Saved[]>([]);
  const [said, setSaid] = useState('');
  useEffect(() => {
    keptPlaylists().then(setKept, () => setKept([]));
  }, [draft?.saved?.revision]);
  const others = kept.filter((item) => item.id !== draft?.saved?.id);
  return (
    <div className="keepsake">
      {draft ? (
        <>
          <Poster ref={poster} library={library} draft={draft} />
          <button
            className="play"
            onClick={() =>
              poster.current &&
              keepPoster(poster.current, draft.name).then(
                () => setSaid('The poster was saved as a picture.'),
                () => setSaid('The poster could not be saved.'),
              )
            }
          >
            Keep the poster
          </button>
        </>
      ) : (
        <>
          <p className="by">A playlist you make becomes a poster here.</p>
          <button className="play quiet" onClick={() => goTo(5)}>
            Make a playlist
          </button>
        </>
      )}
      <p className="by" aria-live="polite">
        {said}
      </p>
      {others.length > 0 && (
        <div className="kept">
          <h3>Kept in this browser</h3>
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
                    setDraft(opened);
                    goTo(5);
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
    </div>
  );
}

/** Steps 4 and 6. The whole library, looked at four ways. Step 6 adds what you keep. */
export function LibraryStep({ library, keeping }: { library: Library; keeping: boolean }) {
  const view = useExplorer((state) => state.view);
  const setView = useExplorer((state) => state.setView);
  const goTo = useExplorer((state) => state.goTo);
  const aside = useExplorer((state) => state.listening.aside !== null);
  const backToPlaylist = useExplorer((state) => state.backToPlaylist);
  const showing = VIEWS.find((item) => item.key === view) ?? VIEWS[0];
  return (
    <section className={`step library view-${view}${keeping ? ' keeping' : ''}`}>
      <div className="tabs" role="tablist" aria-label="Ways to look at the library">
        {VIEWS.map((item) => (
          <button
            key={item.key}
            role="tab"
            aria-selected={item.key === view}
            onClick={() => setView(item.key)}
          >
            {item.name}
          </button>
        ))}
      </div>
      <div className="view" role="tabpanel" aria-label={showing.name}>
        {view === 'block' ? (
          <BlockView library={library} />
        ) : view === 'land' ? (
          <LandView library={library} />
        ) : view === 'shelf' ? (
          <ShelfView library={library} />
        ) : (
          <LinksView library={library} />
        )}
      </div>
      <div className="words">
        <h1 className="hero">
          {showing.hero(library.songs.length).map((line) => (
            <span key={line}>{line}</span>
          ))}
        </h1>
        <p className="hint">{showing.hint}</p>
      </div>
      <div className="beside">
        {keeping && <Keepsake library={library} />}
        <StonePanel library={library} />
        <div className="onward">
          {aside && (
            <button className="play quiet" onClick={backToPlaylist}>
              Back to the playlist
            </button>
          )}
          {!keeping && (
            <button className="play quiet" onClick={() => goTo(5)}>
              Next: a playlist
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
