// The parts tree's rows as Chromium draws the board (tells.ts): a closed Tooltip's words are a
// part hidden now, dimmed and said to be, though its words are in the DOM; opened, it is a part
// like the others, its row read again. A part with no box of its own (`display: contents`) is drawn
// where its words are, and one in a closed Collapsible keeps its words. jsdom lays nothing out, so nothing is hidden there.

import axe from "axe-core";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeAll, expect, it, vi } from "vitest";
import { userEvent } from "vitest/browser";
import { Button, Collapsible, CollapsiblePanel, CollapsibleTrigger, Tooltip } from "../../../src/index.js";
import { WORKBENCH_STYLESHEET } from "../../stylesheet.js";
import { Example, type Page, WORKBENCH_PAGE_CSS, Workbench } from "../index.js";
import { freshView } from "./view.fixture.js";

const PAGE: Page = {
  id: "tooltip",
  name: "Tooltip",
  group: "Overlays",
  doc: "# Tooltip\n\nSays a few words.\n",
  examples: [
    <Example key="named" title="Named">
      <div style={{ padding: 60 }}>
        <Tooltip words="Copies it">
          <Button variant="primary">Copy</Button>
        </Tooltip>
        <span data-slot="bare" style={{ display: "contents" }}>
          No box
        </span>
        <Collapsible>
          <CollapsibleTrigger>More</CollapsibleTrigger>
          <CollapsiblePanel>
            <Button>Inside</Button>
          </CollapsiblePanel>
        </Collapsible>
      </div>
    </Example>,
  ],
};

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
  history.replaceState(null, "", location.pathname);
});

const dialog = () => document.querySelector("dialog[open]") as HTMLDialogElement;
const copy = () => dialog().querySelector('.wb-isolated-half[data-theme="light"] [data-loupe-surface]')?.shadowRoot?.querySelector("button") as HTMLElement;
/** What tells each row from the others, as read: its words, its props, and whether it is hidden. */
const described = () => [...dialog().querySelectorAll(".wb-tree-about")].map((about) => about.textContent);

/** The rest of the rows: the part with no box, then a closed Collapsible, its trigger, its panel, and the Button in it. */
const REST = ["No box", "More", "More", "", "Inside hidden"];

it("says a closed popup is hidden, and reads it again as it opens and closes", async () => {
  freshView();
  location.hash = "#tooltip/named/inspect";
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  act(() => root?.render(<Workbench title="@loupe/test" intro="Pages." nav="Pages" pages={[PAGE]} stylesheet={WORKBENCH_STYLESHEET} folder="src/" storage="loupe-test-tells" />));
  await vi.waitFor(() => expect(dialog()?.querySelector(".wb-pick-chip")).not.toBeNull());
  await Promise.all(dialog().getAnimations().map((animation) => animation.finished));
  await userEvent.keyboard("p");
  await vi.waitFor(() => expect(described()).toEqual(["Copy", "Copies it hidden", ...REST]));
  const rows = [...dialog().querySelectorAll<HTMLElement>(".wb-tree-row")];
  expect(rows.map((row) => row.dataset.hidden).filter(Boolean)).toEqual(["itself", "itself"]);
  // A row with rows in it isn't named by theirs, whose words that one rule counts as its own (an APG
  // tree nests them): it judges the rows with none.
  const own = "label-content-name-mismatch";
  const whole = await axe.run(dialog().querySelector(".wb-parts") as HTMLElement, { rules: { [own]: { enabled: false } } });
  expect(whole.violations).toEqual([]);
  const leaves = await axe.run([...dialog().querySelectorAll<HTMLElement>(".wb-tree-item:not([aria-expanded])")], { runOnly: [own] });
  expect(leaves.violations).toEqual([]);
  expect(leaves.passes.flatMap((rule) => rule.nodes).length).toBeGreaterThan(0);

  // The component live: its Tooltip opens, and its row is one like the others.
  await userEvent.keyboard("b");
  await userEvent.hover(copy());
  await vi.waitFor(() => expect(described()).toEqual(["Copy", "Copies it", ...REST]), { timeout: 3000 });
  await userEvent.hover(dialog().querySelector(".wb-parts-title") as HTMLElement);
  await vi.waitFor(() => expect(described()).toEqual(["Copy", "Copies it hidden", ...REST]), { timeout: 3000 });
});
