// The patterns' own workbench (ADR 0012): every pattern in each of its states with its sample
// data, light and dark side by side, inside the real shadow-root surface under the Toolbar's
// stylesheet, with its `.md` beside it, drawn in `@loupe/ui`'s workbench shell. `pnpm --filter
// @loupe/patterns dev` serves it; nothing here ships, and nothing here imports Loupe
// (`src/boundary.test.ts`).

import { mountWorkbench } from "@loupe/ui/workbench";
import { SHEET_WIDTH } from "../src/samples.js";
import { PATTERNS } from "./patterns.js";
import { WORKBENCH_STYLESHEET } from "./stylesheet.js";

const draw = mountWorkbench({
  title: "@loupe/patterns",
  intro: "Every pattern in each of its states, with its sample data, light and dark, inside the real surface.",
  nav: "Patterns",
  pages: PATTERNS,
  stylesheet: WORKBENCH_STYLESHEET,
  folder: "packages/patterns/src/",
  storage: "loupe-patterns-workbench",
  // A pattern's frame is as wide as what stands in the sheet, so it draws as it does in the Toolbar; a stage that stands in for the window names its own.
  frameWidth: SHEET_WIDTH,
  // What the isolated view's Part panel points into: the patterns' files and the primitives' they
  // draw with, since the Toolbar's stylesheet and its host's tokens are made of both.
  inspect: {
    from: "packages/patterns/workbench/",
    css: {
      ...import.meta.glob<string>("../src/**/*.css", { query: "?raw", import: "default", eager: true }),
      ...import.meta.glob<string>("../../ui/src/**/*.css", { query: "?raw", import: "default", eager: true }),
    },
    tokens: {
      ...import.meta.glob<string>("../../ui/src/tokens.ts", { query: "?raw", import: "default", eager: true }),
      ...import.meta.glob<string>("../src/tokens.ts", { query: "?raw", import: "default", eager: true }),
    },
    code: {
      ...import.meta.glob("../src/**/*.tsx", { query: "?raw", import: "default" }),
      ...import.meta.glob("../../ui/src/**/*.tsx", { query: "?raw", import: "default" }),
    },
  },
});

// An edit of a pattern's states or its sample data draws them again in place, the reader's settings and the page's state kept.
import.meta.hot?.accept("./patterns.js", (next) => {
  if (next) draw({ pages: next.PATTERNS as typeof PATTERNS });
});
