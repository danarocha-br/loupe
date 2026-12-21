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
 * The port Next's own listener bound, or undefined where this process isn't it. `next dev`
 * names its process `next-server (v…)` and, once it is listening, puts the port in `PORT`
 * (`start-server.js`). A custom server does neither, but it can inherit a `PORT` for some
 * other service, or the whole environment of a `next dev` it was started from, and discovery
 * would send its proof there. A process's title isn't inherited, so `PORT` counts only under
 * that one. It is looked up as the process holds it, never written as `process.env.PORT`:
 * Next replaces that expression with the app's `env.PORT` from next.config, when it has one,
 * while compiling.
 */
function listenerPort(): string | undefined {
  if (!process.title.startsWith("next-server")) return undefined;
  return parsePort(Reflect.get(process.env, "PORT")) ?? undefined;
}
