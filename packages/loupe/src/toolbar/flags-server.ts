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

/** This request, through Next. Read lazily: with no secret, the preview never asks Next for it. */
function nextRequest(): FlagRequest {
  return {
    secret: process.env.FLAGS_SECRET,
    // Looked up as the process holds it, never written as `process.env.PORT`: Next replaces that
    // expression with the app's `env.PORT` from next.config, when it has one, while compiling.
    port: Reflect.get(process.env, "PORT"),
    cookies: async () => (await import("next/headers")).cookies(),
    headers: async () => (await import("next/headers")).headers(),
    fetch: (url, init) => fetch(url, init),
  };
}
