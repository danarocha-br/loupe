// The guard in front of the Toolbar's Server Actions, through the actions themselves:
// each entry is called as Next calls it, with `next/headers` answering the request the
// test set, and what it would read or write counted.

import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Everything an entry reads or writes once it lets a call through.
const work = vi.hoisted(() => ({ lookups: 0, layerReads: 0, gitCalls: 0, fetches: 0 }));
vi.mock("next/headers", async () => (await import("./next-request.fixture.js")).nextHeaders);
vi.mock("../instance-meta.js", () => ({
  createMetaLookup: () => (requests: unknown[]) => {
    work.lookups += 1;
    return requests.map(() => null);
  },
}));
vi.mock("../layer-status.js", async (original) => ({
  ...(await original<typeof import("../layer-status.js")>()),
  readLayerStatus: () => {
    work.layerReads += 1;
    return { command: "loupe generate", missing: false };
  },
}));
vi.mock("node:child_process", () => ({
  execFile: (_file: string, _args: string[], _options: object, done: (error: Error | null, stdout: string) => void) => {
    work.gitCalls += 1;
    done(null, "0123abc\n");
  },
}));

import { readFlags, writeFlagOverrides } from "./flags-server.js";
import { readProductLayerStatus } from "./layer-server.js";
import { readInstanceMeta } from "./meta-server.js";
import { callFrom, devPage, request } from "./next-request.fixture.js";
import { readProjectContext } from "./project-server.js";

const toolbar = path.dirname(fileURLToPath(import.meta.url));
const SECRET = randomBytes(32).toString("base64url");
const UNKNOWN_PROJECT = { repo: null, commit: null, dirty: null, playgroundVersion: null, install: null };
const unavailable = { ok: false, reason: expect.stringMatching(/^Loupe's Server Actions only /) };

/** Each entry: the call, what it answers a caller it refuses, and what it did for one it lets through. */
const entries = [
  ["readFlags", () => readFlags(), unavailable, () => work.fetches],
  ["writeFlagOverrides", () => writeFlagOverrides({ beta: true }, []), unavailable, () => request.jar.size],
  ["readInstanceMeta", () => readInstanceMeta([{ path: "app/members.tsx", component: "Card" }]), null, () => work.lookups],
  ["readProductLayerStatus", () => readProductLayerStatus(), null, () => work.layerReads],
  ["readProjectContext", () => readProjectContext(), UNKNOWN_PROJECT, () => work.gitCalls],
] as const;

/** Whatever any entry read, fetched, ran or wrote. */
const allWork = () => work.lookups + work.layerReads + work.gitCalls + work.fetches + request.jar.size;

let warn: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  Object.assign(work, { lookups: 0, layerReads: 0, gitCalls: 0, fetches: 0 });
  vi.stubEnv("FLAGS_SECRET", SECRET);
  vi.stubEnv("LOUPE_ROOT", "/repo");
  vi.stubEnv("LOUPE_ADAPT_LIST", "/repo/packages/loupe/adapt-list.json");
  vi.stubEnv("LOUPE_APP", "/repo/apps/web");
  vi.stubEnv("LOUPE_DEV_HOSTS", "");
  vi.stubGlobal("fetch", async () => {
    work.fetches += 1;
    return new Response(JSON.stringify({ definitions: {} }));
  });
  warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  devPage();
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe.each(entries)("%s", (_name, call, refused, did) => {
  it("answers the developer's own page on a development server", async () => {
    expect(await call()).not.toEqual(refused);
    expect(did()).toBeGreaterThan(0);
  });

  it.each([
    ["a production build", { NODE_ENV: "production", LOUPE_SWITCH: "on" }],
    ["LOUPE=0 next dev", { NODE_ENV: "development", LOUPE_SWITCH: "off" }],
    ["a layout without withLoupe", { NODE_ENV: "development", LOUPE_SWITCH: undefined }],
  ])("does nothing under %s", async (_where, env) => {
    vi.stubEnv("NODE_ENV", env.NODE_ENV);
    vi.stubEnv("LOUPE_SWITCH", env.LOUPE_SWITCH);
    // Not even the request is read: there is no Next to ask outside `next dev`.
    request.headers.get = () => {
      throw new Error("asked for the headers");
    };
    expect(await call()).toEqual(refused);
    expect(allWork()).toBe(0);
  });

  it.each([
    ["a page that rebinds its own name to the dev server", "rebound.example:3100", {}],
    ["a page on the network the app doesn't list", "192.168.1.20:3100", {}],
    ["a request that names no host", "", {}],
    ["another site's page", "localhost:3100", { origin: "http://other.example" }],
    ["another port's page", "localhost:3100", { origin: "http://localhost:4000" }],
    ["a sandboxed frame, whose Origin is null", "localhost:3100", { origin: "null" }],
  ])("does nothing for %s, and says nothing of the caller or the server", async (_who, host, headers) => {
    callFrom(host, headers);
    const answer = await call();
    expect(answer).toEqual(refused);
    expect(allWork()).toBe(0);
    // Fixed words, to the page and to the terminal alike.
    for (const said of [JSON.stringify(answer), ...warn.mock.calls.flat().map(String)]) {
      expect(said).not.toMatch(/example|192\.168|4000/);
      expect(said).not.toContain(SECRET);
    }
  });
});

describe("the page the actions answer", () => {
  /** Whether an entry did its work for this call. */
  const answered = async () => {
    await readProductLayerStatus();
    return work.layerReads === 1;
  };

  it.each(["localhost", "localhost:3100", "LOCALHOST:3100", "127.0.0.1:3100", "[::1]:3100", "app.localhost:3100"])(
    "is a local one: %s",
    async (host) => {
      callFrom(host);
      expect(await answered()).toBe(true);
    },
  );

  it.each(["localhost.example:3100", "127.0.0.2:3100", "notlocalhost:3100", "localhost:3100@other.example", "0.0.0.0:3100"])(
    "is not one that only looks local: %s",
    async (host) => {
      callFrom(host);
      expect(await answered()).toBe(false);
    },
  );

  it.each([
    ["192.168.1.20", "192.168.1.20:3100", true],
    ["192.168.1.20", "192.168.1.21:3100", false],
    ["*.tunnel.example.com", "abc.tunnel.example.com", true],
    ["*.tunnel.example.com", "tunnel.example.com", false],
    ["*.tunnel.example.com", "a.b.tunnel.example.com", false],
    ["**.tunnel.example.com", "a.b.tunnel.example.com", true],
    ["**.tunnel.example.com", "tunnel.example.com", false],
    ["staging.example.com,*.tunnel.example.com", "abc.tunnel.example.com", true],
    // Neither wildcard alone stands for a whole name, as in Next.
    ["*", "rebound", false],
    ["**", "rebound.example", false],
    ["", "rebound.example", false],
  ])("or one allowedDevOrigins lists: %j, for a page on %s", async (list, host, expected) => {
    vi.stubEnv("LOUPE_DEV_HOSTS", list);
    callFrom(host);
    expect(await answered()).toBe(expected);
  });

  it("is the one a proxy forwards for, as Next reads it", async () => {
    callFrom("localhost:3100", { "x-forwarded-host": "app.localhost", origin: "https://app.localhost" });
    expect(await answered()).toBe(true);
  });

  it("is not a listed host's page when the proxy in front forwards for another", async () => {
    vi.stubEnv("LOUPE_DEV_HOSTS", "abc.tunnel.example.com");
    callFrom("abc.tunnel.example.com", { "x-forwarded-host": "rebound.example", origin: "https://rebound.example" });
    expect(await answered()).toBe(false);
  });

  // A program, not a page: no rule here can tell it from the developer's own (server-guard.ts).
  it("may send no Origin at all", async () => {
    callFrom("localhost:3100");
    request.headers.delete("origin");
    expect(await answered()).toBe(true);
  });
});

describe("the guard's test of whether Loupe runs", () => {
  // The mount's copy has to stay inside its own condition, for a build to fold the Toolbar
  // out (build.test.ts), so the guard spells the same test out. This holds the two equal.
  it("is the mount's own, word for word", () => {
    const mount = readFileSync(path.join(toolbar, "..", "mount.ts"), "utf8");
    const test = /^\s*(process\.env\.[^?\n]+?)\s*\n?\s*\? devMount\(/m.exec(mount)?.[1];
    expect(test).toBe('process.env.NODE_ENV === "development" && process.env.LOUPE_SWITCH === "on"');
    expect(readFileSync(path.join(toolbar, "server-guard.ts"), "utf8")).toContain(`const runs = ${test};`);
  });
});
