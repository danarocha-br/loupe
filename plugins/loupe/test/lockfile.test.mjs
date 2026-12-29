import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { standIn } from "../../../packages/loupe/test/stand-in.mjs";
import { classify, importers, NPM, npmImporters, npmInstalls, npmLeftovers, pnpmInstalls, render, verdict, withoutEntries } from "../scripts/lockfile.mjs";

const SCRIPT = fileURLToPath(new URL("../scripts/lockfile.mjs", import.meta.url));

/** A v9 lockfile with the importers section only, which is all `classify` reads. */
function lockfile(importerEntries) {
  const lines = ["lockfileVersion: '9.0'", "", "importers:", ""];
  for (const [importer, deps] of Object.entries(importerEntries)) {
    lines.push(`  ${importer}:`);
    lines.push("    devDependencies:");
    for (const [name, [specifier, version]] of Object.entries(deps)) {
      lines.push(`      ${name.startsWith("@") ? `'${name}'` : name}:`);
      lines.push(`        specifier: ${specifier}`);
      lines.push(`        version: ${version}`);
    }
    lines.push("");
  }
  lines.push("packages:", "", "  react@19.2.4:", "    resolution: {integrity: sha512-x}", "");
  return lines.join("\n");
}

const before = lockfile({
  ".": { typescript: ["^5.9.3", "5.9.3"] },
  "apps/app": { next: ["16.3.6", "16.3.6"] },
  "packages/env": { "@t3-oss/env-nextjs": ["^0.13.10", "0.13.11(typescript@5.9.3)(zod@4.4.3)"] },
  "packages/design-system": { "radix-ui": ["latest", "1.6.7"] },
});

describe("lockfile classification", () => {
  it("reads importer entries, unquoting scoped names", () => {
    const map = importers(before);
    assert.deepEqual(map.get("packages/env\tdevDependencies\t@t3-oss/env-nextjs"), {
      specifier: "^0.13.10",
      version: "0.13.11(typescript@5.9.3)(zod@4.4.3)",
    });
    assert.equal(map.size, 4);
  });

  it("files Loupe's own entries apart from a TypeScript peer re-resolution", () => {
    const after = lockfile({
      ".": { typescript: ["^5.9.3", "5.9.3"] },
      "apps/app": {
        "@danarocha/loupe": ["0.0.2", "0.0.2(react@19.2.4)"],
        "@repo/loupe": ["workspace:*", "link:../../packages/loupe"],
        next: ["16.3.6", "16.3.6"],
      },
      "packages/env": { "@t3-oss/env-nextjs": ["^0.13.10", "0.13.11(typescript@6.0.3)(zod@4.4.3)"] },
      "packages/design-system": { "radix-ui": ["latest", "1.6.7"] },
      "packages/loupe": { react: ["19.2.4", "19.2.4"] },
    });
    const c = classify(before, after);
    assert.deepEqual(
      c.own.map((r) => `${r.importer} ${r.name}`),
      ["apps/app @danarocha/loupe", "apps/app @repo/loupe", "packages/loupe react"],
    );
    assert.deepEqual(c.peers.map((r) => r.name), ["@t3-oss/env-nextjs"]);
    assert.equal(verdict(c), "loupe-and-peers");
    assert.equal(render(c, "abc").at(-1), "Result: loupe-and-peers");
    assert.equal(verdict({ ...c, own: [] }), "peers-only");
  });

  it("flags a dependency that moved without a package.json change, like a 'latest' specifier", () => {
    const after = before.replace("version: 1.6.7", "version: 1.7.0");
    const c = classify(before, after);
    assert.deepEqual(c.moved.map((r) => r.name), ["radix-ui"]);
    assert.equal(verdict(c), "other-changes");
  });

  it("flags a specifier change as a package.json change, and an identical file as unchanged", () => {
    const c = classify(before, before.replace("specifier: 16.3.6", "specifier: 16.3.7"));
    assert.deepEqual(c.manifest.map((r) => r.name), ["next"]);
    assert.equal(verdict(classify(before, before)), "unchanged");
  });
});

/**
 * An npm lockfile, as npm writes it: a root with one app and a package whose `@t3-oss/env-core` takes TypeScript as a
 * peer, resolved from the root. `packages` adds entries, or takes one out where it is undefined.
 */
const npmLockfile = (packages = {}) =>
  `${JSON.stringify(
    {
      name: "shop",
      lockfileVersion: 3,
      requires: true,
      packages: {
        "": { name: "shop", workspaces: ["apps/*", "packages/*"], devDependencies: { typescript: "^5.9.3" } },
        "apps/web": { dependencies: { "@repo/ui": "*", next: "16.3.6" }, devDependencies: { zod: "^4.4.0" } },
        "packages/ui": {
          name: "@repo/ui",
          dependencies: { "@t3-oss/env-core": "^0.13.10", "radix-ui": "latest" },
          peerDependencies: { react: "^19.0.0", vue: "^3.0.0" },
          peerDependenciesMeta: { vue: { optional: true } },
        },
        "apps/web/node_modules/zod": { version: "4.4.3" },
        "node_modules/@repo/ui": { resolved: "packages/ui", link: true },
        "node_modules/@t3-oss/env-core": { version: "0.13.11", peerDependencies: { typescript: ">=5.0.0", valibot: "^1.0.0" } },
        "node_modules/next": { version: "16.3.6", peerDependencies: { react: "^19.0.0" } },
        "node_modules/radix-ui": { version: "1.6.7" },
        "node_modules/react": { version: "19.2.4" },
        "node_modules/typescript": { version: "5.9.3" },
        "node_modules/zod": { version: "3.25.0" },
        ...packages,
      },
    },
    null,
    2,
  )}\n`;
const LOUPE_COPY = { version: "0.1.0", peerDependencies: { react: "^19.0.0" } };
const withLoupe = (packages = {}) =>
  npmLockfile({
    "apps/web": {
      dependencies: { "@repo/ui": "*", next: "16.3.6" },
      devDependencies: { "@danarocha/loupe": "0.1.0", "@repo/loupe": "*", zod: "^4.4.0" },
    },
    "packages/loupe": { name: "@repo/loupe", dependencies: { "@danarocha/loupe": "0.1.0", react: "19.2.4" } },
    "node_modules/@danarocha/loupe": LOUPE_COPY,
    "node_modules/@repo/loupe": { resolved: "packages/loupe", link: true },
    ...packages,
  });
const LEFT = { "packages/loupe": { name: "@repo/loupe", extraneous: true, dependencies: { "@danarocha/loupe": "0.1.0" } } };

describe("npm lockfile classification", () => {
  it("reads each workspace's names, resolved by folder, with their peers as pnpm writes them", () => {
    assert.deepEqual(Object.fromEntries(npmImporters(npmLockfile())), {
      ".\tdevDependencies\ttypescript": { specifier: "^5.9.3", version: "5.9.3" },
      "apps/web\tdependencies\t@repo/ui": { specifier: "*", version: "link:packages/ui" },
      "apps/web\tdependencies\tnext": { specifier: "16.3.6", version: "16.3.6(react@19.2.4)" },
      "apps/web\tdevDependencies\tzod": { specifier: "^4.4.0", version: "4.4.3" },
      "packages/ui\tdependencies\t@t3-oss/env-core": { specifier: "^0.13.10", version: "0.13.11(typescript@5.9.3)" },
      "packages/ui\tdependencies\tradix-ui": { specifier: "latest", version: "1.6.7" },
      "packages/ui\tpeerDependencies\treact": { specifier: "^19.0.0", version: "19.2.4" },
    });
  });

  it("names a git or file package by where it comes from, since its version can stay as it is", () => {
    const at = (resolved) => npmImporters(npmLockfile({ "node_modules/radix-ui": { version: "1.6.7", resolved } }));
    const version = (resolved) => at(resolved).get("packages/ui\tdependencies\tradix-ui").version;
    assert.equal(version("git+ssh://git@github.com/x/y.git#abc"), "git+ssh://git@github.com/x/y.git#abc");
    assert.equal(version("https://registry.npmjs.org/radix-ui/-/radix-ui-1.6.7.tgz"), "1.6.7");
  });

  it("gives an install, a peer, a moved version and a package.json change the same words as pnpm's", () => {
    const to = (text) => classify(npmLockfile(), text, NPM);
    const c = to(withLoupe());
    assert.equal(verdict(c), "loupe-only");
    assert.deepEqual(
      c.own.map((r) => `${r.importer} ${r.name}`),
      ["apps/web @danarocha/loupe", "apps/web @repo/loupe", "packages/loupe @danarocha/loupe", "packages/loupe react"],
    );
    // env-core gets a TypeScript of its own beside it: same env-core, another peer.
    const nested = { "packages/ui/node_modules/@t3-oss/env-core": { version: "0.13.11", peerDependencies: { typescript: "*" } }, "packages/ui/node_modules/typescript": { version: "6.0.3" } };
    assert.equal(verdict(to(withLoupe(nested))), "loupe-and-peers");
    assert.equal(verdict(to(npmLockfile(nested))), "peers-only");
    const moved = to(npmLockfile({ "node_modules/radix-ui": { version: "1.7.0" } }));
    assert.equal(verdict(moved), "other-changes");
    assert.deepEqual(moved.moved.map((r) => r.name), ["radix-ui"]);
    const asked = to(npmLockfile({ "": { devDependencies: { typescript: "^6.0.0" } }, "node_modules/typescript": { version: "6.0.3" } }));
    assert.deepEqual(asked.manifest.map((r) => r.name), ["typescript"]);
    assert.equal(verdict(to(npmLockfile())), "unchanged");
  });

  it("calls a removal unchanged when all that is left is the entry npm keeps for the Product layer, and says so", () => {
    const after = npmLockfile(LEFT);
    const c = classify(npmLockfile(), after, NPM);
    assert.equal(verdict(c), "unchanged");
    assert.deepEqual(npmLeftovers(after), ["packages/loupe"]);
    assert.deepEqual(npmLeftovers(withLoupe()), []);
    const lines = render(c, "abc", { lockfile: "package-lock.json", leftovers: npmLeftovers(after) });
    assert.equal(lines[0], "package-lock.json against abc:");
    assert.match(lines.join("\n"), /Left by npm \(1\)\n    packages\/loupe: marked "extraneous"/);
    assert.equal(lines.at(-1), "Result: unchanged");
  });

  it("takes out those entries and changes no other byte, whatever the indent and the line ends", () => {
    const more = { ...LEFT, "packages/loupe/node_modules/react": { version: "19.2.4", extraneous: true } };
    for (const dress of [(t) => t, (t) => t.replaceAll("  ", "\t"), (t) => t.trimEnd(), (t) => t.replaceAll("\n", "\r\n")]) {
      const text = dress(npmLockfile(more));
      assert.equal(withoutEntries(text, npmLeftovers(text)), dress(npmLockfile()));
    }
    assert.equal(withoutEntries(JSON.stringify(JSON.parse(npmLockfile(LEFT)), null, 2).replace(": 3", ":3"), ["packages/loupe"]), undefined);
  });

  it("says why a lockfile can't be read: not JSON, or from before npm had workspaces", () => {
    assert.throws(() => npmImporters("<<<<<<< HEAD"), /isn't JSON/);
    assert.throws(() => npmImporters('{"lockfileVersion":1,"dependencies":{}}'), /has no "packages"/);
  });
});

describe("an upgrade from a 0.1.0 install", () => {
  // The upgrade skill's step 8.2 after an install made by 0.1.0: `init` moves `@repo/loupe` to "dependencies" and the
  // layer's pin to "devDependencies", which must not read as a dependency that moved on its own.
  it("calls what init moves in a 0.1.0 install Loupe's own, in npm's lockfile and in pnpm's", () => {
    const app = { "@repo/ui": "*", next: "16.3.6" };
    const npm = (web, layer, copy) =>
      npmLockfile({
        "apps/web": web,
        "packages/loupe": { name: "@repo/loupe", ...layer },
        "node_modules/@danarocha/loupe": { version: copy },
        "node_modules/@repo/loupe": { resolved: "packages/loupe", link: true },
        "apps/web/node_modules/@danarocha/loupe": { version: "0.1.1" },
      });
    const pnpm = (fields) =>
      ["lockfileVersion: '9.0'", "", "importers:", ""]
        .concat(
          Object.entries(fields).flatMap(([importer, byField]) => [
            `  ${importer}:`,
            ...Object.entries(byField).flatMap(([field, deps]) => [
              `    ${field}:`,
              ...Object.entries(deps).flatMap(([name, version]) => [`      '${name}':`, `        specifier: ${version}`, `        version: ${version}`]),
            ]),
          ]),
        )
        .join("\n");
    const fromNpm = classify(
      npm({ dependencies: app, devDependencies: { "@danarocha/loupe": "0.1.1", "@repo/loupe": "*" } }, { peerDependencies: { "@danarocha/loupe": "0.1.0" } }, "0.1.0"),
      npm({ dependencies: { "@repo/loupe": "*", ...app }, devDependencies: { "@danarocha/loupe": "0.1.1" } }, { devDependencies: { "@danarocha/loupe": "0.1.1" } }, "0.1.1"),
      NPM,
    );
    const link = "link:../../packages/loupe";
    // pnpm lists a peer it installed for a workspace package under that package's "dependencies".
    const fromPnpm = classify(
      pnpm({ "apps/web": { devDependencies: { "@danarocha/loupe": "0.1.1", "@repo/loupe": link } }, "packages/loupe": { dependencies: { "@danarocha/loupe": "0.1.0" } } }),
      pnpm({ "apps/web": { dependencies: { "@repo/loupe": link }, devDependencies: { "@danarocha/loupe": "0.1.1" } }, "packages/loupe": { devDependencies: { "@danarocha/loupe": "0.1.1" } } }),
    );
    for (const [c, ...layerFields] of [[fromNpm, "peerDependencies", "devDependencies"], [fromPnpm, "dependencies", "devDependencies"]]) {
      assert.deepEqual(
        c.own.map((r) => `${r.importer} ${r.field} ${r.name}`).sort(),
        ["apps/web dependencies @repo/loupe", "apps/web devDependencies @repo/loupe", ...layerFields.map((field) => `packages/loupe ${field} @danarocha/loupe`)].sort(),
      );
      assert.equal(verdict(c), "loupe-only");
    }
    // A move is one line naming the two fields: as two it read as if Loupe was taken out.
    for (const [c, layer] of [[fromNpm, "peerDependencies"], [fromPnpm, "dependencies"]]) {
      assert.deepEqual(render(c, "abc").slice(1), [
        "  Loupe's own entries (2)",
        "    apps/web @repo/loupe: devDependencies → dependencies",
        `    packages/loupe @danarocha/loupe: ${layer} → devDependencies, 0.1.0 → 0.1.1`,
        "Result: loupe-only",
      ]);
    }
  });
});

/** A v9 lockfile: `importers` as `importer → field → name → version`, `snapshots` as `key → field → name → version`. */
function pnpmLockfile(importerFields, snapshots = {}) {
  const quoted = (name) => (name.startsWith("@") ? `'${name}'` : name);
  const lines = ["lockfileVersion: '9.0'", "", "importers:", ""];
  for (const [importer, fields] of Object.entries(importerFields)) {
    lines.push(`  ${importer}:`);
    for (const [field, deps] of Object.entries(fields)) {
      lines.push(`    ${field}:`);
      for (const [name, version] of Object.entries(deps)) {
        lines.push(`      ${quoted(name)}:`, `        specifier: ${version.replace(/\(.*/, "")}`, `        version: ${version}`);
      }
    }
    lines.push("");
  }
  lines.push("snapshots:", "");
  for (const [key, fields] of Object.entries(snapshots)) {
    const empty = Object.keys(fields).length === 0;
    lines.push(`  ${quoted(key)}:${empty ? " {}" : ""}`);
    for (const [field, deps] of Object.entries(fields)) {
      lines.push(`    ${field}:`);
      if (field === "transitivePeerDependencies") lines.push(...deps.map((name) => `      - ${name}`));
      else for (const [name, version] of Object.entries(deps)) lines.push(`      ${quoted(name)}: ${version}`);
    }
    lines.push("");
  }
  return lines.join("\n");
}

describe("what a production install gets", () => {
  // As npm 11 and pnpm 11 wrote it when a production package gained an optional peer the root had for development:
  // no package.json asks for more TypeScript than before, and `--omit=dev` or `--prod` installs it all the same.
  const npm = (web, typescript) =>
    npmLockfile({
      "": { devDependencies: { typescript: "^5.9.3" } },
      "apps/web": web,
      "packages/ui": undefined,
      "apps/web/node_modules/zod": undefined,
      "node_modules/zod": undefined,
      "node_modules/lib": { version: "1.0.0", peerDependencies: { typescript: "*" } },
      "node_modules/typescript": { version: "5.9.3", ...typescript },
    });
  const before = npm({ devDependencies: { tool: "2.0.0" } }, { dev: true });
  const after = npm({ dependencies: { lib: "1.0.0" }, devDependencies: { tool: "2.0.0" } }, { devOptional: true });

  it("reads npm's dev mark, and devOptional as installed", () => {
    const at = (entry) => npmInstalls(npm({}, entry)).get("typescript");
    const gets = (entry) => [...at(entry).production];
    assert.deepEqual(gets({ dev: true }), []);
    assert.deepEqual(gets({ dev: true, optional: true }), []);
    for (const entry of [{}, { devOptional: true }, { optional: true }, { peer: true }]) assert.deepEqual(gets(entry), ["5.9.3"]);
    assert.equal(at({ extraneous: true }), undefined);
  });

  it("names a package npm now installs in production, and doesn't end on loupe-only", () => {
    const c = classify(before, after, NPM);
    assert.deepEqual(c.production, [{ name: "typescript", versions: ["5.9.3"] }]);
    const lines = render(c, "abc", { lockfile: "package-lock.json" });
    assert.deepEqual(lines.slice(1, 3), ["  Now installed in production, for development only before (1)", "    typescript 5.9.3"]);
    assert.equal(lines.at(-1), "Result: other-changes");
    // With no importer of its own changed, which is how it went unseen.
    const flagOnly = classify(npm({}, { dev: true }), npm({}, {}), NPM);
    assert.equal(verdict(flagOnly), "other-changes");
    assert.deepEqual([...flagOnly.own, ...flagOnly.peers, ...flagOnly.moved, ...flagOnly.manifest], []);
    // Only a package that was there for development: a new one is an added dependency's own line.
    assert.deepEqual(classify(npmLockfile(), after, NPM).production, []);
    assert.deepEqual(classify(after, before, NPM).production, []);
  });

  const root = { devDependencies: { typescript: "5.9.3" } };
  const lib = "lib@1.0.0(typescript@5.9.3)";
  const pnpmBefore = pnpmLockfile({ ".": root }, { "typescript@5.9.3": {} });
  const pnpmAfter = pnpmLockfile(
    { ".": root, "apps/web": { dependencies: { lib: "1.0.0(typescript@5.9.3)" } } },
    { [lib]: { optionalDependencies: { typescript: "5.9.3" } }, "typescript@5.9.3": {} },
  );

  it("names it from pnpm's lockfile too, which marks nothing, by following what production depends on", () => {
    const c = classify(pnpmBefore, pnpmAfter);
    assert.deepEqual(c.production, [{ name: "typescript", versions: ["5.9.3"] }]);
    assert.equal(verdict(c), "other-changes");
    assert.deepEqual(classify(pnpmAfter, pnpmBefore).production, []);
  });

  it("follows aliases, optional dependencies and scoped names from every workspace package, and no devDependencies", () => {
    const installs = pnpmInstalls(
      pnpmLockfile(
        {
          "apps/web": { dependencies: { "@repo/loupe": "link:../../packages/loupe", "string-width-cjs": "string-width@4.2.3" } },
          "packages/loupe": { devDependencies: { "@danarocha/loupe": "0.1.1(react@19.3.1)" } },
          "packages/ui": { optionalDependencies: { "@scope/native": "1.0.0" } },
        },
        {
          "@danarocha/loupe@0.1.1(react@19.3.1)": { dependencies: { typescript: "6.0.3" } },
          "@scope/native@1.0.0": { dependencies: { deep: "2.0.0(a@1.0.0(b@1.0.0))" }, transitivePeerDependencies: ["supports-color"] },
          "a@1.0.0(b@1.0.0)": {},
          "deep@2.0.0(a@1.0.0(b@1.0.0))": {},
          "string-width@4.2.3": {},
          "typescript@6.0.3": {},
        },
      ),
    );
    assert.deepEqual(
      Object.fromEntries([...installs].map(([name, { production }]) => [name, [...production]])),
      { "@danarocha/loupe": [], "@scope/native": ["1.0.0"], a: [], deep: ["2.0.0"], "string-width": ["4.2.3"], typescript: [] },
    );
  });

  it("names a development copy that joins production beside another version already there", () => {
    const beside = (root) =>
      npmLockfile({
        "": { devDependencies: { typescript: "^5.9.3" } },
        "node_modules/typescript": { version: "5.9.3", ...root },
        "node_modules/a/node_modules/typescript": { version: "4.9.5" },
      });
    assert.deepEqual(classify(beside({ dev: true }), beside({}), NPM).production, [{ name: "typescript", versions: ["5.9.3"] }]);
    // A development-only package that moves to production at another version is named too.
    const only = (entry) => npmLockfile({ "node_modules/typescript": entry });
    assert.deepEqual(classify(only({ version: "5.9.3", dev: true }), only({ version: "6.0.0" }), NPM).production, [
      { name: "typescript", versions: ["6.0.0"] },
    ]);
    const both = { "typescript@4.9.5": {}, "typescript@5.9.3": {} };
    const web = { dependencies: { old: "typescript@4.9.5" } };
    const c = classify(
      pnpmLockfile({ ".": root, "apps/web": web }, both),
      pnpmLockfile({ ".": root, "apps/web": web, "apps/docs": { dependencies: { typescript: "5.9.3" } } }, both),
    );
    assert.deepEqual(c.production, [{ name: "typescript", versions: ["5.9.3"] }]);
  });

  it("still offers to put the lockfile back where peers are all that differ", () => {
    const web = (peer) => ({ dependencies: { lib: `1.0.0${peer}` } });
    const c = classify(
      pnpmLockfile({ ".": root, "apps/web": web("") }, { "lib@1.0.0": {}, "typescript@5.9.3": {} }),
      pnpmLockfile({ ".": root, "apps/web": web("(typescript@5.9.3)") }, { [lib]: { optionalDependencies: { typescript: "5.9.3" } }, "typescript@5.9.3": {} }),
    );
    assert.deepEqual(c.production, [{ name: "typescript", versions: ["5.9.3"] }]);
    assert.equal(verdict(c), "peers-only");
    assert.match(render(c, "abc")[1], /Now installed in production/);
    // Beside Loupe's own entries it is a change to report: an install isn't expected to make one.
    assert.equal(verdict({ ...c, own: [{}] }), "other-changes");
  });
});

describe("the report's lines", () => {
  const change = (was, now) => {
    // The same specifier on both sides, so that only what resolved changes.
    const at = (version) => pnpmLockfile({ "apps/web": { dependencies: { pkg: version } } }).replace(/specifier: .*/, "specifier: ^1.0.0");
    return render(classify(at(was), at(now)), "abc")[2].replace("    apps/web pkg: ", "");
  };

  it("leave pnpm's peer suffixes out, but for the peers that differ", () => {
    const nest = (react) => `(next@16.5.3(react-dom@19.3.1(react@${react}))(react@${react}))(react@${react})`;
    assert.equal(change(`1.0.0${nest("19.3.1")}`, `1.0.1${nest("19.3.1")}`), "1.0.0 → 1.0.1 (specifier ^1.0.0)");
    assert.equal(change("0.13.11(typescript@5.9.3)(zod@4.4.3)", "0.13.11(typescript@6.0.3)(zod@4.4.3)"), "0.13.11, with typescript 5.9.3 → 6.0.3");
    // One peer, however deep and however often it sits, said once.
    assert.equal(change(`1.0.0${nest("19.3.0")}`, `1.0.0${nest("19.3.1")}`), "1.0.0, with react 19.3.0 → 19.3.1");
    assert.equal(change("1.0.0", "1.0.0(valibot@1.0.0)"), "1.0.0, with valibot none → 1.0.0");
    assert.equal(change("1.0.0(patch_hash=aaa)", "1.0.0(patch_hash=bbb)"), "1.0.0, with patch_hash aaa → bbb");
  });

  it("write both versions out where they differ with nothing to pick out, never that the package is absent", () => {
    const [was, now] = ["1.0.0(a@1.0.0)(b@1.0.0)", "1.0.0(b@1.0.0)(a@1.0.0)"];
    assert.equal(change(was, now), `${was} → ${now}`);
  });

  it("join a move between two fields, keep what else changed in it, and name the field where two lines look alike", () => {
    const at = (fields) => npmLockfile({ "packages/ui": { name: "@repo/ui", ...fields } });
    const lines = (was, now) => render(classify(at(was), at(now), NPM), "abc", { lockfile: "package-lock.json" }).slice(2, -1);
    assert.deepEqual(lines({ devDependencies: { "radix-ui": "latest" } }, { dependencies: { "radix-ui": "^1.6.0" } }), [
      "    packages/ui radix-ui: devDependencies → dependencies, latest → ^1.6.0",
    ]);
    const both = (range) => ({ devDependencies: { react: range }, peerDependencies: { react: range } });
    assert.deepEqual(lines(both("^19.0.0"), both("^19.2.0")), [
      "    packages/ui react (devDependencies): ^19.0.0 → ^19.2.0",
      "    packages/ui react (peerDependencies): ^19.0.0 → ^19.2.0",
    ]);
    // A move and, in a third field, a change in place: neither takes the other's line.
    const moved = lines(
      { devDependencies: { react: "^19.0.0" }, peerDependencies: { react: "^18.0.0" } },
      { dependencies: { react: "^19.0.0" }, peerDependencies: { react: "^19.0.0" } },
    );
    assert.equal(moved.length, 2);
    assert.ok(moved.some((line) => line.endsWith("devDependencies → dependencies")), moved.join("\n"));
    assert.ok(moved.some((line) => line.endsWith("^18.0.0 → ^19.0.0")), moved.join("\n"));
    // Taken out of two fields and put in one: no one move to name.
    assert.equal(lines(both("^19.0.0"), { dependencies: { react: "^19.0.0" } }).length, 3);
  });
});

/** A stand-in `tool` that adds its name and arguments to `calls`, and exits `exit`. */
const recording = (tool, calls, exit = 0) =>
  `require("node:fs").appendFileSync(${JSON.stringify(calls)}, [${JSON.stringify(tool)}, ...process.argv.slice(2)].join(" ") + "\\n");\nprocess.exit(${exit});\n`;

describe("npm lockfile restore", () => {
  const made = [];
  after(() => made.forEach((dir) => rmSync(dir, { recursive: true, force: true })));

  /**
   * An npm repo with Loupe installed and committed, then its lockfile as `now`, or a link to `linkTo`; a stand-in `npm`
   * that exits `exit`.
   */
  function npmRepo(now, { exit = 0, name = "package-lock.json", linkTo } = {}) {
    const work = realpathSync(mkdtempSync(path.join(tmpdir(), "loupe-lockfile-")));
    made.push(work);
    const lock = path.join(work, name);
    // Outside the repository: no program is taken from inside it.
    const bin = mkdtempSync(path.join(tmpdir(), "loupe-bin-"));
    made.push(bin);
    const calls = path.join(bin, "calls");
    standIn(bin, "npm", recording("npm", calls, exit));
    const git = (...args) => execFileSync("git", args, { cwd: work, encoding: "utf8" });
    git("init", "-q");
    git("config", "user.email", "t@example.com");
    git("config", "user.name", "t");
    writeFileSync(path.join(work, "package.json"), JSON.stringify({ name: "shop", workspaces: ["apps/*", "packages/*"] }));
    writeFileSync(lock, npmLockfile());
    git("add", ".");
    git("commit", "-qm", "before");
    mkdirSync(path.join(work, "packages/loupe"), { recursive: true });
    writeFileSync(path.join(work, "packages/loupe/loupe.ledger.json"), "{}\n");
    writeFileSync(lock, withLoupe());
    git("add", ".");
    git("commit", "-qm", "install loupe");
    writeFileSync(lock, now);
    if (linkTo) {
      rmSync(lock);
      symlinkSync(linkTo, lock);
    }
    const run = (command) => {
      const env = { ...process.env, PATH: `${bin}${path.delimiter}${process.env.PATH}` };
      const out = spawnSync(process.execPath, [SCRIPT, command], { cwd: work, encoding: "utf8", env });
      return { ...out, lock: readFileSync(lock, "utf8"), npm: existsSync(calls) ? readFileSync(calls, "utf8").trim().split("\n") : [] };
    };
    return run;
  }
  const peers = {
    "packages/ui/node_modules/@t3-oss/env-core": { version: "0.13.11", peerDependencies: { typescript: "*" } },
    "packages/ui/node_modules/typescript": { version: "6.0.3" },
  };

  it("reports on package-lock.json, and on npm-shrinkwrap.json where there is one, writing nothing", () => {
    for (const name of ["package-lock.json", "npm-shrinkwrap.json"]) {
      const out = npmRepo(withLoupe(), { name })("report");
      assert.equal(out.status, 0, out.stderr);
      assert.match(out.stdout, new RegExp(`^${name.replace(".", "\\.")} against [0-9a-f]+ before:`));
      assert.match(out.stdout, /Result: loupe-only/);
      assert.equal(out.lock, withLoupe());
      assert.deepEqual(out.npm, []);
    }
  });

  it("prints a name with a line break in it on one line, and ends on a folder that isn't under the root", () => {
    const out = npmRepo(npmLockfile({ "/x": { dependencies: { "no-such\npackage": "1.0.0" } } }))("report");
    assert.equal(out.status, 0, out.stderr);
    assert.deepEqual(out.stdout.split("\n").slice(1), [
      "  Changed in a package.json (1)",
      "    /x no-such\\npackage: absent → 1.0.0",
      "Result: other-changes",
      "",
    ]);
  });

  it("takes out npm's leftover alone, keeping what else changed since, once npm ci accepts it", () => {
    // A version only a package's package moved to, which no importer names: the old commit's file would undo it.
    const since = { "node_modules/tslib": { version: "2.8.1" } };
    const out = npmRepo(npmLockfile({ ...since, ...LEFT }))("restore");
    assert.equal(out.status, 0, out.stderr);
    assert.equal(out.lock, npmLockfile(since));
    assert.deepEqual(out.npm, ["npm ci --dry-run --ignore-scripts"]);
  });

  it("takes it out beside other changes too, and keeps those", () => {
    const moved = { "node_modules/radix-ui": { version: "1.7.0" } };
    const out = npmRepo(npmLockfile({ ...moved, ...LEFT }))("restore");
    assert.equal(out.status, 0, out.stderr);
    assert.match(out.stdout, /Result: other-changes/);
    assert.equal(out.lock, npmLockfile(moved));
  });

  it("reads and writes no lockfile that is a symlink, which could lead out of the repo", () => {
    const now = npmLockfile(LEFT);
    const outside = path.join(realpathSync(mkdtempSync(path.join(tmpdir(), "loupe-lockfile-"))), "theirs.json");
    made.push(path.dirname(outside));
    writeFileSync(outside, now);
    const run = npmRepo(now, { linkTo: outside });
    for (const command of ["report", "restore"]) {
      const out = run(command);
      assert.equal(out.status, 2, out.stdout);
      assert.match(out.stderr, /isn't a plain file/);
      assert.deepEqual(out.npm, []);
    }
    assert.equal(readFileSync(outside, "utf8"), now);
  });

  it("puts the leftover back when npm ci refuses the file without it", () => {
    const now = npmLockfile(LEFT);
    const out = npmRepo(now, { exit: 1 })("restore");
    assert.equal(out.status, 1);
    assert.match(out.stderr, /the previous one is back/);
    assert.equal(out.lock, now);
  });

  it("puts the whole lockfile back over a peer re-resolution when npm ci accepts it, and undoes that when it doesn't", () => {
    const now = npmLockfile({ ...peers, ...LEFT });
    const kept = npmRepo(now)("restore");
    assert.equal(kept.status, 0, kept.stderr);
    assert.equal(kept.lock, npmLockfile());
    assert.deepEqual(kept.npm, ["npm ci"]);
    const refused = npmRepo(now, { exit: 1 })("restore");
    assert.equal(refused.status, 1);
    assert.equal(refused.lock, now);
    assert.deepEqual(refused.npm, ["npm ci", "npm ci"]);
  });

  it("restores nothing over Loupe's own entries, a moved version, or a file with nothing to put back", () => {
    for (const [now, status] of [
      [withLoupe(), 1],
      [npmLockfile({ "node_modules/radix-ui": { version: "1.7.0" } }), 1],
      [npmLockfile(), 0],
    ]) {
      const out = npmRepo(now)("restore");
      assert.equal(out.status, status);
      assert.equal(out.lock, now);
      assert.deepEqual(out.npm, []);
    }
  });

  it("names the file it looked for when a repo has none", () => {
    const work = realpathSync(mkdtempSync(path.join(tmpdir(), "loupe-lockfile-")));
    made.push(work);
    writeFileSync(path.join(work, "package.json"), JSON.stringify({ workspaces: ["apps/*"], packageManager: "npm@11.11.0" }));
    const out = spawnSync(process.execPath, [SCRIPT, "report"], { cwd: work, encoding: "utf8" });
    assert.equal(out.status, 2);
    assert.match(out.stderr, /No package-lock\.json at /);
  });
});

describe("a single app, a repo with no workspace", () => {
  const made = [];
  after(() => made.forEach((dir) => rmSync(dir, { recursive: true, force: true })));
  const LEDGER_TEXT = JSON.stringify({ loupe: { package: "@danarocha/loupe", version: "0.2.0" }, productLayer: { app: "." } });
  const YES = JSON.stringify({ formatVersion: 1, untestedAccepted: [] });

  const pnpmText = (typescript, dev = {}) =>
    pnpmLockfile({
      ".": {
        dependencies: { next: "16.3.6", "@t3-oss/env-nextjs": `0.13.11(typescript@${typescript})` },
        devDependencies: { typescript: "5.9.3", ...dev },
      },
    });
  const npmText = (dev = {}, packages = {}) =>
    `${JSON.stringify(
      {
        name: "shop",
        lockfileVersion: 3,
        packages: {
          "": { name: "shop", dependencies: { next: "16.3.6" }, devDependencies: { typescript: "^5.9.3", ...dev } },
          "node_modules/next": { version: "16.3.6" },
          "node_modules/typescript": { version: "5.9.3", dev: true },
          ...packages,
        },
      },
      null,
      2,
    )}\n`;
  const LOUPE = { "@danarocha/loupe": "0.2.0" };
  const npmInstalled = npmText(LOUPE, { "node_modules/@danarocha/loupe": { version: "0.2.0", dev: true } });

  /** A repo at a commit called "before", then its files as `commits` leave them, one commit each; null deletes one. */
  function repo(lockfile, before, ...commits) {
    const work = realpathSync(mkdtempSync(path.join(tmpdir(), "loupe-lockfile-")));
    made.push(work);
    const git = (...args) => execFileSync("git", args, { cwd: work, encoding: "utf8" });
    git("init", "-q");
    git("config", "user.email", "t@example.com");
    git("config", "user.name", "t");
    const put = (files) => {
      for (const [rel, text] of Object.entries(files)) {
        const file = path.join(work, rel);
        mkdirSync(path.dirname(file), { recursive: true });
        if (text === null) rmSync(file);
        else writeFileSync(file, text);
      }
    };
    put({ "package.json": "{}", [lockfile]: before });
    if (lockfile === "pnpm-lock.yaml") put({ "pnpm-workspace.yaml": "onlyBuiltDependencies:\n  - sharp\n" });
    git("add", ".");
    git("commit", "-qm", "before");
    commits.forEach((files, i) => {
      put(files);
      git("add", ".");
      git("commit", "-qm", `commit ${i + 1}`);
    });
    // Outside the repository: no program is taken from inside it.
    const bin = mkdtempSync(path.join(tmpdir(), "loupe-bin-"));
    made.push(bin);
    for (const tool of ["pnpm", "npm"]) standIn(bin, tool, recording(tool, path.join(bin, "calls")));
    const run = (command, ...ahead) =>
      spawnSync(process.execPath, [SCRIPT, command], {
        cwd: work,
        encoding: "utf8",
        env: { ...process.env, PATH: [...ahead, bin, process.env.PATH].join(path.delimiter) },
      });
    const calls = () => (existsSync(path.join(bin, "calls")) ? readFileSync(path.join(bin, "calls"), "utf8").trim() : "");
    return { work, put, run, calls, lock: () => readFileSync(path.join(work, lockfile), "utf8") };
  }

  it("reports its one devDependency as Loupe's own, uncommitted or committed, under pnpm and npm", () => {
    for (const [name, before, after] of [
      ["pnpm-lock.yaml", pnpmText("5.9.3"), pnpmText("5.9.3", LOUPE)],
      ["package-lock.json", npmText(), npmInstalled],
    ]) {
      const files = { [name]: after, "loupe/loupe.ledger.json": LEDGER_TEXT };
      const uncommitted = repo(name, before);
      uncommitted.put(files);
      for (const { run } of [uncommitted, repo(name, before, files)]) {
        const out = run("report");
        assert.equal(out.status, 0, out.stderr);
        assert.match(out.stdout, new RegExp(`^${name.replace(".", "\\.")} against [0-9a-f]+ before:`));
        assert.match(out.stdout, /Loupe's own entries \(1\)\n {4}\. @danarocha\/loupe: absent → 0\.2\.0\n/);
        assert.match(out.stdout, /Result: loupe-only/);
      }
    }
  });

  it("says loupe-and-peers where pnpm resolved a peer again, and puts the lockfile back after the removal", () => {
    const { put, run, calls, lock } = repo("pnpm-lock.yaml", pnpmText("5.9.3"), {
      "pnpm-lock.yaml": pnpmText("6.0.3", LOUPE),
      "loupe/loupe.ledger.json": LEDGER_TEXT,
    });
    assert.match(run("report").stdout, /Result: loupe-and-peers/);
    // loupe remove took the folder and the devDependency; HEAD still has the ledger.
    put({ "pnpm-lock.yaml": pnpmText("6.0.3"), "loupe/loupe.ledger.json": null });
    assert.match(run("report").stdout, /Result: peers-only/);
    const out = run("restore");
    assert.equal(out.status, 0, out.stderr);
    assert.equal(lock(), pnpmText("5.9.3"));
    assert.equal(calls(), "pnpm install --frozen-lockfile");
  });

  // A `.` ahead in PATH finds the repository's own program by a bare name, as Windows does by itself.
  it("puts the lockfile back with the pnpm outside the repository, not the one it holds", () => {
    const { work, put, run, calls, lock } = repo("pnpm-lock.yaml", pnpmText("5.9.3"), {
      "pnpm-lock.yaml": pnpmText("6.0.3", LOUPE),
      "loupe/loupe.ledger.json": LEDGER_TEXT,
    });
    put({ "pnpm-lock.yaml": pnpmText("6.0.3"), "loupe/loupe.ledger.json": null });
    standIn(work, "pnpm", `require("node:fs").writeFileSync(${JSON.stringify(path.join(work, "ran"))}, "");`);
    const out = run("restore", ".");
    assert.equal(existsSync(path.join(work, "ran")), false);
    assert.equal(out.status, 0, out.stderr);
    assert.equal(lock(), pnpmText("5.9.3"));
    assert.equal(calls(), "pnpm install --frozen-lockfile");
  });

  it("has nothing to put back under npm once the devDependency is out, for a folder is no package npm could leave", () => {
    const { put, run, calls, lock } = repo("package-lock.json", npmText(), {
      "package-lock.json": npmInstalled,
      "loupe/loupe.ledger.json": LEDGER_TEXT,
    });
    put({ "package-lock.json": npmText(), "loupe/loupe.ledger.json": null });
    assert.match(run("report").stdout, /Result: unchanged/);
    const out = run("restore");
    assert.equal(out.status, 0, out.stderr);
    assert.match(out.stdout, /already matches/);
    assert.equal(lock(), npmText());
    assert.equal(calls(), "");
  });

  it("goes by the install's ledger where HEAD has the check's yes at the other place, and refuses two installs", () => {
    const installs = { "pnpm-lock.yaml": pnpmText("5.9.3", LOUPE), "loupe/loupe.ledger.json": LEDGER_TEXT };
    const beside = (text) =>
      repo("pnpm-lock.yaml", pnpmText("5.9.3"), { "packages/loupe/loupe.ledger.json": text }, installs).run("report");
    const yes = beside(YES);
    assert.match(yes.stdout, /against [0-9a-f]+ commit 1:/);
    const two = beside(LEDGER_TEXT);
    assert.equal(two.status, 2);
    assert.match(two.stderr, /recorded in two places/);
  });
});

describe("lockfile restore", () => {
  const work = realpathSync(mkdtempSync(path.join(tmpdir(), "loupe-lockfile-")));
  after(() => rmSync(work, { recursive: true, force: true }));
  const git = (...args) => execFileSync("git", args, { cwd: work, encoding: "utf8" }).trim();
  // Outside the repository: no program is taken from inside it.
  const bin = mkdtempSync(path.join(tmpdir(), "loupe-bin-"));
  after(() => rmSync(bin, { recursive: true, force: true }));
  const fakePnpm = (exitCode) => standIn(bin, "pnpm", recording("pnpm", path.join(bin, "calls"), exitCode));
  const run = (...args) =>
    spawnSync(process.execPath, [SCRIPT, ...args], {
      cwd: work,
      encoding: "utf8",
      env: { ...process.env, PATH: `${bin}${path.delimiter}${process.env.PATH}` },
    });
  const lock = path.join(work, "pnpm-lock.yaml");
  const installed = lockfile({
    "apps/app": { "@danarocha/loupe": ["0.0.2", "0.0.2"] },
    "packages/env": { "@t3-oss/env-nextjs": ["^0.13.10", "0.13.11(typescript@6.0.3)(zod@4.4.3)"] },
  });
  const residue = lockfile({
    "packages/env": { "@t3-oss/env-nextjs": ["^0.13.10", "0.13.11(typescript@6.0.3)(zod@4.4.3)"] },
  });
  const original = lockfile({
    "packages/env": { "@t3-oss/env-nextjs": ["^0.13.10", "0.13.11(typescript@5.9.3)(zod@4.4.3)"] },
  });

  git("init", "-q");
  git("config", "user.email", "t@example.com");
  git("config", "user.name", "t");
  writeFileSync(path.join(work, "pnpm-workspace.yaml"), "packages:\n  - apps/*\n");
  writeFileSync(path.join(work, ".gitignore"), ".bin/\n");
  writeFileSync(lock, original);
  git("add", ".");
  git("commit", "-qm", "before");
  mkdirSync(path.join(work, "packages/loupe"), { recursive: true });
  writeFileSync(path.join(work, "packages/loupe/loupe.ledger.json"), "{}\n");
  writeFileSync(lock, installed);
  git("add", ".");
  git("commit", "-qm", "install loupe");

  it("reports against the commit before the ledger was added", () => {
    writeFileSync(lock, residue);
    const out = run("report");
    assert.equal(out.status, 0);
    assert.match(out.stdout, /against [0-9a-f]+ before:/);
    assert.match(out.stdout, /Result: peers-only/);
  });

  it("puts the lockfile back when pnpm accepts it frozen", () => {
    fakePnpm(0);
    writeFileSync(lock, residue);
    const out = run("restore", "--base", "auto");
    assert.equal(out.status, 0, out.stderr);
    assert.equal(readFileSync(lock, "utf8"), original);
    assert.match(readFileSync(path.join(bin, "calls"), "utf8"), /pnpm install --frozen-lockfile/);
  });

  it("keeps the current lockfile when pnpm refuses the old one", () => {
    fakePnpm(1);
    writeFileSync(lock, residue);
    const out = run("restore", "--base", "auto");
    assert.equal(out.status, 1);
    assert.equal(readFileSync(lock, "utf8"), residue);
  });

  it("refuses to restore over anything but peer re-resolutions", () => {
    fakePnpm(0);
    writeFileSync(lock, installed);
    const out = run("restore");
    assert.equal(out.status, 1);
    assert.match(out.stderr, /Not restoring/);
    assert.equal(readFileSync(lock, "utf8"), installed);
  });
});
