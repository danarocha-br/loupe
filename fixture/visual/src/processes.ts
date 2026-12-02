// Which process listens on a port, and whose it is: how the check tells its own servers from
// another checkout's (`servers.ts`), and names the run that holds the machine's turn (`lock.ts`).
// Linux reads `/proc`; macOS (and any other Unix) asks `lsof`.

import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, readlinkSync } from "node:fs";

/** The pids of every process that listens on the TCP `port`, on any address, that this user can see. */
export function listeners(port: number): number[] {
  return process.platform === "linux" ? fromProc(port) : fromLsof(port);
}

function fromLsof(port: number): number[] {
  const lsof = existsSync("/usr/sbin/lsof") ? "/usr/sbin/lsof" : "lsof";
  const result = spawnSync(lsof, ["-nP", `-iTCP:${port}`, "-sTCP:LISTEN", "-Fp"], { encoding: "utf8" });
  if (result.error) throw new Error(`can't tell who listens on port ${port}: ${result.error.message}`);
  // lsof exits 1 when nothing matches.
  const pids = result.stdout
    .split("\n")
    .filter((line) => line.startsWith("p"))
    .map((line) => Number(line.slice(1)));
  return [...new Set(pids)];
}

function fromProc(port: number): number[] {
  // Each table's line: `sl local_address rem_address st … inode`, the port in hex after the colon, 0A for LISTEN.
  const inodes = new Set<string>();
  for (const table of ["/proc/net/tcp", "/proc/net/tcp6"]) {
    if (!existsSync(table)) continue;
    for (const line of readFileSync(table, "utf8").trim().split("\n").slice(1)) {
      const fields = line.trim().split(/\s+/);
      if (fields[3] === "0A" && Number.parseInt(fields[1]?.split(":")[1] ?? "", 16) === port && fields[9]) inodes.add(fields[9]);
    }
  }
  if (inodes.size === 0) return [];
  const pids: number[] = [];
  for (const entry of readdirSync("/proc")) {
    if (!/^\d+$/.test(entry)) continue;
    let fds: string[];
    try {
      fds = readdirSync(`/proc/${entry}/fd`);
    } catch {
      continue; // Another user's, or gone.
    }
    for (const fd of fds) {
      let target: string;
      try {
        target = readlinkSync(`/proc/${entry}/fd/${fd}`);
      } catch {
        continue;
      }
      const inode = /^socket:\[(\d+)\]$/.exec(target)?.[1];
      if (inode && inodes.has(inode)) {
        pids.push(Number(entry));
        break;
      }
    }
  }
  return pids;
}

/** The process group of `pid`, or undefined once it has exited. */
export function groupOf(pid: number): number | undefined {
  const result = spawnSync("ps", ["-o", "pgid=", "-p", String(pid)], { encoding: "utf8" });
  const group = Number(result.stdout.trim());
  return result.status === 0 && group > 0 ? group : undefined;
}

/** What `pid` runs, for a message; empty once it has exited. */
export function commandOf(pid: number): string {
  const result = spawnSync("ps", ["-o", "command=", "-p", String(pid)], { encoding: "utf8" });
  return result.status === 0 ? result.stdout.trim() : "";
}

/** Whether `pid` still runs. */
export function alive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    // EPERM: it runs, as another user.
    return (error as NodeJS.ErrnoException).code === "EPERM";
  }
}
