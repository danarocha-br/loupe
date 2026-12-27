// The names Loupe installs under: the Product layer's package and
// directory in a workspace, its folder in a single app (ADR 0017), Loupe's own npm package, and the ledger's path.
// Which of the two an install is in is `layer-place.ts`'s to say. The commands and
// the dev server read them here. The installer plugin ships without this
// package, so it keeps its own copy in `plugins/loupe/scripts/pin.mjs`, and
// `plugins/loupe/test/plugin.test.mjs` imports this file to keep the two equal.
//
// So it imports nothing, which keeps the dev server from loading anything else
// with it, and it uses only syntax Node can strip (no enums, namespaces or
// parameter properties), so Node can run it as it is.

export const PRODUCT_LAYER = { name: "@repo/loupe", path: "packages/loupe" } as const;
/**
 * The Product layer of a single app, at the top of a repo with no workspace: a folder in the app, with no package behind
 * it, whose Adapters the app's call sites import by the alias its `next.cjs` sets up.
 */
export const APP_FOLDER = { alias: "#loupe", path: "loupe" } as const;
export const NPM_PACKAGE = "@danarocha/loupe";

const LEDGER_FILE = "loupe.ledger.json";
/** The ledger of an install in a workspace. Repo-relative, POSIX. */
export const LEDGER_PATH = `${PRODUCT_LAYER.path}/${LEDGER_FILE}`;
/** The ledger of a single app's install. */
export const APP_FOLDER_LEDGER_PATH = `${APP_FOLDER.path}/${LEDGER_FILE}`;
