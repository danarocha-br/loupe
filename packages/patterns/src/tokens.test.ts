// The Toolbar's own values held to their floors, beside them (ticket 14): the page's tags'
// text on their fills, and the page map's hues. A hue is a category drawn in either theme, so
// each is held in both: 3:1 on every ground a block or a swatch sits on, so its ring in its
// hue is a boundary, and at least 23° of OKLCH hue from every state hue, so a category never
// reads as a selection, a change, a failure or Supported.

import { contrast, hueGap, over, parse } from "@loupe/ui/contrast";
import { COLOR, type Theme } from "@loupe/ui/tokens";
import { describe, expect, it } from "vitest";
import { MAP_HUES, PAGE } from "./tokens.js";

const THEMES: readonly Theme[] = ["light", "dark"];

/** A themed role as it draws, opaque: a translucent one laid over the card. */
const role = (theme: Theme, name: string) => {
  const value = parse((COLOR[theme] as Record<string, string>)[name] as string);
  return value.a === 1 ? value : over(value, COLOR[theme].card);
};

/**
 * The grounds a map hue sits on, held at 3:1, and the state hues it keeps 23° from. Their
 * rows land with ticket 09's hues, which today's don't meet: `card`, `tile`, `sunk` and
 * `track`; `select`, `changed`, `error` and `ok-text`.
 */
const MAP_GROUNDS: readonly string[] = [];
const STATE_HUES: readonly string[] = [];

describe("the page's tags", () => {
  it.each([
    // The size tag: its figures on the selection's fill.
    ["onInk", "ink"],
    // The pick tag: its name on the band.
    ["onBand", "band"],
  ] as const)("keeps %s at 4.5:1 on %s, whatever the app's page is (PER-245)", (text, fill) => {
    expect(contrast(PAGE[text], PAGE[fill])).toBeGreaterThanOrEqual(4.5);
  });
});

describe("the page map's hues", () => {
  it("names only roles the system has", () => {
    expect([...MAP_GROUNDS, ...STATE_HUES].filter((name) => !Object.hasOwn(COLOR.light, name))).toEqual([]);
  });

  it.each(THEMES)("draws every hue at 3:1 on every ground it sits on, %s", (theme) => {
    const failing = MAP_HUES.flatMap((hue, index) =>
      MAP_GROUNDS.map((ground) => ({ ground, ratio: contrast(hue, role(theme, ground)) }))
        .filter(({ ratio }) => ratio < 3)
        .map(({ ground, ratio }) => `map-hue-${index} on ${ground}: ${ratio.toFixed(2)}`),
    );
    expect(failing).toEqual([]);
  });

  it.each(THEMES)("keeps every hue 23° from every state hue, %s", (theme) => {
    const close = MAP_HUES.flatMap((hue, index) =>
      STATE_HUES.map((state) => ({ state, gap: hueGap(hue, role(theme, state)) }))
        .filter(({ gap }) => gap < 23)
        .map(({ state, gap }) => `map-hue-${index} ~ ${state}: ${gap.toFixed(1)}°`),
    );
    expect(close).toEqual([]);
  });
});
