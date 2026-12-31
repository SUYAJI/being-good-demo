import { useLayoutEffect, useSyncExternalStore, type RefObject } from 'react';

const NARROW = '(max-width: 760px)';
const STACKED = '(max-width: 1180px)';

/** Whether the screen answers a media query. It follows the screen as it changes. */
function useMedia(query: string) {
  const media = () => (typeof matchMedia === 'function' ? matchMedia(query) : null);
  return useSyncExternalStore(
    (changed) => {
      const asked = media();
      asked?.addEventListener?.('change', changed);
      return () => asked?.removeEventListener?.('change', changed);
    },
    () => media()?.matches ?? false,
    () => false,
  );
}

/** True on a phone-sized screen, where a step becomes one page that scrolls. */
export const useNarrow = () => useMedia(NARROW);
/** True where a view has no room to set two things side by side, and stacks them. */
export const useStacked = () => useMedia(STACKED);

/** The window the explorer was designed at. At this size and below, everything is drawn at its designed size. */
const DESIGNED = { width: 1440, height: 900 };
/**
 * How each kind of thing grows on a display with more room than the designed window: the share
 * of the extra room it takes, and the most it grows by. Spacing takes the most, display type
 * less, text and controls least. Nothing grows as fast as the window does. That keeps a large
 * display from reading as zoomed in, and it leaves the browser's own zoom working: zooming in
 * makes the window smaller in the page's units, and the page then shrinks by less than the zoom.
 */
const KINDS = {
  display: { share: 0.5, most: 0.62 },
  text: { share: 0.45, most: 0.5 },
  small: { share: 0.45, most: 0.45 },
  ui: { share: 0.4, most: 0.4 },
  space: { share: 0.8, most: 1 },
} as const;
let drawnAt = 1;

/**
 * How much larger than their designed size controls and marks are drawn. Anything placed from
 * code in pixels, such as a name beside a dot in a 3D scene, multiplies by it too.
 */
export const scale = () => drawnAt;

/**
 * Keeps the explorer's scales in step with the room it has, and gives them to the stylesheet. The
 * explorer fills the window, so its own size is watched: that is told of every change, whether
 * the window was resized, the browser was zoomed or a phone was turned.
 */
export function useScale(root: RefObject<HTMLElement | null>) {
  useLayoutEffect(() => {
    const element = root.current;
    if (!element) return;
    const fit = () => {
      const width = element.clientWidth || innerWidth;
      const height = element.clientHeight || innerHeight;
      const extra = Math.max(0, Math.min(width / DESIGNED.width, height / DESIGNED.height) - 1);
      for (const [kind, { share, most }] of Object.entries(KINDS))
        element.style.setProperty(`--s-${kind}`, (1 + Math.min(most, extra * share)).toFixed(3));
      drawnAt = 1 + Math.min(KINDS.ui.most, extra * KINDS.ui.share);
    };
    fit();
    if (typeof ResizeObserver !== 'function') {
      addEventListener('resize', fit);
      return () => removeEventListener('resize', fit);
    }
    const watching = new ResizeObserver(fit);
    watching.observe(element);
    return () => watching.disconnect();
  }, [root]);
}
