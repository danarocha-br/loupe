// Checkbox: ticked, not, or mixed (ADR 0003). A button with the checkbox role on UI SDK's
// `checkbox`, behind Loupe's own interface: plain props, the caller keeps the value. A label
// wraps the box and its words, so the whole row is the target and names the box. It ticks as
// a drop spreading to the box's walls, and unticks as the fill lets go of them (checkbox.css).
// See checkbox.md.

import { Checkbox as SdkCheckbox, CheckboxIndicator, type CheckedState } from "@ui-sdk/react/checkbox";
import { type ReactNode, useId, useState } from "react";
import type { DataAttributes } from "../data-attributes.js";
import { GooFilter } from "../goo.js";

/** Ticked, not, or `mixed`: some of what it stands for is in and some is out. */
export type CheckboxChecked = boolean | "mixed";

export type CheckboxProps = {
  /** Ticked now. The caller keeps it: nothing changes until the caller passes the new value. */
  checked: CheckboxChecked;
  /** A click on the row or Space asks for the other value; a mixed box asks for `true`. */
  onCheckedChange(checked: boolean): void;
  /** The words beside the box, which name it. */
  children: ReactNode;
  disabled?: boolean;
  /** Where the box stands: before its words (the default), or after them, at the row's end. */
  boxAt?: "start" | "end";
  className?: string;
} & DataAttributes;

const toSdkChecked = (checked: CheckboxChecked): CheckedState => (checked === "mixed" ? "indeterminate" : checked);

export function Checkbox({ checked, onCheckedChange, children, disabled, boxAt = "start", className, ...data }: CheckboxProps) {
  const text = <span data-checkbox-text="">{children}</span>;
  // The goo's filter is named in the shadow root: an id of its own for each box.
  const gooFilter = `loupe-checkbox-goo-${useId().replace(/[^\w-]/g, "")}`;
  return (
    <label {...data} data-checkbox="" data-disabled={disabled ? "" : undefined} className={className}>
      {/* At the end, the words come first in the source too, so the order read is the order seen. */}
      {boxAt === "end" && text}
      <SdkCheckbox
        checked={toSdkChecked(checked)}
        // A press never asks for mixed: only the caller sets it.
        onCheckedChange={(next) => typeof next === "boolean" && onCheckedChange(next)}
        disabled={disabled}
        data-checkbox-box=""
      >
        <Goo filter={gooFilter} />
        {/* Kept while unticked, so the mark has something to leave from. */}
        <CheckboxIndicator keepMounted data-checkbox-tick="">
          {(state) => <Mark on={state.checked || state.indeterminate} mixed={state.indeterminate} />}
        </CheckboxIndicator>
      </SdkCheckbox>
      {boxAt === "start" && text}
    </label>
  );
}

/**
 * The liquid the box fills with, drawn only while it moves: a ring on the box's border and a
 * fill, run together by `GooFilter`, a neck that fills in as they close and snaps as they part.
 * In the box's own units, 16 across, with 8 of room around them for the blur and the spring's
 * overshoot.
 */
function Goo({ filter }: { filter: string }) {
  return (
    <svg data-checkbox-goo="" viewBox="-8 -8 32 32" aria-hidden="true" focusable="false">
      <GooFilter id={filter} x={-8} y={-8} width={32} height={32} />
      <g filter={`url(#${filter})`}>
        <rect data-checkbox-ring="" x="0.75" y="0.75" width="14.5" height="14.5" rx="3.25" />
        {/* Across and down apart, so the spring can reach one a moment after the other. */}
        <g data-checkbox-across="">
          <g data-checkbox-down="">
            <rect data-checkbox-fill="" width="16" height="16" rx="4" />
          </g>
        </g>
      </g>
    </svg>
  );
}

/**
 * The tick, or mixed's dash: one path of two segments, so the one can turn into the other. In
 * the 12px it is drawn at, its stroke 1.25 at any text size, as a glyph's is. Not one of
 * `icon.tsx`'s: it moves with the box's state. Unticked, it keeps the shape it had, so what is
 * wiped off is what was there.
 */
function Mark({ on, mixed }: { on: boolean; mixed: boolean }) {
  const [kept, setKept] = useState(mixed);
  if (on && kept !== mixed) setKept(mixed);
  const dash = on ? mixed : kept;
  return (
    <svg data-checkbox-mark={dash ? "dash" : "tick"} viewBox="0 0 12 12" aria-hidden="true" focusable="false">
      <path d={dash ? "M2.75 6L6 6L9.25 6" : "M2.25 6.1875L4.6875 8.625L9.75 3.375"} vectorEffect="non-scaling-stroke" />
    </svg>
  );
}
