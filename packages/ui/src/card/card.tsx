// Card: the surface the sheet's content stands on (ADR 0003). Presentational: a `div` in
// the card's white, its corners and its lift, padded by its variant. No UI SDK part fits,
// and none is needed. It takes no heading: the view puts its own, at its own level, in
// CardHead. See card.md.

import type { ReactNode, Ref } from "react";
import type { DataAttributes } from "../data-attributes.js";

/**
 * `plain`: padded, its parts 6px apart. `list`: no side padding, so the rows in it run
 * edge to edge; its head keeps the text's 14px. `divided`: no padding at all, each part
 * after the first on a 1px hairline.
 */
export type CardVariant = "plain" | "list" | "divided";

export type CardProps = {
  variant?: CardVariant;
  /** The card's element, for a view that moves focus within it. */
  ref?: Ref<HTMLDivElement>;
  className?: string;
  children: ReactNode;
} & DataAttributes;

export type CardHeadProps = {
  /**
   * A glyph of up to 18px before the title, an Icon, which hides itself from assistive
   * technology. The head is then a part of its own, padded, for a card whose parts sit flush.
   */
  glyph?: ReactNode;
  /**
   * With a glyph: what counts the card wraps under the title where both don't fit on one line,
   * 2px under it, rather than the title giving way.
   */
  wraps?: boolean;
  className?: string;
  children: ReactNode;
} & DataAttributes;

export function Card({ variant = "plain", ref, className, children, ...rest }: CardProps) {
  return (
    <div {...rest} ref={ref} data-card={variant} className={className}>
      {children}
    </div>
  );
}

/**
 * The card's head: its title at the left, what counts it at the right, on one baseline. Led
 * by a glyph, the glyph, the title and what counts it are centred on one line instead. Not a
 * heading: the view puts its own `h2` or `h3` (or plain words) inside.
 */
export function CardHead({ glyph, wraps = false, className, children, ...rest }: CardHeadProps) {
  const led = glyph !== undefined && glyph !== null && glyph !== false;
  const head = led ? (wraps ? "glyph wraps" : "glyph") : "";
  return (
    <div {...rest} data-card-head={head} className={className}>
      {glyph}
      {children}
    </div>
  );
}
