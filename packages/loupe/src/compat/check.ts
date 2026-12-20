import { join, relative, resolve } from "node:path";
import { NOTHING_WRITTEN } from "../dirty-tree.js";
import { grade } from "./grade.js";
import { isAccepted, LEDGER_PATH, LedgerError, readLedger, recordAccepted } from "../init/ledger.js";
import { findRoot, type PackageJson, type Pkg, readJson } from "./repo.js";
import { detectSetup, type Setup, type SetupChoice, type Several } from "./setup.js";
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
  /** The design system's directory, relative to the root; picks one when several are candidates. */
  designSystem?: string;
  nodeVersion: string;
  io: CheckIo;
  now?: () => Date;
};

export type CheckResult = {
  ok: boolean;
  root: string;
  app?: string;
  /** The design system package directory, relative to the root; `full` mode only. */
  designSystem?: string;
  /** What was detected, once the app and its design system are settled; in `versions` mode, the app alone. */
  setup?: Setup;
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

/** Lists the candidates detection found, asks, and resolves to the folder of the one picked, if one was. */
async function askWhich(io: CheckIo, several: Several, app: string | undefined): Promise<string | undefined> {
  if (several.of === "app") {
    const { candidates } = several;
    // Mark the app that uses its design system in the most files, then ask.
    const most = Math.max(...candidates.map((a) => a.importing));
    const marked = most > 0 ? candidates.findIndex((a) => a.importing === most) : -1;
    io.out("This workspace has several App Router apps. Loupe covers one per install:");
    candidates.forEach((a, i) => {
      const note = i === marked ? `  (imports ${a.designSystems.join(", ")} most)` : "";
      io.out(`  ${i + 1}. ${a.dir}${note}`);
    });
    const answer = await io.ask(`Which app should Loupe cover? (1-${candidates.length})`);
    return pickByNumberOrName(answer, candidates, (a) => a.dir)?.dir;
  }
  const { candidates } = several;
  io.out(`${app} depends on several design systems. Loupe covers one:`);
  candidates.forEach((d, i) => io.out(`  ${i + 1}. ${d.name} (${d.dir})`));
  const answer = await io.ask(`Which design system should Loupe cover? (1-${candidates.length})`);
  return pickByNumberOrName(answer, candidates, (d) => d.name)?.dir;
}

const NOT_CHOSEN = { app: "No app was chosen.", designSystem: "No design system was chosen." } as const;

/** `grade()` still reads the disk, from the package: the app's, or the design system's. */
function packageAt(root: string, dir: string): Pkg {
  const abs = join(root, dir);
  return { dir, abs, json: readJson<PackageJson>(join(abs, "package.json")) ?? {} };
}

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

function refuse(io: CheckIo, root: string, app?: string, mode?: CheckOptions["mode"]): CheckResult {
  io.out("");
  // `report` never writes, so there is nothing to reassure about.
  if (mode !== "report") {
    io.out(NOTHING_WRITTEN);
    io.out("");
  }
  io.out(STATEMENT);
  return { ok: false, root, app };
}

/**
 * One Unsupported item refuses and writes nothing. Untested items need one
 * yes, kept in the ledger; that yes is the only thing this ever writes.
 */
export async function checkCompatibility(opts: CheckOptions): Promise<CheckResult> {
  const { io } = opts;
  // `init`, `remove` and `doctor` find the root this way too, so the check does until they all move.
  const root = findRoot(resolve(opts.cwd));
  // The check has never taken the root itself as a named app, and its lines stay as they were. The Setup
  // module does take ".", the folder it reports for an app at the root, so this goes when the check may.
  if (opts.app !== undefined && relative(root, resolve(root, opts.app)) === "") {
    io.err(`${opts.app} is not a Next.js app in this workspace.`);
    return refuse(io, root, undefined, opts.mode);
  }
  const choice: SetupChoice = { root, app: opts.app, designSystem: opts.designSystem, appOnly: opts.mode === "versions" };
  let found = detectSetup(opts.cwd, choice);
  // Only `full` asks. Each answer settles one of the two choices, so this runs twice at most.
  while (!("setup" in found) && found.several && opts.mode === "full") {
    const { of } = found.several;
    const picked = await askWhich(io, found.several, found.app);
    if (picked === undefined) {
      // Nobody picked, which is not a compatibility refusal, so no statement.
      io.out(`${NOT_CHOSEN[of]} ${NOTHING_WRITTEN}`);
      return { ok: false, root, app: found.app };
    }
    choice[of] = picked;
    found = detectSetup(opts.cwd, choice);
  }
  if (!("setup" in found)) {
    io.err(found.refused);
    return refuse(io, root, found.app, opts.mode);
  }
  const { setup } = found;
  const appDir = setup.app.dir;
  const designSystem = setup.designSystem?.dir;

  let ledger: ReturnType<typeof readLedger>;
  try {
    ledger = readLedger(root);
  } catch (error) {
    if (!(error instanceof LedgerError)) throw error;
    io.err(error.message);
    return { ok: false, root, app: appDir, setup };
  }

  const { items, react } = grade({
    app: packageAt(root, appDir),
    workspace: setup.workspace,
    designSystem: setup.designSystem ? { pkg: packageAt(root, setup.designSystem.dir), kind: setup.designSystem.kind } : undefined,
    nodeVersion: opts.nodeVersion,
    mode: opts.mode === "versions" ? "versions" : "full",
  });
  const accepted = (i: Item) => isAccepted(ledger, { app: appDir, item: i.key, seen: i.seen });

  io.out(`Compatibility check — ${appDir}`);
  io.out("");
  for (const line of render(items, react, accepted)) io.out(line);
  io.out("");

  if (items.some((i) => i.grade === "unsupported")) {
    io.out("Result: Loupe can't be installed here.");
    return { ...refuse(io, root, appDir, opts.mode), setup };
  }

  const untested = items.filter((i) => i.grade === "untested");
  if (untested.length === 0) {
    io.out("Result: works here.");
    return { ok: true, root, app: appDir, designSystem, setup };
  }
  if (opts.mode === "versions" || untested.every(accepted)) {
    const before = opts.mode !== "versions" ? ", accepted before" : "";
    io.out(`Result: works here, with ${untestedCount(untested.length)}${before}.`);
    return { ok: true, root, app: appDir, designSystem, setup };
  }

  if (opts.mode === "report") {
    const fresh = untested.filter((i) => !accepted(i)).length;
    io.out(`Result: works here, with ${untestedCount(untested.length)}; ${fresh} not accepted yet.`);
    io.out("Run loupe init to review them: it asks once and records the yes.");
    return { ok: false, root, app: appDir, designSystem, setup };
  }
  io.out(`Result: works here, with ${untestedCount(untested.length)}.`);
  const answer = await io.ask("Continue? (yes/no)");
  if (!/^y(es)?$/i.test(answer.trim())) {
    io.out(NOTHING_WRITTEN);
    return { ok: false, root, app: appDir, setup };
  }
  recordAccepted(
    root,
    untested.map((i) => ({ app: appDir, item: i.key, seen: i.seen })),
    (opts.now ?? (() => new Date()))(),
  );
  io.out(`Recorded your yes in ${LEDGER_PATH}.`);
  return { ok: true, root, app: appDir, designSystem, setup };
}
