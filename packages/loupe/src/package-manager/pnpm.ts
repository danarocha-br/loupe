// pnpm, behind the Package manager (`package-manager.ts`). Every command runs from the repo root: pnpm takes the
// folder to act in as `-C`, so a command printed for a person needs no `cd`.

import type { PackageManager } from "./package-manager.js";

const ROOT = ".";

export const pnpm: PackageManager = {
  name: "pnpm",
  lockfile: "pnpm-lock.yaml",
  // pnpm defaults to a frozen lockfile under CI, which would refuse the change the install is run to make.
  install: ({ rewritesLockfile = false } = {}) => ({
    argv: ["pnpm", "install", ...(rewritesLockfile ? ["--no-frozen-lockfile"] : [])],
    cwd: ROOT,
  }),
  runBin(app, bin, args) {
    const folder = app.split("/").filter((part) => part !== "" && part !== ".").join("/");
    return { argv: ["pnpm", ...(folder === "" ? [] : ["-C", folder]), "exec", bin, ...args], cwd: ROOT };
  },
  runRelease: (name, version, args) => ({ argv: ["pnpm", "dlx", `${name}@${version}`, ...args], cwd: ROOT }),
  // The app's own habit, else any version of the workspace's copy.
  workspaceRange: (used) => used ?? "workspace:*",
};
