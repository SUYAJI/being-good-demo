/** One audio element for the whole explorer, with short fades so songs do not cut in and out. */
const audio = typeof Audio === 'undefined' ? null : new Audio();
if (audio) audio.preload = 'none';

let loaded = '';
let attempt = 0;
let ramping = 0;
let heard: { ended: () => void; failed: () => void } | null = null;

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

/** Who to tell when a song plays to its end, or cannot play at all. */
export function listenFor(events: { ended: () => void; failed: () => void } | null) {
  heard = events;
}

/**
 * Plays a recording. The same recording carries on from where it was paused. A different one
 * starts at `from` seconds. A song that cannot play reports it, unless another has been asked
 * for since, so a late failure never lands on the wrong song.
 */
export function play(url: string, from = 0) {
  if (!audio) return;
  const mine = (attempt += 1);
  const start = () =>
    audio.play().then(
      () => mine === attempt && ramp(1, 420),
      () => mine === attempt && heard?.failed(),
    );
  if (url === loaded) {
    if (audio.paused) void start();
    else ramp(1, 200);
    return;
  }
  ramp(0, audio.paused ? 0 : 160, () => {
    if (mine !== attempt) return;
    loaded = url;
    audio.src = url;
    audio.currentTime = from;
    void start();
  });
}

export function pause() {
  if (!audio || audio.paused) return;
  attempt += 1;
  ramp(0, 260, () => audio.pause());
}

/** How far into the loaded recording the sound is. */
export const position = () => audio?.currentTime ?? 0;

/**
 * Moves a recording that has only just begun to a measured starting point, past a quiet
 * opening. It leaves alone a recording that is already well under way.
 */
export function startFrom(url: string, seconds: number) {
  if (audio && url === loaded && audio.currentTime < 5) audio.currentTime = seconds;
}
