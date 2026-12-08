// RovingGroup: a toolbar of buttons laid out in two dimensions, one Tab stop between
// them and all four arrows in the order the buttons are drawn (ADR 0003). UI SDK's own
// Toolbar moves on one axis; this is core's `createRovingFocus` on both, with `keepFocus`
// for a button its caller moves. Each button's look, place and content are the caller's.
// See roving-group.md.

import { createRovingFocus, definePrimitive, keepFocus } from "@ui-sdk/core";
import { type PartProps, usePart, usePrimitive } from "@ui-sdk/react/primitive";
import { type RefObject, useLayoutEffect, useRef } from "react";
import type { DataAttributes } from "../data-attributes.js";

const rovingGroup = definePrimitive({
  name: "roving-group",
  // The button with the Tab stop, by its `value`: null until the buttons bind, then the first.
  state: () => ({ stop: null as string | null }),
  api: (context) => {
    const roving = createRovingFocus(context, {
      slot: "button",
      key: "stop",
      // All four arrows: Right and Down to the next button, Left and Up to the one before.
      orientation: () => "both",
    });
    return {
      roving,
      keydown(event: KeyboardEvent, el: HTMLElement) {
        // A key held with a modifier is the browser's (Alt and Left is Back), Shift included.
        if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
        roving.keydown(event, el);
      },
    };
  },
  slots: (slot) => ({
    root: slot({
      role: "toolbar",
      keys: { none: "Each button's keydown moves focus." },
    }),
    button: slot<{ value: string }>({
      props: { value: "string" },
      attrs: (state, part) => ({ type: "button", tabindex: part.api.roving.tabIndex(state, part) }),
      on: {
        keydown: (event, { el, api }) => {
          if (el) api.keydown(event as KeyboardEvent, el);
        },
      },
      bind: (el, part) => part.api.roving.bind(el, part),
    }),
  }),
});

export type RovingGroupProps = {
  /** The toolbar's accessible name. */
  label: string;
} & Omit<PartProps<"div">, "role" | "aria-label" | "ref"> &
  DataAttributes;

export type RovingButtonProps = {
  /** Which button this is, for the group: the Tab stop and the arrows know it by this, whatever its words. Not written to the element. */
  value: string;
} & Omit<PartProps<"button">, "value" | "type" | "tabIndex"> &
  DataAttributes;

/**
 * The button focused as this render begins, if any. Read while rendering, before React moves
 * the buttons: a button whose place among the others changes is moved in the DOM, and a
 * moved node loses focus, which React gives back in a document but not in a shadow root. A
 * hook of its own because it reads a ref in render, so React Compiler skips it rather than
 * `RovingGroup`.
 */
function useFocusedButton(root: RefObject<HTMLDivElement | null>): RefObject<HTMLElement | null> {
  const focused = useRef<HTMLElement | null>(null);
  focused.current = null;
  const el = root.current;
  const active = el ? (el.getRootNode() as Document | ShadowRoot).activeElement : null;
  if (el && active instanceof HTMLElement && active !== el && el.contains(active)) focused.current = active;
  return focused;
}

/**
 * The group: a `toolbar` named `label`, whose buttons are its `RovingButton`s wherever they
 * sit inside it. Tab reaches one of them, the one last focused, else the first drawn.
 */
export function RovingGroup({ label, ...props }: RovingGroupProps) {
  const group = usePrimitive(rovingGroup, {});
  const root = useRef<HTMLDivElement | null>(null);
  const focused = useFocusedButton(root);
  useLayoutEffect(() => {
    // A focused button this commit moved has lost focus: it gets it back (`keepFocus`), unless
    // focus goes elsewhere first. Only then, so focus let go after a render stays let go.
    const was = focused.current;
    const shown = root.current?.getRootNode() as Document | ShadowRoot | undefined;
    if (was && shown && shown.activeElement !== was) keepFocus(() => (was.isConnected ? was : undefined));
    // The stop is on the first button drawn until one is focused: after the buttons are drawn
    // in a new order, the group decides it again (`check`), as it can't see what moved them.
    group.api.roving.check();
  });
  return usePart(group, "root", {}, { ...props, "aria-label": label, ref: root }, "div");
}

/** One of the group's buttons: one Tab stop among them all, and the arrows between them in the order they're drawn. */
export function RovingButton({ value, ...props }: RovingButtonProps) {
  return usePart(rovingGroup, "button", { value }, props, "button");
}
