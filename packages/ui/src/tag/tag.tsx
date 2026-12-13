// Tag: a few words that qualify what they sit beside, on a 20px slab (ADR 0003).
// Presentational: a `span` with its words, which a screen reader reads where they stand,
// and an optional mark before them that it never reads. No UI SDK part fits, and none is
// needed. See tag.md.

import type { ReactNode } from "react";
import type { DataAttributes } from "../data-attributes.js";

/**
 * `plain`: `sunk`, muted. `ok`: it went right, on `ok-wash`. `idle`: set aside, an `idle`
 * ring. `dashed`: not there now. `empty`: nothing written, dashed in ink.
 */
export type TagVariant = "plain" | "ok" | "idle" | "dashed" | "empty";

export type TagProps = {
  variant?: TagVariant;
  /**
   * A mark before the words (a glyph, a dot), which Tag hides from assistive technology
   * whatever it is given: the words say what it means. With one, the tag is a status chip,
   * its words in `label`; without, `meta`.
   */
  icon?: ReactNode;
  className?: string;
  children: ReactNode;
} & DataAttributes;

export function Tag({ variant = "plain", icon, className, children, ...rest }: TagProps) {
  // One test for both, so the attribute and the mark never disagree (a `0` draws neither).
  const marked = icon != null && icon !== false && icon !== "" && icon !== 0;
  return (
    <span {...rest} data-tag-variant={variant} data-tag-icon={marked ? "" : undefined} className={className}>
      {marked && (
        <span data-tag-mark="" aria-hidden="true">
          {icon}
        </span>
      )}
      {children}
    </span>
  );
}
