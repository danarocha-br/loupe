// Dot: a small round mark beside words that say what it marks, or in a button whose name
// does (ADR 0003). Presentational: no UI SDK part fits, and none is needed. Always
// `aria-hidden`: those words, or that name, carry its meaning, so nobody needs the colour.
// See dot.md.

import type { CSSProperties } from "react";
import type { DataAttributes } from "../data-attributes.js";

/**
 * `error`: a failure. `changed`: a change, or a warning about one. `idle`: held aside, a
 * 10px ring. `off`: off, an empty `stroke` ring. `dashed`: there, but out of reach, an empty
 * dashed `stroke` ring. `current`: filled in the colour the caller
 * sets, and `current-ring`: a ring in it, so a pattern hues a dot by its `color`.
 */
export type DotTone = "error" | "changed" | "idle" | "off" | "dashed" | "current" | "current-ring";

type DotCommon = {
  /**
   * The dot fills from its middle as it turns `current`, and empties into it, this many
   * staggers after the change: how a run of dots changes in turn. Without it the dot changes at
   * once.
   */
  step?: number;
  className?: string;
} & DataAttributes;

export type DotProps = DotCommon &
  (
    | {
        tone: Exclude<DotTone, "idle">;
        /** 6px rather than 8px. */
        small?: boolean;
      }
    // An idle ring is always 10px: a size it can't take is a type error, not a prop quietly dropped.
    | { tone: "idle"; small?: never }
  );

export function Dot({ tone, small, step, className, ...rest }: DotProps) {
  const style = step === undefined ? undefined : ({ "--dot-step": step } as CSSProperties);
  return <span {...rest} aria-hidden="true" data-dot={tone} data-small={small ? "" : undefined} data-fills={step === undefined ? undefined : ""} style={style} className={className} />;
}
