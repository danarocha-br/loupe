// The copy engine of Tweak mode (the inspect plan's ticket 11): from a frame's tweak records, the text a
// reader copies out. A copy writes no file, so each kind leaves in the form it lands in the code:
// - a token's value, a unified diff of the `tokens.ts` that defines it, built from the file's current
//   text, so `git apply` takes it: one hunk where the tokens sit apart, in the theme's block where the
//   token is theme-bound, a type role's size, line height and weight each on their own value;
// - a token swap, a diff of the part's `.css` at the line the explain layer found (`../explain`), or, where
//   the declaration isn't plainly there, a described line: never a guessed selector;
// - a prop, never saved, the JSX of the instance it changes, under the frame and page it came from: a
//   Playground's own component's as its code line (`codeLine`, `../../doc.tsx`), an example's instance's
//   as it was written with its props changed (`jsxLine`), `<Button look="primary" size="lg">`.
// A plain-words header comes first, one line for each tweak, and `git apply` skips text before the first
// `diff`, so the whole copy is one block. One tweak copies alone the same way, and "Copy as JSON" gives
// the records for an agent.
//
// A Save (`planSave`) reads the same plan: each file's line edits and its text after them, for the tweaks a
// Save writes, checked against the files first, so the page's preview and the dev server's write are one
// function's answer.
//
// Pure: it reads text it is handed (`Files`, the `.css` and `.ts` a Vite `?raw` glob serves, or the server
// reads off the disk, by repo-relative path) and writes text. No UI, never shipped, nothing from Loupe.
// Tweak mode's panel wires it up.

import { attribute, codeLine, type PlaygroundSpec, type Props, resolve, type Value } from "../../doc.js";
import { editSwap } from "./css-source.js";
import { applyEdits, lineDiff } from "./diff.js";
import { type Files, type PropTweak, type TokenSwapTweak, type TokenValueTweak, type TweakRecord, type TypeField, settle } from "./record.js";
import { isSavable } from "./savable.js";
import { editToken, isThemed, PATTERNS_TOKENS, placeToken, UI_TOKENS } from "./tokens-source.js";

export { type Files, type TweakRecord } from "./record.js";

/** What a copy reads besides the records. */
export type CopyContext = {
  /** The text of every file a tweak can land in: the two `tokens.ts` and the `.css` of the parts. A file it lacks is a tweak copied as a described line. */
  files: Files;
  /** The frame's Playground, for the props line: its spec, and the props it stood at before the tweaks, where they weren't its defaults. */
  playground?: { spec: PlaygroundSpec<Props>; base?: Partial<Props> };
  /** The frame, for the header's first line and above its props' JSX: `Button, Looks`. */
  title?: string;
  /** The frame's address, above its props' JSX: `button/looks`. */
  address?: string;
};

/**
 * An instance's JSX as it was written, its props changed (`changed` over `written`, in the order they
 * were written, a new one after them): its words between its tags where it has words, an open tag
 * where it has elements there, else closed. `<Button look="primary" size="lg">Save</Button>`.
 * Words that aren't JSX text are a JS string.
 */
export function jsxLine(component: string, written: Readonly<Record<string, Value>>, changed: Readonly<Record<string, Value>>, elements = false): string {
  const props: Record<string, Value> = { ...written, ...changed };
  const children = props.children;
  const open = [component, ...Object.entries(props).flatMap(([prop, value]) => (prop === "children" ? [] : [attribute(prop, value)]))].join(" ");
  if (typeof children === "string" || typeof children === "number") {
    const text = String(children);
    // Same rule as the code line's tweaked child (`doc.tsx`): `>` and `}` aren't JSX text, and a line break becomes a space.
    const body = /[<>{}\n\r\u2028\u2029]/.test(text) ? `{${JSON.stringify(text)}}` : text;
    return `<${open}>${body}</${component}>`;
  }
  return elements ? `<${open}>` : `<${open} />`;
}

/** A prop's value in a header's words: `md`, or `default` where the component's own isn't known. */
const propWords = (value: Value | null) => (value === null ? "default" : String(value));

/**
 * A Vite glob's files as `Files`: its keys are paths relative to the module that imported them, so each is
 * made repo-relative from where that module is (`from`, its folder). A key a glob wrote with a leading
 * slash is relative to Vite's project root instead, which `root` (repo-relative) names; a glob of the
 * other kind needs no `root`, and a key that needs one without it is an error, never a guessed path.
 * `repoFiles(import.meta.glob("../../../../src/**\/*.css", { query: "?raw", import: "default", eager: true }), "packages/ui/workbench/shell/inspect/copy")`.
 */
export function repoFiles(modules: Readonly<Record<string, string>>, from: string, root?: string): Files {
  const files: Record<string, string> = {};
  for (const [key, text] of Object.entries(modules)) {
    if (key.startsWith("/") && root === undefined) throw new Error(`repoFiles: "${key}" is relative to Vite's root, which needs a root`);
    const stack = (key.startsWith("/") ? root : from)?.split("/").filter(Boolean) ?? [];
    for (const part of key.split("/")) {
      if (part === "..") stack.pop();
      else if (part !== "." && part !== "") stack.push(part);
    }
    files[stack.join("/")] = text;
  }
  return files;
}

/** A type field in words, as a tweak's name and its control say it. */
export const FIELD_WORDS: Record<TypeField, string> = { size: "size", lineHeight: "line height", weight: "weight" };

/** A path as the described line and Save's popover write it: `patterns/src/scope-section/scope-section.css`. */
export const shown = (file: string) => file.replace(/^packages\//, "");

/** A count and its word: `1 tweak`, `2 tweaks`. */
export const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? "" : "s"}`;

/** A token tweak's name, with its type field: `space-lg`, `font-body line height`; a 409's `token` names it so. */
export function nameOf(record: TokenValueTweak): string {
  return record.field ? `${record.target} ${FIELD_WORDS[record.field]}` : record.target;
}

/** A swap's part and property, as a 409 names a swap whose rule moved: `Button's border-radius`. */
export const swapName = (record: TokenSwapTweak): string => `${record.target}'s ${record.property}`;

/**
 * One tweak in plain words: "space-lg 10 → 12 (also moves 4 parts)", "well, dark: grey[20] → grey[24]", a
 * shadow by its lifts' names: "lift-card, light: lift-card → lift-popover", a swap by its part and the rule
 * it writes, which a saved swap moves every part of: "Button: border-radius var(--radius-md) →
 * var(--radius-full) (also moves 4 parts)".
 */
export function headerLine(record: TweakRecord, context?: Pick<CopyContext, "playground">): string {
  const change = record.kind === "token-value" && record.names ? `${record.names.from} → ${record.names.to}` : `${record.from} → ${record.to}`;
  const also = record.kind !== "prop" && record.alsoMoves ? ` (also moves ${plural(record.alsoMoves, "part")})` : "";
  if (record.kind === "token-swap") return `${record.target}: ${record.property} ${change}${also}`;
  if (record.kind === "prop") return `${record.component ?? context?.playground?.spec.name ?? ""} ${record.target} ${propWords(record.from)} → ${propWords(record.to)}`.trim();
  const name = nameOf(record);
  return `${record.theme ? `${name}, ${record.theme}: ` : `${name} `}${change}${also}`;
}

/** A tweak the diffs can't carry, in a line: `ScopeMoveButton (patterns/src/scope-section/scope-section.css): padding-top var(--space-lg) → var(--space-xl)`. */
function described(record: TweakRecord): string {
  if (record.kind === "token-swap") return `${record.target}${record.file ? ` (${shown(record.file)})` : ""}: ${record.property} ${record.from} → ${record.to}`;
  if (record.kind === "prop") return attribute(record.target, record.to);
  return `${headerLine({ ...record, alsoMoves: undefined })} (not found in the tokens files)`;
}

/** What the records come to: the files' line edits and diffs, the tweaks the diffs can't carry, and the props line. */
type Plan = {
  /** Each file a tweak lands in, the tokens' first, with the lines it changes (1-based line → its new text). */
  edits: [file: string, lines: ReadonlyMap<number, string>][];
  diffs: string[];
  described: string[];
  /** The records `described` holds a line for, in its order. */
  unplaced: TweakRecord[];
  /** The props' JSX, each instance's on a line, under the frame they came from; none where no prop is tweaked. */
  props: string | null;
};

/**
 * Whether two prop tweaks are written on one line: the same instance's; and on a Playground's frame,
 * its component's, the props it presses and those Tweak mode changed on it, its code line.
 */
function oneLine(a: PropTweak, b: PropTweak, context: CopyContext): boolean {
  const own = (record: PropTweak) => record.instance === undefined || record.component === context.playground?.spec.name;
  return context.playground && own(a) ? own(b) : a.instance === b.instance;
}

/** The JSX lines of the props tweaked: a Playground's code line, its component's other props changed on it, then each instance's, in the order each was first changed. */
function propLines(props: readonly PropTweak[], context: CopyContext): { lines: string[]; unplaced: PropTweak[] } {
  const lines: string[] = [];
  const unplaced: PropTweak[] = [];
  const playground = context.playground;
  const pressed = props.filter((record) => record.instance === undefined);
  const known = playground ? pressed.filter((record) => playground.spec.controls.some((control) => control.prop === record.target)) : [];
  for (const record of pressed) if (!known.includes(record)) unplaced.push(record);
  // The Playground's component, changed in the Part panel too: one line, its code line with those props after the ones it presses.
  const onIt = playground ? props.filter((record) => record.instance !== undefined && record.component === playground.spec.name) : [];
  if (playground && known.length + onIt.length > 0) {
    const drawn = resolve(playground.spec, { ...playground.base, ...Object.fromEntries(known.map((record) => [record.target, record.to])) });
    lines.push(codeLine(playground.spec, drawn, Object.fromEntries(onIt.map((record) => [record.target, record.to]))));
  }
  const instances = new Map<string, PropTweak[]>();
  for (const record of props) if (record.instance !== undefined && !onIt.includes(record)) instances.set(record.instance, [...(instances.get(record.instance) ?? []), record]);
  for (const records of instances.values()) {
    const [first] = records as [PropTweak];
    if (!first.component || !first.written) {
      unplaced.push(...records);
      continue;
    }
    lines.push(jsxLine(first.component, first.written, Object.fromEntries(records.map((record) => [record.target, record.to])), first.elements === true));
  }
  return { lines, unplaced };
}

/** Where a copy's props came from, above their JSX: `Button, Looks (#button/looks):`. */
const whereLine = (context: CopyContext): string | undefined =>
  context.title ? `${context.title}${context.address ? ` (#${context.address})` : ""}:` : context.address ? `#${context.address}:` : undefined;

function plan(records: readonly TweakRecord[], context: CopyContext): Plan {
  const { files } = context;
  /** The lines each file has changed so far, by 1-based line: one tweak after another builds on the last. */
  const edits = new Map<string, Map<number, string>>();
  const editsOf = (file: string) => {
    let found = edits.get(file);
    if (!found) edits.set(file, (found = new Map()));
    return found;
  };
  const words: string[] = [];
  const unplaced: TweakRecord[] = [];
  const describe = (record: TweakRecord) => {
    words.push(described(record));
    unplaced.push(record);
  };
  const props: Extract<TweakRecord, { kind: "prop" }>[] = [];

  for (const record of records) {
    if (record.kind === "prop") {
      props.push(record);
    } else if (record.kind === "token-value") {
      const edit = editToken(files, record);
      const mine = edit && editsOf(edit.file);
      const after = edit && mine ? edit.rewrite(mine.get(edit.line) ?? edit.before) : null;
      if (edit && mine && after !== null) mine.set(edit.line, after);
      else describe(record);
    } else {
      const text = record.file === undefined ? undefined : files[record.file];
      let placed: ReadonlyMap<number, string> | null = null;
      if (record.file !== undefined && text !== undefined) {
        const mine = editsOf(record.file);
        const lines = text.split("\n").map((line, at) => mine.get(at + 1) ?? line);
        placed = editSwap(record, lines);
        if (placed) for (const [line, next] of placed) mine.set(line, next);
      }
      if (!placed) describe(record);
    }
  }

  // The tokens' files first, the system's before the Toolbar's; then the parts' in the order they were first changed.
  const order = [UI_TOKENS, PATTERNS_TOKENS];
  const names = [...edits.keys()].sort((a, b) => (order.includes(a) ? order.indexOf(a) : order.length) - (order.includes(b) ? order.indexOf(b) : order.length));
  const ordered = names.map((file): [string, ReadonlyMap<number, string>] => [file, edits.get(file) as Map<number, string>]);
  const diffs = ordered.flatMap(([file, lines]) => lineDiff(file, files[file] as string, lines) || []);

  let line: string | null = null;
  if (props.length > 0) {
    const made = propLines(props, context);
    for (const record of made.unplaced) describe(record);
    const where = whereLine(context);
    if (made.lines.length > 0) line = [...(where ? [where] : []), ...made.lines].join("\n");
  }
  return { edits: ordered, diffs, described: words, unplaced, props: line };
}

/** The records as copied: a theme only where the token has one (a space tweaked "in dark" is one value, in no theme), and each tweak once. */
const settledOf = (records: readonly TweakRecord[]): TweakRecord[] =>
  settle(records.map((record) => (record.kind === "token-value" && record.theme !== null && !isThemed(record.target) ? { ...record, theme: null } : record)));

function build(records: readonly TweakRecord[], context: CopyContext, headline: boolean): string {
  const settled = settledOf(records);
  if (settled.length === 0) return "";
  const made = plan(settled, context);
  const head = settled.map((record) => `- ${headerLine(record, context)}`);
  if (headline) head.unshift(`${plural(settled.length, "tweak")}${context.title ? ` in ${context.title}` : ""}`, "");
  const sections = [head.join("\n"), made.diffs.join("").replace(/\n$/, ""), made.described.join("\n"), made.props ?? ""];
  return `${sections.filter((section) => section !== "").join("\n\n")}\n`;
}

/**
 * Every tweak of a frame in one block: the plain-words header, the diffs, the tweaks no diff carries as
 * described lines, then the props line. Empty where nothing is tweaked. `git apply` takes the block whole.
 */
export function copyChanges(records: readonly TweakRecord[], context: CopyContext): string {
  return build(records, context, true);
}

/** One tweak alone, as a row's own copy: its line of the header, then what carries it. */
export function copyOne(record: TweakRecord, context: CopyContext): string {
  return build([record], context, false);
}

/**
 * "Copy as JSON": the records, for an agent, each with its kind, target, theme, from and to, and the file
 * and line it lands in where those are known: a token value's placed in the files, a swap's from its record.
 * A prop has no file: it has its component, its instance's JSX with it changed, and the frame it came from.
 */
export function copyJSON(records: readonly TweakRecord[], context: CopyContext): string {
  const settled = settledOf(records);
  // A prop's JSX is the line Copy changes writes it on, every prop of it changed: its instance's, or its Playground's code line.
  const jsxOf = (record: PropTweak) => propLines(settled.filter((other): other is PropTweak => other.kind === "prop" && oneLine(record, other, context)), context).lines[0];
  const listed = settled.map((record) => {
    // A token value lands where the engine places it (a record's own file and line can be stale, and the patch ignores them); a swap's come from its record.
    const where = record.kind === "token-value" ? placeToken(context.files, record) : null;
    const { file, line } = record.kind === "token-value" ? { file: where?.file, line: where?.line } : record;
    // A swap's `written` is the Save's check, not the agent's: left out.
    const extra =
      record.kind === "token-value"
        ? { field: record.field, names: record.names, alsoMoves: record.alsoMoves }
        : record.kind === "token-swap"
          ? { property: record.property, alsoMoves: record.alsoMoves }
          : { component: record.component, instance: record.instance, jsx: jsxOf(record), frame: context.title, address: context.address };
    return { kind: record.kind, target: record.target, theme: record.theme, from: record.from, to: record.to, ...extra, file, line };
  });
  return JSON.stringify(listed, null, 2);
}

/**
 * Why a tweak stays to copy, as its "copy only" tag says it: a prop; a swap with no rule found, one whose
 * file Save doesn't write (`frame.css isn't saved`), one whose themes' boards win by different rules, one
 * whose rule another swap of the frame swaps to another token, or one whose rule changed under it.
 */
export type CopyOnly = "a prop" | "no rule found" | `${string} isn't saved` | typeof THEMES_DIFFER | typeof SWAPPED_TWICE | typeof RULE_CHANGED;

/** A swap whose two boards' winning declarations are different files or lines: `button.css:34` writes the dark board's alone. */
export const THEMES_DIFFER = "the themes' rules differ";
/** Two swaps of the frame on one declaration, to different tokens: one rule can't be written two ways. */
export const SWAPPED_TWICE = "its rule is swapped twice";
/** A swap whose declaration changed under it and couldn't be placed again: no longer one token or one literal, or not found. */
export const RULE_CHANGED = "its rule changed: swap it again";

/** A tweak of the frame, settled, and whether a Save writes it. */
export type SaveTweak = { record: TweakRecord; savable: true } | { record: TweakRecord; savable: false; reason: CopyOnly };

/** A file a Save writes: repo-relative, its lines changed (1-based line → its new text), and its whole text after them. */
export type SaveWrite = { file: string; edits: ReadonlyMap<number, string>; text: string };

/**
 * Why nothing is saved: a token whose value in the file isn't the one the tweak is from (the file moved
 * since the view read it: `space-lg` is `14` there now, not `10`), or a tweak a Save would write that the
 * files' layout doesn't hold, which a copy would carry as a described line.
 */
export type SaveRefusal =
  /** A swap's names its part and property (`swapName`) and has no `now`: its declaration's line isn't the one it was placed on. */
  | { kind: "moved"; record: TokenValueTweak | TokenSwapTweak; file: string; line: number; token: string; now?: string }
  | { kind: "unplaced"; record: TweakRecord; words: string };

/** What a Save of a frame's tweaks comes to. `writes` is empty wherever `refusals` isn't: all or nothing. */
export type SavePlan = { tweaks: SaveTweak[]; writes: SaveWrite[]; refusals: SaveRefusal[] };

/** The last part of a path: `frame.css`. */
export const base = (file: string) => file.slice(file.lastIndexOf("/") + 1);

/**
 * Why a tweak stays to copy, by itself, or null where a Save writes it once it is placed and checked: a
 * token value, or a swap both boards place alike (a file and a line, its file on the allow-list, and its
 * line as placed, `written`). The list's "copy only" tags; `copyOnlyIn` adds what only the frame's other
 * tweaks say.
 */
export function copyOnly(record: TweakRecord): CopyOnly | null {
  if (record.kind === "prop") return "a prop";
  if (record.kind === "token-value") return null;
  if (record.stays === "changed") return RULE_CHANGED;
  if (record.file === undefined || record.line === undefined) return "no rule found";
  if (!isSavable(record.file)) return `${base(record.file)} isn't saved`;
  if (record.stays === "themes") return THEMES_DIFFER;
  // A placed swap with no line as placed has nothing to check the file against.
  if (record.written === undefined) return RULE_CHANGED;
  return null;
}

/** A swap's declaration: its file, line and property. Two swaps of it, on two parts the rule draws, write one rule. */
export const declarationKey = (record: TokenSwapTweak): string => [record.file ?? "", record.line ?? "", record.property].join("\0");

/** The placed swaps among `records`, by their declaration (`declarationKey`), in the order each was first swapped. */
function swapsByDeclaration(records: readonly TweakRecord[]): Map<string, TokenSwapTweak[]> {
  const rules = new Map<string, TokenSwapTweak[]>();
  for (const record of records) {
    if (record.kind !== "token-swap" || record.line === undefined || record.from === record.to) continue;
    const key = declarationKey(record);
    rules.set(key, [...(rules.get(key) ?? []), record]);
  }
  return rules;
}

/**
 * Why each of a frame's tweaks stays to copy, among `records` (the frame's, one per tweak): `copyOnly`'s
 * reason, or, for a swap whose declaration another swap of the frame swaps to another token, "its rule is
 * swapped twice". Two swaps of one declaration to the same token are one edit, and both save.
 */
export function copyOnlyIn(records: readonly TweakRecord[]): (record: TweakRecord) => CopyOnly | null {
  const tos = new Map([...swapsByDeclaration(records)].map(([key, swaps]) => [key, new Set(swaps.map((swap) => swap.to)).size]));
  return (record) => copyOnly(record) ?? (record.kind === "token-swap" && (tos.get(declarationKey(record)) ?? 0) > 1 ? SWAPPED_TWICE : null);
}

/**
 * Where savable swaps, two tweaks or more, write one declaration (two parts its rule draws, each a row of the
 * list), the words for each such rule, as Save's popover says them: "2 of these swap one rule, border-radius at
 * button.css:34: one edit." `savable` are the tweaks a Save writes, so their swaps of one declaration share a
 * token: two to different tokens stay to copy ("its rule is swapped twice").
 */
export function oneEditWords(savable: readonly TweakRecord[]): string[] {
  return [...swapsByDeclaration(savable).values()].flatMap(([first, ...more]) =>
    first && more.length > 0 ? [`${more.length + 1} of these swap one rule, ${first.property} at ${base(first.file ?? "")}:${first.line}: one edit.`] : [],
  );
}

/** A file's 1-based line, its `\r` off, as a swap's `written` holds it; undefined past its end. */
export function lineAt(text: string, line: number): string | undefined {
  return text.split("\n")[line - 1]?.replace(/\r$/, "");
}

/**
 * What a Save writes from a frame's tweaks, read from the files' text (`files`, by repo-relative path), from
 * the same plan a copy is: settled first, each tweak savable or copy only with its reason, then each file's
 * line edits and its text after them. Each is checked against the file first, else the file moved and
 * nothing is saved: a token value's line must hold the record's `from`; a swap's declaration's line must
 * read whole as it was placed (`written`), before the swap's own edit looks for its value, which a shifted
 * line landing on a look-alike declaration would pass. A savable tweak the files' layout doesn't hold
 * refuses the whole Save too, never a part of it. Two swaps of one declaration to one token are one edit.
 * The page draws its preview and its tags from this; the dev server writes `writes`.
 */
export function planSave(records: readonly TweakRecord[], context: Pick<CopyContext, "files">): SavePlan {
  const { files } = context;
  const tweaks: SaveTweak[] = [];
  const refusals: SaveRefusal[] = [];
  const saving: TweakRecord[] = [];
  const reasonOf = copyOnlyIn(records);
  // The declarations a swap already given to the plan writes: a second swap of one to the same token is that same edit.
  const declared = new Set<string>();

  for (const record of settledOf(records)) {
    const reason = reasonOf(record);
    if (reason !== null) {
      tweaks.push({ record, savable: false, reason });
      continue;
    }
    if (record.kind === "token-swap") {
      tweaks.push({ record, savable: true });
      // Placed, on the allow-list and with its line as placed: `copyOnly` holds a savable swap so.
      const { file, line, written } = record as Required<Pick<TokenSwapTweak, "file" | "line" | "written">>;
      const text = files[file];
      // A file read nowhere can't be checked; one that ends above the line has moved under it, as one whose line changed has.
      if (text === undefined) refusals.push({ kind: "unplaced", record, words: described(record) });
      else if (lineAt(text, line) !== written) refusals.push({ kind: "moved", record, file, line, token: swapName(record) });
      else if (!declared.has(declarationKey(record))) {
        declared.add(declarationKey(record));
        saving.push(record);
      }
      continue;
    }
    if (record.kind !== "token-value") continue;
    // A token is placed in one of the two `tokens.ts`, both on the allow-list (`save.test.ts` holds them so).
    const edit = editToken(files, record);
    tweaks.push({ record, savable: true });
    if (!edit || edit.now === null) refusals.push({ kind: "unplaced", record, words: described(record) });
    else if (edit.now !== String(record.from)) refusals.push({ kind: "moved", record, file: edit.file, line: edit.line, token: nameOf(record), now: edit.now });
    else saving.push(record);
  }

  const made = plan(saving, { files });
  for (const record of made.unplaced) refusals.push({ kind: "unplaced", record, words: described(record) });
  if (refusals.length > 0) return { tweaks, writes: [], refusals };
  const writes = made.edits.map(([file, edits]) => ({ file, edits, text: applyEdits(files[file] as string, edits) }));
  return { tweaks, writes, refusals };
}
