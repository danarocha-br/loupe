// The one way the plugin's scripts print a line of their own. Folder and file names, versions, commit subjects and the
// messages of errors can hold a line break, and the skills read what is printed line by line, so a line stays one line,
// whatever is in it. What the scripts read, write and compare keeps the real text.
//
// Two things don't go through here: JSON (a Result, the guard's answer), which has no line break inside a string, and
// what another program printed, which is passed on as it came.
//
// `oneLine` is the CLI's own (`packages/loupe/src/proposal/strings.ts`), written out again as `ledger.mjs`'s rules are;
// `test/print.test.mjs` holds the two equal.

/** Control characters, the marks that turn text round, and Unicode's two line separators. */
const INVISIBLE = /[\u0000-\u001f\u007f-\u009f\u061c\u200e\u200f\u2028\u2029\u202a-\u202e\u2066-\u2069]/g;

const SHORT_ESCAPES = { "\n": "\\n", "\r": "\\r", "\t": "\\t" };

/** `text` on one line: each character that breaks a line, or changes how it reads, as an escape. */
export function oneLine(text) {
  return text.replace(INVISIBLE, (char) => SHORT_ESCAPES[char] ?? `\\u${char.charCodeAt(0).toString(16).padStart(4, "0")}`);
}

/** Prints `line` on standard output. */
export const outLine = (line) => console.log(oneLine(line));

/** Prints `line` on standard error. */
export const errLine = (line) => console.error(oneLine(line));

/** Prints what an unexpected error says, without the line break git ends its words with. */
export const printError = (error) => errLine((error instanceof Error ? error.message : String(error)).trimEnd());
