// What `init` guards with the dirty-tree rule: the files a run may write, and the lockfile. `init` asks the guard
// with it, and `loupe check` lists the ones with uncommitted changes in its Result, so a caller can say before the
// yes that `init` would stop (ADR 0014: the CLI alone knows that list).

import type { SetupFiles } from "../compat/setup.js";
import { uncommittedGuarded } from "../dirty-tree.js";
import type { LayerPlace } from "../layer-place.js";
import type { PackageManager } from "../package-manager/package-manager.js";
import { touchPoints } from "./touch-points/list.js";

/** The files whose uncommitted changes stop `init`: what it may write, and the lockfile, where the repo has a Package manager to name it. */
export function protectedPaths(
  packageManager: Pick<PackageManager, "lockfile"> | null,
  files: SetupFiles,
  version: string,
  place: LayerPlace,
): string[] {
  // Without the app, only the touch points at the root are known yet.
  const points = touchPoints({ ...files, place, version, workspaceProtocol: "" });
  return [...(packageManager ? [packageManager.lockfile] : []), `${place.path}/`, ...points.map((t) => t.file)];
}

/**
 * The install's files git has as uncommitted: what is left to commit after `init` writes. The lockfile is left out, for
 * the caller to name. Empty where git can't say.
 */
export function uncommittedInstall(root: string, files: SetupFiles, version: string, place: LayerPlace): string[] {
  return (uncommittedGuarded(root, protectedPaths(null, files, version, place)) ?? []).filter((file) => !file.includes("/node_modules/"));
}
