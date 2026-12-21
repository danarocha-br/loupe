// The touch points of an install, in the order `init` applies them, each drawn from the file the Setup names.

import { posix } from "node:path";
import type { SetupFiles } from "../../compat/setup.js";
import { NPM_PACKAGE, PRODUCT_LAYER } from "../../names.js";
import type { TouchPoint } from "../touch-points.js";
import { biomeConfig } from "./biome-config.js";
import { nextConfig } from "./next-config.js";
import { packageJson } from "./package-json.js";
import { rootLayout } from "./root-layout.js";

/**
 * The Setup's files, which say where each touch point is (without an `app`, only the ones at the root are listed),
 * and what `init` writes into them: Loupe's version, and how the app's package.json names workspace packages ("workspace:*").
 */
export type TouchPointContext = SetupFiles & { version: string; workspaceProtocol: string };

/** In the order `init` applies them. Without `ctx.app`, only the ones at the root. */
export function touchPoints(ctx: TouchPointContext): TouchPoint[] {
  const atRoot = ctx.formatterConfig ? [biomeConfig(ctx.formatterConfig)] : [];
  const { app } = ctx;
  if (app === undefined) return atRoot;
  // Where the app has no such file, the touch point is where Loupe asks for one.
  const orAt = (found: string | null, file: string) => found ?? posix.join(app.dir, file);
  return [
    ...atRoot,
    packageJson(posix.join(app.dir, "package.json"), {
      [NPM_PACKAGE]: ctx.version,
      [PRODUCT_LAYER.name]: ctx.workspaceProtocol,
    }),
    nextConfig(orAt(app.nextConfig, "next.config.ts")),
    rootLayout(orAt(app.rootLayout, "app/layout.tsx")),
  ];
}
