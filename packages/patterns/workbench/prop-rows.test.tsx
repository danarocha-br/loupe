// @vitest-environment jsdom
// The Part panel's Props section on a pattern (`@loupe/ui/workbench`'s `propRows`), from this
// package's props file as the workbench gives it (`sources.ts`): a pattern's props are its own
// file's, the same rows as a primitive's, its objects and callbacks inspect only with their
// reason; a primitive inside it is the primitives' file's. Pinned in the Part panel, its Props
// section draws those rows, with nothing axe objects to. Its primitive half is `@loupe/ui`'s
// (`workbench/shell/inspect/prop-rows.test.ts`, `props.test.tsx`).

import { axeViolations } from "@loupe/ui/testing";
import { Example, liveComponent, type Page, type Part, propRows, readParts, resolveSources, UI_SOURCES, Workbench } from "@loupe/ui/workbench";
import { within } from "@testing-library/dom";
import { userEvent } from "@testing-library/user-event";
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Legend, PropRow } from "../src/index.js";
import { PROP_ITEMS, WORDS } from "../src/samples.js";
import { cleanup, renderInSurface } from "../src/testing.fixture.js";
import { PATTERNS_SOURCES } from "./sources.js";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

afterEach(cleanup);

const sources = resolveSources([UI_SOURCES, PATTERNS_SOURCES]);

/** The parts drawn, outermost first, every level. */
const every = (parts: readonly Part[]): Part[] => parts.flatMap((part) => [part, ...every(part.children)]);

/** The rows of the first part named `name` in what `ui` draws. */
function rowsOf(ui: ReactNode, name: string) {
  const screen = renderInSurface(<div data-content="">{ui}</div>);
  const part = every(readParts(screen.shadow.querySelector("[data-content]") as Element)).find((each) => each.name === name) as Part;
  const rendered = liveComponent(part.element, name);
  return propRows(rendered && sources.props?.(rendered.file, rendered.name), rendered, part.element);
}

describe("a pattern's props, from the patterns' props file", () => {
  it("gives a pattern's options and its default, the generator's, and folds its objects and callbacks with their reason", () => {
    const none = () => {};
    const rows = rowsOf(<PropRow item={PROP_ITEMS[0] as never} words={WORDS.inspector} onSet={none} onText={none} onReset={none} onSelect={none} onHover={none} />, "PropRow");
    expect(rows.editable.map((row) => [row.name, row.value, row.origin, row.options])).toEqual([["variant", "inset", "default", ["inset", "item", "pair", "ruled"]]]);
    expect(rows.inspectOnly.map((row) => [row.name, row.reason])).toEqual([
      ["item", "OBJECT"],
      ["onHover", "FUNCTION"],
      ["onReset", "FUNCTION"],
      ["onSelect", "FUNCTION"],
      ["onSet", "FUNCTION"],
      ["onText", "FUNCTION"],
      ["oneLine", "FUNCTION"],
      ["words", "OBJECT"],
    ]);
  });

  it("gives one whose props are all objects none to change, every one inspect only", () => {
    const rows = rowsOf(<Legend words={WORDS.inspector} marks={{ several: false, some: false, app: true, default: true }} />, "Legend");
    expect(rows.editable).toEqual([]);
    expect(rows.inspectOnly.map((row) => [row.name, row.value, row.reason])).toEqual([
      ["marks", "{…}", "OBJECT"],
      ["words", "{…}", "OBJECT"],
    ]);
  });
});

describe("a pattern's Props section, in the Part panel", () => {
  const none = () => {};
  /** A page of one example, a PropRow, as this workbench would draw it. */
  const PAGE: Page = {
    id: "prop-row",
    name: "PropRow",
    group: "Inspector",
    doc: "# PropRow\n\nA prop.\n",
    examples: [
      <Example key="row" title="Row">
        <PropRow item={PROP_ITEMS[0] as never} words={WORDS.inspector} onSet={none} onText={none} onReset={none} onSelect={none} onHover={none} />
      </Example>,
    ],
  };
  let container: HTMLElement | undefined;
  let root: Root | undefined;

  afterEach(() => {
    act(() => root?.unmount());
    container?.remove();
    history.replaceState(null, "", location.pathname);
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("draws its rows read-only, its objects and callbacks folded with what their reasons mean, with nothing axe objects to", async () => {
    vi.stubGlobal("matchMedia", (query: string) => ({ matches: false, media: query, addEventListener() {}, removeEventListener() {} }));
    vi.stubGlobal("fetch", async () => new Response(null, { status: 200 }));
    HTMLDialogElement.prototype.showModal ??= () => {};
    HTMLDialogElement.prototype.close ??= () => {};
    vi.spyOn(HTMLDialogElement.prototype, "showModal").mockImplementation(function (this: HTMLDialogElement) {
      this.setAttribute("open", "");
    });
    location.hash = "#prop-row/row/inspect";
    container = document.createElement("div");
    document.body.append(container);
    root = createRoot(container);
    act(() => root?.render(<Workbench title="@loupe/patterns" intro="Patterns." nav="Patterns" pages={[PAGE]} stylesheet="" folder="packages/patterns/src/" storage="loupe-test-patterns-props" inspect={[UI_SOURCES, PATTERNS_SOURCES]} />));
    const dialog = () => within(document.querySelector("dialog") as HTMLElement);
    await userEvent.click(dialog().getByRole("button", { name: "Parts" }));
    const row = dialog().getByRole("treeitem", { name: /^PropRow/ });
    act(() => row.focus());
    await userEvent.keyboard("{Enter}");
    const panel = document.querySelector(".wb-part-panel") as HTMLElement;
    const region = within(panel).getByRole("region", { name: /^Props/ });
    expect(region.querySelector("h4")?.textContent).toBe("Props<PropRow>read-only");
    const rows = [...region.querySelectorAll(".wb-part-props-read > div")].filter((each) => each.querySelector(".wb-part-props-choice"));
    expect(rows.map((each) => [each.querySelector("dt")?.textContent, ...[...each.querySelectorAll(".wb-part-props-choice")].map((option) => `${option.textContent}${option.hasAttribute("data-chosen") ? " *" : ""}`)])).toEqual([["variant", "inset *", "item", "pair", "ruled"]]);
    await userEvent.click(within(region).getByText(/ more$/));
    expect([...region.querySelectorAll(".wb-part-props-reasons dt")].map((each) => each.textContent)).toEqual(["object", "function"]);
    expect(await axeViolations(panel)).toEqual([]);
  });
});
