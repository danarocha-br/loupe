// A workspace's install, whole: every file `init` writes or edits, and every line each command prints, held to
// `workspace-install.golden.txt`. The golden was written by the Loupe before the single app (ADR 0017), which must
// change nothing here. A change that is meant is written with `vitest run -u` on this file, and read in the diff.

import { rmSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";
import { version } from "../version.js";
import { cli, commit, committedRepo, git, link, mjsConfigRepo, snapshot } from "./repo.fixture.js";

it("writes and prints for a workspace what it did before there were single apps", async () => {
  const out: string[] = [];
  const say = (title: string, text: string) => out.push(`──── ${title}\n${text.trimEnd()}\n`);
  const run = async (root: string, ...argv: string[]) => {
    const { code, text } = await cli(root, argv, { install: () => 0 });
    say(`loupe ${argv.join(" ")} → ${code}`, text);
  };

  const root = committedRepo();
  for (const command of ["check", "init", "doctor", "generate", "remove", "locate"]) await run(root, command, "--help");
  await run(root, "doctor");
  await run(root, "remove");
  await run(root, "check");
  await run(root, "init");
  git(root, "add", "-A");
  say("what init changed", git(root, "diff", "--cached", "--name-status"));
  const files = snapshot(root);
  const changed = git(root, "diff", "--cached", "--name-only").trim().split("\n");
  for (const file of changed) say(file, files[file] ?? "");
  link(root);
  commit(root, "init");
  await run(root, "init");
  await run(root, "doctor");
  rmSync(join(root, "packages/loupe/adapt-list.json"));
  await run(root, "doctor");
  git(root, "checkout", "-q", "--", ".");
  await run(root, "remove");

  // The step printed for a config init doesn't edit.
  await run(committedRepo({}, mjsConfigRepo), "init");

  const text = out.join("\n").replaceAll(version, "<version>");
  await expect(text).toMatchFileSnapshot("./workspace-install.golden.txt");
}, 60_000);
