// The workbenches' dev server (`vite.ts`): React Refresh, the stylesheet's swap in place and
// Save (`save.ts`) are the workbench's alone, never the build's, and the stylesheet it sends
// again is the one the page draws. A file the Part panel opens is named from the repository's root.

import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import type { PluginOption, UserConfig } from "vite";
import build, { reactCompiler } from "../vite.config.js";
import * as stylesheet from "./stylesheet.js";
import { openFromRepository, workbenchConfig } from "./vite.js";

/** Every plugin's name in a config, its arrays flattened. */
const names = (config: UserConfig) =>
  (config.plugins ?? [])
    .flat(Infinity as 1)
    .filter((plugin): plugin is Exclude<PluginOption, unknown[]> & { name: string } => typeof plugin === "object" && plugin !== null && "name" in plugin)
    .map((plugin) => plugin.name);

describe("the workbench's dev server", () => {
  const compiler = reactCompiler();
  const config = workbenchConfig({ root: "/workbench", compiler, port: 3200 });

  it("adds React Refresh, the stylesheet's swap and Save to the build's React Compiler and JSX", () => {
    expect(names(config)).toEqual(expect.arrayContaining(["vite:react-refresh", "loupe:workbench-stylesheet", "loupe:workbench-save", "loupe:workbench-example-code", "loupe:workbench-open-in-editor"]));
    expect(config.plugins).toContain(compiler);
    expect(config.oxc).toEqual(build.oxc);
    expect(config.server?.port).toBe(3200);
  });

  it("never reaches the build: dist is drawn without React Refresh, and has no Save", () => {
    expect(names(build).filter((name) => name.startsWith("vite:react") || name.startsWith("loupe:workbench"))).toEqual([]);
  });

  it("serves Save alone, never in a build", () => {
    const save = (config.plugins ?? []).flat(Infinity as 1).find((plugin) => typeof plugin === "object" && plugin !== null && "name" in plugin && plugin.name === "loupe:workbench-save");
    expect(save).toMatchObject({ apply: "serve" });
  });

  it("swaps in the stylesheet this workbench's surfaces adopt, from the stylesheet.ts beside its page", () => {
    // `swapStylesheet` reads `WORKBENCH_STYLESHEET` from `<root>/stylesheet.ts`: the module the page draws with.
    expect(typeof stylesheet.WORKBENCH_STYLESHEET).toBe("string");
    expect(existsSync(fileURLToPath(new URL("./stylesheet.ts", import.meta.url)))).toBe(true);
  });
});

describe("opening a file in the editor", () => {
  /** What the plugin's middleware leaves of a request's address for Vite's own open-in-editor, and whether it passed it on. */
  function through(url: string): { url: string; passed: boolean } {
    let middleware: ((request: { url?: string }, response: unknown, next: () => void) => void) | undefined;
    const plugin = openFromRepository();
    const configure = plugin.configureServer as (server: unknown) => void;
    configure({ middlewares: { use: (fn: typeof middleware) => (middleware = fn) } });
    const request = { url };
    let passed = false;
    middleware?.(request, {}, () => (passed = true));
    return { url: request.url, passed };
  }

  it("names a path from the repository's root whole, its line kept, before Vite's own handler reads it", () => {
    const { url, passed } = through(`/__open-in-editor?file=${encodeURIComponent("packages/ui/src/tokens.ts:12")}`);
    expect(passed).toBe(true);
    expect(new URL(url, "http://x").searchParams.get("file")).toBe(fileURLToPath(new URL("../../../packages/ui/src/tokens.ts:12", import.meta.url)));
  });

  it("leaves a whole path, and every other request, as they are", () => {
    expect(through("/__open-in-editor?file=%2Fabs%2Fa.ts%3A3")).toEqual({ url: "/__open-in-editor?file=%2Fabs%2Fa.ts%3A3", passed: true });
    expect(through("/src/tokens.ts")).toEqual({ url: "/src/tokens.ts", passed: true });
  });
});
