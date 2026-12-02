// The machine's turn (`lock.ts`) and the proof that a server is the run's own (`processes.ts`),
// on ports of their own, so a real run of the check on this machine doesn't meet them.
// `pnpm --filter @fixture/visual test`.

import assert from "node:assert/strict";
import { type ChildProcess, spawn } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath } from "node:url";
import { acquire } from "./lock.ts";
import { groupOf, listeners } from "./processes.ts";

const LOCK = fileURLToPath(new URL("./lock.ts", import.meta.url));
const dir = mkdtempSync(join(tmpdir(), "loupe-visual-lock-test-"));
let notes = 0;
const note = () => join(dir, `note-${notes++}.json`);
const children = new Set<ChildProcess>();
after(() => {
  for (const child of children) child.kill("SIGKILL");
});

/** A port nothing listens on now. */
function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      server.close(() => (typeof address === "object" && address ? resolve(address.port) : reject(new Error("no port"))));
    });
  });
}

/** A node child running `code`, in a process group of its own as the check's servers are, resolved once it prints a line. */
function child(code: string): Promise<ChildProcess> {
  const process_ = spawn(process.execPath, ["--experimental-strip-types", "--disable-warning=ExperimentalWarning", "--input-type=module", "-e", code], {
    detached: true,
    stdio: ["ignore", "pipe", "inherit"],
  });
  children.add(process_);
  return new Promise((resolve, reject) => {
    process_.once("exit", (status) => reject(new Error(`the child exited (${status})`)));
    process_.stdout?.once("data", () => resolve(process_));
  });
}

const exited = (child_: ChildProcess) => new Promise((resolve) => (child_.exitCode !== null || child_.signalCode !== null ? resolve(undefined) : child_.once("exit", resolve)));
const quiet = () => {};

test("a second run waits for the first to release the turn", async () => {
  const port = await freePort();
  const options = { checkout: "/first", wait: true, log: quiet, port, note: note(), intervalMs: 20 };
  const first = await acquire(options);
  const lines: string[] = [];
  let taken = false;
  const waiting = acquire({ ...options, checkout: "/second", log: (line) => lines.push(line) });
  void waiting.then(() => {
    taken = true;
  });
  await new Promise((resolve) => setTimeout(resolve, 200));
  assert.equal(taken, false, "the second run took the turn the first holds");
  assert.match(lines.join("\n"), /the run in \/first \(pid \d+/);
  await first.release();
  const second = await waiting;
  await second.release();
});

test("with --no-wait, a second run throws at once and names the holder", async () => {
  const port = await freePort();
  const options = { checkout: "/first", wait: true, log: quiet, port, note: note() };
  const first = await acquire(options);
  await assert.rejects(acquire({ ...options, checkout: "/second", wait: false }), /another run of the visual check has this machine's turn: the run in \/first \(pid \d+/);
  await first.release();
});

test("a run killed outright leaves no lock behind", async () => {
  const port = await freePort();
  const at = note();
  const holder = await child(
    `import { acquire } from ${JSON.stringify(LOCK)};
     await acquire({ checkout: "/killed", wait: true, log: () => {}, port: ${port}, note: ${JSON.stringify(at)} });
     console.log("held");
     setInterval(() => {}, 1000);`,
  );
  await assert.rejects(acquire({ checkout: "/next", wait: false, log: quiet, port, note: at }), /the run in \/killed/);
  holder.kill("SIGKILL");
  await exited(holder);
  const lock = await acquire({ checkout: "/next", wait: false, log: quiet, port, note: at });
  await lock.release();
});

test("a server's port is owned by the process group that started it, and no other", async () => {
  const port = await freePort();
  const server = await child(
    `import { createServer } from "node:net";
     createServer().listen(${port}, "127.0.0.1", () => console.log("listening"));`,
  );
  const pids = listeners(port);
  assert.deepEqual(pids, [server.pid]);
  // Detached, the child leads a group of its own: the group `servers.ts` holds a server to.
  assert.equal(groupOf(pids[0] ?? 0), server.pid);
  assert.notEqual(groupOf(process.pid), server.pid);
  server.kill("SIGKILL");
  await exited(server);
  assert.deepEqual(listeners(port), []);
});
