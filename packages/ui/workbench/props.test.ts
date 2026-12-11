// `workbench/props.json` is the props of every component in `src`, which `pnpm props` reads with
// Loupe's generator. This fails when `src` has moved on since, without running the generator.

import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";
import { importsOf, type PropsFile, propSources, staleMessage, staleProps, tokenTypes, typeSources } from "./props.js";

const pkg = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (dir: string): PropsFile => JSON.parse(readFileSync(path.join(dir, "workbench/props.json"), "utf8"));

describe("workbench/props.json", () => {
  it("matches every component's source in src", () => {
    const stale = staleProps(pkg, read(pkg));
    expect(stale, staleMessage("@loupe/ui", stale)).toEqual([]);
  });

  it("hashes no file whose props' types come from the tokens, which it leaves out", () => {
    expect(tokenTypes(pkg, read(pkg))).toEqual([]);
  });

  it("covers the components a page draws, and not the surface every board draws in", () => {
    const { modules } = read(pkg);
    expect(Object.keys(modules)).toContain("src/tooltip/tooltip.tsx");
    expect(Object.keys(modules)).not.toContain("src/surface/index.tsx");
  });

  it("lists each component where it is declared, hashed with the files its types come from", () => {
    const { modules } = read(pkg);
    expect(Object.keys(modules)).not.toContain("src/index.ts");
    for (const [module, { files, components }] of Object.entries(modules)) {
      expect(files[module], module).toMatch(/^sha256:[0-9a-f]{64}$/);
      expect(Object.keys(components).length, module).toBeGreaterThan(0);
    }
    expect(Object.keys(modules["src/button/button.tsx"]?.components ?? {})).toContain("Button");
  });
});

describe("staleProps", () => {
  let dir = "";
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  const write = (file: string, code: string) => {
    mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
    writeFileSync(path.join(dir, file), code);
  };
  const sha = (file: string) => `sha256:${createHash("sha256").update(readFileSync(path.join(dir, file))).digest("hex")}`;

  /** A package with one component, whose types come from `src/view.ts`, and its fresh file. */
  function fixture(): PropsFile {
    dir = mkdtempSync(path.join(tmpdir(), "loupe-props-"));
    write("src/chip/chip.tsx", 'import type { Tone } from "../view.js";\nexport function Chip(_: { tone: Tone }) { return null; }\n');
    write("src/view.ts", 'export type Tone = "warm" | "cool";\n');
    write("src/chip/chip.test.tsx", "");
    write("src/css.d.ts", "");
    write("src/.hidden/x.ts", "");
    write("src/tokens.ts", 'export type Theme = "light" | "dark";\nexport const SPACE = 4;\n');
    return {
      generator: "loupe meta",
      formatVersion: 1,
      sources: ["src/chip/chip.tsx", "src/tokens.ts", "src/view.ts"],
      modules: {
        "src/chip/chip.tsx": {
          files: { "src/chip/chip.tsx": sha("src/chip/chip.tsx"), "src/view.ts": sha("src/view.ts") },
          components: { Chip: { shape: "function", props: {} } },
        },
      },
    };
  }

  it("reads the modules the generator reads, without tests, declarations or dot folders", () => {
    fixture();
    expect(propSources(dir)).toEqual(["src/chip/chip.tsx", "src/tokens.ts", "src/view.ts"]);
  });

  it("finds nothing in a fresh file", () => {
    const file = fixture();
    expect(staleProps(dir, file)).toEqual([]);
  });

  it("names a component's source that has changed, and a file its types come from", () => {
    const file = fixture();
    write("src/chip/chip.tsx", "export function Chip(_: { tone?: string }) { return null; }\n");
    write("src/view.ts", 'export type Tone = "warm" | "cool" | "neutral";\n');
    expect(staleProps(dir, file)).toEqual(["src/chip/chip.tsx has changed", "src/view.ts has changed"]);
  });

  it("names a module added or removed", () => {
    const file = fixture();
    write("src/tag/tag.tsx", "export function Tag() { return null; }\n");
    rmSync(path.join(dir, "src/chip/chip.tsx"));
    expect(staleProps(dir, file)).toEqual(["src/tag/tag.tsx is new", "src/chip/chip.tsx is gone"]);
  });

  it("follows the imports of types, from file to file, but into the tokens", () => {
    fixture();
    write("src/view.ts", 'import type { Theme } from "./tokens.js";\nimport { type Look, LOOKS } from "./looks.js";\nexport type Tone = "warm" | Look;\n');
    write("src/looks.ts", 'import { SPACE } from "./tokens.js";\nexport type Look = "cool";\nexport const LOOKS = [SPACE];\n');
    expect(importsOf(dir, "src/view.ts")).toEqual(["src/tokens.ts", "src/looks.ts"]);
    expect(importsOf(dir, "src/looks.ts", { types: true })).toEqual([]);
    expect([...typeSources(dir, "src/chip/chip.tsx")]).toEqual(["src/chip/chip.tsx", "src/view.ts", "src/looks.ts"]);
  });

  it("names a hashed file that starts to take a type from the tokens", () => {
    const file = fixture();
    expect(tokenTypes(dir, file)).toEqual([]);
    write("src/view.ts", 'export type { Theme as Tone } from "./tokens.js";\n');
    expect(tokenTypes(dir, file)).toEqual([expect.stringMatching(/^src\/view\.ts takes a type from src\/tokens\.ts/)]);
  });

  it("fails with the command that writes the file again", () => {
    expect(staleMessage("@loupe/ui", ["src/view.ts has changed"])).toMatch(/Run `pnpm props`[^\n]*\n {2}- src\/view\.ts has changed$/);
  });
});
