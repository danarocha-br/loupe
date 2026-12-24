// The Package manager (ADR 0015): what pnpm's adapter answers, and that each answer is what the CLI spells out by
// hand today, in the places the ADR moves onto it next. Those tests go when their call site moves.

import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { commandText, loupeCommand } from "../command-line.js";
import type { DetectedPackageManager } from "../compat/repo.js";
import { LOCKFILE } from "../dirty-tree.js";
import { NPM_PACKAGE, PRODUCT_LAYER } from "../names.js";
import { packageManagerFor } from "./package-manager.js";
import { pnpm } from "./pnpm.js";

const detected = (name: DetectedPackageManager["name"], field: string | null = null): DetectedPackageManager => ({ name, field, signs: [] });

describe("pnpm, behind the Package manager", () => {
  it("installs from the root, and rewrites the lockfile where pnpm would freeze it", () => {
    expect(pnpm.install()).toEqual({ argv: ["pnpm", "install"], cwd: "." });
    // What `remove` runs itself today: pnpm defaults to a frozen lockfile under CI.
    expect(pnpm.install({ rewritesLockfile: true })).toEqual({ argv: ["pnpm", "install", "--no-frozen-lockfile"], cwd: "." });
  });

  it("runs a bin in the app from the root, and with no -C for an app at the root", () => {
    expect(pnpm.runBin("apps/web", "loupe", ["doctor", "--json"])).toEqual({
      argv: ["pnpm", "-C", "apps/web", "exec", "loupe", "doctor", "--json"],
      cwd: ".",
    });
    for (const root of [".", "", "./"]) expect(pnpm.runBin(root, "loupe", ["check"]).argv).toEqual(["pnpm", "exec", "loupe", "check"]);
    expect(pnpm.runBin("./apps/web/", "next", ["build"]).argv).toEqual(["pnpm", "-C", "apps/web", "exec", "next", "build"]);
  });

  it("runs a pinned release without installing it, as the Installer plugin's runner spawns one", () => {
    expect(pnpm.runRelease(NPM_PACKAGE, "0.0.8", ["check", "--json"])).toEqual({
      argv: ["pnpm", "dlx", "@danarocha/loupe@0.0.8", "check", "--json"],
      cwd: ".",
    });
  });

  it("names its lockfile, the one init and remove guard", () => {
    expect(pnpm.lockfile).toBe("pnpm-lock.yaml");
    expect(pnpm.lockfile).toBe(LOCKFILE);
  });

  it("depends on a workspace package by the range the app uses already, else workspace:*", () => {
    expect(pnpm.workspaceRange("workspace:^")).toBe("workspace:^");
    expect(pnpm.workspaceRange(null)).toBe("workspace:*");
  });

  it("keeps a command a list: an argument with a space stays one argument, and is quoted only as text", () => {
    const command = pnpm.runBin("apps/my app", "loupe", ["generate", "--out", "it's here"]);
    expect(command.argv).toEqual(["pnpm", "-C", "apps/my app", "exec", "loupe", "generate", "--out", "it's here"]);
    expect(commandText(command)).toBe("pnpm -C 'apps/my app' exec loupe generate --out 'it'\\''s here'");
  });

  it("prints the loupe command as the CLI and the Toolbar spell it today", () => {
    const layer = PRODUCT_LAYER.path;
    for (const app of ["apps/app", ".", "", "apps/my app", "./apps/web/"]) {
      expect(commandText(pnpm.runBin(app, "loupe", ["generate"])), app).toBe(loupeCommand("generate", { app, layer }));
    }
    expect(commandText(pnpm.runBin("apps/app", "loupe", ["generate", "--out", "loupe"]))).toBe(
      loupeCommand("generate", { app: "apps/app", layer: "apps/app/loupe" }),
    );
    expect(commandText(pnpm.install())).toBe("pnpm install");
  });
});

describe("the Package manager for what was detected", () => {
  it("is pnpm's adapter for a repo that says pnpm", () => {
    expect(packageManagerFor(detected("pnpm", "pnpm@10.18.3"))).toBe(pnpm);
  });

  // Until a second adapter comes: Loupe installs only where there is a pnpm-workspace.yaml, so every command stays pnpm's.
  it.each([null, "npm", "yarn", "bun"] as const)("is still pnpm's where %s was detected, as before the module", (name) => {
    expect(packageManagerFor(detected(name))).toBe(pnpm);
  });
});

describe("the module's own files", () => {
  // The Toolbar prints commands too, so the module runs in the browser, as command-line.ts does.
  it("import nothing from Node, and only types from the rest of Loupe", () => {
    const folder = fileURLToPath(new URL(".", import.meta.url));
    const files = readdirSync(folder).filter((file) => file.endsWith(".ts") && !file.endsWith(".test.ts"));
    expect(files).toContain("pnpm.ts");
    for (const file of files) {
      const text = readFileSync(join(folder, file), "utf8");
      // Every module it names, however it names it: import, import type, a bare import, export from, import().
      const named = [
        ...text.matchAll(/^import (type )?(?:[^;"]*? from )?"([^"]+)";/gm),
        ...text.matchAll(/^export (type )?[^;"]*? from "([^"]+)";/gm),
        ...text.matchAll(/\bimport\(()"([^"]+)"\)/g),
      ];
      expect(named.length, file).toBeGreaterThan(0);
      for (const [, typeOnly, module = ""] of named) {
        expect(module.startsWith("node:"), `${file}: ${module}`).toBe(false);
        expect(module.startsWith("./") || typeOnly === "type ", `${file}: ${module}`).toBe(true);
      }
    }
  });
});
