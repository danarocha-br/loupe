// A media feature the shell follows as it turns on and off: the system's dark, a narrow window,
// forced colours, reduced motion.

import { useSyncExternalStore } from "react";

/** Whether `query` matches in this browser now, following it as it changes; false where the page can't ask (no `matchMedia`). */
export function useMedia(query: string): boolean {
  return useSyncExternalStore(
    (change) => {
      if (typeof matchMedia !== "function") return () => {};
      const list = matchMedia(query);
      list.addEventListener("change", change);
      return () => list.removeEventListener("change", change);
    },
    () => typeof matchMedia === "function" && matchMedia(query).matches,
    () => false,
  );
}

/** Forced colours, on: the system draws every colour. */
export const FORCED_COLORS = "(forced-colors: active)";

/** Reduced motion, asked for by the reader's system. */
export const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";
