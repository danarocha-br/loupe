// The design system's own workbench (ADR 0011): every primitive in each of its states, light
// and dark side by side, inside the real shadow-root surface, with its `.md` beside it, drawn
// in the workbench shell (`shell/`, `@loupe/ui/workbench`) the patterns' workbench shares (ADR
// 0012). `pnpm --filter @loupe/ui dev` serves it; nothing here ships, and nothing here imports
// Loupe (boundary.test.ts).

// First, before React DOM loads: the hook Tweak mode changes an instance's props through.
import "./shell/inspect/tweaks/renderer.js";
import { PRIMITIVES } from "./primitives.js";
import { mountWorkbench, UI_SOURCES } from "./shell/index.js";
import { WORKBENCH_STYLESHEET } from "./stylesheet.js";

const draw = mountWorkbench({
  title: "@loupe/ui",
  intro: "Every primitive in each of its states, light and dark, inside the real surface.",
  nav: "Primitives",
  pages: PRIMITIVES,
  // The system's stylesheet with the workbench's frame layout as its top layer, where a consumer's patterns go.
  stylesheet: WORKBENCH_STYLESHEET,
  folder: "packages/ui/src/",
  storage: "loupe-ui-workbench",
  // What the isolated view's Part panel points into: a literal's rule, a token's line, a part's
  // file. The primitives', and this workbench's frames, which its surfaces adopt.
  inspect: [UI_SOURCES, { from: "packages/ui/workbench/", css: import.meta.glob<string>("./frame.css", { query: "?raw", import: "default", eager: true }) }],
});

// An edit of a primitive's states draws them again in place, the reader's settings and the page's state kept.
import.meta.hot?.accept("./primitives.js", (next) => {
  if (next) draw({ pages: next.PRIMITIVES as typeof PRIMITIVES });
});
