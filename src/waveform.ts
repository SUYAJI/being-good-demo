import { outlineURL } from './staticBackend';

/** A recording's loudness outline, saved when the recording was analyzed: the loudest level in each slice of the
 * recording from start to end, and a suggested place to start listening past a quiet introduction. Nothing is
 * decoded in the browser, so the playbar draws the same way wherever the recording itself plays from.
 * Nothing here describes sections, mood or RTP; RTP remains a whole-recording prediction.
 */
export type WaveformData = { peaks: number[]; suggestion: number | null };

const cache = new Map<string, WaveformData>();

/** Fetch the saved outline; results are kept in memory for this tab only. */
export async function loadOutline(recordingId: string, signal: AbortSignal): Promise<WaveformData> {
  const known = cache.get(recordingId);
  if (known) return known;
  const response = await fetch(outlineURL(recordingId), { signal });
  if (!response.ok) throw new Error('Waveform unavailable');
  const value = (await response.json()) as { peaks?: unknown; suggestion?: unknown };
  if (
    !Array.isArray(value.peaks) ||
    !value.peaks.length ||
    value.peaks.some((level) => typeof level !== 'number')
  )
    throw new Error('Waveform unavailable');
  const data = {
    peaks: (value.peaks as number[]).map((level) => Math.max(0, Math.min(1, level / 255))),
    suggestion: typeof value.suggestion === 'number' ? value.suggestion : null,
  };
  if (cache.size >= 200) cache.delete(cache.keys().next().value!);
  cache.set(recordingId, data);
  return data;
}
