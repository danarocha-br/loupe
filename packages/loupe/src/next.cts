// `withLoupe(nextConfig, { adaptList })`: the `next.config.ts` wrapper.
//
// It returns Next's phase function and adds the loader only for
// `next dev`. Every other phase gets the config untouched, because `next build`
// serialises `turbopack.rules`, loader path included, into
// `.next/required-server-files.json` even when the rule's condition never fires.
//
// That phase check, with `LOUPE=0`, is the one place that decides whether Loupe runs.
// Under `next dev`, `env` carries the decision as `LOUPE_SWITCH`, which Next inlines
// into the bundles: `<LoupeMount />` loads the Toolbar only when it is "on".
// `LOUPE=0 next dev` sets it "off" and nothing else, so it gets no loader, the mount
// folds to its stub (no Toolbar chunk), and the runtime makes no `window.__loupe`: an
// Adapter imported directly renders its component as it is. Left unset, the flag
// would be read at runtime and the Toolbar's chunk still compiled.
//
// The loader is registered for both bundlers: a Turbopack rule, and a webpack rule
// for `next dev --webpack`. Registering only the first left webpack running with
// no anchors and no error, so the Toolbar found nothing to pick.

import { readFileSync, realpathSync } from "node:fs";
import path from "node:path";

/** Next's `PHASE_DEVELOPMENT_SERVER`, inlined so Loupe needs no `next` import. */
export const PHASE_DEVELOPMENT_SERVER = "phase-development-server";
export const LOADER_RULE = "*.tsx";
/**
 * The `env` key that tells the mount and the runtime whether Loupe runs, "on" or "off".
 * They spell out `process.env.LOUPE_SWITCH`, as Next needs to inline it.
 */
export const SWITCH_ENV = "LOUPE_SWITCH";
/**
 * The `env` key that carries the app's `allowedDevOrigins` to the Toolbar's Server
 * Actions, as JSON: the hosts beside localhost they answer a page on
 * (`toolbar/server-guard.ts`, which spells out `process.env.LOUPE_DEV_HOSTS`).
 */
export const DEV_HOSTS_ENV = "LOUPE_DEV_HOSTS";

export type LoupeOptions = {
  /** Path of the Product layer's `adapt-list.json`, absolute or from the cwd. */
  adaptList: string;
  /**
   * Repo root the adapt list's paths are relative to. Default: the root the `loupe` CLI takes, found from the adapt
   * list's folder: the nearest workspace file above it (a `pnpm-workspace.yaml` that lists packages before a `package.json` with
   * `workspaces`), else the top of the git repository.
   */
  root?: string;
};

// Structural, so Next's own `NextConfig` interface fits without Loupe importing it.
type WebpackHook = (webpackConfig: any, context: any) => any;
type Config = {
  turbopack?: { rules?: object };
  webpack?: WebpackHook | null;
  env?: Record<string, string | undefined>;
  allowedDevOrigins?: string[];
};
type ConfigFunction<C> = (phase: string, context: unknown) => C | Promise<C>;

export function withLoupe<C extends Config>(
  config: C | ConfigFunction<C>,
  options: LoupeOptions,
): (phase: string, context?: unknown) => Promise<C> {
  return async (phase, context) => {
    const base = typeof config === "function" ? await config(phase, context) : await config;
    if (phase !== PHASE_DEVELOPMENT_SERVER) return base;
    if (process.env.LOUPE === "0") return { ...base, env: { ...base.env, [SWITCH_ENV]: "off" } };

    const adaptList = path.resolve(options.adaptList);
    const root = realpathSync(path.resolve(options.root ?? (await defaultRoot(path.dirname(adaptList)))));
    // The Toolbar's notices read the Product layer through a Server Action. Its actions
    // answer a page on localhost, and on the hosts the app already lists for Next itself.
    const env = {
      ...base.env,
      [SWITCH_ENV]: "on",
      LOUPE_ROOT: root,
      LOUPE_ADAPT_LIST: adaptList,
      LOUPE_APP: process.cwd(),
      // Next rejects a config whose list isn't one; this just never throws before it does.
      [DEV_HOSTS_ENV]: JSON.stringify(Array.isArray(base.allowedDevOrigins) ? base.allowedDevOrigins : []),
    };

    const { formatOf, generateCommand, writeAgainCommand } = await import("./layer-status.js");
    const { formatNotice, missingLayerAdvice } = await import("./format-notice.js");
    const { parseAdaptList } = await import("./adapt-list.js");

    // A Product layer the loader can't read fails startup: dropping the rule,
    // or handing every file back untouched from the start, broke Turbopack's persistent
    // cache on orbix-ai. A missing one names the command that writes it again,
    // one in another format the command that rewrites it. Whether the loader's
    // dependency on a missing adapt-list.json makes starting safe has not been checked on a real app.
    let text: string;
    try {
      text = readFileSync(adaptList, "utf8");
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
      const command = writeAgainCommand({ root, adaptList, app: env.LOUPE_APP });
      throw new Error(`withLoupe: ${adaptList} is missing. ${missingLayerAdvice(command)}`, { cause: error });
    }
    const format = formatOf(text);
    let notice: string | null = null;
    if (format) {
      const command = generateCommand({ root, adaptList, app: env.LOUPE_APP });
      notice = `${formatNotice(format, command)} ${command.text}`;
    }
    try {
      parseAdaptList(text, adaptList);
    } catch (error) {
      if (notice) throw new Error(`withLoupe: ${notice}`, { cause: error });
      throw error;
    }
    if (notice) console.error(`[loupe] ${notice}`);

    // Next sets TURBOPACK for a Turbopack run and leaves it unset under `--webpack`. Only
    // a Turbopack run reads `turbopack.rules`, so only there can a host's own `*.tsx`
    // rule conflict with ours; a webpack run leaves the host's Turbopack rules as they are.
    const turbopack = Boolean(process.env.TURBOPACK);
    const rules = base.turbopack?.rules ?? {};
    if (turbopack && LOADER_RULE in rules) {
      throw new Error(
        `withLoupe: turbopack.rules already has a "${LOADER_RULE}" rule, and Loupe will not merge into it.`,
      );
    }
    const loader = { loader: path.join(__dirname, "loader.cjs"), options: { root, adaptList } };
    return {
      ...base,
      env,
      turbopack: {
        ...base.turbopack,
        rules: {
          ...rules,
          ...(LOADER_RULE in rules
            ? {}
            : {
                [LOADER_RULE]: {
                  // Design-system packages linked from the workspace are not foreign,
                  // so their own call sites are anchored too.
                  condition: { all: ["development", { not: "foreign" }] },
                  loaders: [loader],
                },
              }),
        },
      },
      webpack(webpackConfig: any, context: any) {
        // The host's own hook first; its result is the config we extend.
        const hosted = base.webpack ? base.webpack(webpackConfig, context) : webpackConfig;
        const next = hosted ?? webpackConfig;
        next.module ??= {};
        next.module.rules ??= [];
        next.module.rules.push({
          test: /\.tsx$/,
          // "pre" so the loader reads the source before Next's own transforms, as
          // Turbopack runs it. Webpack resolves workspace symlinks to real paths,
          // so a linked design system is outside node_modules and is anchored too.
          // (A host hook that sets `resolve.symlinks: false` keeps the linked path, which
          // is inside node_modules, and that package's own call sites go unanchored.)
          enforce: "pre",
          exclude: /[\\/]node_modules[\\/]/,
          use: [loader],
        });
        return next;
      },
    };
  };
}

/**
 * The CLI's own rule (`repoRootAbove`, ADR 0015), so `withLoupe` and `loupe` read one Product layer against one
 * root. Imported when asked, as everything else here that isn't CommonJS.
 */
async function defaultRoot(from: string): Promise<string> {
  const { repoRootAbove } = await import("./compat/repo.js");
  const root = repoRootAbove(from);
  if (root === undefined) throw new Error(`withLoupe: no workspace file or git repository above ${from}; pass { root }.`);
  return root;
}
