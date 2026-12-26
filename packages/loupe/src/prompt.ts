import { createInterface } from "node:readline";
import { StringDecoder } from "node:string_decoder";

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
  // readline gives out a line only once it ends, so the characters since the last \r or \n are counted as they come:
  // past the cap, the line is ended here, and the loop below gets it and stops. Every Node ends a line at those two,
  // and some at U+2028 and U+2029 too: split there or not, what was counted is as long, so it is past the cap either way.
  const decoder = new StringDecoder("utf8");
  let unended = 0;
  let cap = Number.POSITIVE_INFINITY;
  const endPastCap = () => {
    if (unended <= cap) return;
    cap = Number.POSITIVE_INFINITY;
    rl.write("\n");
  };
  input.on("data", (chunk: Buffer) => {
    const text = decoder.write(chunk);
    const lineBreak = Math.max(text.lastIndexOf("\n"), text.lastIndexOf("\r"));
    unended = lineBreak < 0 ? unended + text.length : text.length - lineBreak - 1;
    endPastCap();
  });
  // At the end readline gives out what it holds itself, and takes no more.
  input.on("end", () => {
    unended = 0;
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
      endPastCap();
      const all: string[] = [];
      let held = 0;
      // One past the limit for the newline counted after the last line, which what is returned doesn't end with.
      while (held <= limit + 1) {
        const next = await lines.next();
        if (next.done) break;
        all.push(String(next.value));
        held += String(next.value).length + 1;
      }
      cap = Number.POSITIVE_INFINITY;
      return all.join("\n");
    },
    // The stream can read on after readline pauses it, and a writer still holding the pipe would hold the process open.
    close: () => {
      rl.close();
      input.unref?.();
    },
  };
}
