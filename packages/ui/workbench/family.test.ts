// The workbenches as one set of docs (`family.ts`): what a pattern draws from `@loupe/ui`, read
// from its source, and each workbench's pages, read from the list it draws them from.

import { describe, expect, it } from "vitest";
import { builtWith, FAMILY, foldersByName, pageNames, PATTERNS_RELATED, UI_RELATED, uiImports, usedIn } from "./family.js";
import { PRIMITIVES } from "./primitives.js";
import LIST from "./primitives.ts?raw";

const INDEX = `
export { Button, type ButtonProps, variantAttributes } from "./button/button.js";
export { Card, CardHead as Head } from "./card/card.js";
export * from "./icon/icon.js";
export { PRIMITIVES_CSS } from "./styles.js";
`;
// A module's import of `names`, built: one written out whole would read as this test's own (`src/boundary.test.ts`).
const imports = (names: string, from = "@loupe/ui", kind = "") => [`${"im"}port${kind} {`, names, "} from", JSON.stringify(from)].join(" ");
const MODULES = { "../src/icon/icon.tsx": "export const PauseIcon = () => null;\nexport function CopyIcon() {}\nconst inner = 1;" };

describe("the family's links", () => {
  it("reads the folder each name of the entry comes from, a module exported whole included, and no type", () => {
    const folders = foldersByName(INDEX, MODULES);
    expect(Object.fromEntries(folders)).toEqual({ Button: "button", variantAttributes: "button", Card: "card", Head: "card", PauseIcon: "icon", CopyIcon: "icon" });
  });

  it("reads what a module imports from @loupe/ui, its values alone", () => {
    const source = [imports("Button, type ButtonProps, Card"), imports("Row", "@loupe/ui", " type"), imports("TOKENS", "@loupe/ui/tokens")].join("\n");
    expect(uiImports(source)).toEqual(["Button", "Card"]);
  });

  it("reads a workbench's pages from its list, in its order", () => {
    const list = `[\n  { id: "card", group: "Surfaces", name: "Card", doc: CARD_MD, playground: { a: 1 } },\n  { id: "copy-flow", group: "Panel chrome", name: "Copy Proposal", doc: X },\n]`;
    expect(pageNames(list)).toEqual([
      { id: "card", name: "Card" },
      { id: "copy-flow", name: "Copy Proposal" },
    ]);
  });

  it("gives each pattern the primitives it draws, each once, by name, and each primitive its patterns", () => {
    const folders = foldersByName(INDEX, MODULES);
    const uiPages = [
      { id: "button", name: "Button" },
      { id: "card", name: "Card" },
      { id: "icon", name: "Icon" },
    ];
    const built = builtWith(
      {
        "../../patterns/src/held/held.tsx": imports("Card, Button, PauseIcon"),
        "../../patterns/src/held/parts.tsx": imports("Button, useNothing"),
        "../../patterns/src/plain/plain.tsx": `import { thing } from "../held/held.js";`,
      },
      folders,
      uiPages,
    );
    expect(built).toEqual({ held: [uiPages[0], uiPages[1], uiPages[2]] });
    expect(usedIn(built, [{ id: "held", name: "HeldForReview" }])).toEqual({ button: [{ id: "held", name: "HeldForReview" }], card: [{ id: "held", name: "HeldForReview" }], icon: [{ id: "held", name: "HeldForReview" }] });
  });

  it("reads every primitive's page from its list, by its id and name, in its order", () => {
    // An entry the list writes another way (its name first, or computed) would drop out of the links: this says so.
    expect(pageNames(LIST)).toEqual(PRIMITIVES.map((page) => ({ id: page.id, name: page.name })));
  });

  it("reads the primitives' pages as the workbench draws them", () => {
    const listed = new Map(PRIMITIVES.map((page) => [page.id, page.name]));
    for (const pages of Object.values(PATTERNS_RELATED.pages)) {
      for (const page of pages) expect(listed.get(page.id)).toBe(page.name);
    }
  });

  it("links the patterns that draw a primitive to it, and back, from the source as it stands", () => {
    expect(PATTERNS_RELATED.pages["held-for-review"]?.map((page) => page.name)).toEqual(["Button", "Card", "Icon", "Row"]);
    expect(UI_RELATED.pages.button?.map((page) => page.name)).toContain("HeldForReview");
    expect(FAMILY.members.map((member) => member.title)).toEqual(["@loupe/ui", "@loupe/patterns"]);
  });
});
