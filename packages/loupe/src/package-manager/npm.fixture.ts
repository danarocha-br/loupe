// A made-up npm adapter, for the tests that prove a caller asks the Package manager for its commands and words
// rather than spelling pnpm's by hand (ADR 0015). Its flags are its own, not npm's.

import type { PackageManager } from "./package-manager.js";

export const fakeNpm: PackageManager = {
  name: "npm",
  lockfile: "package-lock.json",
  install: ({ rewritesLockfile = false } = {}) => ({ argv: ["npm", "install", ...(rewritesLockfile ? ["--rewrite"] : [])], cwd: "." }),
  runBin: (app, bin, args) => ({ argv: ["npm", "exec", "-w", app, "--", bin, ...args], cwd: "." }),
  runRelease: (name, version, args) => ({ argv: ["npx", `${name}@${version}`, ...args], cwd: "." }),
  workspaceRange: () => "*",
};

type PackageManagerModule = typeof import("./package-manager.js");

/** The Package manager module with `fakeNpm` behind a repo that says npm: what a test's `vi.mock` of it returns. */
export function withFakeNpm(real: PackageManagerModule): PackageManagerModule {
  return { ...real, packageManagerFor: (detected) => (detected.name === "npm" ? fakeNpm : real.packageManagerFor(detected)) };
}
