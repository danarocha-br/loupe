// The package's build (ADR 0010): tsc6 writes every `.d.ts`, then Vite writes the `.js`,
// one file per source module, as Loupe's browser side is built (ADR 0004). These tests read
// `dist`, so they run after a build: `pnpm build` ends with them. Loupe's build copies this
// `dist` into its own as `dist/ui`, and its `src/build.test.ts` checks the copy.

import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { beforeAll, describe, expect, it } from "vitest";
import { entries, LICENCES } from "../vite.config.js";

const pkg = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dist = path.join(pkg, "dist");
const read = (file: string) => readFileSync(path.join(dist, file), "utf8");
const files = () =>
  readdirSync(dist, { recursive: true, encoding: "utf8" })
    .map((file) => file.split(path.sep).join("/"))
    .filter((file) => statSync(path.join(dist, file)).isFile());

/** The bare specifiers a built module imports: the packages a host has to install. */
const bareImports = (code: string) =>
  [...code.matchAll(/(?:\bfrom\s*|\bimport\s*\(\s*|^\s*import\s*)["']([^"'.][^"']*)["']/gm)].map((match) => match[1] as string);

describe("dist", () => {
  beforeAll(() => {
    if (!existsSync(path.join(dist, "index.js"))) throw new Error("No dist/index.js: run `pnpm --filter @loupe/ui build` first.");
  });

  it("holds one .js and one .d.ts per shipped module, one .css.js per stylesheet, and the licences", () => {
    const stylesheets = readdirSync(path.join(pkg, "src"), { recursive: true, encoding: "utf8" })
      .filter((file) => file.endsWith(".css"))
      .map((file) => `${file.split(path.sep).join("/")}.js`);
    const modules = Object.keys(entries());
    const expected = [...modules.map((name) => `${name}.js`), ...modules.map((name) => `${name}.d.ts`), ...stylesheets, ...LICENCES];
    expect(files().sort()).toEqual(expected.sort());
    expect(modules).toContain("index");
    expect(modules.some((name) => /\.(test|fixture)$/.test(name))).toBe(false);
  });

  it("ships Geist Mono's licence beside the face, with its copyright, as SIL OFL 1.1 §2 asks", () => {
    expect(LICENCES).toEqual(["surface/fonts/OFL.txt"]);
    const licence = read("surface/fonts/OFL.txt");
    expect(licence).toBe(readFileSync(path.join(pkg, "src/surface/fonts/OFL.txt"), "utf8"));
    expect(licence).toMatch(/^Copyright \d{4} The Geist Project Authors/m);
    expect(licence).toContain("SIL OPEN FONT LICENSE Version 1.1");
    expect(files()).toContain("surface/fonts/geist-mono.js");
  });

  it("keeps the face out of the surface's module: only @loupe/ui/fonts loads it", () => {
    const closure = (file: string, seen = new Set<string>()): Set<string> => {
      if (seen.has(file)) return seen;
      seen.add(file);
      for (const match of read(file).matchAll(/^\s*(?:import|export)\b[^;]*?\bfrom\s*"(\.{1,2}\/[^"]+)"/gm)) closure(path.posix.join(path.posix.dirname(file), match[1] as string), seen);
      return seen;
    };
    expect(closure("surface/index.js")).not.toContain("surface/fonts/geist-mono.js");
    expect(closure("surface/fonts/index.js")).toContain("surface/fonts/geist-mono.js");
  });

  it("imports only React and UI SDK, and names no Loupe package", () => {
    for (const file of files()) {
      for (const specifier of bareImports(read(file))) expect(specifier, file).toMatch(/^(react|react-dom)(\/|$)|^@ui-sdk\/(react|core)(\/|$)/);
      expect(read(file), file).not.toMatch(/@danarocha\/loupe|@loupe\/ui/);
    }
  });

  it("holds nothing of the workbench's dev server: no React Refresh, no HMR", () => {
    // `workbench/vite.ts` adds them to the workbench alone; the build's config has neither.
    for (const file of files()) expect(read(file), file).not.toMatch(/\$Refresh(Reg|Sig)\$|react-refresh|import\.meta\.hot/);
  });

  it("runs React Compiler on the components", () => {
    const compiled = (file: string) => /from\s*"react\/compiler-runtime"/.test(read(file));
    expect(compiled("chip-group/chip-group.js")).toBe(true);
    expect(compiled("surface/index.js")).toBe(true);
    // The collapsed chrome's strings: no component, no compiler, no UI SDK.
    expect(read("styles.js")).not.toMatch(/react|@ui-sdk/);
  });
});
