// The links on the way to a path a command is about to write or delete. A write follows a link, so each command that
// writes asks here first, and says which link it stopped at.

import { existsSync, lstatSync } from "node:fs";
import path from "node:path";
import { realInside } from "./compat/setup.js";

/**
 * Every link on the way from `root` down to `file`, `file` itself included, each named from `root`, outermost first.
 * `file` is relative to `root`, with forward slashes, and needn't exist: the walk ends at the first part that isn't
 * there. `root` is taken as it is, a link or not.
 */
export function linksOnTheWay(root: string, file: string): string[] {
  const links: string[] = [];
  let at = "";
  for (const part of file.split("/")) {
    if (part === "" || part === ".") continue;
    at = path.posix.join(at, part);
    const stat = lstatSync(path.join(root, at), { throwIfNoEntry: false });
    if (stat === undefined) break;
    if (stat.isSymbolicLink()) links.push(at);
  }
  return links;
}

/**
 * The first link on the way to `file` that leads out of `root`, or to nothing: a write through one of those makes a
 * file wherever it points. Undefined when every link stays inside.
 */
export function linkLeadingOut(root: string, file: string): string | undefined {
  return linksOnTheWay(root, file).find((link) => {
    const abs = path.join(root, link);
    return !existsSync(abs) || realInside(root, abs) === null;
  });
}
