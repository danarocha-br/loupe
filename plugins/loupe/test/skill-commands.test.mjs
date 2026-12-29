import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { APP_FOLDER_LEDGER, LEDGER } from "../scripts/pin.mjs";

// The install a skill runs is the Result's, chosen by the repo's package manager: its `install` step's command, else
// its `installCommand`. A skill names a package manager only for a Loupe too old to carry either.

const plugin = fileURLToPath(new URL("..", import.meta.url));
const SKILLS = ["install", "upgrade", "remove", "doctor"];
const FALLBACK =
  "With neither, and a `loupeVersion` of 0.0.9 or older (those install only in a pnpm repo), it is `pnpm install` at the repo root.";
/** The last release whose Result has no `installCommand`, as `FALLBACK` names it. */
const LAST_WITHOUT = "0.0.9";
/** Lines wrap in the file; a quote is one run of words. */
const text = (skill) => readFileSync(path.join(plugin, "skills", skill, "SKILL.md"), "utf8").replace(/\s+/g, " ");

describe("the skills' install", () => {
  it("runs the Result's command where the Result says, then its installCommand, with one fallback", () => {
    for (const skill of SKILLS) {
      assert.ok(text(skill).includes("run `next[].argv` (the program, then its arguments) in `next[].cwd`"), skill);
      assert.ok(text(skill).includes("it is the latest Result's `installCommand.argv`, run in `installCommand.cwd`"), skill);
      assert.ok(text(skill).includes(FALLBACK), `${skill}: the fallback`);
      assert.ok(text(skill).includes("With neither from a newer Loupe, there is no install to run"), skill);
    }
  });

  it("gets the upgrade's command from the installed copy before anything is bumped", () => {
    const step4 = text("upgrade").split("## 4.")[1].split("## 5.")[0];
    const [ask, bump, install] = ["`LOUPE check --app <app>`, without `--pinned`", "run `UPGRADE bump`", "Run the install."].map((s) => step4.indexOf(s));
    assert.ok(ask !== -1 && ask < bump && bump < install, `${ask}, ${bump}, ${install}`);
    assert.ok(step4.includes(`When \`<old>\` is ${LAST_WITHOUT} or older`));
  });

  it("runs it when a removal is finished by hand, since that run of remove has nothing to uninstall", () => {
    assert.match(text("remove"), /undo edits was to a `package\.json`, run the install once that run ends `outcome: ok`/);
  });

  it("quotes a name from the repo as one argument, and asks about one a shell could read as more", () => {
    for (const skill of SKILLS) {
      assert.ok(text(skill).includes("goes into a command as one argument, quoted for the shell you run it in."), skill);
      assert.ok(text(skill).includes("show the designer the command and wait for a yes before you run it."), skill);
    }
  });

  it("names each repo's own lockfile", () => {
    for (const skill of SKILLS) {
      for (const lockfile of ["`pnpm-lock.yaml`", "`package-lock.json`", "`npm-shrinkwrap.json`"]) assert.ok(text(skill).includes(lockfile), `${skill}: ${lockfile}`);
    }
    // The upgrade names each once, where it says what `<lockfile>` is, and every step says `<lockfile>`.
    assert.equal(text("upgrade").match(/pnpm-lock\.yaml|package-lock\.json|npm-shrinkwrap\.json/g).length, 3);
  });

  it("knows both places the Product layer can be, and looks for a ledger in each", () => {
    for (const skill of SKILLS) {
      const body = text(skill);
      if (skill !== "upgrade") {
        for (const ledger of [LEDGER, APP_FOLDER_LEDGER]) assert.ok(body.includes(`\`${ledger}\``), `${skill}: ${ledger}`);
      }
      if (skill !== "doctor") assert.match(body, /`packages\/loupe` in a workspace, and `loupe` in a single app/, skill);
      assert.ok(body.includes("a `pnpm-workspace.yaml` that lists `packages`, or a `package.json` with `workspaces`"), skill);
    }
  });

  it("names no package manager but in that fallback", () => {
    for (const skill of SKILLS) {
      // A file's name is not a command: pnpm's lockfile and workspace file keep theirs, and npm's shrinkwrap its own.
      const rest = text(skill).replace(FALLBACK, "").replace(/pnpm-(lock|workspace)\.yaml|npm-shrinkwrap\.json/g, "");
      assert.deepEqual(rest.match(/\b(pnpm|npm|npx|yarn|bun)\b.{0,40}/gi) ?? [], [], skill);
    }
  });
});
