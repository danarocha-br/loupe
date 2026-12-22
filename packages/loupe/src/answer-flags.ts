// The flags that answer the check's questions (ADR 0014), read the same way by `loupe check` and `loupe init`:
// `--app <dir>`, `--design-system <dir>`, and `--accept-untested <items>`, a comma-separated list of the untested
// items' keys. A flag answers its question, so the prompt is skipped. There is no blanket yes.

import { ITEM_KEYS } from "./compat/statement.js";
import { QUESTION_FLAGS } from "./result.js";

export type Answers = { app?: string; designSystem?: string; acceptUntested?: string[] };

const NEEDS = {
  app: "--app needs a directory, such as --app apps/app.",
  designSystem: "--design-system needs a directory, such as --design-system packages/design-system.",
  acceptUntested: "--accept-untested needs the untested items' keys, such as --accept-untested runtime,bundler.",
} as const;

/** Each flag, from the question it answers (`QUESTION_FLAGS`), to the field it fills. */
const FLAGS: Record<string, keyof Answers> = {
  [QUESTION_FLAGS.app]: "app",
  [QUESTION_FLAGS["design-system"]]: "designSystem",
  [QUESTION_FLAGS.untested]: "acceptUntested",
};

function unknownKeys(unknown: readonly string[]): string {
  const names = unknown.length === 1 ? `${unknown[0]}, which isn't` : `${unknown.join(", ")}, which aren't`;
  return `--accept-untested names ${names} an item Loupe checks. The items are ${ITEM_KEYS.join(", ")}.`;
}

/**
 * Reads the answer flag at `argv[i]` into `answers`: how many arguments it took, 0 when `argv[i]` isn't one, or the
 * sentence that refuses it. After a space, an argument starting with `--` is the next flag, not a value; after `=`,
 * the value is whatever follows, as written. An empty directory is no value: the repo root is `.`.
 */
export function readAnswer(argv: readonly string[], i: number, answers: Answers): number | string {
  const arg = argv[i] ?? "";
  const eq = arg.indexOf("=");
  const flag = eq === -1 ? arg : arg.slice(0, eq);
  const field = Object.hasOwn(FLAGS, flag) ? FLAGS[flag] : undefined;
  if (field === undefined) return 0;
  const value = eq === -1 ? argv[i + 1] : arg.slice(eq + 1);
  const taken = eq === -1 ? 2 : 1;
  if (value === undefined || (eq === -1 && value.startsWith("--"))) return NEEDS[field];
  if (field !== "acceptUntested") {
    // An unset shell variable, `--app "$APP"`, names no folder: the root is spelled `.`, as `generate` takes it.
    if (value.trim() === "") return NEEDS[field];
    answers[field] = value;
    return taken;
  }
  const keys = value
    .split(",")
    .map((key) => key.trim())
    .filter((key) => key !== "");
  if (keys.length === 0) return NEEDS.acceptUntested;
  // A key for no item at all is a typo, refused before the repo is read; one for an item that isn't untested here
  // is the check's to ignore.
  const unknown = keys.filter((key) => !(ITEM_KEYS as readonly string[]).includes(key));
  if (unknown.length > 0) return unknownKeys(unknown);
  answers.acceptUntested = [...(answers.acceptUntested ?? []), ...keys];
  return taken;
}
