import { useEffect, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { audioURL } from '../api';
import { timeLabel } from '../types';
import { loadOutline } from '../waveform';
import { artistOf, nameOf, voiceOf, type Library } from './library';
import { mineralOf } from './palette';
import { Glyph } from './scene/Glyph';
import { clock, seek, setVolume, volume } from './sound';
import { useExplorer } from './store';

/** How many bars the song's outline is drawn with. */
const BARS = 96;

const typing = (target: EventTarget | null) =>
  target instanceof HTMLElement &&
  !!target.closest(
    'input, textarea, select, button, a, summary, [role="slider"], [role="tab"], dialog',
  );

/**
 * The player. It stays with the visitor from step to step and says what is loaded: a song that
 * is being tried, or a place in a playlist. Its line is the song's own loudness outline, and it
 * can be pressed or dragged to move through the song. The space bar plays and pauses.
 */
export function Playbar({ library }: { library: Library }) {
  const loaded = useExplorer((state) => state.listening.song);
  const queue = useExplorer((state) => state.listening.queue);
  const aside = useExplorer((state) => state.listening.aside !== null);
  const playing = useExplorer((state) => state.sound && state.listening.playing);
  const setPlaying = useExplorer((state) => state.setPlaying);
  const skip = useExplorer((state) => state.skip);
  const backToPlaylist = useExplorer((state) => state.backToPlaylist);
  const [now, setNow] = useState({ time: 0, length: 0 });
  const [peaks, setPeaks] = useState<number[] | null>(null);
  const [loud, setLoud] = useState(volume);
  const record = loaded === null ? null : library.songs[loaded];
  const url = record ? audioURL(record) : '';

  useEffect(() => {
    if (!record) return;
    setNow(clock(url));
    const timer = setInterval(() => setNow(clock(url)), 200);
    return () => clearInterval(timer);
  }, [record, url]);

  // The outline is drawn from the levels saved when the song was analysed. Nothing is decoded here.
  useEffect(() => {
    setPeaks(null);
    if (!record) return;
    const asking = new AbortController();
    loadOutline(record.recording_id, asking.signal).then(
      (outline) => {
        const each = outline.peaks.length / BARS;
        setPeaks(
          Array.from({ length: BARS }, (_, bar) =>
            Math.max(
              ...outline.peaks.slice(Math.floor(bar * each), Math.floor((bar + 1) * each) + 1),
            ),
          ),
        );
      },
      () => undefined,
    );
    return () => asking.abort();
  }, [record]);

  useEffect(() => {
    if (!record) return;
    const key = (event: globalThis.KeyboardEvent) => {
      if (event.code !== 'Space' || event.repeat || typing(event.target)) return;
      event.preventDefault();
      setPlaying(!useExplorer.getState().listening.playing || !useExplorer.getState().sound);
    };
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  }, [record, setPlaying]);

  if (!record || loaded === null) return null;
  const length = now.length || record.duration_seconds;
  const done = length ? Math.min(1, now.time / length) : 0;
  const colours = mineralOf(record.mood.id);
  const drag = (event: PointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    seek(Math.min(1, Math.max(0, (event.clientX - box.left) / box.width)) * length);
    setNow(clock(url));
  };
  const nudge = (event: KeyboardEvent<HTMLDivElement>) => {
    const steps: Record<string, number> = {
      ArrowLeft: -5,
      ArrowRight: 5,
      PageDown: -30,
      PageUp: 30,
    };
    if (event.key === 'Home') seek(0);
    else if (event.key in steps) seek(now.time + steps[event.key]);
    else return;
    event.preventDefault();
    setNow(clock(url));
  };
  return (
    <section className="playbar" aria-label="Player">
      <button
        className="playbar-stone"
        style={{ background: colours.ground }}
        aria-label={`Select ${nameOf(record)}`}
        title="Select this song"
        onClick={() => useExplorer.setState({ song: loaded })}
      >
        <Glyph stone={library.stones[loaded]} colour={colours.stone} edge={colours.type} />
      </button>
      <div className="playbar-what">
        <p className="playbar-kind">
          {queue
            ? `Playlist · ${queue.at + 1} of ${queue.songs.length}`
            : aside
              ? 'One song · playlist paused'
              : 'One song'}{' '}
          · {record.mood.label}
        </p>
        <p className="playbar-name" style={voiceOf(record)}>
          {nameOf(record)}
        </p>
        <p className="playbar-by">{artistOf(record)}</p>
      </div>
      <div className="playbar-keys">
        {queue && (
          <button className="chip" onClick={() => skip(-1)} disabled={queue.at === 0}>
            Back
          </button>
        )}
        <button className="chip main" onClick={() => setPlaying(!playing)}>
          {playing ? 'Pause' : 'Play'}
        </button>
        {queue && (
          <button
            className="chip"
            onClick={() => skip(1)}
            disabled={queue.at === queue.songs.length - 1}
          >
            Next
          </button>
        )}
      </div>
      <span className="playbar-time">{timeLabel(now.time)}</span>
      <div
        className="playbar-line"
        role="slider"
        tabIndex={0}
        aria-label="Place in the song"
        aria-valuemin={0}
        aria-valuemax={Math.round(length)}
        aria-valuenow={Math.round(now.time)}
        aria-valuetext={`${timeLabel(now.time)} of ${timeLabel(length)}`}
        onPointerDown={(event) => {
          event.currentTarget.setPointerCapture(event.pointerId);
          drag(event);
        }}
        onPointerMove={(event) => {
          if (event.buttons) drag(event);
        }}
        onKeyDown={nudge}
      >
        {(peaks ?? Array.from({ length: BARS }, () => 0.12)).map((value, bar) => (
          <i
            key={bar}
            className={bar / BARS < done ? 'played' : undefined}
            style={{ height: `${Math.max(8, value * 100)}%` }}
          />
        ))}
      </div>
      <span className="playbar-time">−{timeLabel(Math.max(0, length - now.time))}</span>
      <button className="chip" onClick={() => seek(0)}>
        From the start
      </button>
      <input
        className="playbar-volume"
        type="range"
        min={0}
        max={1}
        step={0.05}
        value={loud}
        aria-label="Volume"
        onChange={(event) => {
          setVolume(Number(event.target.value));
          setLoud(volume());
        }}
      />
      {aside && (
        <button className="chip" onClick={backToPlaylist}>
          Back to the playlist
        </button>
      )}
    </section>
  );
}
