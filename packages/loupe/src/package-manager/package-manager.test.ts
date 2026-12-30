// The Package manager (ADR 0015): what each adapter answers, as literals. pnpm's answers are what the CLI spelled out
// by hand before the module; npm's were run on Turborepo's starter.

import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { commandText, loupeCommand } from "../command-line.js";
import type { DetectedPackageManager } from "../compat/repo.js";
import { PRODUCT_LAYER } from "../names.js";
import { npm } from "./npm.js";
import { packageManagerFor } from "./package-manager.js";
import { pnpm } from "./pnpm.js";
import { packageManagerRefusal } from "./refusal.js";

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
    expect(pnpm.runBin(".", "loupe", ["check"]).argv).toEqual(["pnpm", "exec", "loupe", "check"]);
    expect(pnpm.runBin("apps/web", "next", ["build"]).argv).toEqual(["pnpm", "-C", "apps/web", "exec", "next", "build"]);
  });

  it("names itself, and its lockfile, the one init and remove guard", () => {
    expect(pnpm.name).toBe("pnpm");
    expect(pnpm.lockfile).toBe("pnpm-lock.yaml");
  });

  it("depends on a workspace package by the range the app uses already, else workspace:*", () => {
    expect(pnpm.workspaceRange("workspace:^")).toBe("workspace:^");
    expect(pnpm.workspaceRange(null)).toBe("workspace:*");
  });

  it("keeps a command a list: an argument with a space stays one argument, and is quoted only as text", () => {
    const command = pnpm.runBin("apps/my app", "loupe", ["generate", "--out", "product layer"]);
    expect(command.argv).toEqual(["pnpm", "-C", "apps/my app", "exec", "loupe", "generate", "--out", "product layer"]);
    expect(commandText(command)).toBe('pnpm -C "apps/my app" exec loupe generate --out "product layer"');
  });

  // `loupeCommand` is the repo's own Package manager's: given pnpm's, the text is what the CLI and the Toolbar printed before the module.
  it("prints the loupe command, the app's folder cleaned by its caller", () => {
    const layer = PRODUCT_LAYER.path;
    expect(loupeCommand("generate", { app: "apps/app", layer }, pnpm).text).toBe("pnpm -C apps/app exec loupe generate");
    for (const app of [".", "", "./"]) expect(loupeCommand("generate", { app, layer }, pnpm).text, app).toBe("pnpm exec loupe generate");
    expect(loupeCommand("locate", { app: "./apps/web/", layer }, pnpm).text).toBe("pnpm -C apps/web exec loupe locate");
    expect(loupeCommand("generate", { app: "apps/my app", layer }, pnpm).text).toBe('pnpm -C "apps/my app" exec loupe generate');
    expect(loupeCommand("generate", { app: "apps/app", layer: "apps/app/loupe" }, pnpm).text).toBe("pnpm -C apps/app exec loupe generate --out loupe");
    // A single app's folder is where the command looks by itself (ADR 0017).
    for (const app of [".", "", "./"]) expect(loupeCommand("generate", { app, layer: "loupe" }, pnpm).text, app).toBe("pnpm exec loupe generate");
    expect(commandText(pnpm.install())).toBe("pnpm install");
  });
});

describe("npm, behind the Package manager", () => {
  it("installs from the root with one command, which rewrites the lockfile wherever it runs", () => {
    expect(npm.install()).toEqual({ argv: ["npm", "install"], cwd: "." });
    expect(npm.install({ rewritesLockfile: true })).toEqual({ argv: ["npm", "install"], cwd: "." });
  });

  it("runs an installed bin in the app from the root, and never fetches one that isn't there", () => {
    expect(npm.runBin("apps/web", "loupe", ["doctor", "--json"])).toEqual({
      argv: ["npm", "exec", "--no", "-w", "apps/web", "--", "loupe", "doctor", "--json"],
      cwd: ".",
    });
    expect(npm.runBin(".", "loupe", ["check"]).argv).toEqual(["npm", "exec", "--no", "--", "loupe", "check"]);
    expect(loupeCommand("generate", { app: "apps/my app", layer: "apps/my app/loupe" }, npm).text).toBe(
      'npm exec --no -w "apps/my app" -- loupe generate --out loupe',
    );
  });

  it("depends on a workspace package by *, the range npm takes, whatever the app uses", () => {
    expect(npm.workspaceRange(null)).toBe("*");
    expect(npm.workspaceRange("workspace:^")).toBe("*");
  });
});

describe("the Package manager for what was detected", () => {
  it("is pnpm's adapter for a repo that says pnpm", () => {
    expect(packageManagerFor(detected("pnpm", "pnpm@10.18.3"))).toBe(pnpm);
  });

  it("is npm's for one that says npm, its lockfile the shrinkwrap where there is one: npm writes no other then", () => {
    expect(packageManagerFor(detected("npm"))?.lockfile).toBe("package-lock.json");
    // The browser is told the name alone.
    expect(packageManagerFor({ name: "npm" })).toBe(npm);
    const both = [{ file: "package-lock.json", name: "npm" }, { file: "npm-shrinkwrap.json", name: "npm" }] as const;
    expect(packageManagerFor({ ...detected("npm"), signs: [...both] })).toEqual({ ...npm, lockfile: "npm-shrinkwrap.json" });
  });

  it.each([null, "yarn", "bun"] as const)("is none where %s was detected, and there is a sentence for why", (name) => {
    expect(packageManagerFor(detected(name))).toBeNull();
    expect(packageManagerRefusal(detected(name))?.detail).toMatch(/\.$/);
  });

  it("has no refusal where there is one", () => {
    for (const name of ["pnpm", "npm"] as const) expect(packageManagerRefusal(detected(name))).toBeUndefined();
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
