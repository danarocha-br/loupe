// The guard in front of the Toolbar's Server Actions, through the actions themselves:
// each is called as Next calls it, with `next/headers` answering the request the test
// set, and what it would read or write counted.

import { randomBytes } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readLf } from "../../test/any-system.mjs";

// Everything an action reads or writes once it lets a call through, and every line it
// says in the terminal: `warnOnce` itself would say each only once for the whole file.
const work = vi.hoisted(() => ({ lookups: 0, layerReads: 0, gitCalls: 0, fetches: 0, said: [] as string[] }));
vi.mock("./warn-once.js", () => ({ warnOnce: (message: string) => void work.said.push(message) }));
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
    return { command: { text: "loupe generate", from: "the repo root" }, missing: false };
  },
}));
vi.mock("node:child_process", () => ({
  execFile: (_file: string, _args: string[], _options: object, done: (error: Error | null, stdout: string) => void) => {
    work.gitCalls += 1;
    done(null, "0123abc\n");
  },
}));

import { UNKNOWN_PROJECT } from "../proposal/types.js";
import { readFlags, writeFlagOverrides } from "./flags-server.js";
import { readProductLayerStatus } from "./layer-server.js";
import { readInstanceMeta } from "./meta-server.js";
import { callFrom, devPage, request } from "./next-request.fixture.js";
import { readProjectContext } from "./project-server.js";
import { parseHost } from "./server-guard.js";

const toolbar = path.dirname(fileURLToPath(import.meta.url));
const SECRET = randomBytes(32).toString("base64url");
const unavailable = { ok: false, reason: expect.stringMatching(/^Loupe's Server Actions only /) };

/** Each action: the call, what it answers a caller it refuses, and what it did for one it lets through. */
const actions = [
  ["readFlags", () => readFlags(), unavailable, () => work.fetches],
  ["writeFlagOverrides", () => writeFlagOverrides({ beta: true }, []), unavailable, () => request.jar.size],
  ["readInstanceMeta", () => readInstanceMeta([{ path: "app/members.tsx", component: "Card" }]), null, () => work.lookups],
  ["readProductLayerStatus", () => readProductLayerStatus(), null, () => work.layerReads],
  ["readProjectContext", () => readProjectContext(), UNKNOWN_PROJECT, () => work.gitCalls],
] as const;

/** The rule that turned a call away, by the words it is refused in. */
const RULE = {
  host: /only answer a page on localhost, or on a host /,
  origin: /this call's Origin names another host/,
  hostAlone: /only answer a call that names no Origin when it came to localhost, or to a host /,
};

/** Whatever any action read, fetched, ran or wrote. */
const allWork = () => work.lookups + work.layerReads + work.gitCalls + work.fetches + request.jar.size;

beforeEach(() => {
  Object.assign(work, { lookups: 0, layerReads: 0, gitCalls: 0, fetches: 0, said: [] });
  vi.stubEnv("FLAGS_SECRET", SECRET);
  vi.stubEnv("LOUPE_ROOT", "/repo");
  vi.stubEnv("LOUPE_ADAPT_LIST", "/repo/packages/loupe/adapt-list.json");
  vi.stubEnv("LOUPE_APP", "/repo/apps/web");
  vi.stubEnv("LOUPE_DEV_HOSTS", "[]");
  vi.stubGlobal("fetch", async () => {
    work.fetches += 1;
    return new Response(JSON.stringify({ definitions: { beta: {} } }));
  });
  devPage();
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe.each(actions)("%s", (_name, call, refused, did) => {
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
    expect(work.said).toEqual([]);
  });

  it.each([
    ["a page that rebinds its own name to the dev server", "rebound.example:3100", {}, "host"],
    // A page on the same origin sets what headers it likes, but never Host or Origin: its
    // Origin gives it away, and Host does in a browser that sends no Origin.
    ["a rebound page that forwards for localhost itself", "rebound.example:3100", { "x-forwarded-host": "localhost:3100" }, "origin"],
    ["the same page, in a browser that sends no Origin", "rebound.example:3100", { "x-forwarded-host": "localhost:3100", origin: null }, "hostAlone"],
    ["a page on the network the app doesn't list", "192.168.1.20:3100", {}, "host"],
    ["a request that names no host", "", {}, "host"],
    ["another site's page", "localhost:3100", { origin: "http://other.example" }, "origin"],
    ["another port's page", "localhost:3100", { origin: "http://localhost:4000" }, "origin"],
    ["a sandboxed frame, whose Origin is null", "localhost:3100", { origin: "null" }, "origin"],
  ] as const)("does nothing for %s, and says nothing of the caller or the server", async (_who, host, headers, rule) => {
    callFrom(host, headers);
    const answer = await call();
    expect(answer).toEqual(refused);
    expect(allWork()).toBe(0);
    // Fixed words, to the page and to the terminal alike, and the rule's own.
    expect(work.said).toEqual([expect.stringMatching(/^\[loupe\] Loupe's Server Actions only /)]);
    expect(work.said[0]).toMatch(RULE[rule]);
    if (answer !== null && "reason" in answer) expect(answer.reason).toMatch(RULE[rule]);
    for (const said of [JSON.stringify(answer), ...work.said]) {
      expect(said).not.toMatch(/example|192\.168|4000/);
      expect(said).not.toContain(SECRET);
    }
  });
});

describe("every Server Action of the Toolbar", () => {
  /** Each `"use server"` module's exported functions, with the statement each one opens on. */
  const exported = readdirSync(toolbar)
    .filter((file) => /\.tsx?$/.test(file) && /^\s*"use server"/.test(readFileSync(path.join(toolbar, file), "utf8")))
    .flatMap((file) =>
      [...readLf(path.join(toolbar, file)).matchAll(/^export async function (\w+)\([^{]*\{\n(?:\s*\/\/[^\n]*\n)*\s*([^\n]*)/gm)].map(
        (match) => ({ name: match[1] as string, opens: match[2] as string }),
      ),
    );

  it("is one this file calls", () => {
    expect(exported.map((action) => action.name).sort()).toEqual(actions.map(([name]) => name).sort());
  });

  it.each(exported)("asks the guard before anything else: $name", ({ opens }) => {
    expect(opens).toMatch(/^(const reason = await refusal\(\);|if \(await refusal\(\)\) return )/);
  });
});

describe("the page the actions answer", () => {
  /** Whether an action did its work for this call. */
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
    [["192.168.1.20"], "192.168.1.20:3100", true],
    [["192.168.1.20"], "192.168.1.21:3100", false],
    [["Staging.Example.com"], "staging.example.com", true],
    [["[fe80::1]"], "[fe80::1]:3100", true],
    [["*.tunnel.example.com"], "abc.tunnel.example.com", true],
    [["*.tunnel.example.com"], "tunnel.example.com", false],
    [["*.tunnel.example.com"], "a.b.tunnel.example.com", false],
    [["**.tunnel.example.com"], "a.b.tunnel.example.com", true],
    [["**.tunnel.example.com"], "tunnel.example.com", false],
    [["staging.example.com", "*.tunnel.example.com"], "abc.tunnel.example.com", true],
    // A name written out is that name and no other, its root dot included; a wildcard
    // never reaches past one, and an entry's port matches nothing: all as in Next.
    [["preview.example.com."], "preview.example.com.:3100", true],
    [["preview.example.com."], "preview.example.com:3100", false],
    [["preview.example.com"], "preview.example.com.:3100", false],
    [["*.tunnel.example.com."], "abc.tunnel.example.com.:3100", false],
    [["*.tunnel.example.com"], "abc.tunnel.example.com.:3100", false],
    [["192.168.1.20:3100"], "192.168.1.20:3100", false],
    // Only A to Z fold, as Next folds them: the Kelvin sign is no k.
    [["example.\u212Aom"], "example.kom", false],
    // Neither wildcard alone stands for a whole name, as in Next.
    [["*"], "rebound", false],
    [["**"], "rebound.example", false],
    // One hostname each, as Next reads them: no list inside one.
    [["staging.example.com,rebound.example"], "rebound.example", false],
    [[" rebound.example"], "rebound.example", false],
    [[], "rebound.example", false],
  ])("or one allowedDevOrigins lists: %j, for a page on %s", async (list, host, expected) => {
    vi.stubEnv("LOUPE_DEV_HOSTS", JSON.stringify(list));
    callFrom(host);
    expect(await answered()).toBe(expected);
  });

  it("is the one a proxy forwards for, as Next reads it", async () => {
    callFrom("localhost:3100", { "x-forwarded-host": "app.localhost", origin: "https://app.localhost" });
    expect(await answered()).toBe(true);
  });

  // A proxy that forwards the page's host and calls the dev server by a name of its own
  // changes Host, not the page: the Origin, which no page sets, says where the call came
  // from. With no Origin only a forwarded host vouches for it, so Host answers for itself.
  it.each([
    ["is the listed one a proxy forwards for, whatever the proxy calls the dev server", "https://app.tunnel.example", true],
    ["is not one only a forwarded host vouches for", null, false],
  ])("%s", async (_what, origin, expected) => {
    vi.stubEnv("LOUPE_DEV_HOSTS", '["app.tunnel.example"]');
    callFrom("app:3100", { "x-forwarded-host": "app.tunnel.example", origin });
    expect(await answered()).toBe(expected);
  });

  it("is not a local one when what withLoupe handed over isn't a list", async () => {
    for (const handed of ["", "rebound.example", '"rebound.example"', '{"0":"rebound.example"}']) {
      vi.stubEnv("LOUPE_DEV_HOSTS", handed);
      callFrom("rebound.example");
      expect(await answered()).toBe(false);
      callFrom("localhost:3100");
      expect(await answered()).toBe(true);
      work.layerReads = 0;
    }
  });

  it("is not a listed host's page when the proxy in front forwards for another", async () => {
    vi.stubEnv("LOUPE_DEV_HOSTS", '["abc.tunnel.example.com"]');
    callFrom("abc.tunnel.example.com", { "x-forwarded-host": "rebound.example", origin: "https://rebound.example" });
    expect(await answered()).toBe(false);
  });

  // A program, not a page: no rule here can tell it from the developer's own (server-guard.ts).
  it("may send no Origin at all", async () => {
    callFrom("localhost:3100", { origin: null });
    expect(await answered()).toBe(true);
  });
});

describe("where readFlags sends the discovery request", () => {
  const discovery = (origin: string) => `${origin}/.well-known/vercel/flags`;
  const url = (port: string) => discovery(`http://127.0.0.1:${port}`);
  /** The installed Next's listener, as `next dev` runs it, and a custom server's own script. */
  const installed = createRequire(import.meta.url);
  const NEXT = installed.resolve("next/dist/server/lib/start-server.js");
  const CUSTOM = "/app/server.js";
  const argv = process.argv;

  afterEach(() => {
    process.argv = argv;
  });

  /** The URLs `readFlags` fetches for a page on `host`, from a process running `entry` that holds these variables. */
  async function discoveryFrom(host: string, entry: string, origin: string | undefined): Promise<string[]> {
    process.argv = [argv[0] as string, entry];
    vi.stubEnv("__NEXT_PRIVATE_ORIGIN", origin);
    const urls: string[] = [];
    vi.stubGlobal("fetch", async (url: string) => {
      urls.push(url);
      return new Response(JSON.stringify({ definitions: {} }));
    });
    callFrom(host);
    await readFlags();
    return urls;
  }

  // Holds the test of the process to the installed Next: were `next dev` to run its listener
  // as another module, discovery would quietly go back to the Host's port.
  it("knows the module the installed `next dev` forks, which records its origin as it listens", () => {
    expect(readFileSync(installed.resolve("next/dist/cli/next-dev.js"), "utf8")).toContain("require.resolve('../server/lib/start-server')");
    expect(readFileSync(NEXT, "utf8")).toContain("process.env.__NEXT_PRIVATE_ORIGIN = appUrl");
    expect(readFileSync(NEXT, "utf8")).toContain("const appUrl = `${protocol}://${formattedHostname}:${port}`");
  });

  it("is the origin Next's listener recorded, not the one the page's Host names", async () => {
    expect(await discoveryFrom("localhost:4000", NEXT, "http://localhost:3100")).toEqual([url("3100")]);
    expect(await discoveryFrom("tunnel.localhost", NEXT, "https://localhost:3100")).toEqual([discovery("https://127.0.0.1:3100")]);
    expect(await discoveryFrom("localhost:4000", NEXT, "http://[::1]:3100")).toEqual([discovery("http://[::1]:3100")]);
  });

  // Discovery, with its proof, would go to the service the inherited variables name.
  it.each([
    ["nothing", undefined],
    ["the origin of the `next dev` it was started from", "http://192.168.1.20:8080"],
  ])("is the Host's port on loopback under a custom server that inherits %s", async (_, origin) => {
    expect(await discoveryFrom("localhost:4000", CUSTOM, origin)).toEqual([url("4000")]);
  });

  // On Windows a process that never set a title reads its console's, which a child shares.
  it("is the Host's port under a custom server whose console Next titled", async () => {
    vi.spyOn(process, "title", "get").mockReturnValue("next-server (v16.3.6)");
    expect(await discoveryFrom("localhost:4000", CUSTOM, "http://localhost:8080")).toEqual([url("4000")]);
  });

  it("knows the listener by a Windows path too, and not another script of the same name", async () => {
    const windows = "C:\\app\\node_modules\\next\\dist\\server\\lib\\start-server.js";
    expect(await discoveryFrom("localhost:4000", windows, "http://localhost:3100")).toEqual([url("3100")]);
    expect(await discoveryFrom("localhost:4000", "/app/start-server.js", "http://localhost:8080")).toEqual([url("4000")]);
  });

  // A page on the Edge runtime runs its Server Actions in Next's sandbox, whose `process` has no `argv`.
  it("is the Host's port where the process has no argv, as on the Edge runtime", async () => {
    vi.stubEnv("__NEXT_PRIVATE_ORIGIN", "http://localhost:3100");
    const urls: string[] = [];
    vi.stubGlobal("fetch", async (url: string) => {
      urls.push(url);
      return new Response(JSON.stringify({ definitions: {} }));
    });
    callFrom("localhost:4000");
    process.argv = undefined as unknown as string[];
    expect(await readFlags()).toMatchObject({ ok: true });
    expect(urls).toEqual([url("4000")]);
  });

  it.each([undefined, "", "http://localhost", "31a1"])("is the Host's port when the listener's origin reads %j", async (origin) => {
    expect(await discoveryFrom("localhost:4000", NEXT, origin)).toEqual([url("4000")]);
  });
});

describe("what Next compiles into flags-server.ts", () => {
  // Next replaces `process.env.X` with the `env.X` an app sets in next.config, while it
  // compiles, so that expression reads the app's value and never what the listener recorded
  // (an app with `env: { PORT: "3000" }` on `next dev -p 3100` read "3000"). Only a Next
  // compilation of an app shows that, which these tests don't run, so this holds the module to
  // the two ways it may read the environment: its secret, and the lookup the fixture showed
  // Next leaves alone.
  it("reads the listener's origin at run time, never as a compiled expression", () => {
    const code = readFileSync(path.join(toolbar, "flags-server.ts"), "utf8")
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .replace(/^\s*\/\/.*$/gm, "");
    expect(code).toContain('Reflect.get(process.env, "__NEXT_PRIVATE_ORIGIN")');
    const rest = code.replace('Reflect.get(process.env, "__NEXT_PRIVATE_ORIGIN")', "").replace("process.env.FLAGS_SECRET", "");
    expect(rest).not.toContain("process.env");
  });
});

describe("the port in a Host header", () => {
  it.each([
    ["localhost", { name: "localhost", port: null }],
    ["LocalHost:3100", { name: "localhost", port: "3100" }],
    ["[::1]:3131", { name: "[::1]", port: "3131" }],
    ["[::1]", { name: "[::1]", port: null }],
    ["127.0.0.1:1", { name: "127.0.0.1", port: "1" }],
    ["localhost:65535", { name: "localhost", port: "65535" }],
    // Leading zeros are the number they spell, as one to five digits.
    ["localhost:03131", { name: "localhost", port: "3131" }],
    ["localhost:00080", { name: "localhost", port: "80" }],
  ])("%j is %j", (header, parsed) => {
    expect(parseHost(header)).toEqual(parsed);
  });

  it.each([
    "",
    "localhost:",
    "localhost:0",
    "localhost:00000",
    "localhost:65536",
    "localhost:99999",
    // Overlength: six digits, even where they are zeros.
    "localhost:003100",
    "localhost:100000",
    "localhost:31a1",
    "localhost:-3131",
    "localhost:+3131",
    "localhost:3131.0",
    "localhost:3131/elsewhere",
    "localhost:3131@other.example",
    "localhost:3131\n",
    "localhost:31 31",
    "localhost :3131",
    "user:3131@localhost",
    "localhost:3131:3131",
    "[::1]:",
    "::1",
  ])("%j names no host", (header) => {
    expect(parseHost(header)).toBeNull();
  });

  // One authority for what a port is, `parsePort`: its digits are judged once in the module.
  it("is judged by `parsePort` alone", () => {
    const code = readFileSync(path.join(toolbar, "server-guard.ts"), "utf8")
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .replace(/^\s*\/\/.*$/gm, "");
    expect(code.match(/\\d|\[0-9\]/g)).toHaveLength(1);
  });
});

describe("the Proposal's context, for a call the guard refuses", () => {
  // One definition (`proposal/types.ts`), which `proposal.ts` answers a rejected call with too:
  // a second all-null project written out in the action fails here.
  it("is the Proposal's own unknown project, not a copy of it", async () => {
    callFrom("rebound.example:3100");
    expect(await readProjectContext()).toBe(UNKNOWN_PROJECT);
  });
});

describe("the guard's test of whether Loupe runs", () => {
  // The mount's copy has to stay inside its own condition, for a build to fold the Toolbar
  // out (build.test.ts), so the guard spells the same test out. This holds the two equal.
  it("is the mount's own, word for word", () => {
    const mount = readFileSync(path.join(toolbar, "..", "mount.ts"), "utf8");
    const test = /^\s*(process\.env\.[^?\n]+?)\s*\n?\s*\? devMount\(/m.exec(mount)?.[1];
    expect(test).toBe('process.env.NODE_ENV === "development" && process.env.LOUPE_SWITCH === "on"');
    expect(readFileSync(path.join(toolbar, "server-guard.ts"), "utf8")).toContain(test);
  });
});
