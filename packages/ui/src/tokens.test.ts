// The tokens' own rules, beside the values, so a value that breaks one fails where it is
// written (ticket 14): the contrast floors as one table of pairs, the coverage that puts
// every role in that table, among the decoration or in `RETIRING`, the names, and the
// hues. A retiring name (`RETIRING`) is exempt from every rule but the dark value.

import { describe, expect, it } from "vitest";
import { contrast, hueGap, over, parse, type Rgba } from "./contrast.fixture.js";
import * as tokens from "./tokens.js";
import { COLOR, type ColorRole, RETIRING, SHADOW, type Theme } from "./tokens.js";

const THEMES: readonly Theme[] = ["light", "dark"];
const ROLES = Object.keys(COLOR.light) as ColorRole[];
const retiring = (name: string) => Object.hasOwn(RETIRING, name);

/**
 * One row of the pair table: a role, the grounds it is checked on, and its floor, held in
 * both themes. 4.5:1 for text; 3:1 for marks, controls and focus. A role's rows land with
 * the value that meets them, never before.
 */
interface Pair {
  role: string;
  on: readonly string[];
  floor: 4.5 | 3;
}

/** The pairs, today's roles on today's grounds. */
const PAIRS: readonly Pair[] = [
  { role: "ink", on: ["ground", "card", "sunk", "hover", "well", "kbd"], floor: 4.5 },
  { role: "muted", on: ["ground", "card", "sunk", "hover", "well"], floor: 4.5 },
  // Counts, meta and the legend: faint is the quietest text, still 4.5:1 wherever it sits.
  { role: "faint", on: ["card", "hover", "well", "sunk"], floor: 4.5 },
  { role: "on-primary", on: ["primary"], floor: 4.5 },
  { role: "icon-faint", on: ["ground", "card", "sunk", "hover"], floor: 3 },
  // What is found by its outline: a field's edge, an unticked box.
  { role: "field-edge", on: ["card"], floor: 3 },
  // A switch is its edge and its filled half, with the card showing through the hole: both states at 3:1 on the card.
  { role: "switch-off", on: ["card"], floor: 3 },
  { role: "switch-on", on: ["card"], floor: 3 },
];

/** Roles held to no floor: lines and washes that separate or tint, never found on their own. */
const DECORATION: readonly string[] = ["rule", "hairline", "edge", "tree", "on-primary-rule", "on-primary-wash", "select"];

/**
 * What a translucent role is laid over before it is measured: a wash on the card unless
 * named here, as the palette's scripts lay them (ticket 09).
 */
const BASE: Readonly<Record<string, string>> = {
  "changed-wash-strong": "changed-wash",
  "mixed-edge": "mixed",
  "on-primary-rule": "primary",
  "on-primary-wash": "primary",
  hairline: "sunk",
  edge: "ground",
  "select-edge": "select-wash",
};

/** A role as it draws, opaque: a translucent one laid over what it sits on. */
function solid(theme: Theme, role: string, seen: readonly string[] = []): Rgba {
  const value = parse((COLOR[theme] as Record<string, string>)[role] as string);
  if (value.a === 1) return value;
  const base = BASE[role] ?? "card";
  if (seen.includes(role) || base === role) throw new Error(`${role} is laid over itself: ${[...seen, role].join(" → ")}`);
  return over(value, solid(theme, base, [...seen, role]));
}

describe("the contrast floors", () => {
  it("names a role in every row, on grounds that are roles", () => {
    const unknown = PAIRS.flatMap((pair) => [pair.role, ...pair.on]).filter((name) => !Object.hasOwn(COLOR.light, name));
    expect(unknown).toEqual([]);
  });

  it.each(THEMES)("holds every pair to its floor, %s", (theme) => {
    const failing = PAIRS.flatMap(({ role, on, floor }) =>
      on
        .map((ground) => ({ ground, ratio: contrast((COLOR[theme] as Record<string, string>)[role] as string, solid(theme, ground)) }))
        .filter(({ ratio }) => ratio < floor)
        .map(({ ground, ratio }) => `${role} on ${ground}: ${ratio.toFixed(2)} < ${floor}`),
    );
    expect(failing).toEqual([]);
  });

  it("covers every role: in the pair table (as a role or a ground), among the decoration, or retiring", () => {
    const paired = new Set(PAIRS.flatMap((pair) => [pair.role, ...pair.on]));
    expect(ROLES.filter((role) => !paired.has(role) && !DECORATION.includes(role) && !retiring(role))).toEqual([]);
  });

  it("holds decoration to nothing: a role in it has no row and isn't retiring", () => {
    const paired = new Set(PAIRS.flatMap((pair) => [pair.role, ...pair.on]));
    expect(DECORATION.filter((role) => paired.has(role) || retiring(role) || !Object.hasOwn(COLOR.light, role))).toEqual([]);
  });
});

/** Words a role's name never holds (ticket 02): a hue, a domain word, or a part outside the grammar. */
const HUES = ["blue", "red", "amber", "teal", "green", "coral", "salmon", "lilac", "navy", "pine", "stone", "grey", "gray", "pencil", "violet", "purple", "orange"];
const DOMAIN = ["instance", "override", "scope", "proposal", "supported", "suspended"];
const PARTS = ["fg", "bg", "dot", "2"];

describe("the tokens' names", () => {
  it("names a role by what it means: no hue, no domain word, no -fg, -bg, -dot or -2, but on a retiring name", () => {
    const banned = [...HUES, ...DOMAIN, ...PARTS];
    const names = [...ROLES, ...Object.keys(SHADOW.light)].filter((name) => !retiring(name));
    expect(names.filter((name) => name.split("-").some((word) => banned.includes(word)))).toEqual([]);
  });

  it("gives every role and every shadow a dark value", () => {
    expect(Object.keys(COLOR.dark).sort()).toEqual(Object.keys(COLOR.light).sort());
    expect(Object.keys(SHADOW.dark).sort()).toEqual(Object.keys(SHADOW.light).sort());
  });

  it("retires only roles the module has, each onto a role that isn't leaving too", () => {
    expect(Object.keys(RETIRING).filter((name) => !Object.hasOwn(COLOR.light, name))).toEqual([]);
    const successors = Object.values(RETIRING).flatMap((successor) => (successor === null ? [] : [successor].flat()));
    expect(successors.filter(retiring)).toEqual([]);
  });
});

/** The private ramps, once the module has them (ticket 09): by hue, each step its hex. */
const RAMPS = (tokens as Record<string, unknown>).RAMPS as Readonly<Record<string, Readonly<Record<string, string>>>> | undefined;
/** The hued families: one hue, one meaning (ticket 02, rule 7). Grey, stone and pine are neutrals. */
const HUED = ["red", "amber", "teal", "blue"];

describe("one hue, one meaning", () => {
  it.skipIf(RAMPS === undefined)("keeps every hued ramp at least 15° of OKLCH hue from the others", () => {
    const ramps = RAMPS as NonNullable<typeof RAMPS>;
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
