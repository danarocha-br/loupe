// The Product layer package `init` creates: `packages/loupe` as
// `@repo/loupe`. `generate` fills `adapters/`, `meta/` and `adapt-list.json`;
// `init` writes only the package's own entry points.

import { NPM_PACKAGE, PRODUCT_LAYER } from "../names.js";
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

const NOTE = "Written by loupe init. Edit nothing here: loupe init and loupe generate own this package.";

/** Paths relative to the Product layer, mapped to their exact bytes. */
export function productLayerFiles(input: ProductLayerInput): Map<string, string> {
  const pkg = {
    name: PRODUCT_LAYER.name,
    version: "0.0.0",
    private: true,
    description: NOTE,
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
    ["next.js", nextModule()],
    [
      "next.d.ts",
      [
        `// ${NOTE}`,
        "export declare function withLoupe<C extends object>(",
        "  config: C | ((phase: string, context: unknown) => C | Promise<C>),",
        "): (phase: string, context?: unknown) => Promise<C>;",
        "",
      ].join("\n"),
    ],
    [
      "mount.tsx",
      [`"use client";`, "", `// ${NOTE}`, `export { LoupeMount } from "${NPM_PACKAGE}/mount";`, ""].join("\n"),
    ],
    [
      `${OFF_MOUNT}.tsx`,
      [
        `"use client";`,
        "",
        `// ${NOTE}`,
        `// What next.js puts in the mount's place under \`next dev\` when ${NPM_PACKAGE} isn't installed.`,
        "export function LoupeMount() {",
        "  return null;",
        "}",
        "",
      ].join("\n"),
    ],
  ]);
}

/**
 * `next.js`: CommonJS, which Next's config loads by `require` and by `import` alike. It checks the phase before it loads
 * Loupe, whose own `withLoupe` checks it again, so every other phase requires nothing of it, and starts without it.
 *
 * Under `next dev` with Loupe missing, the layout still imports the mount, so its module is swapped for the empty one
 * in both bundlers: without that the server starts and every page fails. Only Loupe itself missing is caught: its
 * package.json is looked for first, and it is loaded outside the `try`, so a broken copy still throws.
 */
function nextModule(): string {
  return `// ${NOTE}
const path = require("node:path");

const DEV = "${PHASE_DEVELOPMENT_SERVER}";

/** Whether the line below was printed: Next can load the config more than once. */
let said = false;

/** Wraps the app's Next config. Loads Loupe, and adds its loader, under \`next dev\` only. */
exports.withLoupe = (config) => async (phase, context) => {
  if (phase === DEV && installed()) {
    const loupe = require("${NPM_PACKAGE}/next");
    return loupe.withLoupe(config, { adaptList: path.join(__dirname, "adapt-list.json") })(phase, context);
  }
  const app = typeof config === "function" ? await config(phase, context) : config;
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

/** The app's config, with an empty mount where the missing package's would be. */
function withoutToolbar(app) {
  if (!said) console.warn("${MISSING_LOUPE}");
  said = true;
  return {
    ...app,
    turbopack: {
      ...app.turbopack,
      resolveAlias: { ...app.turbopack?.resolveAlias, "${NPM_PACKAGE}/mount": "${PRODUCT_LAYER.name}/${OFF_MOUNT}" },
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
`;
}
