import { useEffect, useMemo, useRef, useState } from 'react';
import { loadOutline } from '../waveform';
import { QUALITIES, nameOf, touching, type Library } from './library';
import { INK, PAPER, paleOf, stoneColour } from './palette';
import { Heard } from './parts';
import { seen } from './scene/flatStones';
import { StonesInPlace } from './scene/Glyph';
import { useExplorer } from './store';

const HALF = 2.25;
/** The block's outline as a drawing: its twelve edges, seen from the same side as everything else. */
const EDGES: [number[], number[]][] = [];
for (const a of [-HALF, HALF])
  for (const b of [-HALF, HALF]) {
    EDGES.push([
      [-HALF, a, b],
      [HALF, a, b],
    ]);
    EDGES.push([
      [a, -HALF, b],
      [a, HALF, b],
    ]);
    EDGES.push([
      [a, b, -HALF],
      [a, b, HALF],
    ]);
  }
const SCALE = 46;
const flat = (x: number, y: number, z: number): [number, number] => {
  const [across, down] = seen(x, y, z);
  return [160 + across * SCALE, 150 + down * SCALE];
};

const STAGES = [
  'A song starts as sound',
  'The engine measures the sound',
  'From the measurements, three scores',
  'The three scores give the song a place',
  'Each song gets the part of the block nearest to it',
  'Together the stones fill the block',
];

/**
 * How a song becomes a stone, a stage at a time, for the song in focus. Everything shown is
 * that song's own published data: its loudness outline, what the engine reported hearing, its
 * three scores, where those put it, and the stone that was cut for it.
 */
export function Making({ library }: { library: Library }) {
  const open = useExplorer((state) => state.making);
  const index = useExplorer((state) => state.song);
  const dialog = useRef<HTMLDialogElement>(null);
  const [stage, setStage] = useState(0);
  const [peaks, setPeaks] = useState<number[] | null>(null);
  const song = library.songs[index];
  useEffect(() => {
    if (!open) return;
    setStage(0);
    if (dialog.current && !dialog.current.open) dialog.current.showModal?.();
  }, [open]);
  useEffect(() => {
    if (!open) return;
    setPeaks(null);
    const asking = new AbortController();
    loadOutline(song.recording_id, asking.signal).then(
      (outline) => setPeaks(outline.peaks),
      () => setPeaks([]),
    );
    return () => asking.abort();
  }, [open, song]);
  const beside = useMemo(() => touching(library, index), [library, index]);
  const all = useMemo(() => library.songs.map((_, at) => at), [library]);
  if (!open) return null;
  const close = () => {
    dialog.current?.close?.();
    useExplorer.setState({ making: false });
  };
  const place = (at: number) => {
    const { R, T, P } = library.songs[at].raw_rtp;
    return flat(R - 3, P - 3, T - 3);
  };
  const [x, y] = place(index);
  const colour = stoneColour(song.mood.id, null);
  return (
    <dialog ref={dialog} className="making" aria-labelledby="making-title" onClose={close}>
      <header>
        <p className="by">
          How a song becomes a stone · {stage + 1} of {STAGES.length}
        </p>
        <button className="chip" onClick={close}>
          Close
        </button>
      </header>
      <h2 id="making-title">{STAGES[stage]}</h2>
      <div className="making-body">
        <div className="making-drawing">
          {stage === 0 && (
            <div
              className="outline"
              role="img"
              aria-label={`The loudness of ${nameOf(song)} from start to end`}
            >
              {(peaks ?? []).map((value, at) => (
                <i key={at} style={{ height: `${Math.max(2, value * 100)}%` }} />
              ))}
            </div>
          )}
          {stage === 1 && <Heard song={song} />}
          {stage === 2 && (
            <dl className="scales">
              {QUALITIES.map((quality) => {
                const score = song.raw_rtp[quality.key];
                return (
                  <div key={quality.key}>
                    <dt>{quality.name}</dt>
                    <dd>
                      <span className="scale" aria-hidden>
                        {[1, 2, 3, 4, 5].map((tick) => (
                          <i key={tick}>{tick}</i>
                        ))}
                        <b style={{ left: `${((score - 1) / 4) * 100}%` }} />
                      </span>
                      <strong>{score.toFixed(1)}</strong>
                      <small>
                        {quality.ends[0]} to {quality.ends[1].toLowerCase()}
                      </small>
                    </dd>
                  </div>
                );
              })}
            </dl>
          )}
          {(stage === 3 || stage === 4) && (
            <svg
              viewBox="0 -6 320 322"
              role="img"
              aria-label={`Where ${nameOf(song)} sits in the block`}
            >
              {EDGES.map(([from, to], at) => {
                const [x1, y1] = flat(from[0], from[1], from[2]);
                const [x2, y2] = flat(to[0], to[1], to[2]);
                return (
                  <line
                    key={at}
                    x1={x1}
                    y1={y1}
                    x2={x2}
                    y2={y2}
                    stroke={INK}
                    strokeWidth="0.6"
                    strokeOpacity="0.45"
                  />
                );
              })}
              {stage === 3 &&
                all.map((at) => {
                  const [px, py] = place(at);
                  return <circle key={at} cx={px} cy={py} r="1.1" fill={INK} fillOpacity="0.22" />;
                })}
              {stage === 4 && (
                <g transform="translate(60 50)">
                  <StonesInPlace
                    library={library}
                    stones={[index, ...beside]}
                    colourOf={(stone) =>
                      stone === index
                        ? colour
                        : paleOf(stoneColour(library.songs[stone].mood.id, null), PAPER, 0.7)
                    }
                    edge={INK}
                    width={200}
                    height={200}
                  />
                </g>
              )}
              {stage === 3 && (
                <>
                  <circle cx={x} cy={y} r="5" fill="#e2471b" stroke={PAPER} strokeWidth="2" />
                  <text x={x + 9} y={y + 4} fontSize="10" fill={INK}>
                    {song.raw_rtp.R.toFixed(1)}, {song.raw_rtp.T.toFixed(1)},{' '}
                    {song.raw_rtp.P.toFixed(1)}
                  </text>
                  {(
                    [
                      ['Rhythm', HALF + 0.35, -HALF, HALF],
                      ['Texture', HALF, -HALF, -HALF - 0.5],
                      ['Pitch', -HALF, HALF + 0.3, HALF],
                    ] as const
                  ).map(([label, ax, ay, az]) => {
                    const [lx, ly] = flat(ax, ay, az);
                    return (
                      <text
                        key={label}
                        x={lx}
                        y={ly}
                        fontSize="9"
                        fontWeight="700"
                        textAnchor="middle"
                        fill={INK}
                      >
                        {label}
                      </text>
                    );
                  })}
                </>
              )}
            </svg>
          )}
          {stage === 5 && (
            <svg
              viewBox="0 -6 320 322"
              role="img"
              aria-label="The whole block, with this song's stone marked"
            >
              <g transform="translate(40 30)">
                <StonesInPlace
                  library={library}
                  stones={all}
                  colourOf={(stone) => stoneColour(library.songs[stone].mood.id, null)}
                  edge={INK}
                  width={240}
                  height={240}
                  here={index}
                />
              </g>
            </svg>
          )}
        </div>
        <div className="making-words">
          {stage === 0 && (
            <p>
              This is the loudness of <b>{nameOf(song)}</b> from its first second to its last. The
              Being Good engine analysed the whole recording ahead of time. Nothing is analysed in
              your browser.
            </p>
          )}
          {stage === 1 && (
            <p>
              The engine takes many measurements of a recording. These are a few of them for this
              song, in plain words. They describe the sound itself, not its genre or its tags.
            </p>
          )}
          {stage === 2 && (
            <p>
              From those measurements the engine estimates three scores from 1 to 5. Each score sums
              up several things a listener notices at once. Rhythm is how the song moves, Texture is
              how full it sounds, and Pitch is how high and how bright it sits. People scored a
              reference set of songs by ear first, and the engine&rsquo;s estimates are fitted to
              their scores.
            </p>
          )}
          {stage === 3 && (
            <p>
              Rhythm runs across the block, Texture runs back and Pitch runs up, so the three scores
              make one point among the points of all {library.songs.length} songs. This song&rsquo;s
              mood, <b>{song.mood.label}</b>, is read from where its point falls on the Being Good
              mood map, which divides the block into eight moods.
            </p>
          )}
          {stage === 4 && (
            <p>
              The block is divided so that each song gets the part of it that is closer to that song
              than to any other. That part is its stone. This one touches {beside.length} others,
              which are the songs nearest to it. A stone&rsquo;s shape comes from where the other
              songs in this library happen to sit. It is not a property of the song&rsquo;s sound.
            </p>
          )}
          {stage === 5 && (
            <p>
              Divided this way, the {library.songs.length} stones fill the block with no gaps and no
              overlap. Stones of one colour belong to one mood. A playlist is a route from one stone
              to another.
            </p>
          )}
        </div>
      </div>
      <footer>
        <button className="play quiet" onClick={() => setStage(stage - 1)} disabled={stage === 0}>
          Back
        </button>
        {stage < STAGES.length - 1 ? (
          <button className="play" onClick={() => setStage(stage + 1)}>
            Next
          </button>
        ) : (
          <button className="play" onClick={close}>
            Back to the explorer
          </button>
        )}
      </footer>
    </dialog>
  );
}
