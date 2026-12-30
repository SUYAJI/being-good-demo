// Checks the published dataset before every build: counts, uniqueness, internal consistency of the
// stored positions and moods, a place to play each recording from, a saved outline for each, and
// no private paths or engine assets.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, extname } from 'node:path';

const root = new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const publicDir = join(root, 'public');
const failures = [];
const check = (condition, message) => {
  if (!condition) failures.push(message);
};

const scene = JSON.parse(readFileSync(join(publicDir, 'data', 'scene.json'), 'utf8'));
const atlas = JSON.parse(readFileSync(join(publicDir, 'data', 'atlas.json'), 'utf8'));
const expected = Number(process.env.EXPECTED_RECORDINGS ?? 479);

check(
  scene.schema_id === 'bg.explorer-scene.v2' && scene.complete === true,
  'scene schema or completeness',
);
check(
  scene.records.length === scene.count && scene.count === expected,
  `count ${scene.records.length}/${scene.count}, expected ${expected}`,
);
const ids = new Set(scene.records.map((r) => r.recording_id)),
  predictions = new Set(scene.records.map((r) => r.prediction_id));
check(
  ids.size === scene.count && predictions.size === scene.count,
  'duplicate recording or prediction identities',
);
check(new Set(scene.records.map((r) => r.title)).size === scene.count, 'duplicate titles');

// Same output convention as the engine: clip to 1–5, then round half points with ties to even.
const tiesToEven = (x) => {
  const f = Math.floor(x),
    d = x - f;
  return d > 0.5 ? f + 1 : d < 0.5 ? f : f % 2 === 0 ? f : f + 1;
};
const historical = (v) => tiesToEven(Math.min(5, Math.max(1, v)) * 2) / 2;
const cells = new Map(
  Object.values(atlas.slices)
    .flat()
    .map((c) => [c.ticks.join(','), c]),
);
check(
  Object.keys(atlas.slices).length === 9 && cells.size === 729,
  'atlas must hold 9 slices of 81 cells',
);
check(
  atlas.scope.mood_bundle_sha256 === scene.scope.mood_bundle_sha256,
  'atlas and scene mood maps differ',
);
const audio = new Set(
  readdirSync(join(publicDir, 'audio')).filter((name) => extname(name) === '.mp3'),
);
let fromSource = 0;
for (const r of scene.records) {
  const name = r.title;
  check(
    /^[0-9a-f]{64}$/.test(r.recording_id) && /^[0-9a-f]{32,64}$/.test(r.prediction_id),
    `${name}: identity format`,
  );
  for (const axis of 'RTP') {
    check(Number.isFinite(r.raw_rtp[axis]), `${name}: raw ${axis} not finite`);
    check(
      r.historical_rtp[axis] === historical(r.raw_rtp[axis]),
      `${name}: historical ${axis} disagrees with raw`,
    );
  }
  const ticks = 'RTP'
    .split('')
    .map((a) => Math.round(r.historical_rtp[a] * 2))
    .join(',');
  const cell = cells.get(ticks);
  check(
    cell && cell.mood_id === r.mood.id && cell.intensity === r.mood.intensity,
    `${name}: mood disagrees with the atlas cell ${ticks}`,
  );
  check(r.credit && r.credit.artist && r.credit.source, `${name}: missing credit`);
  check(typeof r.song === 'string' && r.song.length > 0, `${name}: missing song title`);
  // A recording plays from its source's own address, or from a copy stored here. Never both, never neither.
  if (r.audio_url) {
    check(/^https:\/\//.test(r.audio_url), `${name}: source address is not https`);
    check(!audio.has(`${r.recording_id}.mp3`), `${name}: a stored copy beside a source address`);
    fromSource++;
  } else check(audio.has(`${r.recording_id}.mp3`), `${name}: missing playback file`);
  check(r.playback_status === 'available', `${name}: playback unavailable`);
  const outlinePath = join(publicDir, 'data', 'outlines', `${r.recording_id}.json`);
  const outline = existsSync(outlinePath) ? JSON.parse(readFileSync(outlinePath, 'utf8')) : null;
  check(
    outline &&
      Array.isArray(outline.peaks) &&
      outline.peaks.length > 0 &&
      outline.peaks.length <= 600 &&
      outline.peaks.every((level) => Number.isInteger(level) && level >= 0 && level <= 255) &&
      (outline.suggestion === null || Number.isFinite(outline.suggestion)),
    `${name}: missing or malformed outline`,
  );
  check(
    Array.isArray(r.heard) &&
      r.heard.every((row) => typeof row.name === 'string' && typeof row.value === 'string'),
    `${name}: malformed words from the engine`,
  );
}
check(
  audio.size === scene.count - fromSource,
  `${audio.size} stored copies for ${scene.count - fromSource} recordings that need one`,
);
const outlines = readdirSync(join(publicDir, 'data', 'outlines')).filter(
  (name) => extname(name) === '.json',
);
check(
  outlines.length === scene.count && outlines.every((name) => ids.has(name.slice(0, -5))),
  `${outlines.length} outlines for ${scene.count} recordings`,
);

// No private paths, engine assets or databases anywhere in the published tree.
const forbidden =
  /[A-Za-z]:\\\\|[A-Za-z]:\\|\\Users\\|\/Users\/|being-good-private|\.private\.|streaming_extractor|sqlite|model_bundle|bg\.rtp-model-bundle|bg\.rtp-engine-model|bg\.mood-map\.v1/i;
const allowedBinary = new Set(['.mp3', '.png', '.jpg', '.jpeg', '.webp', '.woff', '.woff2']);
const walk = (dir) =>
  readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? walk(path) : [path];
  });
for (const path of walk(publicDir)) {
  const extension = extname(path).toLowerCase();
  if (allowedBinary.has(extension)) continue;
  check(
    ['.json', '.csv', '.md', '.txt'].includes(extension),
    `unexpected published file type: ${path}`,
  );
  check(!forbidden.test(readFileSync(path, 'utf8')), `private path or asset reference in ${path}`);
}

if (failures.length) {
  console.error(failures.join('\n'));
  process.exit(1);
}
const digest = createHash('sha256')
  .update(readFileSync(join(publicDir, 'data', 'scene.json')))
  .digest('hex')
  .slice(0, 16);
console.log(
  `verified ${scene.count} recordings (${fromSource} play from their source, ${audio.size} from stored copies), ${outlines.length} outlines, 729 atlas cells (scene ${digest})`,
);
