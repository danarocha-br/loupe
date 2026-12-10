// The token values Tweak mode edits (the inspect plan's tickets 10, point 2, and 12, T1): the
// theme-free scales of `@loupe/ui`, space, radius, height and opacity, and a type role's size,
// line height and weight, each its own number of `TYPE.<role>` (the family stays read-only). A
// token's value as it was is what `tokens.ts` writes, read from the module itself; what it is now
// goes on the surface's host as its custom property, so every part drawing it moves (`apply.ts`).
//
// Colours and shadows are theme-bound, chosen per theme among their steps (`themed.ts`);
// durations and easings are motion (T5): none of them here.
// Never shipped, nothing from Loupe.

import { font, HEIGHT, OPACITY, RADIUS, SPACE, TYPE, type TypeStyle } from "../../../../src/tokens.js";
import { FIELD_WORDS } from "../copy/index.js";
import type { TypeField } from "../copy/record.js";
import type { Theme } from "../../../../src/surface/index.js";
import { isThemedEditable, stepOf, themedOf } from "./themed.js";

/** A token value the reader can change: a scale's step, or one number of a type role. */
export type Editable = {
  /** The token, without its `--`: `space-lg`, `font-control`. */
  token: string;
  /** For a type role: which of its numbers. */
  field?: TypeField;
  /** Its value as `tokens.ts` writes it: px for a length, a size or a line height; a ratio for an opacity; a weight. */
  from: number;
  /** What its control is named: `space-lg`, `control size`. */
  label: string;
  min: number;
  max?: number;
  step: number;
  /** The unit its value is in, as its control says it: `px`, or none. */
  unit: "px" | "";
};

/** A role's key in `TYPE` from its custom property's: `body-strong` → `bodyStrong`. */
const camel = (name: string) => name.replace(/-(\w)/g, (_, letter: string) => letter.toUpperCase());

/** The type field a row of the Part panel draws, by its property: a role's size is the row `font-size`. */
const FIELD_OF: Readonly<Record<string, TypeField>> = { "font-size": "size", "line-height": "lineHeight", "font-weight": "weight" };

/** The scales whose steps are edited as numbers, by their tokens' prefix. */
const SCALES: Readonly<Record<string, { values: Readonly<Record<string, number>>; unit: "px" | ""; max?: number; step: number }>> = {
  space: { values: SPACE, unit: "px", step: 1 },
  radius: { values: RADIUS, unit: "px", step: 1 },
  height: { values: HEIGHT, unit: "px", step: 1 },
  opacity: { values: OPACITY, unit: "", max: 1, step: 0.05 },
};

/** A type role by its token, `font-control`, or undefined. */
function roleOf(token: string): TypeStyle | undefined {
  if (!token.startsWith("font-")) return undefined;
  return (TYPE as Readonly<Record<string, TypeStyle>>)[camel(token.slice("font-".length))];
}

/**
 * The token value a row's token edits, or undefined where Tweak mode doesn't edit it: a colour,
 * a shadow, motion, the text unit, a pattern's own token, or a type role on a row that draws
 * none of its three numbers (its family).
 */
export function editableOf(token: string, property: string): Editable | undefined {
  const role = roleOf(token);
  if (role) {
    const field = FIELD_OF[property];
    if (!field) return undefined;
    const name = `${token.slice("font-".length)} ${FIELD_WORDS[field]}`;
    if (field === "weight") return { token, field, from: role.weight, label: name, min: 100, max: 900, step: 100, unit: "" };
    return { token, field, from: role[field], label: name, min: 1, step: 1, unit: "px" };
  }
  const [prefix = "", ...rest] = token.split("-");
  const scale = SCALES[prefix];
  const from = scale?.values[rest.join("-")];
  if (!scale || from === undefined) return undefined;
  return { token, from, label: token, min: 0, max: scale.max, step: scale.step, unit: scale.unit };
}

/** Whether a token has a value Tweak mode edits, on some row: a theme-free one, or a colour's or a shadow's in some theme. */
export const isEditable = (token: string): boolean =>
  ["font-size", "line-height", "font-weight", ""].some((property) => editableOf(token, property) !== undefined) || isThemedEditable(token);

/** Which value an edit is of: its token, its type field where it has one, and its theme where it is bound to one: `well:dark`. */
export const editKey = (token: string, field?: TypeField, theme?: Theme | null): string => (field ? `${token}.${field}` : theme ? `${token}:${theme}` : token);

/**
 * What the other parts a token changes are counted by: a colour or a shadow by its token and theme,
 * as each board draws it (`well:dark`); any other value by its token alone, `space-lg`.
 */
export const movedKey = (token: string, theme?: Theme | null): string => (isThemedEditable(token) ? editKey(token, undefined, theme) : token);

/** A number as a control and the panel write it: no float noise, `0.45` not `0.45000000000000007`. */
export const shownNumber = (value: number): string => String(Number(value.toFixed(4)));

/** A changed value: the token, its type field, its theme where it is bound to one, and what it is now: a number, or a theme-bound value's source text. */
export type Change = { token: string; field?: TypeField; theme?: Theme | null; to: number | string };

/**
 * The custom properties the changes set on a surface's host, by name with its `--`: a scale's step
 * in its unit, `--space-lg: 12px`; a type role as the `font` shorthand the surface declares, its
 * changed numbers in it and the rest as `tokens.ts` has them; a colour or a shadow, on the board of
 * its own theme alone, as its step draws it. A change to a token Tweak mode doesn't know sets nothing.
 */
export function hostValues(changes: readonly Change[], theme: Theme): Record<string, string> {
  const values: Record<string, string> = {};
  const roles = new Map<string, TypeStyle>();
  for (const { token, field, theme: bound, to } of changes) {
    if (bound) {
      const edit = bound === theme ? themedOf(token, theme) : undefined;
      const step = edit && typeof to === "string" ? stepOf(edit, to) : undefined;
      if (step) values[`--${token}`] = step.value;
      continue;
    }
    if (typeof to !== "number") continue;
    const role = roleOf(token);
    if (role && field) {
      roles.set(token, { ...(roles.get(token) ?? role), [field]: to });
      continue;
    }
    const known = editableOf(token, "");
    if (known) values[`--${token}`] = `${shownNumber(to)}${known.unit}`;
  }
  for (const [token, style] of roles) values[`--${token}`] = font(style);
  return values;
}
