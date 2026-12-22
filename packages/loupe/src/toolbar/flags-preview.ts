// Feature-flag preview: reading and writing a preview against a request.
// Discovery sends an access proof to the Flags SDK's endpoint, and a preview is the
// encrypted `vercel-flag-overrides` cookie `flags/next` reads. A write asks discovery
// too: it sets only the flags the app declares.
//
// The request is a seam: the Toolbar's Server Actions pass Next's
// (`flags-server.ts`), and tests pass an in-memory one (`flags.fixture.ts`).
// Server only: the browser imports this module's types and nothing else.

import type { Socket } from "node:net";
import { accessProof, decryptOverrides, encryptOverrides } from "./flags-crypto.js";
import { PREVIEW_SECONDS } from "./flags-lifetime.js";
import { sameFlagValue } from "./flags-value.js";
import { isolate } from "./isolate.js";
import { parseHost } from "./server-guard.js";

export type FlagValue = string | number | boolean | null | FlagValue[] | { [key: string]: FlagValue };
export type FlagOption = { value: FlagValue; label?: string };
export type FlagDefinition = { key: string; description?: string; origin?: string; options?: FlagOption[] };
export type FlagOverrides = Record<string, FlagValue>;

export type FlagsResult =
  | { ok: true; definitions: FlagDefinition[]; overrides: FlagOverrides }
  | { ok: false; reason: string };

export type OverridesResult = { ok: true; overrides: FlagOverrides } | { ok: false; reason: string };

/** What reading and writing a preview needs from the dev server's request. */
export type FlagRequest = {
  /** The app's `FLAGS_SECRET`; empty or undefined when it isn't set. */
  secret: string | undefined;
  /**
   * The origin Next's own listener records as it listens, which `flags-server.ts` reads:
   * `https` under `--experimental-https`; the name or address `-H` gave, or `localhost`
   * where there is none; and the port it bound. Undefined where this process isn't that
   * listener, as under a custom server or on the Edge runtime; then the request's Host
   * names the port.
   */
  origin: string | undefined;
  /** The cookie jar, as Next's `cookies()` gives it in a Server Action. Asked for only once there is a secret. */
  cookies(): Promise<CookieJar>;
  /** The request's headers, as Next's `headers()` gives them. Asked for only once there is a secret. */
  headers(): Promise<Pick<Headers, "get">>;
  /** Reaches the app's discovery endpoint. */
  fetch(url: string, init: RequestInit): Promise<Response>;
};

export type CookieJar = {
  get(name: string): { value: string } | undefined;
  set(name: string, value: string, options: CookieOptions): void;
  delete(name: string): void;
};

export type CookieOptions = { path: string; sameSite: "lax"; maxAge: number };

/** The cookie `flags/next` reads overrides from. */
export const OVERRIDES_COOKIE = "vercel-flag-overrides";
/** The Flags SDK's discovery endpoint, the one the Flags Explorer reads. */
const ENDPOINT = "/.well-known/vercel/flags";
/** A string only the flag preview holds: `loupe doctor --build` looks for it to prove the Server Actions stayed out. */
const MARKER = "loupe-flag-preview";

const NO_SECRET =
  "FLAGS_SECRET isn't set on the dev server. The Flags SDK encrypts flag overrides with it, so previews need it.";

/** The app's flags, from its discovery endpoint, and the overrides the cookie holds now. */
export async function readPreview(request: FlagRequest): Promise<FlagsResult> {
  const { secret } = request;
  if (!secret) return { ok: false, reason: NO_SECRET };
  try {
    const discovery = await discoveryOf(request, secret);
    if (!discovery.ok) return discovery;
    const { origins, ask } = discovery;
    const declared = await ask(origins.first).catch((error: unknown) => {
      if (!origins.localhost || !neverSent(error)) throw error;
      return ask(origins.localhost.name);
    });
    if (!declared.ok) return declared;
    const token = (await request.cookies()).get(OVERRIDES_COOKIE)?.value;
    const overrides = ((await decryptOverrides(token, secret)) ?? {}) as FlagOverrides;
    return { ok: true, definitions: declared.definitions, overrides };
  } catch (error) {
    return { ok: false, reason: error instanceof Error ? error.message : String(error) };
  }
}

/**
 * Sets some overrides and clears others ("all": every override in the cookie), then
 * writes the cookie back, or deletes it once nothing is overridden. Each write
 * restarts the cookie's PREVIEW_SECONDS, and the token inside expires with it.
 *
 * It sets only what the app declares, since a token made with `FLAGS_SECRET` works
 * wherever that secret is used. The list is asked of discovery again in the same
 * request: no argument carries it, and no copy kept from a read can go stale. Which
 * answers count is `answersFor`'s, and each has to allow the write. Where the request's
 * Host names the port (`originsOf`), the list is as good as what listens there.
 *
 * One flag or value the list doesn't allow refuses the whole write. Clearing only takes
 * away, so it asks nothing: any key can be cleared, discovery or no discovery. The rest
 * of what the cookie holds is carried over, declared or not, its expiry renewed.
 */
export async function writePreview(
  request: FlagRequest,
  set: FlagOverrides,
  clear: string[] | "all",
): Promise<OverridesResult> {
  const { secret } = request;
  if (!secret) return { ok: false, reason: NO_SECRET };
  try {
    // Read once: what is checked is what is written.
    const wanted = Object.entries(set);
    if (wanted.length > 0) {
      const discovery = await discoveryOf(request, secret);
      if (!discovery.ok) return discovery;
      const answers = await answersFor(discovery);
      const reasons = answers.map((answer) => (answer.ok ? whyNotWritten(wanted, answer.definitions) : answer.reason));
      const refused = reasons.filter((reason) => reason !== null);
      if (refused.length > 0) {
        if (refused.length === reasons.length) return { ok: false, reason: refused[0] as string };
        const port = discovery.origins.localhost?.port;
        return { ok: false, reason: `The addresses of localhost answered differently on port ${port}, so nothing was changed. Is another program on it?` };
      }
    }
    const jar = await request.cookies();
    const current = clear === "all" ? {} : ((await decryptOverrides(jar.get(OVERRIDES_COOKIE)?.value, secret)) ?? {});
    const next: FlagOverrides = { ...(current as FlagOverrides) };
    if (clear !== "all") for (const key of clear) delete next[key];
    Object.assign(next, Object.fromEntries(wanted));
    if (Object.keys(next).length === 0) jar.delete(OVERRIDES_COOKIE);
    else {
      // Not `httpOnly`: the cookie is the Flags SDK's, and the tools that share it write it
      // from the page (the Vercel Toolbar's Flags Explorer among them). A script can't
      // replace an `httpOnly` cookie, so theirs would stop saving while a preview stands.
      jar.set(OVERRIDES_COOKIE, await encryptOverrides(next, secret, PREVIEW_SECONDS), {
        path: "/",
        sameSite: "lax",
        maxAge: PREVIEW_SECONDS,
      });
    }
    return { ok: true, overrides: next };
  } catch (error) {
    return { ok: false, reason: error instanceof Error ? error.message : String(error) };
  }
}

/**
 * Why `wanted` isn't written: keys the app doesn't declare, or a value that isn't one of
 * its flag's options. A flag that declares none takes any value, as the SDK allows.
 */
function whyNotWritten(wanted: [string, FlagValue][], definitions: FlagDefinition[]): string | null {
  const declared = new Map(definitions.map((definition) => [definition.key, definition]));
  const unknown = wanted.filter(([key]) => !declared.has(key)).map(([key]) => key);
  if (unknown.length > 0) {
    return `The app’s discovery endpoint doesn’t declare ${unknown.map(isolate).join(", ")}, so nothing was changed.`;
  }
  for (const [key, value] of wanted) {
    const options = declared.get(key)?.options;
    if (options && !options.some((option) => sameFlagValue(option.value, value))) {
      return `The app declares no ${isolate(JSON.stringify(value))} option for ${isolate(key)}, so nothing was changed.`;
    }
  }
  return null;
}

/** The flags one answer of the discovery endpoint declares, or why it can't say. */
type Declared = { ok: true; definitions: FlagDefinition[] } | { ok: false; reason: string };

/** Where this request asks discovery, and the asking; or why nothing is asked. `ask` throws where it can't be reached. */
type Discovery = { ok: true; origins: Origins; ask(origin: string, headers?: Record<string, string>): Promise<Declared> };

async function discoveryOf(request: FlagRequest, secret: string): Promise<Discovery | { ok: false; reason: string }> {
  const incoming = await request.headers();
  const origins = originsOf(request.origin, incoming);
  if (typeof origins === "string") return { ok: false, reason: origins };
  const init: RequestInit = {
    headers: {
      authorization: `Bearer ${await accessProof(secret)}`,
      // The signed-in session goes along, so an auth proxy treats it like the page.
      cookie: incoming.get("cookie") ?? "",
      "x-loupe": MARKER,
    },
    cache: "no-store",
    redirect: "manual",
  };
  return {
    ok: true,
    origins,
    async ask(origin, headers) {
      // Nothing that carries the proof and the cookie goes where a proxy would take it.
      if (proxied(origin)) throw proxiedError(origin);
      const sent = headers ? { ...init, headers: { ...(init.headers as Record<string, string>), ...headers } } : init;
      const response = await request.fetch(`${origin}${ENDPOINT}`, sent);
      if (response.status === 404) return { ok: false, reason: `The app has no flags discovery endpoint at ${ENDPOINT}.` };
      if (response.status === 401) {
        return { ok: false, reason: `${ENDPOINT} refused Loupe’s access proof: does it check the same FLAGS_SECRET?` };
      }
      if (!response.ok) return { ok: false, reason: `${ENDPOINT} answered ${response.status}.` };
      return { ok: true, definitions: definitionsOf(await response.json()) };
    },
  };
}

/**
 * The answers a write has to agree with. Under a recorded `localhost` the dev server
 * listens on 127.0.0.1, on [::1] or on both, and another program can hold the port on the
 * rest, so only an answer over a connection straight to this process counts
 * (`connectionCheck`): the recorded origin is there only in the dev server's own process.
 * The first such answer is the app's, and nothing more is asked. 127.0.0.1 is asked first,
 * then the name, which is what a read asks and gives the app the Host it knows; [::1] is the
 * last resort, for the name may lead to the other program.
 */
async function answersFor(discovery: Discovery): Promise<Declared[]> {
  const { origins, ask } = discovery;
  const { first, localhost } = origins;
  if (!localhost) return [await ask(first)];
  const watch = connectionCheck();
  if (!watch) return everyAnswer(ask, first, localhost);
  // Whether something listens at any of them, and how asking failed where nothing does.
  let listening = false;
  let failure: unknown;
  for (const origin of [first, localhost.name, localhost.ipv6]) {
    const sent = watch();
    try {
      const answer = await ask(origin, sent.headers);
      if (sent.direct()) return [answer];
      listening = true;
    } catch (error) {
      if (sent.direct()) throw error;
      failure = error;
      if (!neverSent(error) || codeOf(error) === UNNAMED) listening = true;
    } finally {
      sent.done();
    }
  }
  if (!listening) throw failure;
  const reason = `Loupe couldn’t tell that this app answered on port ${localhost.port}, so nothing was changed. Is another program on it?`;
  return [{ ok: false, reason }];
}

/**
 * Watches one request, to tell whether it went straight to this process's own server.
 * Node's `diagnostics_channel` reports the connection `fetch` sends it on and the one it
 * comes in on here, found by a header of its own. One connection has the same two ends
 * read from either side. A program passing the request on opens a second one, which can
 * take the port `fetch` sent from, to another address, so both ends are compared. The
 * first send is Loupe's own: an app that passes its request's headers on sends them
 * again. Where `fetch` reports no connection (the app's own `fetch` in place of Node's),
 * arriving is enough. Null where nothing can be told: before Node 20.16 and 22.3, and
 * under Bun.
 */
function connectionCheck(): null | (() => { headers: Record<string, string>; direct(): boolean; done(): void }) {
  const channel = underBun() ? undefined : process.getBuiltinModule?.("node:diagnostics_channel");
  if (!channel) return null;
  return () => {
    const nonce = crypto.randomUUID();
    let sentOn: string | null = null;
    const cameOn: string[] = [];
    const sending = (message: unknown) => {
      const { headers, socket } = message as { headers: string; socket: Socket };
      if (headers.includes(nonce)) sentOn ??= `${endOf(socket.localAddress, socket.localPort)} ${endOf(socket.remoteAddress, socket.remotePort)}`;
    };
    const arriving = (message: unknown) => {
      const { request } = message as { request: { headers: Record<string, unknown>; socket: Socket } };
      if (request.headers[NONCE] !== nonce) return;
      const { socket } = request;
      // This end of it last, as `fetch`'s end comes first above.
      cameOn.push(`${endOf(socket.remoteAddress, socket.remotePort)} ${endOf(socket.localAddress, socket.localPort)}`);
    };
    channel.subscribe("undici:client:sendHeaders", sending);
    channel.subscribe("http.server.request.start", arriving);
    return {
      headers: { [NONCE]: nonce },
      direct: () => (sentOn === null ? cameOn.length > 0 : cameOn.includes(sentOn)),
      done: () => {
        channel.unsubscribe("undici:client:sendHeaders", sending);
        channel.unsubscribe("http.server.request.start", arriving);
      },
    };
  };
}

const NONCE = "x-loupe-nonce";

const underBun = () => Boolean(process.versions?.bun);

/** One end of a connection; a server on `::` names an IPv4 peer as an IPv6 address that holds it. */
const endOf = (address: string | undefined, port: number | undefined) => `${address?.replace(/^::ffff:/, "")} ${port}`;

/**
 * Where this process can't tell its own answer, both loopback addresses are asked, so the
 * app's is among them, and all have to allow the write. The name is asked where neither
 * can be, where a certificate doesn't name one of them or a proxy would take it, and where
 * none answers a list.
 */
async function everyAnswer(ask: Discovery["ask"], first: string, { name, ipv6 }: Loopback): Promise<Declared[]> {
  const answers: Declared[] = [];
  let unnamed = false;
  for (const origin of [first, ipv6]) {
    try {
      answers.push(await ask(origin));
    } catch (error) {
      if (!neverSent(error)) throw error;
      // Not asked where a proxy would take it: the name stands in, like for a certificate that doesn't name it.
      unnamed ||= codeOf(error) === UNNAMED || codeOf(error) === PROXIED;
    }
  }
  // An app that tells hostnames apart answers its own name, and the addresses may all say 404. That
  // allows nothing, so what the name says stands in for them. One address that answers a list
  // still counts, and has to agree with the rest: a 404 beside it is not set aside.
  const none = answers.every((answer) => !answer.ok);
  if (unnamed || none) {
    // Where a proxy keeps the name off too, what the addresses said stands.
    const named = await ask(name).catch((error: unknown) => {
      if (codeOf(error) === PROXIED && answers.length > 0) return null;
      throw error;
    });
    if (!named) return answers;
    return named.ok && none ? [named] : [...answers, named];
  }
  return answers;
}

/**
 * Whether `fetch` would send a request to `origin` through the proxy the environment names:
 * under Node's `NODE_USE_ENV_PROXY` or `--use-env-proxy`, and always under Bun, unless
 * `no_proxy` (or `NO_PROXY`, which Node reads second) names the host: `*`, a host, a domain,
 * `host:port`, `[::1]`. The proof and
 * the session cookie would go to the proxy with it. A proxy an app sets for itself, in a
 * dispatcher of its own or by replacing `fetch`, can't be seen from here.
 */
function proxied(origin: string): boolean {
  const { env, execArgv } = process;
  const named = [env.HTTP_PROXY, env.http_proxy, env.HTTPS_PROXY, env.https_proxy].some(Boolean);
  const on = underBun() || /^(1|true)$/i.test(env.NODE_USE_ENV_PROXY ?? "") || /--use-env-proxy/.test(env.NODE_OPTIONS ?? "") || (execArgv ?? []).includes("--use-env-proxy");
  if (!on || !named) return false;
  const { hostname, port } = new URL(origin);
  const host = hostname.replace(/^\[|\]$/g, "").toLowerCase();
  return !(env.no_proxy ?? env.NO_PROXY ?? "").split(/[\s,]+/).some((entry) => {
    if (entry === "*") return true;
    const [, bare, at] = /^(\[[^\]]*\]|[^:]*)(?::(\d+))?$/.exec(entry.toLowerCase()) ?? [];
    const name = (bare ?? "").replace(/^\[|\]$|^\*?\./g, "");
    if (!name || (at && at !== port)) return false;
    return host === name || host.endsWith(`.${name}`);
  });
}

/** The refusal to ask where a proxy would take the proof: no request is sent, as with a refused connection. */
function proxiedError(origin: string): Error {
  const { hostname } = new URL(origin);
  return Object.assign(
    new Error(
      `Requests go through the proxy the environment names, and NO_PROXY (or no_proxy) doesn’t name ${hostname}, so Loupe won’t send the access proof and your session cookie there. Add it to NO_PROXY.`,
    ),
    { code: PROXIED },
  );
}

/** The origin asked first and, under a recorded `localhost`, the others that may be the dev server's. */
type Origins = { first: string; localhost?: Loopback };

/** `localhost` at the recorded port: by the name, and at [::1]. */
type Loopback = { name: string; ipv6: string; port: string };

/**
 * Where the discovery request goes, which carries the access proof and the session
 * cookie: an origin to ask first and, under a recorded `localhost`, the others.
 * Never the Host header's name: a page that rebinds its own name to this server would
 * otherwise receive both.
 *
 * The dev server's own, where it records one: nothing the caller sent can move the
 * request, and a proxy or tunnel that hides the port doesn't matter. It records
 * `localhost` for no `-H`, `-H 0.0.0.0` and `-H localhost`. The first two listen on
 * 127.0.0.1, which is asked first: the name can reach another program that holds [::1]
 * on the same port. The name is asked next, for `-H localhost`, which may listen on
 * [::1] alone, and for a certificate of the developer's own that names only `localhost`.
 * A write asks [::1] after the name, and doesn't take whoever answers for the dev server
 * (`answersFor`).
 *
 * An address it records is asked only while this machine holds it (`isOwnAddress`), and
 * nothing is asked otherwise: the server isn't on 127.0.0.1 then, and another program may
 * be. A name it records is never asked, as `fetch` would look it up again and it may then
 * lead elsewhere. 127.0.0.1 is, on the recorded port, which reaches a name for that address.
 *
 * Where there is none (a custom server, the Edge runtime), loopback at the port the
 * request's Host names: its digits, 1 to 65535, or 80 when it names none, which is the
 * dev server's own only where the page is opened on it directly.
 *
 * A string says why nothing is asked, among them a Host that isn't a name and a port,
 * since what this answers goes into the URL the proof is sent to.
 */
function originsOf(recorded: string | undefined, incoming: Pick<Headers, "get">): Origins | string {
  const [, scheme, authority] = /^(https?):\/\/(.*)$/.exec(recorded ?? "") ?? [];
  const own = parseHost(authority ?? "");
  if (own?.port) {
    const at = (name: string) => `${scheme}://${name}:${own.port}`;
    if (own.name === "localhost") {
      return { first: at("127.0.0.1"), localhost: { name: at("localhost"), ipv6: at("[::1]"), port: own.port } };
    }
    const address = addressOf(own.name);
    if (address === null) return { first: at("127.0.0.1") };
    if (isOwnAddress(address)) return { first: at(own.name) };
    return `The dev server listens on ${address}, which can't be confirmed as this machine's, so nothing is asked. Restart \`next dev\`, without \`-H\` on a Node before 20.16 or 22.3.`;
  }
  const host = parseHost(incoming.get("host") ?? "");
  if (!host) return "The request's Host isn't a name and a port, so the discovery endpoint can't be reached.";
  return { first: `http://127.0.0.1:${host.port ?? "80"}` };
}

/** The address an origin's host is, as the interfaces write it; null for a name. */
function addressOf(host: string): string | null {
  if (host.startsWith("[")) return new URL(`http://${host}`).hostname.slice(1, -1);
  return /^(\d{1,3}\.){3}\d{1,3}$/.test(host) ? host : null;
}

/**
 * Whether an address is this machine's now: loopback, or one an interface holds, which a
 * LAN address the machine has since lost isn't, and another may hold that. Node is asked
 * through `process`, so the Edge runtime's bundle imports nothing of it; where it can't say
 * (before 20.16 and 22.3), only loopback is.
 */
function isOwnAddress(address: string): boolean {
  if (address === "::1" || address.startsWith("127.")) return true;
  const interfaces = process.getBuiltinModule?.("node:os").networkInterfaces() ?? {};
  return Object.values(interfaces).some((held) => held?.some((at) => at.address === address));
}

/** The code of a certificate that doesn't name the address: something listens there. */
const UNNAMED = "ERR_TLS_CERT_ALTNAME_INVALID";

/** The code of a request not sent where a proxy would take it (`proxied`). */
const PROXIED = "LOUPE_PROXIED";

/** The codes of a refused connection, as Node and Bun name it, of a machine without the address, `UNNAMED` and `PROXIED`. */
const NEVER_SENT = new Set<unknown>([
  "ECONNREFUSED",
  "ConnectionRefused",
  "FailedToOpenSocket",
  "EADDRNOTAVAIL",
  "ENETUNREACH",
  "EAFNOSUPPORT",
  UNNAMED,
  PROXIED,
]);

/** Whether `fetch` failed before sending anything. */
function neverSent(error: unknown): boolean {
  return NEVER_SENT.has(codeOf(error));
}

/** A failed `fetch`'s code: Node puts it on the error's `cause`, Bun on the error. */
function codeOf(error: unknown): unknown {
  const failure = error as { code?: unknown; cause?: { code?: unknown } } | null;
  return failure?.cause?.code ?? failure?.code;
}

/** The endpoint's `ApiData.definitions`, as a sorted list; anything malformed is dropped. */
function definitionsOf(data: unknown): FlagDefinition[] {
  const raw = (data as { definitions?: unknown } | null)?.definitions;
  if (typeof raw !== "object" || raw === null) return [];
  return Object.entries(raw as Record<string, Record<string, unknown> | null>)
    .map(([key, definition]): FlagDefinition => {
      const options = Array.isArray(definition?.options)
        ? (definition.options as unknown[]).filter(
            (option): option is FlagOption => typeof option === "object" && option !== null && "value" in option,
          )
        : undefined;
      return {
        key,
        ...(typeof definition?.description === "string" ? { description: definition.description } : {}),
        ...(typeof definition?.origin === "string" ? { origin: definition.origin } : {}),
        ...(options && options.length > 0 ? { options } : {}),
      };
    })
    .sort((a, b) => a.key.localeCompare(b.key));
}
