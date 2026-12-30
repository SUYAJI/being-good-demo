import { useEffect, useMemo, useRef, useState } from 'react';
import type { Playlist as Saved } from '../../playlists';
import {
  BLOCK_CENTRE,
  artistOf,
  between,
  changed,
  nameOf,
  voiceOf,
  type Library,
  type Place,
} from '../library';
import { MOOD_ORDER, mineralOf, paleOf, stoneColour } from '../palette';
import {
  keep,
  keptPlaylists,
  makePlaylist,
  open,
  startsOf,
  swapOne,
  tryDifferent,
  type Draft,
} from '../playlist';
import { Block, type Look } from '../scene/Block';
import { seen } from '../scene/flatStones';
import { Glyph, StonesInPlace } from '../scene/Glyph';
import { Marker, Turn } from '../scene/Marker';
import { Scene } from '../scene/Stone';
import { useExplorer } from '../store';

/** Before there is a playlist: choose the mood it starts in and the mood it ends in. */
function Choosing({ library }: { library: Library }) {
  const song = useExplorer((state) => state.song);
  const setDraft = useExplorer((state) => state.setDraft);
  const playDraft = useExplorer((state) => state.playDraft);
  const moods = useMemo(() => {
    const able = startsOf(library);
    return MOOD_ORDER.flatMap((id) => able.filter((mood) => mood.id === id));
  }, [library]);
  const [start, setStart] = useState<string | null>(library.songs[song].mood.id);
  const [end, setEnd] = useState<string | null>(null);
  const [said, setSaid] = useState('');
  const [kept, setKept] = useState<Saved[]>([]);
  useEffect(() => {
    keptPlaylists().then(setKept, () => setKept([]));
  }, []);
  const begin = (draft: Draft | null) => {
    if (!draft)
      return setSaid('The library could not fill that playlist. Try another pair of moods.');
    setDraft(draft);
    playDraft(0);
  };
  const row = (legend: string, chosen: string | null, choose: (mood: string) => void) => (
    <fieldset className="mood-row">
      <legend>{legend}</legend>
      <div className="tiles">
        {moods.map((mood) => (
          <button
            key={mood.id}
            className="mood-tile"
            aria-pressed={mood.id === chosen}
            style={{ background: mineralOf(mood.id).ground, color: mineralOf(mood.id).type }}
            onClick={() => choose(mood.id)}
          >
            <b>{mood.label}</b>
            <span>{mood.count} songs</span>
          </button>
        ))}
      </div>
    </fieldset>
  );
  return (
    <section className="step choosing">
      <h1 className="hero ask">From where, to where?</h1>
      <p className="blurb">
        Choose the mood a playlist starts in and the mood it ends in. Seven songs are picked to
        carry you from one to the other through the block.
      </p>
      <div className="mood-rows">
        {row('It starts', start, setStart)}
        {row('It ends', end, setEnd)}
      </div>
      <div className="choose-foot">
        {kept.length > 0 && (
          <div className="kept">
            <h3>Kept in this browser</h3>
            <ul>
              {kept.slice(0, 4).map((item) => (
                <li key={item.id}>
                  <button onClick={() => begin(open(library, item))}>{item.name}</button>
                  <span> · {item.entries.length} songs</span>
                </li>
              ))}
            </ul>
          </div>
        )}
        <p className="by" aria-live="polite">
          {said}
        </p>
        <button
          className="play"
          disabled={!start || !end}
          onClick={() => start && end && begin(makePlaylist(library, start, end))}
        >
          Make the playlist
        </button>
      </div>
    </section>
  );
}

/** The playlist where it sits in the block: its songs in colour, and faintly the stones it passes between them. */
function Vein({ library, draft, at }: { library: Library; draft: Draft; at: number }) {
  const dot = useRef<HTMLElement>(null);
  const mood = library.songs[draft.songs[at]].mood.id;
  const ground = mineralOf(mood).ground;
  const passed = useMemo(() => {
    const chosen = new Set(draft.songs);
    const stones = new Set<number>();
    draft.songs.slice(1).forEach((next, i) => {
      for (const stone of between(library, draft.songs[i], next))
        if (!chosen.has(stone)) stones.add(stone);
    });
    return stones;
  }, [library, draft.songs]);
  // Songs already played keep their colour, the one playing is at full strength, and those ahead are pale.
  const looks = useMemo(
    () =>
      library.songs.map((item, index): Look => {
        const place = draft.songs.indexOf(index);
        const colour = stoneColour(item.mood.id, mood);
        if (place >= 0)
          return { colour: place > at ? paleOf(colour, ground, 0.55) : colour, shown: 'always' };
        if (passed.has(index)) return { colour: paleOf(colour, ground, 0.86), shown: 'always' };
        return { colour, shown: 'hidden' };
      }),
    [library, draft.songs, passed, at, mood, ground],
  );
  // Fit the view to the vein, wherever in the block it runs: find the middle of the room its
  // stones take up, then how far they reach across and up the screen from there.
  const frame = useMemo(() => {
    const low: Place = [Infinity, Infinity, Infinity];
    const high: Place = [-Infinity, -Infinity, -Infinity];
    const corners: number[][] = [];
    for (const stone of [...draft.songs, ...passed]) {
      const all = library.stones[stone].corners;
      for (let i = 0; i < all.length; i += 3) {
        const corner = [
          all[i] - BLOCK_CENTRE,
          all[i + 1] - BLOCK_CENTRE,
          all[i + 2] - BLOCK_CENTRE,
        ];
        corners.push(corner);
        corner.forEach((value, axis) => {
          low[axis] = Math.min(low[axis], value);
          high[axis] = Math.max(high[axis], value);
        });
      }
    }
    const centre = low.map((value, axis) => (value + high[axis]) / 2) as Place;
    let across = 0.1;
    let up = 0.1;
    for (const corner of corners) {
      const [x, y] = seen(corner[0] - centre[0], corner[1] - centre[1], corner[2] - centre[2]);
      across = Math.max(across, Math.abs(x));
      up = Math.max(up, Math.abs(y));
    }
    return { centre, box: [across * 2.3, up * 2.3] as [number, number] };
  }, [library, draft.songs, passed]);
  const edge = mineralOf(mood).type;
  return (
    <div className="stage">
      <Scene
        units={frame.box}
        still
        touch
        flat={
          <svg viewBox="0 0 600 420" aria-hidden>
            <StonesInPlace
              library={library}
              stones={draft.songs}
              colourOf={(stone) => looks[stone].colour}
              edge={edge}
              width={600}
              height={420}
              here={draft.songs[at]}
            />
          </svg>
        }
      >
        <Turn />
        <group position={[-frame.centre[0], -frame.centre[1], -frame.centre[2]]}>
          <Block library={library} looks={looks} edge={edge} />
          <Marker at={library.middles[draft.songs[at]]} marks={[dot]} />
        </group>
      </Scene>
      <i className="dot here" ref={dot} aria-hidden />
    </div>
  );
}

/** The second way to see a playlist: its stones in a row, one position each. */
function Row({ library, draft, at }: { library: Library; draft: Draft; at: number }) {
  const playDraft = useExplorer((state) => state.playDraft);
  const mood = library.songs[draft.songs[at]].mood.id;
  return (
    <ol className="row-view">
      {draft.songs.map((song, i) => (
        <li key={draft.entries[i]}>
          <button aria-current={i === at ? 'true' : undefined} onClick={() => playDraft(i)}>
            <Glyph
              stone={library.stones[song]}
              colour={stoneColour(library.songs[song].mood.id, mood)}
              edge={mineralOf(mood).type}
            />
            <span className="place">{String(i + 1).padStart(2, '0')}</span>
            <span className="sr-only">{nameOf(library.songs[song])}</span>
          </button>
        </li>
      ))}
    </ol>
  );
}

/** A playlist that has been made: it plays itself, the log grows, and it can be changed and kept. */
function Playing({ library, draft }: { library: Library; draft: Draft }) {
  const queue = useExplorer((state) => state.listening.queue ?? state.listening.aside);
  const inQueue = useExplorer((state) => state.listening.queue !== null);
  const playing = useExplorer((state) => state.listening.playing && state.listening.queue !== null);
  const sound = useExplorer((state) => state.sound);
  const setSound = useExplorer((state) => state.setSound);
  const setDraft = useExplorer((state) => state.setDraft);
  const playDraft = useExplorer((state) => state.playDraft);
  const skip = useExplorer((state) => state.skip);
  const goTo = useExplorer((state) => state.goTo);
  const [row, setRow] = useState(false);
  const [said, setSaid] = useState('');
  const at = Math.min(queue?.at ?? 0, draft.songs.length - 1);
  const song = library.songs[draft.songs[at]];
  const audible = playing && sound;
  const toggle = () => {
    if (audible)
      return useExplorer.setState((state) => ({
        listening: { ...state.listening, playing: false },
      }));
    if (!sound) setSound(true);
    if (inQueue)
      useExplorer.setState((state) => ({ listening: { ...state.listening, playing: true } }));
    else playDraft(at);
  };
  // A playlist that was stopped by an edit can still be stepped through.
  const step = (by: number) => (inQueue ? skip(by) : playDraft(at + by));
  const keepIt = () =>
    keep(library, draft).then(
      (kept) => {
        setDraft(kept);
        setSaid(`"${kept.name}" is kept in this browser.`);
      },
      (error: Error) => setSaid(error.message),
    );
  return (
    <section className="step playlist">
      <div className="tabs" role="tablist" aria-label="Ways to see the playlist">
        <button role="tab" aria-selected={!row} onClick={() => setRow(false)}>
          Vein
        </button>
        <button role="tab" aria-selected={row} onClick={() => setRow(true)}>
          Row
        </button>
      </div>
      <h1 className="hero">{draft.name}</h1>
      <p className="blurb">
        It runs through the block from song to song. The stones it passes between them show faintly.
      </p>
      <div className="view">
        {row ? (
          <Row library={library} draft={draft} at={at} />
        ) : (
          <Vein library={library} draft={draft} at={at} />
        )}
      </div>
      <ol className="log">
        {draft.songs.map((index, i) => {
          const item = library.songs[index];
          return (
            <li key={draft.entries[i]} className={i > at ? 'ahead' : undefined}>
              <button
                className="log-song"
                aria-current={i === at ? 'true' : undefined}
                onClick={() => playDraft(i)}
              >
                <span className="place">{String(i + 1).padStart(2, '0')}</span>
                <span>
                  <b style={voiceOf(item)}>{nameOf(item)}</b>
                  {i > 0 && i <= at && (
                    <small>{changed(library.songs[draft.songs[i - 1]], item)}</small>
                  )}
                </span>
              </button>
              <button
                className="mini"
                aria-pressed={draft.kept[i]}
                aria-label={`Keep ${nameOf(item)} when trying different songs`}
                onClick={() =>
                  setDraft({
                    ...draft,
                    kept: draft.kept.map((kept, k) => (k === i ? !kept : kept)),
                  })
                }
              >
                Keep
              </button>
              <button
                className="mini"
                aria-label={`Swap ${nameOf(item)} for the next nearest song`}
                onClick={() => setDraft(swapOne(library, draft, i))}
              >
                Swap
              </button>
            </li>
          );
        })}
      </ol>
      <div className="at-now">
        <p className="by">
          {audible ? 'Playing' : 'At'} {at + 1} of {draft.songs.length} · {artistOf(song)} ·{' '}
          {song.mood.label}
        </p>
        <p className="name" style={voiceOf(song)}>
          {nameOf(song)}
        </p>
        <div className="transport">
          <button className="play quiet" onClick={() => step(-1)} disabled={at === 0}>
            Back
          </button>
          <button className="play" onClick={toggle}>
            <i className="dot" />
            {audible ? 'Pause' : sound ? 'Play' : 'Play with sound'}
          </button>
          <button
            className="play quiet"
            onClick={() => step(1)}
            disabled={at === draft.songs.length - 1}
          >
            Next
          </button>
        </div>
      </div>
      <div className="keep">
        <p className="by" aria-live="polite">
          {said}
        </p>
        <div className="keep-row">
          <button className="play quiet" onClick={() => setDraft(tryDifferent(library, draft))}>
            Try different songs
          </button>
          <button className="play quiet" onClick={() => goTo(6)}>
            Make a poster
          </button>
          <button className="play" onClick={keepIt}>
            Keep this playlist
          </button>
        </div>
        <button className="text" onClick={() => setDraft(null)}>
          Start again
        </button>
      </div>
    </section>
  );
}

/** Step 5. A playlist: choose where it starts and ends, and it plays itself along a vein. */
export function PlaylistStep({ library }: { library: Library }) {
  const draft = useExplorer((state) => state.draft);
  return draft ? <Playing library={library} draft={draft} /> : <Choosing library={library} />;
}
