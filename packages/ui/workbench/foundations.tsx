// The workbench's Foundations pages: `@loupe/ui`'s tokens, drawn live from `tokens.ts` as the
// shell's store holds it, so a new token or a Save's write shows with no list to keep. Each
// token's description is its doc comment there (`foundations.test.tsx` fails when one has
// none), and who reads it is read from the package's own source. Colour roles are
// grouped as Loupe's DESIGN.md groups them in "Colors"; a role no group names lands in Other.

import type { ComponentType } from "react";
import { kebab, tokenDocs } from "./shell/foundations/docs.js";
import { Sheet } from "./shell/foundations/sheet.js";
import { ColorSample, Curve, Motion, ShadowSample, type TokenInfo, type TokenRow, TokenTable, Value } from "./shell/foundations/table.js";
import { tokenUsage } from "./shell/foundations/usage.js";
import { UI_TOKENS, valueSource } from "./shell/inspect/copy/tokens-source.js";
import { fileText, tokenValues, useRevision } from "./shell/inspect/store.js";
import type { Page } from "./shell/index.js";

/** The package's own source, where a token is read: its `.css` and `.ts`, but its tests and `tokens.ts`. */
const SOURCES = import.meta.glob<string>(["../src/**/*.{css,ts,tsx}", "!../src/**/*.{test,fixture}.*", "!../src/tokens.ts"], { query: "?raw", import: "default", eager: true });

/** `../src/alert-dialog/alert-dialog.css` → `AlertDialog`: the folder's primitive (or the surface), or a shared module's file name. */
function ownerOf(path: string): string {
  const [first = ""] = path.slice("../src/".length).split("/");
  return first.includes(".") ? first : first.replace(/(^|-)(\w)/g, (_, _dash: string, letter: string) => letter.toUpperCase());
}

/** Every token of a family by its name, with its value as one string, to tell which are the same. */
type Family = ReadonlyMap<string, string>;

/** The tokens as the store has them now. `revision` is what a refresh counts, so this is read again after one. */
function read(_revision: number) {
  const values = tokenValues();
  const source = fileText(UI_TOKENS) ?? "";
  const docs = tokenDocs(source);
  const usage = tokenUsage(Object.entries(SOURCES).map(([path, text]) => ({ owner: ownerOf(path), text: fileText(`packages/ui/${path.slice("../".length)}`) ?? text })));
  const info = (name: string, family: Family): TokenInfo => ({
    name,
    description: docs.get(name) ?? "",
    usedBy: usage.get(name) ?? [],
    sameAs: [...family].filter(([other, value]) => other !== name && value === family.get(name)).map(([other]) => other),
  });
  return { values, info, files: { [UI_TOKENS]: source } };
}

function useTokens() {
  const revision = useRevision();
  return read(revision);
}

/** A ramp step as the file writes it, in words: `grey[14]` is `grey 14`, `alpha(pine[24], 0.08)` is `pine 24 at 8%`. */
export function stepWords(source: string | null): string {
  const [, ramp, step] = /^(\w+)\[(\d+)\]$/.exec(source ?? "") ?? [];
  if (ramp) return `${ramp} ${step}`;
  const [, under, at, opacity] = /^alpha\((\w+)\[(\d+)\], ([\d.]+)\)$/.exec(source ?? "") ?? [];
  return under ? `${under} ${at} at ${Math.round(Number(opacity) * 100)}%` : "";
}

/** DESIGN.md's "Colors", its headings and its order. */
const COLOR_GROUPS: readonly (readonly [title: string, roles: readonly string[]])[] = [
  ["Surfaces", ["ground", "card", "tile", "raised", "sunk", "hover", "nest", "well", "field", "kbd", "mixed", "mixed-edge", "track", "sketch", "unlit", "thumb"]],
  ["Text", ["ink", "ink-soft", "muted", "faint"]],
  ["Icons and small marks", ["icon", "icon-faint", "tool", "default"]],
  ["Lines and edges", ["rule", "hairline", "edge", "stroke", "tree", "grid"]],
  ["Selection and focus", ["select", "select-text", "select-wash", "select-edge", "focus", "focus-wash"]],
  ["Ink fills", ["chosen", "on-chosen", "on-chosen-muted", "primary", "on-primary", "on-primary-rule", "on-primary-wash", "inverse", "on-inverse", "on-inverse-muted", "logo", "on-logo", "handle", "on-handle", "handle-hover"]],
  ["Changed and status", ["changed", "changed-text", "changed-wash", "changed-wash-strong", "error", "error-wash", "ok", "on-ok", "ok-text", "ok-wash", "idle"]],
];

/** Roles with a value in each theme, as a family: the same only where both are. */
function themedFamily({ light, dark }: Record<"light" | "dark", object>): Family {
  return new Map(Object.entries(light).map(([role, value]) => [role, `${value} ${(dark as Record<string, string>)[role]}`]));
}

function Colors({ roles }: { roles: readonly string[] }) {
  const { values, info, files } = useTokens();
  const family = themedFamily(values.COLOR);
  const rows = roles
    .filter((role) => family.has(role))
    .map((role): TokenRow => ({
      token: info(role, family),
      cells: (["light", "dark"] as const).map((theme) => {
        const of = values.COLOR[theme] as Record<string, string>;
        return <ColorSample key={theme} value={of[role] as string} step={stepWords(valueSource(files, role, theme))} under={of.card as string} ring={of["mixed-edge"] as string} />;
      }),
    }));
  return <TokenTable columns={["Light", "Dark"]} rows={rows} />;
}

function Lifts() {
  const { values, info } = useTokens();
  const family = themedFamily(values.SHADOW);
  const rows = [...family.keys()].map((role): TokenRow => ({
    token: info(role, family),
    cells: (["light", "dark"] as const).map((theme) => (
      <ShadowSample key={theme} value={(values.SHADOW[theme] as Record<string, string>)[role] as string} ground={values.COLOR[theme].ground} card={values.COLOR[theme].card} />
    )),
  }));
  return <TokenTable columns={["Light", "Dark"]} rows={rows} />;
}

/** Each scale: its values as the store has them, their unit, and what a row draws of a step from its custom property. */
const SCALES = {
  space: { object: "SPACE", unit: "px", sample: (name: string) => <span className="wb-tok-space" style={{ width: `var(--${name})` }} /> },
  radius: { object: "RADIUS", unit: "px", sample: (name: string) => <span className="wb-tok-box" style={{ borderRadius: `var(--${name})` }} /> },
  height: { object: "HEIGHT", unit: "px", sample: (name: string) => <span className="wb-tok-box" style={{ height: `var(--${name})` }} /> },
  opacity: { object: "OPACITY", unit: "", sample: (name: string) => <span className="wb-tok-opacity" style={{ opacity: `var(--${name})` }} /> },
} as const;

function Scale({ prefix }: { prefix: keyof typeof SCALES }) {
  const { values, info } = useTokens();
  const { object, unit, sample } = SCALES[prefix];
  const family: Family = new Map(Object.entries(values[object]).map(([step, value]) => [`${prefix}-${step}`, `${value}${unit}`]));
  const rows = [...family].map(([name, value]): TokenRow => ({ token: info(name, family), cells: [<Value key="value">{value}</Value>, sample(name)] }));
  return <TokenTable columns={["Value", "Preview"]} rows={rows} />;
}

/** What a type step's sample says: words for the sans, code for the mono. */
const SAMPLES = { sans: "Copy Proposal with 6 changes", mono: 'variant="ghost" size="md" ×4' };

function TypeScale() {
  const { values, info } = useTokens();
  const steps = Object.entries(values.TYPE).map(([role, style]) => ({ name: `font-${kebab(role)}`, style }));
  const family: Family = new Map(steps.map(({ name, style }) => [name, values.font(style)]));
  const rows = steps.map(({ name, style }): TokenRow => ({
    token: info(name, family),
    cells: [
      <div key="sample">
        <p className="wb-tok-type" style={{ font: `var(--${name})` }}>
          {SAMPLES[style.family]}
        </p>
        <Value>
          {style.family} {style.weight}, {style.size}px on {style.lineHeight}px
        </Value>
      </div>,
    ],
  }));
  return <TokenTable columns={["Sample"]} rows={rows} />;
}

function Durations() {
  const { values, info } = useTokens();
  const family: Family = new Map(Object.entries(values.DURATION).map(([step, value]) => [`duration-${step}`, `${value}ms`]));
  const rows = [...family].map(([name, value]): TokenRow => ({
    token: info(name, family),
    cells: [<Value key="value">{value}</Value>, <Motion key="motion" name={name} duration={`var(--${name})`} easing="var(--ease-out)" />],
  }));
  return <TokenTable columns={["Value", "Motion"]} rows={rows} />;
}

/** How long an easing's dot takes: long enough to see the curve's shape, the same for each. */
const EASING_RUN = "800ms";

function Easings() {
  const { values, info } = useTokens();
  const family: Family = new Map(Object.entries(values.EASE).map(([step, value]) => [`ease-${step}`, value]));
  const rows = [...family].map(([name, value]): TokenRow => ({
    token: info(name, family),
    cells: [
      <div key="curve" className="wb-tok-color">
        <Curve easing={value} />
        <Value>{value}</Value>
      </div>,
      <Motion key="motion" name={name} duration={EASING_RUN} easing={`var(--${name})`} />,
    ],
  }));
  return <TokenTable columns={["Curve", "Motion"]} rows={rows} />;
}

/** Roles no group above names, so a new one is never left off the page. */
const ungrouped = Object.keys(tokenValues().COLOR.light).filter((role) => !COLOR_GROUPS.some(([, roles]) => roles.includes(role)));

/** One page: each section in a surface of its own. */
const page = (id: string, name: string, lead: string, sections: readonly { title: string; Table: ComponentType }[]): Page => ({
  id,
  name,
  group: "Foundations",
  doc: `# ${name}\n\n${lead}`,
  path: UI_TOKENS,
  sections: sections.map(({ title, Table }) => ({
    title,
    Content: ({ settings }) => (
      <Sheet settings={settings}>
        <Table />
      </Sheet>
    ),
  })),
});

/** In the order the nav lists them. */
export const FOUNDATIONS: Page[] = [
  page(
    "colour",
    "Colour",
    "Every colour role, light beside dark, each with the ramp step it takes. Press a name to copy its `var()`.",
    [...COLOR_GROUPS, ...(ungrouped.length > 0 ? [["Other", ungrouped] as const] : [])].map(([title, roles]) => ({ title, Table: () => <Colors roles={roles} /> })),
  ),
  page("typography", "Typography", "The type scale: each step is one `font` shorthand, and follows the reader's default text size.", [{ title: "Type scale", Table: TypeScale }]),
  page("shape", "Shape", "Space, corners, control heights, lifts and fades, each drawn at its real value.", [
    { title: "Space", Table: () => <Scale prefix="space" /> },
    { title: "Radius", Table: () => <Scale prefix="radius" /> },
    { title: "Height", Table: () => <Scale prefix="height" /> },
    { title: "Shadow", Table: Lifts },
    { title: "Opacity", Table: () => <Scale prefix="opacity" /> },
  ]),
  page("motion", "Motion", "How long things take and how they move. Play runs a dot across its track; under reduced motion it fades from one end to the other.", [
    { title: "Duration", Table: Durations },
    { title: "Easing", Table: Easings },
  ]),
];
