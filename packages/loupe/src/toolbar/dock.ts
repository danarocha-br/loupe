// The panel's place (critique 2026-11-19, P0): docked, the page gives the panel a column
// on the right, so the panel never covers the product it inspects, and the page reflows
// into what is left, as it would beside DevTools. Floating, the panel sits over the page,
// which keeps its whole width: for a page that breaks when narrowed, or a layout seen at
// its real width. Docked is the default, and a viewport too narrow for both floats it.
//
// The column is the root's right margin, set inline while the panel is open and docked,
// and put back as it was when it closes. The Proposal's viewport is the width the page
// is laid out at, so it reads `pageWidth()`.

import type { SheetMode } from "@loupe/patterns";
import { useEffect, useLayoutEffect, useState } from "react";

/** The sheet's width, and from `WIDE` on a little more. */
const WIDTH = 360;
const WIDE_WIDTH = 400;
const WIDE = 1600;
/** Under two sheet widths of viewport, the page keeps the whole viewport and the sheet floats over it. */
const NARROW = WIDTH * 2;
/** The sheet stands this far in from the window's top, right and bottom, in both modes (sheet.css). */
export const SHEET_INSET = 8;

/** Where the panel was left, docked or floating, is kept in this browser, beside `loupe:open`. */
export const DOCK_KEY = "loupe:dock";

/** The mode as it was left in this browser: docked on a first visit, or where storage can't be read. */
export function storedDock(): SheetMode {
  try {
    return localStorage.getItem(DOCK_KEY) === "floating" ? "floating" : "docked";
  } catch {
    return "docked";
  }
}

let reserved = 0;

/** The column the page gives the panel now, in CSS pixels: 0 while it floats or is hidden. */
export function reservedWidth(): number {
  return reserved;
}

/** The width the page is laid out at: the viewport less the panel's column. */
export function pageWidth(): number {
  return typeof window === "undefined" ? 0 : Math.max(0, window.innerWidth - reserved);
}

/** Keeps the mode left, from a press of Float panel. Not kept where storage can't be written: the next load docks. */
export function keepDock(mode: SheetMode): void {
  try {
    localStorage.setItem(DOCK_KEY, mode);
  } catch {
    // Not remembered.
  }
}

/**
 * The sheet's place in a viewport: its mode, its width, the width of the column the page
 * gives it (0 while it floats), and whether the viewport is wide enough to dock, so Float
 * panel is offered.
 */
export type Column = { mode: SheetMode; width: number; columnWidth: number; dockable: boolean };

/**
 * The sheet's place while the panel is open, and whether its mode last changed at a press of
 * Float panel (`switching`), when its height moves, rather than with the viewport, when it doesn't.
 */
export type Place = Column & { switching: boolean };

/**
 * The sheet's place for a viewport and the mode it was left in. Under `NARROW` it floats
 * whatever the preference says, which is left as it was. Never wider than the viewport
 * less its margins: at 320px (WCAG 1.4.10) nothing of it is off-screen.
 */
export function columnFor(viewport: number, preference: SheetMode): Column {
  const width = Math.max(0, Math.min(viewport >= WIDE ? WIDE_WIDTH : WIDTH, viewport - SHEET_INSET * 2));
  const dockable = viewport >= NARROW;
  const mode = dockable ? preference : "floating";
  return { mode, width, columnWidth: mode === "docked" ? width + SHEET_INSET * 2 : 0, dockable };
}

/** Puts the root's right margin back as it was; null while nothing is reserved. */
let restore: (() => void) | null = null;

/**
 * Takes `width` px of the page for the panel's column, now: called from the click that
 * opens the panel, before it renders, so nothing measures the page at its full width.
 * Idempotent; a second call with another width (the viewport crossed `WIDE`) just resizes it.
 */
export function reserveColumn(width: number): void {
  if (typeof document === "undefined" || width === 0) return;
  const root = document.documentElement;
  if (restore === null) {
    const before = root.style.getPropertyValue("margin-right");
    const priority = root.style.getPropertyPriority("margin-right");
    restore = () => {
      if (before === "") root.style.removeProperty("margin-right");
      else root.style.setProperty("margin-right", before, priority);
    };
  }
  root.style.setProperty("margin-right", `${width}px`);
  reserved = width;
}

/** Gives the column back, now: called in the same callback that unmounts the panel. */
export function releaseColumn(): void {
  restore?.();
  restore = null;
  reserved = 0;
}

/**
 * Takes the column, or gives it back, for the mode Float panel was just pressed to: in the
 * press itself, so the page jumps in the click and the sheet's height is what moves, and the
 * page map never measures the page at the width it is leaving.
 */
export function placeColumn(mode: SheetMode): void {
  const width = columnFor(window.innerWidth, mode).columnWidth;
  if (width === 0) releaseColumn();
  else reserveColumn(width);
}

/**
 * Reserves the column while `open` and docked; returns the sheet's place. In a layout
 * effect, so the page has its new width before the frame is painted.
 */
export function useColumn(open: boolean, preference: SheetMode): Place {
  const [viewport, setViewport] = useState(() => (typeof window === "undefined" ? 0 : window.innerWidth));
  useEffect(() => {
    const resize = () => setViewport(window.innerWidth);
    window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
  }, []);
  // What the place was last drawn from: the preference moving alone is a press of Float panel;
  // anything that comes with the viewport is the window's. Kept in state, updated as it renders.
  const [drawn, setDrawn] = useState({ viewport, preference, switching: false });
  let switching = drawn.switching;
  if (drawn.viewport !== viewport || drawn.preference !== preference) {
    switching = drawn.viewport === viewport;
    setDrawn({ viewport, preference, switching });
  }
  const column = columnFor(viewport, preference);
  const margin = open ? column.columnWidth : 0;
  useLayoutEffect(() => {
    if (margin === 0) return;
    reserveColumn(margin);
    return releaseColumn;
  }, [margin]);
  return { ...column, switching };
}
