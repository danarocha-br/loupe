// `loupe locate` reads a Proposal piped on standard input, and `readProposal` refuses one past its cap. The reader
// stops just past it, so it never holds all of a far larger input.

import { Readable } from "node:stream";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PASTED_MAX_BYTES, readProposal, TOO_LARGE } from "./proposal/read.js";
import { stdinPrompt } from "./prompt.js";

afterEach(() => vi.restoreAllMocks());

/** What `readAll(limit)` returns when `text`, or what a stream gives, is piped on standard input. */
async function read(text: string | Readable, limit?: number): Promise<string> {
  const input = typeof text === "string" ? Readable.from([text]) : text;
  vi.spyOn(process, "stdin", "get").mockReturnValue(input as unknown as typeof process.stdin);
  const prompt = stdinPrompt();
  try {
    return await prompt.readAll(limit);
  } finally {
    prompt.close();
  }
}

describe("the size cap on standard input", () => {
  it("reads all of an input within it", async () => {
    expect(await read("one\ntwo\n", 100)).toBe("one\ntwo");
    expect(await read("123456789\n", 9)).toBe("123456789");
    expect(await read("one\ntwo\n")).toBe("one\ntwo");
  });

  it("stops just past it, holding none of the rest", async () => {
    const held = await read("123456789\n".repeat(1000), 100);
    expect(held.length).toBeGreaterThan(100);
    expect(held.length).toBeLessThan(120);
  });

  // Cut at exactly the cap, the text would pass as a whole input that fits it.
  it("returns more than the cap when it leaves lines unread", async () => {
    expect((await read("123456789\nmore\n", 9)).length).toBeGreaterThan(9);
  });

  // readline holds a line until it ends: one that never does must still be refused.
  it("refuses a line that passes the cap without waiting for its end", async () => {
    const open = new Readable({ read() {} });
    open.push("one\n");
    open.push("x".repeat(101));
    expect((await read(open, 100)).length).toBeGreaterThan(100);
  });

  it("stops just past it on a line with no newline, holding none of the rest", async () => {
    const chunks = Array.from({ length: 1000 }, () => "123456789,");
    const held = await read(Readable.from(chunks), 100);
    expect(held.length).toBeGreaterThan(100);
    expect(held.length).toBeLessThan(120);
  });

  // Node 20 and 22 end no line at U+2028, where Node 24 does.
  it("refuses a line past the cap around a separator only some Node ends a line at", async () => {
    const open = new Readable({ read() {} });
    open.push(`${"x".repeat(60)}\u2028${"x".repeat(60)}`);
    expect((await read(open, 100)).length).toBeGreaterThan(100);
  });

  // With that many queued, readline has paused its input when the line passes the cap.
  it("refuses a line that passes the cap behind more lines than readline queues", async () => {
    const open = new Readable({ read() {} });
    open.push(`${"a\n".repeat(2000)}${"x".repeat(10_001)}`);
    expect((await read(open, 10_000)).length).toBeGreaterThan(10_000);
  });

  it.each([
    ["still open", "x".repeat(101), false],
    ["ended", "x".repeat(101), true],
  ])("gives a line past the cap once, when it is asked to read after the input has %s", async (_, text, ended) => {
    const input = new Readable({ read() {} });
    vi.spyOn(process, "stdin", "get").mockReturnValue(input as unknown as typeof process.stdin);
    const prompt = stdinPrompt();
    input.push(text);
    if (ended) input.push(null);
    await new Promise((resolve) => setImmediate(resolve));
    expect(await prompt.readAll(100)).toBe(text);
    prompt.close();
  });

  it("leaves a paste at the Proposal's cap to be read, and one past it to be refused", async () => {
    const full = `${"x".repeat(PASTED_MAX_BYTES)}\n`;
    expect(readProposal(await read(full, PASTED_MAX_BYTES))).not.toBe(TOO_LARGE);
    expect(readProposal(await read(`${full}y\n`, PASTED_MAX_BYTES))).toBe(TOO_LARGE);
  });
});
