// `workbench/props.json` is the props of every pattern in `src`, which `pnpm props` reads with
// Loupe's generator. This fails when `src` has moved on since, without running the generator
// (`@loupe/ui/workbench/props`, whose own test covers how it reads a change).

import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { type PropsFile, staleMessage, staleProps } from "@loupe/ui/workbench/props";
import { describe, expect, it } from "vitest";

const pkg = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const file: PropsFile = JSON.parse(readFileSync(path.join(pkg, "workbench/props.json"), "utf8"));

describe("workbench/props.json", () => {
  it("matches every pattern's source in src, and the contract its types come from", () => {
    const stale = staleProps(pkg, file);
    expect(stale, staleMessage("@loupe/patterns", stale)).toEqual([]);
  });

  it("lists each pattern where it is declared", () => {
    expect(Object.keys(file.modules)).not.toContain("src/index.ts");
    expect(file.modules["src/prop-row/prop-row.tsx"]?.files).toHaveProperty(["src/view.ts"]);
    expect(file.modules["src/prop-row/prop-row.tsx"]?.components.PropRow?.props.look).toMatchObject({
      editable: true,
      options: ["inset", "item", "pair", "ruled"],
      default: { source: "destructure", value: "inset" },
    });
  });
});
