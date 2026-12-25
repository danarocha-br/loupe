// npm, behind the Package manager (`package-manager.ts`). Every command runs from the repo root: npm takes the
// workspace to act in as `-w`, and runs a bin in that workspace's folder, as pnpm's `-C` does.

import type { DetectedPackageManager } from "../compat/repo.js";
import type { PackageManager } from "./package-manager.js";

const ROOT = ".";
const SHRINKWRAP = "npm-shrinkwrap.json";

export const npm: PackageManager = {
  name: "npm",
  lockfile: "package-lock.json",
  hoists: true,
  // The one command, whatever it is for: `npm install` rewrites the lockfile under CI too. Only `npm ci` freezes it.
  install: () => ({ argv: ["npm", "install"], cwd: ROOT }),
  // `--no`: a bin that isn't installed is an error. Without it npm offers to fetch a package of the bin's name, and
  // the registry's `loupe` is somebody else's.
  runBin: (app, bin, args) => ({ argv: ["npm", "exec", "--no", ...(app === ROOT ? [] : ["-w", app]), "--", bin, ...args], cwd: ROOT }),
  // npm refuses the `workspace:` protocol. `*` links the workspace's own copy whatever its version is, a prerelease
  // or none included, so what the app writes for its other packages doesn't matter.
  workspaceRange: () => "*",
};

/** npm where the root holds an `npm-shrinkwrap.json`: npm then reads and rewrites that, and no `package-lock.json`. */
const npmWithShrinkwrap: PackageManager = { ...npm, lockfile: SHRINKWRAP };

/** npm's adapter for a repo whose root holds `signs`. */
export function npmFor(signs: DetectedPackageManager["signs"]): PackageManager {
  return signs.some((sign) => sign.file === SHRINKWRAP) ? npmWithShrinkwrap : npm;
}
