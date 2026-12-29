import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { BOM, makeRepo, withBom } from "../compat/repo.fixture.js";
import { setupFiles } from "../compat/setup.js";
import { IN_APP, IN_PACKAGE } from "../layer-place.js";
import { judgeTouchPoint } from "./ledger.js";
import { insertImport, parse, sha256 } from "./syntax.js";
import type { Applied, Reverted, TouchPoint, TouchPointId } from "./touch-points.js";
import { touchPoints } from "./touch-points/list.js";
import { nextConfig } from "./touch-points/next-config.js";

/** A repo with a root Biome config and nothing else, so every touch point is listed. */
const withBiome = () => makeRepo({ "biome.jsonc": "{}\n" }, {});

/** The touch points of an app at apps/app. */
function list(root: string): TouchPoint[] {
  return touchPoints({ ...setupFiles(root, "apps/app"), place: IN_PACKAGE, version: "0.0.1", workspaceProtocol: "workspace:*" });
}

const points = list(withBiome());
const point = (id: TouchPointId) => {
  const found = points.find((t) => t.id === id);
  if (!found) throw new Error(`no ${id}`);
  return found;
};

function applied(result: Applied | Reverted): string {
  if ("unexpected" in result) throw new Error(result.unexpected);
  if ("manual" in result) throw new Error(result.manual);
  return result.text;
}

const orbixNextConfig = `import { withToolbar } from "@repo/feature-flags/lib/toolbar";
import { config, withAnalyzer } from "@repo/next-config";
import { withLogging, withSentry } from "@repo/observability/next-config";
import type { NextConfig } from "next";
import { env } from "@/env";

let nextConfig: NextConfig = withToolbar(withLogging(config));

if (env.VERCEL) {
  nextConfig = withSentry(nextConfig);
}

export default nextConfig;
`;

describe("next.config.ts", () => {
  const tp = point("next-config");

  it("imports withLoupe in sorted position and wraps the default export, outermost", () => {
    const out = applied(tp.apply(orbixNextConfig));
    expect(out).toBe(
      orbixNextConfig
        .replace(
          'import { config, withAnalyzer } from "@repo/next-config";',
          'import { withLoupe } from "@repo/loupe/next";\nimport { config, withAnalyzer } from "@repo/next-config";',
        )
        .replace("export default nextConfig;", "export default withLoupe(nextConfig);"),
    );
    expect(tp.find(out)?.exact).toBe(true);
    expect(tp.find(orbixNextConfig)).toBeUndefined();
  });

  it("hashes formatting away and keeps semantic changes", () => {
    const out = applied(tp.apply(orbixNextConfig));
    const hash = (text: string) => sha256(tp.find(text)?.canonical ?? "");
    const reformatted = out
      .replace('import { withLoupe } from "@repo/loupe/next";', "import {withLoupe} from '@repo/loupe/next' // ours")
      .replace("withLoupe(nextConfig)", "withLoupe(\n  nextConfig,\n)");
    expect(hash(reformatted)).toBe(hash(out));
    // The argument is the app's config, not Loupe's: editing it is not a change to the wrapper.
    expect(hash(out.replace("withLoupe(nextConfig)", "withLoupe(withSentry(nextConfig))"))).toBe(hash(out));
    const inner = out.replace("export default withLoupe(nextConfig);", "export default withSentry(withLoupe(nextConfig));");
    expect(hash(inner)).not.toBe(hash(out));
    expect(tp.find(inner)?.exact).toBe(false);
  });

  it("refuses shapes it can't edit safely", () => {
    const fn = "export default (phase: string) => ({});\n";
    expect(tp.apply(fn)).toEqual({ unexpected: "apps/app/next.config.ts exports a function, not a config object." });
    expect("unexpected" in tp.apply("const a = {};\nexport { a as default };\n")).toBe(true);
    expect("unexpected" in tp.apply('import { withLoupe } from "x";\nexport default {};\n')).toBe(true);
    expect("unexpected" in tp.apply(undefined)).toBe(true);
  });

  it("reads a hand-applied wrapper as Loupe's but not as its own exact edit", () => {
    const manual = `import { withLoupe } from "@repo/loupe/next";\nexport default withLoupe((phase: string) => ({}));\n`;
    expect(tp.find(manual)).toMatchObject({ exact: true });
    const nested = `import { withLoupe } from "@repo/loupe/next";\nexport default other(withLoupe({}));\n`;
    expect(tp.find(nested)).toMatchObject({ exact: false });
  });
});

describe("a JavaScript Next config", () => {
  const at = (file: string, place = IN_PACKAGE) => nextConfig(file, place);
  const TYPED = "/** @type {import('next').NextConfig} */\nconst nextConfig = {};\n\n";
  const ESM = `${TYPED}export default nextConfig;\n`;
  const CJS = `${TYPED}module.exports = nextConfig;\n`;

  it.each([
    ["next.config.mjs", IN_PACKAGE, "@repo/loupe/next"],
    ["next.config.js", IN_PACKAGE, "@repo/loupe/next"],
    ["next.config.mjs", IN_APP, "./loupe/next.cjs"],
    ["next.config.js", IN_APP, "./loupe/next.cjs"],
  ])("is edited as a TypeScript one when %s is an ES module (%#)", (file, place, entry) => {
    const tp = at(file, place);
    const out = applied(tp.apply(ESM));
    expect(out).toBe(`import { withLoupe } from "${entry}";\n${TYPED}export default withLoupe(nextConfig);\n`);
    expect(tp.find(out)?.exact).toBe(true);
  });

  it.each([
    [IN_PACKAGE, "@repo/loupe/next"],
    [IN_APP, "./loupe/next.cjs"],
  ])("requires withLoupe and wraps module.exports when it is CommonJS (%#)", (place, entry) => {
    const tp = at("next.config.js", place);
    const out = applied(tp.apply(CJS));
    expect(out).toBe(`const { withLoupe } = require("${entry}");\n${TYPED}module.exports = withLoupe(nextConfig);\n`);
    expect(tp.find(out)?.exact).toBe(true);
    expect(tp.find(CJS)).toBeUndefined();
  });

  it("keeps // @ts-check above all code, where TypeScript reads it, and a directive first", () => {
    const tp = at("next.config.js", IN_APP);
    const line = 'const { withLoupe } = require("./loupe/next.cjs");\n';
    expect(applied(tp.apply(`// @ts-check\n\n${CJS}`))).toMatch(`// @ts-check\n${line}`);
    expect(applied(tp.apply(`// @ts-check\n${ESM}`))).toMatch('// @ts-check\nimport { withLoupe }');
    expect(applied(tp.apply(`"use strict";\n${CJS}`))).toMatch(`"use strict";\n${line}`);
    // Above an import the package's sorts before, and whatever else is above the pragma.
    expect(applied(at("next.config.mjs").apply('/* lic */\n// @ts-check\nimport path from "node:path";\nexport default {};\n'))).toMatch(
      '// @ts-check\nimport { withLoupe } from "@repo/loupe/next";\nimport path',
    );
    expect(applied(tp.apply(`#!/usr/bin/env node\n${CJS}`))).toMatch(`#!/usr/bin/env node\n${line}`);
    // A header that is no pragma is left below, as in a TypeScript config.
    expect(applied(tp.apply(`// ours\n${CJS}`))).toMatch(`${line}// ours\n`);
  });

  it.each([
    ["a function", "module.exports = (phase) => ({});\n", "exports a function, not a config object."],
    ["an async function", "module.exports = async function config(phase) { return {}; };\n", "exports a function, not a config object."],
    ["set inside an if", "if (process.env.CI) {\n  module.exports = {};\n}\n", "doesn't set its config in one top-level"],
    ["set twice", "module.exports = {};\nif (process.env.CI) module.exports = { a: 1 };\n", "doesn't set its config in one top-level"],
    ["added to later", "module.exports = {};\nmodule.exports.reactStrictMode = true;\n", "doesn't set its config in one top-level"],
    ["read later", "module.exports = {};\nconsole.log(module.exports);\n", "doesn't set its config in one top-level"],
    ["set property by property", "exports.reactStrictMode = true;\n", "doesn't set its config in one top-level"],
    ["set in a chain", "exports = module.exports = {};\n", "doesn't set its config in one top-level"],
    ["no export", "const nextConfig = {};\n", "doesn't set its config in one top-level"],
    ["another withLoupe", "function withLoupe() {}\nmodule.exports = {};\n", "already uses the name withLoupe."],
    ["another withLoupe, below the top level", "if (true) {\n  var withLoupe = 1;\n}\nmodule.exports = {};\n", "already uses the name withLoupe."],
    ["another property of module", "module[\"id\"] = 1;\n", "doesn't set its config in one top-level"],
  ])("leaves a CommonJS one to a person: %s", (_shape, text, why) => {
    const result = at("next.config.js").apply(text);
    expect("unexpected" in result && result.unexpected).toContain(why);
  });

  it.each([
    ["module.exports", "module.exports = {};\n"],
    ["a function", "export default (phase) => ({});\n"],
    ["a named default", "const a = {};\nexport { a as default };\n"],
    ["another withLoupe", "const withLoupe = (c) => c;\nexport default {};\n"],
  ])("leaves an ES module one to a person: %s", (_shape, text) => {
    expect(at("next.config.mjs").apply(text)).toHaveProperty("unexpected");
  });

  it("doesn't take another key called exports or module for the file's own", () => {
    const text = "module.exports = {\n  exports: 1,\n  webpack: (config) => {\n    config.module.rules.push(config.exports);\n    return config;\n  },\n};\n";
    expect(applied(at("next.config.js").apply(text))).toContain("module.exports = withLoupe({");
  });

  it("knows a CommonJS wrapper made by hand that an earlier Loupe recorded without its require", () => {
    const tp = at("next.config.js", IN_APP);
    const out = applied(tp.apply(CJS));
    expect(tp.find(out)?.aliases?.("0.2.0")).toContain("\nwithLoupe(1 argument)");
    expect(tp.find(applied(at("next.config.mjs", IN_APP).apply(ESM)))?.aliases).toBeUndefined();
  });

  it.each([
    [IN_PACKAGE, "@repo/loupe/next"],
    [IN_APP, "./loupe/next.cjs"],
  ])("prints the step in the form the config is written in (%#)", (place, entry) => {
    const step = (file: string, text?: string) => at(file, place).applyByHand(text).join("\n");
    const commonJs = step("next.config.js", "module.exports = () => ({});\n");
    expect(commonJs).toContain(`  const { withLoupe } = require("${entry}");\n`);
    expect(commonJs).toContain("  module.exports = withLoupe(<your config>);");
    for (const printed of [step("next.config.js", "export default () => ({});\n"), step("next.config.mjs", "export default () => ({});\n"), step("next.config.ts")]) {
      expect(printed).toContain(`  import { withLoupe } from "${entry}";\n`);
      expect(printed).toContain("  export default withLoupe(<your config>);");
    }
  });

  it("tells its own CommonJS edit from one a person shaped", () => {
    const tp = at("next.config.js", IN_APP);
    for (const text of [
      'const { withLoupe } = require("./loupe/next.cjs");\nmodule.exports = other(withLoupe({}));\n',
      'const { withLoupe } = require("./elsewhere.cjs");\nmodule.exports = withLoupe({});\n',
      'const { withLoupe, other } = require("./loupe/next.cjs");\nmodule.exports = withLoupe({});\n',
    ]) expect(tp.find(text), text).toMatchObject({ exact: false });
  });

  const roundTrips: [shape: string, file: string, text: string][] = [
    ["an ES module, .mjs", "next.config.mjs", ESM],
    ["an ES module, .js", "next.config.js", ESM],
    ["an ES module, // @ts-check", "next.config.js", `// @ts-check\n\n${ESM}`],
    ["an ES module, a comment after its last import", "next.config.mjs", 'import mdx from "@next/mdx"; // docs\n\nexport default mdx()({});\n'],
    ["an ES module, code after its last import", "next.config.mjs", 'import mdx from "@next/mdx"; export default mdx()({});\n'],
    ["CommonJS", "next.config.js", CJS],
    ["CommonJS, // @ts-check", "next.config.js", `// @ts-check\n${CJS}`],
    ["CommonJS, a directive", "next.config.js", `"use strict";\n\n${CJS}`],
    ["CommonJS, a directive with a comment", "next.config.js", `"use strict"; // always\n${CJS}`],
    ["CommonJS, a directive with code on its line", "next.config.js", '"use strict"; module.exports = {};\n'],
    ["CommonJS, requires and a plugin", "next.config.js", 'const path = require("path");\nconst withMDX = require("@next/mdx")({\n  extension: /\\.mdx?$/,\n});\n\nmodule.exports = withMDX({\n  root: path.join(__dirname),\n});\n'],
    ["CommonJS, a type cast", "next.config.js", "module.exports = /** @type {import('next').NextConfig} */ ({ /* a */ });\n"],
    ["CommonJS, no semicolons and no last newline", "next.config.js", "const nextConfig = {}\n\nmodule.exports = nextConfig"],
    ["CommonJS, CRLF", "next.config.js", CJS.replaceAll("\n", "\r\n")],
    ["CommonJS, CRLF and // @ts-check", "next.config.js", `// @ts-check\n"use strict";\n${CJS}`.replaceAll("\n", "\r\n")],
    ["CommonJS, a #! line", "next.config.js", `#!/usr/bin/env node\n${CJS}`],
    ["an ES module, a header above // @ts-check and an import", "next.config.mjs", `/* lic */\n\n// @ts-check\nimport path from "node:path";\n${ESM}`],
    ["CommonJS, a byte order mark", "next.config.js", withBom(CJS)],
  ];
  it.each(roundTrips)("gives back the original bytes: %s", (_shape, file, original) => {
    for (const place of [IN_PACKAGE, IN_APP]) {
      const tp = at(file, place);
      const out = applied(tp.apply(original));
      expect(tp.find(out)).toMatchObject({ exact: true });
      expect(applied(tp.revert(out))).toBe(original);
    }
  });
});

const orbixLayout = `import "./styles.css";
import { DesignSystemProvider } from "@repo/design-system";
import { Toolbar } from "@repo/feature-flags/components/toolbar";
import { Agentation } from "agentation";
import type { ReactNode } from "react";

interface RootLayoutProperties {
  readonly children: ReactNode;
}

const RootLayout = ({ children }: RootLayoutProperties) => (
  <html lang="pt-BR" suppressHydrationWarning>
    <body suppressHydrationWarning>
      <DesignSystemProvider>{children}</DesignSystemProvider>
      <Toolbar />
      {/* Agentation. */}
      {process.env.NODE_ENV === "development" && (
        <Agentation endpoint="http://localhost:4747" />
      )}
    </body>
  </html>
);

export default RootLayout;
`;

const inlineLayout = `export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="antialiased">{children}</body>
    </html>
  );
}
`;

describe("app/layout.tsx", () => {
  const tp = point("root-layout");

  it("adds a separate dev-gated mount as the last child of <body>, after Agentation", () => {
    const out = applied(tp.apply(orbixLayout));
    expect(out).toBe(
      orbixLayout
        .replace(
          'import { Agentation } from "agentation";',
          'import { LoupeMount } from "@repo/loupe/mount";\nimport { Agentation } from "agentation";',
        )
        .replace(
          "      )}\n    </body>",
          '      )}\n      {process.env.NODE_ENV === "development" && <LoupeMount />}\n    </body>',
        ),
    );
    expect(tp.find(out)?.exact).toBe(true);
  });

  it("gives an inline </body> a line of its own", () => {
    const out = applied(tp.apply(inlineLayout));
    expect(out).toContain(
      '<body className="antialiased">{children}\n        {process.env.NODE_ENV === "development" && <LoupeMount />}\n      </body>',
    );
    expect(out.startsWith('import { LoupeMount } from "@repo/loupe/mount";\n')).toBe(true);
    expect(tp.find(out)?.exact).toBe(true);
  });

  it("is no longer exact once something follows the mount", () => {
    const out = applied(tp.apply(orbixLayout)).replace("    </body>", "      <Late />\n    </body>");
    expect(tp.find(out)?.exact).toBe(false);
  });

  it("refuses a layout without exactly one <body>", () => {
    const two = "export default function L() { return <html><body /><body></body></html>; }\n";
    expect("unexpected" in tp.apply(two)).toBe(true);
    expect("unexpected" in tp.apply("export default function L() { return null; }\n")).toBe(true);
  });
});

const pkg = `{
  "name": "app",
  "dependencies": {
    "@repo/design-system": "workspace:*",
    "next": "16.3.6"
  },
  "devDependencies": {
    "@repo/typescript-config": "workspace:*",
    "@types/node": "26.1.2",
    "agentation": "^3.0.2"
  }
}
`;

/** `pkg` as Loupe 0.1.0 left it: both packages in "devDependencies". */
const olderPkg = pkg.replace('"@repo/typescript', '"@danarocha/loupe": "0.0.1",\n    "@repo/loupe": "workspace:*",\n    "@repo/typescript');

describe("package.json", () => {
  const tp = point("package-json");

  it("adds each package to its field in alphabetical order and touches nothing else", () => {
    const change = tp.apply(pkg);
    const out = applied(change);
    expect(change).toMatchObject({ summary: "added @repo/loupe to dependencies and @danarocha/loupe to devDependencies" });
    expect(out).toBe(`{
  "name": "app",
  "dependencies": {
    "@repo/design-system": "workspace:*",
    "@repo/loupe": "workspace:*",
    "next": "16.3.6"
  },
  "devDependencies": {
    "@danarocha/loupe": "0.0.1",
    "@repo/typescript-config": "workspace:*",
    "@types/node": "26.1.2",
    "agentation": "^3.0.2"
  }
}
`);
    expect(tp.find(out)?.exact).toBe(true);
  });

  it("adds only what is missing, and creates both fields", () => {
    const half = pkg.replace('"@repo/typescript', '"@danarocha/loupe": "0.0.1",\n    "@repo/typescript');
    expect(applied(tp.apply(half))).toBe(applied(tp.apply(pkg)));
    const none = applied(tp.apply('{\n  "name": "app"\n}\n'));
    expect(JSON.parse(none)).toEqual({
      name: "app",
      dependencies: { "@repo/loupe": "workspace:*" },
      devDependencies: { "@danarocha/loupe": "0.0.1" },
    });
  });

  it("moves the Product layer an older Loupe put in devDependencies, with the ranges the file has", () => {
    expect(tp.find(olderPkg)).toMatchObject({ exact: true, outdated: true });
    const change = tp.apply(olderPkg);
    expect(change).toEqual({
      text: applied(tp.apply(pkg)),
      summary: "moved @repo/loupe from devDependencies to dependencies",
    });
    expect(tp.find(applied(change))).toMatchObject({ exact: true });
    expect(tp.find(applied(change))?.outdated).toBeUndefined();
    // A pin by catalog is the person's own way to name the version.
    const pinned = olderPkg.replace('"0.0.1"', '"catalog:"').replace('"@repo/loupe": "workspace:*"', '"@repo/loupe": "workspace:^"');
    const moved = JSON.parse(applied(tp.apply(pinned)));
    expect(moved.dependencies["@repo/loupe"]).toBe("workspace:^");
    expect(moved.devDependencies["@danarocha/loupe"]).toBe("catalog:");
  });

  it("says both when it moves one package and adds the other", () => {
    const half = olderPkg.replace('    "@danarocha/loupe": "0.0.1",\n', "");
    expect(tp.find(half)).toBeUndefined();
    expect(tp.apply(half)).toEqual({
      text: applied(tp.apply(pkg)),
      summary: "moved @repo/loupe from devDependencies to dependencies, added @danarocha/loupe to devDependencies",
    });
  });

  it("takes both packages out of either shape, and says the same of each", () => {
    for (const text of [applied(tp.apply(pkg)), olderPkg]) {
      expect(tp.revert(text)).toEqual({ text: pkg, summary: "removed Loupe's dependency and devDependency" });
    }
    // An app that had no "devDependencies" doesn't get it back empty. Loupe 0.1.0 made the field ahead of the others.
    const bare = '{\n  "name": "app",\n  "dependencies": {\n    "next": "16.3.6"\n  }\n}\n';
    const older = bare.replace("{\n", '{\n  "devDependencies": {\n    "@danarocha/loupe": "0.0.1",\n    "@repo/loupe": "workspace:*"\n  },\n');
    for (const text of [applied(tp.apply(bare)), older, applied(tp.apply(older))]) expect(tp.revert(text)).toMatchObject({ text: bare });
  });

  it("leaves a @danarocha/loupe in dependencies, which no Loupe wrote, when it takes the rest out", () => {
    const own = '{\n  "name": "app",\n  "dependencies": {\n    "@danarocha/loupe": "0.0.1",\n    "next": "16.3.6"\n  }\n}\n';
    const withBoth = {
      name: "app",
      dependencies: { "@danarocha/loupe": "0.0.1", "@repo/loupe": "workspace:*", next: "16.3.6" },
      devDependencies: { "@danarocha/loupe": "0.0.1" },
    };
    const reverted = tp.revert(`${JSON.stringify(withBoth, null, 2)}\n`);
    expect("text" in reverted && JSON.parse(reverted.text)).toMatchObject(JSON.parse(own));
  });

  it("names the two fields in the steps by hand", () => {
    expect(tp.applyByHand(undefined)).toEqual([
      'In apps/app/package.json, add to "dependencies", keeping its alphabetical order:',
      '  "@repo/loupe": "workspace:*",',
      'and to "devDependencies", taking @repo/loupe out of it if it is there:',
      '  "@danarocha/loupe": "0.0.1",',
    ]);
    expect(tp.revertByHand).toBe('remove @repo/loupe from "dependencies" or "devDependencies", and @danarocha/loupe from "devDependencies"');
  });

  it("edits a file saved with a byte order mark as it edits the same file without one, and keeps the mark", () => {
    const out = applied(tp.apply(withBom(pkg)));
    expect(out).toBe(withBom(applied(tp.apply(pkg))));
    // jsonc-parser indents from the first line, where the mark is: the edit is made without it, so it is the same edit.
    for (const shape of ['  {"name":"web","dependencies":{"next":"16.3.6"}}\n', "{}", '\t{\r\n\t\t"name": "web"\r\n\t}\r\n']) {
      expect(applied(tp.apply(withBom(shape))), shape).toBe(withBom(applied(tp.apply(shape))));
    }
    // The same edit, so the same hash in the ledger.
    const plain = tp.find(applied(tp.apply(pkg)));
    expect(tp.find(out)).toMatchObject({ canonical: plain?.canonical, exact: true });
    expect(tp.find(out)?.aliases?.("0.0.4")).toEqual(plain?.aliases?.("0.0.4"));
    expect(tp.find(withBom(pkg))).toBeUndefined();
    expect(tp.apply(`${BOM}[]`)).toEqual({ unexpected: "apps/app/package.json isn't a JSON object." });
  });

  it("refuses a name already present with another value", () => {
    const other = pkg.replace('"agentation"', '"@danarocha/loupe": "^0.0.1",\n    "agentation"');
    expect(tp.apply(other)).toEqual({ unexpected: '@danarocha/loupe is already "^0.0.1".' });
    const runtime = pkg.replace('"next"', '"@danarocha/loupe": "0.0.1",\n    "next"');
    expect(tp.apply(runtime)).toEqual({ unexpected: '@danarocha/loupe is already in "dependencies".' });
    const both = pkg.replace('"next"', '"@repo/loupe": "workspace:*",\n    "next"').replace('"@types', '"@repo/loupe": "workspace:*",\n    "@types');
    expect(tp.apply(both)).toEqual({ unexpected: '@repo/loupe is in both "dependencies" and "devDependencies".' });
  });
});

const biomeJsonc = `{
  "files": {
    "includes": [
      "**/*",
      // Agent worktrees.
      "!.claude/worktrees"
    ]
  }
}
`;

describe("biome.jsonc", () => {
  const biome = () => point("biome-config");

  const stamp = { place: IN_PACKAGE, version: "0", workspaceProtocol: "" };

  it("is only listed when a Biome config exists", () => {
    expect(touchPoints({ ...setupFiles("/nowhere", "a"), ...stamp }).map((t) => t.id)).toEqual([
      "package-json",
      "next-config",
      "root-layout",
    ]);
  });

  it("is the only one listed before the app is known, as it sits at the root", () => {
    expect(touchPoints({ ...setupFiles(withBiome()), ...stamp }).map((t) => t.file)).toEqual(["biome.jsonc"]);
    expect(touchPoints({ ...setupFiles("/nowhere"), ...stamp })).toEqual([]);
  });

  it("names the usual place of a next.config or a layout the app doesn't have", () => {
    const app = { dir: "apps/app", nextConfig: null, rootLayout: null };
    expect(touchPoints({ formatterConfig: null, app, ...stamp }).map((t) => t.file)).toEqual([
      "apps/app/package.json",
      "apps/app/next.config.ts",
      "apps/app/app/layout.tsx",
    ]);
  });

  it("appends the exclusion with its comments intact", () => {
    const out = applied(biome().apply(biomeJsonc));
    expect(out).toBe(`{
  "files": {
    "includes": [
      "**/*",
      // Agent worktrees.
      "!.claude/worktrees",
      // Loupe's Product layer: generated by loupe init and loupe generate.
      "!packages/loupe"
    ]
  }
}
`);
    expect(biome().find(out)?.exact).toBe(true);
  });

  it("edits a file saved with a byte order mark as it edits the same file without one, and keeps the mark", () => {
    const out = applied(biome().apply(withBom(biomeJsonc)));
    expect(out).toBe(withBom(applied(biome().apply(biomeJsonc))));
    for (const shape of ['  { "files": { "includes": ["**/*"] } }\n', '{\r\n\t"files": {\r\n\t\t"includes": [\r\n\t\t\t"**/*",\r\n\t\t]\r\n\t}\r\n}\r\n']) {
      expect(applied(biome().apply(withBom(shape))), shape).toBe(withBom(applied(biome().apply(shape))));
    }
    expect(biome().find(out)).toEqual(biome().find(applied(biome().apply(biomeJsonc))));
    expect(biome().find(withBom(biomeJsonc))).toBeUndefined();
    expect(biome().apply(`${BOM}{ "files": `)).toEqual({ unexpected: "biome.jsonc doesn't parse." });
  });

  it("keeps a trailing comma, and refuses an includes that isn't a non-empty array", () => {
    const trailing = biomeJsonc.replace('"!.claude/worktrees"', '"!.claude/worktrees",');
    expect(applied(biome().apply(trailing))).toContain('"!.claude/worktrees",\n      // Loupe\'s Product layer: generated by loupe init and loupe generate.\n      "!packages/loupe",\n    ]');
    expect("unexpected" in biome().apply('{ "files": {} }')).toBe(true);
    expect("unexpected" in biome().apply('{ "files": { "includes": [] } }')).toBe(true);
  });
});

describe.each([
  ["next-config", [orbixNextConfig, "export default {};\n", '"use strict";\nexport default {};\n']],
  ["root-layout", [orbixLayout, inlineLayout, "export default function L() {\n  return <html><body></body></html>;\n}\n"]],
] as const)("%s saved with a byte order mark", (id, shapes) => {
  it("is edited as the same file without one, with the mark kept at its start", () => {
    const tp = point(id);
    for (const shape of shapes) {
      const out = applied(tp.apply(withBom(shape)));
      // The import goes on the first line, after the mark: not before it, which would leave the mark mid-file.
      expect(out, shape).toBe(withBom(applied(tp.apply(shape))));
      expect(tp.find(out), shape).toEqual(tp.find(applied(tp.apply(shape))));
      expect(tp.find(withBom(shape)), shape).toBeUndefined();
    }
  });
});

// What Git for Windows checks out by default (`core.autocrlf=true`).
describe.each([
  ["next-config", [orbixNextConfig, 'import type { NextConfig } from "next";\n\nconst c: NextConfig = {};\n\nexport default c;\n']],
  ["root-layout", [orbixLayout, inlineLayout]],
  ["package-json", ['{\n  "name": "app",\n  "dependencies": {\n    "next": "16.3.6"\n  }\n}\n']],
  ["biome-config", [biomeJsonc]],
] as const)("%s in a file whose lines end CRLF", (id, shapes) => {
  const crlf = (text: string) => text.replaceAll("\n", "\r\n");
  it("keeps every line CRLF, and gives back the original bytes", () => {
    const tp = point(id);
    for (const shape of shapes) {
      const out = applied(tp.apply(crlf(shape)));
      expect(out, shape).toBe(crlf(applied(tp.apply(shape))));
      expect(applied(tp.revert(out)), shape).toBe(crlf(shape));
    }
  });

  it("takes out an edit made with LF and then checked out with CRLF", () => {
    const tp = point(id);
    for (const shape of shapes) expect(applied(tp.revert(crlf(applied(tp.apply(shape))))), shape).toBe(crlf(shape));
  });
});

describe("insertImport", () => {
  const add = (text: string) => insertImport(text, parse("a.ts", text), 'import { b } from "b";', "b");

  it("goes after a directive when the file has no imports", () => {
    expect(add('"use client";\n\nexport const a = 1;\n')).toBe('"use client";\nimport { b } from "b";\n\nexport const a = 1;\n');
  });

  it("keeps an import's own comment attached to it, but not the file header", () => {
    expect(add('import { a } from "a";\n// biome-ignore lint: x\nimport { c } from "c";\n')).toBe(
      'import { a } from "a";\nimport { b } from "b";\n// biome-ignore lint: x\nimport { c } from "c";\n',
    );
    expect(add('// header\nimport { c } from "c";\n')).toBe('// header\nimport { b } from "b";\nimport { c } from "c";\n');
  });
});

// ── Apply, then revert ───────────────────────────────────────────────────────

/** Each touch point's file as a person may have it before `init`, in shapes `apply` accepts. */
const originals: Record<TouchPointId, Record<string, string>> = {
  "biome-config": {
    "a comment above the last entry": biomeJsonc,
    "a trailing comma": '{\n  "files": {\n    "includes": [\n      "**/*",\n      "!dist",\n    ],\n  },\n}\n',
    "one line": '{ "files": { "includes": ["**/*"] } }\n',
    "a byte order mark": withBom(biomeJsonc),
    "a byte order mark before one indented line": withBom('  { "files": { "includes": ["**/*"] } }\n'),
  },
  "next-config": {
    "a reassigned config": orbixNextConfig,
    "no imports": "export default {};\n",
    "a call and comments": 'import type { NextConfig } from "next";\nimport { withX } from "x";\n\n// config\nexport default withX({ /* a */ });\n',
    "a byte order mark": withBom(orbixNextConfig),
    "a byte order mark and no imports": withBom("export default {};\n"),
  },
  "package-json": {
    "devDependencies around Loupe's": pkg,
    "no fields": '{\n  "name": "web"\n}\n',
    "no devDependencies": '{\n  "name": "web",\n  "dependencies": {\n    "next": "16.3.6"\n  }\n}\n',
    "tabs and later devDependencies": '{\n\t"name": "web",\n\t"devDependencies": {\n\t\t"@types/node": "22",\n\t\t"zod": "4"\n\t}\n}\n',
    "a byte order mark": withBom(pkg),
    "a byte order mark and no devDependencies": withBom({ name: "web", dependencies: { next: "16.3.6" } }),
  },
  "root-layout": {
    "a multi-line <body>":
      'import type { ReactNode } from "react";\nimport { Agentation } from "agentation";\n\nexport default function RootLayout({ children }: { children: ReactNode }) {\n  return (\n    <html lang="en">\n      <body>\n        {children}\n        {process.env.NODE_ENV === "development" && (\n          <Agentation endpoint="http://localhost:4747" />\n        )}\n      </body>\n    </html>\n  );\n}\n',
    "an arrow function with a dev-gated block last": orbixLayout,
    "an inline </body>": inlineLayout,
    "an empty <body>": "export default function L() {\n  return (\n    <html>\n      <body></body>\n    </html>\n  );\n}\n",
    "a directive and no imports": '"use client";\nexport default function L({ children }) {\n  return <html><body>{children}</body></html>;\n}\n',
    "a byte order mark": withBom(orbixLayout),
    "a byte order mark before a one-line <body>": withBom(inlineLayout),
    "a byte order mark and no imports": withBom("export default function L() {\n  return <html><body></body></html>;\n}\n"),
  },
};

describe("apply, then revert, gives back the original bytes", () => {
  const root = withBiome();
  /** What the ledger concludes about `text` in the touch point's file, with nothing recorded. */
  const judged = (tp: TouchPoint, text: string) => {
    mkdirSync(path.dirname(path.join(root, tp.file)), { recursive: true });
    writeFileSync(path.join(root, tp.file), text);
    return judgeTouchPoint(root, {}, undefined, tp);
  };

  // remove's touch points: built with the Loupe that runs remove, which may be newer than init's, and no
  // workspace protocol. A revert must not depend on what this Loupe would write.
  const removing = touchPoints({ ...setupFiles(root, "apps/app"), place: IN_PACKAGE, version: "9.9.9", workspaceProtocol: "" });

  it("has originals for every touch point", () => {
    for (const tp of list(root)) expect(Object.keys(originals[tp.id]).length, tp.id).toBeGreaterThan(0);
  });

  for (const tp of list(root)) {
    for (const [shape, original] of Object.entries(originals[tp.id])) {
      it(`${tp.id}: ${shape}`, () => {
        expect(judged(tp, original).kind).toBe("not-loupes");
        const text = applied(tp.apply(original));
        // What init records as intact: Loupe's edit, exactly as apply writes it.
        expect(judged(tp, text)).toMatchObject({ kind: "unclaimed", claim: { found: { exact: true } } });
        const reverted = removing.find((t) => t.id === tp.id)?.revert(text);
        expect(reverted).toEqual({ text: original, summary: expect.any(String) });
        expect(judged(tp, original).kind).toBe("not-loupes");
      });
    }
  }
});
