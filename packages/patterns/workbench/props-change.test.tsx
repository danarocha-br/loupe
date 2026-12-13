// @vitest-environment jsdom
// A pattern's props changed in the Part panel (`@loupe/ui/workbench`'s Tweak mode; the
// workbench-props spec, decision 6, P3), as on a primitive: under Tweak, the prop this package's
// props file says can change has its field, and a change redraws that PropRow on both boards
// through React's `overrideProps`, a tweak to copy as its JSX, never to save. Its primitive half,
// fields, copies, how long a tweak lasts and what undoes it, is `@loupe/ui`'s (`workbench/shell/inspect/props-change.test.tsx`).
// The hook goes in before React DOM loads: `@loupe/ui/workbench/renderer` is this file's first
// import, as it is this workbench's `main.tsx`'s.

import "@loupe/ui/workbench/renderer";
import { axeViolations } from "@loupe/ui/testing";
import { Example, type Page, UI_SOURCES, Workbench } from "@loupe/ui/workbench";
import { within } from "@testing-library/dom";
import { userEvent } from "@testing-library/user-event";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PropRow } from "../src/index.js";
import { PROP_ITEMS, WORDS } from "../src/samples.js";
import { PATTERNS_SOURCES } from "./sources.js";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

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
const writeText = vi.fn(async (_text: string) => {});

afterEach(() => {
  act(() => root?.unmount());
  container?.remove();
  history.replaceState(null, "", location.pathname);
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/** Each board's Rows' variants, its PropRow's among them, light then dark. */
const variants = () =>
  [...document.querySelectorAll<HTMLElement>("dialog [data-wb-isolated-board] [data-loupe-surface]")].map((host) => [...(host.shadowRoot?.querySelectorAll("[data-row]") ?? [])].map((each) => each.getAttribute("data-row")));

describe("a pattern's props, changed in the Part panel", () => {
  it("redraws its PropRow on both boards, a tweak copied as its JSX, with nothing axe objects to", async () => {
    vi.stubGlobal("matchMedia", (query: string) => ({ matches: false, media: query, addEventListener() {}, removeEventListener() {} }));
    vi.stubGlobal("fetch", async () => new Response(null, { status: 200 }));
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    HTMLDialogElement.prototype.showModal ??= () => {};
    HTMLDialogElement.prototype.close ??= () => {};
    vi.spyOn(HTMLDialogElement.prototype, "showModal").mockImplementation(function (this: HTMLDialogElement) {
      this.setAttribute("open", "");
    });
    location.hash = "#prop-row/row/inspect";
    container = document.createElement("div");
    document.body.append(container);
    root = createRoot(container);
    act(() => root?.render(<Workbench title="@loupe/patterns" intro="Patterns." nav="Patterns" pages={[PAGE]} stylesheet="" folder="packages/patterns/src/" storage="loupe-test-patterns-change" inspect={[UI_SOURCES, PATTERNS_SOURCES]} />));
    const dialog = () => within(document.querySelector("dialog") as HTMLElement);
    await userEvent.click(dialog().getByRole("button", { name: "Parts" }));
    const row = dialog().getByRole("treeitem", { name: /^PropRow/ });
    act(() => row.focus());
    await userEvent.keyboard("{Enter}");
    const panel = document.querySelector(".wb-part-panel") as HTMLElement;
    await userEvent.click(within(panel).getByRole("switch", { name: "Tweak" }));
    const region = within(within(panel).getByRole("region", { name: /^Props/ }));
    const before = variants();
    expect(before.every((board) => board.includes("inset"))).toBe(true);
    // Given no variant, it is at its default: under "N more", its options a radio each.
    await userEvent.click(region.getByText(/ more$/));
    await userEvent.click(within(region.getByRole("radiogroup", { name: "variant" })).getByRole("radio", { name: "ruled" }));
    expect(variants().every((board) => board.includes("ruled") && !board.includes("inset"))).toBe(true);
    expect(region.getByText("was inset")).toBeTruthy();
    await userEvent.click(within(panel).getByRole("button", { name: "1 tweak" }));
    expect(await axeViolations(panel)).toEqual([]);
    await userEvent.click(within(panel).getByRole("button", { name: "Copy changes" }));
    expect(writeText.mock.lastCall?.[0]).toBe('1 tweak in PropRow, Row\n\n- PropRow variant inset → ruled\n\nPropRow, Row (#prop-row/row):\n<PropRow variant="ruled" />\n');
  });
});
