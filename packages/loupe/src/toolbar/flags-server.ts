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
import { refusal } from "./server-guard.js";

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

/** The module `next dev` runs its listener as: `next-dev.js` forks this one. */
const LISTENER = /[\\/]next[\\/]dist[\\/]server[\\/]lib[\\/]start-server\.js$/;

/** This request, through Next. Read lazily: with no secret, the preview never asks Next for it. */
function nextRequest(): FlagRequest {
  return {
    secret: process.env.FLAGS_SECRET,
    origin: listenerOrigin(),
    cookies: async () => (await import("next/headers")).cookies(),
    headers: async () => (await import("next/headers")).headers(),
    fetch: (url, init) => fetch(url, init),
  };
}

/**
 * The origin Next's own listener recorded, or undefined where this process isn't that listener.
 * `next dev` runs it as `next/dist/server/lib/start-server.js`, which sets
 * `__NEXT_PRIVATE_ORIGIN` once it is listening, from its own `-H`, certificate and port. A
 * custom server runs a script of its own, but can inherit the whole environment of a `next dev`
 * it was started from, and discovery would send its proof there. What a process was started to
 * run is its own, unlike its environment and, on Windows, the console title `process.title`
 * reads. The variable is looked up as the process holds it, never written as `process.env.X`:
 * Next replaces that expression with the app's `env.X` from next.config, when it has one, while
 * compiling.
 */
function listenerOrigin(): string | undefined {
  // `argv` is missing on the Edge runtime, whose sandbox runs a page's actions too.
  return LISTENER.test(process.argv?.[1] ?? "") ? Reflect.get(process.env, "__NEXT_PRIVATE_ORIGIN") : undefined;
}
