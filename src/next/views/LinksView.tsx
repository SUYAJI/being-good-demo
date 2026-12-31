import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import {
  QUALITIES,
  SAME,
  apartSays,
  artistOf,
  nameOf,
  qualityOf,
  scoreOf,
  sharing,
  spelled,
  voiceOf,
  type Library,
} from '../library';
import { calm } from '../motion';
import { MOOD_ORDER, stoneColour } from '../palette';
import { useStacked } from '../screen';
import { SongName } from '../SongName';
import { useExplorer, useSounding } from '../store';
import { BlockView } from './BlockView';

/** What the chart shows of the two scales it is drawn on: from, and to, on each. */
type Window = { a: [number, number]; b: [number, number] };
const WHOLE: Window = { a: [0.8, 5.2], b: [0.8, 5.2] };
/** The closest the chart goes: this much of a scale across its width. */
const CLOSEST = 0.3;
/** How many matches the list shows before it is asked for the rest, where it sits under the chart. */
const SHORT = 4;
/** Dots nearer than this, as a share of the chart's width, are drawn as one and counted. */
const TOUCHING = 0.028;

const spanOf = (window: Window) => window.a[1] - window.a[0];
const clampWindow = (window: Window): Window => {
  const span = Math.min(spanOf(WHOLE), Math.max(CLOSEST, spanOf(window)));
  const keep = ([from]: [number, number]): [number, number] => {
    const start = Math.min(WHOLE.a[1] - span, Math.max(WHOLE.a[0], from));
    return [start, start + span];
  };
  return { a: keep(window.a), b: keep(window.b) };
};
/** Zooms a window by a factor about one point of it, given as shares across and down. */
const zoomed = (window: Window, factor: number, across = 0.5, down = 0.5): Window => {
  const span = spanOf(window);
  const next = Math.min(spanOf(WHOLE), Math.max(CLOSEST, span * factor));
  const a = window.a[0] + across * span;
  const b = window.b[1] - down * span;
  return clampWindow({
    a: [a - across * next, a - across * next + next],
    b: [b - (1 - down) * next, b - (1 - down) * next + next],
  });
};
const ticksFor = (from: number, to: number) => {
  const step = to - from > 2.5 ? 1 : to - from > 1.2 ? 0.5 : to - from > 0.5 ? 0.2 : 0.1;
  const ticks: number[] = [];
  for (let tick = Math.ceil(from / step) * step; tick <= to + 1e-9; tick += step)
    if (tick >= 1 - 1e-9 && tick <= 5 + 1e-9) ticks.push(Math.round(tick * 10) / 10);
  return ticks;
};

/**
 * Matches: the songs that score about the same as one song on one of the three scores, set out
 * by the other two. The song they are matched to is the reference. It stays the reference while
 * the visitor looks at, plays and compares the matches, until they choose another.
 *
 * It shows what one score alone does not settle. Songs with the same Rhythm can be far apart in
 * Texture and Pitch, and so in different moods. As a chart that is a spread of dots. In the block
 * it is a sheet through the stone.
 */
export function LinksView({ library }: { library: Library }) {
  const song = useExplorer((state) => state.song);
  const anchor = useExplorer((state) => state.anchor);
  const linkedBy = useExplorer((state) => state.linkedBy);
  const pointed = useExplorer((state) => state.pointed);
  const pick = useExplorer((state) => state.pick);
  const hear = useExplorer((state) => state.hear);
  const setPlaying = useExplorer((state) => state.setPlaying);
  const setView = useExplorer((state) => state.setView);
  const sounding = useSounding();
  // The reference is the song that was selected when Matches was opened. It is kept while the
  // visitor looks at its matches in the other views and comes back. Coming back with a song
  // that is not one of its matches starts again from that song.
  useLayoutEffect(() => {
    const now = useExplorer.getState();
    const kept =
      now.anchor !== null &&
      (now.song === now.anchor || sharing(library, now.anchor, now.linkedBy).includes(now.song));
    if (!kept) useExplorer.setState({ anchor: now.song });
    return () => useExplorer.setState({ pointed: null });
  }, [library]);
  const reference = anchor ?? song;
  const here = library.songs[reference];
  const matched = qualityOf(linkedBy);
  const [first, second] = QUALITIES.filter((quality) => quality.key !== linkedBy);
  const matches = useMemo(() => {
    const found = sharing(library, reference, linkedBy);
    // Listed with the songs most like the reference on the other two scores first.
    const apart = (index: number) =>
      Math.hypot(
        scoreOf(library.songs[index], first.key) - scoreOf(here, first.key),
        scoreOf(library.songs[index], second.key) - scoreOf(here, second.key),
      );
    return [...found].sort((a, b) => apart(a) - apart(b));
  }, [library, reference, linkedBy, first.key, second.key, here]);
  const [how, setHow] = useState<'chart' | 'block'>('chart');
  const [window, setWindow] = useState<Window>(WHOLE);
  useEffect(() => setWindow(WHOLE), [reference, linkedBy]);
  const plot = useRef<HTMLDivElement>(null);
  // A song chosen on the chart is brought into view in the list.
  const chosen = useRef<HTMLLIElement>(null);
  const stackedNow = useRef(false);
  useEffect(() => {
    // Under the chart the list is part of the page, and moving the page would lose the chart.
    if (!stackedNow.current) chosen.current?.scrollIntoView?.({ block: 'nearest' });
  }, [song]);
  const closeNow = useRef(false);
  closeNow.current = spanOf(window) < spanOf(WHOLE) - 0.01;
  // A zoom asked for by a button moves there over a moment, so the eye can follow where it went.
  const shown = useRef(window);
  shown.current = window;
  const gliding = useRef(0);
  const settle = () => cancelAnimationFrame(gliding.current);
  useEffect(() => settle, []);
  const glide = (to: Window) => {
    settle();
    if (calm() || typeof requestAnimationFrame !== 'function') return setWindow(to);
    const from = shown.current;
    // Timed from the first frame it is given, so the two never disagree about what "now" is.
    let began: number | null = null;
    const between = (a: number, b: number, t: number) => a + (b - a) * t;
    const step = (now: number) => {
      began ??= now;
      const t = Math.min(1, Math.max(0, (now - began) / 320));
      const eased = 1 - (1 - t) ** 3;
      setWindow({
        a: [between(from.a[0], to.a[0], eased), between(from.a[1], to.a[1], eased)],
        b: [between(from.b[0], to.b[0], eased), between(from.b[1], to.b[1], eased)],
      });
      if (t < 1) gliding.current = requestAnimationFrame(step);
    };
    gliding.current = requestAnimationFrame(step);
  };
  const across = (score: number) => ((score - window.a[0]) / spanOf(window)) * 100;
  const down = (score: number) => ((window.b[1] - score) / spanOf(window)) * 100;
  const placeOf = (index: number): [number, number] => [
    across(scoreOf(library.songs[index], first.key)),
    down(scoreOf(library.songs[index], second.key)),
  ];
  const inView = ([x, y]: [number, number]) => x >= -2 && x <= 102 && y >= -2 && y <= 102;
  // Matches that would be drawn on top of one another are drawn as one dot with a count. Coming
  // in closer separates them.
  const groups = useMemo(() => {
    const places = matches.map((index) => ({ index, at: placeOf(index) }));
    const taken = new Set<number>();
    const found: { songs: number[]; at: [number, number] }[] = [];
    for (const one of places) {
      if (taken.has(one.index)) continue;
      const together = places.filter(
        (other) =>
          !taken.has(other.index) &&
          Math.hypot(other.at[0] - one.at[0], other.at[1] - one.at[1]) < TOUCHING * 100,
      );
      together.forEach((other) => taken.add(other.index));
      found.push({
        songs: together.map((other) => other.index),
        at: [
          together.reduce((sum, other) => sum + other.at[0], 0) / together.length,
          together.reduce((sum, other) => sum + other.at[1], 0) / together.length,
        ],
      });
    }
    return found;
    // The places depend on the window, which is why it is listed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [matches, window, first.key, second.key, library]);
  /** The window that holds these songs with a margin around them. */
  const around = (songs: number[]) => {
    const one = songs.map((index) => scoreOf(library.songs[index], first.key));
    const two = songs.map((index) => scoreOf(library.songs[index], second.key));
    const span = Math.max(
      CLOSEST,
      (Math.max(...one) - Math.min(...one)) * 1.25,
      (Math.max(...two) - Math.min(...two)) * 1.25,
    );
    const middle = (values: number[]) => (Math.max(...values) + Math.min(...values)) / 2;
    return clampWindow({
      a: [middle(one) - span / 2, middle(one) + span / 2],
      b: [middle(two) - span / 2, middle(two) + span / 2],
    });
  };
  const fitted = around([reference, ...matches]);
  // Offered only when it would come in noticeably closer than the whole chart.
  const worthFitting = matches.length > 0 && spanOf(fitted) < spanOf(WHOLE) * 0.85;

  // Dragging moves the chart, the wheel and a pinch zoom it. A press that does not move is a click.
  const held = useRef(new Map<number, { x: number; y: number }>());
  const moved = useRef(false);
  const pinch = useRef(0);
  const down_ = (event: ReactPointerEvent<HTMLDivElement>) => {
    settle();
    held.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    moved.current = false;
    if (held.current.size === 2) {
      const [a, b] = [...held.current.values()];
      pinch.current = Math.hypot(a.x - b.x, a.y - b.y);
    }
  };
  const move = (event: ReactPointerEvent<HTMLDivElement>) => {
    const last = held.current.get(event.pointerId);
    const box = plot.current?.getBoundingClientRect();
    if (!last || !box) return;
    const dx = event.clientX - last.x;
    const dy = event.clientY - last.y;
    held.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (held.current.size === 2) {
      const [a, b] = [...held.current.values()];
      const now = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinch.current > 0 && now > 0) {
        const factor = pinch.current / now;
        setWindow((was) =>
          zoomed(
            was,
            factor,
            ((a.x + b.x) / 2 - box.left) / box.width,
            ((a.y + b.y) / 2 - box.top) / box.height,
          ),
        );
      }
      pinch.current = now;
      moved.current = true;
      return;
    }
    if (Math.abs(dx) + Math.abs(dy) < 1) return;
    if (!moved.current && Math.abs(dx) + Math.abs(dy) < 4) return;
    if (!moved.current) event.currentTarget.setPointerCapture?.(event.pointerId);
    moved.current = true;
    setWindow((was) => {
      const span = spanOf(was);
      return clampWindow({
        a: [was.a[0] - (dx / box.width) * span, was.a[1] - (dx / box.width) * span],
        b: [was.b[0] + (dy / box.height) * span, was.b[1] + (dy / box.height) * span],
      });
    });
  };
  const up = (event: ReactPointerEvent<HTMLDivElement>) => {
    held.current.delete(event.pointerId);
    pinch.current = 0;
  };
  useEffect(() => {
    const element = plot.current;
    if (!element) return;
    const wheel = (event: WheelEvent) => {
      // With the whole chart in view there is nothing to zoom out to: the wheel is the page's.
      if (event.deltaY > 0 && !closeNow.current) return;
      event.preventDefault();
      cancelAnimationFrame(gliding.current);
      const box = element.getBoundingClientRect();
      setWindow((was) =>
        zoomed(
          was,
          event.deltaY > 0 ? 1.18 : 1 / 1.18,
          (event.clientX - box.left) / box.width,
          (event.clientY - box.top) / box.height,
        ),
      );
    };
    element.addEventListener('wheel', wheel, { passive: false });
    return () => element.removeEventListener('wheel', wheel);
  }, [how]);
  const keys = (event: KeyboardEvent<HTMLDivElement>) => {
    const nudge = spanOf(window) * 0.15;
    const moves: Record<string, [number, number]> = {
      ArrowLeft: [-nudge, 0],
      ArrowRight: [nudge, 0],
      ArrowUp: [0, nudge],
      ArrowDown: [0, -nudge],
    };
    if (event.key in moves) {
      const [a, b] = moves[event.key];
      setWindow((was) =>
        clampWindow({ a: [was.a[0] + a, was.a[1] + a], b: [was.b[0] + b, was.b[1] + b] }),
      );
    } else if (event.key === '+' || event.key === '=') glide(zoomed(shown.current, 1 / 1.4));
    else if (event.key === '-') glide(zoomed(shown.current, 1.4));
    else if (event.key === '0' || event.key === 'Home') glide(WHOLE);
    else return;
    event.preventDefault();
  };
  const choose = (index: number) => {
    if (!moved.current) pick(index);
  };
  const moods = MOOD_ORDER.map((id) => ({
    id,
    label: library.songs.find((item) => item.mood.id === id)?.mood.label ?? id,
    count: matches.filter((index) => library.songs[index].mood.id === id).length,
  })).filter((mood) => mood.count > 0);
  const close = spanOf(window) < spanOf(WHOLE) - 0.01;
  const inMoods =
    moods.length === 1
      ? `they are all ${moods[0].label}`
      : `they fall in ${spelled(moods.length)} moods`;
  const found =
    matches.length === 0
      ? `No other song scores about the same as it for ${matched.name}.`
      : matches.length === 1
        ? `One other song scores about the same as it for ${matched.name}.`
        : `${matches.length} songs score about the same as it for ${matched.name}: the band marked above. ${
            how === 'chart'
              ? `Set out by ${first.name} and ${second.name},`
              : `In the block they make one sheet across ${first.name} and ${second.name}, and`
          } ${inMoods}.`;
  // Where the list sits under the chart, it starts short, so what follows it is not a long way down.
  const stacked = useStacked();
  stackedNow.current = stacked;
  const [listed, setListed] = useState(false);
  useEffect(() => setListed(false), [reference, linkedBy]);
  // How far the selected song's score is from the reference's, on the score being matched.
  const apart = Math.abs(scoreOf(library.songs[song], linkedBy) - scoreOf(here, linkedBy));
  const brief = stacked && !listed && matches.length > SHORT + 1;
  const rows = brief
    ? [...matches.slice(0, SHORT), ...(matches.indexOf(song) >= SHORT ? [song] : [])]
    : matches;
  // Named on the chart: the song being matched, the selected one and the one pointed at. Once
  // the chart is close enough that only a few matches are in view, all of those are named too.
  const named = [reference, ...(song !== reference ? [song] : [])];
  if (pointed !== null && !named.includes(pointed)) named.push(pointed);
  const alone = groups.filter((group) => group.songs.length === 1 && inView(group.at));
  if (alone.length <= 6)
    alone.forEach((group) => named.includes(group.songs[0]) || named.push(group.songs[0]));
  // A name stands on the side of its dot that has more room. Two names that would land on each
  // other are moved apart, one above its dot's level and one below.
  const toLeft = (index: number) => placeOf(index)[0] > 50;
  const nudged = (index: number) => {
    const [x, y] = placeOf(index);
    const beside = named.find((other) => {
      const [ox, oy] = placeOf(other);
      return (
        other !== index &&
        toLeft(other) === toLeft(index) &&
        Math.abs(oy - y) < 7 &&
        Math.abs(ox - x) < 45
      );
    });
    if (beside === undefined) return '';
    const oy = placeOf(beside)[1];
    return y < oy || (y === oy && index < beside) ? ' up' : ' down';
  };
  const stripAt = (score: number) => ((score - 1) / 4) * 400;
  return (
    <div className={`links-view how-${how}`}>
      <div className="links-head">
        <p className="links-ask">
          <span>Songs with about the same</span>
          <span className="tabs inline" role="group" aria-label="Which score the songs match on">
            {QUALITIES.map((quality) => (
              <button
                key={quality.key}
                aria-pressed={quality.key === linkedBy}
                onClick={() => setView('links', quality.key)}
              >
                {quality.name}
              </button>
            ))}
          </span>
          <span>as</span>
          <span className="reference-name">
            <i className="ring" aria-hidden />
            <SongName library={library} song={reference} stone={false} />
          </span>
        </p>
        <div
          className="strip"
          role="img"
          aria-label={`All ${library.songs.length} songs along ${matched.name}, with the ones within ${SAME} of ${nameOf(here)} marked`}
        >
          <span className="end">{matched.ends[0]}</span>
          <svg viewBox="0 0 400 22" preserveAspectRatio="none" aria-hidden>
            <rect
              x={stripAt(scoreOf(here, linkedBy) - SAME)}
              y="0"
              width={stripAt(1 + 2 * SAME)}
              height="22"
              fill="currentColor"
              fillOpacity="0.22"
            />
            {library.songs.map((item, index) => (
              <line
                key={index}
                x1={stripAt(scoreOf(item, linkedBy))}
                x2={stripAt(scoreOf(item, linkedBy))}
                y1={matches.includes(index) ? 2 : 6}
                y2={matches.includes(index) ? 20 : 16}
                stroke="currentColor"
                strokeOpacity={matches.includes(index) ? 1 : 0.35}
                vectorEffect="non-scaling-stroke"
              />
            ))}
            <line
              x1={stripAt(scoreOf(here, linkedBy))}
              x2={stripAt(scoreOf(here, linkedBy))}
              y1="0"
              y2="22"
              stroke="currentColor"
              strokeWidth="3"
              vectorEffect="non-scaling-stroke"
            />
          </svg>
          <span className="end">{matched.ends[1]}</span>
        </div>
        <p className="links-say" role="status">
          {found}
        </p>
        <div className="links-tools">
          <span className="tabs inline" role="group" aria-label="How the matches are shown">
            <button aria-pressed={how === 'chart'} onClick={() => setHow('chart')}>
              Chart
            </button>
            <button aria-pressed={how === 'block'} onClick={() => setHow('block')}>
              In the block
            </button>
          </span>
          {how === 'chart' && (
            <div className="zoom" role="group" aria-label="Zoom the chart">
              <button
                className="chip"
                onClick={() => glide(zoomed(shown.current, 1.5))}
                disabled={!close}
                aria-label="Zoom out"
              >
                −
              </button>
              <button
                className="chip"
                onClick={() => glide(zoomed(shown.current, 1 / 1.5))}
                aria-label="Zoom in"
              >
                +
              </button>
              {worthFitting && (
                <button className="chip" onClick={() => glide(fitted)}>
                  Fit the matches
                </button>
              )}
              {close && (
                <button className="chip" onClick={() => glide(WHOLE)}>
                  Show all
                </button>
              )}
            </div>
          )}
        </div>
      </div>
      <div className="links-body">
        {how === 'block' ? (
          <div className="links-block">
            <BlockView library={library} matched={{ songs: [reference, ...matches], reference }} />
          </div>
        ) : (
          <div className="links-cell">
            <div className="links-map">
              <div className="plot-box">
                <div
                  className="plot"
                  ref={plot}
                  tabIndex={0}
                  style={{ touchAction: close ? 'none' : 'pan-y' }}
                  role="application"
                  aria-label={`Chart of the matches by ${first.name} and ${second.name}. Arrow keys move it, plus and minus zoom, zero shows it all.`}
                  onPointerDown={down_}
                  onPointerMove={move}
                  onPointerUp={up}
                  onPointerCancel={up}
                  onKeyDown={keys}
                  onDoubleClick={(event) => {
                    const box = event.currentTarget.getBoundingClientRect();
                    glide(
                      zoomed(
                        shown.current,
                        0.5,
                        (event.clientX - box.left) / box.width,
                        (event.clientY - box.top) / box.height,
                      ),
                    );
                  }}
                >
                  <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
                    {library.songs.map((_, index) => {
                      const at = placeOf(index);
                      return inView(at) ? (
                        <circle
                          key={index}
                          cx={at[0]}
                          cy={at[1]}
                          r="0.5"
                          fill="currentColor"
                          fillOpacity="0.2"
                        />
                      ) : null;
                    })}
                  </svg>
                  {groups.map((group) =>
                    inView(group.at) ? (
                      <button
                        key={group.songs.join('-')}
                        className={[
                          'match',
                          group.songs.length > 1 ? 'several' : '',
                          group.songs.includes(song) ? 'selected' : '',
                          pointed !== null && group.songs.includes(pointed) ? 'pointed' : '',
                          sounding !== null && group.songs.includes(sounding) ? 'sounding' : '',
                        ].join(' ')}
                        style={{
                          left: `${group.at[0]}%`,
                          top: `${group.at[1]}%`,
                          background: stoneColour(library.songs[group.songs[0]].mood.id, null),
                        }}
                        tabIndex={-1}
                        aria-label={
                          group.songs.length > 1
                            ? `${group.songs.length} songs close together. Zoom in on them.`
                            : `${nameOf(library.songs[group.songs[0]])} by ${artistOf(library.songs[group.songs[0]])}, ${library.songs[group.songs[0]].mood.label}`
                        }
                        onPointerEnter={() =>
                          group.songs.length === 1 &&
                          useExplorer.setState({ pointed: group.songs[0] })
                        }
                        onPointerLeave={() => useExplorer.setState({ pointed: null })}
                        onClick={() =>
                          moved.current
                            ? undefined
                            : group.songs.length > 1
                              ? glide(around(group.songs))
                              : choose(group.songs[0])
                        }
                      >
                        {group.songs.length > 1 && group.songs.length}
                      </button>
                    ) : null,
                  )}
                  {/* A selected song that is not one of these matches is still shown where it sits. */}
                  {song !== reference && !matches.includes(song) && inView(placeOf(song)) && (
                    <i
                      className="match selected"
                      style={{ left: `${placeOf(song)[0]}%`, top: `${placeOf(song)[1]}%` }}
                      aria-hidden
                    />
                  )}
                  {inView(placeOf(reference)) && (
                    <button
                      className={[
                        'match is-reference',
                        song === reference ? 'selected' : '',
                        sounding === reference ? 'sounding' : '',
                      ].join(' ')}
                      style={{
                        left: `${placeOf(reference)[0]}%`,
                        top: `${placeOf(reference)[1]}%`,
                        background: stoneColour(here.mood.id, null),
                      }}
                      tabIndex={-1}
                      aria-label={`${nameOf(here)}, the song being matched`}
                      onPointerEnter={() => useExplorer.setState({ pointed: reference })}
                      onPointerLeave={() => useExplorer.setState({ pointed: null })}
                      onClick={() => choose(reference)}
                    />
                  )}
                  {named.map((index) => {
                    const at = placeOf(index);
                    return inView(at) ? (
                      <p
                        key={index}
                        className={`chart-name${toLeft(index) ? ' left' : ''}${nudged(index)}`}
                        style={{
                          left: `${at[0]}%`,
                          top: `${Math.min(95, Math.max(5, at[1]))}%`,
                          // As wide as the room on its side of the dot.
                          maxWidth: `calc(${toLeft(index) ? at[0] : 100 - at[0]}% - 22px)`,
                          ...voiceOf(library.songs[index]),
                        }}
                        aria-hidden
                      >
                        {nameOf(library.songs[index])}
                      </p>
                    ) : null;
                  })}
                </div>
                {ticksFor(window.a[0], window.a[1]).map((tick) => (
                  <span
                    key={`a${tick}`}
                    className="tick across"
                    style={{ left: `${across(tick)}%` }}
                  >
                    {tick}
                  </span>
                ))}
                {ticksFor(window.b[0], window.b[1]).map((tick) => (
                  <span key={`b${tick}`} className="tick upward" style={{ top: `${down(tick)}%` }}>
                    {tick}
                  </span>
                ))}
              </div>
              <p className="axis across" aria-hidden>
                {first.name}: {first.ends[0].toLowerCase()} to {first.ends[1].toLowerCase()}
              </p>
              <p className="axis upward" aria-hidden>
                {second.name}: {second.ends[0].toLowerCase()} to {second.ends[1].toLowerCase()}
              </p>
            </div>
          </div>
        )}
        {song !== reference && (
          <div className="links-foot">
            <p>
              <i className="dot" aria-hidden />
              Selected: <SongName library={library} song={song} stone={false} />
              {matches.includes(song)
                ? '.'
                : `, which is not one of these matches: its ${matched.name} is ${apartSays(apart)} away, and a match is within ${SAME}.`}
            </p>
            {/* Its scores beside those of the song being matched, which has the ring. They are given
                to two places here, the precision matching is decided at, so a score that rounds
                to the same figure and still does not match can be seen not to. */}
            <p className="against-reference">
              {QUALITIES.map((quality) => (
                <span key={quality.key}>
                  {quality.name} {scoreOf(library.songs[song], quality.key).toFixed(2)}{' '}
                  <i className="ring" aria-hidden />
                  <span className="sr-only">against</span> {scoreOf(here, quality.key).toFixed(2)}
                </span>
              ))}
            </p>
            <div className="foot-keys">
              <button
                className="chip"
                onClick={() => (sounding === song ? setPlaying(false) : hear(song))}
              >
                {sounding === song ? 'Pause' : 'Play it'}
              </button>
              <button className="chip" onClick={() => useExplorer.setState({ anchor: song })}>
                Match this song instead
              </button>
            </div>
          </div>
        )}
        <div className="match-side">
          <ul className="mood-key" aria-label="Moods among the matches">
            {moods.map((mood) => (
              <li key={mood.id}>
                <i style={{ background: stoneColour(mood.id, null) }} />
                {mood.label} {mood.count}
              </li>
            ))}
          </ul>
          <ol
            className="match-list"
            aria-label={`Songs matching ${nameOf(here)} in ${matched.name}`}
          >
            <li className={song === reference ? 'reference selected' : 'reference'}>
              <button
                className="match-row"
                onClick={() => pick(reference)}
                onPointerEnter={() => useExplorer.setState({ pointed: reference })}
                onPointerLeave={() => useExplorer.setState({ pointed: null })}
              >
                <i className="ring" aria-hidden />
                <SongName library={library} song={reference} stone={false} />
                <span className="match-scores">The song being matched</span>
              </button>
            </li>
            {rows.map((index) => {
              const item = library.songs[index];
              return (
                <li
                  key={index}
                  ref={index === song ? chosen : undefined}
                  className={[index === song ? 'selected' : '', index === pointed ? 'pointed' : '']
                    .join(' ')
                    .trim()}
                >
                  <button
                    className="match-row"
                    aria-current={index === song ? 'true' : undefined}
                    onClick={() => pick(index)}
                    onPointerEnter={() => useExplorer.setState({ pointed: index })}
                    onPointerLeave={() => useExplorer.setState({ pointed: null })}
                    onFocus={() => useExplorer.setState({ pointed: index })}
                    onBlur={() => useExplorer.setState({ pointed: null })}
                  >
                    <i
                      className="mood-chip"
                      style={{ background: stoneColour(item.mood.id, null) }}
                      aria-hidden
                    />
                    <SongName library={library} song={index} stone={false} />
                    <span className="match-scores">
                      {item.mood.label} · {first.name} {scoreOf(item, first.key).toFixed(1)} ·{' '}
                      {second.name} {scoreOf(item, second.key).toFixed(1)}
                    </span>
                  </button>
                  <button
                    className="chip play-row"
                    aria-label={`${sounding === index ? 'Pause' : 'Play'} ${nameOf(item)}`}
                    onClick={() => (sounding === index ? setPlaying(false) : hear(index))}
                  >
                    {sounding === index ? 'Pause' : 'Play'}
                  </button>
                </li>
              );
            })}
          </ol>
          {stacked && matches.length > SHORT + 1 && (
            <button className="chip show-all" onClick={() => setListed(!listed)}>
              {listed ? 'Show fewer' : `Show all ${matches.length} matches`}
            </button>
          )}
          <p className="match-note">
            About the same means within {SAME} of a point, on the scale of 1 to 5.
          </p>
        </div>
      </div>
    </div>
  );
}
