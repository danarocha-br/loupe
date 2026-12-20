// What `next/headers` answers in a test: the request a Server Action runs in, set by
// the test. For tests only: the build leaves `*.fixture.ts` out. A test mocks Next's
// module with it, then calls an entry as the page does:
//
//   vi.mock("next/headers", async () => (await import("./next-request.fixture.js")).nextHeaders);
//
// `devPage()` is the call the Toolbar's Server Actions answer (`server-guard.ts`): the
// developer's own page, on a development server with Loupe on.

import { vi } from "vitest";
import { type MemoryRequest, memoryJar } from "./flags.fixture.js";

/** The request's headers, and each cookie with the options it was last set with. */
export const request: { headers: Headers; jar: MemoryRequest["jar"] } = { headers: new Headers(), jar: new Map() };

const cookies = memoryJar(request.jar);

/** `next/headers`, over `request`. */
export const nextHeaders = {
  headers: async () => request.headers,
  cookies: async () => cookies,
};

/**
 * A call as a browser on `host` makes it: Next fills `x-forwarded-host` from `Host` when
 * no proxy set one. `headers` replaces any of the three or adds another, and with null
 * leaves one out.
 */
export function callFrom(host: string, headers: Record<string, string | null> = {}): void {
  request.headers = new Headers();
  for (const [name, value] of Object.entries({ host, "x-forwarded-host": host, origin: `http://${host}`, ...headers })) {
    if (value !== null) request.headers.set(name, value);
  }
  request.jar.clear();
}

/** `next dev` with Loupe on, and a call from the developer's own page. Undo with `vi.unstubAllEnvs()`. */
export function devPage(host = "localhost:3100"): void {
  vi.stubEnv("NODE_ENV", "development");
  vi.stubEnv("LOUPE_SWITCH", "on");
  callFrom(host);
}
