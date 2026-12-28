// The Product layer `init` creates: in a workspace the package `packages/loupe`, as
// `@repo/loupe`, and in a single app the folder `loupe/` (ADR 0017). `generate` fills `adapters/`, `meta/` and
// `adapt-list.json`; `init` writes only the entry points.

import { FOLDER_NOTE, IN_APP } from "../layer-place.js";
import { APP_FOLDER, NPM_PACKAGE, PRODUCT_LAYER } from "../names.js";
import { PHASE_DEVELOPMENT_SERVER } from "../next.cjs";

export type ProductLayerInput = {
  version: string;
  /** The design system's package name, which the Adapters import; `null` for the app's own components, imported by path. */
  designSystem: string | null;
  workspaceProtocol: string;
  /** The app's own `react` and `next` ranges, so the workspace keeps one copy of each. */
  react: string;
  next: string;
};

/** The empty mount's module, which the layer exports beside the real one. */
const OFF_MOUNT = "mount-off";

/** What `next dev` says when Loupe isn't installed, once. */
export const MISSING_LOUPE = `[loupe] ${NPM_PACKAGE} isn't installed, so next dev runs without the Toolbar. Install the repo's dependencies, devDependencies included, to get it back.`;

/** What it says next, once, when Loupe was installed while it ran: Next installs a missing TypeScript itself, and Loupe with it. */
export const INSTALLED_LATE = `[loupe] ${NPM_PACKAGE} is installed now. Restart next dev to get the Toolbar.`;

const PACKAGE_NOTE = "Written by loupe init. Edit nothing here: loupe init and loupe generate own this package.";

/** The package's files: paths relative to the Product layer, mapped to their exact bytes. */
export function productLayerFiles(input: ProductLayerInput): Map<string, string> {
  const pkg = {
    name: PRODUCT_LAYER.name,
    version: "0.0.0",
    private: true,
    description: PACKAGE_NOTE,
    sideEffects: false,
    dependencies: {
      ...(input.designSystem === null ? {} : { [input.designSystem]: input.workspaceProtocol }),
      react: input.react,
    },
    // Next.js, which the app depends on itself, so it adds nothing to a production install. Loupe peers on it, and the
    // layer has to name it for a package manager to give the layer the app's copy of Loupe rather than a second one.
    peerDependencies: { next: input.next },
    // Not a peer: a package manager installs a workspace package's peers for production too (ADR 0016).
    devDependencies: { [NPM_PACKAGE]: input.version },
    // Every path the app, Next's config loader and the dev loader import from the layer, and its package.json, which
    // tools read. Node's ESM resolver adds no extension, so without it a config loaded as an ES module can't import
    // `next`.
    exports: {
      "./next": { types: "./next.d.ts", default: "./next.js" },
      "./mount": "./mount.tsx",
      [`./${OFF_MOUNT}`]: `./${OFF_MOUNT}.tsx`,
      "./adapters/*": "./adapters/*.tsx",
      // A component in a `.ts` file has its Adapter in one, which adapt-list.json names with the extension.
      "./adapters/*.ts": "./adapters/*.ts",
      "./package.json": "./package.json",
    },
  };
  return new Map([
    ["package.json", `${JSON.stringify(pkg, null, 2)}\n`],
    ["next.js", nextModule(IN_THE_PACKAGE)],
    ["next.d.ts", nextTypes(PACKAGE_NOTE)],
    [
      "mount.tsx",
      [`"use client";`, "", `// ${PACKAGE_NOTE}`, `export { LoupeMount } from "${NPM_PACKAGE}/mount";`, ""].join("\n"),
    ],
    [`${OFF_MOUNT}.tsx`, emptyMount(PACKAGE_NOTE, "next.js")],
  ]);
}

/**
 * A single app's files, in its folder. No package.json, which would make the folder a package of its own, and no mount:
 * the layout imports Loupe's. The CommonJS is `.cjs`, whatever the app's package.json says its `.js` files are.
 */
export function appFolderFiles(): Map<string, string> {
  return new Map([
    ["next.cjs", nextModule(IN_THE_FOLDER)],
    ["next.d.cts", nextTypes(FOLDER_NOTE)],
    [`${OFF_MOUNT}.tsx`, emptyMount(FOLDER_NOTE, "next.cjs")],
  ]);
}

function nextTypes(note: string): string {
  return [
    `// ${note}`,
    "export declare function withLoupe<C extends object>(",
    "  config: C | ((phase: string, context: unknown) => C | Promise<C>),",
    "): (phase: string, context?: unknown) => Promise<C>;",
    "",
  ].join("\n");
}

function emptyMount(note: string, next: string): string {
  return [
    `"use client";`,
    "",
    `// ${note}`,
    `// What ${next} puts in the mount's place under \`next dev\` when ${NPM_PACKAGE} isn't installed.`,
    "export function LoupeMount() {",
    "  return null;",
    "}",
    "",
  ].join("\n");
}

/** What tells the package's `next` module from the folder's. The rest of the two is one text. */
type NextForm = {
  /** The lines over the code. */
  head: string;
  /** Around what Loupe's own `withLoupe` returns. */
  wrap: [open: string, close: string];
  /** The empty mount, as Turbopack takes an alias's target. */
  offMount: string;
  /** More functions, after the rest. */
  more: string;
};

const IN_THE_PACKAGE: NextForm = {
  head: `// ${PACKAGE_NOTE}`,
  wrap: ["", ""],
  offMount: `${PRODUCT_LAYER.name}/${OFF_MOUNT}`,
  more: "",
};

/**
 * No package names the folder, so call sites import its Adapters by an alias, which this sets up where the loader that
 * writes those imports runs. Turbopack takes a target inside the app only as `./…`, from the app's folder; webpack takes
 * an absolute path. The app's own linter reads the folder, and its rules aren't for this file.
 */
const IN_THE_FOLDER: NextForm = {
  head: `/* eslint-disable */\n// ${FOLDER_NOTE}`,
  wrap: ["withAdapters(await ", ")"],
  offMount: `./${IN_APP.path}/${OFF_MOUNT}.tsx`,
  more: `
/** The config, with the name the app's call sites import this folder's Adapters by. */
function withAdapters(app) {
  return {
    ...app,
    turbopack: {
      ...app.turbopack,
      resolveAlias: { ...app.turbopack?.resolveAlias, "${APP_FOLDER.alias}/*": "./${IN_APP.path}/*" },
    },
    webpack(webpackConfig, options) {
      const next = app.webpack?.(webpackConfig, options) ?? webpackConfig;
      const { alias } = next.resolve;
      next.resolve.alias = Array.isArray(alias)
        ? [{ name: "${APP_FOLDER.alias}", alias: __dirname }, ...alias]
        : { ...alias, "${APP_FOLDER.alias}": __dirname };
      return next;
    },
  };
}
`,
};

/**
 * The module the app's Next config imports: CommonJS, which Next's config loads by `require` and by `import` alike. It
 * checks the phase before it loads Loupe, whose own `withLoupe` checks it again, so every other phase requires nothing
 * of it, and starts without it.
 *
 * Under `next dev` with Loupe missing, the layout still imports the mount, so its module is swapped for the empty one
 * in both bundlers: without that the server starts and every page fails. Only Loupe itself missing is caught: its
 * package.json is looked for first, and it is loaded outside the `try`, so a broken copy still throws.
 *
 * Loupe missing on the first load stays out until the process ends. Next can install it between two loads (PER-557):
 * the bundler already runs without it by then, and Node 24 remembers that the package had no package.json, so it finds
 * that file but none of what its `exports` name.
 */
function nextModule({ head, wrap: [open, close], offMount, more }: NextForm): string {
  return `${head}
const path = require("node:path");

const DEV = "${PHASE_DEVELOPMENT_SERVER}";

/** Whether Loupe was missing on an earlier load, which leaves it out of this process, installed since or not. */
let missing = false;

/** The lines printed: Next can load the config more than once. */
const said = new Set();

/** Wraps the app's Next config. Loads Loupe, and adds its loader, under \`next dev\` only. */
exports.withLoupe = (config) => async (phase, context) => {
  if (phase === DEV && !missing && installed()) {
    const loupe = require("${NPM_PACKAGE}/next");
    return ${open}loupe.withLoupe(config, { adaptList: path.join(__dirname, "adapt-list.json") })(phase, context)${close};
  }
  const app = typeof config === "function" ? await config(phase, context) : await config;
  return phase === DEV ? withoutToolbar(app) : app;
};

function installed() {
  try {
    require.resolve("${NPM_PACKAGE}/package.json");
    return true;
  } catch (error) {
    if (error.code !== "MODULE_NOT_FOUND") throw error;
    return false;
  }
}

function say(line) {
  if (!said.has(line)) console.warn(line);
  said.add(line);
}

/** The app's config, with an empty mount where the missing package's would be. */
function withoutToolbar(app) {
  say(missing && installed() ? "${INSTALLED_LATE}" : "${MISSING_LOUPE}");
  missing = true;
  return {
    ...app,
    turbopack: {
      ...app.turbopack,
      resolveAlias: { ...app.turbopack?.resolveAlias, "${NPM_PACKAGE}/mount": "${offMount}" },
    },
    webpack(webpackConfig, options) {
      const next = app.webpack?.(webpackConfig, options) ?? webpackConfig;
      const mount = path.join(__dirname, "${OFF_MOUNT}.tsx");
      const { alias } = next.resolve;
      next.resolve.alias = Array.isArray(alias)
        ? [{ name: "${NPM_PACKAGE}/mount", alias: mount }, ...alias]
        : { ...alias, "${NPM_PACKAGE}/mount": mount };
      return next;
    },
  };
}
${more}`;
}
