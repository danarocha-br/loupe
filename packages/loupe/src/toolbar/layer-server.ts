"use server";

// The Product layer's status for the Toolbar's notices. The browser
// can't hash files, so this Server Action does it on the dev server. `withLoupe`
// hands over the paths it already resolved, under `next dev` only.
//
// Only the Toolbar imports this module, and the Toolbar reaches the page through
// `<LoupeMount />`'s development-only import, so a production build holds neither.

import { missingLayerAdvice } from "../format-notice.js";
import { type LayerStatus, readLayerStatus } from "../layer-status.js";
import { refusal } from "./server-guard.js";
import { warnOnce } from "./warn-once.js";

/** A string only this module holds: `loupe doctor --build` looks for it to prove the action stayed out. */
const MARKER = "loupe-layer-status";

/**
 * Null when `withLoupe` isn't active, so there is no Product layer to read, for a call
 * `server-guard.ts` refuses, and when the read fails for a reason the Toolbar can't
 * act on. A Product layer that went missing is a status of its own: the Toolbar says
 * so, and this says it once in the terminal, for the life of the dev server like
 * every `warnOnce`.
 */
export async function readProductLayerStatus(): Promise<LayerStatus | null> {
  if (await refusal()) return null;
  const root = process.env.LOUPE_ROOT;
  const adaptList = process.env.LOUPE_ADAPT_LIST;
  const app = process.env.LOUPE_APP;
  if (!root || !adaptList || !app) return null;
  try {
    const status = readLayerStatus({ root, adaptList, app });
    if (status.missing) warnOnce(`[loupe] ${MARKER}: ${adaptList} is missing. ${missingLayerAdvice(status.command)}`);
    return status;
  } catch (error) {
    warnOnce(`[loupe] ${MARKER}: ${error instanceof Error ? error.message : String(error)}`);
    return null;
  }
}
