// The touch points of an install, in the order `init` applies them, each drawn from the file the Setup names.

import { posix } from "node:path";
import { NPM_PACKAGE, PRODUCT_LAYER } from "../../names.js";
import type { TouchPoint, TouchPointContext } from "../touch-points.js";
import { biomeConfig } from "./biome-config.js";
import { nextConfig } from "./next-config.js";
import { packageJson } from "./package-json.js";
import { rootLayout } from "./root-layout.js";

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
