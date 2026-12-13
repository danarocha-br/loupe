// Switch: true or false (ADR 0003). A button with the switch role on UI SDK's `switch`,
// behind Loupe's own interface: plain props, the caller keeps the value. Its thumb crosses on
// a spring, drawing a drop after it (switch.css). See switch.md.

import { Switch as SdkSwitch, SwitchThumb } from "@ui-sdk/react/switch";
import { useId } from "react";
import type { DataAttributes } from "../data-attributes.js";
import { onEnter } from "../enter.js";
import { GooFilter } from "../goo.js";

export type SwitchProps = {
  /** On now. The caller keeps it: nothing changes until the caller passes the new value. */
  checked: boolean;
  /** A press, Space or Enter asks for the other value. */
  onCheckedChange(checked: boolean): void;
  /** The switch's accessible name: the true/false prop it sets. */
  label: string;
  disabled?: boolean;
  title?: string;
  className?: string;
} & DataAttributes;

export function Switch({ checked, onCheckedChange, label, disabled, title, className, ...data }: SwitchProps) {
  // The goo's filter is named in the shadow root: an id of its own for each switch.
  const gooFilter = `loupe-switch-goo-${useId().replace(/[^\w-]/g, "")}`;
  return (
    <SdkSwitch
      {...data}
      checked={checked}
      onCheckedChange={(next) => onCheckedChange(next)}
      disabled={disabled}
      aria-label={label}
      title={title}
      className={className}
      data-switch=""
      onKeyDown={onEnter(() => !disabled && onCheckedChange(!checked))}
    >
      <SwitchThumb data-switch-thumb="" />
      <Goo filter={gooFilter} />
    </SdkSwitch>
  );
}

/**
 * The liquid on the thumb, in the track's own 36 × 22: a drop just inside the thumb, moved as the
 * thumb is, and a smaller one that follows late. Apart, `GooFilter` joins them by a neck until
 * the late one is drawn in. At rest both are within the thumb, in its colour. Drawn over it, so
 * its shadow draws no seam across the neck.
 */
function Goo({ filter }: { filter: string }) {
  return (
    <svg data-switch-goo="" viewBox="0 0 36 22" aria-hidden="true" focusable="false">
      <GooFilter id={filter} x={-6} y={-6} width={48} height={34} />
      <g filter={`url(#${filter})`}>
        <circle data-switch-tail="" cx="11" cy="11" r="6.5" />
        <circle data-switch-drop="" cx="11" cy="11" r="8.5" />
      </g>
    </svg>
  );
}
