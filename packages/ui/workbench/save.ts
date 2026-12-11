// The workbenches' Save (the Save map's S2): the dev server's `POST /__loupe/save`, which writes a frame's
// tweaks into the files they come from, `tokens.ts` and a part's `.css`, in the working tree only. Git is
// the undo. `saveTweaks()` is the plugin both workbenches take from `workbenchConfig` (`vite.ts`).
//
// The guard, in the order it runs: POST only (405); the request's own `Origin` and the token this server
// minted as it started, in the `x-loupe-save` header (403). Vite's default CORS lets a page on any other
// localhost port read the workbench's HTML, so the token in it, which is why `Origin` carries the weight:
// a missing one is refused too. Then JSON only (415), 1 MiB at most (413), and a schema for the records
// (400). Every answer is JSON, `no-store`, with no absolute path in it (`SaveAnswer`, `shell/hot.ts`).
//
// The write:
// - takes a lock across processes, 127.0.0.1:3331, which the OS frees however the process ends, as the
//   visual check's own lock does (`fixture/visual/src/lock.ts`), waited for up to 5 s: the two
//   workbenches are two processes, and each writes the same files;
// - reads the files a Save may write, the allow-list map (`allowList`), from `copy/savable.ts`' rules at
//   the repository's root, every file `realpath`ed inside its package's `src` with no symlink on the way.
//   A record's `file` is only ever looked up in this map, never resolved;
// - plans with the copy engine (`planSave`), loaded through the server's SSR module runner on the same
//   turn as the stylesheet's builds (`vite.ts`), so one `clearCache()` runs at a time. The page draws its
//   preview with the same function. A token value is checked against its line's value, a swap against its
//   declaration's whole line as it was placed (`written`): either moved is a 409;
// - writes each file's text to a temp file beside it (`*.tmp`, its mode kept, `fsync`ed), reads each
//   target again and compares it byte for byte before renaming the temp onto it, rolls back the files
//   already renamed if one fails, and deletes what temp files are left, whatever happens;
// - records the hash of what it wrote, for the stylesheet's `hotUpdate` to take that `tokens.ts` in
//   place rather than reload (`ownWrites`), then sends every tab of the workbench one "saved" event with
//   the written files' text, the same text the answer carries.
//
// `packages/patterns/src/**` and `packages/loupe/DESIGN.md` are paths this reads at runtime, not imports:
// the workbench imports nothing outside its package. Never built, never shipped, nothing from Loupe.

import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { lstat, open, readdir, readFile, realpath, rename, stat, unlink } from "node:fs/promises";
import type { IncomingMessage, ServerResponse } from "node:http";
import { createServer, type Server } from "node:net";
import { join, sep } from "node:path";
import type { TLSSocket } from "node:tls";
import { fileURLToPath } from "node:url";
import { isRunnableDevEnvironment, type Plugin } from "vite";
import type { planSave, TweakRecord } from "./shell/inspect/copy/index.js";
import { isSavable, SAVABLE } from "./shell/inspect/copy/savable.js";
import { type DesignNamed, type FileText, type FileTexts, SAVE_HEADER, SAVE_PATH, SAVE_TOKEN_META, type SaveAnswer, SAVED_EVENT, type SavedUpdate } from "./shell/hot.js";

/** The port the Save lock binds: off the fixture's 3100 and 3101, the workbenches' 3200 and 3201, and the visual check's 3300, 3310, 3320 and its own lock's 3330. */
export const SAVE_LOCK_PORT = 3331;

/** How long a Save waits for the lock before it answers 423. */
const LOCK_WAIT_MS = 5000;
const LOCK_RETRY_MS = 50;

/** The largest body a Save reads. A frame's records are a few hundred bytes. */
const MAX_BODY = 1024 * 1024;

/**
 * The most a Save reads and drops of a body over `MAX_BODY`, so the client finishes writing and gets
 * its 413; past it, the socket is cut, with no answer. No page sends a body this long.
 */
const MAX_DRAIN = 16 * MAX_BODY;

/** The copy engine, loaded by the SSR module runner: its `./x.js` imports and `doc.tsx`'s JSX need Vite. */
const ENGINE = fileURLToPath(new URL("./shell/inspect/copy/index.ts", import.meta.url));

/** Loupe's DESIGN.md, written by hand: a Save says which of the tokens it wrote its front matter names. */
const DESIGN_MD = "packages/loupe/DESIGN.md";

/** What the server takes from the engine. */
export type Engine = { planSave: typeof planSave };

/** One job of the server's module runner at a time, each once the one before has finished: one `clearCache()` never tears another's import. */
export type Turn = <T>(job: () => Promise<T>) => Promise<T>;

export function turns(): Turn {
  let queue: Promise<unknown> = Promise.resolve();
  return <T>(job: () => Promise<T>) => {
    const next = queue.then(job);
    queue = next.catch(() => undefined);
    return next;
  };
}

/**
 * The hash of each file's text as Save last wrote it (a rollback's too), by its absolute path, until the
 * watcher's change for it comes. The stylesheet's `hotUpdate` takes a `tokens.ts` in place only when its
 * text is one Save wrote; any other edit of it reloads, a hand edit back to the same text included.
 */
export type OwnWrites = {
  record(path: string, text: string | Buffer): void;
  /** Whether Save wrote `path` and its change hasn't come yet: checked before its text is read. */
  has(path: string): boolean;
  /**
   * Whether `text` is what Save wrote to `path`: true once, for the change of `timestamp`, which every
   * environment's `hotUpdate` of that one change shares, and false for any change after it.
   */
  take(path: string, text: string, timestamp: number): boolean;
};

const hashOf = (text: string | Buffer) => createHash("sha256").update(text).digest("hex");
/** A path as Vite's watcher writes it: forward slashes. */
export const slashed = (path: string) => path.split(sep).join("/");

export function ownWrites(): OwnWrites {
  const hashes = new Map<string, string>();
  /** The changes taken, by path: the timestamp of each, and the hash of its text. */
  const taken = new Map<string, { timestamp: number; hash: string }>();
  return {
    record: (path, text) => {
      hashes.set(slashed(path), hashOf(text));
      taken.delete(slashed(path));
    },
    has: (path) => hashes.has(slashed(path)) || taken.has(slashed(path)),
    take: (path, text, timestamp) => {
      const [key, hash] = [slashed(path), hashOf(text)];
      const before = taken.get(key);
      if (before) return before.timestamp === timestamp && before.hash === hash;
      if (hashes.get(key) !== hash) return false;
      hashes.delete(key);
      taken.set(key, { timestamp, hash });
      return true;
    },
  };
}

/** What `swapStylesheet` and `saveTweaks` share in one server: the runner's turn and what Save wrote. */
export type WorkbenchServer = { turn: Turn; written: OwnWrites };

export const workbenchServer = (): WorkbenchServer => ({ turn: turns(), written: ownWrites() });

/** A `src` a rule's files live in: `packages/ui/src`. */
const srcOf = (path: string) => /^packages\/[^/]+\/src(?=\/|$)/.exec(path)?.[0];

/**
 * The files a Save may write, by repo-relative path, each to its absolute path: every file under the
 * rules' `src` folders that `isSavable` takes, a plain file whose real path is the path itself, so no
 * symlink anywhere from the repository's root down to it. Read afresh at each Save, so a `.css` added
 * since the server started is on it.
 */
export async function allowList(repository: string): Promise<Map<string, string>> {
  const root = await realpath(repository);
  const allowed = new Map<string, string>();
  const folders = new Set(SAVABLE.map((rule) => srcOf("file" in rule ? rule.file : rule.folder)).filter((src): src is string => src !== undefined));
  for (const src of folders) {
    const folder = join(root, ...src.split("/"));
    try {
      if ((await realpath(folder)) !== folder) continue;
    } catch {
      continue;
    }
    for (const entry of await readdir(folder, { recursive: true })) {
      const file = `${src}/${slashed(entry)}`;
      if (!isSavable(file)) continue;
      const path = join(folder, entry);
      try {
        if (!(await lstat(path)).isFile() || (await realpath(path)) !== path) continue;
      } catch {
        continue;
      }
      allowed.set(file, path);
    }
  }
  return allowed;
}

// The request.

const TEXT_MAX = 1000;
const RECORDS_MAX = 500;
/** The longest declaration line a swap's `written` may hold: the body's own 1 MiB still bounds it all. */
const LINE_MAX = 20_000;

const isText = (value: unknown): value is string => typeof value === "string" && value.length <= TEXT_MAX;
const isNumber = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);
const isObject = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const keysOnly = (value: Record<string, unknown>, keys: readonly string[]) => Object.keys(value).every((key) => keys.includes(key));

/** The keys every record may have, its kind and where it lands. */
const PLACE_KEYS = ["kind", "target", "theme", "file", "line"] as const;

/** One record as `record.ts` writes it, with nothing else on it. */
function isRecord(value: unknown): value is TweakRecord {
  if (!isObject(value) || !isText(value.target) || !(value.theme === null || value.theme === "light" || value.theme === "dark")) return false;
  if (value.file !== undefined && !isText(value.file)) return false;
  if (value.line !== undefined && !(Number.isInteger(value.line) && (value.line as number) >= 1)) return false;
  switch (value.kind) {
    case "token-value": {
      const scalar = (side: unknown) => isNumber(side) || isText(side);
      const names = value.names === undefined || (isObject(value.names) && keysOnly(value.names, ["from", "to"]) && isText(value.names.from) && isText(value.names.to));
      const field = value.field === undefined || value.field === "size" || value.field === "lineHeight" || value.field === "weight";
      const also = value.alsoMoves === undefined || (Number.isInteger(value.alsoMoves) && (value.alsoMoves as number) >= 0);
      return keysOnly(value, [...PLACE_KEYS, "field", "from", "to", "names", "alsoMoves"]) && scalar(value.from) && scalar(value.to) && names && field && also;
    }
    case "token-swap": {
      // `written` is the declaration's line as placed, the swap's check against the file (the Save map's S5).
      const written = value.written === undefined || (typeof value.written === "string" && value.written.length <= LINE_MAX);
      const also = value.alsoMoves === undefined || (Number.isInteger(value.alsoMoves) && (value.alsoMoves as number) >= 0);
      const stays = value.stays === undefined || value.stays === "themes" || value.stays === "changed";
      return keysOnly(value, [...PLACE_KEYS, "property", "from", "to", "written", "alsoMoves", "stays"]) && isText(value.property) && isText(value.from) && isText(value.to) && written && also && stays;
    }
    case "prop": {
      const scalar = (side: unknown) => isNumber(side) || isText(side) || typeof side === "boolean";
      return keysOnly(value, [...PLACE_KEYS, "from", "to"]) && scalar(value.from) && scalar(value.to);
    }
    default:
      return false;
  }
}

/** The body's records, `{ "records": [...] }`, or null where it isn't that. */
export function recordsOf(body: unknown): TweakRecord[] | null {
  if (!isObject(body) || !keysOnly(body, ["records"]) || !Array.isArray(body.records)) return null;
  const records: unknown[] = body.records;
  return records.length <= RECORDS_MAX && records.every(isRecord) ? (records as TweakRecord[]) : null;
}

/**
 * The request's own origin, as its `Host` says it: a browser sends `Origin` on every POST, its own page's
 * included. `Host` itself is checked before this runs: Vite's host check (its guard against DNS
 * rebinding) is a middleware it adds before any plugin's `configureServer` does.
 */
function sameOrigin(request: IncomingMessage): boolean {
  const { origin, host } = request.headers;
  if (!origin || !host) return false;
  const scheme = (request.socket as TLSSocket).encrypted ? "https" : "http";
  return origin === `${scheme}://${host}`;
}

/** The page's token against the server's, in constant time. */
function tokenMatches(sent: string | string[] | undefined, token: string): boolean {
  if (typeof sent !== "string") return false;
  const [a, b] = [Buffer.from(sent), Buffer.from(token)];
  return a.length === b.length && timingSafeEqual(a, b);
}

const isJson = (type: string | undefined) => (type ?? "").split(";")[0]?.trim().toLowerCase() === "application/json";

const TOO_LARGE = Symbol("too large");

/**
 * The body, or `TOO_LARGE` past `MAX_BODY` bytes, counted as it comes. Past `MAX_BODY` the rest is
 * read and dropped, up to `MAX_DRAIN`, and only its end answers: a 413 sent while the client still
 * writes would close the socket under it, and its next write would get a reset in place of the answer.
 * Past `MAX_DRAIN` the socket is cut, and the 413 goes nowhere.
 */
function readBody(request: IncomingMessage): Promise<Buffer | typeof TOO_LARGE> {
  const declared = Number(request.headers["content-length"] ?? 0);
  if (declared > MAX_DRAIN) {
    request.destroy();
    return Promise.resolve(TOO_LARGE);
  }
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let size = 0;
    let over = declared > MAX_BODY;
    request.on("data", (chunk: Buffer) => {
      size += chunk.length;
      if (over || size > MAX_BODY) {
        over = true;
        chunks.length = 0;
        if (size > MAX_DRAIN) request.destroy();
      } else chunks.push(chunk);
    });
    request.once("end", () => resolve(over ? TOO_LARGE : Buffer.concat(chunks)));
    // A client that leaves while its body is drained was still sent a body too large.
    request.once("error", (error) => (over ? resolve(TOO_LARGE) : reject(error)));
    // After an end or an error this settles nothing; it settles a cut, or a close with neither.
    request.once("close", () => (over ? resolve(TOO_LARGE) : reject(new Error("the request closed before its body ended"))));
  });
}

// The lock.

/** The socket, or undefined while another process, or another Save of this one, has the port. */
function bind(port: number): Promise<Server | undefined> {
  return new Promise((resolve, reject) => {
    const server = createServer((socket) => socket.destroy());
    server.once("error", (error: NodeJS.ErrnoException) => (error.code === "EADDRINUSE" ? resolve(undefined) : reject(error)));
    server.once("listening", () => resolve(server));
    server.listen({ port, host: "127.0.0.1", exclusive: true });
    server.unref();
  });
}

/** The Save lock, or null where it wasn't had within `wait` ms. */
async function takeLock(port: number, wait: number): Promise<Server | null> {
  const until = Date.now() + wait;
  for (;;) {
    const server = await bind(port);
    if (server) return server;
    if (Date.now() >= until) return null;
    await new Promise((done) => setTimeout(done, LOCK_RETRY_MS));
  }
}

// DESIGN.md.

/** DESIGN.md's front matter, each section's keys: `spacing` → `lg`, `md`… Enough YAML for its maps of maps. */
function designKeys(markdown: string): Map<string, Set<string>> {
  const [, yaml = ""] = markdown.split(/^---$/m);
  const sections = new Map<string, Set<string>>();
  let current: Set<string> | undefined;
  for (const line of yaml.split(/\r?\n/)) {
    const top = /^([^\s:][^:]*):/.exec(line);
    if (top) sections.set(top[1] as string, (current = new Set()));
    const key = /^ {2}([^\s:][^:]*):/.exec(line);
    if (key) current?.add(key[1] as string);
  }
  return sections;
}

/** DESIGN.md's scales, by a token's prefix: `space-lg` is `spacing.lg`. */
const DESIGN_SCALES: Record<string, string> = { space: "spacing", radius: "rounded", height: "height", opacity: "opacity", font: "typography" };

/** Where DESIGN.md would name a token: a scale's step, a type role, or a colour, `-dark` for its dark theme. */
function designEntry(token: string, theme: "light" | "dark" | null): string {
  const [prefix = "", ...rest] = token.split("-");
  const scale = DESIGN_SCALES[prefix];
  if (scale && rest.length > 0) return `${scale}.${rest.join("-")}`;
  return `colors.${token}${theme === "dark" ? "-dark" : ""}`;
}

/** The saved tokens DESIGN.md's front matter names: it is written by hand, so it says them no more. */
async function designNamed(repository: string, records: readonly TweakRecord[]): Promise<DesignNamed[]> {
  let markdown: string;
  try {
    markdown = await readFile(join(repository, ...DESIGN_MD.split("/")), "utf8");
  } catch {
    return [];
  }
  const keys = designKeys(markdown);
  const named = new Map<string, DesignNamed>();
  for (const record of records) {
    if (record.kind !== "token-value") continue;
    const entry = designEntry(record.target, record.theme);
    const [section = "", key = ""] = [entry.slice(0, entry.indexOf(".")), entry.slice(entry.indexOf(".") + 1)];
    if (keys.get(section)?.has(key)) named.set(entry, { token: record.target, entry });
  }
  return [...named.values()];
}

// The write.

/** The file operations a Save makes that a test can make fail. */
export type SaveFs = { rename: (from: string, to: string) => Promise<void> };

/** What logs a Save's refusals and failures: Vite's logger. */
export type SaveLog = { info(message: string): void; warn(message: string): void };

/** A file Save wrote, for the "saved" event, with its absolute path. */
export type Written = FileText & { path: string };

export type SaveOptions = {
  /** The token this server minted as it started, which its page has in `<meta name="loupe-save-token">`. */
  token: string;
  /** The repository's root: the allow-list's rules are read from it. */
  repository: string;
  /** The copy engine, on the runner's turn. */
  engine: () => Promise<Engine>;
  written: OwnWrites;
  log: SaveLog;
  /** Once the files are written, before the answer: the "saved" event. */
  saved?: (files: Written[]) => void;
  lockPort?: number;
  lockWaitMs?: number;
  fs?: Partial<SaveFs>;
};

type Answer = { status: number; body: SaveAnswer; headers?: Record<string, string> };

/** The OS's reason for a failure, `EACCES`: never its message, which names the absolute path. */
const reasonOf = (error: unknown) => (error as NodeJS.ErrnoException | undefined)?.code ?? "error";

/** A path a record named, if it is spelled as a repo-relative path: anything else is never said back. */
const plainFile = (file: string | undefined) => (file !== undefined && /^[\w@.-]+(?:\/[\w@.-]+)*$/.test(file) && !file.split("/").some((part) => part === "." || part === "..") ? file : undefined);

/** Writes `text` to a new temp file at `path`, its mode `mode`, and waits for it to reach the disk. */
async function writeTemp(path: string, text: string | Buffer, mode: number): Promise<void> {
  const handle = await open(path, "wx", mode);
  try {
    await handle.chmod(mode);
    await handle.writeFile(text);
    await handle.sync();
  } finally {
    await handle.close();
  }
}

const tempOf = (path: string) => `${path}.${randomBytes(6).toString("hex")}.tmp`;

/** A Save of `records`, under the lock: the answer to give. */
async function save(records: readonly TweakRecord[], options: SaveOptions): Promise<Answer> {
  const allowed = await allowList(options.repository);
  const originals = new Map<string, Buffer>();
  const files: FileTexts = {};
  for (const [file, path] of allowed) {
    const bytes = await readFile(path);
    originals.set(file, bytes);
    files[file] = bytes.toString("utf8");
  }

  const { planSave } = await options.engine();
  const plan = planSave(records, { files });

  // The page sends only what it would save, from the same plan: one this refuses is a disagreement, logged.
  const refused = plan.tweaks.find((tweak) => !tweak.savable);
  if (refused && !refused.savable) {
    options.log.warn(`[workbench] Save refused a tweak the page sent: ${refused.record.kind} ${refused.record.target}, ${refused.reason}`);
    const file = plainFile(refused.record.file);
    return { status: 422, body: { outcome: "not-savable", ...(file ? { file } : {}) } };
  }
  const unplaced = plan.refusals.find((refusal) => refusal.kind === "unplaced");
  if (unplaced) {
    options.log.warn(`[workbench] Save couldn't place a tweak the page sent: ${unplaced.words}`);
    return { status: 422, body: { outcome: "not-savable" } };
  }
  const moved = plan.refusals.flatMap((refusal) => (refusal.kind === "moved" ? [refusal] : []));
  if (moved.length > 0) {
    const named = [...new Set(moved.map((refusal) => refusal.file))];
    return {
      status: 409,
      body: { outcome: "moved", moved: moved.map(({ file, token, now }) => ({ file, token, now })), files: named.map((file) => ({ file, text: files[file] as string })) },
    };
  }
  // The engine writes only the files it was given, the map's: held again here, the last word before the disk.
  const stray = plan.writes.find((write) => !allowed.has(write.file));
  if (stray) {
    options.log.warn(`[workbench] Save planned a file off its allow-list: ${stray.file}`);
    return { status: 422, body: { outcome: "not-savable" } };
  }

  const move = options.fs?.rename ?? rename;
  const pathOf = (file: string) => allowed.get(file) as string;
  const temps = new Map<string, string>();
  const done: string[] = [];

  /** Puts back what Save had renamed, newest first: the files it couldn't, still holding Save's text. */
  const rollback = async (): Promise<string[]> => {
    const stuck: string[] = [];
    for (const file of [...done].reverse()) {
      const path = pathOf(file);
      const temp = tempOf(path);
      const original = originals.get(file) as Buffer;
      try {
        await writeTemp(temp, original, (await stat(path)).mode & 0o7777);
        options.written.record(path, original);
        await move(temp, path);
      } catch (error) {
        options.log.warn(`[workbench] Save couldn't put ${file} back (${reasonOf(error)}): it holds the saved text`);
        await unlink(temp).catch(() => undefined);
        stuck.unshift(file);
      }
    }
    return stuck;
  };
  const textOf = (file: string) => plan.writes.find((write) => write.file === file)?.text as string;
  /** A failure on `file` after the renames before it: put back, or what's left written. */
  const failed = async (file: string, reason: string, now?: Buffer): Promise<Answer> => {
    const stuck = await rollback();
    if (stuck.length > 0) return { status: 500, body: { outcome: "partial", written: stuck.map((left) => ({ file: left, text: textOf(left) })), unwritten: file, reason } };
    if (now) return { status: 409, body: { outcome: "moved", moved: [{ file }], files: [{ file, text: now.toString("utf8") }] } };
    return { status: 500, body: { outcome: "unwritten", file, reason } };
  };

  try {
    for (const write of plan.writes) {
      const path = pathOf(write.file);
      const temp = tempOf(path);
      try {
        await writeTemp(temp, write.text, (await stat(path)).mode & 0o7777);
        temps.set(write.file, temp);
      } catch (error) {
        await unlink(temp).catch(() => undefined);
        return { status: 500, body: { outcome: "unwritten", file: write.file, reason: reasonOf(error) } };
      }
    }
    for (const write of plan.writes) {
      const path = pathOf(write.file);
      // Changed since it was read (an editor's save): nothing more is written, and what was is put back.
      const now = await readFile(path);
      if (!now.equals(originals.get(write.file) as Buffer)) return await failed(write.file, "moved", now);
      options.written.record(path, write.text);
      try {
        await move(temps.get(write.file) as string, path);
      } catch (error) {
        options.log.warn(`[workbench] Save couldn't write ${write.file} (${reasonOf(error)}): rolling back`);
        return await failed(write.file, reasonOf(error));
      }
      temps.delete(write.file);
      done.push(write.file);
    }
  } finally {
    for (const temp of temps.values()) await unlink(temp).catch(() => undefined);
  }

  options.saved?.(plan.writes.map((write) => ({ file: write.file, path: pathOf(write.file), text: write.text })));
  const lines = (file: string, text: string) => {
    const before = (files[file] as string).split("\n");
    return text.split("\n").filter((line, at) => line !== before[at]).length;
  };
  const saved = plan.tweaks.map((tweak) => tweak.record);
  if (plan.writes.length > 0) options.log.info(`[workbench] saved ${plan.writes.map((write) => write.file).join(", ")}`);
  return {
    status: 200,
    body: {
      outcome: "saved",
      files: plan.writes.map((write) => ({ file: write.file, text: write.text, lines: lines(write.file, write.text) })),
      designMd: await designNamed(options.repository, saved),
    },
  };
}

function send(response: ServerResponse, { status, body, headers }: Answer): void {
  response.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...headers });
  response.end(JSON.stringify(body));
}

/** The answer to a request for `SAVE_PATH`. */
async function answer(request: IncomingMessage, options: SaveOptions): Promise<Answer> {
  if (request.method !== "POST") return { status: 405, body: { outcome: "method-not-allowed" }, headers: { Allow: "POST" } };
  if (!sameOrigin(request) || !tokenMatches(request.headers[SAVE_HEADER], options.token)) return { status: 403, body: { outcome: "forbidden" } };
  if (!isJson(request.headers["content-type"])) return { status: 415, body: { outcome: "unsupported-media-type" } };
  const body = await readBody(request);
  if (body === TOO_LARGE) return { status: 413, body: { outcome: "too-large" }, headers: { Connection: "close" } };
  let parsed: unknown;
  try {
    parsed = JSON.parse(body.toString("utf8"));
  } catch {
    return { status: 400, body: { outcome: "invalid" } };
  }
  const records = recordsOf(parsed);
  if (!records) return { status: 400, body: { outcome: "invalid" } };

  const lock = await takeLock(options.lockPort ?? SAVE_LOCK_PORT, options.lockWaitMs ?? LOCK_WAIT_MS);
  if (!lock) return { status: 423, body: { outcome: "busy" } };
  try {
    return await save(records, options);
  } catch (error) {
    options.log.warn(`[workbench] Save failed before it wrote anything: ${String(error)}`);
    return { status: 500, body: { outcome: "unwritten", reason: reasonOf(error) } };
  } finally {
    await new Promise((done) => lock.close(done));
  }
}

/** The endpoint, as a middleware: `POST /__loupe/save`, and anything else passed on. */
export function saveMiddleware(options: SaveOptions): (request: IncomingMessage, response: ServerResponse, next: () => void) => void {
  return (request, response, next) => {
    if ((request.url ?? "").split("?")[0] !== SAVE_PATH) return next();
    answer(request, options).then(
      (made) => send(response, made),
      (error: unknown) => {
        options.log.warn(`[workbench] Save failed: ${String(error)}`);
        send(response, { status: 500, body: { outcome: "unwritten", reason: reasonOf(error) } });
      },
    );
  };
}

/**
 * Save, in a workbench's dev server: the endpoint, its token in the page's `<meta>`, and the "saved"
 * event. A server without a runnable SSR environment has no Save, and its page no token.
 */
export function saveTweaks(shared: WorkbenchServer, repository: string): Plugin {
  let token: string | null = null;
  return {
    name: "loupe:workbench-save",
    apply: "serve",
    configureServer(server) {
      const ssr = server.environments.ssr;
      if (!isRunnableDevEnvironment(ssr)) return;
      // Minted as the server starts: a restart (a config edit) makes an open page's token stale, a 403.
      token = randomBytes(32).toString("hex");
      const engine = () =>
        shared.turn(async () => {
          ssr.runner.clearCache();
          return (await ssr.runner.import(ENGINE)) as Engine;
        });
      const saved = (files: Written[]) => {
        const client = server.environments.client;
        // Served fresh from now on, so the store's `?t=` import of a `tokens.ts` is the new text even before the watcher has seen the write.
        for (const { path } of files) for (const module of client.moduleGraph.getModulesByFile(slashed(path)) ?? []) client.moduleGraph.invalidateModule(module);
        const data: SavedUpdate = { files: Object.fromEntries(files.map(({ file, text }) => [file, text])) };
        client.hot.send({ type: "custom", event: SAVED_EVENT, data });
      };
      server.middlewares.use(saveMiddleware({ token, repository, engine, written: shared.written, log: server.config.logger, saved }));
    },
    transformIndexHtml() {
      return token ? [{ tag: "meta", attrs: { name: SAVE_TOKEN_META, content: token }, injectTo: "head" }] : undefined;
    },
  };
}
