// @vitest-environment jsdom
// Changing a pinned component's props on any frame (props.tsx, focus.tsx, tweaks/overrides.ts; the
// workbench-props spec, decisions 6 to 8, P3), as a reader does it: under Tweak, each prop the
// package's props file says can change has its field, a plain-string child a text field, and a
// change redraws that instance alone, on both boards, through React's own `overrideProps`. Each
// change is a tweak to copy, never to save, as the instance's JSX under its frame. Unpinning, Reset
// or closing the view puts the instance back as it was written. The hook goes in before React DOM
// loads, so `renderer.js` is this file's first import, as it is each workbench's `main.tsx`'s.

import "./tweaks/renderer.js";
import { within } from "@testing-library/dom";
import { userEvent } from "@testing-library/user-event";
import axe from "axe-core";
import { act, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Badge, Button } from "../../../src/index.js";
import { SAVE_TOKEN_META } from "../hot.js";
import { Example, type Page, Workbench } from "../index.js";
import { keptInstances } from "./tweaks/overrides.js";
import { forgetPressed } from "./tweaks/playground.js";
import { forgetTweaks, tweaksOf } from "./tweaks/state.js";
import { UI_SOURCES } from "./ui-sources.js";
import { freshView } from "./view.fixture.js";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const FRAME = "button/looks";

const PAGE: Page = {
  id: "button",
  name: "Button",
  group: "Actions",
  doc: "# Button\n\nPresses.\n",
  examples: [
    <Example key="looks" title="Looks">
      <Button look="primary">Go</Button>
      <Button look="soft">Edit</Button>
      <Button look="soft">
        Inbox <Badge n={2} label="Two new" />
      </Button>
    </Example>,
  ],
};

let container: HTMLElement | undefined;
let root: Root | undefined;
let writeText = vi.fn(async (_text: string) => {});

function draw(hash = `#${FRAME}/inspect`) {
  // The dev server's token, without which there is no Save and no tweak's "copy only" tag.
  document.head.append(Object.assign(document.createElement("meta"), { name: SAVE_TOKEN_META, content: "token" }));
  location.hash = hash;
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  function Host() {
    const [inspect] = useState(() => [UI_SOURCES]);
    return <Workbench title="@loupe/test" intro="Pages." nav="Pages" pages={[PAGE]} stylesheet="" folder="src/" storage="loupe-test-props-change" inspect={inspect} />;
  }
  act(() => root?.render(<Host />));
}

const dialog = () => document.querySelector("dialog") as HTMLDialogElement;
const view = () => within(dialog());
/** Each board's Buttons, as `words:look:size`, light then dark. */
const boards = () =>
  [...dialog().querySelectorAll<HTMLElement>("[data-wb-isolated-board] [data-loupe-surface]")].map((host) =>
    [...(host.shadowRoot?.querySelectorAll("button") ?? [])].map((button) => `${button.textContent}:${button.dataset.look}:${button.dataset.size}`),
  );
/** The page's own frame's Buttons, the same way. */
const pageButtons = () =>
  [...(document.getElementById("button--looks")?.querySelectorAll<HTMLElement>("[data-loupe-surface]") ?? [])].flatMap((host) =>
    [...(host.shadowRoot?.querySelectorAll("button") ?? [])].map((button) => `${button.textContent}:${button.dataset.look}:${button.dataset.size}`),
  );
const panel = () => within(dialog().querySelector(".wb-part-panel") as HTMLElement);
const props = () => within(panel().getByRole("region", { name: /^Props/ }));

/** Pins the `at`th Button by the parts tree, and turns Tweak on where it is off. */
async function tweakButton(at = 0) {
  if (!view().queryByRole("tree")) await userEvent.click(view().getByRole("button", { name: "Parts" }));
  const row = view().getAllByRole("treeitem", { name: /^Button/ })[at] as HTMLElement;
  act(() => row.focus());
  await userEvent.keyboard("{Enter}");
  const tweak = panel().getByRole("switch", { name: "Tweak" });
  if (tweak.getAttribute("aria-checked") !== "true") await userEvent.click(tweak);
}

HTMLDialogElement.prototype.showModal ??= () => {};
HTMLDialogElement.prototype.close ??= () => {};

beforeEach(() => {
  freshView();
  writeText = vi.fn(async (_text: string) => {});
  Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
  vi.stubGlobal("matchMedia", (query: string) => ({ matches: false, media: query, addEventListener() {}, removeEventListener() {} }));
  vi.stubGlobal("fetch", async () => new Response(null, { status: 200 }));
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
  document.head.querySelector(`meta[name="${SAVE_TOKEN_META}"]`)?.remove();
  act(() => root?.unmount());
  container?.remove();
  act(() => {
    forgetTweaks();
    forgetPressed();
  });
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  history.replaceState(null, "", location.pathname);
});

const WRITTEN = ["Go:primary:lg", "Edit:soft:md", "Inbox 2:soft:md"];

describe("a pinned component's props, on an example's frame", () => {
  it("each has its field under Tweak: a checkbox, a select, a text field for a plain-string child", async () => {
    draw();
    await tweakButton();
    expect(panel().getByRole("region", { name: /^Props/ }).querySelector("h4")?.textContent).toBe("Props<Button>");
    expect(props().getAllByRole("combobox").map((field) => field.getAttribute("aria-label"))).toEqual(["look", "size", "type"]);
    expect(props().getAllByRole("checkbox").map((field) => field.getAttribute("aria-label"))).toEqual(["disabled", "focusableWhenDisabled", "iconOnly", "round"]);
    expect((props().getByRole("textbox", { name: "children" }) as HTMLInputElement).value).toBe("Go");
    // A value the props file can't name is no option: the select says so, and can't choose it.
    expect((props().getByRole("combobox", { name: "look" }) as HTMLSelectElement).selectedOptions[0]?.textContent).toBe("primary");
  });

  it("redraws that instance alone, on both boards, and nowhere else", async () => {
    draw();
    expect(boards()).toEqual([WRITTEN, WRITTEN]);
    await tweakButton();
    await userEvent.selectOptions(props().getByRole("combobox", { name: "look" }), "secondary");
    const tweaked = ["Go:secondary:lg", ...WRITTEN.slice(1)];
    expect(boards()).toEqual([tweaked, tweaked]);
    expect(pageButtons()).toEqual([...WRITTEN, ...WRITTEN]);
    expect(tweaksOf(FRAME).map(({ record }) => record)).toEqual([
      { kind: "prop", target: "look", theme: null, from: "primary", to: "secondary", component: "Button", instance: expect.any(String), written: { look: "primary", children: "Go" } },
    ]);
    expect(panel().getByRole("button", { name: "1 tweak" })).toBeTruthy();
    expect(props().getByText("was primary")).toBeTruthy();
  });

  it("changes a plain-string child's words as they are typed", async () => {
    draw();
    await tweakButton(1);
    const field = props().getByRole("textbox", { name: "children" });
    await userEvent.clear(field);
    await userEvent.type(field, "Ship it");
    expect(boards().map((board) => board[1])).toEqual(["Ship it:soft:md", "Ship it:soft:md"]);
    expect(tweaksOf(FRAME).map(({ record }) => [record.target, record.from, record.to])).toEqual([["children", "Edit", "Ship it"]]);
  });

  it("shows an element child read-only, its other props still to change", async () => {
    draw();
    await tweakButton(2);
    expect(props().queryByRole("textbox")).toBeNull();
    expect(props().getAllByRole("combobox").map((field) => field.getAttribute("aria-label"))).toEqual(["look", "size", "type"]);
    const read = [...panel().getByRole("region", { name: /^Props/ }).querySelectorAll(":scope > .wb-part-props-read dt")].map((term) => term.textContent);
    expect(read).toEqual(["children"]);
    await userEvent.click(props().getByRole("checkbox", { name: "round" }));
    // Copied with its tag left open: its children are elements, written as they were.
    await userEvent.click(panel().getByRole("button", { name: "1 tweak" }));
    await userEvent.click(panel().getByRole("button", { name: "Copy changes" }));
    expect(writeText.mock.lastCall?.[0]).toMatch(/\nButton, Looks \(#button\/looks\):\n<Button look="soft" round>\n$/);
  });

  it("copies each change as the instance's JSX under its frame, tagged copy only, and never saves it", async () => {
    draw();
    await tweakButton();
    await userEvent.selectOptions(props().getByRole("combobox", { name: "size" }), "md");
    await userEvent.clear(props().getByRole("textbox", { name: "children" }));
    await userEvent.type(props().getByRole("textbox", { name: "children" }), "Ship");
    await userEvent.click(panel().getByRole("button", { name: "2 tweaks" }));
    expect([...dialog().querySelectorAll(".wb-tweak-only")].map((tag) => tag.textContent)).toEqual(["copy only: a prop", "copy only: a prop"]);
    expect(panel().getByText("Nothing here can be saved: a prop is copied.")).toBeTruthy();
    expect(panel().getByRole("button", { name: /^Save/ }).getAttribute("aria-disabled")).toBe("true");
    await userEvent.click(panel().getByRole("button", { name: "Copy changes" }));
    expect(writeText.mock.lastCall?.[0]).toBe('2 tweaks in Button, Looks\n\n- Button size lg → md\n- Button children Go → Ship\n\nButton, Looks (#button/looks):\n<Button look="primary" size="md">Ship</Button>\n');
  });

  it("puts the instance back as written on Reset, focus back on its field", async () => {
    draw();
    await tweakButton();
    await userEvent.selectOptions(props().getByRole("combobox", { name: "look" }), "tool");
    await userEvent.click(props().getByRole("button", { name: "Reset look" }));
    expect(boards()).toEqual([WRITTEN, WRITTEN]);
    expect(tweaksOf(FRAME)).toEqual([]);
    expect(document.activeElement).toBe(props().getByRole("combobox", { name: "look" }));
  });

  it("puts the instance back as written once it is unpinned, or the view closes", async () => {
    draw();
    await tweakButton();
    await userEvent.selectOptions(props().getByRole("combobox", { name: "look" }), "tool");
    expect(keptInstances()).toHaveLength(2);
    // Esc, as the dialog hears it: unpins first.
    act(() => dialog().dispatchEvent(new Event("cancel", { cancelable: true })));
    expect(boards()).toEqual([WRITTEN, WRITTEN]);
    expect(tweaksOf(FRAME)).toEqual([]);
    expect(keptInstances()).toEqual([]);
    await tweakButton(1);
    await userEvent.selectOptions(props().getByRole("combobox", { name: "look" }), "tool");
    // Opened from its address, the view closes without a step back.
    await userEvent.click(view().getByRole("button", { name: "Close" }));
    expect(document.querySelector("dialog[open]")).toBeNull();
    expect(tweaksOf(FRAME)).toEqual([]);
    expect(keptInstances()).toEqual([]);
  });

  it("has nothing axe objects to, with a text field and a prop tweaked and the list open", async () => {
    draw();
    await tweakButton();
    await userEvent.selectOptions(props().getByRole("combobox", { name: "look" }), "secondary");
    await userEvent.click(panel().getByRole("button", { name: "1 tweak" }));
    const results = await axe.run(dialog().querySelector(".wb-part-panel") as HTMLElement, { rules: { "color-contrast": { enabled: false } } });
    expect(results.violations).toEqual([]);
  });
});
