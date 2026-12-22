// What `loupe locate` reads of the repo (ADR 0013): files inside it, and only those.
// A path in a Proposal that is absolute, has `..` in it, or leads out through a link
// refuses the whole Proposal, by the containment rule `init` and `remove` use
// (`leadsOut`, `linksOut`): Loupe never writes such a path, so the Proposal isn't
// one it wrote, and a report on the rest would look like a checked one. A source file
// it reads is a regular file of 1 MiB at most.

import { existsSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { leadsOut } from "../adapt-list.js";
import { parseCallSiteId } from "../call-site.js";
import { linksOut } from "../compat/setup.js";
import { quotedLine } from "../proposal/strings.js";
import type { Proposal } from "../proposal/types.js";

/** The most a source file `loupe locate` reads can be, in bytes. */
const SOURCE_MAX_BYTES = 1024 * 1024;

/** Why `loupe locate` doesn't read a source file that is there. */
export type Unread = { unread: string };

type Named = { at: string; path: string };

/** The path an anchor names, when it is a call site's: a held page change's anchor names a route instead. */
function anchored(at: string, anchor: string): Named[] {
  const key = parseCallSiteId(anchor);
  return key === null ? [] : [{ at, path: key.path }];
}

/** Every repo path a Proposal names, with the field it is in: each call site's path, and the path of every anchor. */
function namedPaths(proposal: Proposal): Named[] {
  const named: Named[] = [];
  proposal.routes.forEach((route, r) => {
    route.changes.forEach((change, c) => {
      const at = `routes[${r}].changes[${c}]`;
      change.callSites.forEach((site, s) => {
        // A call site held cut isn't looked up (`anchorCut`): a cut can end its path at `..`.
        if (site.anchorCut) return;
        named.push({ at: `${at}.callSites[${s}].path`, path: site.path }, ...anchored(`${at}.callSites[${s}].anchor`, site.anchor));
      });
      change.props.forEach((prop, p) => {
        for (const [s, site] of (prop.perCallSite ?? []).entries()) named.push(...anchored(`${at}.props[${p}].perCallSite[${s}].anchor`, site.anchor));
      });
      change.serverRendered.forEach((server, s) => named.push(...anchored(`${at}.serverRendered[${s}].anchor`, server.anchor)));
    });
    route.statesShown.forEach((state, s) => named.push(...anchored(`routes[${r}].statesShown[${s}].anchor`, state.anchor)));
  });
  proposal.heldForReview.forEach((held, h) => named.push(...anchored(`heldForReview[${h}].anchor`, held.anchor)));
  return named;
}

/**
 * Whether repo-relative `relative` leads out of `root`: absolute on any system, `..`
 * anywhere in it, or a link that leaves, as `init` and `remove` judge one. A path
 * whose links can't be followed counts as leaving: Loupe can't tell where it goes.
 */
function leavesRepo(root: string, relative: string): boolean {
  if (leadsOut(relative) || path.posix.isAbsolute(relative) || path.win32.isAbsolute(relative)) return true;
  if (relative.split(/[\\/]/).includes("..")) return true;
  try {
    return linksOut(root, path.join(root, relative));
  } catch {
    return true;
  }
}

/** Null when every path the Proposal names is inside `root`; else a sentence naming the first that isn't. */
export function pathOutOfRepo(proposal: Proposal, root: string): string | null {
  const out = namedPaths(proposal).find((entry) => leavesRepo(root, entry.path));
  if (out === undefined) return null;
  return `This Proposal's ${out.at} leads out of the repo: ${quotedLine(out.path)}. Loupe never writes such a path, so loupe locate reads nothing of this Proposal. Copy it again with Copy Proposal in the Loupe panel.`;
}

/** A source file's text; null when it isn't there; or why `loupe locate` won't read it. */
export function readSource(file: string): string | null | Unread {
  if (!existsSync(file)) return null;
  try {
    const stats = statSync(file);
    if (!stats.isFile()) return { unread: "It isn't a regular file, so Loupe doesn't read it." };
    if (stats.size > SOURCE_MAX_BYTES) return { unread: `It is over ${SOURCE_MAX_BYTES / 1024 / 1024} MiB, more than a source file Loupe reads.` };
    return readFileSync(file, "utf8");
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    return { unread: `Loupe can't read it${code ? ` (${code})` : ""}.` };
  }
}
