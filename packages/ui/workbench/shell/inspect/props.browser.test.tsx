// Tweak mode's props (props.tsx, tweaks/playground.ts) on Button's Playground, in Chromium: a prop
// changed in the Part panel redraws the component on both boards, its rows read again by the trace
// (a size's height drawn from another token); a token tweak drawn over it; and once the view closes,
// the page's Playground draws the same props. The fields' names, keys and copies are
// `props.test.tsx`'s.

import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { userEvent } from "vitest/browser";
import { WORKBENCH_STYLESHEET } from "../../stylesheet.js";
import { BUTTON_EXAMPLES, BUTTON_PLAYGROUND } from "../../states/button.js";
import { type Page, WORKBENCH_PAGE_CSS, Workbench } from "../index.js";
import { PropName } from "./props.js";
import { forgetPressed } from "./tweaks/playground.js";
import { forgetTweaks } from "./tweaks/state.js";
import { UI_SOURCES } from "./ui-sources.js";
import { freshView } from "./view.fixture.js";

const PAGE: Page = { id: "button", name: "Button", group: "Actions", doc: "# Button\n\nPresses.\n", playground: BUTTON_PLAYGROUND };

beforeAll(() => {
  const style = document.createElement("style");
  style.textContent = WORKBENCH_PAGE_CSS;
  document.head.append(style);
});

let container: HTMLElement | undefined;
let root: Root | undefined;

afterEach(() => {
  act(() => root?.unmount());
  container?.remove();
  act(() => {
    forgetTweaks();
    forgetPressed();
  });
  history.replaceState(null, "", location.pathname);
});

const boards = () => [...document.querySelectorAll<HTMLElement>("dialog[open] [data-wb-isolated-board]")];
const buttonOn = (host: HTMLElement | null | undefined) => host?.shadowRoot?.querySelector("button") as HTMLButtonElement | undefined;
const boardButton = (board: HTMLElement) => buttonOn(board.querySelector<HTMLElement>("[data-loupe-surface]"));
const panel = () => document.querySelector("dialog[open] .wb-part-panel") as HTMLElement;

/** A row of the panel by its property: its value's words and its token's. */
function row(property: string) {
  const header = [...panel().querySelectorAll('th[scope="row"]')].find((cell) => cell.textContent?.replace(", tweaked", "") === property) as HTMLElement;
  const cells = [...(header.parentElement as HTMLElement).querySelectorAll("td")];
  return { values: cells.slice(0, -1).map((cell) => cell.textContent?.trim()), token: cells.at(-1)?.querySelector(".wb-part-tokens")?.textContent };
}

/** The Playground's view, its Button pinned by a click on the light board, Tweak mode on. */
async function tweaking() {
  freshView();
  location.hash = "#button/playground/inspect";
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  act(() => root?.render(<Workbench title="@loupe/test" intro="Pages." nav="Pages" pages={[PAGE]} stylesheet={WORKBENCH_STYLESHEET} folder="src/" storage="loupe-test-props" inspect={[UI_SOURCES]} />));
  await vi.waitFor(() => expect(boards().length === 2 && boards().every((board) => boardButton(board))).toBe(true));
  await userEvent.click(boardButton(boards()[0] as HTMLElement) as HTMLElement);
  await vi.waitFor(() => expect(panel()?.querySelector("table")).toBeTruthy());
  await userEvent.click(panel().querySelector('[role="switch"]') as HTMLElement);
  await vi.waitFor(() => expect(panel().querySelector('select[aria-label="size"]')).toBeTruthy());
}

describe("Tweak mode's props on a Playground", () => {
  it("redraws the component on both boards, its rows read again, and the page's Playground draws it once the view closes", async () => {
    await tweaking();
    expect(boards().map((board) => boardButton(board)?.offsetHeight)).toEqual([28, 28]);
    expect(row("height")).toEqual({ values: ["28"], token: "height-md" });

    await userEvent.selectOptions(panel().querySelector('select[aria-label="size"]') as HTMLSelectElement, "lg");
    for (const board of boards()) await vi.waitFor(() => expect(boardButton(board)?.offsetHeight).toBe(36));
    await vi.waitFor(() => expect(row("height")).toEqual({ values: ["36"], token: "height-lg" }));

    // A token's tweak draws over the prop's.
    await userEvent.fill(panel().querySelector('input[aria-label="height-lg"]') as HTMLInputElement, "44");
    for (const board of boards()) await vi.waitFor(() => expect(boardButton(board)?.offsetHeight).toBe(44));
    expect(panel().querySelector(".wb-tweak-count")?.textContent).toBe("2 tweaks");

    await userEvent.click([...document.querySelectorAll<HTMLElement>("dialog[open] button")].find((button) => button.textContent === "Close") as HTMLElement);
    await vi.waitFor(() => expect(document.querySelector("dialog[open]")).toBeNull());
    // The page's Playground: the prop, never the token's value, which stays in the view.
    const page = [...(document.getElementById("button--playground")?.querySelectorAll<HTMLElement>("[data-loupe-surface]") ?? [])];
    expect(page.map((host) => buttonOn(host)?.offsetHeight)).toEqual([36, 36]);
    expect(document.getElementById("button--playground")?.querySelector(".wb-frame-line")?.textContent).toBe('<Button size="lg"><Icon />Discard</Button>');
  });
});

describe("the Props section's names", () => {
  it("wrap only where a word of a name begins, at the panel's width, never inside one", async () => {
    freshView();
    location.hash = "#button/looks/inspect";
    container = document.createElement("div");
    document.body.append(container);
    root = createRoot(container);
    const looks: Page = { id: "button", name: "Button", group: "Actions", doc: "# Button\n\nPresses.\n", examples: BUTTON_EXAMPLES };
    act(() => root?.render(<Workbench title="@loupe/test" intro="Pages." nav="Pages" pages={[looks]} stylesheet={WORKBENCH_STYLESHEET} folder="src/" storage="loupe-test-props" inspect={[UI_SOURCES]} />));
    await vi.waitFor(() => expect(boards().length === 2 && boards().every((board) => boardButton(board))).toBe(true));
    await userEvent.click(boardButton(boards()[0] as HTMLElement) as HTMLElement);
    await vi.waitFor(() => expect(panel()?.querySelector(".wb-part-props")).toBeTruthy());
    // Vitest serves the modules from the package's root, where the parts can't tell a component's
    // file (parts.ts): the section has no rows of its own here. A row drawn in it, as the section
    // draws one, has its width and its CSS.
    const host = document.createElement("div");
    panel().querySelector(".wb-part-props")?.append(host);
    const rows = createRoot(host);
    act(() =>
      rows.render(
        <dl className="wb-part-props-read">
          <div>
            <dt>
              <PropName name="focusableWhenDisabled" />
            </dt>
            <dd>
              <span className="wb-part-props-value">default</span>
              <span className="wb-part-props-options">false · true</span>
            </dd>
          </div>
        </dl>,
      ),
    );
    const name = host.querySelector("dt") as HTMLElement;
    const lines = (node: Node) => {
      const range = document.createRange();
      range.selectNodeContents(node);
      return range.getClientRects().length;
    };
    // Each word, a text node between <wbr>s, on one line; the name, at this width, on more than one.
    const words = [...name.childNodes].filter((node) => node.nodeType === Node.TEXT_NODE);
    expect(words.map((word) => word.textContent)).toEqual(["focusable", "When", "Disabled"]);
    expect(words.map(lines)).toEqual([1, 1, 1]);
    const tops = words.map((word) => {
      const range = document.createRange();
      range.selectNodeContents(word);
      return Math.round(range.getBoundingClientRect().top);
    });
    expect(new Set(tops).size).toBeGreaterThan(1);
    act(() => rows.unmount());
  });
});
