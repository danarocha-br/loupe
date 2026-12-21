#!/usr/bin/env node
// PreToolUse guard against drift: Claude doesn't edit Loupe's Product layer by hand.
// `loupe init` and `loupe generate` write it and record each file's hash, so a hand
// edit reads as drift and `loupe remove` leaves it behind. An edit inside the layer by
// Edit, MultiEdit, Write or NotebookEdit is denied, and the reason points at `generate`. Anything else: exit 0, print
// nothing.
//
// It is a guard against a mistake, not a security boundary: it sees Claude's edit
// tools only (a shell command can still write there), and it lets the edit through
// whenever it can't decide, bad input included.

import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { findRoot, isInside, realish } from "./ledger.mjs";
import { LEDGER, PRODUCT_LAYER_PACKAGE } from "./pin.mjs";

const LEDGER_FILE = path.posix.basename(LEDGER);

/** A Product layer is a directory holding the ledger, or the Product-layer package. */
function isLayer(dir) {
  if (existsSync(path.join(dir, LEDGER_FILE))) return true;
  try {
    return JSON.parse(readFileSync(path.join(dir, "package.json"), "utf8")).name === PRODUCT_LAYER_PACKAGE;
  } catch {
    return false;
  }
}

/**
 * The Product layer that contains `file` (absolute), if any. It looks from the file's folder up to the repo root
 * (the nearest pnpm-workspace.yaml, as the runner finds it) and no further, so a ledger or package in a folder above
 * the repo is not this repo's layer. Outside a pnpm workspace there is no Product layer.
 */
export function productLayerOf(file) {
  let dir;
  try {
    dir = path.dirname(realish(file));
  } catch {
    // A symlink on the way leads nowhere: judge the path as written.
    dir = path.dirname(path.resolve(file));
  }
  const root = findRoot(dir);
  if (root === undefined) return undefined;
  for (;;) {
    if (isLayer(dir)) return dir;
    if (dir === root || !isInside(root, dir)) return undefined;
    dir = path.dirname(dir);
  }
}

/** The PreToolUse answer for one hook input, or undefined to allow. */
export function decide(input) {
  const toolInput = input?.tool_input ?? {};
  let file = toolInput.file_path ?? toolInput.notebook_path;
  if (typeof file !== "string" || file === "") return undefined;
  if (!path.isAbsolute(file)) file = path.join(String(input.cwd ?? process.cwd()), file);
  const layer = productLayerOf(file);
  if (!layer) return undefined;
  const runner = path.join(path.dirname(fileURLToPath(import.meta.url)), "loupe.mjs");
  const reason =
    `${file} is in Loupe's Product layer (${layer}). loupe init and loupe generate write it and record each ` +
    "file's hash, so a hand edit reads as drift and loupe remove leaves it behind. Don't edit it: change the " +
    `component's source instead, then run \`node "${runner}" generate\` from the repo root to rewrite the ` +
    "layer. To check what is stale or drifted first, run the loupe doctor skill.";
  return {
    hookSpecificOutput: { hookEventName: "PreToolUse", permissionDecision: "deny", permissionDecisionReason: reason },
  };
}

async function main() {
  let text = "";
  for await (const chunk of process.stdin) text += chunk;
  const answer = decide(JSON.parse(text));
  if (answer) process.stdout.write(`${JSON.stringify(answer)}\n`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  // The guard never blocks anything by crashing.
  main()
    .catch(() => {})
    .finally(() => {
      process.exitCode = 0;
    });
}
