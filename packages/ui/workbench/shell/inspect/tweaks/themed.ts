// The theme-bound token values Tweak mode edits (the inspect plan's tickets 10, point 3, 11, points 3
// and 5, and 12's T2): a colour role or a shadow, in one theme at a time, so each board draws its own.
// None is typed: a colour is chosen among its ramp's steps (`well: grey[20]` among grey's), at the
// alpha it is written at; a shadow among its theme's lifts, or none. A value is what its theme's
// block of `COLOR` or `SHADOW` writes, its source text, read from `tokens.ts` itself, so what is
// copied is that text with one step changed (`well: grey[24],`); what the board draws is the value
// that text makes, from the module. Both are the shell store's (`../store.ts`), as they are now,
// and change together: a Save's write is read here without a reload.
//
// Never shipped, nothing from Loupe.

import type { Theme } from "../../../../src/surface/index.js";
import type { RAMPS } from "../../../../src/tokens.js";
import type { Files } from "../copy/record.js";
import { UI_TOKENS, valueSource } from "../copy/tokens-source.js";
import { fileText, revision, tokenValues } from "../store.js";

/** `tokens.ts` as written now, for the source text of its values. */
const filesNow = (): Files => ({ [UI_TOKENS]: fileText(UI_TOKENS) ?? "" });

/** One value a theme-bound token can be set to. */
export type Step = {
  /** As its theme's block would write it: `grey[24]`, `alpha(grey[84], 0.07)`, a lift's template literal. */
  source: string;
  /** What it draws, as the host's custom property: `#202020`, a `box-shadow`. */
  value: string;
  /** Its name, as its swatch is named: `grey[24]`, `lift-popover`, `none`. */
  name: string;
};

/** A theme-bound token value the reader can change: in one theme, among its steps. */
export type ThemedEditable = {
  token: string;
  theme: Theme;
  /** A colour among its ramp's steps, or a shadow among its theme's lifts. */
  kind: "colour" | "shadow";
  /** Its source text as `tokens.ts` writes it. */
  from: string;
  /** What its control is named: `well, dark`. */
  label: string;
  steps: readonly Step[];
};

type Ramp = keyof typeof RAMPS;

/** A ramp step at an alpha, as `tokens.ts`'s own `alpha()` writes it. */
const alpha = (step: string, opacity: number) => `${step}${Math.round(opacity * 255).toString(16).padStart(2, "0").toUpperCase()}`;

const isRamp = (name: string): name is Ramp => Object.hasOwn(tokenValues().RAMPS, name);

/** A colour's source text read as its ramp, step and alpha: `grey[20]`, `alpha(grey[100], 0.07)`; else undefined. */
function rampOf(source: string): { ramp: Ramp; step: string; opacity?: string } | undefined {
  const plain = /^(\w+)\[(\d+)\]$/.exec(source);
  const faded = /^alpha\((\w+)\[(\d+)\],\s*(\d*\.?\d+)\)$/.exec(source);
  const [, ramp = "", step = "", opacity] = plain ?? faded ?? [];
  if (!isRamp(ramp) || !Object.hasOwn(tokenValues().RAMPS[ramp], step)) return undefined;
  return { ramp, step, opacity };
}

/** A ramp's steps as a colour at `opacity` writes and draws them, lightest first. */
function rampSteps(ramp: Ramp, opacity: string | undefined): Step[] {
  const steps = Object.entries(tokenValues().RAMPS[ramp] as Readonly<Record<string, string>>).sort(([a], [b]) => Number(b) - Number(a));
  return steps.map(([step, hex]) => {
    const name = `${ramp}[${step}]`;
    return opacity === undefined ? { source: name, value: hex, name } : { source: `alpha(${name}, ${opacity})`, value: alpha(hex, Number(opacity)), name };
  });
}

/** A theme's lifts, each once by what it draws, then none: a shadow's scale. */
function shadowSteps(theme: Theme, files: Files): Step[] | undefined {
  const steps: Step[] = [];
  for (const [name, value] of Object.entries(tokenValues().SHADOW[theme])) {
    if (steps.some((step) => step.value === value)) continue;
    const source = valueSource(files, name, theme);
    if (source === null) return undefined;
    steps.push({ source, value, name: value === "none" ? "none" : name });
  }
  if (!steps.some((step) => step.value === "none")) steps.push({ source: '"none"', value: "none", name: "none" });
  return steps;
}

/** What `themedOf` read, at the store's revision it read it at: a refresh empties it, so a value and its text are never one old and one new. */
const cache = new Map<string, ThemedEditable | null>();
let cachedAt = revision();

/**
 * The theme-bound value a token edits in `theme`, or undefined where Tweak mode doesn't edit it: a
 * token that isn't a colour role or a shadow, a colour written as no ramp step (`transparent`), or a
 * value whose text the module doesn't draw (the file and the module apart).
 */
export function themedOf(token: string, theme: Theme): ThemedEditable | undefined {
  if (cachedAt !== revision()) {
    cache.clear();
    cachedAt = revision();
  }
  const key = `${token}:${theme}`;
  if (!cache.has(key)) cache.set(key, read(token, theme));
  return cache.get(key) ?? undefined;
}

function read(token: string, theme: Theme): ThemedEditable | null {
  const label = `${token}, ${theme}`;
  const { COLOR, SHADOW } = tokenValues();
  const files = filesNow();
  const colours = COLOR[theme] as Readonly<Record<string, string>>;
  const shadows = SHADOW[theme] as Readonly<Record<string, string>>;
  if (Object.hasOwn(colours, token)) {
    const from = valueSource(files, token, theme);
    const ramp = from === null ? undefined : rampOf(from);
    if (from === null || !ramp) return null;
    const steps = rampSteps(ramp.ramp, ramp.opacity);
    // The text read must be the value the module draws.
    if (steps.find((step) => step.source === from)?.value !== colours[token]) return null;
    return { token, theme, kind: "colour", from, label, steps };
  }
  if (Object.hasOwn(shadows, token)) {
    const from = valueSource(files, token, theme);
    const steps = shadowSteps(theme, files);
    if (from === null || !steps) return null;
    // Its own text is a step: a lift drawn like another is still its own.
    const own = steps.some((step) => step.source === from) ? steps : [...steps, { source: from, value: shadows[token] as string, name: token }];
    return { token, theme, kind: "shadow", from, label, steps: own };
  }
  return null;
}

/** The step a token's source text is, in `theme`. */
export const stepOf = (edit: ThemedEditable, source: string): Step | undefined => edit.steps.find((step) => step.source === source);

/** A theme-bound value in words, as the panel and the header say it: a colour by its source text, `grey[24]`; a shadow by its step's name, `lift-popover`. */
export const stepWords = (edit: ThemedEditable, source: string): string => (edit.kind === "shadow" ? (stepOf(edit, source)?.name ?? source) : source);

/** What a tweak to `step` records as its names: a shadow's, whose source text is no name to read; none for a colour, whose text is its name. */
export const namesOf = (edit: ThemedEditable, step: Step): { from: string; to: string } | undefined =>
  edit.kind === "shadow" ? { from: stepWords(edit, edit.from), to: step.name } : undefined;

/** Whether a token is theme-bound and edited in some theme. */
export const isThemedEditable = (token: string): boolean => themedOf(token, "light") !== undefined || themedOf(token, "dark") !== undefined;
