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
  // on `tile`. Whatever the app's page is, the tile and its 1px `edge` are what stand it off (PER-245).
  it.each(THEMES.flatMap((theme) => (["ink", "muted"] as const).map((text) => [theme, text] as const)))("keeps %s's %s at 4.5:1 on the tile", (theme, text) => {
    expect(contrast(solid(theme, text), solid(theme, "tile"))).toBeGreaterThanOrEqual(4.5);
  });
});

describe("the page's marks", () => {
  it("are one fixed pair: ink and an opaque white keyline", () => {
    expect(PAGE).toEqual({ ink: "#1C1C1C", halo: "#FFFFFF" });
  });

  it("keep the pair 3:1 against each other, so whichever the page doesn't swallow carries the line", () => {
    expect(contrast(PAGE.ink, PAGE.halo)).toBeGreaterThanOrEqual(3);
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
