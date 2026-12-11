import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { playwright } from "@vitest/browser-playwright";
import { defineConfig, mergeConfig } from "vitest/config";
import viteConfig from "./vite.config.js";

// The tests jsdom can't run (`*.browser.test.tsx`), in Chromium: what needs a real cascade,
// adopted sheets, a registered `--loupe-px` and layout, such as the inspect view's trace. The
// headless shell `pnpm visual` installs, by the same Playwright: `pnpm test:browser` (AGENTS.md).
// Through the build's own Vite config, as the jsdom tests are (`vitest.config.ts`).

/** The checkout's root, where a copy's diff names its files from: asked of git only by a test that checks a copy. */
const root = () => execFileSync("git", ["rev-parse", "--show-toplevel"], { cwd: fileURLToPath(new URL(".", import.meta.url)), encoding: "utf8" }).trim();

export default mergeConfig(
  viteConfig,
  defineConfig({
    // The CommonJS the tests load, bundled before any test runs and in one go, so every module
    // shares one React: found one by one as tests import them, each would bring its own copy.
    // React, and the test host's Testing Library and axe. Nothing else is bundled: UI SDK and the
    // package's own modules are ES modules, served as they are.
    optimizeDeps: {
      noDiscovery: true,
      include: ["react", "react/jsx-runtime", "react/jsx-dev-runtime", "react/compiler-runtime", "react-dom", "react-dom/client", "@testing-library/dom", "axe-core"],
    },
    test: {
      include: ["**/*.browser.test.{ts,tsx}"],
      exclude: ["**/node_modules/**", "dist/**"],
      // The real pointer put back in the page's corner before each test: one page runs a worker's files in turn.
      setupFiles: ["./workbench/pointer.fixture.ts"],
      testTimeout: 60_000,
      browser: {
        enabled: true,
        provider: playwright(),
        headless: true,
        // A failure says what failed in words; a screenshot would be a file in the tree.
        screenshotFailures: false,
        // A window wide enough for a frame, so nothing a test traces wraps by the window's width.
        viewport: { width: 1280, height: 900 },
        instances: [{ browser: "chromium" }],
        commands: {
          /**
           * Moves the real pointer to the page's top-left corner, as Playwright's mouse moves it: no
           * element to find, nothing to wait for. The setup file's, before each test (`workbench/pointer.fixture.ts`).
           */
          parkPointer: ({ page }) => page.mouse.move(0, 0),
          /**
           * What `git apply --check` says of a patch against this checkout's files: empty where it takes
           * it. A copy Tweak mode builds in the browser, from what it read there, held to the real file
           * as the copy engine's own Node test holds its diffs (`inspect/copy/copy.test.ts`).
           */
          gitApplyCheck: (_context, patch: string) => {
            try {
              execFileSync("git", ["apply", "--check", "-"], { cwd: root(), input: patch, encoding: "utf8", stdio: ["pipe", "pipe", "pipe"] });
              return "";
            } catch (error) {
              return String((error as { stderr?: string }).stderr || error);
            }
          },
        },
      },
    },
  }),
);
