/** One audio element for the whole explorer, with short fades so songs do not cut in and out. */
const audio = typeof Audio === 'undefined' ? null : new Audio();
if (audio) audio.preload = 'none';

let loaded = '';
/** A starting point that was chosen for a recording before it had loaded. */
let wanted: { url: string; seconds: number } | null = null;
/** True while a recording is sounding silently, until the point it should start at is known. */
let waiting = false;
let held = 0;
let attempt = 0;
let ramping = 0;
/** How loud the visitor has set the sound, from 0 to 1. Fades rise to this and no further. */
let level = 1;
let heard: { ended: () => void; failed: (blocked: boolean) => void } | null = null;

/** How long a recording waits in silence for its starting point before it is simply let in. */
const PATIENCE = 900;

audio?.addEventListener('ended', () => heard?.ended());

function ramp(to: number, milliseconds: number, then?: () => void) {
  if (!audio) return;
  cancelAnimationFrame(ramping);
  const from = audio.volume;
  const started = performance.now();
  const tick = (now: number) => {
    // A frame can be stamped a moment before the fade was asked for, so the share done is kept between 0 and 1.
    const done = milliseconds ? Math.min(1, Math.max(0, (now - started) / milliseconds)) : 1;
    audio.volume = Math.min(1, Math.max(0, from + (to - from) * done));
    if (done < 1) ramping = requestAnimationFrame(tick);
    else then?.();
  };
  ramping = requestAnimationFrame(tick);
}

/** Lets a recording be heard, once the point it starts at is settled or it has waited long enough. */
function rise() {
  clearTimeout(held);
  waiting = false;
  ramp(level, 420);
}

/**
 * Who to tell when a song plays to its end, or cannot play. A song the browser held back, because
 * nothing had been pressed yet, is told apart from one that is broken.
 */
export function listenFor(
  events: { ended: () => void; failed: (blocked: boolean) => void } | null,
) {
  heard = events;
}

/**
 * Plays a recording. The same recording carries on from where it was paused. A different one
 * starts at `from` seconds, or stays silent for a moment until `startFrom` names the point it
 * should start at, so its opening is never heard for an instant before the jump. A song that
 * cannot play reports it, unless another has been asked for since, so a late failure never lands
 * on the wrong song.
 */
export function play(url: string, from = 0) {
  if (!audio) return;
  const mine = (attempt += 1);
  const start = () =>
    audio.play().then(
      () => {
        if (mine !== attempt) return;
        if (waiting) held = window.setTimeout(rise, PATIENCE);
        else ramp(level, 420);
      },
      (error: unknown) =>
        mine === attempt && heard?.failed((error as Error)?.name === 'NotAllowedError'),
    );
  if (url === loaded) {
    if (audio.paused) void start();
    else ramp(level, 200);
    return;
  }
  ramp(0, audio.paused ? 0 : 160, () => {
    if (mine !== attempt) return;
    loaded = url;
    audio.src = url;
    // Coming back to a place in a song wins over a starting point chosen for it earlier.
    clearTimeout(held);
    waiting = from === 0 && wanted?.url !== url;
    audio.currentTime = from > 0 || wanted?.url !== url ? from : wanted.seconds;
    wanted = null;
    void start();
  });
}

export function pause() {
  if (!audio || audio.paused) return;
  attempt += 1;
  clearTimeout(held);
  waiting = false;
  ramp(0, 260, () => audio.pause());
}

/** How far into the loaded recording the sound is. */
export const position = () => audio?.currentTime ?? 0;

/**
 * How far into a recording the sound is, and how long the recording is once that is known.
 * A recording that has not been loaded yet is at its beginning.
 */
export const clock = (url: string) => ({
  time: audio && url === loaded ? audio.currentTime : 0,
  length: audio && url === loaded && Number.isFinite(audio.duration) ? audio.duration : 0,
});

/** Moves to a place in the loaded recording. */
export function seek(seconds: number) {
  if (!audio || !loaded) return;
  const length = Number.isFinite(audio.duration) ? audio.duration : seconds;
  audio.currentTime = Math.max(0, Math.min(length, seconds));
}

export const volume = () => level;
export function setVolume(next: number) {
  level = Math.min(1, Math.max(0, next));
  if (audio && !audio.paused) ramp(level, 80);
}

/**
 * Starts a recording at a chosen point, past its opening. If the recording has not loaded yet,
 * the point is kept for when it does. A recording that is already well under way is left alone.
 */
export function startFrom(url: string, seconds: number) {
  if (!audio) return;
  if (url !== loaded) return void (wanted = { url, seconds });
  if (audio.currentTime < 5) audio.currentTime = seconds;
  if (waiting && !audio.paused) rise();
  waiting = false;
}
