// Who reads each token: the owners (a primitive, the surface) whose `.css` writes
// `var(--name)`, or whose `.ts` reads it from its token object (`SPACE.sm`). Read from the
// files' text, comments left out, so a new use shows up with no list to keep.
//
// Never shipped, nothing from Loupe.

import { type TokenBlock, UI_BLOCKS } from "./docs.js";

/** A file that may read tokens, and whose it is: `Button`. */
export type OwnedSource = { owner: string; text: string };

/** Block comments, and line comments that aren't a URL's `//`. */
const uncommented = (text: string) => text.replace(/\/\*[\s\S]*?\*\//g, " ").replace(/(^|[^:])\/\/.*$/gm, "$1");

/** The tokens one file reads, by name. */
function reads(text: string, blocks: readonly TokenBlock[]): string[] {
  const code = uncommented(text);
  const found = [...code.matchAll(/var\(\s*--([\w-]+)/g)].map((match) => match[1] as string);
  for (const block of blocks) {
    for (const match of code.matchAll(new RegExp(`\\b${block.object}(?:\\.(\\w+)|\\["([\\w-]+)"\\])`, "g"))) {
      found.push(block.property((match[1] ?? match[2]) as string));
    }
  }
  return found;
}

/** Each token's owners, by the token's name, in name order. A token nobody reads has no entry. */
export function tokenUsage(sources: readonly OwnedSource[], blocks: readonly TokenBlock[] = UI_BLOCKS): Map<string, string[]> {
  const owners = new Map<string, Set<string>>();
  for (const { owner, text } of sources) {
    for (const name of reads(text, blocks)) owners.set(name, (owners.get(name) ?? new Set()).add(owner));
  }
  return new Map([...owners].map(([name, set]) => [name, [...set].sort()]));
}
