// The patterns' files, as the isolated view's Part panel points into them, beside the primitives'
// (`UI_SOURCES`, from `@loupe/ui/workbench`): their `.css` and this workbench's frames'
// (`frame.css`), which its surfaces adopt; `tokens.ts`; the components' `.tsx`; the props
// file `pnpm props` writes.

import type { InspectSources } from "@loupe/ui/workbench";

/** The patterns' files, from this folder. */
export const PATTERNS_SOURCES: InspectSources = {
  from: "packages/patterns/workbench/",
  css: {
    ...import.meta.glob<string>("../src/**/*.css", { query: "?raw", import: "default", eager: true }),
    ...import.meta.glob<string>("./frame.css", { query: "?raw", import: "default", eager: true }),
  },
  tokens: import.meta.glob<string>("../src/tokens.ts", { query: "?raw", import: "default", eager: true }),
  code: import.meta.glob("../src/**/*.tsx", { query: "?raw", import: "default" }),
  props: import.meta.glob("./props.json", { import: "default", eager: true }),
};
