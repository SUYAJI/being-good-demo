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
const LARGEST = 2.6;
let drawnAt = 1;

/**
 * How much larger than its designed size the explorer is drawn. Its stylesheet multiplies every
 * length by this, and anything placed from code in pixels multiplies by it too.
 */
export const scale = () => drawnAt;

/**
 * Keeps the explorer's scale in step with the room it has, and gives it to the stylesheet. The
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
      drawnAt = Math.min(
        LARGEST,
        Math.max(1, Math.min(width / DESIGNED.width, height / DESIGNED.height)),
      );
      element.style.setProperty('--s', drawnAt.toFixed(3));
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
