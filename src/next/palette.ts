import { formatHex } from 'culori';

/** A mood's colours: the ground that fills the screen, the type read on it, and its stone. */
export type Mineral = { mineral: string; ground: string; type: string; stone: string };

const mineral = (name: string, ground: string, type: string, stone: string): Mineral => ({
  mineral: name,
  ground: formatHex(ground) ?? '#000000',
  type: formatHex(type) ?? '#ffffff',
  stone: formatHex(stone) ?? '#888888',
});

/**
 * Each mood takes its colour from a real mineral, so the eight differ in depth as well as hue.
 * The pure moods are saturated. The three blends with Cautious are the quieter, earthier ones.
 * Type on each ground measures between 5.6 and 12.6 to 1.
 */
export const MINERALS: Record<string, Mineral> = {
  sad: mineral('Garnet', 'oklch(0.4 0.13 18)', 'oklch(0.95 0.03 30)', 'oklch(0.55 0.18 20)'),
  'cautious-sad': mineral(
    'Smoky quartz',
    'oklch(0.66 0.05 60)',
    'oklch(0.2 0.02 60)',
    'oklch(0.48 0.06 55)',
  ),
  peaceful: mineral(
    'Azurite',
    'oklch(0.47 0.19 262)',
    'oklch(0.96 0.02 262)',
    'oklch(0.63 0.17 258)',
  ),
  'cautious-peaceful': mineral(
    'Labradorite',
    'oklch(0.72 0.05 232)',
    'oklch(0.2 0.03 240)',
    'oklch(0.54 0.07 234)',
  ),
  'cautious-excited': mineral(
    'Peridot',
    'oklch(0.73 0.15 128)',
    'oklch(0.2 0.05 130)',
    'oklch(0.56 0.14 130)',
  ),
  excited: mineral(
    'Sulphur',
    'oklch(0.91 0.18 102)',
    'oklch(0.24 0.05 95)',
    'oklch(0.8 0.17 92)',
  ),
  happy: mineral(
    'Turquoise',
    'oklch(0.84 0.11 185)',
    'oklch(0.22 0.04 195)',
    'oklch(0.68 0.12 190)',
  ),
  manic: mineral(
    'Rhodochrosite',
    'oklch(0.66 0.22 355)',
    'oklch(0.17 0.05 350)',
    'oklch(0.5 0.21 358)',
  ),
};

/** With the whole library in view, the ground is paper and the type is ink. */
export const PAPER = '#F3F1EB';
export const INK = '#141619';

const FALLBACK: Mineral = { mineral: '', ground: PAPER, type: INK, stone: '#8A8D92' };
export const mineralOf = (moodId: string | null | undefined): Mineral =>
  (moodId && MINERALS[moodId]) || FALLBACK;

/**
 * The colour of a stone on a given ground. A stone takes its mood's main colour, except on a
 * ground of that same mood, where it takes the stone tone so it still shows.
 */
export const stoneColour = (moodId: string, groundMood: string | null) =>
  moodId === groundMood ? mineralOf(moodId).stone : mineralOf(moodId).ground;
