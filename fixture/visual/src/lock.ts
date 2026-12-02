// The machine's turn: one run of the check at a time on this machine, from whichever checkout,
// since every run serves its trees on the same ports (`servers.ts`).
//
// The lock is a socket listening on 127.0.0.1:3330. The kernel lets one process bind it, at
// once, and frees it as that process ends, however it ends (done, Ctrl+C, a crash, SIGKILL), so
// a lock is never left stale and needs no recovery. Who holds it is in a note in the OS temp dir,
// believed only while its pid is the one listening on the port.

import { readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer, type Server } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, listeners } from "./processes.ts";

const LOCK_PORT = 3330;
const HOST = "127.0.0.1";
const NOTE = join(tmpdir(), "loupe-visual-lock.json");

type Holder = { pid: number; checkout: string; since: string };

export type Options = {
  /** The checkout this run measures, for a run that waits on it. */
  checkout: string;
  /** Wait for the turn, or throw at once when another run has it (`cli.ts` waits unless `--no-wait`). */
  wait: boolean;
  /** Where a waiting run says whose turn it waits on. */
  log: (line: string) => void;
  /** For tests: another port and note. */
  port?: number;
  note?: string;
  /** How often a waiting run tries again. */
  intervalMs?: number;
};

export type Lock = { release: () => Promise<void> };

/** The socket, or undefined when another process has the port. */
function bind(port: number): Promise<Server | undefined> {
  return new Promise((resolve, reject) => {
    const server = createServer((socket) => socket.destroy());
    server.once("error", (error: NodeJS.ErrnoException) => (error.code === "EADDRINUSE" ? resolve(undefined) : reject(error)));
    server.once("listening", () => resolve(server));
    // Never handed to a child, and never what keeps this process running.
    server.listen({ port, host: HOST, exclusive: true });
    server.unref();
  });
}

/** Who has the turn, as a phrase: its note, if its pid is the one on the port; else what listens there. */
function holder(port: number, note: string): string {
  const pids = listeners(port);
  try {
    const held = JSON.parse(readFileSync(note, "utf8")) as Holder;
    if (pids.includes(held.pid)) return `the run in ${held.checkout} (pid ${held.pid}, since ${held.since})`;
  } catch {
    // No note, or a torn one: the run that holds the port is writing it.
  }
  if (pids.length === 0) return "a process this user can't see";
  return describe(pids);
}

/**
 * Takes the machine's turn, waiting for it while another run has it. It is released by
 * `release`, or as this process ends: the caller stops its servers first.
 */
export async function acquire(options: Options): Promise<Lock> {
  const port = options.port ?? LOCK_PORT;
  const note = options.note ?? NOTE;
  let said = "";
  for (;;) {
    const server = await bind(port);
    if (server) {
      const mine: Holder = { pid: process.pid, checkout: options.checkout, since: new Date().toISOString() };
      try {
        writeFileSync(note, JSON.stringify(mine));
      } catch {
        // Another user's note, in a temp dir users share: the port is the lock, the note only names its holder.
      }
      return {
        release: () =>
          new Promise((resolve) => {
            try {
              if ((JSON.parse(readFileSync(note, "utf8")) as Holder).pid === process.pid) rmSync(note, { force: true });
            } catch {
              // Gone already.
            }
            server.close(() => resolve());
          }),
      };
    }
    const who = holder(port, note);
    if (!options.wait) {
      throw new Error(`another run of the visual check has this machine's turn: ${who}. One run at a time: every run serves on the same ports. Run again once it is done, or without --no-wait to wait for it.`);
    }
    if (who !== said) {
      options.log(`Waiting for ${who} to finish: one run of the visual check at a time on this machine (the lock on ${HOST}:${port}).`);
      said = who;
    }
    await new Promise((resolve) => setTimeout(resolve, options.intervalMs ?? 1000));
  }
}
