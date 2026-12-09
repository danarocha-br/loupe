import { playwright } from "@vitest/browser-playwright";
import { defineConfig, mergeConfig } from "vitest/config";
import viteConfig from "./vite.config.js";

// The tests jsdom can't run (`*.browser.test.tsx`), in Chromium, as `@loupe/ui`'s
// (`vitest.browser.config.ts` there, which says why each setting is): what needs a real cascade,
// adopted sheets, a registered `--loupe-px` and layout, such as the inspect view's trace on a
// pattern. `pnpm test:browser` (AGENTS.md).
export default mergeConfig(
  viteConfig,
  defineConfig({
    // axe through `@loupe/ui/testing`, whose dependency it is: the package never names it (`src/boundary.test.ts`).
    optimizeDeps: {
      noDiscovery: true,
      include: ["react", "react/jsx-runtime", "react/jsx-dev-runtime", "react/compiler-runtime", "react-dom", "react-dom/client", "@testing-library/dom", "@loupe/ui > axe-core"],
    },
    test: {
      include: ["**/*.browser.test.{ts,tsx}"],
      exclude: ["**/node_modules/**", "dist/**"],
      testTimeout: 60_000,
      browser: {
        enabled: true,
        provider: playwright(),
        headless: true,
        screenshotFailures: false,
        viewport: { width: 1280, height: 900 },
        instances: [{ browser: "chromium" }],
      },
    },
  }),
);
