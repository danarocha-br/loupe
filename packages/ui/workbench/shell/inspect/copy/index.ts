// The copy engine of Tweak mode (the inspect plan's ticket 11): from a frame's tweak records, the text a
// reader copies out. A tweak is never written to a file, so each kind leaves in the form it lands in the
// code:
// - a token's value, a unified diff of the `tokens.ts` that defines it, built from the file's current
//   text, so `git apply` takes it: one hunk where the tokens sit apart, in the theme's block where the
//   token is theme-bound, a type role's size, line height and weight each on their own value;
// - a token swap, a diff of the part's `.css` at the line the explain layer found (`../explain`), or, where
//   the declaration isn't plainly there, a described line: never a guessed selector;
// - a prop, the Playground's own code line (`codeLine`, `../../doc.tsx`).
// A plain-words header comes first, one line for each tweak, and `git apply` skips text before the first
// `diff`, so the whole copy is one block. One tweak copies alone the same way, and "Copy as JSON" gives
// the records for an agent.
//
// Pure: it reads text it is handed (`Files`, the `.css` and `.ts` a Vite `?raw` glob serves, by repo-relative
// path) and writes text. No UI, never shipped, nothing from Loupe. Tweak mode's panel wires it up.

import { attribute, codeLine, type PlaygroundSpec, type Props, resolve } from "../../doc.js";
import { editSwap } from "./css-source.js";
import { lineDiff } from "./diff.js";
import { type Files, type TokenValueTweak, type TweakRecord, type TypeField, settle } from "./record.js";
import { editToken, isThemed, PATTERNS_TOKENS, placeToken, UI_TOKENS } from "./tokens-source.js";

export { type Files, type TweakRecord } from "./record.js";

/** What a copy reads besides the records. */
export type CopyContext = {
  /** The text of every file a tweak can land in: the two `tokens.ts` and the `.css` of the parts. A file it lacks is a tweak copied as a described line. */
  files: Files;
  /** The frame's Playground, for the props line: its spec, and the props it stood at before the tweaks, where they weren't its defaults. */
  playground?: { spec: PlaygroundSpec<Props>; base?: Partial<Props> };
  /** The frame, for the header's first line: `Button, Looks`. */
  title?: string;
};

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

/** A path as the described line writes it: `patterns/src/scope-section/scope-section.css`. */
const shown = (file: string) => file.replace(/^packages\//, "");

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? "" : "s"}`;

/** A token tweak's name, with its type field: `space-lg`, `font-body line height`. */
function nameOf(record: TokenValueTweak): string {
  return record.field ? `${record.target} ${FIELD_WORDS[record.field]}` : record.target;
}

/** One tweak in plain words: "space-lg 10 → 12 (also moves 4 parts)", "well, dark: grey[20] → grey[24]", a shadow by its lifts' names: "lift-card, light: lift-card → lift-popover". */
export function headerLine(record: TweakRecord, context?: Pick<CopyContext, "playground">): string {
  const change = record.kind === "token-value" && record.names ? `${record.names.from} → ${record.names.to}` : `${record.from} → ${record.to}`;
  if (record.kind === "token-swap") return `${record.target}: ${record.property} ${change}`;
  if (record.kind === "prop") return `${context?.playground?.spec.name ?? ""} ${record.target} ${change}`.trim();
  const name = nameOf(record);
  const also = record.alsoMoves ? ` (also moves ${plural(record.alsoMoves, "part")})` : "";
  return `${record.theme ? `${name}, ${record.theme}: ` : `${name} `}${change}${also}`;
}

/** A tweak the diffs can't carry, in a line: `ScopeMoveButton (patterns/src/scope-section/scope-section.css): padding-top var(--space-lg) → var(--space-xl)`. */
function described(record: TweakRecord): string {
  if (record.kind === "token-swap") return `${record.target}${record.file ? ` (${shown(record.file)})` : ""}: ${record.property} ${record.from} → ${record.to}`;
  if (record.kind === "prop") return attribute(record.target, record.to);
  return `${headerLine({ ...record, alsoMoves: undefined })} (not found in the tokens files)`;
}

/** What the records come to: the files' diffs, the tweaks the diffs can't carry, and the props line. */
type Plan = { diffs: string[]; described: string[]; props: string | null };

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
  const props: Extract<TweakRecord, { kind: "prop" }>[] = [];

  for (const record of records) {
    if (record.kind === "prop") {
      props.push(record);
    } else if (record.kind === "token-value") {
      const edit = editToken(files, record);
      const mine = edit && editsOf(edit.file);
      const after = edit && mine ? edit.rewrite(mine.get(edit.line) ?? edit.before) : null;
      if (edit && mine && after !== null) mine.set(edit.line, after);
      else words.push(described(record));
    } else {
      const text = record.file === undefined ? undefined : files[record.file];
      let placed: ReadonlyMap<number, string> | null = null;
      if (record.file !== undefined && text !== undefined) {
        const mine = editsOf(record.file);
        const lines = text.split("\n").map((line, at) => mine.get(at + 1) ?? line);
        placed = editSwap(record, lines);
        if (placed) for (const [line, next] of placed) mine.set(line, next);
      }
      if (!placed) words.push(described(record));
    }
  }

  // The tokens' files first, the system's before the Toolbar's; then the parts' in the order they were first changed.
  const order = [UI_TOKENS, PATTERNS_TOKENS];
  const names = [...edits.keys()].sort((a, b) => (order.includes(a) ? order.indexOf(a) : order.length) - (order.includes(b) ? order.indexOf(b) : order.length));
  const diffs = names.flatMap((file) => lineDiff(file, files[file] as string, edits.get(file) as Map<number, string>) || []);

  let line: string | null = null;
  const playground = context.playground;
  if (props.length > 0) {
    const known = playground ? props.filter((record) => playground.spec.controls.some((control) => control.prop === record.target)) : [];
    if (playground && known.length > 0) line = codeLine(playground.spec, resolve(playground.spec, { ...playground.base, ...Object.fromEntries(known.map((record) => [record.target, record.to])) }));
    for (const record of props) if (!known.includes(record)) words.push(described(record));
  }
  return { diffs, described: words, props: line };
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
 */
export function copyJSON(records: readonly TweakRecord[], context: Pick<CopyContext, "files">): string {
  const listed = settledOf(records).map((record) => {
    // A token value lands where the engine places it (a record's own file and line can be stale, and the patch ignores them); a swap's come from its record.
    const where = record.kind === "token-value" ? placeToken(context.files, record) : null;
    const { file, line } = record.kind === "token-value" ? { file: where?.file, line: where?.line } : record;
    const extra = record.kind === "token-value" ? { field: record.field, names: record.names, alsoMoves: record.alsoMoves } : record.kind === "token-swap" ? { property: record.property } : {};
    return { kind: record.kind, target: record.target, theme: record.theme, from: record.from, to: record.to, ...extra, file, line };
  });
  return JSON.stringify(listed, null, 2);
}
