import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import type { Group } from 'three';
import type { Playlist as Saved } from '../../playlists';
import {
  BLOCK_CENTRE,
  artistOf,
  between,
  changed,
  listenFor,
  spelled,
  nameOf,
  voiceOf,
  type Library,
  type Place,
} from '../library';
import { calm } from '../motion';
import { MOOD_ORDER, mineralOf, paleOf, stoneColour } from '../palette';
import { LandView } from '../views/LandView';
import {
  LENGTHS,
  SHAPES,
  makePlaylist,
  open,
  reorder,
  save,
  savedPlaylists,
  startsOf,
  swapOne,
  tryDifferent,
  type Draft,
  type Shape,
} from '../playlist';
import { Block, type Look } from '../scene/Block';
import { seen } from '../scene/flatStones';
import { Glyph, StonesInPlace } from '../scene/Glyph';
import { Marker, Turn } from '../scene/Marker';
import { Scene, StoneMesh, onScreen, useWorld } from '../scene/Stone';
import { useExplorer } from '../store';

/** Before there is a playlist: where it starts, how it moves, and how long it is. */
function Choosing({ library }: { library: Library }) {
  const song = useExplorer((state) => state.song);
  const startDraft = useExplorer((state) => state.startDraft);
  const playDraft = useExplorer((state) => state.playDraft);
  const moods = useMemo(() => {
    const able = startsOf(library);
    return MOOD_ORDER.flatMap((id) => able.filter((mood) => mood.id === id));
  }, [library]);
  const [start, setStart] = useState<string | null>(library.songs[song].mood.id);
  // It can begin with the very song the visitor has been looking at, or anywhere in a mood.
  const [fromSong, setFromSong] = useState(true);
  const [end, setEnd] = useState<string | null>(null);
  const [shape, setShape] = useState<Shape>('between');
  const [length, setLength] = useState(7);
  const [said, setSaid] = useState('');
  const [saved, setSaved] = useState<Saved[]>([]);
  useEffect(() => {
    savedPlaylists().then(setSaved, () => setSaved([]));
  }, []);
  const begin = (draft: Draft | null) => {
    if (!draft)
      return setSaid('There are not enough songs along that route. Try a different choice.');
    startDraft(draft);
    playDraft(0);
  };
  const ready = start !== null && (shape !== 'between' || end !== null);
  const startMood = fromSong ? library.songs[song].mood.id : start;
  const labelOf = (id: string | null) => moods.find((mood) => mood.id === id)?.label ?? '';
  // What will be made, said back before it is made. When something is still to be chosen, it says what.
  const summary = !ready
    ? 'Choose where it ends, and the playlist can be made.'
    : `${length} songs, starting ${fromSong ? `with ${nameOf(library.songs[song])}` : `in ${labelOf(start)}`}${
        shape === 'between'
          ? end === startMood
            ? ` and staying in ${labelOf(end)}.`
            : ` and ending in ${labelOf(end)}.`
          : `. ${SHAPES.find((item) => item.key === shape)?.says}`
      }`;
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
      <h1 className="hero ask">Make a playlist</h1>
      <p className="blurb">
        Choose where it starts, how it moves and how long it is. The explorer draws that route as a
        line through the block and picks the song nearest each point along it. No song is used
        twice, and you can change any of them afterwards.
      </p>
      <div className="mood-rows">
        <fieldset className="mood-row">
          <legend>Where it starts</legend>
          <div className="choices">
            <button className="chip" aria-pressed={fromSong} onClick={() => setFromSong(true)}>
              With {nameOf(library.songs[song])}
            </button>
            <button className="chip" aria-pressed={!fromSong} onClick={() => setFromSong(false)}>
              In a mood
            </button>
          </div>
        </fieldset>
        {!fromSong && row('Which mood', start, setStart)}
        <fieldset className="mood-row">
          <legend>How it moves</legend>
          <div className="choices">
            {SHAPES.map((item) => (
              <button
                key={item.key}
                className="chip"
                aria-pressed={item.key === shape}
                title={item.says}
                onClick={() => setShape(item.key)}
              >
                {item.name}
              </button>
            ))}
          </div>
        </fieldset>
        {shape === 'between' && row('Where it ends', end, setEnd)}
        <fieldset className="mood-row">
          <legend>How long</legend>
          <div className="choices">
            {LENGTHS.map((count) => (
              <button
                key={count}
                className="chip"
                aria-pressed={count === length}
                onClick={() => setLength(count)}
              >
                {count} songs
              </button>
            ))}
          </div>
        </fieldset>
      </div>
      <div className="choose-foot">
        {saved.length > 0 && (
          <div className="kept">
            <h3>Your saved playlists</h3>
            <ul>
              {saved.slice(0, 4).map((item) => (
                <li key={item.id}>
                  <button onClick={() => begin(open(library, item))}>{item.name}</button>
                  <span> · {item.entries.length} songs</span>
                </li>
              ))}
            </ul>
          </div>
        )}
        <p className="summary" role="status">
          {said || summary}
        </p>
        <button
          className="play"
          disabled={!ready}
          onClick={() =>
            start &&
            begin(
              makePlaylist(library, {
                start: fromSong ? library.songs[song].mood.id : start,
                end: end ?? start,
                shape,
                length,
                from: fromSong ? song : undefined,
              }),
            )
          }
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
    return { centre, box: [across * 2.08, up * 2.08] as [number, number] };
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
          <Marker at={library.middles[draft.songs[at]]} dot={dot} />
        </group>
      </Scene>
      <i className="dot here" ref={dot} aria-hidden />
    </div>
  );
}

/** How large a stone of the row is by its distance from the one playing, in scene units. */
const SIZES = [1.2, 0.62, 0.46, 0.34];
/** How much of its size a stone takes up to either side of its middle, as it is drawn. */
const HALF = 0.8;

/**
 * Where the stones of a row stand for a scene of a given width. Each stands beside the one before
 * it, a little behind. A narrow scene shows two to either side and not three, and the whole row
 * is made smaller until none of it is cut by the edge.
 */
function rowFor(width: number) {
  const sizes = width < 4 ? SIZES.slice(0, 3) : SIZES;
  const across = [0];
  for (let far = 1; far < sizes.length; far += 1)
    across.push(across[far - 1] + (sizes[far - 1] + sizes[far]) * HALF * 0.9);
  const reach = across[across.length - 1] + sizes[sizes.length - 1] * HALF;
  const fit = Math.min(1, width / 2 / reach);
  return { sizes: sizes.map((size) => size * fit), across: across.map((place) => place * fit) };
}

/** One stone of the row. It glides to its place and size, so the row turns like a carousel as the playlist moves on. */
function RowStone({
  library,
  song,
  offset,
  mood,
  onPress,
}: {
  library: Library;
  song: number;
  offset: number;
  mood: string;
  onPress: () => void;
}) {
  const stone = useRef<Group>(null);
  const world = useWorld();
  // The song that is playing stands large in front. Three on either side step back, each smaller,
  // higher and paler than the one before, and none is cut by the edge. The rest wait out of sight.
  const far = Math.abs(offset);
  const goal = useMemo(() => {
    const row = rowFor(world.width);
    const size = row.sizes[far] ?? 0;
    return {
      place: onScreen(
        Math.sign(offset) * (row.across[far] ?? world.width / 2),
        (far === 0 ? 0.02 : far * 0.025) * Math.min(world.height, world.width),
      ),
      size,
    };
  }, [offset, far, world.width, world.height]);
  const colour = stoneColour(library.songs[song].mood.id, mood);
  useFrame((state) => {
    const mesh = stone.current;
    if (!mesh) return;
    const ease = calm() ? 1 : 0.14;
    const moved =
      Math.abs(mesh.position.x - goal.place[0]) +
      Math.abs(mesh.position.y - goal.place[1]) +
      Math.abs(mesh.position.z - goal.place[2]) +
      Math.abs(mesh.scale.x - goal.size);
    if (moved < 1e-4) return;
    mesh.position.set(
      mesh.position.x + (goal.place[0] - mesh.position.x) * ease,
      mesh.position.y + (goal.place[1] - mesh.position.y) * ease,
      mesh.position.z + (goal.place[2] - mesh.position.z) * ease,
    );
    mesh.scale.setScalar(mesh.scale.x + (goal.size - mesh.scale.x) * ease);
    state.invalidate();
  });
  return (
    <group ref={stone} position={goal.place} scale={goal.size}>
      <StoneMesh
        stone={library.stones[song]}
        colour={far < 2 ? colour : paleOf(colour, mineralOf(mood).ground, 0.22 * (far - 1))}
        edge={mineralOf(mood).type}
        rotation={[0.42, 0.6, 0.12]}
        onClick={(event) => {
          event.stopPropagation();
          onPress();
        }}
      />
    </group>
  );
}

/**
 * The second way to see a playlist: its stones as real solids in a row. The one that is playing
 * stands large in front, the rest step back to either side, and a line of positions runs beneath.
 */
function Row({ library, draft, at }: { library: Library; draft: Draft; at: number }) {
  const playDraft = useExplorer((state) => state.playDraft);
  const mood = library.songs[draft.songs[at]].mood.id;
  const count = draft.songs.length;
  // The line of positions bows upward in the middle, like the edge of a turning table.
  const across = (i: number) => 6 + (88 * i) / Math.max(1, count - 1);
  const down = (i: number) => 30 + 46 * (2 * (i / Math.max(1, count - 1)) - 1) ** 2;
  return (
    <div className="stage row-stage">
      <Scene
        units={2.5}
        still
        touch
        flat={
          <div className="flat-row">
            {draft.songs.map((song, i) => (
              <span key={draft.entries[i]} style={{ left: `${across(i)}%` }}>
                <Glyph
                  stone={library.stones[song]}
                  colour={stoneColour(library.songs[song].mood.id, mood)}
                  edge={mineralOf(mood).type}
                />
              </span>
            ))}
          </div>
        }
      >
        {draft.songs.map((song, i) => (
          <RowStone
            key={draft.entries[i]}
            library={library}
            song={song}
            offset={i - at}
            mood={mood}
            onPress={() => playDraft(i)}
          />
        ))}
      </Scene>
      <ol className="row-line">
        {draft.songs.map((song, i) => (
          <li key={draft.entries[i]} style={{ left: `${across(i)}%`, top: `${down(i)}%` }}>
            <button aria-current={i === at ? 'true' : undefined} onClick={() => playDraft(i)}>
              <span className="place">{String(i + 1).padStart(2, '0')}</span>
              <span className="sr-only">{nameOf(library.songs[song])}</span>
            </button>
          </li>
        ))}
      </ol>
    </div>
  );
}

/** A playlist that has been made: it plays itself, the log grows, and it can be changed, undone and saved. */
function Playing({ library, draft }: { library: Library; draft: Draft }) {
  const queue = useExplorer((state) => state.listening.queue ?? state.listening.aside);
  const audible = useExplorer(
    (state) => state.sound && state.listening.playing && state.listening.queue !== null,
  );
  const canUndo = useExplorer((state) => state.past.length > 0);
  const canRedo = useExplorer((state) => state.future.length > 0);
  const editDraft = useExplorer((state) => state.editDraft);
  const startDraft = useExplorer((state) => state.startDraft);
  const undo = useExplorer((state) => state.undo);
  const redo = useExplorer((state) => state.redo);
  const playDraft = useExplorer((state) => state.playDraft);
  const goTo = useExplorer((state) => state.goTo);
  const listView = useExplorer((state) => state.listView);
  const [naming, setNaming] = useState(false);
  const [said, setSaid] = useState('');
  const at = Math.min(queue?.at ?? 0, draft.songs.length - 1);
  const song = library.songs[draft.songs[at]];
  const pins = draft.pinned.filter(Boolean).length;
  const upNext = at + 1 < draft.songs.length ? library.songs[draft.songs[at + 1]] : null;
  const changedSince = useExplorer(
    (state) => state.past.length > 0 && state.past[0].songs.join() !== draft.songs.join(),
  );
  const moodsPassed = new Set(draft.songs.map((index) => library.songs[index].mood.id)).size;
  const first = library.songs[draft.songs[0]];
  const last = library.songs[draft.songs[draft.songs.length - 1]];
  // Ctrl or Cmd with Z goes back a change, and with Shift goes forward again, outside a text box.
  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== 'z') return;
      if (event.target instanceof HTMLElement && event.target.closest('input, textarea')) return;
      event.preventDefault();
      if (event.shiftKey) redo();
      else undo();
    };
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  }, [undo, redo]);
  const saveIt = () =>
    save(library, draft).then(
      (kept) => {
        useExplorer.setState({ draft: kept });
        setSaid('Saved in this browser.');
      },
      (error: Error) => setSaid(error.message),
    );
  return (
    <section className={`step playlist${listView === 'land' ? ' on-land' : ''}`}>
      <div className="tabs" role="tablist" aria-label="Ways to see the playlist">
        {(
          [
            ['vein', 'In the block'],
            ['row', 'In a row'],
            ['land', 'On the land'],
          ] as const
        ).map(([key, name]) => (
          <button
            key={key}
            role="tab"
            aria-selected={key === listView}
            onClick={() => useExplorer.setState({ listView: key })}
          >
            {name}
          </button>
        ))}
      </div>
      {naming ? (
        <form
          className="rename"
          onSubmit={(event) => {
            event.preventDefault();
            const name = new FormData(event.currentTarget).get('name')?.toString().trim();
            if (name && name !== draft.name) editDraft({ ...draft, name: name.slice(0, 60) });
            setNaming(false);
          }}
        >
          <input
            name="name"
            defaultValue={draft.name}
            aria-label="The playlist's name"
            maxLength={60}
            autoFocus
          />
          <button className="chip">Done</button>
        </form>
      ) : (
        <h1
          className="hero"
          style={{ '--letters': Math.max(10, draft.name.length) } as CSSProperties}
        >
          {draft.name}
        </h1>
      )}
      <p className="blurb">
        {first.mood.label} → {last.mood.label} · {draft.songs.length} songs.{' '}
        <button className="text" onClick={() => setNaming(true)}>
          Rename
        </button>
        <br />
        {moodsPassed === 1
          ? 'It stays in one mood.'
          : `It passes through ${spelled(moodsPassed)} moods.`}{' '}
        {changedSince
          ? 'It began as the songs nearest a line drawn through the block, and you have changed it since.'
          : draft.saved && !canUndo
            ? ''
            : 'The explorer picked each song as the one nearest a line drawn through the block, from the first song to the last.'}
      </p>
      <div className="view">
        {listView === 'row' ? (
          <Row library={library} draft={draft} at={at} />
        ) : listView === 'land' ? (
          <LandView library={library} walk={{ songs: draft.songs, at }} />
        ) : (
          <Vein library={library} draft={draft} at={at} />
        )}
      </div>
      <ol className="log">
        {draft.songs.map((index, i) => {
          const item = library.songs[index];
          const name = nameOf(item);
          return (
            <li key={draft.entries[i]} className={i > at ? 'ahead' : undefined}>
              <button
                className="log-song"
                aria-current={i === at ? 'true' : undefined}
                onClick={() => playDraft(i)}
              >
                <span className="place">{String(i + 1).padStart(2, '0')}</span>
                <span>
                  <b style={voiceOf(item)}>{name}</b>
                  {i > 0 && i <= at && (
                    <small>{changed(library.songs[draft.songs[i - 1]], item)}</small>
                  )}
                </span>
              </button>
              <span className="log-tools">
                <button
                  className="mini"
                  aria-pressed={draft.pinned[i]}
                  aria-label={`Pin ${name}, so it stays when different songs are tried`}
                  onClick={() =>
                    editDraft({
                      ...draft,
                      pinned: draft.pinned.map((pinned, k) => (k === i ? !pinned : pinned)),
                    })
                  }
                >
                  {draft.pinned[i] ? 'Pinned' : 'Pin'}
                </button>
                <button
                  className="mini"
                  aria-label={`Swap ${name} for the next nearest song`}
                  onClick={() => editDraft(swapOne(library, draft, i))}
                >
                  Swap
                </button>
                <button
                  className="mini"
                  aria-label={`Move ${name} earlier`}
                  disabled={i === 0}
                  onClick={() => editDraft(reorder(draft, i, i - 1))}
                >
                  ↑
                </button>
                <button
                  className="mini"
                  aria-label={`Move ${name} later`}
                  disabled={i === draft.songs.length - 1}
                  onClick={() => editDraft(reorder(draft, i, i + 1))}
                >
                  ↓
                </button>
              </span>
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
        {upNext && (
          <p className="by">
            {`Up next, ${nameOf(upNext)}. ${
              listenFor(song, upNext)
                ? `Listen for ${listenFor(song, upNext)}.`
                : 'Its three scores are almost the same as this song\u2019s.'
            }`}
          </p>
        )}
      </div>
      <div className="keep">
        <p className="by" role="status">
          {said}
        </p>
        <div className="keep-row">
          <button className="play quiet" onClick={() => editDraft(tryDifferent(library, draft))}>
            {pins ? 'Replace the others' : 'Try different songs'}
          </button>
          <button className="play quiet" onClick={() => goTo(6)}>
            Make a poster
          </button>
          <button className="play" onClick={saveIt}>
            Save playlist
          </button>
        </div>
        <p className="keep-links">
          <button className="text" onClick={undo} disabled={!canUndo}>
            Undo
          </button>
          <button className="text" onClick={redo} disabled={!canRedo}>
            Redo
          </button>
          <button className="text" onClick={() => startDraft(null)}>
            Start a new playlist
          </button>
        </p>
      </div>
    </section>
  );
}

/** Step 5. A playlist: choose where it starts and how it moves, and it plays itself along a vein. */
export function PlaylistStep({ library }: { library: Library }) {
  const draft = useExplorer((state) => state.draft);
  return draft ? <Playing library={library} draft={draft} /> : <Choosing library={library} />;
}
