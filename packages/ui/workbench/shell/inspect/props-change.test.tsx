// @vitest-environment jsdom
// Changing a pinned component's props on any frame (props.tsx, focus.tsx, tweaks/overrides.ts; the
// workbench-props spec, decisions 6 to 8, P3), as a reader does it: under Tweak, each prop the
// package's props file says can change has its field, a plain-string child a text field, and a
// change redraws that instance alone, on both boards, through React's own `overrideProps`. Each
// change is a tweak to copy, never to save, as the instance's JSX under its frame. It outlasts the
// pin: another part pinned, or none, the instance stays drawn as tweaked and its tweaks stay in the
// list; its own Reset, Reset all or the view closing (leaving the frame or page) puts it back as it
// was written, and an instance React no longer draws, taken away or drawn anew, takes its tweaks with it. The hook goes in before React DOM
// loads, so `renderer.js` is this file's first import, as it is each workbench's `main.tsx`'s.

import "./tweaks/renderer.js";
import { within } from "@testing-library/dom";
import { userEvent } from "@testing-library/user-event";
import axe from "axe-core";
import { act, useState, useSyncExternalStore } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Badge, Button } from "../../../src/index.js";
import { SAVE_TOKEN_META } from "../hot.js";
import { Example, type Page, Workbench } from "../index.js";
import { keptInstances } from "./tweaks/overrides.js";
import { forgetPressed } from "./tweaks/playground.js";
import { forgetTweaks, tweaksOf } from "./tweaks/state.js";
import { UI_SOURCES } from "./ui-sources.js";
import { choose, chosen, freshView } from "./view.fixture.js";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const FRAME = "button/variants";

const PAGE: Page = {
  id: "button",
  name: "Button",
  group: "Actions",
  doc: "# Button\n\nPresses.\n",
  examples: [
    <Example key="variants" title="Variants">
      <Button variant="primary">Go</Button>
      <Button variant="soft">Edit</Button>
      <Button variant="soft">
        Inbox <Badge n={2} label="Two new" />
      </Button>
    </Example>,
  ],
};

let container: HTMLElement | undefined;
let root: Root | undefined;
let writeText = vi.fn(async (_text: string) => {});

/** What the frame of `CHANGING` draws: each of its Buttons or not, and the key it draws the second under. */
let drawn = { first: true, second: true, key: "a" };
const listeners = new Set<() => void>();
const redraw = (next: Partial<typeof drawn>) => act(() => {
  drawn = { ...drawn, ...next };
  for (const listener of listeners) listener();
});
function ChangingPair() {
  const { first, second, key } = useSyncExternalStore((listener) => (listeners.add(listener), () => listeners.delete(listener)), () => drawn);
  return (
    <>
      {first && <Button variant="primary">Go</Button>}
      {second && (
        <Button key={key} variant="soft">
          Edit
        </Button>
      )}
    </>
  );
}
/** A page whose frame takes its Buttons away, or draws the second anew under another key. */
const CHANGING: Page = { ...PAGE, examples: [<Example key="variants" title="Variants"><ChangingPair /></Example>] };

function draw(hash = `#${FRAME}/inspect`, page = PAGE) {
  // The dev server's token, without which there is no Save and no tweak's "copy only" tag.
  document.head.append(Object.assign(document.createElement("meta"), { name: SAVE_TOKEN_META, content: "token" }));
  location.hash = hash;
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  function Host() {
    const [inspect] = useState(() => [UI_SOURCES]);
    return <Workbench title="@loupe/test" intro="Pages." nav="Pages" pages={[page]} stylesheet="" folder="src/" storage="loupe-test-props-change" inspect={inspect} />;
  }
  act(() => root?.render(<Host />));
}

const dialog = () => document.querySelector("dialog") as HTMLDialogElement;
const view = () => within(dialog());
/** Each board's Buttons, as `words:variant:size`, light then dark. */
const boards = () =>
  [...dialog().querySelectorAll<HTMLElement>("[data-wb-isolated-board] [data-loupe-surface]")].map((host) =>
    [...(host.shadowRoot?.querySelectorAll("button") ?? [])].map((button) => `${button.textContent}:${button.dataset.variant}:${button.dataset.size}`),
  );
/** The page's own frame's Buttons, the same way. */
const pageButtons = () =>
  [...(document.getElementById("button--variants")?.querySelectorAll<HTMLElement>("[data-loupe-surface]") ?? [])].flatMap((host) =>
    [...(host.shadowRoot?.querySelectorAll("button") ?? [])].map((button) => `${button.textContent}:${button.dataset.variant}:${button.dataset.size}`),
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
  drawn = { first: true, second: true, key: "a" };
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
  it("each has its field under Tweak: a checkbox, its options, a text field for a plain-string child", async () => {
    draw();
    await tweakButton();
    expect(panel().getByRole("region", { name: /^Props/ }).querySelector("h4")?.textContent).toBe("Props<Button>");
    expect(props().getAllByRole("radiogroup").map((field) => field.getAttribute("aria-label"))).toEqual(["variant", "size", "type"]);
    expect(props().getAllByRole("checkbox").map((field) => field.getAttribute("aria-label"))).toEqual(["disabled", "focusableWhenDisabled", "iconOnly", "wrap"]);
    expect((props().getByRole("textbox", { name: "children" }) as HTMLInputElement).value).toBe("Go");
    // A value the props file can't name is no option: the select says so, and can't choose it.
    expect(chosen(props(), "variant")).toBe("primary");
  });

  it("redraws that instance alone, on both boards, and nowhere else", async () => {
    draw();
    expect(boards()).toEqual([WRITTEN, WRITTEN]);
    await tweakButton();
    await choose(props(), "variant", "secondary");
    const tweaked = ["Go:secondary:lg", ...WRITTEN.slice(1)];
    expect(boards()).toEqual([tweaked, tweaked]);
    expect(pageButtons()).toEqual([...WRITTEN, ...WRITTEN]);
    expect(tweaksOf(FRAME).map(({ record }) => record)).toEqual([
      { kind: "prop", target: "variant", theme: null, from: "primary", to: "secondary", component: "Button", instance: expect.any(String), written: { variant: "primary", children: "Go" } },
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
    expect(props().getAllByRole("radiogroup").map((field) => field.getAttribute("aria-label"))).toEqual(["variant", "size", "type"]);
    const read = [...panel().getByRole("region", { name: /^Props/ }).querySelectorAll(":scope > .wb-part-props-read dt")].map((term) => term.textContent);
    expect(read).toEqual(["children"]);
    await userEvent.click(props().getByRole("checkbox", { name: "iconOnly" }));
    // Copied with its tag left open: its children are elements, written as they were.
    await userEvent.click(panel().getByRole("button", { name: "1 tweak" }));
    await userEvent.click(panel().getByRole("button", { name: "Copy changes" }));
    expect(writeText.mock.lastCall?.[0]).toMatch(/\nButton, Variants \(#button\/variants\):\n<Button variant="soft" iconOnly>\n$/);
  });

  it("leaves no tweak once a checkbox it wasn't given, with a default, is pressed on and off again", async () => {
    draw();
    await tweakButton();
    for (const name of ["disabled", "focusableWhenDisabled", "iconOnly", "wrap"]) {
      const field = props().getByRole("checkbox", { name });
      await userEvent.click(field);
      expect(tweaksOf(FRAME).map(({ record }) => [record.target, record.from, record.to])).toEqual([[name, false, true]]);
      await userEvent.click(field);
      expect(tweaksOf(FRAME)).toEqual([]);
      expect(boards()).toEqual([WRITTEN, WRITTEN]);
    }
  });

  it("copies each change as the instance's JSX under its frame, tagged copy only, and never saves it", async () => {
    draw();
    await tweakButton();
    await choose(props(), "size", "md");
    await userEvent.clear(props().getByRole("textbox", { name: "children" }));
    await userEvent.type(props().getByRole("textbox", { name: "children" }), "Ship");
    await userEvent.click(panel().getByRole("button", { name: "2 tweaks" }));
    expect([...dialog().querySelectorAll(".wb-tweak-only")].map((tag) => tag.textContent)).toEqual(["copy only: a prop", "copy only: a prop"]);
    expect(panel().getByText("Nothing here can be saved: a prop is copied.")).toBeTruthy();
    expect(panel().getByRole("button", { name: /^Save/ }).getAttribute("aria-disabled")).toBe("true");
    await userEvent.click(panel().getByRole("button", { name: "Copy changes" }));
    expect(writeText.mock.lastCall?.[0]).toBe('2 tweaks in Button, Variants\n\n- Button size lg → md\n- Button children Go → Ship\n\nButton, Variants (#button/variants):\n<Button variant="primary" size="md">Ship</Button>\n');
  });

  it("puts the instance back as written on Reset, focus back on its field", async () => {
    draw();
    await tweakButton();
    await choose(props(), "variant", "tool");
    await userEvent.click(props().getByRole("button", { name: "Reset variant" }));
    expect(boards()).toEqual([WRITTEN, WRITTEN]);
    expect(tweaksOf(FRAME)).toEqual([]);
    expect(document.activeElement).toBe(within(props().getByRole("radiogroup", { name: "variant" })).getByRole("radio", { name: "primary" }));
  });

  it("keeps a prop it wasn't given under its fold, focus in its field, as it is put back or Reset", async () => {
    draw();
    await tweakButton();
    const focused = () => document.activeElement?.closest("[role=radiogroup]")?.getAttribute("aria-label");
    await choose(props(), "type", "submit");
    const fold = props().getByRole("radiogroup", { name: "type" }).closest("details");
    expect(fold).toBeTruthy();
    const row = props().getByRole("radiogroup", { name: "type" });
    await choose(props(), "type", "button");
    expect(tweaksOf(FRAME)).toEqual([]);
    // The same field all along: one drawn anew, under another list, would have let go of focus.
    expect(props().getByRole("radiogroup", { name: "type" })).toBe(row);
    expect(focused()).toBe("type");
    await choose(props(), "type", "submit");
    await userEvent.click(props().getByRole("button", { name: "Reset type" }));
    expect(tweaksOf(FRAME)).toEqual([]);
    expect(props().getByRole("radiogroup", { name: "type" })).toBe(row);
    expect(focused()).toBe("type");
  });

  it("keeps each instance drawn as tweaked once another is pinned, or none, and pinned again says what it was", async () => {
    draw();
    await tweakButton();
    await choose(props(), "variant", "secondary");
    await tweakButton(1);
    await userEvent.clear(props().getByRole("textbox", { name: "children" }));
    await userEvent.type(props().getByRole("textbox", { name: "children" }), "Ship it");
    const tweaked = ["Go:secondary:lg", "Ship it:soft:md", WRITTEN[2]];
    expect(boards()).toEqual([tweaked, tweaked]);
    // Esc, as the dialog hears it: unpins, and both stay tweaked, in the list.
    act(() => dialog().dispatchEvent(new Event("cancel", { cancelable: true })));
    expect(dialog().querySelector(".wb-part-panel")).toBeNull();
    expect(boards()).toEqual([tweaked, tweaked]);
    expect(keptInstances()).toHaveLength(4);
    expect(tweaksOf(FRAME).map(({ record }) => [record.target, record.to])).toEqual([
      ["variant", "secondary"],
      ["children", "Ship it"],
    ]);
    await tweakButton();
    expect(chosen(props(), "variant")).toBe("secondary");
    expect(props().getByText("was primary")).toBeTruthy();
    // Its tweak picked in the list pins it, from another pin.
    await tweakButton(1);
    await userEvent.click(panel().getByRole("button", { name: "2 tweaks" }));
    await userEvent.click(within(panel().getByRole("list", { name: "Tweaks" })).getByRole("button", { name: /variant primary → secondary/ }));
    expect(chosen(props(), "variant")).toBe("secondary");
  });

  it("copies one JSX line for each instance tweaked, under its frame", async () => {
    draw();
    await tweakButton();
    await choose(props(), "size", "md");
    await tweakButton(1);
    await choose(props(), "variant", "primary");
    await userEvent.click(panel().getByRole("button", { name: "2 tweaks" }));
    await userEvent.click(panel().getByRole("button", { name: "Copy changes" }));
    expect(writeText.mock.lastCall?.[0]).toBe(
      '2 tweaks in Button, Variants\n\n- Button size lg → md\n- Button variant soft → primary\n\nButton, Variants (#button/variants):\n<Button variant="primary" size="md">Go</Button>\n<Button variant="primary">Edit</Button>\n',
    );
  });

  it("puts every instance back as written on Reset all, and as the view closes", async () => {
    draw();
    await tweakButton();
    await choose(props(), "variant", "tool");
    await tweakButton(1);
    await choose(props(), "variant", "tool");
    await userEvent.click(panel().getByRole("button", { name: "2 tweaks" }));
    await userEvent.click(panel().getByRole("button", { name: "Reset all" }));
    expect(boards()).toEqual([WRITTEN, WRITTEN]);
    expect(tweaksOf(FRAME)).toEqual([]);
    expect(keptInstances()).toEqual([]);
    await choose(props(), "variant", "tool");
    act(() => dialog().dispatchEvent(new Event("cancel", { cancelable: true })));
    expect(keptInstances()).toHaveLength(2);
    // Opened from its address, the view closes without a step back.
    await userEvent.click(view().getByRole("button", { name: "Close" }));
    expect(document.querySelector("dialog[open]")).toBeNull();
    expect(tweaksOf(FRAME)).toEqual([]);
    expect(keptInstances()).toEqual([]);
  });

  it("takes an instance's tweaks out of the list once React no longer draws it: drawn anew, or taken away", async () => {
    draw(undefined, CHANGING);
    await tweakButton(1);
    await choose(props(), "variant", "tool");
    act(() => dialog().dispatchEvent(new Event("cancel", { cancelable: true })));
    // A remount, as a new key or a hot update makes one: the instance drawn there now is another, as written.
    redraw({ key: "b" });
    await act(async () => {});
    expect(boards().map((board) => board[1])).toEqual(["Edit:soft:md", "Edit:soft:md"]);
    expect(tweaksOf(FRAME)).toEqual([]);
    expect(keptInstances()).toEqual([]);
    expect(view().queryByRole("button", { name: /tweak/ })).toBeNull();
    await tweakButton(1);
    await choose(props(), "variant", "tool");
    act(() => dialog().dispatchEvent(new Event("cancel", { cancelable: true })));
    redraw({ second: false });
    await act(async () => {});
    expect(boards()).toEqual([["Go:primary:lg"], ["Go:primary:lg"]]);
    expect(tweaksOf(FRAME)).toEqual([]);
    expect(keptInstances()).toEqual([]);
  });

  it("takes them out when the instance was all its frame drew", async () => {
    drawn = { first: false, second: true, key: "a" };
    draw(undefined, CHANGING);
    await tweakButton();
    await choose(props(), "variant", "tool");
    act(() => dialog().dispatchEvent(new Event("cancel", { cancelable: true })));
    redraw({ second: false });
    await act(async () => {});
    expect(boards()).toEqual([[], []]);
    expect(tweaksOf(FRAME)).toEqual([]);
    expect(keptInstances()).toEqual([]);
  });

  it("puts every instance back as written once the view leaves its frame for the page", async () => {
    draw();
    await tweakButton();
    await choose(props(), "variant", "tool");
    act(() => dialog().dispatchEvent(new Event("cancel", { cancelable: true })));
    await act(async () => {
      location.hash = "#button";
      window.dispatchEvent(new HashChangeEvent("hashchange"));
    });
    expect(document.querySelector("dialog[open]")).toBeNull();
    expect(tweaksOf(FRAME)).toEqual([]);
    expect(keptInstances()).toEqual([]);
    expect(pageButtons()).toEqual([...WRITTEN, ...WRITTEN]);
  });

  it("lists every instance's tweaks on a part not tweaked, as a token's, each picked pins it, with nothing axe objects to", async () => {
    draw();
    await tweakButton();
    await choose(props(), "variant", "secondary");
    await tweakButton(1);
    await choose(props(), "variant", "primary");
    act(() => dialog().dispatchEvent(new Event("cancel", { cancelable: true })));
    // The list is the Part panel's: on any part pinned, the third Button here, untouched.
    await tweakButton(2);
    await userEvent.click(panel().getByRole("button", { name: "2 tweaks" }));
    const results = await axe.run(dialog().querySelector(".wb-part-panel") as HTMLElement, { rules: { "color-contrast": { enabled: false } } });
    expect(results.violations).toEqual([]);
    await userEvent.click(within(panel().getByRole("list", { name: "Tweaks" })).getByRole("button", { name: /variant soft → primary/ }));
    expect((props().getByRole("textbox", { name: "children" }) as HTMLInputElement).value).toBe("Edit");
    expect(props().getByText("was soft")).toBeTruthy();
  });

  it("has nothing axe objects to, with a text field and a prop tweaked and the list open", async () => {
    draw();
    await tweakButton();
    await choose(props(), "variant", "secondary");
    await userEvent.click(panel().getByRole("button", { name: "1 tweak" }));
    const results = await axe.run(dialog().querySelector(".wb-part-panel") as HTMLElement, { rules: { "color-contrast": { enabled: false } } });
    expect(results.violations).toEqual([]);
  });
});
