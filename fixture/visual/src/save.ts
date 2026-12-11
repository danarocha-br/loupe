// The workbenches' Save (`packages/ui/workbench/save.ts`, `POST /__loupe/save`), answered here for the
// whole run, never by the server: every context the recorder opens routes a POST there to this canned
// answer, so no run writes the checkout it records, base or head.
//
// The answer is a 409 `moved`, built from the checkout's `tokens.ts` on disk: each token the Save sent
// that is a scale's step (`space-lg`, `height-lg`, the two the `…-save-moved` scenes save) is moved 4
// up from the value it was tweaked from, `space-lg` 10 → 14, and the file's text carries it, as the
// server answers a file that moved since the view read it. The page then says so and rebases the
// tweak on that text. A Save with no such token is answered 423 `busy`: still nothing written.
//
// `packages/ui/src/tokens.ts` below is a path the recorder reads, not an import.

import { readFileSync } from "node:fs";
import { join } from "node:path";

/** Where the page sends a Save: the shell's `SAVE_PATH` (`packages/ui/workbench/shell/hot.ts`). */
export const SAVE_PATH = "/__loupe/save";

/** The file the scale steps are written in, repo-relative. */
const TOKENS = "packages/ui/src/tokens.ts";

/** How far the canned answer moves a step from the value it was tweaked from. */
const MOVED_BY = 4;

/** A token value's record as the page sends it: the fields this answer reads. */
type Sent = { kind?: unknown; target?: unknown; from?: unknown };

/** The answer the route fulfils with: its status, and its JSON. */
export type Canned = { status: number; body: unknown };

/**
 * `text` with the step `target` (`space-lg`: `SPACE`'s `lg`) at `now` where it is `from`: its line in
 * its scale's block, `  lg: 10,`. Null where the text has no such line.
 */
export function moveStep(text: string, target: string, from: number, now: number): string | null {
  const dash = target.indexOf("-");
  if (dash < 1) return null;
  const block = text.indexOf(`export const ${target.slice(0, dash).toUpperCase()} = {`);
  const line = `\n  ${target.slice(dash + 1)}: ${from},`;
  const at = block < 0 ? -1 : text.indexOf(line, block);
  // The step's line is in its own block: before the next `export`.
  if (at < 0 || text.slice(block + 1, at).includes("\nexport ")) return null;
  return `${text.slice(0, at)}\n  ${target.slice(dash + 1)}: ${now},${text.slice(at + line.length)}`;
}

/** The canned answer to a Save of `body` (the request's JSON), from the checkout at `root`. */
export function cannedSave(root: string, body: string | null): Canned {
  let records: Sent[] = [];
  try {
    const parsed = JSON.parse(body ?? "") as { records?: unknown };
    if (Array.isArray(parsed.records)) records = parsed.records as Sent[];
  } catch {
    // Not one the page sends: answered as one with nothing to move.
  }
  let text = readFileSync(join(root, TOKENS), "utf8");
  const moved: { file: string; token: string; now: string }[] = [];
  for (const record of records) {
    if (record.kind !== "token-value" || typeof record.target !== "string" || typeof record.from !== "number") continue;
    const now = record.from + MOVED_BY;
    const next = moveStep(text, record.target, record.from, now);
    if (next === null) continue;
    text = next;
    moved.push({ file: TOKENS, token: record.target, now: String(now) });
  }
  if (moved.length === 0) return { status: 423, body: { outcome: "busy" } };
  return { status: 409, body: { outcome: "moved", moved, files: [{ file: TOKENS, text }] } };
}
