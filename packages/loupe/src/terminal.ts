// What the CLI prints, made safe for a terminal. Folder and package names, and the messages of errors, come from the
// checkout, which may be somebody else's, and a terminal acts on the control characters in them: it moves the cursor,
// hides what was printed, or writes the clipboard (OSC 52). `run` and `main` send every line through here, so no
// command has to. What is read, written and compared keeps the real names, and so does the JSON Result: an escape
// inside a JSON string reads back as the same character.

import { escapeInvisible } from "./proposal/strings.js";

/** What Loupe's own lines are laid out with: a line break, in either spelling, and a tab. Kept as they are. */
const LAYOUT = /(\r\n|\n|\t)/;

/** `text` with every other control character, and every one that turns the text round, as a `\u` escape. */
export function forTerminal(text: string): string {
  return text
    .split(LAYOUT)
    .map((part, i) => (i % 2 === 1 ? part : escapeInvisible(part)))
    .join("");
}
