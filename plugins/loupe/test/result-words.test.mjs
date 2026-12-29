import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { readLf } from "../../../packages/loupe/test/any-system.mjs";
import { REASONS } from "../scripts/ledger.mjs";
import { render, verdict } from "../scripts/lockfile.mjs";
import {
  olderCopyOutcome,
  OTHER_VERSION,
  RESULT_COMMANDS,
  RESULT_FORMAT_VERSION,
  runnerResult,
} from "../scripts/loupe.mjs";
import { RESULTS } from "../scripts/upgrade.mjs";

// The words the four skills and the runner read by, held against what defines them: the CLI's Result against
// `result.schema.json`, the two scripts' closing words against the scripts, and the browser check's selectors
// against the Toolbar. A skill writes a Result's words so that this can find them: `outcome: ok`,
// `reason: bad-flag`, `step: edit`, `question: app`, `grade: untested`, `area: versions` for a value, and the path
// (`details.kept[].why`, `next[].args`) for a field.

const plugin = fileURLToPath(new URL("..", import.meta.url));
const repo = path.resolve(plugin, "../..");
const read = (file) => readLf(path.join(repo, file));
const schema = JSON.parse(read("packages/loupe/result.schema.json"));
const { $defs: defs, properties: top } = schema;

const SKILLS = ["install", "upgrade", "remove", "doctor"];
const skill = Object.fromEntries(SKILLS.map((name) => [name, read(`plugins/loupe/skills/${name}/SKILL.md`)]));

/** The commands whose Results each skill reads: what `details.…` in it can name. */
const COMMANDS = {
  install: ["check", "init", "doctor"],
  upgrade: ["check", "init", "doctor"],
  remove: ["remove"],
  doctor: ["doctor", "init"],
};

const VALUES = {
  outcome: top.outcome.enum,
  reason: top.reason.enum,
  step: defs.step.oneOf.map((s) => s.properties.kind.const),
  question: defs.question.properties.id.enum,
  grade: defs.item.properties.grade.enum,
  area: defs.finding.properties.area.enum,
};

/** The lockfile report's closing words: every string `verdict` can return, read from the function itself. */
const VERDICTS = [...new Set([...verdict.toString().matchAll(/"([a-z-]+)"/g)].map((m) => m[1]))];

/**
 * The single words a skill may put in backticks that are no part of a Result: commands, packages, the ledger's own
 * field, a `package.json` field, `pnpm-workspace.yaml` keys and the two scripts' closing words. Anything else in one word, such as a bare `ok` or a misspelled
 * outcome, fails.
 */
const OTHER_WORDS = new Set([
  ...["loupe", "LOUPE", "UPGRADE", "generate", "status", "dev", "auto", "HEAD"],
  ...["typescript", "ajv", "radix-ui", "withLoupe", "dependencies", "devDependencies", "untestedAccepted", "workspaces", "packages", "minimumReleaseAgeExclude"],
  ...schema.properties.command.enum,
  ...RESULTS,
  ...VERDICTS,
]);

/** A file's text without its fenced blocks, then each backticked span, a wrapped one on one line. */
const spans = (text) =>
  [...text.replace(/^ *```[\s\S]*?^ *```/gm, "").matchAll(/`([^`]+)`/g)].map((m) => m[1].replace(/\s+/g, " "));

/** The schema nodes a node stands for: its `$ref`, and each branch of `anyOf` or `oneOf` that isn't null. */
function nodes(node) {
  if (node.$ref) return nodes(defs[node.$ref.replace("#/$defs/", "")]);
  const branches = node.anyOf ?? (node.items || node.properties ? undefined : node.oneOf);
  if (branches) return branches.filter((b) => b.type !== "null").flatMap(nodes);
  return [node];
}

/** Whether the field path `field` (`details.kept[].why`) is in a Result of one of `commands`. */
function resolves(field, commands) {
  let at = [schema];
  for (const segment of field.split(".")) {
    const [, name, list] = segment.match(/^([A-Za-z]+)(\[\])?$/);
    at = at.flatMap((node) => {
      if (node === schema && name === "details") return commands.flatMap((c) => nodes(defs[`${c}Details`]));
      return node.properties?.[name] ? nodes(node.properties[name]) : [];
    });
    if (list) at = at.flatMap((node) => (node.items ? nodes(node.items) : []));
    if (at.length === 0) return false;
  }
  return true;
}

/** What is wrong with one backticked span of a skill, or nothing. */
function fault(span, commands) {
  const value = span.match(/^(outcome|reason|step|question|grade|area)(?=[\s:=])(.*)$/);
  if (value) {
    const [, kind, rest] = value;
    return rest.startsWith(": ") && VALUES[kind].includes(rest.slice(2)) ? undefined : `${span} isn't a ${kind} word`;
  }
  const first = span.match(/^([A-Za-z]+)(?=$|\.|\[)/)?.[1];
  if (first && Object.hasOwn(top, first)) {
    const isPath = /^[A-Za-z]+(\[\])?(\.[A-Za-z]+(\[\])?)*$/.test(span);
    return isPath && resolves(span, commands) ? undefined : `${span} isn't a field of its Results`;
  }
  if (/^[A-Za-z][A-Za-z-]*$/.test(span)) return OTHER_WORDS.has(span) ? undefined : `${span} is in no list of words`;
  return undefined;
}

/** The words of one kind a skill names. */
const named = (name, kind) =>
  new Set(spans(skill[name]).flatMap((s) => (s.startsWith(`${kind}: `) ? [s.slice(kind.length + 2)] : [])));

/** The part of a skill under the heading numbered `n`. */
const step = (name, n) => skill[name].split(new RegExp(`^## ${n}\\. `, "m"))[1]?.split(/^## /m)[0] ?? "";

describe("the words the skills read by", () => {
  it("are all in the Result's schema, or listed as no part of a Result", () => {
    for (const name of SKILLS) {
      assert.deepEqual(spans(skill[name]).map((s) => fault(s, COMMANDS[name])).filter(Boolean), [], name);
    }
  });

  it("would fail on a word the schema doesn't have", () => {
    for (const span of [
      "outcome: done",
      "outcome:ok",
      "outcome done",
      "reason=bad-flag",
      "reason: dirty",
      "step: run",
      "question: apps",
      "area: lockfile",
      "details.dirty",
      "details.kept[].reason",
      "next[].command",
      "needs-answr",
      "ok",
    ]) {
      assert.ok(fault(span, ["remove"]), span);
    }
    assert.equal(fault("details.kept[].why", ["remove"]), undefined);
    assert.ok(fault("details.kept[].why", ["doctor"]));
  });

  it("include every outcome where `init` runs, and every reason, step and question somewhere", () => {
    for (const name of ["install", "upgrade"]) assert.deepEqual([...named(name, "outcome")].sort(), [...VALUES.outcome].sort(), name);
    for (const name of ["remove", "doctor"]) {
      for (const word of ["ok", "needs-attention", "refused", "failed"]) assert.ok(named(name, "outcome").has(word), `${name}: ${word}`);
    }
    for (const kind of ["reason", "step", "question"]) {
      const all = new Set(SKILLS.flatMap((name) => [...named(name, kind)]));
      assert.deepEqual([...all].sort(), [...VALUES[kind]].sort(), kind);
    }
  });

  it("come from the Result: no skill reads an exit code, or answers on standard input", () => {
    for (const name of SKILLS) {
      for (const pattern of [/\bexit code\b/i, /\(exit \d/, /<\/dev\/null/, /\bprintf\b/, /\| *LOUPE\b/]) {
        assert.doesNotMatch(skill[name], pattern, name);
      }
    }
  });

  it("are the runner's too", () => {
    assert.deepEqual([...RESULT_COMMANDS].sort(), [...top.command.enum].sort());
    assert.equal(RESULT_FORMAT_VERSION, top.formatVersion.const);
    for (const reason of [...Object.values(REASONS), OTHER_VERSION]) assert.ok(VALUES.reason.includes(reason), reason);
    const written = runnerResult("check", "1.0.0", "refused", { reason: OTHER_VERSION, olderCopy: true });
    for (const field of Object.keys(written)) assert.ok(Object.hasOwn(top, field), field);
    for (const field of schema.required) assert.ok(Object.hasOwn(written, field), field);
    for (const command of RESULT_COMMANDS) {
      for (const code of [0, 1, 2, 3, null]) assert.ok(VALUES.outcome.includes(olderCopyOutcome(command, code)));
    }
  });
});

describe("the closing words the skills branch on", () => {
  it("are exactly what `upgrade.mjs status` can end with, in the upgrade skill's first step", () => {
    const branched = [...step("upgrade", 1).matchAll(/^- `([a-z-]+)`:/gm)].map((m) => m[1]);
    assert.deepEqual([...branched].sort(), [...RESULTS].sort());
  });

  it("are every verdict `lockfile.mjs report` can give, wherever a skill asks for one before acting", () => {
    assert.equal(VERDICTS.length, 5);
    for (const [name, n] of [["install", 5], ["upgrade", 6], ["remove", 4]]) {
      for (const word of VERDICTS) assert.ok(step(name, n).includes(`\`${word}\``), `${name} step ${n}: ${word}`);
    }
  });
});

describe("the production part of the lockfile report", () => {
  it("is named, as the report heads it, wherever a skill reads the report", () => {
    const report = { own: [], peers: [], moved: [], manifest: [], production: [{ name: "typescript", versions: ["5.9.3"] }] };
    const lines = render(report, "abc");
    assert.equal(lines.at(-1), "Result: other-changes");
    const heading = "Now installed in production";
    assert.ok(lines[1].trim().startsWith(heading), lines[1]);
    for (const [name, n] of [["install", 5], ["upgrade", 6], ["upgrade", 8], ["remove", 4]]) {
      assert.ok(step(name, n).replace(/\s+/g, " ").includes(`\`${heading}\``), `${name} step ${n}`);
    }
  });
});

describe("the browser check", () => {
  /** Every non-test source file under `folder`. */
  const source = (folder) =>
    readdirSync(path.join(repo, folder), { recursive: true })
      .filter((file) => /\.tsx?$/.test(file) && !/\.test\./.test(file))
      .map((file) => read(path.join(folder, file)))
      .join("\n");

  it("looks for the Toolbar by three selectors the Toolbar still draws", () => {
    const script = step("install", 7).match(/```js\n([\s\S]*?)```/)[1];
    const selectors = [...script.matchAll(/querySelector\((["'])(.*?)\1\)/g)].map((m) => m[2]);
    assert.deepEqual(selectors, ["[data-loupe-toolbar]", "button[data-instance]", '[data-testid="instance-id"]']);
    const toolbar = `${source("packages/loupe/src/toolbar")}\n${source("packages/patterns/src")}`;
    assert.match(toolbar, /HOST_ATTRIBUTE = "data-loupe-toolbar"/);
    assert.match(toolbar, /<button\b[^>]*\bdata-instance=\{/);
    assert.match(toolbar, /data-testid="instance-id"/);
  });
});
