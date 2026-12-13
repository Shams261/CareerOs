import { useEffect, useSyncExternalStore, type RefObject } from 'react';

const PHONE = '(max-width: 700px)';
const subscribePhone = (change: () => void) => {
  const list = matchMedia(PHONE);
  list.addEventListener('change', change);
  return () => list.removeEventListener('change', change);
};
/** A phone's width (the `phone:` variant's 700px); the server draws the wide picture. */
export const usePhone = () =>
  useSyncExternalStore(
    subscribePhone,
    () => matchMedia(PHONE).matches,
    () => false,
  );

/**
 * Stops a picture's endless motion while it is off the screen (WI-170, the owner's ask of
 * 2026-12-13: the battery on a phone): the element gets `data-offscreen`, and a class on it
 * pauses every animation inside (`[&[data-offscreen]_*]:[animation-play-state:paused]`).
 */
export function useOffscreenPause(ref: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(([entry]) =>
      el.toggleAttribute('data-offscreen', !entry.isIntersecting),
    );
    io.observe(el);
    return () => io.disconnect();
  }, [ref]);
}

/** The class that pauses a picture's motion while it is paused or off the screen. */
export const STILL_WHEN_HIDDEN =
  '[&[data-offscreen]_*]:[animation-play-state:paused] [&[data-paused]_*]:[animation-play-state:paused]';
