// A component's own tooltip in the isolated view, as Chromium tells its trigger the pointer has
// come (pick.tsx): with a tool on it stays closed, so nothing covers what the board draws; with
// tools off the component is live, and it opens. In a real browser: the pointer entering a part is
// said inside the surface's shadow root alone, which no listener on the board around it hears.

import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeAll, expect, it, vi } from "vitest";
import { userEvent } from "vitest/browser";
import { Button, Tooltip } from "../../../src/index.js";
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
      <div style={{ display: "flex", gap: 80, padding: 60 }}>
        <Tooltip words="Copies it">
          <Button variant="primary">Copy</Button>
        </Tooltip>
        <Button variant="secondary">Other</Button>
      </div>
    </Example>,
  ],
};

/** Past the rest a Tooltip waits for before it opens, 600ms. */
const RESTED = 900;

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

const half = () => document.querySelector('dialog[open] .wb-isolated-half[data-theme="light"]') as HTMLElement;
const shadow = () => half().querySelector("[data-loupe-surface]")?.shadowRoot as ShadowRoot;
const button = (words: string) => [...shadow().querySelectorAll("button")].find((element) => element.textContent === words) as HTMLElement;
const tooltipOpen = () => shadow().querySelector('[role="tooltip"]:popover-open') !== null;
const status = () => document.querySelector("dialog[open] [role=status]")?.textContent;

async function open() {
  freshView();
  location.hash = "#tooltip/named/inspect";
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  act(() => root?.render(<Workbench title="@loupe/test" intro="Pages." nav="Pages" pages={[PAGE]} stylesheet={WORKBENCH_STYLESHEET} folder="src/" storage="loupe-test-tooltip" />));
  await vi.waitFor(() => expect(half()?.querySelector(".wb-pick-chip")).not.toBeNull());
  await Promise.all((document.querySelector("dialog[open]") as HTMLElement).getAnimations().map((animation) => animation.finished));
}

it("stays closed over a part pointed at or pinned while a tool is on", async () => {
  await open();
  await userEvent.hover(button("Copy"));
  // Not by `Button`: here, the parts can't tell a component from its file (`panel.browser.test.tsx`).
  await vi.waitFor(() => expect(half().querySelector(".wb-pick-name")?.textContent).toContain("button"));
  await new Promise((resolve) => setTimeout(resolve, RESTED));
  expect(tooltipOpen()).toBe(false);
  await userEvent.click(button("Copy"));
  await new Promise((resolve) => setTimeout(resolve, RESTED));
  expect(tooltipOpen()).toBe(false);
});

it("opens with the tools off, and closes as the pointer goes, though a tool is on again", async () => {
  await open();
  await userEvent.keyboard("b");
  await vi.waitFor(() => expect(status()).toBe("Tools off, component live"));
  await userEvent.hover(button("Copy"));
  await vi.waitFor(() => expect(tooltipOpen()).toBe(true), { timeout: 3000 });
  await userEvent.keyboard("b");
  await vi.waitFor(() => expect(status()).not.toBe("Tools off, component live"));
  await userEvent.hover(button("Other"));
  await vi.waitFor(() => expect(tooltipOpen()).toBe(false), { timeout: 3000 });
});
