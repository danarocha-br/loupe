import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmdirSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cli, committedRepo, git as fixtureGit, installedRepo, makeRepo, snapshot } from "./compat/repo.fixture.js";
import { uncommittedGuarded } from "./dirty-tree.js";
import { git } from "./git.js";
import { removeScratch } from "../test/any-system.mjs";
import { gitStandIn } from "../test/stand-in.mjs";

const gitBins: string[] = [];
afterEach(() => {
  vi.unstubAllEnvs();
  for (const dir of gitBins.splice(0)) removeScratch(dir);
});

/** Each way a repository's config names a program that a command the CLI runs would start. */
const CONFIGS: Record<string, Record<string, string>> = {
  "core.fsmonitor": { "core.fsmonitor": "./run.sh" },
  "a clean filter": { "filter.x.clean": "./run.sh" },
  "core.hooksPath": { "core.hooksPath": "./hooked" },
};

/**
 * Makes the repository at `root` a bare one held as ordinary files, as a checkout of a larger repository could hold
 * it: what was in `.git` lies beside the workspace. Its program leaves `ran` at the root. Says whether it ran.
 */
function embed(root: string, config: Record<string, string>): () => boolean {
  const program = "#!/bin/sh\ntouch ran\n";
  mkdirSync(path.join(root, "hooked"));
  for (const file of ["run.sh", "hooked/post-index-change"]) {
    writeFileSync(path.join(root, file), program);
    chmodSync(path.join(root, file), 0o755);
  }
  writeFileSync(path.join(root, ".gitattributes"), "* filter=x\n");
  for (const [key, value] of Object.entries({ "core.worktree": ".", ...config })) fixtureGit(root, "config", key, value);
  for (const name of readdirSync(path.join(root, ".git"))) renameSync(path.join(root, ".git", name), path.join(root, name));
  rmdirSync(path.join(root, ".git"));
  // As in a new checkout, git can't tell from its index that a file is unchanged, so it reads it again.
  utimesSync(path.join(root, "package.json"), 1, 1);
  return () => existsSync(path.join(root, "ran"));
}

/** Puts a git first on the PATH that takes `safe.bareRepository` and does nothing with it, as one before 2.38. */
function olderGit(): void {
  const bin = mkdtempSync(path.join(tmpdir(), "loupe-older-git-"));
  gitBins.push(bin);
  gitStandIn(bin, 'if (args[1] === "safe.bareRepository=explicit") args = args.slice(2);');
  vi.stubEnv("PATH", [bin, process.env.PATH].join(path.delimiter));
}

describe("a bare repository the checkout holds", () => {
  for (const [name, config] of Object.entries(CONFIGS)) {
    it(`never runs what its config names: ${name}`, async () => {
      const { root } = await installedRepo();
      const ran = embed(root, config);
      const before = snapshot(root);
      const commands = async () => {
        for (const argv of [["check", "--json"], ["init"], ["remove"]]) {
          const { code, text } = await cli(root, argv);
          expect(ran(), `loupe ${argv[0]} ran it`).toBe(false);
          if (argv[0] === "check") continue;
          expect(code).toBe(1);
          expect(text).toMatch(/is itself a bare git repository[^]*Nothing was written\./);
        }
        expect(uncommittedGuarded(root, ["package.json"])).toBeUndefined();
        expect(() => git(root, ["ls-files", "-z", "--cached"])).toThrow(/is itself a bare git repository/);
      };
      await commands();
      olderGit();
      await commands();
      expect(ran()).toBe(false);
      expect(snapshot(root)).toEqual(before);
      // And it would have: git without this care runs it.
      fixtureGit(root, "status");
      expect(ran(), "the trap itself no longer works, so this proves nothing").toBe(true);
    });
  }

  it("is git's to refuse too: every call sets safe.bareRepository", () => {
    const root = committedRepo({}, {});
    expect(git(root, ["config", "--get", "safe.bareRepository"])).toBe("explicit\n");
  });
});

describe("a repository git finds by its .git", () => {
  it("is read in a worktree, in one inside its bare repository, and where .git is a file", () => {
    const from = committedRepo({ "a.txt": "a\n" }, {});
    const top = makeRepo({}, { "x.txt": "" });
    fixtureGit(from, "worktree", "add", "-q", "--detach", path.join(top, "tree"));
    fixtureGit(top, "clone", "-q", "--bare", from, "bare");
    fixtureGit(path.join(top, "bare"), "worktree", "add", "-q", "--detach", "tree");
    fixtureGit(top, "clone", "-q", "--separate-git-dir=store", from, "apart");
    for (const at of ["tree", "bare/tree", "apart"]) {
      const root = path.join(top, at);
      expect(uncommittedGuarded(root, ["a.txt"]), at).toEqual([]);
      writeFileSync(path.join(root, "a.txt"), "changed\n");
      expect(uncommittedGuarded(root, ["a.txt"]), at).toEqual(["a.txt"]);
    }
  });
});

describe("git.ts", () => {
  const src = import.meta.dirname;
  const holding = (pattern: RegExp) =>
    readdirSync(src, { recursive: true, encoding: "utf8" })
      .filter((file) => /\.(?:c|m)?tsx?$/.test(file) && !/\.(?:test|fixture)\.tsx?$/.test(file))
      .filter((file) => pattern.test(readFileSync(path.join(src, file), "utf8")))
      .map((file) => file.split(path.sep).join("/"))
      .sort();

  it("is the only way the CLI runs git, but for the Toolbar's action", () => {
    expect(holding(/launch\(\s*["'`]git\b/)).toEqual(["git.ts", "toolbar/project-server.ts"]);
  });

  it("and no module starts a program by a bare name", () => {
    // A module that comes to start programs goes on this list once it starts them by `launch` or by a full path.
    const starting = ["doctor/build.ts", "doctor/config-import.ts", "git.ts", "remove/command.ts", "toolbar/project-server.ts"];
    expect(holding(/["'](?:node:)?child_process["']/)).toEqual(starting);
    expect(holding(/\b(?:exec|execFile|spawn)(?:Sync)?\(\s*["'`]/)).toEqual([]);
  });
});
