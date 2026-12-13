// For the jsdom tests of Text and Radius (`text.test.tsx`, `radius.test.tsx`): the isolated view
// of a Collapsible, open, with what jsdom can't do done by hand. jsdom lays nothing out and has no
// cascade: every part is drawn at 100, 100, 120 by 28 from its board's top left; a text's lines
// are what `lines` gives; an element's computed style is jsdom's own with what `styles` gives
// over it, by the element's text.

import { within } from "@testing-library/dom";
import { userEvent } from "@testing-library/user-event";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, vi } from "vitest";
import { Button, CheckIcon, Collapsible, CollapsiblePanel, CollapsibleTrigger } from "../../../src/index.js";
import { Example, type Page, Workbench } from "../index.js";
import { freshView, halfOf } from "./view.fixture.js";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

/** A page with one example: Collapsible, CollapsibleTrigger (its own text, "Details"), CheckIcon, CollapsiblePanel, Button (its own, "Go"). */
const PAGE: Page = {
  id: "collapsible",
  name: "Collapsible",
  group: "Layout",
  doc: "# Collapsible\n\nShows and hides.\n",
  examples: [
    <Example key="open" title="Open">
      <Collapsible defaultOpen>
        <CollapsibleTrigger>
          Details <CheckIcon size={12} />
        </CollapsibleTrigger>
        <CollapsiblePanel>
          <Button>Go</Button>
        </CollapsiblePanel>
      </Collapsible>
    </Example>,
  ],
};

/** The computed style each test gives an element, over jsdom's, by the element's text: `{ Go: { "font-size": "13px" } }`. */
export const styles: Record<string, Record<string, string>> = {};

/** The client rects a test gives a text node's range, by its text; none by default. */
export const lines: Record<string, DOMRect[]> = {};

let container: HTMLElement | undefined;
let root: Root | undefined;

/** Opens the Collapsible's isolated view. */
export const draw = () => {
  location.hash = "#collapsible/open/inspect";
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  act(() => root?.render(<Workbench title="@loupe/test" intro="Pages." nav="Pages" pages={[PAGE]} stylesheet="" folder="src/" storage="loupe-test-workbench" />));
};

export const dialog = () => document.querySelector("dialog") as HTMLDialogElement;
export const view = () => within(dialog());
export const lightBoard = () => view().getByRole("group", { name: "Light board" });
export const darkBoard = () => view().getByRole("group", { name: "Dark board" });
export const status = () => view().getByRole("status");
/** A board's component, inside its surface's shadow root. */
export const component = (board: HTMLElement) => within(board.querySelector("[data-loupe-surface]")?.shadowRoot as unknown as HTMLElement);
export const keys = (text: string) => act(() => userEvent.keyboard(text));
/** Leaves the boards with the pointer: nothing pointed at. */
export const leave = () => act(() => halfOf(lightBoard()).dispatchEvent(new Event("pointerleave")));
/** Pins a part by a click on the light board, then leaves the boards. */
export const pin = async (name: string) => {
  await userEvent.click(component(lightBoard()).getByRole("button", { name }));
  leave();
};
/** The elements a board's half draws that `selector` finds: its outlines, its marks and its labels. */
export const marks = (board: HTMLElement, selector: string) => [...halfOf(board).querySelectorAll<HTMLElement>(selector)];
export const labels = (board: HTMLElement) => marks(board, ".wb-label").map((label) => label.textContent);

beforeEach(() => {
  freshView();
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
    return this.getRootNode() instanceof ShadowRoot ? new DOMRect(100, 100, 120, 28) : new DOMRect(0, 0, 0, 0);
  });
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(800);
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(600);
  vi.stubGlobal("matchMedia", (query: string) => ({ matches: false, media: query, addEventListener() {}, removeEventListener() {} }));
  const computed = window.getComputedStyle.bind(window);
  vi.spyOn(window, "getComputedStyle").mockImplementation((element, pseudo) => {
    const style = computed(element, pseudo);
    const given = styles[element.textContent?.trim() ?? ""];
    if (!given) return style;
    const camel = (property: string) => property.replace(/-([a-z])/g, (_, letter: string) => letter.toUpperCase());
    const named = Object.fromEntries(Object.entries(given).map(([property, value]) => [camel(property), value]));
    return new Proxy(style, {
      get: (target, key) => {
        if (key === "getPropertyValue") return (property: string) => given[property] ?? target.getPropertyValue(property);
        if (typeof key === "string" && key in named) return named[key];
        const value = Reflect.get(target, key, target);
        return typeof value === "function" ? value.bind(target) : value;
      },
    });
  });
  (Range.prototype as unknown as { getClientRects?: () => DOMRect[] }).getClientRects = function (this: Range) {
    return lines[this.startContainer.textContent?.trim() ?? ""] ?? [];
  };
  vi.spyOn(HTMLDialogElement.prototype, "showModal").mockImplementation(function (this: HTMLDialogElement) {
    this.setAttribute("open", "");
  });
  vi.spyOn(HTMLDialogElement.prototype, "close").mockImplementation(function (this: HTMLDialogElement) {
    if (!this.hasAttribute("open")) return;
    this.removeAttribute("open");
    this.dispatchEvent(new Event("close"));
  });
});

afterEach(() => {
  act(() => root?.unmount());
  root = undefined;
  container?.remove();
  container = undefined;
  for (const key of Object.keys(styles)) delete styles[key];
  for (const key of Object.keys(lines)) delete lines[key];
  delete (Range.prototype as unknown as { getClientRects?: unknown }).getClientRects;
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  localStorage.clear();
  history.replaceState(null, "", location.pathname);
});

HTMLDialogElement.prototype.showModal ??= () => {};
HTMLDialogElement.prototype.close ??= () => {};
