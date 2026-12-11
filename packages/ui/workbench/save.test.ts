// Save's endpoint (`save.ts`), against a temp copy of the files it writes: the guard refuses a foreign or
// missing `Origin`, a stale token, a GET, a body that isn't JSON or is too large, and a record off the
// allow-list; a moved token answers 409 with the file's text; the lock held elsewhere answers 423 once
// its 5 s are up; a rename that fails is rolled back. And, through a real Vite server: the engine loads
// in its SSR runner, the page gets its token, and the stylesheet's `hotUpdate` takes a `tokens.ts` in
// place only while its text is one Save wrote.
//
// `packages/patterns/src` and `packages/loupe/DESIGN.md` are read off the disk below, not imported: the
// workbench imports nothing outside its package.

import { execFileSync } from "node:child_process";
import { chmodSync, cpSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, statSync, symlinkSync, unlinkSync, writeFileSync } from "node:fs";
import { type ClientRequest, request as httpRequest, createServer as httpServer, type IncomingMessage, type Server as HttpServer } from "node:http";
import { createServer as netServer, type Server } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";
import { createServer, type ViteDevServer } from "vite";
import { SPACE } from "../src/tokens.js";
import { allowList, type Engine, ownWrites, recordsOf, saveMiddleware, type SaveOptions, saveTweaks, workbenchServer, type Written } from "./save.js";
import { SAVE_HEADER, SAVE_PATH, SAVE_TOKEN_META, type SaveAnswer, STYLESHEET_EVENT } from "./shell/hot.js";
import type { TweakRecord } from "./shell/inspect/copy/index.js";
import { swapStylesheet } from "./vite.js";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = execFileSync("git", ["rev-parse", "--show-toplevel"], { cwd: HERE, encoding: "utf8" }).trim();

const UI_TOKENS = "packages/ui/src/tokens.ts";
const PATTERNS_TOKENS = "packages/patterns/src/tokens.ts";
const BUTTON_CSS = "packages/ui/src/button/button.css";

const scratch: string[] = [];
afterAll(() => scratch.forEach((dir) => rmSync(dir, { recursive: true, force: true })));

/** A temp directory, by its real path: Vite and `realpath` name files so. */
function temp(): string {
  const dir = realpathSync(mkdtempSync(path.join(tmpdir(), "loupe-save-")));
  scratch.push(dir);
  return dir;
}

/** A copy of the files Save reads, laid out as the repository: both `tokens.ts`, both `src`'s `.css`, DESIGN.md, and a `frame.css` off the allow-list. */
function repository(): string {
  const dir = temp();
  const copy = (file: string) => {
    mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
    cpSync(path.join(ROOT, file), path.join(dir, file));
  };
  for (const folder of ["packages/ui/src", "packages/patterns/src"]) {
    for (const native of readdirSync(path.join(ROOT, folder), { recursive: true, encoding: "utf8" })) {
      const file = `${folder}/${native.split(path.sep).join("/")}`;
      if (/(?:^|\/)(?:tokens\.ts|[^/]+\.css)$/.test(file)) copy(file);
    }
  }
  copy("packages/loupe/DESIGN.md");
  copy("packages/ui/workbench/frame.css");
  return dir;
}

const read = (repo: string, file: string) => readFileSync(path.join(repo, file), "utf8");
/** Every `.tmp` left anywhere under `dir`. */
const temps = (dir: string) => readdirSync(dir, { recursive: true, encoding: "utf8" }).filter((file) => file.endsWith(".tmp"));

const space = (from: number, to: number): TweakRecord => ({ kind: "token-value", target: "space-lg", theme: null, from, to });

/** Button's corners swapped to `radius-full` on `button.css`'s md rule, placed alike on both boards, its line as `repo` holds it. */
function corners(repo: string, more: Partial<TweakRecord> = {}): TweakRecord {
  const lines = read(repo, BUTTON_CSS).split("\n");
  const at = lines.findIndex((line) => line.startsWith('[data-button][data-size="md"]'));
  return { kind: "token-swap", target: "Button", theme: null, property: "border-radius", from: "var(--radius-md)", to: "var(--radius-full)", file: BUTTON_CSS, line: at + 1, written: lines[at], alsoMoves: 4, ...more } as TweakRecord;
}
/** The Toolbar's page ink, as its `tokens.ts` writes it. */
const pageInk = (repo: string) => /^ {2}ink: "([^"]+)",$/m.exec(read(repo, PATTERNS_TOKENS))?.[1] as string;
const ink = (repo: string, to: string): TweakRecord => ({ kind: "token-value", target: "page-ink", theme: null, from: pageInk(repo), to });

/** A port nothing listens on now. */
function freePort(): Promise<number> {
  return new Promise((resolve) => {
    const server = netServer();
    server.listen(0, "127.0.0.1", () => {
      const { port } = server.address() as { port: number };
      server.close(() => resolve(port));
    });
  });
}

const TOKEN = "a".repeat(64);
const engine = (): Promise<Engine> => import("./shell/inspect/copy/index.js");

type Served = { url: string; port: number; saved: Written[][]; logged: string[]; close(): Promise<void> };

/** The endpoint, served alone on a port of its own, over the repository `repo`. */
async function serve(repo: string, options: Partial<SaveOptions> = {}): Promise<Served> {
  const saved: Written[][] = [];
  const logged: string[] = [];
  const middleware = saveMiddleware({
    token: TOKEN,
    repository: repo,
    engine,
    written: ownWrites(),
    log: { info: (line) => logged.push(line), warn: (line) => logged.push(line) },
    saved: (files) => saved.push(files),
    lockPort: await freePort(),
    ...options,
  });
  const server: HttpServer = httpServer((request, response) =>
    middleware(request, response, () => {
      response.statusCode = 404;
      response.end();
    }),
  );
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address() as { port: number };
  return { url: `http://127.0.0.1:${port}`, port, saved, logged, close: () => new Promise((resolve) => server.close(() => resolve())) };
}

type Reply = { status: number; headers: Record<string, string | string[] | undefined>; answer: SaveAnswer; raw: string };

/** A POST as the page sends it, to write by hand: its own origin, the token, JSON, and `headers` besides. */
function post(served: Pick<Served, "port" | "url">, headers: Record<string, string>, answered: (incoming: IncomingMessage) => void): ClientRequest {
  const all = { origin: served.url, "content-type": "application/json", [SAVE_HEADER]: TOKEN, ...headers };
  return httpRequest({ host: "127.0.0.1", port: served.port, path: SAVE_PATH, method: "POST", headers: all }, answered);
}

/** A request as a browser would send it, by default: its own origin, the token, JSON. */
function send(served: Pick<Served, "port" | "url">, body: unknown, more: { method?: string; headers?: Record<string, string | undefined>; raw?: string | Buffer } = {}): Promise<Reply> {
  const headers: Record<string, string> = {};
  const given = { origin: served.url, "content-type": "application/json", [SAVE_HEADER]: TOKEN, ...more.headers };
  for (const [name, value] of Object.entries(given)) if (value !== undefined) headers[name] = value;
  const payload = more.raw ?? (body === undefined ? "" : JSON.stringify(body));
  return new Promise((resolve, reject) => {
    const outgoing = httpRequest({ host: "127.0.0.1", port: served.port, path: SAVE_PATH, method: more.method ?? "POST", headers }, (incoming) => {
      let raw = "";
      incoming.setEncoding("utf8");
      incoming.on("data", (chunk: string) => (raw += chunk));
      incoming.on("end", () => resolve({ status: incoming.statusCode ?? 0, headers: incoming.headers, answer: (raw ? JSON.parse(raw) : {}) as SaveAnswer, raw }));
    });
    outgoing.on("error", reject);
    if (more.method !== "GET") outgoing.end(payload);
    else outgoing.end();
  });
}

describe("Save's endpoint", () => {
  let repo: string;
  let served: Served;
  beforeEach(async () => {
    repo = repository();
    served = await serve(repo);
  });
  afterEach(() => served.close());

  it("refuses a colour whose value isn't a form tokens.ts writes, and leaves the file", async () => {
    const before = read(repo, UI_TOKENS);
    const to = "(process.getBuiltinModule('child_process').execSync('id'), grey[20])";
    for (const value of [to, to.replace(", ", ",\u2028")]) {
      const reply = await send(served, { records: [{ kind: "token-value", target: "well", theme: "dark", from: "grey[20]", to: value }] });
      expect(reply.status).toBe(422);
      expect(reply.answer).toEqual({ outcome: "not-savable" });
      expect(read(repo, UI_TOKENS)).toBe(before);
    }
  });

  it("writes a swatch into its theme's block", async () => {
    const before = read(repo, UI_TOKENS);
    const reply = await send(served, { records: [{ kind: "token-value", target: "well", theme: "dark", from: "grey[20]", to: "grey[24]" }] });
    expect(reply.status).toBe(200);
    expect(read(repo, UI_TOKENS)).toBe(before.replace("    well: grey[20],", "    well: grey[24],"));
  });

  it("writes a token into its file, says what it wrote and which DESIGN.md names, and never an absolute path", async () => {
    const before = read(repo, UI_TOKENS);
    const reply = await send(served, { records: [space(SPACE.lg, SPACE.lg + 2)] });
    expect(reply.status).toBe(200);
    expect(reply.headers["cache-control"]).toBe("no-store");
    const text = read(repo, UI_TOKENS);
    expect(text).toBe(before.replace(/^( {2}lg: )10,$/m, "$112,"));
    expect(reply.answer).toEqual({ outcome: "saved", files: [{ file: UI_TOKENS, text, lines: 1 }], designMd: [{ token: "space-lg", entry: "spacing.lg" }] });
    expect(served.saved).toEqual([[{ file: UI_TOKENS, path: path.join(repo, UI_TOKENS), text }]]);
    expect(reply.raw).not.toContain(repo);
    expect(temps(repo)).toEqual([]);
  });

  it("writes two files all at once, a colour of the Toolbar's among them, each file's mode kept", async () => {
    chmodSync(path.join(repo, UI_TOKENS), 0o640);
    chmodSync(path.join(repo, PATTERNS_TOKENS), 0o604);
    const reply = await send(served, { records: [space(SPACE.lg, 11), ink(repo, "#000000")] });
    expect(reply.status).toBe(200);
    expect(statSync(path.join(repo, UI_TOKENS)).mode & 0o777).toBe(0o640);
    expect(statSync(path.join(repo, PATTERNS_TOKENS)).mode & 0o777).toBe(0o604);
    expect(reply.answer.outcome === "saved" && reply.answer.files.map((file) => file.file)).toEqual([UI_TOKENS, PATTERNS_TOKENS]);
    expect(pageInk(repo)).toBe("#000000");
    expect(reply.answer.outcome === "saved" && reply.answer.designMd).toEqual([
      { token: "space-lg", entry: "spacing.lg" },
      { token: "page-ink", entry: "colors.page-ink" },
    ]);
  });

  it("refuses a foreign Origin with a valid token, and a missing one", async () => {
    const before = read(repo, UI_TOKENS);
    for (const origin of ["http://localhost:5000", "null", undefined]) {
      const reply = await send(served, { records: [space(SPACE.lg, 12)] }, { headers: { origin } });
      expect(reply.status).toBe(403);
      expect(reply.answer).toEqual({ outcome: "forbidden" });
    }
    expect(read(repo, UI_TOKENS)).toBe(before);
  });

  it("refuses a stale token, and none", async () => {
    for (const token of ["b".repeat(64), "short", undefined]) {
      const reply = await send(served, { records: [space(SPACE.lg, 12)] }, { headers: { [SAVE_HEADER]: token } });
      expect(reply.status).toBe(403);
    }
  });

  it("takes a POST alone, of JSON alone", async () => {
    const get = await send(served, undefined, { method: "GET" });
    expect(get.status).toBe(405);
    expect(get.headers.allow).toBe("POST");
    const plain = await send(served, { records: [space(SPACE.lg, 12)] }, { headers: { "content-type": "text/plain" } });
    expect(plain.status).toBe(415);
    expect(plain.answer).toEqual({ outcome: "unsupported-media-type" });
  });

  it("refuses a body over 1 MiB, its length said or not, and one the schema doesn't take", async () => {
    const big = await send(served, undefined, { raw: Buffer.alloc(1024 * 1024 + 1, 32) });
    expect(big.status).toBe(413);
    // Sent in chunks, with no Content-Length: counted as it comes.
    const chunked = await new Promise<number>((resolve, reject) => {
      const outgoing = post(served, {}, (incoming) => {
        incoming.resume();
        resolve(incoming.statusCode ?? 0);
      });
      outgoing.on("error", reject);
      for (let chunk = 0; chunk < 17; chunk++) outgoing.write(Buffer.alloc(64 * 1024, 32));
      outgoing.end();
    });
    expect(chunked).toBe(413);
    for (const body of [{ records: [{ ...space(10, 12), extra: 1 }] }, { records: [{ kind: "token-delete", target: "space-lg", theme: null }] }, { records: "all" }, [space(10, 12)]]) {
      expect((await send(served, body)).status).toBe(400);
    }
    expect((await send(served, undefined, { raw: "{ not json" })).status).toBe(400);
  });

  it("reads a body over 1 MiB to its end before it answers, and cuts one past 16 MiB unanswered", async () => {
    // The whole body, Content-Length said and written slowly: the 413 waits for its last byte.
    const slow = await new Promise<{ status: number; written: boolean }>((resolve, reject) => {
      let written = false;
      const outgoing = post(served, { "content-length": String(2 * 1024 * 1024) }, (incoming) => {
        incoming.resume();
        resolve({ status: incoming.statusCode ?? 0, written });
      });
      outgoing.on("error", reject);
      outgoing.write(Buffer.alloc(1024 * 1024 + 1, 32));
      setTimeout(() => {
        written = true;
        outgoing.end(Buffer.alloc(1024 * 1024 - 1, 32));
      }, 100);
    });
    expect(slow).toEqual({ status: 413, written: true });
    // Past the drain, said or counted, the socket is cut and nothing answers.
    const cut = (headers: Record<string, string>, chunks: number) =>
      new Promise<string>((resolve) => {
        const outgoing = post(served, headers, (incoming) => resolve(`answered ${incoming.statusCode}`));
        outgoing.on("error", () => resolve("cut"));
        for (let chunk = 0; chunk < chunks; chunk++) outgoing.write(Buffer.alloc(1024 * 1024, 32));
        outgoing.end();
      });
    expect(await cut({ "content-length": String(16 * 1024 * 1024 + 1) }, 1)).toBe("cut");
    expect(await cut({}, 17)).toBe("cut");
  });

  it("refuses a file off the allow-list, a `..` in a file, and says back only a plain repo-relative name", async () => {
    const frame: TweakRecord = { kind: "token-swap", target: "Frame", theme: null, property: "padding", from: "var(--space-lg)", to: "var(--space-xl)", file: "packages/ui/workbench/frame.css", line: 1 };
    const off = await send(served, { records: [frame] });
    expect(off.status).toBe(422);
    expect(off.answer).toEqual({ outcome: "not-savable", file: "packages/ui/workbench/frame.css" });
    const escape = await send(served, { records: [{ ...frame, file: "packages/ui/src/../../../etc/passwd.css" }] });
    expect(escape.status).toBe(422);
    expect(escape.answer).toEqual({ outcome: "not-savable" });
    expect(served.logged.some((line) => line.includes("refused a tweak the page sent"))).toBe(true);
    expect(read(repo, "packages/ui/workbench/frame.css")).toBe(readFileSync(path.join(ROOT, "packages/ui/workbench/frame.css"), "utf8"));
  });

  it("writes no file off the allow-list, whatever the engine plans", async () => {
    await served.close();
    const frame = "packages/ui/workbench/frame.css";
    const before = read(repo, frame);
    // An engine that plans a write the map doesn't hold: the server's own check is the last word.
    const rogue = async (): Promise<Engine> => ({
      planSave: (records) => ({ tweaks: records.map((record) => ({ record, savable: true as const })), writes: [{ file: frame, edits: new Map([[1, "x"]]), text: "x\n" }], refusals: [] }),
    });
    served = await serve(repo, { engine: rogue });
    const reply = await send(served, { records: [space(SPACE.lg, 12)] });
    expect(reply.status).toBe(422);
    expect(reply.answer).toEqual({ outcome: "not-savable" });
    expect(read(repo, frame)).toBe(before);
    expect(served.logged.some((line) => line.includes("off its allow-list"))).toBe(true);
  });

  it("never follows a symlink in a src: a linked `tokens.ts` is off the map, and its token isn't placed", async () => {
    const outside = path.join(temp(), "tokens.ts");
    writeFileSync(outside, read(repo, PATTERNS_TOKENS));
    unlinkSync(path.join(repo, PATTERNS_TOKENS));
    symlinkSync(outside, path.join(repo, PATTERNS_TOKENS));
    const reply = await send(served, { records: [ink(repo, "#000000")] });
    expect(reply.status).toBe(422);
    expect(readFileSync(outside, "utf8")).toBe(read(repo, PATTERNS_TOKENS));
    expect(pageInk(repo)).not.toBe("#000000");
  });

  it("writes a placed swap into its part's `.css`, beside a token value, all at once", async () => {
    const record = corners(repo);
    const before = read(repo, BUTTON_CSS);
    const reply = await send(served, { records: [space(SPACE.lg, 12), record] });
    expect(reply.status).toBe(200);
    const text = read(repo, BUTTON_CSS);
    expect(text).toBe(before.replace(record.kind === "token-swap" ? (record.written as string) : "", (line) => line.replace("border-radius: var(--radius-md)", "border-radius: var(--radius-full)")));
    expect(reply.answer.outcome === "saved" && reply.answer.files.map(({ file, lines }) => [file, lines])).toEqual([
      [UI_TOKENS, 1],
      [BUTTON_CSS, 1],
    ]);
    // DESIGN.md names tokens, never a swap.
    expect(reply.answer.outcome === "saved" && reply.answer.designMd).toEqual([{ token: "space-lg", entry: "spacing.lg" }]);
  });

  it("answers a swap whose line isn't as it was placed 409, naming its part's property, with the file's text, writing nothing", async () => {
    const record = corners(repo);
    // A line above it: the record's line now holds another rule.
    writeFileSync(path.join(repo, BUTTON_CSS), `/* moved */\n${read(repo, BUTTON_CSS)}`);
    const before = read(repo, BUTTON_CSS);
    const tokens = read(repo, UI_TOKENS);
    const reply = await send(served, { records: [space(SPACE.lg, 12), record] });
    expect(reply.status).toBe(409);
    expect(reply.answer).toEqual({ outcome: "moved", moved: [{ file: BUTTON_CSS, token: "Button's border-radius" }], files: [{ file: BUTTON_CSS, text: before }] });
    expect(read(repo, BUTTON_CSS)).toBe(before);
    expect(read(repo, UI_TOKENS)).toBe(tokens);
  });

  it("refuses a swap the page tags copy only: no line as placed, its themes' rules apart, or its rule changed", async () => {
    const before = read(repo, BUTTON_CSS);
    for (const more of [{ written: undefined }, { stays: "themes" }, { stays: "changed" }] as Partial<TweakRecord>[]) {
      const reply = await send(served, { records: [corners(repo, more)] });
      expect(reply.status).toBe(422);
      expect(reply.answer).toEqual({ outcome: "not-savable", file: BUTTON_CSS });
    }
    expect(read(repo, BUTTON_CSS)).toBe(before);
  });

  it("answers a moved token 409, with its value now and the file's text on disk, writing nothing", async () => {
    const before = read(repo, UI_TOKENS);
    const reply = await send(served, { records: [space(SPACE.lg - 1, 12)] });
    expect(reply.status).toBe(409);
    expect(reply.answer).toEqual({ outcome: "moved", moved: [{ file: UI_TOKENS, token: "space-lg", now: String(SPACE.lg) }], files: [{ file: UI_TOKENS, text: before }] });
    expect(read(repo, UI_TOKENS)).toBe(before);
  });

  it("answers 409 for a file changed while it writes, and puts back what it had written", async () => {
    await served.close();
    const ui = read(repo, UI_TOKENS);
    const edited = `${read(repo, PATTERNS_TOKENS)}// an editor's save\n`;
    // As the first file is renamed into place, an editor saves the second.
    served = await serve(repo, {
      fs: {
        rename: async (from, to) => {
          const { rename } = await import("node:fs/promises");
          await rename(from, to);
          if (to.endsWith(UI_TOKENS) && readFileSync(to, "utf8") !== ui) writeFileSync(path.join(repo, PATTERNS_TOKENS), edited);
        },
      },
    });
    const reply = await send(served, { records: [space(SPACE.lg, 12), ink(repo, "#000000")] });
    expect(reply.status).toBe(409);
    expect(reply.answer).toEqual({ outcome: "moved", moved: [{ file: PATTERNS_TOKENS }], files: [{ file: PATTERNS_TOKENS, text: edited }] });
    expect(read(repo, UI_TOKENS)).toBe(ui);
    expect(temps(repo)).toEqual([]);
  });

  it("rolls back a failed rename: nothing written, the file and the OS's reason said, no temp left", async () => {
    await served.close();
    const before = { ui: read(repo, UI_TOKENS), patterns: read(repo, PATTERNS_TOKENS) };
    const { rename } = await import("node:fs/promises");
    served = await serve(repo, {
      fs: {
        rename: async (from, to) => {
          if (to.endsWith(PATTERNS_TOKENS)) throw Object.assign(new Error(`EACCES: permission denied, rename '${from}' -> '${to}'`), { code: "EACCES" });
          await rename(from, to);
        },
      },
    });
    const reply = await send(served, { records: [space(SPACE.lg, 12), ink(repo, "#000000")] });
    expect(reply.status).toBe(500);
    expect(reply.answer).toEqual({ outcome: "unwritten", file: PATTERNS_TOKENS, reason: "EACCES" });
    expect(reply.raw).not.toContain(repo);
    expect(read(repo, UI_TOKENS)).toBe(before.ui);
    expect(read(repo, PATTERNS_TOKENS)).toBe(before.patterns);
    expect(temps(repo)).toEqual([]);
    expect(served.saved).toEqual([]);
  });

  it("says what a rollback that fails left written", async () => {
    await served.close();
    const { rename } = await import("node:fs/promises");
    let renamed = 0;
    served = await serve(repo, {
      fs: {
        rename: async (from, to) => {
          // The first rename lands, every one after it fails: the second file's, and the first's way back.
          if (renamed++ > 0) throw Object.assign(new Error("EIO"), { code: "EIO" });
          await rename(from, to);
        },
      },
    });
    const reply = await send(served, { records: [space(SPACE.lg, 12), ink(repo, "#000000")] });
    expect(reply.status).toBe(500);
    expect(reply.answer).toEqual({ outcome: "partial", written: [{ file: UI_TOKENS, text: read(repo, UI_TOKENS) }], unwritten: PATTERNS_TOKENS, reason: "EIO" });
    expect(temps(repo)).toEqual([]);
  });

  it("answers 423 once the lock, held elsewhere, isn't had within 5 s", async () => {
    await served.close();
    const port = await freePort();
    const holder: Server = netServer();
    await new Promise<void>((resolve) => holder.listen({ port, host: "127.0.0.1", exclusive: true }, resolve));
    try {
      served = await serve(repo, { lockPort: port });
      const before = read(repo, UI_TOKENS);
      const started = Date.now();
      const reply = await send(served, { records: [space(SPACE.lg, 12)] });
      expect(reply.status).toBe(423);
      expect(reply.answer).toEqual({ outcome: "busy" });
      expect(Date.now() - started).toBeGreaterThanOrEqual(5000);
      expect(read(repo, UI_TOKENS)).toBe(before);
    } finally {
      await new Promise((resolve) => holder.close(resolve));
    }
  });

  it("passes on every other request", async () => {
    const reply = await new Promise<number>((resolve) => httpRequest({ host: "127.0.0.1", port: served.port, path: "/__loupe/saved" }, (incoming) => resolve(incoming.statusCode ?? 0)).end());
    expect(reply).toBe(404);
  });
});

describe("the allow-list", () => {
  it("maps both tokens.ts and every .css of the two src, and nothing else", async () => {
    const repo = repository();
    const allowed = await allowList(repo);
    expect(allowed.get(UI_TOKENS)).toBe(path.join(repo, UI_TOKENS));
    expect(allowed.has(PATTERNS_TOKENS)).toBe(true);
    expect(allowed.has(BUTTON_CSS)).toBe(true);
    expect(allowed.has("packages/ui/workbench/frame.css")).toBe(false);
    expect([...allowed.keys()].every((file) => file === UI_TOKENS || file === PATTERNS_TOKENS || /^packages\/(?:ui|patterns)\/src\/.+\.css$/.test(file))).toBe(true);
  });

  it("leaves out a symlinked file, a file under a symlinked folder, and a src that is a link", async () => {
    const repo = repository();
    const elsewhere = temp();
    writeFileSync(path.join(elsewhere, "far.css"), "a {}\n");
    symlinkSync(path.join(elsewhere, "far.css"), path.join(repo, "packages/ui/src/link.css"));
    symlinkSync(elsewhere, path.join(repo, "packages/ui/src/linked"));
    const allowed = await allowList(repo);
    expect(allowed.has("packages/ui/src/link.css")).toBe(false);
    expect(allowed.has("packages/ui/src/linked/far.css")).toBe(false);

    const src = path.join(repo, "packages/patterns/src");
    const moved = path.join(elsewhere, "src");
    cpSync(src, moved, { recursive: true });
    rmSync(src, { recursive: true });
    symlinkSync(moved, src);
    expect([...(await allowList(repo)).keys()].filter((file) => file.startsWith("packages/patterns/"))).toEqual([]);
  });
});

describe("what Save wrote", () => {
  it("is taken once, by every environment's update of that one change, and never by a later one", () => {
    const written = ownWrites();
    written.record("/repo/packages/ui/src/tokens.ts", "a");
    expect(written.has("/repo/packages/ui/src/tokens.ts")).toBe(true);
    expect(written.take("/repo/packages/ui/src/tokens.ts", "b", 1)).toBe(false);
    expect(written.take("/repo/packages/ui/src/tokens.ts", "a", 2)).toBe(true);
    expect(written.take("/repo/packages/ui/src/tokens.ts", "a", 2)).toBe(true);
    expect(written.take("/repo/packages/ui/src/tokens.ts", "b", 2)).toBe(false);
    expect(written.take("/repo/packages/ui/src/tokens.ts", "a", 3)).toBe(false);
    written.record("/repo/packages/ui/src/tokens.ts", "c");
    expect(written.take("/repo/packages/ui/src/tokens.ts", "c", 4)).toBe(true);
  });
});

describe("the request's records", () => {
  it("takes each kind as `record.ts` writes it", () => {
    const records: TweakRecord[] = [
      { kind: "token-value", target: "font-body", theme: null, field: "size", from: 13, to: 14, alsoMoves: 4 },
      { kind: "token-value", target: "well", theme: "dark", from: "grey[20]", to: "grey[24]", names: { from: "a", to: "b" }, file: UI_TOKENS, line: 12 },
      { kind: "token-swap", target: "Footer", theme: null, property: "border-radius", from: "var(--radius-2xl)", to: "var(--radius-xl)", file: "packages/patterns/src/footer/footer.css", line: 3 },
      { kind: "token-swap", target: "Footer", theme: null, property: "gap", from: "8px", to: "var(--space-md)", file: "packages/patterns/src/footer/footer.css", line: 4, written: "  gap: 8px;", alsoMoves: 2, stays: "themes" },
      { kind: "prop", target: "disabled", theme: null, from: false, to: true },
    ];
    expect(recordsOf({ records })).toEqual(records);
  });

  it("refuses anything else", () => {
    for (const body of [
      null,
      { records: [space(1, 2)], more: 1 },
      { records: [{ ...space(1, 2), theme: "dim" }] },
      { records: [{ ...space(1, 2), line: 0 }] },
      { records: [{ ...space(1, 2), from: Number.NaN }] },
      { records: [{ ...space(1, 2), target: "x".repeat(1001) }] },
      { records: [{ kind: "token-swap", target: "a", theme: null, property: "gap", from: "1px", to: "2px", written: 3 }] },
      { records: [{ kind: "token-swap", target: "a", theme: null, property: "gap", from: "1px", to: "2px", stays: "maybe" }] },
      { records: [{ kind: "token-swap", target: "a", theme: null, property: "gap", from: "1px", to: "2px", alsoMoves: -1 }] },
      { records: Array.from({ length: 501 }, () => space(1, 2)) },
      JSON.parse('{"records":[{"kind":"prop","target":"a","theme":null,"from":1,"to":2,"__proto__":{}}]}'),
    ]) {
      expect(recordsOf(body)).toBeNull();
    }
  });
});

describe("Save in a real Vite server", () => {
  let server: ViteDevServer;
  let repo: string;
  let root: string;
  const shared = workbenchServer();
  const sent: { event: string; data: unknown }[] = [];
  let swap: ReturnType<typeof swapStylesheet>;

  beforeEach(async () => {
    repo = repository();
    // A workbench whose stylesheet is made of one `.css` and one of the system's tokens.
    root = path.join(repo, "packages/ui/workbench");
    writeFileSync(path.join(root, "index.html"), "<!doctype html><html><head></head><body></body></html>");
    writeFileSync(
      path.join(root, "stylesheet.ts"),
      'import { SPACE } from "../src/tokens.ts";\nimport button from "../src/button/button.css?raw";\nexport const WORKBENCH_STYLESHEET = `${button}\\n:root { --space-lg: ${SPACE.lg}px; }`;\n',
    );
    swap = swapStylesheet(path.join(root, "stylesheet.ts"), shared, repo);
    server = await createServer({
      configFile: false,
      root,
      logLevel: "silent",
      appType: "custom",
      oxc: { include: /\.[cm]?tsx?$/, jsx: { runtime: "automatic" } },
      server: { middlewareMode: true, hmr: false, watch: null },
      plugins: [swap, saveTweaks(shared, repo)],
    });
    sent.length = 0;
    server.environments.client.hot.send = ((payload: { event: string; data: unknown }) => void sent.push(payload)) as typeof server.environments.client.hot.send;
  });
  afterEach(() => server.close());

  /** Each change's timestamp, as Vite gives every environment's update of it. */
  let changes = 0;

  /** The stylesheet's `hotUpdate`, as the watcher would call it for the client, `file` as it is on disk. */
  async function hotUpdate(file: string) {
    const absolute = path.join(repo, file);
    server.environments.ssr.moduleGraph.onFileChange(absolute);
    const environment = { name: "client", hot: { send: (payload: { event: string; data: unknown }) => sent.push(payload) } };
    const hook = swap.hotUpdate as (this: unknown, options: object) => Promise<unknown>;
    return hook.call({ environment }, { type: "update", file: absolute, timestamp: ++changes, modules: [], server, read: () => readFileSync(absolute, "utf8") });
  }

  /**
   * Waits for the stylesheet's first build, as the server started: what it sends against. Not for its files
   * in the module graph: they're there before they're read, so an edit then can still reach that build.
   */
  async function firstBuilt() {
    const first = swap.api?.firstBuild();
    expect(first).toBeInstanceOf(Promise);
    await first;
  }

  it("gives the page its token, and loads the engine in the SSR runner to write", async () => {
    const html = await server.transformIndexHtml("/", readFileSync(path.join(root, "index.html"), "utf8"));
    const token = new RegExp(`<meta name="${SAVE_TOKEN_META}" content="([0-9a-f]{64})"`).exec(html)?.[1] as string;
    expect(token).toBeDefined();

    const http = httpServer(server.middlewares);
    await new Promise<void>((resolve) => http.listen(0, "127.0.0.1", resolve));
    const { port } = http.address() as { port: number };
    try {
      // The real lock port, 3331, as the workbenches take it.
      const reply = await new Promise<Reply>((resolve) => {
        const headers = { origin: `http://127.0.0.1:${port}`, "content-type": "application/json", [SAVE_HEADER]: token };
        const outgoing = httpRequest({ host: "127.0.0.1", port, path: SAVE_PATH, method: "POST", headers }, (incoming) => {
          let raw = "";
          incoming.on("data", (chunk: Buffer) => (raw += chunk.toString("utf8")));
          incoming.on("end", () => resolve({ status: incoming.statusCode ?? 0, headers: incoming.headers, answer: JSON.parse(raw) as SaveAnswer, raw }));
        });
        outgoing.end(JSON.stringify({ records: [space(SPACE.lg, 12)] }));
      });
      expect(reply.status).toBe(200);
      const text = read(repo, UI_TOKENS);
      expect(text).toMatch(/^ {2}lg: 12,$/m);
      // One "saved" event to every tab, the answer's own text.
      expect(sent).toEqual([{ type: "custom", event: "loupe:workbench-saved", data: { files: { [UI_TOKENS]: text } } }]);
    } finally {
      await new Promise((resolve) => http.close(resolve));
    }
  });

  it("takes a tokens.ts in place while its text is one Save wrote, and lets any other reload", async () => {
    await firstBuilt();
    const file = path.join(repo, UI_TOKENS);
    const saved = read(repo, UI_TOKENS).replace(/^( {2}lg: )10,$/m, "$112,");
    writeFileSync(file, saved);
    shared.written.record(file, saved);
    expect(await hotUpdate(UI_TOKENS)).toEqual([]);
    expect(sent).toHaveLength(1);
    expect(sent[0]?.event).toBe(STYLESHEET_EVENT);
    expect(sent[0]?.data).toEqual({ stylesheet: expect.stringContaining("--space-lg: 12px"), files: {} });

    // A hand edit after it: Vite's own update, a reload; and one back to the text Save wrote reloads too, since that change was taken.
    writeFileSync(file, saved.replace(/^( {2}lg: )12,$/m, "$114,"));
    expect(await hotUpdate(UI_TOKENS)).toBeUndefined();
    writeFileSync(file, saved);
    expect(await hotUpdate(UI_TOKENS)).toBeUndefined();
    expect(sent).toHaveLength(1);
  });

  it("sends a .css edit's text with the stylesheet, a hand edit's too", async () => {
    await firstBuilt();
    const text = `${read(repo, BUTTON_CSS)}\n/* by hand */\n`;
    writeFileSync(path.join(repo, BUTTON_CSS), text);
    expect(await hotUpdate(BUTTON_CSS)).toEqual([]);
    expect(sent).toEqual([{ type: "custom", event: STYLESHEET_EVENT, data: { stylesheet: expect.stringContaining("/* by hand */"), files: { [BUTTON_CSS]: text } } }]);
  });
});
