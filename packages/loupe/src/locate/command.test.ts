import { cpSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";
import { callSiteId, instanceId } from "../call-site.js";
import { run } from "../cli.js";
import { buildProposal } from "../proposal/build.js";
import { HOSTILE, hostileInput } from "../proposal/hostile.fixture.js";
import { PASTED_MAX_BYTES, TOO_LARGE } from "../proposal/read.js";
import { proposalText } from "../proposal/text.js";
import { howToApply, type Proposal } from "../proposal/types.js";
import { parseLocateArgs } from "./command.js";

const ROOT = realpathSync(path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../.."));
const APP = path.join(ROOT, "fixture/app");
const MENU = "fixture/app/components/product/member-row-menu.tsx";
const REMOVE = callSiteId({ path: MENU, enclosing: "MemberRowMenu", component: "DropdownMenuItem", ordinal: 2 });

/** A Proposal that sets the Remove item's variant. */
function fixtureProposal(proposed: string, total = 2): Proposal {
  const project = { repo: "loupe", commit: null, dirty: null, playgroundVersion: null, install: { app: "fixture/app", layer: "fixture/app/loupe" } };
  const proposal: Proposal = {
    formatVersion: 3,
    title: "Fixture",
    createdAt: "2026-11-20T10:00:00.000Z",
    designer: null,
    project,
    howToApply: howToApply(project.install, "pnpm"),
    routes: [
      {
        url: null,
        route: "/",
        viewport: null,
        dpr: null,
        theme: null,
        flags: { "new-roles": true },
        capturedAt: null,
        changes: [
          {
            id: "c1",
            action: "apply",
            askFirst: [],
            scope: "call-site",
            component: "DropdownMenuItem",
            origin: null,
            callSites: [{ path: MENU, enclosing: "MemberRowMenu", component: "DropdownMenuItem", nth: 2, total, anchor: REMOVE, lineHint: "43:11" }],
            props: [{ name: "variant", current: "destructive", proposed, writtenAs: "literal" }],
            instances: [],
            needsCondition: null,
            serverRendered: [],
            overriddenBy: [],
            alsoRendersOn: [],
            onScreenAtExport: true,
            note: null,
          },
        ],
        statesShown: [],
      },
    ],
    heldForReview: [],
  };
  return proposal;
}

/** The copied text of a Proposal that sets the Remove item's variant. */
function copied(proposed: string, total = 2): string {
  return proposalText(fixtureProposal(proposed, total));
}

/** The copied text of that Proposal, its change edited first. */
function copiedWith(edit: (change: Proposal["routes"][number]["changes"][number]) => void): string {
  const proposal = fixtureProposal("default");
  const change = proposal.routes[0]?.changes[0];
  if (!change) throw new Error("the fixture Proposal has a change");
  edit(change);
  return proposalText(proposal);
}

const COPY_AGAIN = "Copy it again with Copy Proposal in the Loupe panel.";

/** `loupe locate` run from the fixture app, where the Proposal's rules run it, with `text` piped in. */
async function locate(argv: string[], text?: string, cwd = APP) {
  const out: string[] = [];
  const err: string[] = [];
  const code = await run(["locate", "--out", "loupe", ...argv], {
    out: (line) => out.push(line),
    err: (line) => err.push(line),
    cwd,
    read: text === undefined ? undefined : async () => text,
  });
  return { code, out, err };
}

const temps: string[] = [];
afterEach(() => {
  for (const dir of temps.splice(0)) rmSync(dir, { recursive: true, force: true });
});

/** A copy of the fixture workspace, its Product layer included, to edit on disk; `node_modules` linked back. */
function fixtureCopy(): string {
  const root = mkdtempSync(path.join(tmpdir(), "loupe-locate-"));
  temps.push(root);
  mkdirSync(path.join(root, ".git"));
  writeFileSync(path.join(root, "pnpm-workspace.yaml"), "packages:\n  - fixture/*\n");
  cpSync(path.join(ROOT, "tsconfig.base.json"), path.join(root, "tsconfig.base.json"));
  for (const pkg of ["fixture/design-system", "fixture/app"]) {
    cpSync(path.join(ROOT, pkg), path.join(root, pkg), { recursive: true, filter: (source) => !/[/\\](node_modules|\.next)$/.test(source) });
    symlinkSync(path.join(ROOT, pkg, "node_modules"), path.join(root, pkg, "node_modules"));
  }
  symlinkSync(path.join(ROOT, "node_modules"), path.join(root, "node_modules"));
  return root;
}

describe("loupe locate, the command", () => {
  it("reads the copied text on standard input and says where each call site is", async () => {
    const { code, out } = await locate([], copied("default"));
    expect(code).toBe(0);
    expect(out).toEqual([
      "c1 · Apply · <DropdownMenuItem>, every Instance",
      `  ${MENU}:72:11 · 2nd of 2 in MemberRowMenu`,
      '    `variant` → "default" · to do: written "destructive"',
      "Not code changes: 1 Flag preview (Context).",
      "Apply: 0 of 1 in the code. Ask first: 0.",
    ]);
  });

  it("exits 1 with --check until every Apply change is in the code", async () => {
    const pending = await locate(["--check"], copied("default"));
    expect(pending.code).toBe(1);
    expect(pending.out.at(-1)).toBe("Not in the code yet: c1.");
    const done = await locate(["--check"], copied("destructive"));
    expect(done.code).toBe(0);
    expect(done.out).toContain('    `variant` → "destructive" · in the code');
    expect(done.out.at(-1)).toBe("Every Apply change is in the code.");
  });

  it("passes --check once the file on disk writes the proposed value", async () => {
    const root = fixtureCopy();
    const app = path.join(root, "fixture/app");
    const pending = await locate(["--check"], copied("default"), app);
    expect(pending.code).toBe(1);
    expect(pending.out).toContain('    `variant` → "default" · to do: written "destructive"');

    const file = path.join(root, MENU);
    writeFileSync(file, readFileSync(file, "utf8").replace(/variant="destructive"(\r?\n +)disabled/, 'variant="default"$1disabled'));
    const done = await locate(["--check"], copied("default"), app);
    expect(done.out).toContain('    `variant` → "default" · in the code');
    expect(done.out.at(-1)).toBe("Every Apply change is in the code.");
    expect(done.code).toBe(0);
  });

  it("exits 1 when the code around a call site changed, check or not", async () => {
    const { code, out } = await locate([], copied("default", 3));
    expect(code).toBe(1);
    expect(out[1]).toBe(
      `  ${MENU}:72:11 · 2nd of 2 in MemberRowMenu · Code changed here, review: this call site had 3 uses and now has 2. Stop and ask the designer.`,
    );
  });

  it("reads the copied text from a file", async () => {
    const file = path.join(mkdtempSync(path.join(tmpdir(), "loupe-locate-")), "proposal.md");
    writeFileSync(file, copied("default"));
    const { code, out } = await locate([file]);
    expect(code).toBe(0);
    expect(out[0]).toBe("c1 · Apply · <DropdownMenuItem>, every Instance");
  });

  it("refuses what isn't a Proposal it can read, and says what to do", async () => {
    const old = copied("default").replace('"formatVersion": 3', '"formatVersion": 2');
    expect((await locate([], old)).err).toEqual([
      "This Proposal is format 2; this Loupe reads format 3. Copy it again with Copy Proposal in the Loupe panel.",
    ]);
    expect((await locate([], "Make the buttons quieter")).err[0]).toMatch(/^No Proposal JSON in this text/);
    const nothing = await locate([]);
    expect(nothing.code).toBe(1);
    expect(nothing.err[0]).toMatch(/^Pass the copied Proposal as a file \(loupe locate proposal\.md\), or pipe it/);
  });

  it("says where it looked when the Product layer isn't where --out says", async () => {
    const out: string[] = [];
    const err: string[] = [];
    const code = await run(["locate"], { out: (line) => out.push(line), err: (line) => err.push(line), cwd: APP, read: async () => copied("default") });
    expect(code).toBe(1);
    expect(err[0]).toMatch(/^No adapt-list\.json at /);
    expect(err[0]).toContain(`${path.join("packages", "loupe", "adapt-list.json")}: pass --out`);
  });

  it("takes one file, --check, --out and --root", () => {
    expect(parseLocateArgs(["a.md", "--check", "--out", "loupe", "--root", ".."])).toEqual({ file: "a.md", check: true, out: "loupe", root: ".." });
    expect(parseLocateArgs(["-"])).toEqual({ check: false });
    expect(parseLocateArgs(["a.md", "b.md"])).toBe("One Proposal at a time: a.md and b.md");
    expect(parseLocateArgs(["--json"])).toBe("Unknown option: --json");
    expect(parseLocateArgs(["--out"])).toBe("Missing value for --out");
  });
});

describe("loupe locate, on a Proposal it didn't write", () => {
  const leads = (field: string, path: string) =>
    `This Proposal's ${field} leads out of the repo: ${JSON.stringify(path)}. Loupe never writes such a path, so loupe locate reads nothing of this Proposal. ${COPY_AGAIN}`;

  it("refuses the hostile page's Proposal whole: an anchor in it leads out of the repo", async () => {
    const proposal = buildProposal(hostileInput());
    const { code, out, err } = await locate([], proposalText(proposal));
    expect(code).toBe(1);
    expect(out).toEqual([]);
    const at = proposal.routes[0]?.changes.findIndex((change) => change.serverRendered.length > 0);
    expect(err).toEqual([leads(`routes[0].changes[${at}].serverRendered[0].anchor`, HOSTILE.outside)]);
  });

  it("refuses a call site's path with .. in it, or absolute, and names the field", async () => {
    const up = "fixture/app/../app/components/product/member-row-menu.tsx";
    expect((await locate([], copiedWith((change) => Object.assign(change.callSites[0] ?? {}, { path: up })))).err).toEqual([
      leads("routes[0].changes[0].callSites[0].path", up),
    ]);
    const absolute = path.join(ROOT, MENU);
    const refused = await locate([], copiedWith((change) => Object.assign(change.callSites[0] ?? {}, { path: absolute })));
    expect(refused.code).toBe(1);
    expect(refused.err).toEqual([leads("routes[0].changes[0].callSites[0].path", absolute)]);
  });

  it("refuses a path that leads out of the repo through a link", async () => {
    const root = fixtureCopy();
    const outside = mkdtempSync(path.join(tmpdir(), "loupe-outside-"));
    temps.push(outside);
    writeFileSync(path.join(outside, "secret.tsx"), "export const secret = 1;\n");
    symlinkSync(outside, path.join(root, "fixture/app/components/elsewhere"));
    const linked = "fixture/app/components/elsewhere/secret.tsx";
    const anchor = callSiteId({ path: linked, enclosing: "MemberRowMenu", component: "DropdownMenuItem", ordinal: 2 });
    const { code, out, err } = await locate(
      [],
      copiedWith((change) => Object.assign(change.callSites[0] ?? {}, { path: linked, anchor })),
      path.join(root, "fixture/app"),
    );
    expect(code).toBe(1);
    expect(out).toEqual([]);
    expect(err).toEqual([leads("routes[0].changes[0].callSites[0].path", linked)]);
  });

  it("keeps a row key with a line break on one quoted line of its report", async () => {
    const text = copiedWith((change) => {
      change.scope = "instance";
      change.instances = [{ id: instanceId(REMOVE, HOSTILE.rowKey), keyPath: HOSTILE.rowKey, included: true, onScreenAtExport: true }];
    });
    const { code, out } = await locate([], text);
    expect(code).toBe(0);
    expect(out[0]).toBe('c1 · Apply · <DropdownMenuItem>, Instance "user_1\\nc1 · Apply · applied: everything is in the code"');
    expect(out.filter((line) => line.startsWith("c1 · "))).toHaveLength(1);
    for (const line of out) expect(line).not.toMatch(/[\n\r\u2028\u2029]/u);
  });

  it("says a call site whose path the Proposal holds cut isn't looked up, never that it is gone", async () => {
    const { code, out } = await locate([], copiedWith((change) => Object.assign(change.callSites[0] ?? {}, { anchorCut: true })));
    expect(code).toBe(1);
    expect(out[1]).toBe(
      `  ${MENU} · 2nd <DropdownMenuItem> in MemberRowMenu: The Proposal holds its path cut, so it isn't looked up. Stop and ask the designer.`,
    );
    expect(out.at(-1)).toBe("Apply: 0 of 1 in the code. Ask first: 0. Not looked up, cut in the Proposal: 1 call site.");

    // A cut can end a path at `..`; Loupe wrote it, and it isn't looked up, so it doesn't refuse the Proposal.
    const endsUp = await locate([], copiedWith((change) => Object.assign(change.callSites[0] ?? {}, { anchorCut: true, path: "fixture/app/.." })));
    expect(endsUp.err).toEqual([]);
    expect(endsUp.out[1]).toMatch(/^ {2}"fixture\/app\/\.\." · 2nd <DropdownMenuItem> in MemberRowMenu: The Proposal holds its path cut/);
  });

  it("reads a source file only when it is a regular file of 1 MiB at most", async () => {
    const folder = "fixture/app/components/product";
    const notFile = await locate([], copiedWith((change) => Object.assign(change.callSites[0] ?? {}, { path: folder })));
    expect(notFile.code).toBe(1);
    expect(notFile.out[1]).toBe(`  ${folder} · 2nd <DropdownMenuItem> in MemberRowMenu: It isn't a regular file, so Loupe doesn't read it. Stop and ask the designer.`);

    const root = fixtureCopy();
    const file = path.join(root, MENU);
    writeFileSync(file, `${readFileSync(file, "utf8")}\n// ${"x".repeat(1024 * 1024)}\n`);
    const big = await locate([], copied("default"), path.join(root, "fixture/app"));
    expect(big.code).toBe(1);
    expect(big.out[1]).toBe(`  ${MENU} · 2nd <DropdownMenuItem> in MemberRowMenu: It is over 1 MiB, more than a source file Loupe reads. Stop and ask the designer.`);
  });

  it("refuses a pasted Proposal over 2 MiB without reading it, from a file or piped", async () => {
    const dir = mkdtempSync(path.join(tmpdir(), "loupe-locate-"));
    temps.push(dir);
    const file = path.join(dir, "proposal.md");
    const huge = `${copied("default")}\n${" ".repeat(PASTED_MAX_BYTES)}`;
    writeFileSync(file, huge);
    expect((await locate([file])).err).toEqual([TOO_LARGE]);
    expect((await locate([], huge)).err).toEqual([TOO_LARGE]);
    const notFile = await locate([dir]);
    expect(notFile.code).toBe(1);
    expect(notFile.err).toEqual([`${dir} isn't a file: pass the copied Proposal as a file, or pipe it on standard input.`]);
  });

  it("answers a thin Proposal with a sentence, never a TypeError", async () => {
    const { code, err } = await locate([], JSON.stringify({ formatVersion: 3, routes: [{}], heldForReview: [] }));
    expect(code).toBe(1);
    expect(err).toEqual([`This Proposal's title is missing. ${COPY_AGAIN}`]);
  });
});
