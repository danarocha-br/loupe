// Swatch: a small square mark in the colour it stands for (ADR 0003). Presentational: no UI
// SDK part fits, and none is needed. It draws in `currentColor`, so the caller's `color` (a
// component's hue, a role) is its colour. Always `aria-hidden`: the words beside it carry its
// meaning. See swatch.md.

import type { DataAttributes } from "../data-attributes.js";

/**
 * `fill`: a filled square. `dashed`: a dashed border and nothing inside. `outline`: a solid
 * border and nothing inside. `half`: a solid border, its left half filled. Each keeps its own
 * shape under forced colours.
 */
export type SwatchVariant = "fill" | "dashed" | "outline" | "half";

export type SwatchProps = {
  /** `fill` unless given. */
  variant?: SwatchVariant;
  className?: string;
} & DataAttributes;

export function Swatch({ variant = "fill", className, ...rest }: SwatchProps) {
  return <span {...rest} aria-hidden="true" data-swatch={variant} className={className} />;
}
