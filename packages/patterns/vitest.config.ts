import { createRequire } from "node:module";
import { configDefaults, defineConfig, mergeConfig } from "vitest/config";
import viteConfig from "./vite.config.js";

// Tests run through the build's own Vite config (ADR 0004, 0010, 0012), so React Compiler and
// a `.css?inline` import behave here as they do in `dist`.
export default mergeConfig(
  viteConfig,
  defineConfig({
    test: {
      testTimeout: 60_000,
      // A real browser's tests are `pnpm test:browser`'s (`vitest.browser.config.ts`).
      exclude: [...configDefaults.exclude, "**/*.browser.test.{ts,tsx}"],
      // jsdom's gaps that UI SDK's parts reach for, filled before any test runs: @loupe/ui's own.
      setupFiles: [createRequire(import.meta.url).resolve("@loupe/ui/jsdom-gaps")],
      // Without this, Vitest stubs every CSS import as an empty string.
      css: { include: /\.css(?:$|\?)/ },
    },
  }),
);
