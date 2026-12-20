// The guard in front of the Toolbar's Server Actions. A "use server" export is an
// endpoint on the dev server: whoever reaches the port and learns its id can call it,
// from any page or from no page at all. So every entry (`flags-server`, `layer-server`,
// `meta-server`, `project-server`) asks `refusal()` before anything else, and does
// nothing for a caller that isn't the developer's own page on a development server.
//
// What it checks:
// - Loupe runs: `<LoupeMount />`'s own test (`mount.ts`). It is spelled out again here
//   because Next inlines `process.env.X` only where it is written, and the mount's copy
//   has to sit inside its own condition for a build to fold the Toolbar out.
//   `server-guard.test.ts` holds the two equal.
// - The host the request came to is a local one (`localhost`, `127.0.0.1`, `[::1]`,
//   `*.localhost`), or one the app lists in `next.config`'s `allowedDevOrigins`, which
//   `withLoupe` hands over. Next lets a page under any name call an action as long as
//   its Origin agrees with it, so a page that rebinds its own name to this server
//   could. A phone on the network or a tunnel already needs its host in that list for
//   Next's own dev resources, so the Toolbar follows the one declaration.
// - The call's Origin, when it sends one, names that host. Next makes the same
//   comparison before it runs any action; this one doesn't widen with the app's
//   `serverActions.allowedOrigins`, which the app lists for its own actions.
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
const OTHER_ORIGIN =
  "Loupe's Server Actions only answer the page they were loaded from, and this call's Origin names another host.";

/**
 * Why this call is refused, in words the Toolbar can show, or null when it comes from
 * the developer's own page on a development server. The words are fixed: nothing the
 * caller sent, and nothing the server holds, is in them. Asked first by every entry,
 * which then answers what it answers when it has nothing to read, and writes nothing.
 */
export async function refusal(): Promise<string | null> {
  const runs = process.env.NODE_ENV === "development" && process.env.LOUPE_SWITCH === "on";
  if (!runs) return NOT_RUNNING;
  const incoming = await (await import("next/headers")).headers();
  const host = requestHost(incoming);
  const name = host === undefined ? undefined : parseHost(host)?.name;
  if (name === undefined || !(isLocal(name) || isListed(name, process.env.LOUPE_DEV_HOSTS))) return said(OTHER_HOST);
  const origin = incoming.get("origin");
  // No Origin: not a page's call. A browser sends one with every POST, an action's included.
  if (origin !== null && originHost(origin) !== host) return said(OTHER_ORIGIN);
  return null;
}

/** A name that only ever reaches this machine: no DNS answer points it anywhere else. */
function isLocal(name: string): boolean {
  return name === "localhost" || name.endsWith(".localhost") || name === "127.0.0.1" || name === "[::1]";
}

/**
 * Whether `allowedDevOrigins` lists this name: `withLoupe` joins its entries with commas.
 * An entry is a hostname, as Next matches it: `*` stands for one label, a leading `**`
 * for one or more, and neither alone for a whole name.
 */
function isListed(name: string, list: string | undefined): boolean {
  const labels = name.replace(/^\[|\]$/g, "").split(".");
  return (list ?? "").split(",").some((entry) => {
    const pattern = entry.trim().toLowerCase().split(".");
    if (entry.trim() === "" || pattern.includes("")) return false;
    if (pattern.length === 1 && (pattern[0] === "*" || pattern[0] === "**")) return false;
    if (pattern[0] === "**") {
      const rest = pattern.slice(1);
      return labels.length > rest.length && rest.every((part, at) => matches(part, labels[labels.length - rest.length + at]));
    }
    return pattern.length === labels.length && pattern.every((part, at) => matches(part, labels[at]));
  });
}

/** One label against one part of an entry; `**` anywhere but in front matches nothing. */
function matches(part: string, label: string | undefined): boolean {
  return label !== undefined && label !== "" && part !== "**" && (part === "*" || part === label);
}

/** Says a refusal once in the terminal, for the developer whose own setup it turned away. */
function said(reason: string): string {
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
 * The host the request came to, as Next reads it for its own Origin check: the first
 * `x-forwarded-host` where a proxy set one (Next fills it from `Host` otherwise), else `Host`.
 */
function requestHost(incoming: Pick<Headers, "get">): string | undefined {
  const forwarded = incoming.get("x-forwarded-host")?.split(",")[0]?.trim();
  return (forwarded || incoming.get("host") || undefined)?.toLowerCase();
}

/** A Host header: a name or a bracketed IPv6 address, then a port of one to five digits, or none. */
const HOST = /^(\[[0-9a-f:.]+\]|[a-z0-9._-]+)(?::(\d{1,5}))?$/i;

/**
 * A Host header's name, lower-cased, and its port, 1 to 65535, or null when it names
 * none. Null for anything else, so nothing but digits in range ever reaches a URL.
 */
export function parseHost(header: string): { name: string; port: string | null } | null {
  const match = HOST.exec(header);
  if (!match) return null;
  const port = match[2] === undefined ? null : Number(match[2]);
  if (port !== null && (port < 1 || port > 65535)) return null;
  return { name: (match[1] as string).toLowerCase(), port: port === null ? null : String(port) };
}
