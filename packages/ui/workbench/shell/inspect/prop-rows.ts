// The rows of the Part panel's Props section (the workbench-props spec, its decisions 2 and 5): a
// component's props as its package's props file says them (`pnpm props`, Loupe's generator, read
// as data through `sources.ts`), with the values it was drawn with.
//
// A prop's value is the one it was given, read from React (`liveComponent`). One it wasn't given
// is its default: the one the generator read, first; else the one the component drew, read from
// its state attribute on the element it draws (`data-<the prop in kebab-case>`, or the exception
// `STATE_ATTRIBUTES` declares); else none known, and the row says "default". A value given is
// marked where the default is known and isn't it.
//
// The props the generator can change come first; the rest, inspect only, each with its reason,
// after them, with what the component was given that its type doesn't declare (an attribute it
// passes on). Without a props file, the props it was given alone: words, numbers, on and off.

import type { ComponentMeta, PropDefault, PropMeta } from "../../props-file.js";
import { type Value, valueWords } from "../doc.js";
import { kebab, NOT_SHOWN, nameOf, type Rendered } from "./parts.js";

/**
 * A prop whose state attribute isn't its name in kebab-case, by component and prop: declared here,
 * in the workbench, never in `src`. `inverted`: the attribute is on where the prop is off.
 */
const STATE_ATTRIBUTES: Readonly<Record<string, Readonly<Record<string, { attribute: string; inverted?: true }>>>> = {
  Chip: { isDefault: { attribute: "data-default" } },
  Toggle: { marksPressed: { attribute: "data-unmarked", inverted: true } },
};

/** Where a prop's value comes from: it was given (`passed`), it is the component's own (`default`), or it isn't known (`unknown`). */
export type ValueOrigin = "passed" | "default" | "unknown";

/** One prop, as its row says it. */
export type PropRow = {
  name: string;
  /** Its value in words: `md`, `true`, `"Save"`. None where it isn't known, or an inspect-only prop wasn't given. */
  value?: string;
  origin: ValueOrigin;
  /** Given a value that isn't its default, where the default is known: marked. */
  changed: boolean;
  /** Every value it can take, as the generator read them: `md`, `lg`. */
  options?: readonly Value[];
  /** Why it is inspect only: the generator's reason (`FUNCTION`), or `PASSED ON` for one its type doesn't declare. */
  reason?: string;
  /** Its value itself, where it is one JSX writes plainly (a word, a number, on or off) or the default known: what Tweak mode changes it from. */
  raw?: Value;
  /** How the generator says it can change: one of its options, or any words. Only on a prop that can change. */
  edit?: "options" | "text";
  /** Given what JSX can't write as one value (an element, a handler, an object): its words alone. */
  opaque?: true;
};

/** What a part's component's props are: the ones that can change, and the rest, inspect only. */
export type PropRows = { editable: PropRow[]; inspectOnly: PropRow[] };

/** What the section says of each reason, as the Toolbar's Inspector does. */
export const REASON_WORDS: Readonly<Record<string, string>> = {
  FUNCTION: "A function, such as an event handler: there is no value to try.",
  CONTENT: "Elements, or nothing, between the tags.",
  "OPEN TEXT": "Any text fits here, so there is no set of options to choose from.",
  OBJECT: "An object or a list: no single value to choose.",
  STRUCTURAL: "It changes which element renders, not how it looks.",
  "LINKED PROPS": "It only works together with another prop.",
  UNVERIFIED: "Its options couldn’t be confirmed from the code.",
  "PASSED ON": "Not one of the props its type declares: it passes it on to what it draws.",
};

/** Never a row: React's own. */
const REACTS = new Set(["key", "ref"]);

/** A value in words: a word, number or on and off as the Playground says it, `null`, a handler, an element. */
function words(value: unknown, options: readonly Value[]): string {
  if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") return valueWords(value, options);
  if (value === null) return "null";
  if (typeof value === "function") return "function";
  if (Array.isArray(value)) return value.length === 0 ? "[]" : "elements";
  if (typeof value === "object" && "$$typeof" in value) {
    const type = (value as { type?: unknown }).type;
    const name = typeof type === "string" ? type : nameOf(type);
    return name ? `<${name} />` : "an element";
  }
  return "{…}";
}

/** The default the generator read, where it read one plainly: not one written as an expression. */
function knownDefault(given: PropDefault | undefined): { value: Value | null } | undefined {
  if (!given || (given.source !== "destructure" && given.source !== "defaultVariants") || given.expression !== undefined) return undefined;
  return { value: given.value };
}

/** A value JSX writes plainly: a word, a number, on or off. */
/** A value a prop field can hold and a JSX line can write: words, a number, on or off. */
export const isPlain = (value: unknown): value is Value => typeof value === "string" || typeof value === "number" || typeof value === "boolean";

const optionsOf = (meta: PropMeta): readonly Value[] | undefined => (meta.editable && meta.kind === "options" ? meta.options : undefined);
const isSwitch = (options: readonly Value[] | undefined) => options !== undefined && options.length > 0 && options.every((option) => typeof option === "boolean");

/** The attribute a component's prop is drawn by. */
const attributeOf = (component: string, prop: string) => STATE_ATTRIBUTES[component]?.[prop] ?? { attribute: `data-${kebab(prop)}` };

/** The value a prop's state attribute, `raw`, says: on and off for a switch, a number among numbers, else its words. */
function fromAttribute(raw: string, options: readonly Value[] | undefined, inverted: boolean): Value {
  if (isSwitch(options) || inverted) {
    const on = raw !== "false";
    return inverted ? !on : on;
  }
  return options?.some((option) => typeof option === "number") && raw !== "" && !Number.isNaN(Number(raw)) ? Number(raw) : raw;
}

/**
 * The rows of a part's component, `rendered` as React drew it, on `element`, its box: from its
 * props file's entry (`meta`), where there is one; else the props it was given alone.
 */
export function propRows(meta: ComponentMeta | undefined, rendered: Rendered | undefined, element: Element): PropRows {
  const given = rendered?.props ?? {};
  const isGiven = (prop: string) => Object.hasOwn(given, prop) && given[prop] !== undefined;
  if (!meta) {
    const editable = Object.entries(given)
      .filter((entry): entry is [string, Value] => !REACTS.has(entry[0]) && !NOT_SHOWN.has(entry[0]) && ["string", "number", "boolean"].includes(typeof entry[1]))
      .map(([name, value]) => ({ name, value: String(value), origin: "passed" as const, changed: false, raw: value }));
    return { editable, inspectOnly: [] };
  }
  const component = rendered?.name ?? "";
  const editable: PropRow[] = [];
  const inspectOnly: PropRow[] = [];
  for (const [name, prop] of Object.entries(meta.props)) {
    const options = optionsOf(prop);
    const fallback = knownDefault(prop.default);
    let row: PropRow;
    if (isGiven(name)) {
      const value = given[name];
      row = { name, value: words(value, options ?? []), origin: "passed", changed: fallback !== undefined && fallback.value !== value, options, ...(isPlain(value) ? { raw: value } : { opaque: true as const }) };
    } else if (!prop.editable) {
      row = { name, origin: fallback ? "default" : "unknown", value: fallback ? words(fallback.value, []) : undefined, changed: false };
    } else if (fallback) {
      row = { name, value: words(fallback.value, options ?? []), origin: "default", changed: false, options, ...(isPlain(fallback.value) ? { raw: fallback.value } : {}) };
    } else {
      const { attribute, inverted = false } = attributeOf(component, name);
      const raw = element.getAttribute(attribute);
      const drawn = raw === null ? undefined : fromAttribute(raw, options, inverted);
      row = drawn === undefined ? { name, origin: "unknown", changed: false, options } : { name, value: words(drawn, options ?? []), origin: "default", changed: false, options, raw: drawn };
    }
    if (prop.editable) editable.push({ ...row, edit: prop.kind });
    else inspectOnly.push({ ...row, reason: prop.reason });
  }
  for (const [name, value] of Object.entries(given)) {
    if (REACTS.has(name) || Object.hasOwn(meta.props, name) || value === undefined) continue;
    inspectOnly.push({ name, value: words(value, []), origin: "passed", changed: false, reason: "PASSED ON" });
  }
  return { editable, inspectOnly };
}
