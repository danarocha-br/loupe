// The links on the way to a path a command is about to write or delete. A write follows a link, so a command asks here
// before it writes in the Product layer or in `meta`'s output folder, and says which link it stopped at. A touch point's
// file is asked about whole, with `linksOut`.

import { existsSync, lstatSync, type Stats } from "node:fs";
import path from "node:path";
import { realInside } from "./compat/setup.js";

/**
 * Every link on the way from `root` down to `file`, `file` itself included, each named from `root`, outermost first.
 * `file` is relative to `root`, with forward slashes, and needn't exist: the walk ends at the first part that can't be
 * reached. `root` is taken as it is, a link or not.
 */
export function linksOnTheWay(root: string, file: string): string[] {
  const links: string[] = [];
  let at = "";
  for (const part of file.split("/")) {
    if (part === "" || part === ".") continue;
    at = path.posix.join(at, part);
    const stat = statOf(path.join(root, at));
    if (stat === undefined) break;
    if (stat.isSymbolicLink()) links.push(at);
  }
  return links;
}

/** What is at `abs` itself, or undefined for nothing: nor is there anything past a file, or a link to itself. */
function statOf(abs: string): Stats | undefined {
  try {
    return lstatSync(abs, { throwIfNoEntry: false });
  } catch (error) {
    const { code } = error as NodeJS.ErrnoException;
    if (code === "ENOTDIR" || code === "ELOOP") return undefined;
    throw error;
  }
}

/**
 * The first link on the way to `file` that leads out of `inside`, or to nothing: a write through one of those makes a
 * file wherever it points. Undefined when every link stays inside. `inside` is `root`, or a folder that holds it.
 */
export function linkLeadingOut(root: string, file: string, inside = root): string | undefined {
  return linksOnTheWay(root, file).find((link) => {
    const abs = path.join(root, link);
    return !existsSync(abs) || realInside(inside, abs) === null;
  });
}
