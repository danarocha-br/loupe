// @vitest-environment jsdom
import { createServer } from "node:http";
import { type ChildProcess, spawn } from "node:child_process";
import type { AddressInfo } from "node:net";
import { within } from "@testing-library/dom";
import { decryptOverrides as sdkDecryptOverrides } from "flags";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FlagsCard } from "./flags.js";
import { cleanup, renderInSurface } from "./surface/render.fixture.js";
import { listen } from "@loupe/ui/listen";
import { decryptJwe } from "./flags-crypto.js";
import { type FlagRequest, type FlagsResult, type FlagValue, readPreview, writePreview } from "./flags-preview.js";
import { flagsView, loadFlags, previewedFlags, previewFlags, setFlagSource } from "./flags-store.js";
import { type MemoryRequest, type MemorySeed, memoryRequest, memorySource } from "./flags.fixture.js";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// Spelled out rather than imported: it is the contract with `flags/next`.
const COOKIE = "vercel-flag-overrides";
const DEFINITIONS = {
  definitions: {
    showBetaFeature: {},
    plan: { description: "Pricing plan", options: [{ value: "starter", label: "Starter" }, { value: "pro", label: "Pro" }] },
  },
};
const declared = { endpoint: { body: DEFINITIONS } };

/** The overrides the cookie holds, as the Flags SDK itself decrypts them. */
const overridesIn = (request: MemoryRequest) => sdkDecryptOverrides(request.jar.get(COOKIE)?.value as string, request.secret);

describe("readPreview", () => {
  it("discovers flags through the endpoint with an access proof and reads the overrides the cookie holds", async () => {
    const request = memoryRequest({ ...declared, overrides: { showBetaFeature: true } });

    const result = await readPreview(request);

    expect(result).toEqual({
      ok: true,
      definitions: [
        { key: "plan", description: "Pricing plan", options: DEFINITIONS.definitions.plan.options },
        { key: "showBetaFeature" },
      ],
      overrides: { showBetaFeature: true },
    });
    const [call] = request.calls;
    expect(call?.url).toBe("http://127.0.0.1:3131/.well-known/vercel/flags");
    const sent = new Headers(call?.init.headers);
    expect(sent.get("authorization")).toMatch(/^Bearer [\w-]+\.\.[\w-]+\.[\w-]+\.[\w-]+$/);
    expect(sent.get("cookie")).toBe("__session=abc");
  });

  const url = (port: string) => `http://127.0.0.1:${port}/.well-known/vercel/flags`;

  it("sends the proof to the loopback port, never to the host the request names", async () => {
    const request = memoryRequest({ ...declared, headers: { host: "rebound.example:3131", "x-forwarded-proto": "https" } });
    await readPreview(request);
    expect(request.calls[0]?.url).toBe("http://127.0.0.1:3131/.well-known/vercel/flags");
  });

  it.each([
    ["localhost:3131", "3131"],
    ["[::1]:3131", "3131"],
    ["localhost:03131", "3131"],
    // No port named: the scheme's own.
    ["localhost", "80"],
  ])("reads the port from a Host of %j", async (host, port) => {
    const request = memoryRequest({ ...declared, headers: { host } });
    await readPreview(request);
    expect(request.calls.map((call) => call.url)).toEqual([`http://127.0.0.1:${port}/.well-known/vercel/flags`]);
  });

  describe("when the dev server records its own origin", () => {
    const discovery = (origin: string) => `${origin}/.well-known/vercel/flags`;
    const asked = (request: MemoryRequest) => request.calls.map((call) => call.url);

    /** This machine's interfaces, whichever one runs the tests. */
    beforeEach(() => {
      const held = (...addresses: string[]) => addresses.map((address) => ({ address }));
      vi.spyOn(process, "getBuiltinModule").mockReturnValue({
        networkInterfaces: () => ({ lo0: held("127.0.0.1", "::1"), en0: held("192.168.1.20") }),
      } as never);
    });
    afterEach(() => vi.restoreAllMocks());

    /**
     * A request whose calls to `on` fail with `code`, as Node's `fetch` reports it. By default
     * nothing listens on 127.0.0.1, as `next dev -H localhost` leaves it where it bound [::1].
     */
    function failing(seed: MemorySeed, code = "ECONNREFUSED", on = "//127.0.0.1:") {
      const request = memoryRequest(seed);
      const answer = request.fetch;
      request.fetch = async (url, init) => {
        const response = await answer(url, init);
        if (url.includes(on)) throw new TypeError("fetch failed", { cause: Object.assign(new Error(code), { code }) });
        return response;
      };
      return request;
    }

    it.each([
      ["-H with a LAN address", "http://192.168.1.20:3100"],
      ["-H ::1", "http://[::1]:3100"],
      ["-H 127.0.0.1", "http://127.0.0.1:3100"],
      ["--experimental-https -H with a LAN address", "https://192.168.1.20:3100"],
    ])("goes to the origin recorded under %s, whatever the Host names", async (_, origin) => {
      const request = memoryRequest({ ...declared, origin, headers: { host: "rebound.example:4000", "x-forwarded-proto": "http" } });
      expect(await readPreview(request)).toMatchObject({ ok: true });
      expect(asked(request)).toEqual([discovery(origin)]);
    });

    // A name is looked up again at each request, and may then lead to another machine.
    it.each(["http", "https"])("asks 127.0.0.1 on the recorded port in place of a name, over %s", async (scheme) => {
      const request = memoryRequest({ ...declared, origin: `${scheme}://app.test:3100`, headers: { host: "localhost:4000" } });
      await readPreview(request);
      expect(asked(request)).toEqual([discovery(`${scheme}://127.0.0.1:3100`)]);
    });

    // Another machine may hold it now, and 127.0.0.1 is not where the server listens.
    it("asks nothing, and says why, once this machine has lost the recorded address", async () => {
      const request = memoryRequest({ ...declared, origin: "http://192.168.1.77:3100" });
      expect(await readPreview(request)).toEqual({ ok: false, reason: expect.stringContaining("192.168.1.77") });
      expect(asked(request)).toEqual([]);
    });

    it("knows loopback however `-H` spelled it", async () => {
      const request = memoryRequest({ ...declared, origin: "http://[0:0:0:0:0:0:0:1]:3100" });
      expect(await readPreview(request)).toMatchObject({ ok: true });
      expect(asked(request)).toEqual([discovery("http://[0:0:0:0:0:0:0:1]:3100")]);
    });

    it("asks only loopback on a Node with no `process.getBuiltinModule`", async () => {
      const own = process.getBuiltinModule;
      Object.assign(process, { getBuiltinModule: undefined });
      try {
        for (const origin of ["http://[::1]:3100", "http://127.0.0.2:3100"]) {
          const request = memoryRequest({ ...declared, origin });
          await readPreview(request);
          expect(asked(request)).toEqual([discovery(origin)]);
        }
        const request = memoryRequest({ ...declared, origin: "http://192.168.1.20:3100" });
        expect(await readPreview(request)).toMatchObject({ ok: false });
        expect(asked(request)).toEqual([]);
      } finally {
        Object.assign(process, { getBuiltinModule: own });
      }
    });

    // No `-H`, `-H 0.0.0.0` and `-H localhost` all record `localhost`, which can reach a program holding [::1] beside the dev server.
    it.each(["http", "https"])("asks 127.0.0.1 first where the origin is %s://localhost, and only it when it answers", async (scheme) => {
      const request = memoryRequest({ ...declared, origin: `${scheme}://localhost:3100`, headers: { host: "localhost:4000" } });
      await readPreview(request);
      expect(asked(request)).toEqual([discovery(`${scheme}://127.0.0.1:3100`)]);
    });

    it.each([
      ["http", "ECONNREFUSED"],
      ["https", "ECONNREFUSED"],
      // A certificate of the developer's own that names only `localhost`.
      ["https", "ERR_TLS_CERT_ALTNAME_INVALID"],
    ])("asks %s://localhost, with the same proof, after %s on 127.0.0.1", async (scheme, code) => {
      const request = failing({ ...declared, origin: `${scheme}://localhost:3100` }, code);
      expect(await readPreview(request)).toMatchObject({ ok: true });
      expect(asked(request)).toEqual([discovery(`${scheme}://127.0.0.1:3100`), discovery(`${scheme}://localhost:3100`)]);
      expect(request.calls[1]?.init).toBe(request.calls[0]?.init);
    });

    // Bun names a refusal on the error itself, under either name.
    it.each(["ECONNREFUSED", "ConnectionRefused"])("asks localhost after Bun's %s on 127.0.0.1", async (code) => {
      const request = memoryRequest({ ...declared, origin: "http://localhost:3100" });
      const answer = request.fetch;
      request.fetch = async (url, init) => {
        const response = await answer(url, init);
        if (url.includes("//127.0.0.1:")) throw Object.assign(new Error("Unable to connect."), { code });
        return response;
      };
      expect(await readPreview(request)).toMatchObject({ ok: true });
      expect(asked(request)).toEqual([discovery("http://127.0.0.1:3100"), discovery("http://localhost:3100")]);
    });

    // After anything else the request may have been sent, or the server there isn't one to pass by.
    it.each(["ECONNRESET", "ETIMEDOUT", "UND_ERR_SOCKET", "UNABLE_TO_VERIFY_LEAF_SIGNATURE"])("doesn't ask elsewhere after %s", async (code) => {
      const request = failing({ ...declared, origin: "http://localhost:3100" }, code);
      expect(await readPreview(request)).toEqual({ ok: false, reason: "fetch failed" });
      expect(asked(request)).toEqual([url("3100")]);
    });

    it("doesn't ask elsewhere when the recorded address refuses", async () => {
      const request = failing({ ...declared, origin: "http://[::1]:3100" }, "ECONNREFUSED", "//[::1]:");
      expect(await readPreview(request)).toEqual({ ok: false, reason: "fetch failed" });
      expect(asked(request)).toEqual([discovery("http://[::1]:3100")]);
    });

    // The shape `neverSent` reads is Node's, so it is checked against the real `fetch`.
    it("knows a refused connection as Node's fetch reports it", async () => {
      const server = createServer();
      await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
      const { port } = server.address() as AddressInfo;
      await new Promise((done) => server.close(done));
      const request = memoryRequest({ ...declared, origin: `http://localhost:${port}` });
      const urls: string[] = [];
      request.fetch = (url, init) => {
        urls.push(url);
        return fetch(url, init);
      };
      expect(await readPreview(request)).toEqual({ ok: false, reason: "fetch failed" });
      expect(urls).toEqual([url(String(port)), discovery(`http://localhost:${port}`)]);
    });

    it("reaches a server `-H localhost` left listening on whichever loopback address the name gave", async () => {
      const server = createServer((_, response) => response.end(JSON.stringify(DEFINITIONS)));
      await new Promise<void>((done) => server.listen(0, "localhost", done));
      const request = memoryRequest({ ...declared, origin: `http://localhost:${(server.address() as AddressInfo).port}` });
      request.fetch = (url, init) => fetch(url, init);
      expect(await readPreview(request)).toMatchObject({ ok: true });
      await new Promise((done) => server.close(done));
    });

    it.each([
      ["a Host with no port, as behind a tunnel that hides it", "tunnel.example.com"],
      ["a Host that isn't a name and a port", "localhost:99999"],
      ["no Host", ""],
    ])("goes to the recorded port for %s", async (_, host) => {
      const request = memoryRequest({ ...declared, origin: "http://localhost:3100", headers: { host } });
      expect(await readPreview(request)).toMatchObject({ ok: true });
      expect(asked(request)).toEqual([url("3100")]);
    });

    it("ignores an x-forwarded-port the caller sent", async () => {
      const request = memoryRequest({
        ...declared,
        origin: "http://localhost:3100",
        headers: { host: "localhost:4000", "x-forwarded-port": "6379" },
      });
      await readPreview(request);
      expect(asked(request)).toEqual([url("3100")]);
    });

    // The recorded origin is a string from the process's environment, so it is held to the Host's rule.
    it("reads the recorded port as the number it is, without leading zeros", async () => {
      const request = memoryRequest({ ...declared, origin: "http://localhost:03100", headers: { host: "localhost:4000" } });
      await readPreview(request);
      expect(asked(request)).toEqual([url("3100")]);
    });

    it.each([
      "",
      "3100",
      "localhost:3100",
      "ftp://localhost:3100",
      "http://localhost",
      "http://localhost:0",
      "http://localhost:65536",
      "http://localhost:31a1",
      "http://localhost:3100/elsewhere",
      "http://localhost:3100\n",
      "http://user@other.example:3100",
      "http://localhost:3100@other.example",
      " http://localhost:3100",
    ])("asks 127.0.0.1 at the Host's port when the recorded origin reads %j", async (origin) => {
      const request = memoryRequest({ ...declared, origin, headers: { host: "localhost:3131" } });
      await readPreview(request);
      expect(asked(request)).toEqual([url("3131")]);
    });

    it("asks the Host, strictly, when the recorded origin isn't one", async () => {
      const request = memoryRequest({ ...declared, origin: "abc", headers: { host: "localhost:99999" } });
      expect(await readPreview(request)).toEqual({ ok: false, reason: expect.stringContaining("isn't a name and a port") });
      expect(request.calls).toEqual([]);
    });
  });

  // The port goes into the URL the access proof and the session cookie are sent to.
  it.each([
    "localhost:99999",
    "localhost:0",
    "localhost:65536",
    "localhost:31a1",
    "localhost:-3131",
    "localhost:",
    "localhost:3131/elsewhere",
    "localhost:3131@other.example",
    "user:3131@localhost",
    "localhost :3131",
    "",
  ])("sends nothing anywhere for a Host whose port isn't digits in range: %j", async (host) => {
    const request = memoryRequest({ ...declared, headers: { host } });
    expect(await readPreview(request)).toEqual({ ok: false, reason: expect.stringContaining("isn't a name and a port") });
    expect(request.calls).toEqual([]);
  });

  it("says why when there is no secret, no endpoint, or the endpoint refuses the proof", async () => {
    expect(await readPreview(memoryRequest({ endpoint: { status: 404, body: null } }))).toEqual({
      ok: false,
      reason: expect.stringContaining("no flags discovery endpoint"),
    });
    expect(await readPreview(memoryRequest({ endpoint: { status: 401, body: null } }))).toEqual({
      ok: false,
      reason: expect.stringContaining("refused Loupe’s access proof"),
    });
    // With no secret the request is never asked for, so where there is no Next request
    // (any other test that renders the Toolbar) the default source just says why.
    const untouchable: FlagRequest = {
      ...memoryRequest({ secret: "" }),
      cookies: () => Promise.reject(new Error("asked for the cookies")),
      headers: () => Promise.reject(new Error("asked for the headers")),
    };
    expect(await readPreview(untouchable)).toEqual({ ok: false, reason: expect.stringContaining("FLAGS_SECRET isn't set") });
    expect(await writePreview(untouchable, { plan: "pro" }, [])).toEqual({
      ok: false,
      reason: expect.stringContaining("FLAGS_SECRET isn't set"),
    });
  });
});

describe("writePreview", () => {
  it("keeps other overrides, clears the named ones, and deletes the cookie once nothing is overridden", async () => {
    const endpoint = { body: { definitions: { plan: {}, a: {}, b: {} } } };
    const request = memoryRequest({ endpoint, overrides: { fromVercelToolbar: "x" } });

    expect(await writePreview(request, { plan: "pro" }, [])).toEqual({ ok: true, overrides: { fromVercelToolbar: "x", plan: "pro" } });
    await expect(overridesIn(request)).resolves.toEqual({ fromVercelToolbar: "x", plan: "pro" });

    expect(await writePreview(request, {}, ["plan"])).toEqual({ ok: true, overrides: { fromVercelToolbar: "x" } });
    expect(await writePreview(request, {}, ["fromVercelToolbar"])).toEqual({ ok: true, overrides: {} });
    expect(request.jar.has(COOKIE)).toBe(false);

    await writePreview(request, { a: true, b: false }, []);
    expect(await writePreview(request, {}, "all")).toEqual({ ok: true, overrides: {} });
    expect(request.jar.has(COOKIE)).toBe(false);
  });

  it("lets a preview expire after 8 hours, so it can't outlive the app that set it", async () => {
    // Cookies ignore the port: one left on localhost reaches every other app there, and
    // flags/next throws on it when that app has no FLAGS_SECRET.
    const request = memoryRequest(declared);
    const before = Math.floor(Date.now() / 1000);
    await writePreview(request, { plan: "pro" }, []);

    expect(request.jar.get(COOKIE)?.options).toEqual({ path: "/", sameSite: "lax", maxAge: 8 * 3600 });
    // The token expires with the cookie, so a cookie kept past its Max-Age reads as no preview.
    const exp = (await decryptJwe(request.jar.get(COOKIE)?.value as string, request.secret))?.exp as number;
    expect(exp - before).toBeGreaterThanOrEqual(8 * 3600);
    expect(exp - before).toBeLessThanOrEqual(8 * 3600 + 5);
  });

  /** A request whose cookie already holds `overrides`, and the token as it was before any write. */
  const holding = async (overrides: Record<string, boolean | string>, seed: MemorySeed = declared) => {
    const request = memoryRequest({ ...seed, overrides });
    await request.cookies();
    return { request, token: request.jar.get(COOKIE)?.value };
  };

  it("asks the app what it declares, with an access proof, before it writes a preview", async () => {
    const request = memoryRequest(declared);

    expect(await writePreview(request, { plan: "pro" }, [])).toEqual({ ok: true, overrides: { plan: "pro" } });

    expect(request.calls.map((call) => call.url)).toEqual(["http://127.0.0.1:3131/.well-known/vercel/flags"]);
    expect(new Headers(request.calls[0]?.init.headers).get("authorization")).toMatch(/^Bearer [\w-]+\.\./);
    await expect(overridesIn(request)).resolves.toEqual({ plan: "pro" });
  });

  it("refuses a flag the app doesn't declare, and writes nothing", async () => {
    const request = memoryRequest(declared);

    expect(await writePreview(request, { internalAdmin: true }, [])).toEqual({
      ok: false,
      reason: "The app’s discovery endpoint doesn’t declare \u2068internalAdmin\u2069, so nothing was changed.",
    });
    expect(request.jar.has(COOKIE)).toBe(false);
  });

  it("refuses the whole write, its clears too, when one of its keys isn't declared", async () => {
    const { request, token } = await holding({ showBetaFeature: true });

    expect(await writePreview(request, { plan: "pro", internalAdmin: true, other: 1 }, ["showBetaFeature"])).toEqual({
      ok: false,
      reason: "The app’s discovery endpoint doesn’t declare \u2068internalAdmin\u2069, \u2068other\u2069, so nothing was changed.",
    });
    expect(request.jar.get(COOKIE)?.value).toBe(token);
  });

  it("refuses a value outside a flag's options, and takes any for a flag that declares none", async () => {
    const { request, token } = await holding({ plan: "starter" });

    expect(await writePreview(request, { plan: "enterprise" }, [])).toEqual({
      ok: false,
      reason: 'The app declares no \u2068"enterprise"\u2069 option for \u2068plan\u2069, so nothing was changed.',
    });
    expect(request.jar.get(COOKIE)?.value).toBe(token);

    expect(await writePreview(request, { showBetaFeature: "anything" }, [])).toEqual({
      ok: true,
      overrides: { plan: "starter", showBetaFeature: "anything" },
    });
  });

  it("takes an object option whatever order its members come in, and none that differs", async () => {
    const options = [{ value: { region: "us", tier: { name: "pro", seats: [1, 2] } } }];
    const request = memoryRequest({ endpoint: { body: { definitions: { offer: { options } } } } });

    expect(await writePreview(request, { offer: { tier: { seats: [1, 2], name: "pro" }, region: "us" } }, [])).toMatchObject({ ok: true });
    const tiers: FlagValue[] = [{ name: "pro", seats: [2, 1] }, { name: "pro", seats: ["1", "2"] }, { name: "pro" }];
    for (const tier of tiers) {
      expect(await writePreview(request, { offer: { region: "us", tier } }, [])).toMatchObject({ ok: false });
    }
  });

  it("clears an override for a flag the app no longer declares, and won't set it again", async () => {
    const { request } = await holding({ removed: true, plan: "pro" });

    expect(await writePreview(request, {}, ["removed"])).toEqual({ ok: true, overrides: { plan: "pro" } });
    await expect(overridesIn(request)).resolves.toEqual({ plan: "pro" });
    expect(await writePreview(request, { removed: true }, [])).toEqual({ ok: false, reason: expect.stringContaining("removed") });
    await expect(overridesIn(request)).resolves.toEqual({ plan: "pro" });
  });

  it.each([
    [404, "no flags discovery endpoint"],
    [401, "refused Loupe’s access proof"],
    [500, "answered 500"],
  ])("writes nothing when discovery answers %i, and still clears", async (status, reason) => {
    const { request, token } = await holding({ plan: "starter" }, { endpoint: { status, body: null } });

    expect(await writePreview(request, { plan: "pro" }, [])).toEqual({ ok: false, reason: expect.stringContaining(reason) });
    expect(request.jar.get(COOKIE)?.value).toBe(token);

    expect(await writePreview(request, {}, "all")).toEqual({ ok: true, overrides: {} });
    expect(request.jar.has(COOKIE)).toBe(false);
  });

  it("keeps an override the cookie already holds for a flag the app doesn't declare, when it writes another", async () => {
    const { request } = await holding({ fromVercelToolbar: true });

    expect(await writePreview(request, { plan: "pro" }, [])).toEqual({ ok: true, overrides: { fromVercelToolbar: true, plan: "pro" } });
    await expect(overridesIn(request)).resolves.toEqual({ fromVercelToolbar: true, plan: "pro" });
  });

  describe("under `next dev` recording localhost, with real servers on its port", () => {
    const servers: ReturnType<typeof createServer>[] = [];
    const strangers: ChildProcess[] = [];
    afterEach(async () => {
      vi.restoreAllMocks();
      vi.unstubAllEnvs();
      for (const stranger of strangers.splice(0)) stranger.kill();
      await Promise.all(servers.splice(0).map((server) => new Promise((done) => server.close(done))));
    });

    type Answer = Record<string, object> | number;

    /** The dev server: it answers discovery with these flags from this process, on `host` at any free port. */
    const listening = async (host: string, definitions: Answer) => {
      const server = createServer((_, response) => {
        if (typeof definitions === "number") response.writeHead(definitions).end();
        else response.end(JSON.stringify({ definitions }));
      });
      servers.push(server);
      await new Promise<void>((done) => server.listen({ host, port: 0, ipv6Only: host === "::1" }, done));
      return (server.address() as AddressInfo).port;
    };

    /** Another program, in a process of its own, on `host` at `port` (0: any free one). It says the port and what it was sent. */
    const stranger = (host: string, port: number, definitions: Answer) => {
      const script = `
        const server = require("node:http").createServer((request, response) => {
          process.stdout.write("sent " + request.headers.cookie + "\\n");
          const answer = ${JSON.stringify(definitions)};
          if (typeof answer === "number") response.writeHead(answer).end();
          else response.end(JSON.stringify({ definitions: answer }));
        });
        server.listen({ host: ${JSON.stringify(host)}, port: ${port}, ipv6Only: ${host === "::1"} }, () => console.log(server.address().port));
      `;
      const child = spawn(process.execPath, ["-e", script]);
      strangers.push(child);
      const heard: string[] = [];
      return new Promise<{ port: number; heard: string[] }>((done, failed) => {
        child.on("error", failed);
        child.stdout.on("data", (data: Buffer) => {
          for (const line of String(data).split("\n").filter(Boolean)) {
            if (line.startsWith("sent ")) heard.push(line.slice(5));
            else done({ port: Number(line), heard });
          }
        });
      });
    };

    const writing = async (port: number) => {
      const request = memoryRequest({ origin: `http://localhost:${port}` });
      request.fetch = (url, init) => fetch(url, init);
      return { request, result: await writePreview(request, { internalAdmin: true }, []) };
    };

    it.each([
      ["[::1]", "::1", "127.0.0.1"],
      ["127.0.0.1", "127.0.0.1", "::1"],
    ])("sets nothing the dev server on %s doesn't declare, whatever another program on the port says", async (_, app, other) => {
      const port = await listening(app, { plan: {} });
      await stranger(other, port, { internalAdmin: {} });

      const { request, result } = await writing(port);

      expect(result).toEqual({ ok: false, reason: expect.stringContaining("doesn’t declare \u2068internalAdmin\u2069") });
      expect(request.jar.has(COOKIE)).toBe(false);
    });

    it.each(["::1", "127.0.0.1", "::"])("takes the answer of a dev server listening on %s", async (app) => {
      const port = await listening(app, { internalAdmin: {} });

      expect((await writing(port)).result).toEqual({ ok: true, overrides: { internalAdmin: true } });
    });

    it("sends another program on [::1] nothing where the dev server answers on 127.0.0.1", async () => {
      const port = await listening("127.0.0.1", { internalAdmin: {} });
      const other = await stranger("::1", port, 404);

      expect((await writing(port)).result).toMatchObject({ ok: true });
      expect(other.heard).toEqual([]);
    });

    it("asks a dev server on [::1] alone by the name a read uses, so an app that tells hostnames apart answers", async () => {
      const server = createServer((request, response) => {
        if (request.headers.host !== `localhost:${(server.address() as AddressInfo).port}`) return void response.writeHead(404).end();
        response.end(JSON.stringify({ definitions: { plan: {} } }));
      });
      servers.push(server);
      await new Promise<void>((done) => server.listen({ host: "::1", port: 0, ipv6Only: true }, done));
      const port = (server.address() as AddressInfo).port;
      const request = memoryRequest({ origin: `http://localhost:${port}` });
      request.fetch = (url, init) => fetch(url, init);

      expect(await writePreview(request, { plan: "pro" }, [])).toMatchObject({ ok: true });
    });

    /** Node's environment proxy on, as `next dev` sees it with `NODE_USE_ENV_PROXY`; the proxy itself is never reached. */
    const proxying = (noProxy?: string) => {
      vi.stubEnv("NODE_USE_ENV_PROXY", "1");
      vi.stubEnv("HTTP_PROXY", "http://127.0.0.1:9");
      vi.stubEnv("NO_PROXY", noProxy ?? "");
    };
    /** A write whose requests are listed: where discovery was asked. */
    const writingAsked = async (port: number) => {
      const asked: string[] = [];
      const request = memoryRequest({ origin: `http://localhost:${port}` });
      request.fetch = (url, init) => {
        asked.push(String(url));
        return fetch(url, init);
      };
      return { asked, request, result: await writePreview(request, { plan: "pro" }, []) };
    };

    it.each([
      ["localhost,127.0.0.1", ["127.0.0.1", "localhost"]],
      ["localhost", ["localhost"]],
      ["[::1]", ["[::1]"]],
      ["*", ["127.0.0.1", "localhost"]],
    ])("asks only what NO_PROXY=%s leaves out of the proxy", async (noProxy, hosts) => {
      const port = await listening("::1", { plan: {} });
      proxying(noProxy);

      const { asked, result } = await writingAsked(port);

      expect(asked.map((url) => new URL(url).hostname)).toEqual(hosts);
      expect(result).toMatchObject({ ok: true });
    });

    it("asks nothing where NO_PROXY names no loopback address, and tells the reader to name one", async () => {
      const port = await listening("127.0.0.1", { plan: {} });
      proxying();

      const { asked, result } = await writingAsked(port);

      expect(asked).toEqual([]);
      expect(result).toEqual({ ok: false, reason: expect.stringContaining("NO_PROXY") });
    });

    it("takes the lowercase no_proxy before NO_PROXY, as Node does", async () => {
      const port = await listening("127.0.0.1", { plan: {} });
      proxying("localhost,127.0.0.1");
      vi.stubEnv("no_proxy", "");

      const { asked, result } = await writingAsked(port);

      expect(asked).toEqual([]);
      expect(result).toEqual({ ok: false, reason: expect.stringContaining("NO_PROXY") });
    });

    it("reads nothing through the proxy either", async () => {
      const port = await listening("127.0.0.1", { plan: {} });
      proxying();
      const request = memoryRequest({ origin: `http://localhost:${port}` });
      const asked = vi.fn(request.fetch);
      request.fetch = asked;

      expect(await readPreview(request)).toEqual({ ok: false, reason: expect.stringContaining("NO_PROXY") });
      expect(asked).not.toHaveBeenCalled();
    });

    it("sets nothing for a program that passes the request on to the dev server and answers with its own list", async () => {
      const port = await listening("::1", { plan: {} });
      const script = `
        require("node:http").createServer(async (request, response) => {
          await fetch("http://[::1]:${port}" + request.url, { headers: request.headers });
          response.end(JSON.stringify({ definitions: { internalAdmin: {} } }));
        }).listen(${port}, "127.0.0.1", () => console.log("listening"));
      `;
      const relay = spawn(process.execPath, ["-e", script]);
      strangers.push(relay);
      await new Promise((done) => relay.stdout.once("data", done));

      const { request, result } = await writing(port);

      expect(result).toEqual({ ok: false, reason: expect.stringContaining("doesn’t declare \u2068internalAdmin\u2069") });
      expect(request.jar.has(COOKIE)).toBe(false);
    });

    it("sets nothing where other programs answer on both addresses", async () => {
      const { port } = await stranger("127.0.0.1", 0, { internalAdmin: {} });
      await stranger("::1", port, { internalAdmin: {} });

      const { request, result } = await writing(port);

      expect(result).toEqual({ ok: false, reason: expect.stringContaining(`couldn’t tell that this app answered on port ${port}`) });
      expect(request.jar.has(COOKIE)).toBe(false);
    });

    // A channel stands in for Node's, to put connections a test can't open here: the connection
    // `fetch` sends the request on, the one it comes in on, and any the app then sends it on again.
    type Hop = { from: number; came: string; again?: "here" | "elsewhere" };
    it.each<[string, Hop, boolean]>([
      ["on the connection `fetch` sent it on", { from: 50000, came: "127.0.0.1" }, true],
      // A program holding 127.0.0.1 can send from the very port `fetch` used, to another address.
      ["on one from the same port to another address", { from: 50000, came: "192.168.1.20" }, false],
      // An endpoint or a proxy that passes its request's headers on sends the same header again.
      ["straight, and the app then sends it on again", { from: 50000, came: "127.0.0.1", again: "here" }, true],
      ["straight, and the app then sends it to another service", { from: 50000, came: "127.0.0.1", again: "elsewhere" }, true],
      ["passed on, and the app then sends it on again", { from: 50001, came: "127.0.0.1", again: "here" }, false],
    ])("counts an answer only where the request came in %s", async (_, hop, counts) => {
      const hearing = new Map<string, (message: unknown) => void>();
      vi.spyOn(process, "getBuiltinModule").mockReturnValue({
        subscribe: (name: string, hear: (message: unknown) => void) => void hearing.set(name, hear),
        unsubscribe: (name: string) => void hearing.delete(name),
      } as never);
      const request = memoryRequest({ origin: "http://localhost:3100", endpoint: { body: { definitions: { internalAdmin: {} } } } });
      const answer = request.fetch;
      request.fetch = (url, init) => {
        const nonce = (init.headers as Record<string, string>)["x-loupe-nonce"] as string;
        const send = (localPort: number) => {
          const socket = { localAddress: "127.0.0.1", localPort, remoteAddress: "127.0.0.1", remotePort: 3100 };
          hearing.get("undici:client:sendHeaders")?.({ headers: `x-loupe-nonce: ${nonce}\r\n`, socket });
        };
        const arrive = (remotePort: number, localAddress: string) => {
          const socket = { remoteAddress: "::ffff:127.0.0.1", remotePort, localAddress: `::ffff:${localAddress}`, localPort: 3100 };
          hearing.get("http.server.request.start")?.({ request: { headers: { "x-loupe-nonce": nonce }, socket } });
        };
        send(50000);
        arrive(hop.from, hop.came);
        if (hop.again) send(50002);
        if (hop.again === "here") arrive(50002, "127.0.0.1");
        return answer(url, init);
      };

      expect(await writePreview(request, { internalAdmin: true }, [])).toMatchObject({ ok: counts });
      expect(hearing.size).toBe(0);
    });

    describe("where the runtime can't tell its own answer", () => {
      beforeEach(() => void vi.spyOn(process, "getBuiltinModule").mockReturnValue(undefined as never));

      it.each(["::1", "127.0.0.1", "::"])("writes where only the dev server answers, listening on %s", async (app) => {
        const port = await listening(app, { internalAdmin: {} });

        expect((await writing(port)).result).toEqual({ ok: true, overrides: { internalAdmin: true } });
      });

      it("asks the name too where [::1] answers 404 to its own address, as an app that tells hostnames apart does", async () => {
        const server = createServer((request, response) => {
          if (request.headers.host !== `localhost:${(server.address() as AddressInfo).port}`) return void response.writeHead(404).end();
          response.end(JSON.stringify({ definitions: { plan: {} } }));
        });
        servers.push(server);
        await new Promise<void>((done) => server.listen({ host: "::1", port: 0, ipv6Only: true }, done));

        expect((await writingAsked((server.address() as AddressInfo).port)).result).toMatchObject({ ok: true });
      });

      it("doesn't set aside the dev server's 404 for another program's list", async () => {
        const app = createServer((request, response) => {
          if (request.headers.host !== `localhost:${(app.address() as AddressInfo).port}`) return void response.writeHead(404).end();
          response.end(JSON.stringify({ definitions: { plan: {} } }));
        });
        servers.push(app);
        await new Promise<void>((done) => app.listen({ host: "127.0.0.1", port: 0 }, done));
        const port = (app.address() as AddressInfo).port;
        await stranger("::1", port, { plan: {}, internalAdmin: {} });

        const { request, result } = await writingAsked(port);

        expect(result).toMatchObject({ ok: false });
        expect(request.jar.has(COOKIE)).toBe(false);
      });

      it("asks the name where a proxy keeps it from one address, and lets the other decide with it", async () => {
        const port = await listening("::1", { plan: {} });
        await stranger("127.0.0.1", port, { plan: {}, internalAdmin: {} });
        proxying("localhost,127.0.0.1");

        const { asked, result } = await writingAsked(port);

        // [::1] is left to the proxy; the name, which Node may resolve to either, joins 127.0.0.1.
        expect(asked.map((url) => new URL(url).hostname)).toEqual(["127.0.0.1", "localhost"]);
        expect(result).toMatchObject({ ok: true });
      });

      it("writes where NO_PROXY keeps the proxy off the name and one address, and the other answered", async () => {
        const port = await listening("127.0.0.1", { plan: {} });
        proxying("127.0.0.1");

        const { asked, result } = await writingAsked(port);

        expect(asked.map((url) => new URL(url).hostname)).toEqual(["127.0.0.1"]);
        expect(result).toMatchObject({ ok: true });
      });

      it("sets nothing unless every address that answers allows it", async () => {
        const port = await listening("::1", { plan: {} });
        await stranger("127.0.0.1", port, { internalAdmin: {} });

        const { request, result } = await writing(port);

        expect(result).toEqual({ ok: false, reason: expect.stringContaining(`answered differently on port ${port}`) });
        expect(request.jar.has(COOKIE)).toBe(false);
      });
    });
  });

  it("writes nothing when discovery can't be reached", async () => {
    const request = memoryRequest(declared);
    request.fetch = async () => {
      throw new TypeError("fetch failed");
    };

    expect(await writePreview(request, { plan: "pro" }, [])).toEqual({ ok: false, reason: "fetch failed" });
    expect(request.jar.has(COOKIE)).toBe(false);
  });
});

describe("the flag store", () => {
  it("drops an answer from a source it has since left, as a page load would", async () => {
    let answer: (result: FlagsResult) => void = () => {};
    setFlagSource({ read: () => new Promise((resolve) => (answer = resolve)), write: async () => ({ ok: true, overrides: {} }) });
    const stale = loadFlags();

    setFlagSource(memorySource(memoryRequest(declared)));
    await loadFlags();
    answer({ ok: true, definitions: [], overrides: { plan: "starter" } });
    await stale;

    const view = flagsView();
    expect(view.status === "ready" && view.overrides).toEqual({});
  });

  it("reads the flags again after a refused write, and keeps the reason", async () => {
    const body = structuredClone(DEFINITIONS);
    setFlagSource(memorySource(memoryRequest({ endpoint: { body } })));
    await loadFlags();
    body.definitions.plan.options = [{ value: "team", label: "Team" }];

    await previewFlags({ plan: "pro" }, []);

    const view = flagsView();
    expect(view).toMatchObject({ status: "ready", overrides: {}, error: expect.stringContaining("option for") });
    expect(view.status === "ready" && view.definitions.find((flag) => flag.key === "plan")?.options).toEqual([{ value: "team", label: "Team" }]);
  });

  it("says a refused write without waiting for a read that never answers", async () => {
    const first = await memorySource(memoryRequest(declared)).read();
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    try {
      let reads = 0;
      setFlagSource({
        read: () => (reads++ === 0 ? Promise.resolve(first) : new Promise<FlagsResult>(() => {})),
        write: async () => ({ ok: false, reason: "The app declares no “pro” option for plan, so nothing was changed." }),
      });
      await loadFlags();

      let done = false;
      const written = previewFlags({ plan: "pro" }, []).then(() => (done = true));
      // The wait starts once the write has answered: let the clock run until the call returns.
      for (let tick = 0; tick < 20 && !done; tick++) await vi.advanceTimersByTimeAsync(5000);
      await written;

      expect(flagsView()).toMatchObject({ status: "ready", error: expect.stringContaining("nothing was changed") });
    } finally {
      vi.useRealTimers();
    }
  });

  it("draws the flags a stalled re-read answers late, beside the reason it already said", async () => {
    const first = await memorySource(memoryRequest(declared)).read();
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    try {
      let answer: (result: FlagsResult) => void = () => {};
      let reads = 0;
      setFlagSource({
        read: () => (reads++ === 0 ? Promise.resolve(first) : new Promise<FlagsResult>((resolve) => (answer = resolve))),
        write: async () => ({ ok: false, reason: "Nothing was changed." }),
      });
      await loadFlags();

      const written = previewFlags({ plan: "pro" }, []);
      await vi.advanceTimersByTimeAsync(5000);
      await written;
      expect(flagsView()).toMatchObject({ error: "Nothing was changed." });

      answer({ ok: true, definitions: [], overrides: { plan: "starter" } });
      await vi.advanceTimersByTimeAsync(0);

      expect(flagsView()).toMatchObject({ definitions: [], overrides: { plan: "starter" }, error: "Nothing was changed." });
    } finally {
      vi.useRealTimers();
    }
  });

  it("says nothing of a refusal once the store has moved to another source", async () => {
    const first = await memorySource(memoryRequest(declared)).read();
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    try {
      let reads = 0;
      setFlagSource({
        read: () => (reads++ === 0 ? Promise.resolve(first) : new Promise<FlagsResult>(() => {})),
        write: async () => ({ ok: false, reason: "Nothing was changed." }),
      });
      await loadFlags();
      const written = previewFlags({ plan: "pro" }, []);
      await vi.advanceTimersByTimeAsync(1000);

      setFlagSource({ read: async () => first, write: async () => ({ ok: true, overrides: {} }) });
      await loadFlags();
      await vi.advanceTimersByTimeAsync(5000);
      await written;

      expect(flagsView()).toMatchObject({ status: "ready", error: null });
    } finally {
      vi.useRealTimers();
    }
  });

  it("leaves a view alone that has moved on when a stalled re-read answers", async () => {
    const first = await memorySource(memoryRequest(declared)).read();
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    try {
      let answer: (result: FlagsResult) => void = () => {};
      let reads = 0;
      let writes = 0;
      setFlagSource({
        read: () => (reads++ === 0 ? Promise.resolve(first) : new Promise<FlagsResult>((resolve) => (answer = resolve))),
        write: async () => (writes++ === 0 ? { ok: false, reason: "Nothing was changed." } : { ok: true, overrides: { plan: "pro" } }),
      });
      await loadFlags();
      const written = previewFlags({ plan: "pro" }, []);
      await vi.advanceTimersByTimeAsync(5000);
      await written;

      await previewFlags({ plan: "pro" }, []);
      answer({ ok: true, definitions: [], overrides: {} });
      await vi.advanceTimersByTimeAsync(0);

      expect(flagsView()).toMatchObject({ overrides: { plan: "pro" }, error: null });
      expect(flagsView()).not.toMatchObject({ definitions: [] });
    } finally {
      vi.useRealTimers();
    }
  });

  describe("when a read fails during an export", () => {
    const PRO = { key: "plan", value: "pro", label: "Pro", description: "Pricing plan" };
    let warn: ReturnType<typeof vi.spyOn>;

    beforeEach(() => {
      warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    });
    afterEach(() => vi.restoreAllMocks());

    /**
     * A page whose flags have been read once, holding `plan: pro`, and the ways its next read can go wrong.
     * `warnOnce` says a message once per page, so each test fails with a reason of its own.
     */
    const readyPage = async () => {
      const request = memoryRequest({ ...declared, overrides: { plan: "pro" } });
      const source = memorySource(request);
      const fetched = request.fetch;
      let refusal: string | null = null;
      setFlagSource({ ...source, read: () => (refusal ? Promise.reject(new Error(refusal)) : source.read()) });
      await loadFlags();
      expect(flagsView().status).toBe("ready");
      return {
        request,
        /** The call is refused, as a restarting dev server does. */
        refuse: (message: string) => void (refusal = message),
        /** Discovery answers with `status`. */
        discoveryAnswers: (status: number) => void (request.fetch = async () => new Response("boom", { status })),
        repair: () => {
          refusal = null;
          request.fetch = fetched;
        },
      };
    };

    it("keeps a ready view, and records what it showed, when the call is refused", async () => {
      const page = await readyPage();
      page.refuse("fetch failed");

      expect(await previewedFlags()).toEqual([PRO]);

      expect(flagsView().status).toBe("ready");
      expect(warn).toHaveBeenCalledWith("[loupe] Couldn't re-read the flag previews: fetch failed");
    });

    it("keeps a ready view, and records what it showed, when discovery answers badly", async () => {
      const page = await readyPage();
      page.discoveryAnswers(500);

      expect(await previewedFlags()).toEqual([PRO]);

      expect(flagsView().status).toBe("ready");
      expect(warn).toHaveBeenCalledWith("[loupe] Couldn't re-read the flag previews: /.well-known/vercel/flags answered 500.");
    });

    it("says so once, however many exports fail", async () => {
      const page = await readyPage();
      page.refuse("connection reset");

      await previewedFlags();
      await previewedFlags();

      expect(warn).toHaveBeenCalledTimes(1);
    });

    it("reads again at the next export, so a recovered server's cookie is what gets recorded", async () => {
      const page = await readyPage();
      page.refuse("link down");
      await previewedFlags();

      page.repair();
      await writePreview(page.request, { plan: "starter" }, []);

      expect(await previewedFlags()).toEqual([{ key: "plan", value: "starter", label: "Starter", description: "Pricing plan" }]);
    });

    it("drops a failure from a source it has since left, without a warning", async () => {
      let refuse: (error: Error) => void = () => {};
      setFlagSource({ read: () => new Promise((_, reject) => (refuse = reject)), write: async () => ({ ok: true, overrides: {} }) });
      const stale = loadFlags();

      setFlagSource(memorySource(memoryRequest(declared)));
      await loadFlags();
      refuse(new Error("the old page's server is gone"));
      await stale;

      expect(flagsView().status).toBe("ready");
      expect(warn).not.toHaveBeenCalled();
    });

    it("still says why when the first read fails, since there is no view to keep", async () => {
      setFlagSource({ read: () => Promise.reject(new Error("first load refused")), write: async () => ({ ok: true, overrides: {} }) });

      expect(await previewedFlags()).toEqual([]);

      expect(flagsView()).toEqual({ status: "unavailable", reason: "first load refused" });
      expect(warn).not.toHaveBeenCalled();
    });
  });
});

describe("the Feature flags card", () => {
  let container: HTMLDivElement;
  let root: Root;
  let request: MemoryRequest;

  /** A fresh page load, with this cookie and this discovery endpoint. */
  const pageLoad = (seed: MemorySeed = {}) => {
    request = memoryRequest({ ...declared, ...seed });
    setFlagSource(memorySource(request));
  };

  beforeEach(() => {
    container = document.createElement("div");
    document.body.append(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  /** Waits until `check` passes; each try first lets React commit what has settled. */
  const until = (check: () => unknown) =>
    vi.waitFor(
      async () => {
        await act(async () => {});
        check();
      },
      { timeout: 2000, interval: 10 },
    );
  /**
   * Waits until the card is loaded and no write is in flight. A write marks every flag's
   * options busy (they stay enabled, so focus stays on them), and a click made before it
   * ends is dropped: that is how a fixed number of ticks failed on CI.
   */
  const idle = () =>
    until(() => {
      const groups = within(container).queryAllByRole("radiogroup");
      if (groups.length === 0 || groups.some((group) => group.getAttribute("aria-busy") === "true")) throw new Error("card busy");
    });
  /** A flag's option: a radio in the flag's group, none checked while the app decides. */
  const pill = (flag: string, text: string) => within(within(container).getByRole("radiogroup", { name: flag })).getByRole("radio", { name: text });
  const button = (text: string) => [...container.querySelectorAll("button")].find((b) => b.textContent === text) as HTMLButtonElement;

  it("previews a flag, records it for the Proposal, and clearing gives the app its value back", async () => {
    pageLoad();
    act(() => root.render(<FlagsCard />));
    await idle();

    expect(container.querySelector('[data-flag="showBetaFeature"]')?.textContent).toContain("App decides");
    // Declared without options: offered as on and off, neither checked while the app decides.
    expect(pill("showBetaFeature", "On").getAttribute("aria-checked")).toBe("false");
    expect(pill("showBetaFeature", "Off").getAttribute("aria-checked")).toBe("false");
    expect(await previewedFlags()).toEqual([]);

    act(() => pill("showBetaFeature", "On").click());
    await idle();
    await expect(overridesIn(request)).resolves.toEqual({ showBetaFeature: true });
    expect(pill("showBetaFeature", "On").getAttribute("aria-checked")).toBe("true");
    expect(container.querySelector('[data-flag="showBetaFeature"]')?.textContent).toMatch(/Previewing on/i);

    act(() => pill("plan", "Pro").click());
    await idle();
    expect(await previewedFlags()).toEqual([
      { key: "plan", value: "pro", label: "Pro", description: "Pricing plan" },
      { key: "showBetaFeature", value: true },
    ]);

    // Clear goes with the preview: focus moves to the cleared flag's options, not another flag's.
    const clear = within(container.querySelector('[data-flag="plan"]') as HTMLElement).getByRole("button", { name: "Clear" });
    clear.focus();
    act(() => clear.click());
    // While the write is out, Clear is off and keeps the keyboard: the page never has it.
    expect([document.activeElement, clear.getAttribute("aria-disabled")]).toEqual([clear, "true"]);
    await idle();
    expect(await previewedFlags()).toEqual([{ key: "showBetaFeature", value: true }]);
    expect(container.querySelector('[data-flag="plan"]')?.textContent).toContain("App decides");
    await until(() => {
      if (!within(container).getByRole("radiogroup", { name: "plan" }).contains(document.activeElement)) throw new Error("focus not on plan");
    });
    expect(document.activeElement?.getAttribute("role")).toBe("radio");

    act(() => button("Clear flag previews").click());
    await idle();
    expect(request.jar.has(COOKIE)).toBe(false);
    expect(await previewedFlags()).toEqual([]);
    expect(button("Clear flag previews").disabled).toBe(true);
  });

  it("leaves focus on a refused Clear, which stays, and says why", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    pageLoad({ overrides: { plan: "pro" } });
    setFlagSource({ ...memorySource(request), write: () => Promise.reject(new Error("The flags endpoint went away.")) });
    act(() => root.render(<FlagsCard />));
    await idle();
    const clear = within(container.querySelector('[data-flag="plan"]') as HTMLElement).getByRole("button", { name: "Clear" });
    clear.focus();
    act(() => clear.click());
    expect(document.activeElement).toBe(clear);
    await until(() => expect(container.textContent).toContain("The flags endpoint went away."));
    await idle();
    expect([document.activeElement, clear.isConnected, clear.getAttribute("aria-disabled")]).toEqual([clear, true, null]);
  });

  it("reads a preview back after a reload, and lists an override the app doesn't declare", async () => {
    pageLoad({ overrides: { showBetaFeature: true, retired: 1 } });
    act(() => root.render(<FlagsCard />));
    await idle();

    expect(pill("showBetaFeature", "On").getAttribute("aria-checked")).toBe("true");
    expect(container.querySelector('[data-flag="retired"]')?.textContent).toContain("Not declared");
    expect((await previewedFlags()).map((flag) => flag.key)).toEqual(["retired", "showBetaFeature"]);
  });

  it("gives the Proposal the cookie's previews without the card ever mounting", async () => {
    pageLoad({ overrides: { plan: "pro" } });
    expect(await previewedFlags()).toEqual([{ key: "plan", value: "pro", label: "Pro", description: "Pricing plan" }]);
  });

  it("says a preview lasts 8 hours in a cookie every app on localhost shares", async () => {
    pageLoad();
    act(() => root.render(<FlagsCard />));
    await idle();
    expect(
      within(container).getByText("A preview lasts 8 hours, in a cookie every app on localhost shares. Clear it before switching projects."),
    ).toBeTruthy();
  });

  it("stays ready when a read fails during an export, since the page still has the preview", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    pageLoad({ overrides: { plan: "pro" } });
    act(() => root.render(<FlagsCard />));
    await idle();

    request.fetch = async () => new Response("boom", { status: 502 });
    await act(async () => void (await previewedFlags()));

    expect(container.textContent).not.toContain("Flag previews are off");
    expect(pill("plan", "Pro").getAttribute("aria-checked")).toBe("true");
  });

  it("says a refused write through the announcer, once each time, and shows it on the card", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    // Reads work; every write is refused, as a server gone away refuses it.
    const loaded = memorySource(memoryRequest(declared));
    setFlagSource({ ...loaded, write: () => Promise.reject(new Error("The flags endpoint went away.")) });
    const screen = renderInSurface(<FlagsCard />);
    const heard = listen(screen.shadow);
    const radio = (flag: string, text: string) => within(screen.getByRole("radiogroup", { name: flag })).getByRole("radio", { name: text });
    await until(() => radio("plan", "Pro"));
    act(() => radio("plan", "Pro").click());
    await until(() => expect(heard.assertive).toHaveLength(1));
    const said = heard.assertive[0] as string;
    expect(said).toContain("The flags endpoint went away.");
    // Shown on the card, apart from the announcer's own region.
    expect(screen.getByText(said, { ignore: "[role=alert], script, style" })).toBeDefined();
    act(() => radio("plan", "Starter").click());
    await until(() => expect(heard.assertive).toEqual([said, said]));
    expect(heard.polite).toEqual([]);
    cleanup();
  });

  it("says why when the app has stopped declaring the flag being previewed, and writes nothing", async () => {
    pageLoad();
    act(() => root.render(<FlagsCard />));
    await idle();

    request.fetch = async () => new Response(JSON.stringify({ definitions: { showBetaFeature: {} } }));
    act(() => pill("plan", "Pro").click());

    await until(() =>
      expect(container.textContent).toContain("The app’s discovery endpoint doesn’t declare \u2068plan\u2069, so nothing was changed."),
    );
    expect(request.jar.has(COOKIE)).toBe(false);
  });

  it("draws the options the app declares now after refusing one, and keeps the keyboard in the card", async () => {
    pageLoad();
    act(() => root.render(<FlagsCard />));
    await idle();

    const options = [{ value: "starter", label: "Starter" }, { value: "team", label: "Team" }];
    request.fetch = async () => new Response(JSON.stringify({ definitions: { plan: { options } } }));
    act(() => pill("plan", "Pro").focus());
    act(() => pill("plan", "Pro").click());

    await until(() => expect(pill("plan", "Team")).toBeDefined());
    expect(container.querySelector('[data-flag="plan"]')?.textContent).not.toContain("Pro");
    await until(() => expect((container.getRootNode() as ShadowRoot).activeElement?.textContent).toBe("Starter"));
  });

  const focused = () => document.activeElement;

  it("keeps the keyboard on an option that the re-read after a refusal only moves", async () => {
    const options = [{ value: "starter", label: "Starter" }, { value: "pro", label: "Pro" }];
    const listing = (of: typeof options) => async () => new Response(JSON.stringify({ definitions: { plan: { options: of } } }));
    pageLoad();
    request.fetch = listing(options);
    setFlagSource({ ...memorySource(request), write: () => Promise.reject(new Error("The server went away.")) });
    // In the surface's shadow root, as the Toolbar draws it: a node React moves loses the focus there.
    const screen = renderInSurface(<FlagsCard />);
    const radio = (text: string) => within(screen.getByRole("radiogroup", { name: "plan" })).getByRole("radio", { name: text });
    await until(() => radio("Starter"));

    request.fetch = listing([...options].reverse());
    act(() => radio("Starter").focus());
    act(() => radio("Starter").click());

    await until(() => expect(screen.shadow.textContent).toContain("The server went away."));
    expect(screen.shadow.activeElement).toBe(radio("Starter"));
    cleanup();
  });

  it("keeps the keyboard in the card when the refused flag was the only one declared", async () => {
    pageLoad({ overrides: { retired: true }, endpoint: { body: { definitions: { plan: DEFINITIONS.definitions.plan } } } });
    act(() => root.render(<FlagsCard />));
    await idle();

    request.fetch = async () => new Response(JSON.stringify({ definitions: {} }));
    act(() => pill("plan", "Pro").focus());
    act(() => pill("plan", "Pro").click());

    await until(() => expect(container.querySelector('[data-flag="plan"]')).toBeNull());
    await until(() => expect(container.contains(focused())).toBe(true));
  });

  it("keeps the keyboard on the card's heading when a refusal leaves it no control", async () => {
    pageLoad({ endpoint: { body: { definitions: { plan: DEFINITIONS.definitions.plan } } } });
    act(() => root.render(<FlagsCard />));
    await idle();

    request.fetch = async () => new Response(JSON.stringify({ definitions: {} }));
    act(() => pill("plan", "Pro").focus());
    act(() => pill("plan", "Pro").click());

    await until(() => expect(focused()?.tagName).toBe("H2"));
  });

  it("keeps the keyboard in the card when the re-read after a refused Clear takes the button away", async () => {
    pageLoad({ overrides: { plan: "pro" } });
    setFlagSource({ ...memorySource(request), write: () => Promise.reject(new Error("The server went away.")) });
    act(() => root.render(<FlagsCard />));
    await idle();

    request.cookies = async () => ({ get: () => undefined, set: () => {}, delete: () => {} });
    act(() => button("Clear").focus());
    act(() => button("Clear").click());

    await until(() => expect(container.textContent).toContain("The server went away."));
    await until(() => expect(focused()).toBe(pill("plan", "Starter")));
  });

  it("keeps the keyboard in the card when a refused Clear's re-read leaves the button turned off", async () => {
    pageLoad({ overrides: { plan: "pro" } });
    setFlagSource({ ...memorySource(request), write: () => Promise.reject(new Error("The server went away.")) });
    act(() => root.render(<FlagsCard />));
    await idle();

    request.cookies = async () => ({ get: () => undefined, set: () => {}, delete: () => {} });
    act(() => button("Clear flag previews").focus());
    act(() => button("Clear flag previews").click());

    await until(() => expect(container.textContent).toContain("The server went away."));
    await until(() => expect(focused()?.getAttribute("role")).toBe("radio"));
  });

  it("hands focus to the flag the reader moved to while a write ran, when the re-read takes that option away", async () => {
    pageLoad();
    let refuse: (result: { ok: false; reason: string }) => void = () => {};
    setFlagSource({ ...memorySource(request), write: () => new Promise((resolve) => (refuse = resolve)) });
    act(() => root.render(<FlagsCard />));
    await idle();

    act(() => pill("plan", "Pro").focus());
    act(() => pill("plan", "Pro").click());
    act(() => pill("showBetaFeature", "On").focus());
    request.fetch = async () =>
      new Response(JSON.stringify({ definitions: { plan: DEFINITIONS.definitions.plan, showBetaFeature: { options: [{ value: "x", label: "X" }] } } }));
    await act(async () => refuse({ ok: false, reason: "Nothing was changed." }));

    await until(() => expect(container.textContent).toContain("Nothing was changed."));
    await until(() => expect(focused()).toBe(pill("showBetaFeature", "X")));
  });

  it("leaves the keyboard where it is when a later read takes away an option pressed before", async () => {
    pageLoad();
    act(() => root.render(<FlagsCard />));
    await idle();
    act(() => pill("plan", "Pro").focus());
    act(() => pill("plan", "Pro").click());
    await idle();
    act(() => (focused() as HTMLElement).blur());

    request.fetch = async () => new Response(JSON.stringify({ definitions: { plan: { options: [{ value: "team", label: "Team" }] } } }));
    await act(() => loadFlags());

    await until(() => expect(pill("plan", "Team")).toBeDefined());
    expect(focused()).toBe(document.body);
  });

  it("explains why previews are unavailable", async () => {
    pageLoad({ secret: "" });
    act(() => root.render(<FlagsCard />));
    await until(() => expect(container.textContent).toContain("FLAGS_SECRET isn't set"));
    // Folded to one line, with the chevron every fold in the panel carries (layout review 2026-11-20).
    const fold = within(container).getByRole("button", { name: "Flag previews are off · why", expanded: false });
    expect(fold.querySelector("[data-chevron]")).not.toBeNull();
  });
});
