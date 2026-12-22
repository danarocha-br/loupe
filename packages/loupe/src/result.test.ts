// The Result's type against the published schema (ADR 0014): every word and every field the type names is the
// schema's, and the other way round; a Result of each outcome and each step kind, typed as `Result`, passes the
// schema; and the shapes the type rules out, the schema refuses. What `loupe check --json` prints is held to the
// schema by `compat/check-json.test.ts`.

import { describe, expect, it } from "vitest";
import type { Grade, Item } from "./compat/statement.js";
import {
  type CheckDetails,
  COMMANDS,
  OUTCOMES,
  type Question,
  QUESTION_FLAGS,
  type QuestionOption,
  REASONS,
  type Result,
  RESULT_FORMAT_VERSION,
  type ResultItem,
  resultText,
  type Step,
  STEP_KINDS,
} from "./result.js";
import { resultSchema, resultSchemaJson } from "./result.fixture.js";

const schema = resultSchemaJson();
const validate = resultSchema();

/** True when `A` and `B` are the same union: a field or a word added to one side alone fails to compile. */
type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
type KeysOf<T> = T extends unknown ? keyof T : never;

const RESULT_FIELDS = ["formatVersion", "loupeVersion", "command", "outcome", "reason", "questions", "next", "details"] as const;
const QUESTION_FIELDS = ["id", "flag", "options"] as const;
const OPTION_FIELDS = ["value", "label", "likeliest"] as const;
const ITEM_FIELDS = ["key", "grade", "label", "seen", "detail", "fix", "acceptedBefore"] as const;
const CHECK_DETAIL_FIELDS = ["app", "designSystem", "items", "react", "uncommitted", "written"] as const;
const ITEM_KEYS = ["next", "router", "bundler", "runtime", "workspace", "typescript", "designSystem"] as const;
const GRADES = ["supported", "untested", "unsupported"] as const;
const STEP_FIELDS = { install: ["kind"], loupe: ["kind", "args"], edit: ["kind", "file", "snippet"], commit: ["kind", "files"] } as const;

// Compiled, not run: each list is exactly its type's fields or words.
const lists: true[] = [
  true satisfies Same<KeysOf<Result>, (typeof RESULT_FIELDS)[number]>,
  true satisfies Same<keyof Question, (typeof QUESTION_FIELDS)[number]>,
  true satisfies Same<keyof QuestionOption, (typeof OPTION_FIELDS)[number]>,
  true satisfies Same<keyof ResultItem, (typeof ITEM_FIELDS)[number]>,
  true satisfies Same<keyof CheckDetails, (typeof CHECK_DETAIL_FIELDS)[number]>,
  true satisfies Same<Item["key"], (typeof ITEM_KEYS)[number]>,
  true satisfies Same<ResultItem["key"], (typeof ITEM_KEYS)[number]>,
  true satisfies Same<Grade, (typeof GRADES)[number]>,
  true satisfies Same<Step["kind"], (typeof STEP_KINDS)[number]>,
  true satisfies Same<Step["kind"], keyof typeof STEP_FIELDS>,
  true satisfies Same<KeysOf<Extract<Step, { kind: "install" }>>, (typeof STEP_FIELDS.install)[number]>,
  true satisfies Same<KeysOf<Extract<Step, { kind: "loupe" }>>, (typeof STEP_FIELDS.loupe)[number]>,
  true satisfies Same<KeysOf<Extract<Step, { kind: "edit" }>>, (typeof STEP_FIELDS.edit)[number]>,
  true satisfies Same<KeysOf<Extract<Step, { kind: "commit" }>>, (typeof STEP_FIELDS.commit)[number]>,
  true satisfies Same<Question["id"], keyof typeof QUESTION_FLAGS>,
];

const sorted = (words: readonly string[]) => [...words].sort();
const fields = (def: Record<string, any>) => sorted(Object.keys(def.properties as object));

describe("the Result's type and result.schema.json", () => {
  it("name the same words", () => {
    expect(lists.every(Boolean)).toBe(true);
    expect(schema.properties.formatVersion.const).toBe(RESULT_FORMAT_VERSION);
    expect(schema.properties.command.enum).toEqual(COMMANDS);
    expect(schema.properties.outcome.enum).toEqual(OUTCOMES);
    expect(schema.properties.reason.enum).toEqual(REASONS);
    expect(schema.$defs.question.properties.id.enum).toEqual(Object.keys(QUESTION_FLAGS));
    expect(schema.$defs.question.properties.flag.enum).toEqual(Object.values(QUESTION_FLAGS));
    // Each id comes with its own flag, and no other.
    expect(schema.$defs.question.oneOf.map((o: any) => [o.properties.id.const, o.properties.flag.const])).toEqual(
      Object.entries(QUESTION_FLAGS),
    );
    expect(schema.$defs.step.oneOf.map((s: any) => s.properties.kind.const)).toEqual(STEP_KINDS);
    expect(schema.$defs.item.properties.key.enum).toEqual(ITEM_KEYS);
    expect(schema.$defs.item.properties.grade.enum).toEqual(GRADES);
  });

  it("name the same fields", () => {
    expect(fields(schema)).toEqual(sorted(RESULT_FIELDS));
    expect(sorted(schema.required)).toEqual(sorted(RESULT_FIELDS.filter((f) => f !== "reason")));
    expect(fields(schema.$defs.question)).toEqual(sorted(QUESTION_FIELDS));
    expect(fields(schema.$defs.option)).toEqual(sorted(OPTION_FIELDS));
    expect(fields(schema.$defs.item)).toEqual(sorted(ITEM_FIELDS));
    expect(fields(schema.$defs.checkDetails)).toEqual(sorted(CHECK_DETAIL_FIELDS));
    expect(sorted(schema.$defs.checkDetails.required)).toEqual(sorted(CHECK_DETAIL_FIELDS));
    for (const step of schema.$defs.step.oneOf) {
      const kind = step.properties.kind.const as keyof typeof STEP_FIELDS;
      expect(fields(step), kind).toEqual(sorted(STEP_FIELDS[kind]));
      expect(sorted(step.required), kind).toEqual(sorted(STEP_FIELDS[kind]));
    }
  });
});

const checkDetails: CheckDetails = {
  app: "apps/web",
  designSystem: "packages/design-system",
  items: [
    { key: "next", grade: "supported", label: "Next.js 16.3.6", seen: "16.3.6" },
    {
      key: "runtime",
      grade: "untested",
      label: "Dev server runs on Node 24.1.0",
      seen: "Node 24.1.0",
      detail: "Loupe has only been proven with Node 22 and Bun.",
      acceptedBefore: true,
    },
    { key: "workspace", grade: "unsupported", label: "No workspace", seen: "none", detail: "Loupe needs a pnpm workspace.", fix: "add one." },
  ],
  react: "19.3.0",
  uncommitted: ["biome.jsonc", "packages/loupe/loupe.ledger.json"],
  written: ["packages/loupe/loupe.ledger.json"],
};

const common: {
  formatVersion: typeof RESULT_FORMAT_VERSION;
  loupeVersion: string;
  questions: Question[];
  next: Step[];
  details: null;
} = {
  formatVersion: RESULT_FORMAT_VERSION,
  loupeVersion: "0.0.8",
  questions: [],
  next: [],
  details: null,
};

/** One Result of each outcome, and every step kind among them, each typed as a Result. */
const SAMPLES: Result[] = [
  {
    ...common,
    command: "check",
    outcome: "ok",
    next: [
      { kind: "commit", files: ["biome.jsonc"] },
      { kind: "loupe", args: ["init", "--app", "apps/web"] },
    ],
    details: checkDetails,
  },
  {
    ...common,
    command: "check",
    outcome: "needs-answer",
    questions: [
      {
        id: "app",
        flag: "--app",
        options: [
          { value: "apps/admin", label: "apps/admin" },
          { value: "apps/web", label: "apps/web", likeliest: true },
        ],
      },
      { id: "design-system", flag: "--design-system", options: [{ value: "packages/ui", label: "@repo/ui" }] },
      { id: "untested", flag: "--accept-untested", options: [{ value: "runtime", label: "Dev server runs on Node 24.1.0" }] },
    ],
    details: { ...checkDetails, app: null, designSystem: null, items: [], react: null, uncommitted: null, written: [] },
  },
  { ...common, command: "check", outcome: "unsupported", details: checkDetails },
  ...REASONS.map((reason): Result => ({ ...common, command: "check", outcome: "refused", reason })),
  {
    ...common,
    command: "init",
    outcome: "manual-step",
    next: [
      { kind: "edit", file: "apps/web/next.config.ts", snippet: 'import { withLoupe } from "@danarocha/loupe/next";' },
      { kind: "loupe", args: ["init", "--adopt"] },
    ],
    details: {},
  },
  { ...common, command: "doctor", outcome: "needs-attention", details: {} },
  { ...common, command: "remove", outcome: "ok", next: [{ kind: "install" }], details: {} },
  { ...common, command: "init", outcome: "generate-failed", next: [{ kind: "loupe", args: ["init"] }], details: {} },
  { ...common, command: "check", outcome: "failed" },
];

describe("result.schema.json", () => {
  it("takes a Result of each outcome and each step kind", () => {
    expect(sorted([...new Set(SAMPLES.map((r) => r.outcome))])).toEqual(sorted(OUTCOMES));
    expect(sorted([...new Set(SAMPLES.flatMap((r) => r.next.map((s) => s.kind)))])).toEqual(sorted(STEP_KINDS));
    for (const sample of SAMPLES) {
      // As standard output carries it.
      const parsed = JSON.parse(resultText(sample));
      expect(validate(parsed), `${sample.outcome}: ${JSON.stringify(validate.errors)}`).toBe(true);
    }
  });

  type Loose = Record<string, any>;
  const ok = (): Loose => structuredClone(SAMPLES[0]) as Loose;

  it.each<[string, (r: Loose) => void]>([
    ["refused without a reason", (r) => (r.outcome = "refused")],
    ["a reason without refused", (r) => (r.reason = "bad-flag")],
    ["an outcome it doesn't know", (r) => (r.outcome = "maybe")],
    ["a reason it doesn't know", (r) => Object.assign(r, { outcome: "refused", reason: "tired" })],
    ["a failed Result that says what was written", (r) => (r.outcome = "failed")],
    ["a higher format version", (r) => (r.formatVersion = 2)],
    ["a command that returns none", (r) => (r.command = "locate")],
    ["a field Loupe doesn't write", (r) => (r.extra = true)],
    ["a missing field", (r) => delete r.next],
    ["a step it doesn't know", (r) => r.next.push({ kind: "pray" })],
    ["a step without its fields", (r) => r.next.push({ kind: "edit", file: "a.ts" })],
    ["a commit of no files", (r) => r.next.push({ kind: "commit", files: [] })],
    ["a question whose flag answers another", (r) => r.questions.push({ id: "app", flag: "--design-system", options: [{ value: "a", label: "a" }] })],
    ["a question without options", (r) => r.questions.push({ id: "app", flag: "--app", options: [] })],
    ["an untested item without acceptedBefore", (r) => delete r.details.items[1].acceptedBefore],
    ["acceptedBefore on a supported item", (r) => (r.details.items[0].acceptedBefore = false)],
    ["a check detail missing", (r) => delete r.details.uncommitted],
    ["an empty path", (r) => (r.details.written = [""])],
    ["check details of another shape", (r) => (r.details = { anything: true })],
  ])("refuses %s", (_, edit) => {
    const result = ok();
    edit(result);
    expect(validate(result)).toBe(false);
  });

  it("takes a backslash as part of a name, as macOS and Linux allow", () => {
    const result = ok();
    result.details.uncommitted = ["packages/loupe/a\\b.ts"];
    expect(validate(result)).toBe(true);
  });

  it("leaves another command's details to it, and takes none from a command that stopped at its flags", () => {
    expect(validate({ ...ok(), command: "init", details: { anything: true } })).toBe(true);
    expect(validate({ ...ok(), details: null })).toBe(true);
  });
});
