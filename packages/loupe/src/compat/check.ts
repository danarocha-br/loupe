import { relative, resolve } from "node:path";
import { NOTHING_WRITTEN } from "../dirty-tree.js";
import { grade, type Grading } from "./grade.js";
import { isAccepted, layerRefusal, LedgerError, readLedger, recordAccepted } from "../init/ledger.js";
import { folderTaken, type LayerPlace, placeAt } from "../layer-place.js";
import { repoRootOrHere } from "./repo.js";
import {
  type AppCandidate,
  designSystemNamedNothing,
  detectSetup,
  ROUTER_NAME,
  type Setup,
  type SetupChoice,
  type Several,
  sameFolder,
} from "./setup.js";
import { type Item, STATEMENT } from "./statement.js";

export type CheckIo = {
  out: (line: string) => void;
  err: (line: string) => void;
  /** Resolves to the answer; "" when nobody answers. */
  ask: (question: string) => Promise<string>;
};

export type CheckOptions = {
  cwd: string;
  /** Relative to the workspace root. Asked for when several exist and `mode` is `full`. */
  app?: string;
  /**
   * `versions` is `generate`'s recheck: Next.js and the runtime only, and it never asks.
   * `report` is `doctor`'s: every item, and it never asks and never writes.
   */
  mode: "full" | "versions" | "report";
  /**
   * The design system's directory, relative to the root; picks one when several are candidates. In `full` mode it
   * must name the app's design system even when there is only one.
   */
  designSystem?: string;
  /**
   * `full` mode: the keys of the untested items the caller says yes to, in place of the question. Each must name an
   * untested item found; an untested item not yet accepted that the list leaves out stops the check, writing nothing.
   */
  acceptUntested?: readonly string[];
  /** `full` mode: false to never ask, returning the open question in `stopped` instead. True by default. */
  asks?: boolean;
  nodeVersion: string;
  io: CheckIo;
  now?: () => Date;
  /**
   * The caller's own say on a Setup the grades let through: what would stop it from going on is settled while nothing
   * is recorded. Asked before the question, and again after a yes, before it's recorded. It prints why, and answers
   * false to stop.
   */
  proceed?: (setup: Setup) => boolean;
};

/** A question the check left open: nobody answered it, or `acceptUntested` didn't cover it. */
export type OpenQuestion = Several | { of: "untested"; items: Item[] };

/**
 * Why the check didn't pass, as it decided it:
 * - `question`: a question is open (and in `report` mode, untested items not accepted yet);
 * - `unsupported`: an item is unsupported, or detection found nothing Loupe can install on;
 * - `bad-flag`: a folder or item key the caller named names nothing here;
 * - `unusable-ledger`: the ledger can't be read;
 * - `outside-repo`: a link leads the ledger out of the repo;
 * - `declined`: a no, or the caller's `proceed`.
 */
export type Stopped =
  | { by: "question"; question: OpenQuestion }
  | { by: "unsupported" | "bad-flag" | "unusable-ledger" | "outside-repo" | "declined" };

export type CheckResult = {
  ok: boolean;
  root: string;
  app?: string;
  /** The design system's folder, a package or the app's own components, relative to the root; `full` mode only. */
  designSystem?: string;
  /** What was detected, once the app and its design system are settled; in `versions` mode, the app alone. */
  setup?: Setup;
  /** Why it didn't pass; absent when `ok`. */
  stopped?: Stopped;
  /** The grades, once the check got that far, and the untested items the ledger held a yes for before this run. */
  graded?: Grading & { acceptedBefore: ReadonlySet<Item["key"]> };
  /** True when this run recorded a yes in the ledger. */
  recorded?: boolean;
};

const STATUS = {
  supported: { mark: "✓", text: "supported" },
  untested: { mark: "!", text: "not tested yet" },
  unsupported: { mark: "✗", text: "not supported" },
} as const;

function pickByNumberOrName<T>(answer: string, options: T[], name: (t: T) => string): T | undefined {
  const trimmed = answer.trim();
  const n = Number.parseInt(trimmed, 10);
  if (String(n) === trimmed) return options[n - 1];
  return options.find((o) => name(o) === trimmed.replace(/\/$/, ""));
}

/** The index of the app that uses its design system in the most files, which the list marks; -1 when none does. */
export function likeliestApp(candidates: readonly AppCandidate[]): number {
  const most = Math.max(...candidates.map((a) => a.importing));
  return most > 0 ? candidates.findIndex((a) => a.importing === most) : -1;
}

/** Lists the candidates detection found. */
function listCandidates(io: CheckIo, several: Several, app: string | undefined): void {
  if (several.of === "app") {
    const { candidates, router } = several;
    const marked = likeliestApp(candidates);
    io.out(`This workspace has several ${ROUTER_NAME[router]} apps. Loupe covers one per install:`);
    candidates.forEach((a, i) => {
      const note = i === marked ? `  (imports ${a.designSystems.join(", ")} most)` : "";
      io.out(`  ${i + 1}. ${a.dir}${note}`);
    });
    return;
  }
  io.out(`${app} depends on several design systems. Loupe covers one:`);
  several.candidates.forEach((d, i) => io.out(`  ${i + 1}. ${d.name} (${d.dir})`));
}

/** Asks which of the candidates listed, and resolves to the folder of the one picked, if one was. */
async function askWhich(io: CheckIo, several: Several): Promise<string | undefined> {
  if (several.of === "app") {
    const { candidates } = several;
    const answer = await io.ask(`Which app should Loupe cover? (1-${candidates.length})`);
    return pickByNumberOrName(answer, candidates, (a) => a.dir)?.dir;
  }
  const { candidates } = several;
  const answer = await io.ask(`Which design system should Loupe cover? (1-${candidates.length})`);
  return pickByNumberOrName(answer, candidates, (d) => d.name)?.dir;
}

const NOT_CHOSEN = { app: "No app was chosen.", designSystem: "No design system was chosen." } as const;

function render(items: Item[], react: string | undefined, accepted: (i: Item) => boolean): string[] {
  // Next.js, its router and its bundler share one line when all three are supported.
  const byKey = (key: Item["key"]) => items.find((i) => i.key === key);
  const next = byKey("next");
  const joined = [next, byKey("router"), byKey("bundler")];
  const rows: Item[] =
    next && joined.every((i) => i?.grade === "supported")
      ? [
          { ...next, label: joined.map((i) => i?.label).join(", ") },
          ...items.filter((i) => !joined.includes(i)),
        ]
      : items;
  const width = Math.max(...rows.map((r) => r.label.length)) + 3;
  const lines: string[] = [];
  for (const row of rows) {
    const { mark, text } = STATUS[row.grade];
    const status = row.grade === "untested" && accepted(row) ? "accepted, not tested" : text;
    lines.push(`  ${mark} ${row.label.padEnd(width)}${status}`);
    if (row.key === "next" && row.grade !== "unsupported") {
      lines.push(react ? `    React ${react} (bundled by Next)` : "    React: couldn't find the copy Next bundles");
    }
    if (row.detail) lines.push(`    ${row.detail}`);
    if (row.fix) lines.push(`    Fix: ${row.fix}`);
  }
  return lines;
}

function untestedCount(n: number): string {
  return `${n} untested item${n === 1 ? "" : "s"}`;
}

function refuse(io: CheckIo, root: string, app: string | undefined, mode: CheckOptions["mode"], by: "unsupported" | "bad-flag"): CheckResult {
  io.out("");
  // `report` never writes, so there is nothing to reassure about.
  if (mode !== "report") {
    io.out(NOTHING_WRITTEN);
    io.out("");
  }
  io.out(STATEMENT);
  return { ok: false, root, app, stopped: { by } };
}

/** The refusal for `acceptUntested` keys that name no untested item found. */
function ignoredKeys(given: readonly string[]): string {
  const keys = [...new Set(given)];
  const names = keys.length === 1 ? `${keys[0]}, which isn't` : `${keys.join(", ")}, which aren't`;
  return `--accept-untested names ${names} untested here: nothing to accept, so it is left out.`;
}

/**
 * One Unsupported item refuses and writes nothing. Untested items need one
 * yes, kept in the ledger; that yes is the only thing this ever writes.
 */
export async function checkCompatibility(opts: CheckOptions): Promise<CheckResult> {
  const { io } = opts;
  const root = repoRootOrHere(opts.cwd);
  const full = opts.mode === "full";
  const asks = full && opts.asks !== false;
  const choice: SetupChoice = { root, app: opts.app, designSystem: opts.designSystem, appOnly: opts.mode === "versions" };
  let found = detectSetup(opts.cwd, choice);
  // Only `full` asks. Each answer settles one of the two choices, so this runs twice at most.
  while (!("setup" in found) && found.several && full) {
    const { several } = found;
    listCandidates(io, several, found.app);
    const picked = asks ? await askWhich(io, several) : undefined;
    if (picked === undefined) {
      // Nobody picked, which is not a compatibility refusal, so no statement.
      io.out(`${NOT_CHOSEN[several.of]} ${NOTHING_WRITTEN}`);
      return { ok: false, root, app: found.app, stopped: { by: "question", question: several } };
    }
    choice[several.of] = picked;
    found = detectSetup(opts.cwd, choice);
  }
  if (!("setup" in found)) {
    io.err(found.refused);
    const refused = refuse(io, root, found.app, opts.mode, found.named ? "bad-flag" : "unsupported");
    // A choice no mode here asks for is still a question, not something Loupe can't install on.
    return found.several ? { ...refused, stopped: { by: "question", question: found.several } } : refused;
  }
  const { setup } = found;
  const appDir = setup.app.dir;
  const designSystem = setup.designSystem?.dir;
  // Detection takes the only candidate whatever was named; a caller's flag must name it, by its link or by where it leads.
  const named = opts.designSystem;
  if (full && named !== undefined && (designSystem === undefined || !sameFolder(root, designSystem, named))) {
    io.err(designSystemNamedNothing(named, appDir));
    return { ...refuse(io, root, appDir, opts.mode, "bad-flag"), setup };
  }

  let place: LayerPlace;
  let ledger: ReturnType<typeof readLedger>;
  try {
    place = placeAt(root);
    ledger = readLedger(root, place);
  } catch (error) {
    if (!(error instanceof LedgerError)) throw error;
    io.err(error.message);
    return { ok: false, root, app: appDir, setup, stopped: { by: "unusable-ledger" } };
  }
  const outside = layerRefusal(root, place.ledger);
  if (outside !== undefined) {
    io.err(outside);
    if (opts.mode !== "report") io.out(NOTHING_WRITTEN);
    return { ok: false, root, app: appDir, setup, stopped: { by: "outside-repo" } };
  }

  // The folder is the app's at the root, and another app's Next config wouldn't find it.
  if (place.kind === "folder" && appDir !== ".") {
    io.err(`Loupe is installed in ${place.shown}, for the app at the root. Run loupe remove before installing it into ${appDir}.`);
    return { ...refuse(io, root, appDir, opts.mode, "unsupported"), setup };
  }

  const layer = { place, taken: place.kind === "folder" && folderTaken(root) };
  const grading = grade({ setup, layer, nodeVersion: opts.nodeVersion, mode: opts.mode === "versions" ? "versions" : "full" });
  const { items, react } = grading;
  const accepted = (i: Item) => isAccepted(ledger, { app: appDir, item: i.key, seen: i.seen });
  const untested = items.filter((i) => i.grade === "untested");
  const graded = { ...grading, acceptedBefore: new Set(untested.filter(accepted).map((i) => i.key)) };
  const known = { root, app: appDir, setup, graded };

  io.out(`Compatibility check — ${appDir}`);
  io.out("");
  for (const line of render(items, react, accepted)) io.out(line);
  io.out("");

  if (items.some((i) => i.grade === "unsupported")) {
    io.out("Result: Loupe can't be installed here.");
    return { ...refuse(io, root, appDir, opts.mode, "unsupported"), setup, graded };
  }

  // The yes names what was seen. A key for an item that isn't untested here is ignored, so a fixed command line
  // keeps working once that item is tested; a key for no item was refused with the flags.
  const acceptKeys = full ? opts.acceptUntested : undefined;
  const notUntested = (acceptKeys ?? []).filter((key) => !untested.some((i) => i.key === key));
  if (notUntested.length > 0) io.err(ignoredKeys(notUntested));

  const goesOn = () => opts.proceed?.(setup) ?? true;
  const stopped: CheckResult = { ok: false, ...known, stopped: { by: "declined" } };
  const pass = (): CheckResult => ({ ok: true, ...known, designSystem });
  const passUnlessStopped = (): CheckResult => (goesOn() ? pass() : stopped);

  if (untested.length === 0) {
    io.out("Result: works here.");
    return passUnlessStopped();
  }
  if (opts.mode === "versions" || untested.every(accepted)) {
    const before = opts.mode !== "versions" ? ", accepted before" : "";
    io.out(`Result: works here, with ${untestedCount(untested.length)}${before}.`);
    return passUnlessStopped();
  }

  const fresh = untested.filter((i) => !accepted(i));
  const notYet = (n: number) => `Result: works here, with ${untestedCount(untested.length)}; ${n} not accepted yet.`;
  const open: CheckResult = { ok: false, ...known, stopped: { by: "question", question: { of: "untested", items: fresh } } };
  if (opts.mode === "report") {
    io.out(notYet(fresh.length));
    io.out("Run loupe init to review them: it asks once and records the yes.");
    return { ...open, designSystem };
  }
  const uncovered = acceptKeys === undefined ? [] : fresh.filter((i) => !acceptKeys.includes(i.key));
  if (uncovered.length > 0) {
    io.out(notYet(fresh.length));
    io.out(`--accept-untested doesn't name ${uncovered.map((i) => i.key).join(", ")}. ${NOTHING_WRITTEN}`);
    return open;
  }
  io.out(`Result: works here, with ${untestedCount(untested.length)}.`);
  if (!goesOn()) return stopped;
  if (acceptKeys === undefined) {
    if (!asks) {
      io.out(NOTHING_WRITTEN);
      return open;
    }
    const answer = await io.ask("Continue? (yes/no)");
    if (!/^y(es)?$/i.test(answer.trim())) {
      io.out(NOTHING_WRITTEN);
      return stopped;
    }
    // Asked again: the answer took a person's time, and they may have saved a file meanwhile.
    if (!goesOn()) return stopped;
  }
  recordAccepted(
    root,
    place,
    untested.map((i) => ({ app: appDir, item: i.key, seen: i.seen })),
    (opts.now ?? (() => new Date()))(),
  );
  io.out(`Recorded your yes in ${place.ledger}.`);
  return { ...pass(), recorded: true };
}
