// The patterns' own workbench (ADR 0012): every pattern in each of its states with its sample
// data, light and dark side by side, inside the real shadow-root surface under the Toolbar's
// stylesheet, with its `.md` beside it, drawn in `@loupe/ui`'s workbench shell. `pnpm --filter
// @loupe/patterns dev` serves it; nothing here ships, and nothing here imports Loupe
// (`src/boundary.test.ts`).

// First, before React DOM loads: the hook Tweak mode changes an instance's props through.
import "@loupe/ui/workbench/renderer";
import { mountWorkbench, UI_SOURCES } from "@loupe/ui/workbench";
import { FAMILY, PATTERNS_RELATED, WORKBENCH_TITLES } from "@loupe/ui/workbench/family";
import { SHEET_WIDTH } from "../src/samples.js";
import { PATTERNS } from "./patterns.js";
import { PATTERNS_SOURCES } from "./sources.js";
import { WORKBENCH_STYLESHEET } from "./stylesheet.js";

const draw = mountWorkbench({
  title: WORKBENCH_TITLES.patterns,
  intro: "Every pattern in each of its states, with its sample data, light and dark, inside the real surface.",
  nav: "Patterns",
  pages: PATTERNS,
  stylesheet: WORKBENCH_STYLESHEET,
  folder: "packages/patterns/src/",
  storage: "loupe-patterns-workbench",
  // The primitives' workbench beside it: the switch to it, and on each pattern's page the primitives it draws.
  family: FAMILY,
  related: PATTERNS_RELATED,
  // A pattern's frame is as wide as what stands in the sheet, so it draws as it does in the Toolbar; a stage that stands in for the window names its own.
  frameWidth: SHEET_WIDTH,
  // What the isolated view's Part panel points into: the primitives' files and the patterns', since
  // the Toolbar's stylesheet and its host's tokens are made of both.
  inspect: [UI_SOURCES, PATTERNS_SOURCES],
});

// An edit of a pattern's states or its sample data draws them again in place, the reader's settings and the page's state kept.
import.meta.hot?.accept("./patterns.js", (next) => {
  if (next) draw({ pages: next.PATTERNS as typeof PATTERNS });
});
// An edit of a pattern's or a primitive's module reaches the family's links as text
// (`@loupe/ui/workbench/family` reads them raw): they are drawn again in place, rather than the page reloaded.
import.meta.hot?.accept("@loupe/ui/workbench/family", (next) => {
  if (next) draw({ family: next.FAMILY as typeof FAMILY, related: next.PATTERNS_RELATED as typeof PATTERNS_RELATED });
});
