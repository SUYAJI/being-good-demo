import type { WaveformData } from '../waveform';

/** How long a stretch has to hold its level to count as the song having settled, in seconds. */
const HOLD = 20;

/**
 * Where to start a song so that the first thing heard is typical of it. A score is for the whole
 * recording, and an opening is often the least typical part: a wild song can begin quietly.
 *
 * It reads the song's saved loudness outline and finds the first stretch, past the opening, that
 * holds near the song's own usual level. That is not the loudest part, which can misrepresent a
 * calm song as badly as an opening misrepresents a wild one. When no stretch qualifies, it falls
 * back to the measured point past a quiet opening, and then to the beginning.
 */
export function typicalStart(outline: WaveformData, seconds: number): number {
  const { peaks, suggestion } = outline;
  const fallback = suggestion ?? 0;
  if (peaks.length < 10 || !(seconds > 0)) return fallback;
  const each = seconds / peaks.length;
  const sounding = peaks.filter((value) => value > 0.05).sort((a, b) => a - b);
  if (!sounding.length) return fallback;
  const usual = sounding[Math.floor(sounding.length / 2)];
  const span = Math.max(5, Math.round(HOLD / each));
  const first = Math.max(0, Math.floor(fallback / each));
  // Never start so late that little of the song is left.
  const last = Math.floor(peaks.length * 0.7) - span;
  for (let at = first; at <= last; at += 1) {
    let total = 0;
    let least = Infinity;
    for (let i = at; i < at + span; i += 1) {
      total += peaks[i];
      least = Math.min(least, peaks[i]);
    }
    const mean = total / span;
    if (mean >= usual * 0.9 && mean <= usual * 1.2 && least >= usual * 0.5)
      return Math.max(0, at * each);
  }
  return fallback;
}
