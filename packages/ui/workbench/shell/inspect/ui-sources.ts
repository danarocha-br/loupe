// The primitives' files, as the isolated view's Part panel points into them (`sources.ts`): their
// `.css` and the frames' (`../frames.css`), which every workbench's surfaces adopt; `tokens.ts`;
// the components' `.tsx`; the props file `pnpm props` writes. Both workbenches give them, the
// patterns' since it draws with the primitives under a stylesheet made of both, through
// `@loupe/ui/workbench`: no path of this package's is written outside it.

import type { InspectSources } from "./sources.js";

/** The primitives' files, from this folder. */
export const UI_SOURCES: InspectSources = {
  from: "packages/ui/workbench/shell/inspect/",
  css: {
    ...import.meta.glob<string>("../../../src/**/*.css", { query: "?raw", import: "default", eager: true }),
    ...import.meta.glob<string>("../frames.css", { query: "?raw", import: "default", eager: true }),
  },
  tokens: import.meta.glob<string>("../../../src/tokens.ts", { query: "?raw", import: "default", eager: true }),
  code: import.meta.glob("../../../src/**/*.tsx", { query: "?raw", import: "default" }),
  props: import.meta.glob("../../props.json", { import: "default", eager: true }),
};
