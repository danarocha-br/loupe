// The design system's own workbench (ADR 0011): every primitive in each of its states, light
// and dark side by side, inside the real shadow-root surface, with its `.md` beside it, drawn
// in the workbench shell (`shell/`, `@loupe/ui/workbench`) the patterns' workbench shares (ADR
// 0012). `pnpm --filter @loupe/ui dev` serves it; nothing here ships, and nothing here imports
// Loupe (boundary.test.ts).

// First, before React DOM loads: the hook Tweak mode changes an instance's props through.
import "./shell/inspect/tweaks/renderer.js";
import { FAMILY, UI_RELATED, WORKBENCH_TITLES } from "./family.js";
import { FOUNDATIONS } from "./foundations.js";
import { PRIMITIVES } from "./primitives.js";
import { mountWorkbench, UI_SOURCES } from "./shell/index.js";
import { WORKBENCH_STYLESHEET } from "./stylesheet.js";

const draw = mountWorkbench({
  title: WORKBENCH_TITLES.ui,
  intro: "The tokens, then every primitive in each of its states, light and dark, inside the real surface.",
  nav: "Primitives",
  // The tokens' pages, then the primitives'.
  pages: [...FOUNDATIONS, ...PRIMITIVES],
  // The system's stylesheet with the workbench's frame layout as its top layer, where a consumer's patterns go.
  stylesheet: WORKBENCH_STYLESHEET,
  folder: "packages/ui/src/",
  storage: "loupe-ui-workbench",
  // The patterns' workbench beside it: the switch to it, and on each primitive's page the patterns that draw it.
  family: FAMILY,
  related: UI_RELATED,
  // What the isolated view's Part panel points into: a literal's rule, a token's line, a part's
  // file. The primitives', and this workbench's frames, which its surfaces adopt.
  inspect: [UI_SOURCES, { from: "packages/ui/workbench/", css: import.meta.glob<string>("./frame.css", { query: "?raw", import: "default", eager: true }) }],
});

// An edit of a primitive's states, or of a Foundations page, draws them again in place, the reader's settings and the page's state kept.
let foundations = FOUNDATIONS;
let primitives = PRIMITIVES;
const redraw = () => draw({ pages: [...foundations, ...primitives] });
import.meta.hot?.accept("./foundations.js", (next) => {
  if (!next) return;
  foundations = next.FOUNDATIONS as typeof FOUNDATIONS;
  redraw();
});
import.meta.hot?.accept("./primitives.js", (next) => {
  if (!next) return;
  primitives = next.PRIMITIVES as typeof PRIMITIVES;
  redraw();
});
// An edit of a primitive's or a pattern's module reaches the family's links as text (`family.ts`
// reads them raw): they are drawn again in place, rather than the page reloaded.
import.meta.hot?.accept("./family.js", (next) => {
  if (next) draw({ family: next.FAMILY as typeof FAMILY, related: next.UI_RELATED as typeof UI_RELATED });
});
