// The Result's type against the published schema (ADR 0014): every word and every field the type names is the
// schema's, and the other way round; a Result of each outcome and each step kind, typed as `Result`, passes the
// schema; and the shapes the type rules out, the schema refuses. What each command prints with `--json` is held to
// the schema by its own test: `compat/check-json.test.ts`, `init/init-json.test.ts`, `doctor/doctor-json.test.ts` and
// `remove/remove-json.test.ts`, all through `json.fixture.ts`.

import { describe, expect, it } from "vitest";
import type { Grade, Item } from "./compat/statement.js";
import {
  type CheckDetails,
  COMMANDS,
  DOCTOR_AREAS,
  type DoctorDetails,
  type DoctorFinding,
  type InitDetails,
  type InitGenerate,
  type InitUpgrade,
  installStep,
  OUTCOMES,
  type Question,
  QUESTION_FLAGS,
  type QuestionOption,
  REASONS,
  type RemoveDetails,
  type RemoveKept,
  type Result,
  RESULT_FORMAT_VERSION,
  type ResultItem,
  resultText,
  type Step,
  STEP_KINDS,
  type InstallCommand,
} from "./result.js";
import { pnpm } from "./package-manager/pnpm.js";
import { PNPM_INSTALL, resultSchema, resultSchemaJson } from "./result.fixture.js";

const schema = resultSchemaJson();
const validate = resultSchema();

/** True when `A` and `B` are the same union: a field or a word added to one side alone fails to compile. */
type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
type KeysOf<T> = T extends unknown ? keyof T : never;

const RESULT_FIELDS = ["formatVersion", "loupeVersion", "command", "outcome", "reason", "questions", "next", "details", "installCommand", "olderCopy"] as const;
const INSTALL_COMMAND_FIELDS = ["argv", "cwd"] as const;
/** The Result's own fields that aren't in every one. */
const OPTIONAL_FIELDS: readonly string[] = ["reason", "installCommand", "olderCopy"] satisfies (typeof RESULT_FIELDS)[number][];
const QUESTION_FIELDS = ["id", "flag", "options"] as const;
const OPTION_FIELDS = ["value", "label", "likeliest"] as const;
const ITEM_FIELDS = ["key", "grade", "label", "seen", "detail", "fix", "acceptedBefore"] as const;
const CHECK_DETAIL_FIELDS = ["app", "designSystem", "items", "react", "uncommitted", "written"] as const;
const INIT_DETAIL_FIELDS = [
  "app",
  "designSystem",
  "items",
  "ledgerVersion",
  "upgrade",
  "uncommitted",
  "written",
  "leftAsIs",
  "generate",
] as const;
const UPGRADE_FIELDS = ["from", "to", "finished"] as const;
const GENERATE_FIELDS = ["ok", "changed", "refused"] as const;
const DOCTOR_DETAIL_FIELDS = ["app", "items", "problems", "warnings", "build"] as const;
const FINDING_FIELDS = ["area", "text"] as const;
const REMOVE_DETAIL_FIELDS = ["app", "reverted", "deleted", "kept", "install", "uncommitted"] as const;
const KEPT_FIELDS = ["file", "why"] as const;
const ITEM_KEYS = ["next", "router", "bundler", "runtime", "workspace", "typescript", "designSystem"] as const;
const GRADES = ["supported", "untested", "unsupported"] as const;
const STEP_FIELDS = { install: ["kind", "argv", "cwd"], loupe: ["kind", "args"], edit: ["kind", "file", "snippet"], commit: ["kind", "files"] } as const;
/**
 * The step fields this Loupe always writes and the format doesn't require: a Loupe before them wrote `install`
 * without its command, and its Results are format 1 too.
 */
const OPTIONAL_STEP_FIELDS: Partial<Record<keyof typeof STEP_FIELDS, readonly string[]>> = { install: ["argv", "cwd"] };

// Compiled, not run: each list is exactly its type's fields or words.
const lists: true[] = [
  true satisfies Same<KeysOf<Result>, (typeof RESULT_FIELDS)[number]>,
  true satisfies Same<keyof InstallCommand, (typeof INSTALL_COMMAND_FIELDS)[number]>,
  true satisfies Same<keyof Question, (typeof QUESTION_FIELDS)[number]>,
  true satisfies Same<keyof QuestionOption, (typeof OPTION_FIELDS)[number]>,
  true satisfies Same<keyof ResultItem, (typeof ITEM_FIELDS)[number]>,
  true satisfies Same<keyof CheckDetails, (typeof CHECK_DETAIL_FIELDS)[number]>,
  true satisfies Same<keyof InitDetails, (typeof INIT_DETAIL_FIELDS)[number]>,
  true satisfies Same<keyof InitUpgrade, (typeof UPGRADE_FIELDS)[number]>,
  true satisfies Same<keyof InitGenerate, (typeof GENERATE_FIELDS)[number]>,
  true satisfies Same<keyof DoctorDetails, (typeof DOCTOR_DETAIL_FIELDS)[number]>,
  true satisfies Same<keyof DoctorFinding, (typeof FINDING_FIELDS)[number]>,
  true satisfies Same<keyof RemoveDetails, (typeof REMOVE_DETAIL_FIELDS)[number]>,
  true satisfies Same<keyof RemoveKept, (typeof KEPT_FIELDS)[number]>,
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
    expect(schema.$defs.finding.properties.area.enum).toEqual(DOCTOR_AREAS);
    // Each command's details, by its own branch.
    const branches = schema.allOf
      .filter((b: any) => b.if.properties?.command)
      .map((b: any) => [b.if.properties.command.const, b.then.properties.details.anyOf[1].$ref]);
    expect(branches).toEqual(COMMANDS.map((c) => [c, `#/$defs/${c}Details`]));
  });

  it("name the same fields", () => {
    expect(fields(schema)).toEqual(sorted(RESULT_FIELDS));
    expect(sorted(schema.required)).toEqual(sorted(RESULT_FIELDS.filter((f) => !OPTIONAL_FIELDS.includes(f))));
    // The command is whole or absent, and the fields an install step carries.
    expect(fields(schema.properties.installCommand)).toEqual(sorted(INSTALL_COMMAND_FIELDS));
    expect(sorted(schema.properties.installCommand.required)).toEqual(sorted(INSTALL_COMMAND_FIELDS));
    expect(fields(schema.$defs.question)).toEqual(sorted(QUESTION_FIELDS));
    expect(fields(schema.$defs.option)).toEqual(sorted(OPTION_FIELDS));
    expect(fields(schema.$defs.item)).toEqual(sorted(ITEM_FIELDS));
    expect(fields(schema.$defs.checkDetails)).toEqual(sorted(CHECK_DETAIL_FIELDS));
    expect(sorted(schema.$defs.checkDetails.required)).toEqual(sorted(CHECK_DETAIL_FIELDS));
    // Every field of every details shape is required: an absent value is null or empty, never missing.
    for (const [def, names] of [
      ["initDetails", INIT_DETAIL_FIELDS],
      ["upgrade", UPGRADE_FIELDS],
      ["generate", GENERATE_FIELDS],
      ["doctorDetails", DOCTOR_DETAIL_FIELDS],
      ["finding", FINDING_FIELDS],
      ["removeDetails", REMOVE_DETAIL_FIELDS],
      ["kept", KEPT_FIELDS],
    ] as const) {
      expect(fields(schema.$defs[def]), def).toEqual(sorted(names));
      expect(sorted(schema.$defs[def].required), def).toEqual(sorted(names));
    }
    for (const step of schema.$defs.step.oneOf) {
      const kind = step.properties.kind.const as keyof typeof STEP_FIELDS;
      expect(fields(step), kind).toEqual(sorted(STEP_FIELDS[kind]));
      const optional = OPTIONAL_STEP_FIELDS[kind] ?? [];
      expect(sorted(step.required), kind).toEqual(sorted(STEP_FIELDS[kind].filter((f) => !optional.includes(f))));
      // The install's command is whole or absent.
      expect(step.dependentRequired, kind).toEqual(kind === "install" ? { argv: ["cwd"], cwd: ["argv"] } : undefined);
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

const initDetails: InitDetails = {
  app: "apps/web",
  designSystem: "packages/design-system",
  items: checkDetails.items.slice(0, 2),
  ledgerVersion: "0.0.7",
  upgrade: { from: "0.0.7", to: "0.0.8", finished: false },
  uncommitted: [],
  written: ["apps/web/next.config.ts", "packages/loupe/loupe.ledger.json"],
  leftAsIs: ["apps/web/app/layout.tsx"],
  generate: { ok: true, changed: ["packages/loupe/adapt-list.json"], refused: [] },
};

const doctorDetails: DoctorDetails = {
  app: ".",
  items: checkDetails.items.slice(0, 1),
  problems: [{ area: "touch-points", text: "root-layout  app/layout.tsx: drift, changed by hand since loupe init recorded it" }],
  warnings: [{ area: "product-layer", text: "1 generated file out of date with the sources" }],
  build: false,
};

const removeDetails: RemoveDetails = {
  app: "apps/web",
  reverted: ["apps/web/next.config.ts"],
  deleted: ["packages/loupe/package.json", "packages/loupe/loupe.ledger.json"],
  kept: [{ file: "apps/web/app/layout.tsx", why: "changed since loupe init recorded it" }],
  install: 0,
  uncommitted: null,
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
    installCommand: { argv: ["npm", "install"], cwd: "." },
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
    details: initDetails,
  },
  { ...common, command: "doctor", outcome: "needs-attention", next: [PNPM_INSTALL], details: doctorDetails },
  { ...common, command: "remove", outcome: "ok", details: removeDetails },
  { ...common, command: "init", outcome: "generate-failed", next: [{ kind: "loupe", args: ["init"] }], details: initDetails },
  { ...common, command: "check", outcome: "failed" },
  ...(["init", "doctor", "remove"] as const).map((command): Result => ({ ...common, command, outcome: "failed" })),
  // As the Installer plugin's runner writes one, for a copy from before --json.
  ...COMMANDS.flatMap((command) =>
    (["ok", "needs-attention", "failed"] as const).map((outcome): Result => ({ ...common, command, outcome, olderCopy: true })),
  ),
  { ...common, command: "init", outcome: "manual-step", olderCopy: true },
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
    ["an older copy's Result that says what it found", (r) => (r.olderCopy = true)],
    ["olderCopy said as no", (r) => Object.assign(r, { olderCopy: false, details: null })],
    ["an older copy refusing", (r) => Object.assign(r, { olderCopy: true, details: null, outcome: "refused", reason: "bad-flag" })],
    ["an older copy asking", (r) => Object.assign(r, { olderCopy: true, details: null, outcome: "needs-answer" })],
    ["an older copy naming a next step", (r) => Object.assign(r, { olderCopy: true, details: null, next: [{ kind: "install" }] })],
    ["an older copy's manual step from check", (r) => Object.assign(r, { olderCopy: true, details: null, outcome: "manual-step" })],
    ["a higher format version", (r) => (r.formatVersion = 2)],
    ["a command that returns none", (r) => (r.command = "locate")],
    ["a field Loupe doesn't write", (r) => (r.extra = true)],
    ["a missing field", (r) => delete r.next],
    ["a step it doesn't know", (r) => r.next.push({ kind: "pray" })],
    ["a step without its fields", (r) => r.next.push({ kind: "edit", file: "a.ts" })],
    ["a commit of no files", (r) => r.next.push({ kind: "commit", files: [] })],
    ["an install whose command is one string", (r) => r.next.push({ kind: "install", argv: "pnpm install", cwd: "." })],
    ["an install whose command names no program", (r) => r.next.push({ kind: "install", argv: [], cwd: "." })],
    ["an install whose command has no folder", (r) => r.next.push({ kind: "install", argv: ["pnpm", "install"] })],
    ["an install with a folder and no command", (r) => r.next.push({ kind: "install", cwd: "." })],
    ["an install with a field Loupe doesn't write", (r) => r.next.push({ ...PNPM_INSTALL, shell: true })],
    ["an install's command nested in a field of its own", (r) => r.next.push({ kind: "install", command: { argv: ["pnpm", "install"], cwd: "." } })],
    ["a command on a step that isn't an install", (r) => r.next.push({ kind: "commit", files: ["a.ts"], argv: ["pnpm", "install"], cwd: "." })],
    ["a question whose flag answers another", (r) => r.questions.push({ id: "app", flag: "--design-system", options: [{ value: "a", label: "a" }] })],
    ["a question without options", (r) => r.questions.push({ id: "app", flag: "--app", options: [] })],
    ["an untested item without acceptedBefore", (r) => delete r.details.items[1].acceptedBefore],
    ["acceptedBefore on a supported item", (r) => (r.details.items[0].acceptedBefore = false)],
    ["a check detail missing", (r) => delete r.details.uncommitted],
    ["an empty path", (r) => (r.details.written = [""])],
    ["check details of another shape", (r) => (r.details = { anything: true })],
    ["init details of another shape", (r) => Object.assign(r, { command: "init", details: checkDetails })],
    ["doctor details of another shape", (r) => Object.assign(r, { command: "doctor", details: initDetails })],
    ["remove details of another shape", (r) => Object.assign(r, { command: "remove", details: doctorDetails })],
    ["an init detail missing", (r) => Object.assign(r, { command: "init", details: { ...initDetails, generate: undefined } })],
    ["a doctor finding of an area it doesn't check", (r) =>
      Object.assign(r, { command: "doctor", details: { ...doctorDetails, problems: [{ area: "vibes", text: "off" }] } })],
    ["a kept file without why", (r) => Object.assign(r, { command: "remove", details: { ...removeDetails, kept: [{ file: "a.ts" }] } })],
  ])("refuses %s", (_, edit) => {
    const result = ok();
    edit(result);
    expect(validate(result)).toBe(false);
  });

  it("takes the install step as the CLI builds it: the Package manager's command, and the format still 1", () => {
    expect(installStep(pnpm)).toEqual(PNPM_INSTALL);
    // Run as it is, right after a package.json changed: under CI the plain `pnpm install` freezes the lockfile and refuses.
    expect(installStep(pnpm)).toEqual({ kind: "install", argv: ["pnpm", "install", "--no-frozen-lockfile"], cwd: "." });
    expect(validate({ ...ok(), next: [installStep(pnpm)] })).toBe(true);
    expect(RESULT_FORMAT_VERSION).toBe(1);
  });

  it("still takes the install step as a Loupe before the command wrote it: named, and nothing else", () => {
    expect(validate({ ...ok(), next: [{ kind: "install" }] })).toBe(true);
  });

  it("takes a backslash as part of a name, as macOS and Linux allow", () => {
    const result = ok();
    result.details.uncommitted = ["packages/loupe/a\\b.ts"];
    expect(validate(result)).toBe(true);
  });

  it("takes each command's own details, and none from a command that stopped at its flags", () => {
    expect(validate({ ...ok(), command: "init", details: initDetails })).toBe(true);
    expect(validate({ ...ok(), command: "doctor", details: doctorDetails })).toBe(true);
    expect(validate({ ...ok(), command: "remove", details: removeDetails })).toBe(true);
    for (const command of COMMANDS) expect(validate({ ...ok(), command, details: null }), command).toBe(true);
  });
});
