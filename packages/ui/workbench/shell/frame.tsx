// What every page's states share, a primitive's or a pattern's: a frame of one state, titled
// with what to try, and a glyph for the icon-only buttons, which the Toolbar's tools draw
// their own icons for.

import { createContext, type ReactNode, useContext } from "react";
import type { Theme } from "../../src/surface/index.js";

/** The theme the page's states are drawn in, light or dark: each is drawn once in each. */
export const FrameTheme = createContext<Theme>("light");

/**
 * The theme this state is drawn in. For what must differ between the two drawings: a
 * landmark's name, which axe would otherwise find twice on the page.
 */
export function useFrameTheme(): Theme {
  return useContext(FrameTheme);
}

/**
 * The width a frame takes unless it names its own: a workbench's (`WorkbenchOptions.frameWidth`),
 * or none, so it fills its column.
 */
export const FrameWidth = createContext<number | undefined>(undefined);

/**
 * A frame's width: a number of px, or `"fluid"` to fill its column whatever the workbench's
 * default. In px, so it holds at a 20px text size, as a window does; never wider than its column.
 */
export type FrameWidthValue = number | "fluid";

/**
 * The width in px a frame draws what it holds at: the width it names, else the workbench's
 * (`frameWidth`); none, so as wide as its stage, when it fills the stage or names `"fluid"`. The
 * stage's artboards and the frame's isolated view both draw at it.
 */
export function namedWidth({ width, fill }: { width?: FrameWidthValue; fill?: boolean }, frameWidth: number | undefined): number | undefined {
  return fill || width === "fluid" ? undefined : (width ?? frameWidth);
}

/** One state, or a few side by side, under a line that says what to try, at the workbench's width or its own. */
export function Frame({ title, width, children }: { title: string; width?: FrameWidthValue; children: ReactNode }) {
  const fallback = useContext(FrameWidth);
  const px = width === "fluid" ? undefined : (width ?? fallback);
  return (
    <section className="wb-row" style={px === undefined ? undefined : { width: `${px}px`, maxWidth: "100%" }}>
      <h3>{title}</h3>
      {children}
    </section>
  );
}

/** A primitive's frames, one under the other. */
export function States({ children }: { children: ReactNode }) {
  return <div className="wb-states">{children}</div>;
}

/** A glyph for the workbench's icon-only buttons: the tools draw their own. */
export const Glyph = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} aria-hidden="true" focusable="false">
    <circle cx="12" cy="12" r="7" />
  </svg>
);
