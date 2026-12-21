// The guard in front of the Toolbar's Server Actions. A "use server" export is an
// endpoint on the dev server: whoever reaches the port and learns its id can call it,
// from any page or from no page at all. So every action (`flags-server`, `layer-server`,
// `meta-server`, `project-server`) asks `refusal()` before anything else, and does
// nothing for a caller that isn't the developer's own page on a development server.
// `server-guard.test.ts` fails for an action that doesn't ask.
//
// What it checks:
// - Loupe runs: `<LoupeMount />`'s own test (`mount.ts`). It is spelled out again here
//   because Next inlines `process.env.X` only where it is written, and the mount's copy
//   has to sit inside its own condition for a build to fold the Toolbar out.
//   `server-guard.test.ts` holds the two equal.
// - The page's host is a local one (`localhost`, `127.0.0.1`, `[::1]`, `*.localhost`),
//   or one the app lists in `next.config`'s `allowedDevOrigins`, which `withLoupe`
//   hands over. Next lets a page under any name call an action as long as its Origin
//   agrees with it, so a page that rebinds its own name to this server could. A phone
//   on the network or a tunnel already needs its host in that list for Next's own dev
//   resources, so the Toolbar follows the one declaration. The page's host is the one
//   Next reads: the `x-forwarded-host` a proxy sets, else `Host`.
// - The call's Origin, when it sends one, names that host. Next makes the same
//   comparison before it runs any action; this one doesn't widen with the app's
//   `serverActions.allowedOrigins`, which the app lists for its own actions. A page
//   on the same origin can send an `x-forwarded-host` of its own, but never its Origin,
//   so a rebound page that forwards for `localhost` is turned away here.
// - A call with no Origin has nothing to hold a forwarded host to, so `Host`, which no
//   page sets either, has to be local or listed itself. With an Origin it needn't be: a
//   proxy that forwards the page's host may call the dev server by a name of its own
//   (`proxy_pass http://app:3100`), and the listed page behind it still gets through.
//
// What it can't check: whether the caller is a browser. A program that reaches the
// port sends whatever headers it likes, a local Host among them, so only the address
// the dev server listens on keeps it out (`next dev -H 127.0.0.1`).
//
// Server only, and not a "use server" module: nothing here is an action.

import { warnOnce } from "./warn-once.js";

const NOT_RUNNING = "Loupe's Server Actions only run under `next dev`, with Loupe on.";
const OTHER_HOST =
  "Loupe's Server Actions only answer a page on localhost, or on a host next.config's `allowedDevOrigins` lists, and this page's host is neither.";
const HOST_ALONE =
  "Loupe's Server Actions only answer a call that names no Origin when it came to localhost, or to a host next.config's `allowedDevOrigins` lists, and this one came to neither.";
const OTHER_ORIGIN =
  "Loupe's Server Actions only answer the page they were loaded from, and this call's Origin names another host.";

/**
 * Why this call is refused, in words the Toolbar can show, or null when it comes from
 * the developer's own page on a development server. The words are fixed: nothing the
 * caller sent, and nothing the server holds, is in them. Asked first by every action,
 * which then answers what it answers when it has nothing to read, and writes nothing.
 */
export async function refusal(): Promise<string | null> {
  const runs = process.env.NODE_ENV === "development" && process.env.LOUPE_SWITCH === "on";
  if (!runs) return NOT_RUNNING;
  const incoming = await (await import("next/headers")).headers();
  const host = pageHost(incoming);
  const listed = devHosts(process.env.LOUPE_DEV_HOSTS);
  const answered = (header: string | null | undefined) => {
    const name = header ? parseHost(header)?.name : undefined;
    return name !== undefined && (isLocal(name) || isListed(name, listed));
  };
  if (!answered(host)) return refuse(OTHER_HOST);
  const origin = incoming.get("origin");
  // No Origin: not a page's call, since a browser sends one with every POST, an action's
  // included; or a browser too old to. Then only Host says where the call came to.
  if (origin === null) return answered(incoming.get("host")) ? null : refuse(HOST_ALONE);
  return originHost(origin) === host ? null : refuse(OTHER_ORIGIN);
}

/**
 * A name a browser only ever takes to this machine: loopback itself, and `localhost`
 * with its subdomains, which it resolves without asking DNS (RFC 6761).
 */
function isLocal(name: string): boolean {
  return name === "localhost" || name.endsWith(".localhost") || name === "127.0.0.1" || name === "[::1]";
}

/** The app's `allowedDevOrigins`, as `withLoupe` hands it over: a JSON list of hostnames. None for anything else. */
function devHosts(handed: string | undefined): string[] {
  try {
    const list: unknown = JSON.parse(handed ?? "[]");
    return Array.isArray(list) ? list.filter((host): host is string => typeof host === "string") : [];
  } catch {
    return [];
  }
}

/**
 * Whether `allowedDevOrigins` lists this name. Each of its hostnames is matched as Next
 * matches it (`isCsrfOriginAllowed`): the name written out, a root dot included, or a
 * pattern, where `*` stands for one label, a leading `**` for one or more, and neither
 * alone for a whole name. Only A to Z fold, as there.
 */
function isListed(name: string, list: string[]): boolean {
  const labels = name.split(".");
  return list.some((listed) => {
    const entry = listed.replace(/[A-Z]/g, (letter) => letter.toLowerCase());
    if (entry === name) return true;
    const pattern = entry.split(".");
    if (pattern.includes("")) return false;
    if (pattern.length === 1 && (pattern[0] === "*" || pattern[0] === "**")) return false;
    if (pattern[0] === "**") {
      const rest = pattern.slice(1);
      return labels.length > rest.length && rest.every((part, at) => matches(part, labels[labels.length - rest.length + at]));
    }
    return pattern.length === labels.length && pattern.every((part, at) => matches(part, labels[at]));
  });
}

/** One label against one part of a listed hostname; `**` anywhere but in front matches nothing. */
function matches(part: string, label: string | undefined): boolean {
  return label !== undefined && label !== "" && part !== "**" && (part === "*" || part === label);
}

/** The reason, said once in the terminal too, for the developer whose own setup it turned away. */
function refuse(reason: string): string {
  warnOnce(`[loupe] ${reason}`);
  return reason;
}

/** `localhost:3100` from `http://localhost:3100`; null for the opaque origin ("null") and for anything that isn't one. */
function originHost(origin: string): string | null {
  try {
    return new URL(origin).host.toLowerCase() || null;
  } catch {
    return null;
  }
}

/**
 * The page's host, as Next reads it for its own Origin check: the first
 * `x-forwarded-host` where a proxy set one (Next fills it from `Host` otherwise), else `Host`.
 */
function pageHost(incoming: Pick<Headers, "get">): string | undefined {
  const forwarded = incoming.get("x-forwarded-host")?.split(",")[0]?.trim();
  return (forwarded || incoming.get("host") || undefined)?.toLowerCase();
}

/** A Host header split in two: a name or a bracketed IPv6 address, then whatever follows its colon, which `parsePort` judges. */
const HOST = /^(\[[0-9a-f:.]+\]|[a-z0-9._-]+)(?::(.*))?$/i;

/**
 * A Host header's name, lower-cased, and its port, 1 to 65535, or null when it names
 * none. Null for anything else, so nothing but digits in range ever reaches a URL.
 */
export function parseHost(header: string): { name: string; port: string | null } | null {
  const match = HOST.exec(header);
  if (!match) return null;
  const name = (match[1] as string).toLowerCase();
  if (match[2] === undefined) return { name, port: null };
  const port = parsePort(match[2]);
  return port === null ? null : { name, port };
}

/** A port written as one to five digits, 1 to 65535, as the number it is without leading zeros; null for anything else. */
export function parsePort(digits: string | undefined): string | null {
  if (digits === undefined || !/^\d{1,5}$/.test(digits)) return null;
  const port = Number(digits);
  return port >= 1 && port <= 65535 ? String(port) : null;
}
