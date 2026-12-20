// The workbenches' dev server (ADR 0011, 0012): `@loupe/ui`'s and `@loupe/patterns`' both
// take their config from here, `@loupe/ui/workbench/vite`, with their own React Compiler
// and port, and the `stylesheet.ts` beside their `index.html`. Never built, never shipped: `dist` is the packages' own
// `vite.config.ts`, which has neither of the two things added here.
//
// An edit keeps the page as it was, an open Collapsible, a Popover or a focused chip included:
// - a component's `.tsx` takes React Refresh (`@vitejs/plugin-react`): the components it
//   exports render again with their state. A module that exports a function or a hook
//   beside its components (Button's `variantAttributes`, the Announcer's hooks) isn't one
//   React Refresh can update, and reloads the page;
// - a `.css` the stylesheet is made of reaches no module at all. The stylesheet is one
//   string assembled from every `.css` (`stylesheet()`), so the server builds it again
//   and sends it (`STYLESHEET_EVENT`), and the shell hands it to the surfaces, which swap
//   their adopted sheet in place (`adoptStylesheet`). Nothing renders but the shell.
//   The event carries each changed `.css`'s text too, for the shell's store (`inspect/store.ts`).
// - a package's states, or the patterns' sample data, draw again in place (`main.tsx`).
// - a `tokens.ts` Save wrote (`save.ts`), as it wrote it, sends the stylesheet the same way, and
//   the shell's store takes the file's text from Save's "saved" event.
// Anything else (a token edited by hand, the shell's own page CSS) reloads the page, as before.
//
// And each `<Example>` in a states file is given its own children's JSX for View code
// (`exampleCode`, `example-code.ts`); the isolated view's Part panel opens a file in the
// editor by its path from the repository's root (`openFromRepository`); and a Save writes a
// frame's tweaks into their files, `POST /__loupe/save` (`saveTweaks`, `save.ts`).

import { realpathSync } from "node:fs";
import { isAbsolute, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { isRunnableDevEnvironment, type Plugin, type PluginOption, type UserConfig } from "vite";
import { withExampleCode } from "./example-code.js";
import { saveTweaks, slashed, type WorkbenchServer, workbenchServer } from "./save.js";
import { STYLESHEET_EVENT, type StylesheetUpdate } from "./shell/hot.js";

export type WorkbenchConfig = {
  /** The workbench's folder: its `index.html`, and its `stylesheet.ts`, which exports `WORKBENCH_STYLESHEET`. */
  root: string;
  /** The package's own React Compiler, as its build runs it (`reactCompiler()`). */
  compiler: PluginOption;
  port: number;
};

/** A workbench's dev server: the build's React Compiler and JSX, React Refresh, the stylesheet swapped in place, and Save. */
export function workbenchConfig({ root, compiler, port }: WorkbenchConfig): UserConfig {
  // The stylesheet's builds and Save's engine take turns on one module runner, and the stylesheet takes Save's own `tokens.ts` in place.
  const shared = workbenchServer();
  return {
    root,
    plugins: [exampleCode(), react(), compiler, swapStylesheet(join(root, "stylesheet.ts"), shared), saveTweaks(shared, REPOSITORY), openFromRepository()],
    oxc: { include: /\.[cm]?tsx?$/, jsx: { runtime: "automatic" } },
    // Strict: each links to the other by port (`ports.ts`), so one that moved to a free port would link the wrong way.
    server: { port, strictPort: true },
  };
}

/** The repository's root: this file is in `packages/ui/workbench/`. */
const REPOSITORY = fileURLToPath(new URL("../../../", import.meta.url));

/** Vite's own open-in-editor, which opens `?file=<path>:<line>`. */
const OPEN_IN_EDITOR = "/__open-in-editor";

/**
 * Vite opens a file in the editor (`/__open-in-editor?file=…`) by a path from its working folder,
 * the package's. The Part panel names files from the repository's root (`packages/ui/src/tokens.ts:12`),
 * the same from either workbench: this makes such a path whole before Vite's own handler reads it.
 */
export function openFromRepository(): Plugin {
  return {
    name: "loupe:workbench-open-in-editor",
    apply: "serve",
    configureServer(server) {
      server.middlewares.use((request, _response, next) => {
        const url = request.url ?? "";
        if (!url.startsWith(`${OPEN_IN_EDITOR}?`)) return next();
        const parsed = new URL(url, "http://workbench");
        const file = parsed.searchParams.get("file");
        if (file && !isAbsolute(file) && !file.startsWith("file://")) {
          parsed.searchParams.set("file", resolve(REPOSITORY, file));
          request.url = `${parsed.pathname}${parsed.search}`;
        }
        next();
      });
    },
  };
}

/** A workbench's states file: where its pages' examples are written. */
const STATES = /\/workbench\/states\/[^/]+\.tsx$/;

/** Gives each `<Example>` in a states file its children's JSX, before React's plugin compiles it. */
export function exampleCode(): Plugin {
  return {
    name: "loupe:workbench-example-code",
    enforce: "pre",
    transform(code, id) {
      if (!STATES.test(id.split("?")[0] as string) || !code.includes("<Example")) return;
      const out = withExampleCode(code, id);
      return out === code ? undefined : { code: out, map: null };
    },
  };
}

/** What every workbench's `stylesheet.ts` exports. */
type StylesheetModule = { WORKBENCH_STYLESHEET: string };

/** What the stylesheet's plugin gives its tests to wait on. */
export type StylesheetApi = {
  /**
   * The first build, started as the server starts (`configureServer`): settled once it has finished, and
   * what every update is weighed against is set, or once it has failed (it warns, and leaves nothing to weigh
   * against). Null before the server has started, and for good where its SSR environment can't run modules.
   */
  firstBuild(): Promise<void> | null;
};

/**
 * Sends the stylesheet again when a `.css` it is made of changes, in place of the update
 * Vite would make: the `.css` modules reach the page only through modules no update can
 * stop at (`styles.ts`, the surface), so Vite would reload it. The server's own module
 * runner builds the stylesheet, from the same sources and plugins as the page's, on the
 * runner's turn it shares with Save (`shared`).
 *
 * Whether a `.css` is part of the stylesheet is read from the stylesheet itself: one that
 * leaves it as it was (the shell's `workbench.css`, which the patterns' stylesheet module
 * loads through the shell without using) gets Vite's own update. Saves close together build
 * in turn, and only the latest build is sent, so an older one never lands after a newer;
 * it carries every changed `.css`'s text since the last one sent.
 *
 * A `tokens.ts` is taken in place only while its text is one Save wrote (`shared.written`): the
 * shell's store reads its values anew from Save's "saved" event. Any other edit of it reloads.
 */
export function swapStylesheet(file: string, shared: WorkbenchServer, repository: string = REPOSITORY): Plugin<StylesheetApi> {
  let build: (() => Promise<string>) | null = null;
  let firstBuild: Promise<void> | null = null;
  let sent: string | null = null;
  let latest = 0;
  /** Each changed `.css`'s text by repository path, until a stylesheet event carries it. */
  const pending = new Map<string, string>();
  /** The repository as Vite's watcher names files: real, with forward slashes. */
  let root: string | null = null;
  const repoPath = (changed: string) => {
    root ??= realpathSync(repository);
    const path = slashed(relative(root, changed));
    return path.startsWith("../") || isAbsolute(path) ? null : path;
  };
  return {
    name: "loupe:workbench-stylesheet",
    apply: "serve",
    api: { firstBuild: () => firstBuild },
    configureServer(server) {
      const runner = server.environments.ssr;
      if (!isRunnableDevEnvironment(runner)) return;
      // One build at a time: each starts once the one before, or Save's engine, has finished.
      build = () =>
        shared.turn(async () => {
          runner.runner.clearCache();
          return ((await runner.runner.import(file)) as StylesheetModule).WORKBENCH_STYLESHEET;
        });
      // Built once as the server starts: what the page draws, and the graph of the `.css` files it is made of.
      firstBuild = build().then(
        (css) => {
          sent = css;
        },
        (error: unknown) => server.config.logger.warn(`[workbench] the stylesheet won't swap in place: ${String(error)}`),
      );
    },
    async hotUpdate({ file: changed, server, read, timestamp }) {
      if (!build) return;
      const css = changed.endsWith(".css");
      // A `tokens.ts` Save wrote, as it wrote it: in place, whatever loads it. Its text reaches the page in the "saved" event.
      const own = !css && changed.endsWith("/tokens.ts") && shared.written.has(changed) && shared.written.take(changed, await read(), timestamp);
      if (!css && !own) return;
      // Not loaded by the stylesheet's module at all: Vite's update.
      if (css && !server.environments.ssr.moduleGraph.getModulesByFile(changed)?.size) return;
      // The server's runner builds the stylesheet afresh below: its own reload would only say so.
      if (this.environment.name !== "client") return [];
      const save = ++latest;
      const path = css ? repoPath(changed) : null;
      if (path) pending.set(path, await read());
      try {
        const stylesheet = await build();
        if (stylesheet === sent) {
          // Save's `tokens.ts` changed no rule: nothing to send, and nothing to reload.
          if (own) return [];
          // Loaded with the stylesheet, but not part of it: Vite's update, a reload, which reads every file afresh.
          pending.clear();
          return;
        }
        // A later save is building already: it sends its own, with this one's text.
        if (save !== latest) return [];
        sent = stylesheet;
        const data: StylesheetUpdate = { stylesheet, files: Object.fromEntries(pending) };
        pending.clear();
        this.environment.hot.send({ type: "custom", event: STYLESHEET_EVENT, data });
        return [];
      } catch (error) {
        server.config.logger.warn(`[workbench] couldn't build the stylesheet again, reloading: ${String(error)}`);
        return;
      }
    },
  };
}
