// What the CLI prints, made safe for a terminal. Folder and package names, and the messages of errors, come from the
// checkout, which may be somebody else's, and a terminal acts on the control characters in them: it moves the cursor,
// hides what was printed, or writes the clipboard (OSC 52). `run` and `main` send all they print through here, so no
// command has to. What is read, written and compared keeps the real names, and so does the JSON Result: an escape
// inside a JSON string reads back as the same character.
//
// A line stays one line, whatever is in it, so a name never starts one of its own. Text laid out over several lines is
// a block, which a caller has to ask for: a usage, and the JSON Result.

import { oneLine } from "./proposal/strings.js";

/** `text` on one line: a line break, a tab and every other control character in it, and all that turns text round, as an escape. */
export function lineForTerminal(text: string): string {
  return oneLine(text);
}

/**
 * `text` as Loupe laid it out: its `\n`s are kept, and the rest is escaped as in a line. It can't tell Loupe's line breaks
 * from another's. No usage holds a value from the checkout today; one that did would have to put it through
 * `lineForTerminal` first. The JSON Result needs none of that: JSON has no line break inside a string.
 */
export function blockForTerminal(text: string): string {
  return text.split("\n").map(lineForTerminal).join("\n");
}
