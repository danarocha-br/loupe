// A file's lines replaced, and the unified diff that says so. Every edit here replaces a line with a line,
// so the file keeps its length and a hunk's two sides count the same. `applyEdits` writes the text a Save
// writes; `lineDiff` is the diff of that same text against the file, so the diff a reader copies and the
// text Save writes come from one function and can't drift. Hunks and their context are `git diff`'s own
// (`-U3`): two changes with up to six lines between them share a hunk, so no two hunks of a file overlap,
// and `git apply` takes the diff against the text it was built from, to `applyEdits`' text.
//
// Never shipped, nothing from Loupe.

/** Lines of context round a change, as `git diff` writes by default. */
const CONTEXT = 3;

/** The count in a hunk header: `-5,3`, or `-5` for a single line. */
const range = (start: number, count: number) => (count === 1 ? `${start}` : `${start},${count}`);

/** A text's lines, each with its `\r` where it has one, and whether the last ends in a newline. */
function linesOf(text: string): { lines: string[]; ends: boolean } {
  const lines = text.split("\n");
  // A file that ends in a newline splits into one more, empty, element.
  const ends = lines[lines.length - 1] === "";
  if (ends) lines.pop();
  return { lines, ends };
}

/**
 * `text` with `edits` made (1-based line → its new text): each edit replaces its line and takes that line's
 * ending, its `\r` in a CRLF file, and the text keeps its final newline, or its lack of one. An edit to a line
 * the text doesn't have changes nothing. An edit is one line: a newline, U+2028 or U+2029 in it is an
 * error, never a file that shifts under the lines after it. Those last two are line terminators in
 * JavaScript but not `\n`, so `split` would keep them in the line and the dev server would read a
 * second statement when it imports `tokens.ts`.
 */
export function applyEdits(text: string, edits: ReadonlyMap<number, string>): string {
  const { lines, ends } = linesOf(text);
  for (const [line, next] of edits) {
    if (/[\n\u2028\u2029]/.test(next.replace(/\r$/, ""))) throw new RangeError(`applyEdits: the edit of line ${line} is more than one line`);
    const old = lines[line - 1];
    if (old !== undefined && Number.isInteger(line)) lines[line - 1] = `${next.replace(/\r$/, "")}${old.endsWith("\r") ? "\r" : ""}`;
  }
  return `${lines.join("\n")}${ends && lines.length > 0 ? "\n" : ""}`;
}

/**
 * The diff of `path` where `edits` replace lines (1-based line → its new text), or `""` where no edit changes
 * its line. `path` is repo-relative, as a `git apply` run at the repo's root reads it.
 */
export function lineDiff(path: string, text: string, edits: ReadonlyMap<number, string>): string {
  const { lines, ends } = linesOf(text);
  const after = linesOf(applyEdits(text, edits)).lines;
  const changed = lines.flatMap((old, at) => (after[at] !== old ? [at + 1] : []));
  if (changed.length === 0) return "";

  // Each run of changes whose contexts touch is one hunk.
  const hunks: [number, number][] = [];
  for (const line of changed) {
    const last = hunks[hunks.length - 1];
    if (last && line - last[1] - 1 <= 2 * CONTEXT) last[1] = line;
    else hunks.push([line, line]);
  }

  /** A line with the marker git writes after a last line that has no newline. */
  const written = (prefix: string, line: number, body: string) => (line === lines.length && !ends ? [`${prefix}${body}`, "\\ No newline at end of file"] : [`${prefix}${body}`]);

  const out = [`diff --git a/${path} b/${path}`, `--- a/${path}`, `+++ b/${path}`];
  for (const [first, last] of hunks) {
    const from = Math.max(1, first - CONTEXT);
    const to = Math.min(lines.length, last + CONTEXT);
    out.push(`@@ -${range(from, to - from + 1)} +${range(from, to - from + 1)} @@`);
    for (let line = from; line <= to; line++) {
      const old = lines[line - 1] as string;
      const next = after[line - 1] as string;
      if (next !== old) out.push(...written("-", line, old), ...written("+", line, next));
      else out.push(...written(" ", line, old));
    }
  }
  return `${out.join("\n")}\n`;
}
