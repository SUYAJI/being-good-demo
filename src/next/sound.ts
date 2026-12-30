/** One audio element for the whole explorer, with short fades so songs do not cut in and out. */
const audio = typeof Audio === 'undefined' ? null : new Audio();
if (audio) audio.preload = 'none';

let ramping = 0;
function ramp(to: number, milliseconds: number, then?: () => void) {
  if (!audio) return;
  cancelAnimationFrame(ramping);
  const from = audio.volume;
  const started = performance.now();
  const tick = (now: number) => {
    const done = Math.min(1, (now - started) / milliseconds);
    audio.volume = from + (to - from) * done;
    if (done < 1) ramping = requestAnimationFrame(tick);
    else then?.();
  };
  ramping = requestAnimationFrame(tick);
}

/** Plays a recording, starting part of the way in so a comparison is not two quiet openings. */
export function play(url: string, startAt = 0) {
  if (!audio) return;
  ramp(0, audio.paused ? 0 : 160, () => {
    audio.src = url;
    audio.currentTime = startAt;
    audio.play().then(
      () => ramp(1, 420),
      () => undefined,
    );
  });
}

export function stop() {
  if (!audio || audio.paused) return;
  ramp(0, 260, () => audio.pause());
}
