// The Toolbar's own values held to their floors, beside them: the page's tags'
// words on their tile, and the page map's hues. A hue is a category drawn in either theme, so
// each is held in both: 3:1 on every ground a block, a swatch or a call site's dot sits on,
// so a block's ring in its hue is a boundary, and at least 23° of OKLCH hue from every
// state hue, so a category never reads as a selection, a change, a failure or Supported.

import { contrast, hueGap, solid } from "@loupe/ui/contrast";
import { COLOR, type Theme } from "@loupe/ui/tokens";
import { describe, expect, it } from "vitest";
import { MAP_HUES, PAGE } from "./tokens.js";

const THEMES: readonly Theme[] = ["light", "dark"];

/** The grounds a map hue sits on, held at 3:1, and the state hues it keeps 23° from. */
const MAP_GROUNDS: readonly string[] = ["card", "tile", "raised", "sunk", "hover", "track"];
const STATE_HUES: readonly string[] = ["select", "changed", "error", "ok-text"];

describe("the page's tags", () => {
  // The tags are words, so they follow the panel's theme and draw in its roles: a name in `ink` and what goes with it in `muted`,
  // on `tile`. Whatever the app's page is, the tile and its 1px `edge` are what stand it off.
  it.each(THEMES.flatMap((theme) => (["ink", "muted"] as const).map((text) => [theme, text] as const)))("keeps %s's %s at 4.5:1 on the tile", (theme, text) => {
    expect(contrast(solid(theme, text), solid(theme, "tile"))).toBeGreaterThanOrEqual(4.5);
  });
});

describe("the page's marks", () => {
  it("are fixed: light's select blues, ink and an opaque white keyline for it", () => {
    expect(PAGE).toEqual({ select: COLOR.light.select, selectText: COLOR.light["select-text"], selectWash: "oklch(0.9765 0.011 225.98)", ink: "oklch(0.2264 0 0)", halo: "oklch(1 0 0)" });
  });

  // The blue has no keyline: it holds 3:1 on a white page and on a black one, and on the dark greys between.
  it("keep the blue line 3:1 on a light page and a dark one, with no keyline", () => {
    for (const page of ["oklch(1 0 0)", "oklch(0 0 0)", "oklch(0.1448 0 0)", "oklch(0.2264 0 0)"]) expect(contrast(PAGE.select, page), page).toBeGreaterThanOrEqual(3);
  });

  // Ink is lost on a dark page: its keyline carries it there.
  it("keep the ink line 3:1 against its keyline", () => {
    expect(contrast(PAGE.ink, PAGE.halo)).toBeGreaterThanOrEqual(3);
  });

  it("keep the words of what the pointer is on at 4.5:1, on the chip and on its size", () => {
    expect(contrast(PAGE.halo, PAGE.selectText)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(PAGE.selectText, PAGE.selectWash)).toBeGreaterThanOrEqual(4.5);
  });
});

describe("the page map's hues", () => {
  it("names only roles the system has", () => {
    expect([...MAP_GROUNDS, ...STATE_HUES].filter((name) => !Object.hasOwn(COLOR.light, name))).toEqual([]);
  });

  it.each(THEMES)("draws every hue at 3:1 on every ground it sits on, %s", (theme) => {
    const failing = MAP_HUES.flatMap((hue, index) =>
      MAP_GROUNDS.map((ground) => ({ ground, ratio: contrast(hue, solid(theme, ground)) }))
        .filter(({ ratio }) => ratio < 3)
        .map(({ ground, ratio }) => `map-hue-${index} on ${ground}: ${ratio.toFixed(2)}`),
    );
    expect(failing).toEqual([]);
  });

  it.each(THEMES)("keeps every hue 23° from every state hue, %s", (theme) => {
    const close = MAP_HUES.flatMap((hue, index) =>
      STATE_HUES.map((state) => ({ state, gap: hueGap(hue, solid(theme, state)) }))
        .filter(({ gap }) => gap < 23)
        .map(({ state, gap }) => `map-hue-${index} ~ ${state}: ${gap.toFixed(1)}°`),
    );
    expect(close).toEqual([]);
  });
});
