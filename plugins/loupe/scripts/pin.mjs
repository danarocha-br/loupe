// The one Loupe release this plugin release installs, never "latest": the CLI
// that writes the Product layer must match the runtime that reads it.
// `test/plugin.test.mjs` keeps these equal to the CLI's own, in
// `packages/loupe/src/names.ts`, `src/layer-place.ts` and `packages/loupe/package.json`.

export const LOUPE_PACKAGE = "@danarocha/loupe";
export const LOUPE_VERSION = "0.2.0";

/** Where `loupe init` writes the Product layer and its ledger in a workspace, relative to the repo root. */
export const PRODUCT_LAYER = "packages/loupe";
export const PRODUCT_LAYER_PACKAGE = "@repo/loupe";
export const LEDGER = `${PRODUCT_LAYER}/loupe.ledger.json`;

/** Where it writes them in a single app, a repo with no workspace: a folder beside the Next config, and no package. */
export const APP_FOLDER = "loupe";
export const APP_FOLDER_LEDGER = `${APP_FOLDER}/loupe.ledger.json`;
/** What each file `loupe init` writes into that folder says of itself. */
export const APP_FOLDER_NOTE = "Written by loupe init. Edit nothing here: loupe init and loupe generate own this folder.";
