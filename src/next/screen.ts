import { useSyncExternalStore } from 'react';

const NARROW = '(max-width: 760px)';
const media = () => (typeof matchMedia === 'function' ? matchMedia(NARROW) : null);

/** True on a phone-sized screen, where a step becomes one page that scrolls. It follows the screen as it changes. */
export function useNarrow() {
  return useSyncExternalStore(
    (changed) => {
      const query = media();
      query?.addEventListener?.('change', changed);
      return () => query?.removeEventListener?.('change', changed);
    },
    () => media()?.matches ?? false,
    () => false,
  );
}
