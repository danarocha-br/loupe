"use server";

// Feature-flag preview: the two Server Actions behind the Toolbar's
// Feature flags card. They run on the dev server because both need the app's
// `FLAGS_SECRET`. Setting a cookie in a Server Action re-renders the page, so it
// reflects the flag. What they do is `flags-preview.ts`'s; this module only hands
// it Next's request, once `server-guard.ts` lets the call through.
//
// Only the Toolbar imports this module, and the Toolbar reaches the page through
// `<LoupeMount />`'s development-only import, so a production build holds neither.

import {
  type FlagOverrides,
  type FlagRequest,
  type FlagsResult,
  type OverridesResult,
  readPreview,
  writePreview,
} from "./flags-preview.js";
import { parsePort, refusal } from "./server-guard.js";

/** `readPreview`, over the request this action runs in. */
export async function readFlags(): Promise<FlagsResult> {
  const reason = await refusal();
  if (reason) return { ok: false, reason };
  return readPreview(nextRequest());
}

/** `writePreview`, over the request this action runs in. */
export async function writeFlagOverrides(set: FlagOverrides, clear: string[] | "all"): Promise<OverridesResult> {
  const reason = await refusal();
  if (reason) return { ok: false, reason };
  return writePreview(nextRequest(), set, clear);
}

/** This request, through Next. Read lazily: with no secret, the preview never asks Next for it. */
function nextRequest(): FlagRequest {
  return {
    secret: process.env.FLAGS_SECRET,
    port: listenerPort(),
    cookies: async () => (await import("next/headers")).cookies(),
    headers: async () => (await import("next/headers")).headers(),
    fetch: (url, init) => fetch(url, init),
  };
}

/**
 * The port Next's own listener bound, or undefined where none did. `next dev` records it
 * twice as it listens, `PORT` and `__NEXT_PRIVATE_ORIGIN` (`start-server.js`), and a custom
 * server records neither. A `PORT` alone is no proof: a custom server inherits one from its
 * environment for some other service, and discovery would send its proof there. So the port
 * counts only where the two agree. Both are looked up as the process holds them, never
 * written as `process.env.PORT`: Next replaces that expression with the app's `env.PORT`
 * from next.config, when it has one, while compiling.
 */
function listenerPort(): string | undefined {
  const port = parsePort(Reflect.get(process.env, "PORT"));
  const origin = Reflect.get(process.env, "__NEXT_PRIVATE_ORIGIN");
  const named = typeof origin === "string" ? parsePort(/:(\d+)$/.exec(origin)?.[1]) : null;
  return port !== null && port === named ? port : undefined;
}
