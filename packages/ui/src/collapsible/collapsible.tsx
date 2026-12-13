// Collapsible: a row that shows and hides what's under it (ADR 0003). A disclosure on UI SDK's
// `collapsible`, behind Loupe's own interface: the Collapsible owns the open state, the
// trigger's ARIA and its keys; the caller owns the trigger's and the panel's content.
// See collapsible.md.

import { Collapsible as SdkCollapsible, CollapsiblePanel as SdkCollapsiblePanel, CollapsibleTrigger as SdkCollapsibleTrigger } from "@ui-sdk/react/collapsible";
import type { ComponentPropsWithoutRef, ReactNode } from "react";
import type { DataAttributes } from "../data-attributes.js";

export type CollapsibleProps = {
  /** Open now: pass it, with `onOpenChange`, to keep the state yourself. */
  open?: boolean;
  /** Open at first, when the Collapsible keeps its own state. */
  defaultOpen?: boolean;
  onOpenChange?(open: boolean): void;
  className?: string;
  children: ReactNode;
} & DataAttributes;

export type CollapsibleTriggerProps = Omit<ComponentPropsWithoutRef<"button">, "type" | "className" | "children"> & {
  /** Sits in a line of other controls at its own width, instead of filling the row. */
  inline?: boolean;
  className?: string;
  children: ReactNode;
} & DataAttributes;

/**
 * No class: the panel's box is the Collapsible's. Closed, it is `hidden="until-found"`, which
 * keeps its box in the layout (content-visibility, not display), so padding, a border or
 * a gap of the caller's would show under a closed row. Style an element inside it.
 */
export type CollapsiblePanelProps = Omit<ComponentPropsWithoutRef<"div">, "className" | "style" | "children" | "hidden"> & {
  children: ReactNode;
} & DataAttributes;

export function Collapsible({ open, defaultOpen, onOpenChange, className, children, ...data }: CollapsibleProps) {
  const state = open === undefined ? { defaultOpen } : { open };
  return (
    <SdkCollapsible {...data} {...state} onOpenChange={(next) => onOpenChange?.(next)} className={className} data-collapsible="">
      {children}
    </SdkCollapsible>
  );
}

/** The row that opens and closes the Collapsible: a native button that says whether it's open. */
export function CollapsibleTrigger({ inline, className, children, ...rest }: CollapsibleTriggerProps) {
  return (
    <SdkCollapsibleTrigger {...rest} className={className} data-collapsible-trigger="" data-inline={inline ? "" : undefined}>
      {children}
    </SdkCollapsibleTrigger>
  );
}

/**
 * What the Collapsible shows. Closed, it stays in the page, hidden until found, as a closed
 * `<details>` does: the browser's find in page opens it, and its content keeps its state.
 */
export function CollapsiblePanel({ children, ...rest }: CollapsiblePanelProps) {
  return (
    <SdkCollapsiblePanel {...rest} hiddenUntilFound data-collapsible-panel="">
      {children}
    </SdkCollapsiblePanel>
  );
}
