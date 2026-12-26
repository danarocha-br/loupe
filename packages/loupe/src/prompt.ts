import { createInterface } from "node:readline";
import { StringDecoder } from "node:string_decoder";

/** What readline ends a line at. */
const LINE_END = /[\r\n\u2028\u2029]/;

/**
 * Standard input, through a single readline interface: two readers can't share
 * stdin, and the CLI makes one at start-up for whichever command runs.
 *
 * `ask` reads answers one line at a time, so piped answers ("printf '2\nyes\n' |
 * loupe check") reach successive questions, and resolves "" once input ends.
 * `readAll` drains what is left: the Proposal piped to `loupe locate`. Given a
 * `limit`, it stops at the first line that takes what it returns past that many
 * characters, or at a line that passes it before ending, so a reader refuses it
 * without holding what comes after.
 */
export function stdinPrompt(): { ask: (question: string) => Promise<string>; readAll: (limit?: number) => Promise<string>; close: () => void } {
  const input = process.stdin;
  const rl = createInterface({ input });
  const lines = rl[Symbol.asyncIterator]();
  // readline gives out a line only once it ends, so the one still coming in is kept here too, to be counted. Closing
  // readline ends the wait for it, and stops the reading.
  const decoder = new StringDecoder("utf8");
  let unended = "";
  let cap = Number.POSITIVE_INFINITY;
  const stopPastCap = () => {
    if (unended.length > cap) rl.close();
  };
  input.on("data", (chunk: Buffer) => {
    const parts = decoder.write(chunk).split(LINE_END);
    unended = parts.length > 1 ? (parts.at(-1) ?? "") : unended + parts[0];
    stopPastCap();
  });
  return {
    ask: async (question) => {
      process.stdout.write(`${question} `);
      const next = await lines.next();
      const answer = next.done ? "" : String(next.value);
      if (!process.stdin.isTTY) process.stdout.write(`${answer}\n`);
      return answer;
    },
    readAll: async (limit = Number.POSITIVE_INFINITY) => {
      cap = limit;
      stopPastCap();
      const all: string[] = [];
      let held = 0;
      // One past the limit for the newline counted after the last line, which what is returned doesn't end with.
      while (held <= limit + 1) {
        const next = await lines.next();
        if (next.done) break;
        all.push(String(next.value));
        held += String(next.value).length + 1;
      }
      // The line that passed the cap before it ended, which readline never gives out.
      if (unended.length > limit) all.push(unended);
      return all.join("\n");
    },
    close: () => rl.close(),
  };
}
