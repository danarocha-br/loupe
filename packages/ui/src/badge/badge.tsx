// Badge: a change's number on a small inverse slab (ADR 0003). One image named by its
// caller ("Change 1"): a bare number means nothing without what it numbers, and a primitive
// knows no domain word, so the caller writes the name. No UI SDK part fits: it is a picture
// with a name, not a control. See badge.md.

import type { DataAttributes } from "../data-attributes.js";

export type BadgeProps = {
  /** The number on the slab, in tabular figures. */
  n: number;
  /** Its accessible name: the number with what it numbers ("Change 1"), never the number alone. */
  label: string;
  /**
   * Hollow and faint: what it numbers isn't on the page now. A look, not a state a screen
   * reader hears: the words beside it, or the caller's `label`, say why.
   */
  disabled?: boolean;
  /**
   * The number has just arrived where the reader is looking: it springs up from small, and
   * what follows it slides over. Read as the slab is put in the page, never after. Not for one
   * that was already there when its view opened.
   */
  pop?: boolean;
  /** More on hover. Never the only place something is said. */
  title?: string;
  className?: string;
} & DataAttributes;

export function Badge({ n, label, disabled = false, pop = false, title, className, ...rest }: BadgeProps) {
  return (
    <span {...rest} data-badge="" data-disabled={disabled ? "" : undefined} data-pop={pop ? "" : undefined} role="img" aria-label={label} title={title} className={className}>
      {n}
    </span>
  );
}
