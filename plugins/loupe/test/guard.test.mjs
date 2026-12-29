import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { decide, productLayerOf } from "../scripts/guard.mjs";
import { APP_FOLDER_NOTE } from "../scripts/pin.mjs";

/** The names as a path in a regular expression, with the separator the guard prints. */
const pathPattern = (...names) => names.join(path.sep === "/" ? "/" : "\\\\");

const GUARD = fileURLToPath(new URL("../scripts/guard.mjs", import.meta.url));
// `top` holds the repo, and a stray ledger and Product-layer package above it.
const top = realpathSync(mkdtempSync(path.join(tmpdir(), "loupe-guard-")));
const repo = path.join(top, "repo");
after(() => rmSync(top, { recursive: true, force: true }));

function write(rel, text, base = repo) {
  const file = path.join(base, rel);
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, text);
  return file;
}

write("pnpm-workspace.yaml", "packages:\n  - packages/*\n");
write("packages/loupe/loupe.ledger.json", "{}\n");
write("packages/loupe/adapters/ds/ui/button.tsx", "// generated\n");
write("packages/design-system/components/ui/button.tsx", "export {};\n");
// Loupe's own source package (in the Loupe repo) is not a Product layer.
write("tool/packages/loupe/package.json", JSON.stringify({ name: "@danarocha/loupe" }));
write("tool/packages/loupe/src/cli.ts", "export {};\n");
// A Product layer whose ledger is gone is still recognised by its package name.
write("other/packages/loupe/package.json", JSON.stringify({ name: "@repo/loupe" }));

const edit = (file_path, cwd = repo) => ({ tool_name: "Edit", cwd, tool_input: { file_path } });

describe("guard", () => {
  it("refuses an Edit to a generated file under packages/loupe, naming generate", () => {
    const answer = decide(edit(path.join(repo, "packages/loupe/adapters/ds/ui/button.tsx")));
    assert.equal(answer?.hookSpecificOutput.permissionDecision, "deny");
    assert.equal(answer.hookSpecificOutput.hookEventName, "PreToolUse");
    assert.match(answer.hookSpecificOutput.permissionDecisionReason, /loupe\.mjs" generate/);
    assert.match(answer.hookSpecificOutput.permissionDecisionReason, /Product layer/);
  });

  it("refuses the ledger itself and a Write of a new file in a new folder", () => {
    assert.ok(decide(edit(path.join(repo, "packages/loupe/loupe.ledger.json"))));
    const write = { tool_name: "Write", cwd: repo, tool_input: { file_path: path.join(repo, "packages/loupe/new/dir/x.tsx") } };
    assert.ok(decide(write));
  });

  it("gives its reason on one line, whatever the file's name holds", () => {
    const answer = decide(edit(path.join(repo, "packages/loupe/new\ndir/x.tsx")));
    const file = pathPattern("", "packages", "loupe", "new\\\\ndir", "x\\.tsx");
    assert.match(answer.hookSpecificOutput.permissionDecisionReason, new RegExp(`^\\S+${file} is in Loupe's.*$`));
  });

  it("resolves a relative path against the hook's cwd", () => {
    assert.ok(decide(edit("packages/loupe/adapters/ds/ui/button.tsx")));
    assert.equal(decide(edit("packages/design-system/components/ui/button.tsx")), undefined);
  });

  it("allows edits outside the layer, including Loupe's own source package", () => {
    assert.equal(decide(edit(path.join(repo, "packages/design-system/components/ui/button.tsx"))), undefined);
    assert.equal(decide(edit(path.join(repo, "tool/packages/loupe/src/cli.ts"))), undefined);
  });

  it("recognises a layer by its package name when the ledger is gone", () => {
    assert.equal(productLayerOf(path.join(repo, "other/packages/loupe/x.tsx")), path.join(repo, "other/packages/loupe"));
  });

  it("looks no higher than the repo root: a ledger or a Product-layer package above it isn't this repo's", () => {
    write("loupe.ledger.json", "{}\n", top);
    write("package.json", JSON.stringify({ name: "@repo/loupe" }), top);
    try {
      assert.equal(productLayerOf(path.join(repo, "packages/design-system/components/ui/button.tsx")), undefined);
      assert.equal(decide(edit(path.join(repo, "packages/design-system/components/ui/button.tsx"))), undefined);
      assert.equal(decide(edit(path.join(repo, "new/dir/x.tsx"))), undefined);
      // Inside the repo's own layer, it is still found.
      assert.equal(productLayerOf(path.join(repo, "packages/loupe/x.tsx")), path.join(repo, "packages/loupe"));
    } finally {
      rmSync(path.join(top, "loupe.ledger.json"));
      rmSync(path.join(top, "package.json"));
    }
  });

  it("finds the layer of a repo with no pnpm-workspace.yaml, up to its workspace file or git top", () => {
    for (const [name, rel, text] of [
      ["npm", "package.json", JSON.stringify({ workspaces: ["apps/*"] })],
      ["app", ".git/HEAD", "ref: refs/heads/main\n"],
    ]) {
      write(`${name}/${rel}`, text, top);
      write(`${name}/packages/loupe/loupe.ledger.json`, "{}\n", top);
      assert.ok(decide(edit(path.join(top, name, "packages/loupe/x.tsx"))), name);
      assert.equal(decide(edit(path.join(top, name, "src/x.tsx"))), undefined, name);
    }
  });

  describe("in a single app, a repo with no workspace", () => {
    const NEXT = `/* eslint-disable */\n// ${APP_FOLDER_NOTE}\n`;
    const app = (name, files) => {
      for (const [rel, text] of Object.entries({ ".git/HEAD": "ref: refs/heads/main\n", "package.json": "{}", ...files })) {
        write(`${name}/${rel}`, text, top);
      }
      return (rel) => decide(edit(path.join(top, name, rel)));
    };

    it("refuses an edit in loupe/, the app's folder, and allows the app's own files", () => {
      const at = app("single", { "loupe/loupe.ledger.json": "{}\n", "loupe/next.cjs": NEXT });
      assert.match(at("loupe/adapters/ui/button.tsx").hookSpecificOutput.permissionDecisionReason, new RegExp(`${pathPattern("single", "loupe")}\\)`));
      for (const rel of ["loupe/loupe.ledger.json", "loupe/next.cjs", "loupe/meta/new.json"]) assert.ok(at(rel), rel);
      for (const rel of ["next.config.ts", "components/ui/button.tsx", "src/loupe/x.tsx"]) assert.equal(at(rel), undefined, rel);
    });

    it("refuses it with no ledger too, known by the next.cjs loupe init wrote", () => {
      const at = app("no-ledger", { "loupe/next.cjs": NEXT });
      assert.ok(at("loupe/adapters/ui/button.tsx"));
      assert.equal(at("app/page.tsx"), undefined);
    });

    it("refuses it where pnpm-workspace.yaml holds settings alone, and where git holds nothing", () => {
      assert.ok(app("settings", { "pnpm-workspace.yaml": "onlyBuiltDependencies: []\n", "loupe/next.cjs": NEXT })("loupe/x.tsx"));
      write("no-git/loupe/loupe.ledger.json", "{}\n", top);
      assert.ok(decide(edit(path.join(top, "no-git/loupe/x.tsx"))));
    });

    it("allows a folder named loupe that Loupe didn't write, and a loupe/ below the root", () => {
      const own = app("own", {
        "loupe/index.ts": "export {};\n",
        "loupe/next.cjs": "module.exports = {};\n",
        "src/loupe/next.cjs": NEXT,
      });
      assert.equal(own("loupe/index.ts"), undefined);
      assert.equal(own("src/loupe/index.ts"), undefined);
    });

    it("allows a loupe/ whose next.cjs is a link, which loupe init never makes", () => {
      const at = app("linked", { "elsewhere.cjs": NEXT, "loupe/index.ts": "" });
      symlinkSync(path.join(top, "linked/elsewhere.cjs"), path.join(top, "linked/loupe/next.cjs"));
      assert.equal(at("loupe/index.ts"), undefined);
    });
  });

  it("knows a layer's package.json saved with a byte order mark", () => {
    write("marked/packages/loupe/package.json", `\uFEFF${JSON.stringify({ name: "@repo/loupe" })}`);
    assert.ok(decide(edit(path.join(repo, "marked/packages/loupe/x.tsx"))));
  });

  it("allows everything outside a workspace and a git repository, where no ledger marks a root either", () => {
    write("elsewhere/packages/loupe/package.json", JSON.stringify({ name: "@repo/loupe" }), top);
    assert.equal(decide(edit(path.join(top, "elsewhere/packages/loupe/x.tsx"))), undefined);
  });

  it("still refuses a Write in the layer through a symlink that leads nowhere", () => {
    symlinkSync(path.join(top, "gone"), path.join(repo, "packages/loupe/dangling"));
    try {
      assert.ok(decide(edit(path.join(repo, "packages/loupe/dangling"))));
      assert.ok(decide(edit(path.join(repo, "packages/loupe/dangling/new.ts"))));
    } finally {
      rmSync(path.join(repo, "packages/loupe/dangling"));
    }
  });

  it("refuses a path into the layer through a symlink from outside the repo, and a dangling link under it", () => {
    symlinkSync(path.join(repo, "packages/loupe"), path.join(top, "link"));
    symlinkSync(path.join(top, "gone"), path.join(repo, "packages/loupe/dangling"));
    try {
      assert.equal(productLayerOf(path.join(top, "link/dangling/x.ts")), path.join(repo, "packages/loupe"));
    } finally {
      rmSync(path.join(top, "link"));
      rmSync(path.join(repo, "packages/loupe/dangling"));
    }
  });

  it("allows a notebook or tool input with no path", () => {
    assert.equal(decide({ tool_input: {} }), undefined);
    assert.equal(decide({}), undefined);
  });

  it("speaks the hook protocol end to end, and never fails on bad input", () => {
    const denied = spawnSync(process.execPath, [GUARD], {
      input: JSON.stringify(edit(path.join(repo, "packages/loupe/adapters/ds/ui/button.tsx"))),
      encoding: "utf8",
    });
    assert.equal(denied.status, 0);
    assert.equal(JSON.parse(denied.stdout).hookSpecificOutput.permissionDecision, "deny");

    const allowed = spawnSync(process.execPath, [GUARD], {
      input: JSON.stringify(edit(path.join(repo, "packages/design-system/components/ui/button.tsx"))),
      encoding: "utf8",
    });
    assert.equal(allowed.status, 0);
    assert.equal(allowed.stdout, "");

    const garbage = spawnSync(process.execPath, [GUARD], { input: "not json", encoding: "utf8" });
    assert.equal(garbage.status, 0);
    assert.equal(garbage.stdout, "");
  });
});
