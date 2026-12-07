// Checkbox: ticked, not, or mixed (ADR 0003). A button with the checkbox role on UI SDK's
// `checkbox`, behind Loupe's own interface: plain props, the caller keeps the value. A label
// wraps the box and its words, so the whole row is the target and names the box. See
// checkbox.md.

import { Checkbox as SdkCheckbox, CheckboxIndicator, type CheckedState } from "@ui-sdk/react/checkbox";
import type { ReactNode } from "react";
import type { DataAttributes } from "../data-attributes.js";
import { CheckIcon } from "../icon/icon.js";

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
        <CheckboxIndicator data-checkbox-tick="">
          {(state) => (state.indeterminate ? <span data-checkbox-dash="" aria-hidden="true" /> : <CheckIcon size={12} />)}
        </CheckboxIndicator>
      </SdkCheckbox>
      {boxAt === "start" && text}
    </label>
  );
}
