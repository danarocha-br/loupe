// The tokens' own rules, beside the values, so a value that breaks one fails where it is
// written: the contrast floors as one table of pairs, the coverage that puts every role in
// that table, among the decoration or in `RETIRING`, the names, and the hues. A retiring
// name (`RETIRING`) is exempt from coverage and the names' rules; the dark value holds it,
// and so do its rows in the pair table while it has any, so today's floors stay in force
// until it leaves.

import { describe, expect, it } from "vitest";
import { contrast, hueGap, solid } from "./contrast.fixture.js";
import { COLOR, type ColorRole, hostDeclarations, RAMPS, RETIRING, SHADOW, type Theme } from "./tokens.js";

const THEMES: readonly Theme[] = ["light", "dark"];
const ROLES = Object.keys(COLOR.light) as ColorRole[];
const retiring = (name: string) => Object.hasOwn(RETIRING, name);

/**
 * One row of the pair table: a role, the grounds it is checked on, and its floor, held in
 * both themes. 4.5:1 for text; 3:1 for marks, controls and focus. A role's rows land with
 * the value that meets them, never before. A row may name what its role rings (`round`): a
 * fill too close to the ground to be found by, so the ring is held on that ground instead.
 */
interface Pair {
  role: string;
  round?: string;
  on: readonly string[];
  floor: 4.5 | 3;
}

/** Every role a row names: its role, what that rings, and its grounds. */
const named = (pair: Pair) => [pair.role, ...(pair.round ? [pair.round] : []), ...pair.on];

/** The pairs: the palette's roles, the names kept from before among them, on the grounds each is drawn on. */
const PAIRS: readonly Pair[] = [
  // Text, 4.5:1.
  {
    role: "ink",
    on: ["ground", "card", "tile", "raised", "sunk", "hover", "nest", "well", "field", "kbd", "mixed", "changed-wash", "changed-wash-strong", "error-wash", "select-wash"],
    floor: 4.5,
  },
  { role: "muted", on: ["ground", "card", "tile", "raised", "sunk", "hover", "nest", "well", "field", "mixed", "changed-wash", "error-wash"], floor: 4.5 },
  // Counts, meta and the legend: faint is the quietest text, still 4.5:1 wherever it sits.
  { role: "faint", on: ["ground", "card", "tile", "raised", "sunk", "hover", "nest", "well", "field", "changed-wash", "error-wash"], floor: 4.5 },
  // The one glyph role written as words: the second nearest name in the "Inside" tree.
  { role: "icon", on: ["nest"], floor: 4.5 },
  { role: "on-primary", on: ["primary"], floor: 4.5 },
  { role: "ink-soft", on: ["ground", "card", "tile", "raised", "sunk", "hover", "nest", "changed-wash", "error-wash"], floor: 4.5 },
  { role: "select-text", on: ["card", "tile", "select-wash", "changed-wash"], floor: 4.5 },
  { role: "changed-text", on: ["card", "tile", "ground", "hover", "changed-wash", "changed-wash-strong"], floor: 4.5 },
  { role: "ok-text", on: ["ok-wash", "card"], floor: 4.5 },
  { role: "on-chosen", on: ["chosen"], floor: 4.5 },
  { role: "on-chosen-muted", on: ["chosen"], floor: 4.5 },
  { role: "on-inverse", on: ["inverse"], floor: 4.5 },
  { role: "on-inverse-muted", on: ["inverse"], floor: 4.5 },
  // Marks, controls and focus, 3:1. The logo's mark is a glyph, not words.
  { role: "on-logo", on: ["logo"], floor: 3 },
  // The collapsed pill's lens: a glyph, on the pill, pointed at or not.
  { role: "on-handle", on: ["handle", "handle-hover"], floor: 3 },
  { role: "icon", on: ["ground", "card", "tile", "sunk", "hover", "nest"], floor: 3 },
  { role: "icon-faint", on: ["ground", "card", "tile", "raised", "sunk", "hover"], floor: 3 },
  { role: "tool", on: ["ground", "card", "tile", "hover"], floor: 3 },
  { role: "default", on: ["sunk", "card", "hover"], floor: 3 },
  // What a part is found by: a field's ring, an unticked box, a switch's off track.
  { role: "stroke", on: ["ground", "card", "tile", "sunk", "raised", "hover", "field", "nest", "changed-wash"], floor: 3 },
  // The page map's unlit block on the map's card, found by its ring.
  { role: "stroke", round: "unlit", on: ["card"], floor: 3 },
  { role: "thumb", on: ["stroke"], floor: 3 },
  // What is in hand: an armed tile's outline, the preview outlines.
  { role: "select", on: ["ground", "card", "tile", "sunk", "select-wash"], floor: 3 },
  // The ring holds on every ground it can sit on, the filled and inverted slabs included.
  {
    role: "focus",
    on: ["ground", "card", "tile", "raised", "sunk", "hover", "nest", "well", "field", "changed-wash", "error-wash", "ok-wash", "select-wash", "primary", "inverse"],
    floor: 3,
  },
  { role: "chosen", on: ["ground", "card", "sunk", "changed-wash"], floor: 3 },
  { role: "changed", on: ["card", "tile", "sunk", "hover", "changed-wash", "changed-wash-strong"], floor: 3 },
  // A mark, never words: no role sets error-red text.
  { role: "error", on: ["card", "field", "error-wash"], floor: 3 },
  { role: "ok", on: ["inverse"], floor: 3 },
  { role: "on-ok", on: ["ok"], floor: 3 },
  { role: "idle", on: ["card", "sunk", "hover"], floor: 3 },
];

/**
 * Roles held to no floor here: lines and washes that separate or tint, never found on their
 * own, and two grounds no role in this table is drawn on. `track` is a ground for the map's
 * hues alone, held in `@loupe/patterns`' tokens test; `sketch` carries nothing.
 */
const DECORATION: readonly string[] = [
  "rule",
  "hairline",
  "edge",
  "tree",
  "on-primary-rule",
  "on-primary-wash",
  "mixed-edge",
  "track",
  "sketch",
  "grid",
  "select-edge",
  "focus-wash",
];

describe("the contrast floors", () => {
  it("names a role in every row, on grounds that are roles", () => {
    const unknown = PAIRS.flatMap(named).filter((name) => !Object.hasOwn(COLOR.light, name));
    expect(unknown).toEqual([]);
  });

  it.each(THEMES)("holds every pair to its floor, %s", (theme) => {
    const failing = PAIRS.flatMap(({ role, round, on, floor }) =>
      on
        .map((ground) => ({ ground, ratio: contrast((COLOR[theme] as Readonly<Record<string, string>>)[role] as string, solid(theme, ground)) }))
        .filter(({ ratio }) => ratio < floor)
        .map(({ ground, ratio }) => `${role}${round ? ` round ${round}` : ""} on ${ground}: ${ratio.toFixed(2)} < ${floor}`),
    );
    expect(failing).toEqual([]);
  });

  it("covers every role: in the pair table (as a role, what one rings or a ground), among the decoration, or retiring", () => {
    const paired = new Set(PAIRS.flatMap(named));
    expect(ROLES.filter((role) => !paired.has(role) && !DECORATION.includes(role) && !retiring(role))).toEqual([]);
  });

  it("holds decoration to nothing: a role in it has no row and isn't retiring", () => {
    const paired = new Set(PAIRS.flatMap(named));
    expect(DECORATION.filter((role) => paired.has(role) || retiring(role) || !Object.hasOwn(COLOR.light, role))).toEqual([]);
  });
});

/** What a role's name never holds: a hue or a domain word anywhere in it, or a part outside the grammar. */
const HUES = ["blue", "red", "amber", "teal", "green", "coral", "salmon", "lilac", "navy", "pine", "stone", "grey", "gray", "pencil", "violet", "purple", "orange"];
const DOMAIN = ["instance", "override", "scope", "proposal", "supported", "suspended"];
const PARTS = ["fg", "bg", "dot", "2"];

describe("the tokens' names", () => {
  it("names a role by what it means: no hue, no domain word, no -fg, -bg, -dot or -2, but on a retiring name", () => {
    const names = [...ROLES, ...Object.keys(SHADOW.light)].filter((name) => !retiring(name));
    const breaks = (name: string) => [...HUES, ...DOMAIN].some((word) => name.includes(word)) || name.split("-").some((part) => PARTS.includes(part));
    expect(names.filter(breaks)).toEqual([]);
  });

  it("gives every role and every shadow a dark value", () => {
    expect(Object.keys(COLOR.dark).sort()).toEqual(Object.keys(COLOR.light).sort());
    expect(Object.keys(SHADOW.dark).sort()).toEqual(Object.keys(SHADOW.light).sort());
  });

  it("retires only roles the module has, each onto a role that isn't leaving too", () => {
    expect(Object.keys(RETIRING).filter((name) => !Object.hasOwn(COLOR.light, name))).toEqual([]);
    const successors = Object.values<string | readonly string[] | null>(RETIRING).flatMap((successor) => (successor === null ? [] : [successor].flat()));
    expect(successors.filter(retiring)).toEqual([]);
  });
});

/**
 * The ramps: by hue, each step its hex. `tokens.ts` exports `RAMPS` for these tests, and keeps
 * it off the host: only roles become custom properties, so no component can write a ramp step.
 */
const ramps: Readonly<Record<string, Readonly<Record<string, string>>>> = RAMPS;
/** The hued families: one hue, one meaning. Grey, stone and pine are neutrals. */
const HUED = ["red", "amber", "teal", "blue"];

describe("one hue, one meaning", () => {
  it("keeps every hued ramp at least 15° of OKLCH hue from the others", () => {
    const close = HUED.flatMap((family, index) =>
      HUED.slice(index + 1).flatMap((other) =>
        Object.values(ramps[family] ?? {}).flatMap((step) =>
          Object.values(ramps[other] ?? {})
            .filter((otherStep) => hueGap(step, otherStep) < 15)
            .map((otherStep) => `${family} ${step} ~ ${other} ${otherStep}: ${hueGap(step, otherStep).toFixed(1)}°`),
        ),
      ),
    );
    expect(close).toEqual([]);
  });
});

describe("the ramps stay off the host", () => {
  it("declares no ramp step as a custom property, in either theme", () => {
    const steps = Object.entries(ramps).flatMap(([family, scale]) => Object.keys(scale).map((step) => `--${family}-${step}:`));
    const declared = THEMES.flatMap((theme) => steps.filter((step) => hostDeclarations(theme).includes(step)).map((step) => `${theme} ${step}`));
    expect(declared).toEqual([]);
  });
});
