// A unified diff of one file, from its text and the lines that change. Every edit here replaces a line
// with a line, so the file keeps its length and a hunk's two sides count the same. Hunks and their
// context are `git diff`'s own (`-U3`): two changes with up to six lines between them share a hunk, so
// no two hunks of a file overlap, and `git apply` takes the diff against the text it was built from.
//
// Never shipped, nothing from Loupe.

/** Lines of context round a change, as `git diff` writes by default. */
const CONTEXT = 3;

/** The count in a hunk header: `-5,3`, or `-5` for a single line. */
const range = (start: number, count: number) => (count === 1 ? `${start}` : `${start},${count}`);

/**
 * The diff of `path` where `edits` replace lines (1-based line → its new text), or `""` where no edit changes
 * its line. `path` is repo-relative, as a `git apply` run at the repo's root reads it.
 */
export function lineDiff(path: string, text: string, edits: ReadonlyMap<number, string>): string {
  const lines = text.split("\n");
  // A file that ends in a newline splits into one more, empty, element.
  const ends = lines[lines.length - 1] === "";
  if (ends) lines.pop();
  // A CRLF file's lines keep their `\r`, as `git diff` writes them, and an edit takes the ending of the line it replaces.
  const edited = (line: number) => {
    const next = edits.get(line);
    const old = lines[line - 1];
    return next === undefined || old === undefined ? undefined : `${next.replace(/\r$/, "")}${old.endsWith("\r") ? "\r" : ""}`;
  };
  const changed = [...edits.keys()].filter((line) => edited(line) !== undefined && edited(line) !== lines[line - 1]).sort((a, b) => a - b);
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
      const next = edited(line);
      if (next !== undefined && next !== old) out.push(...written("-", line, old), ...written("+", line, next));
      else out.push(...written(" ", line, old));
    }
  }
  return `${out.join("\n")}\n`;
}
