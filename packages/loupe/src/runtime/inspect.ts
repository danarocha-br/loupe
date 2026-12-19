// What the Toolbar's inspector shows for one Instance:
// every prop the component declares plus any other the call site writes, each an
// Editable prop or inspect-only with a reason, and Coverage as the two counts.
// Pure: the rules live here so the Toolbar only draws them.

import { type CallSiteHint, parseHint } from "../call-site.js";
import type { DefaultValue, InspectReason, OptionValue, PropMeta } from "../meta/types.js";
import type { CallSiteWrites, WrittenAs } from "../writes.js";
import type { Authorship } from "./authored.js";
import type { Props, Source } from "./store.js";

/**
 * Why a row has no control. The metadata's reasons, plus the call site's own for
 * label text (`FROM CODE`, `MIXED`), `OVERRIDES OFF` while the React self-check fails,
 * and, for a prop the metadata calls Editable, `NO ADAPTER` or `ON THE SERVER` on an
 * Instance no Override can reach.
 */
export type RowReason = InspectReason | "FROM CODE" | "MIXED" | "OVERRIDES OFF" | "NO ADAPTER" | "ON THE SERVER";

export type PropRow = {
  name: string;
  /** What the row is called: `Text` for label text, otherwise the prop's name. */
  label: string;
  /** Label text: `children` the component accepts as a string. Never page scope. */
  text?: true;
  /** Whether the call site writes it. Unset rows show `not set`, or their default. */
  set: boolean;
  /** The Current value; meaningful only when `set`. */
  value: unknown;
  /** The default the metadata knows, set or not; an unset row shows it as its value. `unknown`: a library's runtime default. */
  default?: DefaultValue;
  editable: boolean;
  /** Why an inspect-only row is; absent on a server-rendered Instance with no metadata, whose note says why. */
  reason?: RowReason;
  /** The closed set an Editable prop picks from. */
  options?: readonly OptionValue[];
  /** A State prop (`X` with `onXChange`): Instance scope only. */
  state?: true;
  /** How the call site writes it, when its record says. */
  writtenAs?: WrittenAs;
  expression?: string;
  /** Where the rendered value comes from: the app, or an Override's scope. */
  source?: Source;
};

export type Inspection = {
  id: string;
  component: string;
  /** Call-site id. */
  anchor: string;
  rendered: "client" | "server";
  /** Parsed from the hint; null when the loader wrote none. */
  callSite: CallSiteHint | null;
  /** Editable rows first, then inspect-only ones. */
  rows: PropRow[];
  /** "N editable props · M inspect only". */
  coverage: { editable: number; inspectOnly: number };
  /** What a library set on the Instance: never a row, never in Coverage. */
  injected: Props;
  authorship: Authorship | "server";
  /** Which card-level note applies, when the whole Instance is inspect-only or its rows need a caveat. The Toolbar words it. */
  note: NoteKind | null;
};

/**
 * Why an Instance gets a card-level note. The runtime only says which
 * one applies; the Toolbar owns the title and the sentence.
 *
 * - `server`: rendered on the server, so it can't be previewed.
 * - `overrides-off`: the React self-check failed, so everything is inspect-only.
 * - `unadapted`: no Adapter renders it, so no Override reaches it.
 * - `spreads`: its call site spreads props, so library props can't be told from the app's.
 * - `no-meta`: its Adapter was made by hand without prop metadata, so no prop can be shown Editable.
 */
export type NoteKind = "server" | "overrides-off" | "unadapted" | "spreads" | "no-meta";

export type InspectInput = {
  id: string;
  component: string;
  anchor: string;
  hint: string | null;
  rendered: "client" | "server";
  /** False for a client Instance found by the fiber walk: no Adapter, so no Overrides. */
  adapted?: boolean;
  /** The app's own props, live. */
  current: Props;
  injected: Props;
  authorship: Authorship | "server";
  writes: CallSiteWrites | null;
  meta: Readonly<Record<string, PropMeta>> | null;
  stateProps: readonly string[];
  /** False while the React self-check fails: everything is inspect-only. The reason is `Status.reason` (`__loupe.status`). */
  overridesOn: boolean;
  sources?: Record<string, Source>;
};

/**
 * The reason for a prop the component doesn't declare, from what the call site
 * passes. An `onX` handler is a function even while the app passes `undefined`.
 */
export function reasonOfValue(value: unknown, name = ""): InspectReason {
  if (typeof value === "function" || (value === undefined && /^on[A-Z]/.test(name))) return "FUNCTION";
  if (isElementLike(value)) return "CONTENT";
  if (typeof value === "string") return "OPEN TEXT";
  if (typeof value === "object" && value !== null) return "OBJECT";
  return "UNVERIFIED";
}

function isElementLike(value: unknown): boolean {
  if (Array.isArray(value)) return value.some(isElementLike);
  return typeof value === "object" && value !== null && "$$typeof" in value;
}

/** Label text's row, judged by how this call site writes it. */
function childrenRow(meta: PropMeta, writes: CallSiteWrites | null): Pick<PropRow, "editable" | "reason"> {
  if (!meta.editable) return { editable: false, reason: meta.reason };
  if (meta.kind !== "text") return { editable: true };
  switch (writes?.children) {
    case "text":
      return { editable: true };
    case "from-code":
      return { editable: false, reason: "FROM CODE" };
    case "mixed":
      return { editable: false, reason: "MIXED" };
    case "elements":
      return { editable: false, reason: "CONTENT" };
    case "none":
      // Nothing written between the tags: no text to change at this call site.
      return { editable: false, reason: "CONTENT" };
    default:
      // A spread or unrecorded call site: its text can't be told from code.
      return { editable: false, reason: "UNVERIFIED" };
  }
}

/** What an unset prop shows, where the metadata knows its default for sure; undefined otherwise: we never guess. */
export function knownDefault(known: DefaultValue | undefined): unknown {
  return known && (known.source === "destructure" || known.source === "defaultVariants") ? (known.value ?? undefined) : undefined;
}

export function inspect(input: InspectInput): Inspection {
  const { current, meta, writes } = input;
  const written = new Map((writes?.attributes ?? []).map((attribute) => [attribute.name, attribute]));
  const names = [...Object.keys(meta ?? {})];
  for (const name of Object.keys(current)) if (!names.includes(name)) names.push(name);

  const server = input.rendered === "server";
  const rows: PropRow[] = names.map((name) => {
    const declared = meta?.[name];
    const set = name in current;
    const text = name === "children" && declared?.editable === true && declared.kind === "text";
    const row: PropRow = { name, label: text ? "Text" : name, set, value: current[name], editable: false };
    if (text) row.text = true;
    // Kept on a set row too: the options table marks the design system's default whatever the call site writes.
    if (declared?.default) row.default = declared.default;
    if (declared?.state || input.stateProps.includes(name)) row.state = true;
    const write = written.get(name);
    if (write) {
      row.writtenAs = write.writtenAs;
      if (write.expression !== undefined) row.expression = write.expression;
    }
    const source = input.sources?.[name];
    if (source) row.source = source;

    let judged: Pick<PropRow, "editable" | "reason">;
    // With no metadata, a value's type proves nothing (a "ghost" may be one of a closed set).
    if (declared === undefined) {
      judged = { editable: false, reason: meta === null ? "UNVERIFIED" : reasonOfValue(current[name], name) };
    }
    else if (name === "children") judged = childrenRow(declared, writes);
    else judged = declared.editable ? { editable: true } : { editable: false, reason: declared.reason };

    if (judged.editable && declared?.editable && declared.kind === "options") row.options = declared.options;
    // With no metadata, a server-rendered Instance gets one card-level line instead of a reason per row.
    if (server && meta === null) judged = { editable: false };
    // Only an Adapter's browser-rendered Instance takes Overrides: metadata alone makes nothing Editable.
    else if (judged.editable && server) judged = { editable: false, reason: "ON THE SERVER" };
    else if (judged.editable && input.adapted === false) judged = { editable: false, reason: "NO ADAPTER" };
    // And only while Overrides are on.
    else if (judged.editable && !input.overridesOn) judged = { editable: false, reason: "OVERRIDES OFF" };
    row.editable = judged.editable;
    if (judged.reason) row.reason = judged.reason;
    return row;
  });

  // Controls first; each half keeps declaration order.
  const ordered = [...rows.filter((row) => row.editable), ...rows.filter((row) => !row.editable)];
  const editable = ordered.filter((row) => row.editable).length;

  let note: NoteKind | null = null;
  if (server) note = "server";
  else if (!input.overridesOn) note = "overrides-off";
  else if (input.adapted === false) note = "unadapted";
  else if (input.authorship === "spreads") note = "spreads";
  else if (meta === null) note = "no-meta";

  return {
    id: input.id,
    component: input.component,
    anchor: input.anchor,
    rendered: input.rendered,
    callSite: parseHint(input.hint),
    rows: ordered,
    coverage: { editable, inspectOnly: ordered.length - editable },
    injected: input.injected,
    authorship: input.authorship,
    note,
  };
}
