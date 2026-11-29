import { useSyncExternalStore } from 'react';

const COARSE = '(pointer: coarse)';

function subscribe(cb: () => void) {
  const mq = window.matchMedia(COARSE);
  mq.addEventListener('change', cb);
  return () => mq.removeEventListener('change', cb);
}

/** True on touch-first devices (iPad, phones). A trackpad/mouse attached to an iPad still reports coarse. */
export function useCoarsePointer(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(COARSE).matches,
    () => false,
  );
}

export const isCoarsePointer = () =>
  typeof window !== 'undefined' && window.matchMedia(COARSE).matches;
