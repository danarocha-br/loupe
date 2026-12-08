// Popover: a non-modal box over what opened it (ADR 0003).
// UI SDK's `popover`, in place in the DOM and in the browser's top layer, behind Loupe's
// own interface: the root owns the open state's dismissal (Escape, a press or focus
// outside), the trigger opens and closes it and says so, the panel owns its place and where
// focus goes. See popover.md.

import { PopoverContent, Popover as SdkPopover, PopoverTrigger as SdkPopoverTrigger } from "@ui-sdk/react/popover";
import { type ComponentPropsWithRef, createContext, type CSSProperties, type ReactNode, type RefObject, useContext, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { DataAttributes } from "../data-attributes.js";

export type PopoverProps = {
  open: boolean;
  /**
   * A press on its trigger asks to open or close it; Escape, or a press or focus outside it,
   * asks to close it. The caller keeps the state.
   */
  onOpenChange(open: boolean): void;
  /** Its trigger and its panel, wherever they are drawn inside it. */
  children: ReactNode;
};

/**
 * A button's props the trigger doesn't take from its caller: what UI SDK writes on it (its id,
 * type, popup, whether that is open and where, whether it is disabled, the press), and the two it
 * types itself below (`disabled`, `children`).
 */
type TriggerOwnProps = "type" | "id" | "disabled" | "onClick" | "aria-expanded" | "aria-haspopup" | "aria-controls" | "aria-disabled" | "children";

export type PopoverTriggerProps = Omit<ComponentPropsWithRef<"button">, TriggerOwnProps> & {
  /** Presses do nothing. Natively disabled, out of the tab order, unless `focusableWhenDisabled`. */
  disabled?: boolean;
  /** Disabled, it stays focusable and in the tab order, `aria-disabled` instead of the native attribute: it can still say why. */
  focusableWhenDisabled?: boolean;
  children: ReactNode;
} & DataAttributes;

export type PopoverPanelProps = {
  /**
   * The dialog's name without a trigger. With one, the trigger's name names it: UI SDK points
   * `aria-labelledby` at the trigger, which wins over a label.
   */
  label?: string;
  /** What it stands over: above it, as wide as it less 8px a side. Read as it opens. */
  anchor: RefObject<HTMLElement | null>;
  /** Where focus goes back when it closes with focus inside: its trigger without it. */
  returnFocus?: RefObject<HTMLElement | null>;
  /** Focused as it opens; the first focusable element inside without it. Either way, a field's text is not selected. */
  initialFocus?: RefObject<HTMLElement | null>;
  className?: string;
  children: ReactNode;
} & DataAttributes;

/** Whether the root is open, for the panel to read its anchor as it opens. */
const Open = createContext(false);

export function Popover({ open, onOpenChange, children }: PopoverProps) {
  return (
    <Open value={open}>
      {/* The caller hears the new state alone, not UI SDK's change details. */}
      <SdkPopover open={open} onOpenChange={(next) => onOpenChange(next)}>
        {children}
      </SdkPopover>
    </Open>
  );
}

/**
 * The button that opens and closes it, anywhere inside the root: a press on it is its own,
 * never a press outside. It says what it opens (`aria-haspopup="dialog"`), whether that is
 * open (`aria-expanded`) and, while it is, which box (`aria-controls`). Drawn outside a
 * Popover, it is a plain button that opens nothing.
 */
export function PopoverTrigger(props: PopoverTriggerProps) {
  return <SdkPopoverTrigger {...props} />;
}

/** What the box stands over, and that element's width, which the box takes less its insets. */
type Over = { element: HTMLElement; width: number };

/**
 * The anchor's border-box width in its own CSS pixels, which is what the box's CSS width
 * means. Its client rect is drawn at whatever zoom or transform is around it, and the box,
 * inside the same, would be scaled twice. Fractional where the computed width is the laid-out
 * one; `offsetWidth` where it isn't (`auto` on an inline element), as UI SDK checks its own.
 */
function layoutWidth(element: HTMLElement): number {
  const style = getComputedStyle(element);
  const px = (name: string) => parseFloat(style.getPropertyValue(name)) || 0;
  const edges = style.boxSizing === "border-box" ? 0 : px("padding-left") + px("padding-right") + px("border-left-width") + px("border-right-width");
  const width = parseFloat(style.width) + edges;
  return Math.abs(width - element.offsetWidth) < 1 ? width : element.offsetWidth;
}

/** `element` as it measures now: `last` itself while that hasn't changed, so React skips the render. */
function measure(last: Over | null, element: HTMLElement): Over {
  const width = layoutWidth(element);
  return last?.element === element && last.width === width ? last : { element, width };
}

/** The box: a dialog over its anchor. Mounted only while open. */
export function PopoverPanel({ label, anchor, returnFocus, initialFocus, className, children, ...data }: PopoverPanelProps) {
  // Read as it opens, before paint: an anchor around the panel has no element yet when the panel mounts.
  // Its width comes in the same render, and the box mounts only once both are known: UI SDK
  // places it as it mounts, and again only on its next frame, which a throttled tab may not
  // run for a second. Mounted sooner, the box stood at the viewport's corner until then; sized
  // by UI SDK's `--anchor-width`, which comes after that first measure, it stood off-centre.
  // Each open measures afresh: what was read last time is cleared as it closes, since the
  // anchor may have changed width since then with nothing yet observed.
  const open = useContext(Open);
  const [over, setOver] = useState<Over | null>(null);
  useLayoutEffect(() => {
    const element = open ? anchor.current : null;
    if (!element) {
      setOver(null);
      return;
    }
    setOver((last) => measure(last, element));
    // While it is open, the width follows the anchor.
    if (typeof ResizeObserver === "undefined") return;
    const resize = new ResizeObserver(() => setOver((last) => (last?.element === element ? measure(last, element) : last)));
    resize.observe(element);
    return () => resize.disconnect();
  }, [open, anchor]);
  const box = useRef<HTMLDivElement>(null);
  if (!over) return null;
  return (
    <PopoverContent
      {...data}
      side="top"
      align="center"
      sideOffset={10}
      anchor={over.element}
      style={{ "--popover-anchor-width": `${over.width}px` } as CSSProperties}
      // UI SDK selects a text field's value as it focuses it: the panel focuses its own.
      initialFocus="none"
      finalFocus={returnFocus && (() => returnFocus.current)}
      aria-label={label}
      className={className}
      data-popover=""
      ref={box}
    >
      <Focus target={initialFocus} box={box} />
      {children}
    </PopoverContent>
  );
}

const FOCUSABLE = 'button:not(:disabled), [href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])';

/** Focuses `target`, else the first focusable thing in the box, else the box, as the content mounts: as it opens. */
function Focus({ target, box }: { target?: RefObject<HTMLElement | null>; box: RefObject<HTMLDivElement | null> }) {
  useEffect(() => {
    const element = target?.current ?? box.current?.querySelector<HTMLElement>(FOCUSABLE) ?? box.current;
    element?.focus();
  }, [target, box]);
  return null;
}
