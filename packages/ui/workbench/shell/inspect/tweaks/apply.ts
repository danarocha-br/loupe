// A frame's tweaks drawn on its boards (the inspect plan's tickets 01 and 10, point 2): set on each
// board's surface host, inline, as the custom properties the tokens are, where the trace's probe
// goes too. The trace keeps the host's inline style and puts it back exactly, so a probe passes
// over a tweak and leaves it; and every part drawing the token moves, as the code's change would
// move it. Only the boards' hosts: the page's frames never see a tweak, and a frame with none is drawn
// as it always is.
//
// And which other parts a token moves, for "also changes 4 parts": the token set to a sentinel on
// the host once (the trace's own sentinel), every part's values read before and after, the host put
// back exactly. A width or height moves with whatever is inside it, so it counts only where the
// part's own rule declares it moved (the trace's declared size, read with the part not drawn). A
// duration or a curve moves a part's motion alone, read with transitions on, as the trace of motion
// reads it: the switch would turn every duration to `0s`.
//
// Never shipped, nothing from Loupe.

import { useLayoutEffect } from "react";
import { SWITCHING_ATTRIBUTE } from "../../../../src/surface/index.js";
import type { Part, PartPath } from "../parts.js";
import { declaredSizes, isMotionValue, keepStyle, LAID_OUT, MOTION_PROPERTIES, sentinelFor, TRACED_PROPERTIES } from "../trace.js";

/** The surface host `element` draws in, if it is in one. */
function hostOf(element: Element | null | undefined): HTMLElement | undefined {
  const root = element?.getRootNode();
  return root instanceof ShadowRoot && root.host instanceof HTMLElement ? root.host : undefined;
}

/**
 * Sets `values`, custom properties by name with their `--`, on the host of the surface `content`
 * draws in, and puts back what each was before once they change. `key` says when they do.
 */
export function useHostValues(content: Element | null, values: Readonly<Record<string, string>>, key: string): void {
  useLayoutEffect(() => {
    const host = hostOf(content);
    if (!host) return;
    const names = Object.keys(values);
    const before = names.map((name) => [name, host.style.getPropertyValue(name), host.style.getPropertyPriority(name)] as const);
    for (const name of names) host.style.setProperty(name, values[name] as string);
    return () => {
      for (const [name, value, priority] of before) {
        if (value) host.style.setProperty(name, value, priority);
        else host.style.removeProperty(name);
      }
    };
    // By its key: the values are a new object on every render.
  }, [content, key]);
}

/** Every part, with its path, outermost first. */
function flat(parts: readonly Part[], path: PartPath = []): { part: Part; path: PartPath }[] {
  return parts.flatMap((part, index) => [{ part, path: [...path, index] }, ...flat(part.children, [...path, index])]);
}

/** The properties a pass compares: the trace's, the laid-out sizes apart. */
const COMPARED = TRACED_PROPERTIES.filter((property) => !LAID_OUT.has(property));
const SIZES = [...LAID_OUT];

/**
 * The paths of the parts among `parts` whose drawing moves with `token`, `except` the part whose
 * element it is (the one pinned). Perturbs the token on their surface host with transitions off,
 * and puts the host's inline style, its switch and every part's own style back exactly.
 */
export function partsMovedBy(parts: readonly Part[], token: string, except?: Element): PartPath[] {
  const all = flat(parts).filter(({ part }) => part.element !== except);
  const host = hostOf(all[0]?.part.element);
  if (!host) return [];
  const value = getComputedStyle(host).getPropertyValue(`--${token}`).trim();
  const sentinel = sentinelFor(value);
  if (!sentinel) return [];
  if (isMotionValue(value)) return motionMovedBy(all, host, token, sentinel);
  const restore = keepStyle(host);
  const switching = host.hasAttribute(SWITCHING_ATTRIBUTE);
  const styles = all.map(({ part }) => getComputedStyle(part.element));
  const read = (properties: readonly string[]) => styles.map((style) => properties.map((property) => style.getPropertyValue(property)).join("\n"));
  /** A part's declared width and height, read with it not drawn. */
  const declared = (at: number) => [...declaredSizes(all[at]?.part.element as Element, styles[at] as CSSStyleDeclaration, SIZES).values()].join("\n");
  try {
    if (!switching) host.setAttribute(SWITCHING_ATTRIBUTE, "");
    const before = read(COMPARED);
    const sizesBefore = read(SIZES);
    host.style.setProperty(`--${token}`, sentinel);
    const after = read(COMPARED);
    const sizesAfter = read(SIZES);
    const resized = all.flatMap((_, at) => (sizesAfter[at] !== sizesBefore[at] && after[at] === before[at] ? [at] : []));
    const declaredAfter = new Map(resized.map((at) => [at, declared(at)]));
    restore();
    const moved = new Set(all.flatMap((_, at) => (after[at] !== before[at] ? [at] : [])));
    for (const at of resized) if (declared(at) !== declaredAfter.get(at)) moved.add(at);
    return [...moved].sort((a, b) => a - b).map((at) => all[at]?.path as PartPath);
  } finally {
    restore();
    // A style recalculation with the host as it was, before transitions are back on, as the trace's.
    try {
      getComputedStyle(host).getPropertyValue("color");
    } finally {
      if (!switching) host.removeAttribute(SWITCHING_ATTRIBUTE);
    }
  }
}

/** The paths among `all` whose motion moves with `token`, set to `sentinel` on `host` with transitions on, the host put back exactly. */
function motionMovedBy(all: readonly { part: Part; path: PartPath }[], host: HTMLElement, token: string, sentinel: string): PartPath[] {
  const restore = keepStyle(host);
  const styles = all.map(({ part }) => getComputedStyle(part.element));
  const read = () => styles.map((style) => MOTION_PROPERTIES.map((property) => style.getPropertyValue(property)).join("\n"));
  try {
    const before = read();
    host.style.setProperty(`--${token}`, sentinel);
    const after = read();
    return all.flatMap(({ path }, at) => (after[at] !== before[at] ? [path] : []));
  } finally {
    restore();
  }
}
