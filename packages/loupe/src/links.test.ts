// Where Loupe's commands write when a link is on the way: `generate` in the Product layer's own folders, `init` and
// `remove` inside the repo, `meta` inside its output folder. The links are real, and what they lead to is compared whole.

import { existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, describe, expect, it, vi } from "vitest";
import { APP_LEDGER, cli, commit, committedRepo, type Files, git, installedRepo, LEDGER, SINGLE_YES, singleApp, snapshot } from "./compat/repo.fixture.js";
import { appFolderFiles } from "./init/product-layer.js";
import { loupe } from "./json.fixture.js";
import { linkLeadingOut, linksOnTheWay } from "./links.js";
import { parseMetaArgs } from "./meta/command.js";
import { writeMeta } from "./meta/write.js";
import type { ModuleMeta } from "./meta/types.js";

const temps: string[] = [];
afterAll(() => {
  for (const dir of temps) rmSync(dir, { recursive: true, force: true });
});

/** A folder beside the repo, holding `files`. */
function outsideFolder(files: Record<string, string> = {}): string {
  const dir = mkdtempSync(path.join(tmpdir(), "loupe-outside-"));
  temps.push(dir);
  for (const [file, text] of Object.entries(files)) write(dir, file, text);
  return dir;
}

function write(dir: string, file: string, text: string): void {
  mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
  writeFileSync(path.join(dir, file), text);
}

/** Makes `at` a link to `to`, in place of what is there. */
function linkTo(root: string, at: string, to: string): void {
  const link = path.join(root, at);
  mkdirSync(path.dirname(link), { recursive: true });
  rmSync(link, { recursive: true, force: true });
  symlinkSync(to, link);
}

const read = (root: string, file: string) => readFileSync(path.join(root, file), "utf8");

const SINGLE = ["generate", "--design-system", "components/ui", "--app", "."];
const WORKSPACE = ["generate", "--design-system", "packages/design-system", "--app", "apps/web", "--specifier", "@repo/loupe"];
/** The two places a Product layer is, each with the command that fills it the first time. */
const LAYERS: [layer: string, argv: string[], base: () => string][] = [
  ["loupe", SINGLE, () => committedRepo({}, singleApp("npm"))],
  ["packages/loupe", WORKSPACE, () => committedRepo()],
];

/** The path of the design system's button Adapter in the layer, wherever this repo's mirrors it. */
async function buttonAdapter(layer: string, argv: string[], base: () => string): Promise<string> {
  const root = base();
  expect((await cli(root, argv)).code).toBe(0);
  const found = Object.keys(snapshot(path.join(root, layer))).find((file) => /^adapters\/ds\/.*button\.tsx$/.test(file));
  if (found === undefined) throw new Error("no Adapter for the button");
  return found;
}

describe.each(LAYERS)("loupe generate into %s", (layer, argv, base) => {
  /** Refused with `link` named, with and without --check, and neither the repo nor `outside` changed. */
  const refuses = async (root: string, link: string, outside: string) => {
    const before = [snapshot(root), snapshot(outside)];
    for (const flags of [[], ["--check"]]) {
      const { code, text } = await cli(root, [...argv, ...flags]);
      expect(text).toBe(
        `${link} is a link, and loupe generate writes only in the Product layer's own folders. Delete the link, or put a folder in its place, then run it again.`,
      );
      expect(code).toBe(1);
    }
    expect([snapshot(root), snapshot(outside)]).toEqual(before);
  };

  it.each(["adapters", "meta", "adapters/ds"])("refuses %s when it is a link out of the repo", async (folder) => {
    const root = base();
    const outside = outsideFolder();
    linkTo(root, `${layer}/${folder}`, outside);
    await refuses(root, `${layer}/${folder}`, outside);
  });

  it("refuses a linked folder that holds a file where an Adapter goes, and leaves the file", async () => {
    const button = await buttonAdapter(layer, argv, base);
    const root = base();
    const outside = outsideFolder({ [path.posix.relative("adapters/ds", button)]: "// somebody's own\n" });
    linkTo(root, `${layer}/adapters/ds`, outside);
    await refuses(root, `${layer}/adapters/ds`, outside);
  });

  it("refuses a linked folder that holds an earlier run's files, stale ones too", async () => {
    const root = base();
    expect((await cli(root, argv)).code).toBe(0);
    const outside = outsideFolder();
    renameSync(path.join(root, layer, "meta"), path.join(outside, "meta"));
    writeFileSync(path.join(outside, "meta/notes.loupe-tmp"), "mine\n");
    linkTo(root, `${layer}/meta`, path.join(outside, "meta"));
    await refuses(root, `${layer}/meta`, outside);
  });

  it("refuses a link to nothing", async () => {
    const root = base();
    const outside = outsideFolder();
    linkTo(root, `${layer}/adapters`, path.join(outside, "not-there"));
    await refuses(root, `${layer}/adapters`, outside);
  });

  // It leads somewhere `generate` doesn't look for files that aren't its own, and `remove` finds none of what is there.
  it.each([
    ["another folder of the repo", (root: string) => path.join(root, "elsewhere")],
    ["another folder of the layer", (root: string) => path.join(root, layer, "elsewhere")],
  ])("refuses a link to %s", async (_what, to) => {
    const root = base();
    write(to(root), "notes.txt", "mine\n");
    linkTo(root, `${layer}/adapters/ds`, to(root));
    await refuses(root, `${layer}/adapters/ds`, to(root));
  });

  it("never writes through a link where it stages a file", async () => {
    const button = await buttonAdapter(layer, argv, base);
    const root = base();
    const outside = outsideFolder({ "a.txt": "a\n", "b.txt": "b\n" });
    linkTo(root, `${layer}/${button}.loupe-tmp`, path.join(outside, "a.txt"));
    linkTo(root, `${layer}/adapt-list.json.loupe-tmp`, path.join(outside, "b.txt"));
    const before = snapshot(outside);
    const { code, text } = await cli(root, argv);
    expect(code, text).toBe(0);
    expect(snapshot(outside)).toEqual(before);
    // The run is whole: its files are files, and nothing staged is left.
    for (const file of [button, "adapt-list.json"]) {
      expect(lstatSync(path.join(root, layer, file)).isFile()).toBe(true);
      expect(lstatSync(path.join(root, layer, `${file}.loupe-tmp`), { throwIfNoEntry: false })).toBeUndefined();
    }
    expect((await cli(root, [...argv, "--check"])).code).toBe(0);
  });

  it("puts its file in the place of a link to one, and leaves what the link led to", async () => {
    const button = await buttonAdapter(layer, argv, base);
    const root = base();
    const outside = outsideFolder({ "button.tsx": "// somebody's own\n" });
    linkTo(root, `${layer}/${button}`, path.join(outside, "button.tsx"));
    const before = snapshot(outside);
    expect((await cli(root, argv)).code).toBe(0);
    expect(snapshot(outside)).toEqual(before);
    expect(lstatSync(path.join(root, layer, button)).isFile()).toBe(true);
  });

  it("refuses the layer's own folder when it is a link out of the repo", async () => {
    const root = base();
    expect((await cli(root, argv)).code).toBe(0);
    const outside = outsideFolder();
    renameSync(path.join(root, layer), path.join(outside, "layer"));
    linkTo(root, layer, path.join(outside, "layer"));
    const before = [snapshot(root), snapshot(outside)];
    for (const flags of [[], ["--check"]]) {
      const { code, text } = await cli(root, [...argv, ...flags]);
      expect(code).toBe(1);
      expect(text).toContain(`${layer} is outside the repo at ${root}`);
      expect(text).toContain(`${layer} is a link that leads out of it, or to nothing.`);
    }
    expect([snapshot(root), snapshot(outside)]).toEqual(before);
  });

  it("writes where the layer's own folder leads when that is in the repo", async () => {
    const root = base();
    mkdirSync(path.join(root, "libs/loupe"), { recursive: true });
    linkTo(root, layer, path.join(root, "libs/loupe"));
    const { code, text } = await cli(root, argv);
    expect(code, text).toBe(0);
    expect(existsSync(path.join(root, "libs/loupe/adapt-list.json"))).toBe(true);
    expect(lstatSync(path.join(root, layer)).isSymbolicLink()).toBe(true);
  });

  it("writes a file again though an interrupted run left it staged", async () => {
    const button = await buttonAdapter(layer, argv, base);
    const root = base();
    expect((await cli(root, argv)).code).toBe(0);
    const written = read(root, `${layer}/${button}`);
    rmSync(path.join(root, layer, button));
    write(root, `${layer}/${button}.loupe-tmp`, "half");
    const { code, text } = await cli(root, argv);
    expect(code, text).toBe(0);
    expect(read(root, `${layer}/${button}`)).toBe(written);
    expect(existsSync(path.join(root, layer, `${button}.loupe-tmp`))).toBe(false);
  });
});

/** `init` in each kind of repo, with the ledger it writes. */
const INSTALLS: [layer: string, argv: string[], ledger: string, base: Files | undefined][] = [
  ["packages/loupe", ["init"], LEDGER, undefined],
  ["loupe", ["init", ...SINGLE_YES], APP_LEDGER, singleApp("npm")],
];

describe.each(INSTALLS)("loupe init into %s", (layer, argv, ledger, base) => {
  const refuses = async (root: string, outside: string, sentence: string) => {
    commit(root, "a link");
    const before = [snapshot(root), snapshot(outside)];
    const { code, text } = await cli(root, argv);
    expect(text).toContain(sentence);
    expect(text.endsWith("Nothing was written.")).toBe(true);
    expect(code).toBe(1);
    expect([snapshot(root), snapshot(outside)]).toEqual(before);
  };
  /** In a single app, a folder that is already there is Loupe's only when it holds the `next.cjs` that `init` writes. */
  const asLoupes = (root: string) => {
    if (layer === "loupe") write(root, "loupe/next.cjs", appFolderFiles().get("next.cjs") ?? "");
  };
  const LEAVES = "is a link that leads out of the repo, or to nothing. Loupe only edits files inside it.";

  it.each([
    ["to nothing", (outside: string) => path.join(outside, "not-there")],
    ["out of the repo", (outside: string) => outside],
  ])("refuses the layer's folder when it is a link %s", async (_where, to) => {
    const root = committedRepo({}, base);
    const outside = outsideFolder();
    linkTo(root, layer, to(outside));
    await refuses(root, outside, `${layer} ${LEAVES}`);
  });

  it.each([
    ["nothing", (outside: string) => path.join(outside, "not-there.json")],
    ["a file outside the repo", (outside: string) => path.join(outside, "settings.json")],
  ])("refuses a ledger that is a link to %s", async (_what, to) => {
    const root = committedRepo({}, base);
    const outside = outsideFolder({ "settings.json": '{ "untestedAccepted": [] }\n' });
    linkTo(root, ledger, to(outside));
    await refuses(root, outside, `${ledger} ${LEAVES}`);
  });

  it("refuses a file of the layer's that is a link to nothing", async () => {
    const root = committedRepo({}, base);
    const outside = outsideFolder();
    const file = layer === "loupe" ? "mount-off.tsx" : "mount.tsx";
    linkTo(root, `${layer}/${file}`, path.join(outside, "not-there.tsx"));
    asLoupes(root);
    await refuses(root, outside, `${layer}/${file} ${LEAVES}`);
  });

  it.each(["adapters", "meta"])("refuses %s, a folder of generate's, when it is a link", async (folder) => {
    const root = committedRepo({}, base);
    const outside = outsideFolder();
    linkTo(root, `${layer}/${folder}`, outside);
    asLoupes(root);
    await refuses(root, outside, `${layer}/${folder} is a link, and loupe generate writes only in`);
  });

  // Which folders it has below those is known only once it has read the design system, after init's own writes.
  it("stops at generate where a folder further down is a link, with nothing written there", async () => {
    const root = committedRepo({}, base);
    const outside = outsideFolder();
    linkTo(root, `${layer}/adapters/ds`, outside);
    asLoupes(root);
    commit(root, "a link");
    const { code, text } = await cli(root, argv);
    expect(code).toBe(1);
    expect(text).toContain(`${layer}/adapters/ds is a link, and loupe generate writes only in`);
    expect(snapshot(outside)).toEqual({});
  });
});

describe("loupe check, where it would record a yes", () => {
  const LINKS: [what: string, at: string, to: (outside: string) => string][] = [
    ["the ledger is a link to nothing", LEDGER, (outside) => path.join(outside, "not-there.json")],
    ["the ledger is a link to a file outside the repo", LEDGER, (outside) => path.join(outside, "settings.json")],
    ["the layer is a link out of the repo", "packages/loupe", (outside) => outside],
  ];

  it.each(LINKS)("refuses before it asks when %s", async (_when, at, to) => {
    const root = committedRepo({ "apps/web/.babelrc": "{}\n" });
    const outside = outsideFolder({ "settings.json": '{ "mine": 1 }\n' });
    linkTo(root, at, to(outside));
    const before = [snapshot(root), snapshot(outside)];
    for (const flags of [[], ["--accept-untested", "bundler"]]) {
      const { code, text } = await cli(root, ["check", ...flags], { answers: ["yes"] });
      expect(text).toContain(`${at} is a link that leads out of the repo, or to nothing. Loupe only edits files inside it.`);
      expect(text).not.toContain("Continue?");
      expect(text.endsWith("Nothing was written.")).toBe(true);
      expect(code).toBe(1);
    }
    expect([snapshot(root), snapshot(outside)]).toEqual(before);
    const { out } = await loupe(root, ["check", "--json", "--accept-untested", "bundler"]);
    expect(JSON.parse(out.join("\n"))).toMatchObject({ outcome: "refused", reason: "outside-repo" });
  });
});

describe("loupe check, when nothing is left to accept", () => {
  it("refuses a layer that is a link out of the repo, and does not trust its ledger", async () => {
    const { root } = await installedRepo();
    const outside = outsideFolder();
    renameSync(path.join(root, "packages/loupe"), path.join(outside, "loupe"));
    linkTo(root, "packages/loupe", path.join(outside, "loupe"));
    const before = [snapshot(root), snapshot(outside)];
    const { code, text } = await cli(root, ["check"]);
    expect(text).toContain("packages/loupe is a link that leads out of the repo, or to nothing. Loupe only edits files inside it.");
    expect(text).not.toContain("Result: works here.");
    expect(text.endsWith("Nothing was written.")).toBe(true);
    expect(code).toBe(1);
    expect([snapshot(root), snapshot(outside)]).toEqual(before);
    const { out } = await loupe(root, ["check", "--json"]);
    expect(JSON.parse(out.join("\n"))).toMatchObject({ outcome: "refused", reason: "outside-repo" });
  });

  it("refuses a yes recorded in a ledger a link leads out of the repo", async () => {
    const root = committedRepo({ "apps/web/.babelrc": "{}\n" });
    const outside = outsideFolder();
    mkdirSync(path.join(outside, "loupe"));
    writeFileSync(
      path.join(outside, "loupe/loupe.ledger.json"),
      `${JSON.stringify({ untestedAccepted: [{ app: "apps/web", item: "bundler", seen: ".babelrc", acceptedAt: "2026-01-01T00:00:00.000Z" }] }, null, 2)}\n`,
    );
    linkTo(root, "packages/loupe", path.join(outside, "loupe"));
    const before = [snapshot(root), snapshot(outside)];
    const { code, text } = await cli(root, ["check"]);
    expect(text).toContain("packages/loupe is a link that leads out of the repo, or to nothing. Loupe only edits files inside it.");
    expect(text).not.toContain("accepted before");
    expect(text.endsWith("Nothing was written.")).toBe(true);
    expect(code).toBe(1);
    expect([snapshot(root), snapshot(outside)]).toEqual(before);
  });
});

describe("a file loupe init edits that is a link out of the repo", () => {
  const FILES = ["apps/web/next.config.ts", "apps/web/package.json", "biome.jsonc"];
  /** Moves `file` out of the repo and leaves a link to it. */
  const moveOut = (root: string, file: string): string => {
    const outside = outsideFolder({ [path.basename(file)]: read(root, file) });
    linkTo(root, file, path.join(outside, path.basename(file)));
    commit(root, "link a file out");
    return outside;
  };

  it.each(FILES)("%s stops a first install", async (file) => {
    const root = committedRepo();
    const outside = moveOut(root, file);
    const before = [snapshot(root), snapshot(outside)];
    const { code, text } = await cli(root, ["init"]);
    expect(text).toContain(`${file} leads out of the repo through a link. Loupe only edits files inside it. Put the file in the repo, then rerun.`);
    expect(code).toBe(1);
    expect([snapshot(root), snapshot(outside)]).toEqual(before);
  });

  it.each(FILES)("%s is left alone by a rerun with no edit to make there", async (file) => {
    const { root } = await installedRepo();
    const outside = moveOut(root, file);
    const before = snapshot(outside);
    const { code, text } = await cli(root, ["init"]);
    expect(code, text).toBe(0);
    expect(snapshot(outside)).toEqual(before);
  });

  it.each(FILES)("%s is left as is by loupe remove, which says so", async (file) => {
    const { root } = await installedRepo();
    const outside = moveOut(root, file);
    const before = snapshot(outside);
    const { code, text } = await cli(root, ["remove"], { install: () => 0 });
    expect(code).toBe(1);
    expect(text).toContain(`${file}: it leads out of the repo through a link; left as is`);
    expect(snapshot(outside)).toEqual(before);
  });

  it("is edited where it leads when that is in the repo", async () => {
    const root = committedRepo();
    const config = "apps/web/next.config.ts";
    write(root, "config/next.config.ts", read(root, config));
    linkTo(root, config, path.join(root, "config/next.config.ts"));
    commit(root, "link a file");
    const { code, text } = await cli(root, ["init"]);
    expect(code, text).toBe(0);
    expect(read(root, "config/next.config.ts")).toContain("withLoupe");
  });
});

describe("loupe remove in a layer with links", () => {
  it("refuses a layer that is a link out of the repo", async () => {
    const { root } = await installedRepo();
    const outside = outsideFolder();
    renameSync(path.join(root, "packages/loupe"), path.join(outside, "loupe"));
    linkTo(root, "packages/loupe", path.join(outside, "loupe"));
    commit(root, "link the layer out");
    const before = [snapshot(root), snapshot(outside)];
    const { code, text } = await cli(root, ["remove"], { install: () => 0 });
    expect(code).toBe(1);
    expect(text).toContain("packages/loupe is a link that leads out of the repo, or to nothing.");
    expect([snapshot(root), snapshot(outside)]).toEqual(before);
  });

  /** Moves `folder` to `to` in the repo and leaves a link in its place. */
  const moveAway = (root: string, folder: string, to: string) => {
    mkdirSync(path.dirname(path.join(root, to)), { recursive: true });
    renameSync(path.join(root, folder), path.join(root, to));
    symlinkSync(path.relative(path.dirname(path.join(root, folder)), path.join(root, to)), path.join(root, folder));
  };

  // `init` and `generate` take such a link, but what `remove` would delete is not under the layer's own folder.
  it.each([
    ["the layer is a committed link", "packages/loupe", "shared/loupe", true],
    ["the layer is a link nothing has committed", "packages/loupe", "shared/loupe", false],
    ["a folder above it is a committed link", "packages", "workspace", true],
  ])("refuses before it writes where %s to another folder of the repo", async (_when, link, to, commits) => {
    const { root } = await installedRepo();
    moveAway(root, link, to);
    if (commits) commit(root, "link the layer");
    const before = snapshot(root);
    for (const flags of [[], ["--allow-dirty"]]) {
      const { code, text } = await cli(root, ["remove", ...flags], { install: () => 0 });
      expect(text).toBe(
        `${link} is a link to ${to}, and loupe remove deletes only in the Product layer's own folders. Move ${to} to ${link}, in place of the link, commit, then run loupe remove again.\nNothing was written.`,
      );
      expect(code).toBe(1);
    }
    expect(snapshot(root)).toEqual(before);
    const { out } = await loupe(root, ["remove", "--json"]);
    expect(JSON.parse(out.join("\n"))).toMatchObject({
      outcome: "needs-attention",
      next: [{ kind: "loupe", args: ["remove"] }],
      details: { reverted: [], deleted: [], kept: [{ file: link }] },
    });

    // What it says to do is enough.
    rmSync(path.join(root, link));
    renameSync(path.join(root, to), path.join(root, link));
    commit(root, "the folder back");
    const after = await cli(root, ["remove"], { install: () => 0 });
    expect(after.code, after.text).toBe(0);
    expect(existsSync(path.join(root, LEDGER))).toBe(false);
  });

  it.each([
    ["git still lists the files that were there", false],
    ["git lists the link", true],
  ])("deletes nothing through a linked folder where %s", async (_when, commits) => {
    const { root } = await installedRepo();
    const outside = outsideFolder();
    renameSync(path.join(root, "packages/loupe/meta"), path.join(outside, "meta"));
    linkTo(root, "packages/loupe/meta", path.join(outside, "meta"));
    if (commits) commit(root, "link a folder");
    const before = snapshot(outside);
    const { code, text } = await cli(root, ["remove", "--allow-dirty"], { install: () => 0 });
    expect(code).toBe(1);
    expect(text).toMatch(/✗ packages\/loupe\/meta.*: behind a link, which Loupe never makes; left as is/);
    expect(snapshot(outside)).toEqual(before);
    expect(git(root, "status", "--porcelain")).not.toContain("?? packages/loupe/loupe.ledger.json");
  });
});

describe("loupe meta", () => {
  const module = (source: string) => ({ source, files: {}, exports: {}, engine: "ts-morph" }) as unknown as ModuleMeta;

  it.each(["ui", "ui/button.tsx.json"])("refuses %s when it is a link out of the output folder, before writing", (link) => {
    const outside = outsideFolder({ "button.tsx.json": "mine\n" });
    const out = outsideFolder();
    linkTo(out, link, link === "ui" ? outside : path.join(outside, "button.tsx.json"));
    const before = [snapshot(out), snapshot(outside)];
    expect(() => writeMeta(out, [module("a.tsx"), module("ui/button.tsx")])).toThrow(
      `${path.join(out, link)} is a link that leads out of ${out}, or to nothing. Delete it, then run it again.`,
    );
    expect([snapshot(out), snapshot(outside)]).toEqual(before);
  });

  it("writes through links that stay in the repo, the default folder's own too", () => {
    const repo = outsideFolder({ "pnpm-workspace.yaml": "packages: [ds]\n", "generated/a.txt": "", "ds/meta/a.txt": "" });
    linkTo(repo, "ds/meta/ui", path.join(repo, "generated"));
    writeMeta(path.join(repo, "ds/meta"), [module("ui/button.tsx")]);
    expect(existsSync(path.join(repo, "generated/button.tsx.json"))).toBe(true);
    linkTo(repo, "ds/meta", path.join(repo, "generated"));
    const at = vi.spyOn(process, "cwd").mockReturnValue(path.join(repo, "ds"));
    try {
      expect(parseMetaArgs([])).toMatchObject({ outDir: path.join(repo, "ds/meta") });
    } finally {
      at.mockRestore();
    }
  });

  it("asks for --out when the default folder is a link that leads out", () => {
    const cwd = outsideFolder();
    linkTo(cwd, "meta", outsideFolder());
    const at = vi.spyOn(process, "cwd").mockReturnValue(cwd);
    try {
      expect(parseMetaArgs([])).toBe(
        "meta is a link that leads out of the repo, or to nothing. Name the folder to write in with --out <dir>.",
      );
      expect(parseMetaArgs(["--out", "meta"])).toMatchObject({ outDir: path.join(cwd, "meta") });
    } finally {
      at.mockRestore();
    }
  });

  it("writes into an output folder that is a link, and through links that stay in it", () => {
    const real = outsideFolder();
    mkdirSync(path.join(real, "parts"));
    linkTo(real, "ui", "parts");
    const at = path.join(outsideFolder(), "meta");
    symlinkSync(real, at);
    writeMeta(at, [module("ui/button.tsx")]);
    expect(existsSync(path.join(real, "parts/button.tsx.json"))).toBe(true);
  });
});

describe("the links on the way to a file", () => {
  it("are named from the root, outermost first, up to what isn't there", () => {
    const root = outsideFolder({ "real/inner/a.txt": "" });
    linkTo(root, "one", "real");
    linkTo(root, "real/two", "inner");
    expect(linksOnTheWay(root, "one/two/a.txt")).toEqual(["one", "one/two"]);
    expect(linksOnTheWay(root, "one/none/two")).toEqual(["one"]);
    expect(linksOnTheWay(root, "real/inner/a.txt")).toEqual([]);
  });

  it("end at a file where a folder was looked for, and at a link to itself", () => {
    const root = outsideFolder({ "a.txt": "" });
    linkTo(root, "file", "a.txt");
    linkTo(root, "round", "round");
    expect(linksOnTheWay(root, "a.txt/b/c")).toEqual([]);
    expect(linksOnTheWay(root, "file/b")).toEqual(["file"]);
    expect(linksOnTheWay(root, "round/b")).toEqual(["round"]);
    expect(linkLeadingOut(root, "round/b")).toBe("round");
  });

  it("lead out past one that stays in", () => {
    const root = outsideFolder({ "real/a.txt": "" });
    linkTo(root, "one", "real");
    linkTo(root, "real/away", outsideFolder());
    expect(linkLeadingOut(root, "one/a.txt")).toBeUndefined();
    expect(linkLeadingOut(root, "one/away/b.txt")).toBe("one/away");
  });
});
