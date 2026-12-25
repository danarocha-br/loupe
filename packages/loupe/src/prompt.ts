import { createInterface } from "node:readline";

/**
 * Standard input, through a single readline interface: two readers can't share
 * stdin, and the CLI makes one at start-up for whichever command runs.
 *
 * `ask` reads answers one line at a time, so piped answers ("printf '2\nyes\n' |
 * loupe check") reach successive questions, and resolves "" once input ends.
 * `readAll` drains what is left: the Proposal piped to `loupe locate`. Given a
 * `limit`, it stops at the first line that takes what it returns past that many
 * characters, so a reader refuses it without holding the lines after.
 */
export function stdinPrompt(): { ask: (question: string) => Promise<string>; readAll: (limit?: number) => Promise<string>; close: () => void } {
  const rl = createInterface({ input: process.stdin });
  const lines = rl[Symbol.asyncIterator]();
  return {
    ask: async (question) => {
      process.stdout.write(`${question} `);
      const next = await lines.next();
      const answer = next.done ? "" : String(next.value);
      if (!process.stdin.isTTY) process.stdout.write(`${answer}\n`);
      return answer;
    },
    readAll: async (limit = Number.POSITIVE_INFINITY) => {
      const all: string[] = [];
      let held = 0;
      // One past the limit for the newline counted after the last line, which what is returned doesn't end with.
      while (held <= limit + 1) {
        const next = await lines.next();
        if (next.done) break;
        all.push(String(next.value));
        held += String(next.value).length + 1;
      }
      return all.join("\n");
    },
    close: () => rl.close(),
  };
}
