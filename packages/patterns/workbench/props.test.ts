// `workbench/props.json` is the props of every pattern in `src`, which `pnpm props` reads with
// Loupe's generator. This fails when `src` has moved on since, without running the generator
// (`@loupe/ui/workbench/props`, whose own test covers how it reads a change).

import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { type PropsFile, staleMessage, staleProps, tokenTypes } from "@loupe/ui/workbench/props";
import { describe, expect, it } from "vitest";

const pkg = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const file: PropsFile = JSON.parse(readFileSync(path.join(pkg, "workbench/props.json"), "utf8"));

describe("workbench/props.json", () => {
  it("matches every pattern's source in src, and the contract its types come from", () => {
    const stale = staleProps(pkg, file);
    expect(stale, staleMessage("@loupe/patterns", stale)).toEqual([]);
  });

  it("hashes no file whose props' types come from the tokens, which it leaves out", () => {
    expect(tokenTypes(pkg, file)).toEqual([]);
  });

  it("lists each pattern where it is declared, and the lens the pill and the header draw", () => {
    expect(Object.keys(file.modules)).not.toContain("src/index.ts");
    expect(Object.keys(file.modules)).toContain("src/lens/lens.tsx");
    expect(file.modules["src/prop-row/prop-row.tsx"]?.files).toHaveProperty(["src/view.ts"]);
    expect(Object.keys(file.modules["src/prop-row/prop-row.tsx"]?.components ?? {})).toContain("PropRow");
  });
});
