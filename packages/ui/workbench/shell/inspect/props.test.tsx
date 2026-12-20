// @vitest-environment jsdom
// Tweak mode's props (props.tsx, tweaks/playground.ts; the inspect plan's 12, T4), as a reader uses
// them: the isolated view opened from the page's Playground frame shares its props both ways, the
// props pressed on the page come in, and a prop changed in the Props section shows on the page's
// Playground once the view closes. The frame's own component has a field for each prop of its
// Playground, each a real checkbox or select named by its prop; a changed prop is a tweak, marked
// and counted as a token's, copied as the Playground's code line. Every other part, and every part
// in an example's view, shows its props read-only, from React's tree. jsdom has no cascade: what the
// props draw is the component's own attributes.

import { within } from "@testing-library/dom";
import { userEvent } from "@testing-library/user-event";
import axe from "axe-core";
import { act, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Badge, Button, Tooltip } from "../../../src/index.js";
import { Example, type Page, playground, Workbench } from "../index.js";
import { ownPath, type Part } from "./parts.js";
import { PropName } from "./props.js";
import type { InspectSources } from "./sources.js";
import { UI_SOURCES } from "./ui-sources.js";
import { untilTraversed } from "./traversal.fixture.js";
import { forgetPressed, pressedOf } from "./tweaks/playground.js";
import { forgetTweaks, setTweak, tweaksOf } from "./tweaks/state.js";
import { choose, chosen, freshView } from "./view.fixture.js";

const TOKENS = Object.values(import.meta.glob<string>("../../../src/tokens.ts", { query: "?raw", import: "default", eager: true }))[0] as string;

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const FRAME = "button/playground";

type Pressed = { size: "md" | "lg"; disabled: boolean; tip: "none" | "tooltip" };

/** A primary Button whose size and disabled state the reader presses, a Badge inside it; `tip` wraps it in a Tooltip, which draws it again. */
const SPEC = playground<Pressed>({
  name: "Button",
  controls: [
    { prop: "size", values: ["md", "lg"], default: "md" },
    { prop: "disabled", values: [false, true], default: false },
    { prop: "tip", values: ["none", "tooltip"], default: "none" },
  ],
  render: ({ size, disabled, tip }) => {
    const button = (
      <Button variant="primary" size={size} disabled={disabled}>
        Go <Badge n={2} label="Two changes" />
      </Button>
    );
    return tip === "tooltip" ? <Tooltip words="Go">{button}</Tooltip> : button;
  },
  children: () => "Go",
});

const PAGE: Page = {
  id: "button",
  name: "Button",
  group: "Actions",
  doc: "# Button\n\nPresses.\n",
  examples: [
    <Example key="variants" title="Variants">
      <Button variant="primary">Go</Button>
    </Example>,
  ],
  playground: SPEC,
};

let container: HTMLElement | undefined;
let root: Root | undefined;
let writeText = vi.fn(async (_text: string) => {});

/** The tokens alone, as a workbench without a props file gives them. */
const NO_PROPS: readonly InspectSources[] = [{ from: "packages/ui/workbench/", tokens: { "../src/tokens.ts": TOKENS } }];

function draw(hash: string, given: readonly InspectSources[] = NO_PROPS) {
  location.hash = hash;
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  function Host() {
    const [inspect] = useState(() => given);
    return <Workbench title="@loupe/test" intro="Pages." nav="Pages" pages={[PAGE]} stylesheet="" folder="src/" storage="loupe-test-props" inspect={inspect} />;
  }
  act(() => root?.render(<Host />));
}

const dialog = () => document.querySelector("dialog") as HTMLDialogElement;
const view = () => within(dialog());
const page = () => within(document.getElementById("button--playground") as HTMLElement);
/** The Buttons on the view's boards, light then dark. */
const boardButtons = () =>
  [...dialog().querySelectorAll<HTMLElement>("[data-wb-isolated-board] [data-loupe-surface]")].map((host) => host.shadowRoot?.querySelector("button") as HTMLButtonElement);

/** The prop whose options hold focus, by its radiogroup's name. */
const focusedProp = () => document.activeElement?.closest('[role="radiogroup"]')?.getAttribute("aria-label");

/** Closes the view, and waits for the address's step back to land. */
async function closeView() {
  const back = untilTraversed();
  await userEvent.click(view().getByRole("button", { name: "Close" }));
  await back();
}

/** Pins the part whose tree row is named `name`, by the parts tree. */
async function pinByTree(name: RegExp) {
  if (!view().queryByRole("tree")) await userEvent.click(view().getByRole("button", { name: "Parts" }));
  const row = view().getByRole("treeitem", { name });
  act(() => row.focus());
  await userEvent.keyboard("{Enter}");
  return within(dialog().querySelector(".wb-part-panel") as HTMLElement);
}

/** Opens the Playground's view by its Inspect button, pins its Button and turns Tweak on. */
async function tweakPlayground() {
  await userEvent.click(page().getByRole("button", { name: "Inspect: Playground" }));
  const panel = await pinByTree(/^Button/);
  await userEvent.click(panel.getByRole("switch", { name: "Tweak" }));
  return panel;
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

describe("the Playground's isolated view", () => {
  it("opens from the Playground frame's Inspect button, and from E on it", async () => {
    draw("#button");
    const inspect = page().getByRole("button", { name: "Inspect: Playground" });
    expect(inspect.getAttribute("aria-keyshortcuts")).toBe("E");
    act(() => inspect.focus());
    await userEvent.keyboard("e");
    expect(view().getByRole("heading", { name: "Inspect: Playground" })).toBeTruthy();
  });

  it("takes in the props pressed on the page", async () => {
    draw("#button");
    await userEvent.click(page().getByRole("radio", { name: "lg" }));
    expect(pressedOf(FRAME)).toEqual({ size: "lg" });
    const panel = await tweakPlayground();
    expect(boardButtons().map((button) => button.getAttribute("data-size"))).toEqual(["lg", "lg"]);
    expect(chosen(panel, "size")).toBe("lg");
    // Pressed on the page is no tweak.
    expect(tweaksOf(FRAME)).toEqual([]);
  });

  it("shows a prop changed in Tweak mode on the page's Playground once the view closes", async () => {
    draw("#button");
    const panel = await tweakPlayground();
    await choose(panel, "size", "lg");
    expect(boardButtons().map((button) => button.getAttribute("data-size"))).toEqual(["lg", "lg"]);
    expect(tweaksOf(FRAME).map(({ record }) => record)).toEqual([{ kind: "prop", target: "size", theme: null, from: "md", to: "lg", component: "Button" }]);
    await closeView();
    expect(document.querySelector("dialog[open]")).toBeNull();
    expect((page().getByRole("radio", { name: "lg" }) as HTMLInputElement).checked).toBe(true);
    expect(document.getElementById("button--playground")?.querySelector(".wb-frame-line")?.textContent).toBe('<Button size="lg">Go</Button>');
  });

  it("gives each prop a real field named by it: its options, a radio each, a checkbox for one on or off, pressed from the keys", async () => {
    draw("#button");
    const panel = await tweakPlayground();
    const props = within(panel.getByRole("region", { name: /^Props/ }));
    expect(props.getAllByRole("radiogroup").map((field) => field.getAttribute("aria-label"))).toEqual(["size", "tip"]);
    expect(props.getAllByRole("checkbox").map((field) => field.getAttribute("aria-label"))).toEqual(["disabled"]);
    expect(props.getAllByRole("radio").map((option) => `${option.getAttribute("aria-label")}${option.closest("label")?.title ? " (default)" : ""}`)).toEqual(["md (default)", "lg", "none (default)", "tooltip"]);
    // From the keys, as any radio group's: the arrow moves the choice, and the boards draw it.
    // user-event finds a radio's group by its name, with CSS.escape, which jsdom lacks.
    vi.stubGlobal("CSS", { escape: (text: string) => text });
    act(() => props.getByRole("radio", { name: "md" }).focus());
    await userEvent.keyboard("{ArrowRight}");
    expect(boardButtons().map((button) => button.getAttribute("data-size"))).toEqual(["lg", "lg"]);
    await userEvent.click(props.getByRole("button", { name: "Reset size" }));
    expect(document.activeElement).toBe(props.getByRole("radio", { name: "md" }));
    // What the Playground passes but doesn't press, read-only.
    expect([...panel.getByRole("region", { name: /^Props/ }).querySelectorAll(".wb-part-props-read > div")].map((row) => row.textContent)).toEqual(["variantprimary"]);
    const disabled = props.getByRole("checkbox", { name: "disabled" });
    act(() => disabled.focus());
    await userEvent.keyboard(" ");
    expect((disabled as HTMLInputElement).checked).toBe(true);
    expect(boardButtons().every((button) => button.disabled)).toBe(true);
    // Reset puts it back, and focus back on its field.
    await userEvent.click(props.getByRole("button", { name: "Reset disabled" }));
    expect(boardButtons().some((button) => button.disabled)).toBe(false);
    expect(document.activeElement).toBe(props.getByRole("checkbox", { name: "disabled" }));
  });

  it("pins its component again where a prop draws it anew, focus back on the prop's field", async () => {
    draw("#button");
    const panel = await tweakPlayground();
    await choose(panel, "tip", "tooltip");
    // The Tooltip is built from the Button: the frame's own component, pinned again.
    expect(within(dialog().querySelector(".wb-part-panel") as HTMLElement).getByRole("heading", { level: 3 }).textContent).toBe("Tooltip");
    expect(focusedProp()).toBe("tip");
    expect(tweaksOf(FRAME).map(({ record }) => record.target)).toEqual(["tip"]);
    // Read-only, the props the Button was rendered with (the Tooltip's trigger's among them), not the Tooltip's words.
    const read = [...(dialog().querySelector(".wb-part-props") as HTMLElement).querySelectorAll(".wb-part-props-read dt")].map((term) => term.textContent);
    expect(read).toContain("variant");
    expect(read).not.toContain("words");
    await choose(within(dialog().querySelector(".wb-part-panel") as HTMLElement), "tip", "none");
    expect(within(dialog().querySelector(".wb-part-panel") as HTMLElement).getByRole("heading", { level: 3 }).textContent).toBe("Button");
    expect(focusedProp()).toBe("tip");
    expect(tweaksOf(FRAME)).toEqual([]);
  });

  it("holds a forced state across a prop that draws its component anew, and lets it go on a new pick", async () => {
    draw("#button");
    await tweakPlayground();
    const state = () => within(dialog().querySelector(".wb-state") as HTMLElement);
    const held = () => [...dialog().querySelectorAll<HTMLElement>("[data-wb-isolated-board] [data-loupe-surface]")].map((host) => host.shadowRoot?.querySelectorAll("[data-wb-hover]").length ?? 0);
    await userEvent.click(state().getByRole("button", { name: "Hover" }));
    expect(boardButtons().map((button) => button.hasAttribute("data-wb-hover"))).toEqual([true, true]);
    // The Tooltip draws the Button anew and is pinned again: the state stays held, on both boards.
    await choose(within(dialog().querySelector(".wb-part-panel") as HTMLElement), "tip", "tooltip");
    expect(state().getByRole("button", { name: "Hover" }).getAttribute("aria-pressed")).toBe("true");
    expect(boardButtons().map((button) => button.hasAttribute("data-wb-hover"))).toEqual([true, true]);
    // A new pick lets it go.
    await pinByTree(/^Badge/);
    expect(state().getByRole("button", { name: "Hover" }).getAttribute("aria-pressed")).toBe("false");
    expect(held()).toEqual([0, 0]);
  });

  it("marks a changed prop as a token's, counts it among the tweaks, and copies it as the Playground's code line under its frame", async () => {
    draw("#button");
    await userEvent.click(page().getByRole("switch", { name: /^disabled/ }));
    const panel = await tweakPlayground();
    await choose(panel, "size", "lg");
    const row = panel.getByRole("radiogroup", { name: "size" }).closest("li") as HTMLElement;
    expect(row.hasAttribute("data-tweaked")).toBe(true);
    expect(row.querySelector(".wb-tweak-dot")).toBeTruthy();
    expect(within(row).getByText("was md")).toBeTruthy();

    await userEvent.click(within(row).getByRole("button", { name: "Copy the change to size" }));
    // From the props pressed on the page: `disabled` stays in the line.
    expect(writeText).toHaveBeenLastCalledWith('- Button size md → lg\n\nButton, Playground (#button/playground):\n<Button size="lg" disabled>Go</Button>\n');

    act(() => setTweak(FRAME, { token: "height-lg", from: 36, to: 40, part: { name: "Button", theme: "light", path: [0] } }));
    await userEvent.click(panel.getByRole("button", { name: "2 tweaks" }));
    expect(within(panel.getByRole("list", { name: "Tweaks" })).getAllByRole("button").map((button) => button.textContent)).toEqual(["Button size md → lgButton", "height-lg 36 → 40Button"]);
    await userEvent.click(panel.getByRole("button", { name: "Copy changes" }));
    const changes = writeText.mock.calls.at(-1)?.[0] as string;
    expect(changes.startsWith("2 tweaks in Button, Playground\n\n- Button size md → lg\n- height-lg 36 → 40")).toBe(true);
    expect(changes.endsWith('\n\nButton, Playground (#button/playground):\n<Button size="lg" disabled>Go</Button>\n')).toBe(true);
    await userEvent.click(panel.getByRole("button", { name: "Copy as JSON" }));
    expect(JSON.parse(writeText.mock.calls.at(-1)?.[0] as string)[0]).toEqual({
      kind: "prop",
      target: "size",
      theme: null,
      from: "md",
      to: "lg",
      component: "Button",
      jsx: '<Button size="lg" disabled>Go</Button>',
      frame: "Button, Playground",
      address: "button/playground",
    });
    expect(view().getByRole("group", { name: "Light board, tweaked" })).toBeTruthy();
  });

  it("with the switch off, shows only the props tweaked: their value, was md and their copy", async () => {
    draw("#button");
    const panel = await tweakPlayground();
    await choose(panel, "size", "lg");
    // A prop alone, which both boards draw: each says it.
    expect(["Light", "Dark"].map((board) => view().queryByRole("group", { name: `${board} board, tweaked` }) !== null)).toEqual([true, true]);
    await userEvent.click(panel.getByRole("switch", { name: "Tweak" }));
    const props = within(panel.getByRole("region", { name: /^Props/ }));
    expect(props.queryAllByRole("radiogroup")).toEqual([]);
    expect(props.queryAllByRole("checkbox")).toEqual([]);
    expect(props.getAllByRole("listitem").map((item) => item.textContent)).toEqual(["sizelgwas md"]);
    expect(props.getByRole("button", { name: "Copy the change to size" })).toBeTruthy();
    expect(props.queryByRole("button", { name: "Reset size" })).toBeNull();
  });

  it("keeps its component pinned where Reset or Reset all draws it anew, focus on the field or the switch", async () => {
    draw("#button");
    const panel = await tweakPlayground();
    const heading = () => within(dialog().querySelector(".wb-part-panel") as HTMLElement).getByRole("heading", { level: 3 }).textContent;
    await choose(panel, "tip", "tooltip");
    expect(heading()).toBe("Tooltip");
    await userEvent.click(view().getByRole("button", { name: "Reset tip" }));
    expect(heading()).toBe("Button");
    expect(focusedProp()).toBe("tip");
    expect(tweaksOf(FRAME)).toEqual([]);

    await choose(view(), "tip", "tooltip");
    expect(heading()).toBe("Tooltip");
    await userEvent.click(view().getByRole("button", { name: "1 tweak" }));
    await userEvent.click(view().getByRole("button", { name: "Reset all" }));
    expect(heading()).toBe("Button");
    expect(document.activeElement).toBe(view().getByRole("switch", { name: "Tweak" }));
    expect(tweaksOf(FRAME)).toEqual([]);
  });

  it("marks and picks no other part drawn where a token's tweak was made", async () => {
    draw("#button");
    await tweakPlayground();
    // A tweak made on a part a prop has since put another in place of.
    act(() => setTweak(FRAME, { token: "height-lg", from: 36, to: 40, part: { name: "Toggle", theme: "light", path: [0] } }));
    await userEvent.click(view().getByRole("button", { name: "1 tweak" }));
    await userEvent.click(within(view().getByRole("list", { name: "Tweaks" })).getByRole("button", { name: /height-lg/ }));
    expect(view().getByRole("status").textContent).toBe("Toggle isn't drawn now");
    // The tree, open since the Button was pinned by it, marks no part.
    expect(view().getAllByRole("treeitem").filter((item) => item.textContent?.includes(", tweaked"))).toEqual([]);
  });

  it("takes a tweak away where the page presses its prop: a press is never a tweak", async () => {
    draw("#button");
    const panel = await tweakPlayground();
    await choose(panel, "size", "lg");
    await closeView();
    await userEvent.click(page().getByRole("radio", { name: /^md/ }));
    expect(tweaksOf(FRAME)).toEqual([]);
    expect(pressedOf(FRAME)).toEqual({});
    await userEvent.click(page().getByRole("radio", { name: "lg" }));
    expect(tweaksOf(FRAME)).toEqual([]);
    expect(pressedOf(FRAME)).toEqual({ size: "lg" });
    // The value a tweak checked, pressed on the page: the page's press.
    const again = await tweakPlayground();
    await choose(again, "tip", "tooltip");
    await closeView();
    await userEvent.click(page().getByRole("radio", { name: "tooltip" }));
    expect(tweaksOf(FRAME)).toEqual([]);
    expect(pressedOf(FRAME)).toEqual({ size: "lg", tip: "tooltip" });
  });

  it("shows another part's props read-only, from React's tree", async () => {
    draw("#button");
    await userEvent.click(page().getByRole("button", { name: "Inspect: Playground" }));
    const panel = await pinByTree(/^Badge/);
    await userEvent.click(panel.getByRole("switch", { name: "Tweak" }));
    const props = within(panel.getByRole("region", { name: /^Props/ }));
    expect(props.getByText("read-only")).toBeTruthy();
    expect(props.queryAllByRole("radiogroup")).toEqual([]);
    expect([...(panel.getByRole("region", { name: /^Props/ }).querySelectorAll("dt"))].map((term) => `${term.textContent}=${term.nextElementSibling?.textContent}`)).toEqual(["n=2", "label=Two changes"]);
  });

  it("has nothing axe objects to, with a prop tweaked and the list open", async () => {
    draw("#button");
    const panel = await tweakPlayground();
    await choose(panel, "size", "lg");
    await userEvent.click(panel.getByRole("button", { name: "1 tweak" }));
    const results = await axe.run(dialog().querySelector(".wb-part-panel") as HTMLElement, { rules: { "color-contrast": { enabled: false } } });
    expect(results.violations).toEqual([]);
  });
});

describe("an example's isolated view", () => {
  it("shows its component's props read-only, and no Props to change", async () => {
    draw("#button/variants/inspect");
    const panel = await pinByTree(/^Button/);
    await userEvent.click(panel.getByRole("switch", { name: "Tweak" }));
    const props = within(panel.getByRole("region", { name: /^Props/ }));
    expect(props.getByText("read-only")).toBeTruthy();
    expect(props.queryAllByRole("radiogroup")).toEqual([]);
    expect(props.queryAllByRole("checkbox")).toEqual([]);
    expect([...(panel.getByRole("region", { name: /^Props/ }).querySelectorAll("dt"))].map((term) => term.textContent)).toContain("variant");
  });
});

describe("the Props section, from the package's props file", () => {
  /** Read-only rows: each prop's name, then what its row says aloud. */
  const read = (region: Element, rows: string) =>
    [...region.querySelectorAll(rows)].map((row) => {
      const said = row.querySelector("dd")?.cloneNode(true) as HTMLElement;
      for (const unsaid of said.querySelectorAll('[aria-hidden="true"]')) unsaid.remove();
      return [row.querySelector("dt")?.textContent, said.textContent];
    });
  /** The section's rows that don't fold. */
  const rows = (region: HTMLElement) => read(region, ":scope > .wb-part-props-read > div");

  it("shows whenever a part is pinned, Tweak off: the props it was given, with their options, its defaults and the rest folded", async () => {
    draw("#button/variants/inspect", [UI_SOURCES]);
    const panel = await pinByTree(/^Button/);
    expect(panel.getByRole("switch", { name: "Tweak" }).getAttribute("aria-checked")).toBe("false");
    const region = panel.getByRole("region", { name: /^Props/ });
    expect(region.querySelector("h4")?.textContent).toBe("Props<Button>read-only");
    // Those it was given come first, its variant drawn among its options, the one it is filled.
    expect(rows(region)).toEqual([
      ["children", "Go"],
      ["variant", "primary, one of primary, secondary, select, soft, tool"],
    ]);
    const drawn = [...region.querySelectorAll(":scope > .wb-part-props-read .wb-part-props-choice")];
    expect(drawn.map((option) => option.textContent)).toEqual(["primary", "secondary", "select", "soft", "tool"]);
    expect(drawn.filter((option) => option.hasAttribute("data-chosen")).map((option) => option.textContent)).toEqual(["primary"]);
    // A name breaks only where a word of it begins.
    const name = [...region.querySelectorAll("dt")].find((each) => each.textContent === "focusableWhenDisabled") as HTMLElement;
    expect(name.querySelectorAll("wbr")).toHaveLength(2);
    const more = within(region).getByText("8 more");
    expect(more.closest("details")?.open).toBe(false);
    await userEvent.click(more);
    expect(read(region, "details .wb-part-props-read > div")).toEqual([
      // Not given: the generator's default, from Button's own destructure.
      ["disabled", "false default"],
      // Not given, and Button writes no attribute for it: its default isn't known.
      ["focusableWhenDisabled", "default"],
      // Not given: the generator's default, from Button's own destructure.
      ["iconOnly", "false default"],
      // Not given: the size its variant drew, from its state attribute.
      ["size", "lg, the default, one of lg, md"],
      // Not given: the generator's default.
      ["type", "button, the default, one of button, submit"],
      // Not given: the generator's default, from Button's own destructure.
      ["wrap", "false default"],
      ["className", "open text"],
      ["onClick", "function"],
    ]);
    // What each reason means, once, below them.
    const reasons = [...region.querySelectorAll(".wb-part-props-reasons > div")].map((row) => [row.querySelector("dt")?.textContent, row.querySelector("dd")?.textContent]);
    expect(reasons).toEqual([
      ["open text", "Any text fits here, so there is no set of options to choose from."],
      ["function", "A function, such as an event handler: there is no value to try."],
    ]);
  });

  it("gives a part with no props of its own none, and names the component whose props it shows", async () => {
    draw("#button/playground/inspect", [UI_SOURCES]);
    const panel = await pinByTree(/^Badge/);
    const region = panel.getByRole("region", { name: /^Props/ });
    expect(region.querySelector("code")?.textContent).toBe("<Badge>");
    // Badge writes no attribute for its props: its default is the generator's.
    // Those it was given can't change; the one that can, left at its default, has no row above it to fold under.
    expect(rows(region)).toEqual([["disabled", "false default"], ["pop", "false default"]]);
    expect(within(region).getByText("4 more")).toBeTruthy();
  });

  it("keeps the Playground's fields under Tweak, the rest of its props read from the file below them", async () => {
    draw("#button", [UI_SOURCES]);
    const panel = await tweakPlayground();
    const region = panel.getByRole("region", { name: /^Props/ });
    expect(within(region).getAllByRole("radiogroup").map((field) => field.getAttribute("aria-label"))).toEqual(["size", "tip"]);
    // The props it presses aren't said twice.
    expect(rows(region).map(([name]) => name)).toEqual(["children", "variant"]);
    expect(read(region, "details .wb-part-props-read > div").map(([name]) => name).slice(0, 3)).toEqual(["focusableWhenDisabled", "iconOnly", "type"]);
  });

  it("has nothing axe objects to, Tweak off and the inspect-only props open", async () => {
    draw("#button/variants/inspect", [UI_SOURCES]);
    const panel = await pinByTree(/^Button/);
    await userEvent.click(within(panel.getByRole("region", { name: /^Props/ })).getByText("8 more"));
    const results = await axe.run(dialog().querySelector(".wb-part-panel") as HTMLElement, { rules: { "color-contrast": { enabled: false } } });
    expect(results.violations).toEqual([]);
  });
});

describe("ownPath", () => {
  const part = (name: string, children: Part[] = [], builtFrom: Part["builtFrom"] = []): Part => ({ name, kind: "Primitive", builtFrom, element: document.createElement("div"), children });

  it("finds the outermost part the Playground's component names or builds; else the outermost part", () => {
    expect(ownPath([part("Card", [part("Button")])], "Button")).toEqual([0, 0]);
    expect(ownPath([part("Tooltip", [], [{ name: "Button", kind: "Primitive" }])], "Button")).toEqual([0]);
    expect(ownPath([part("Card"), part("Row")], "AlertDialog")).toEqual([0]);
    expect(ownPath([], "Button")).toBeUndefined();
  });
});

describe("PropName", () => {
  it("breaks only before a capital after a small letter or a digit: an acronym stays whole", () => {
    const words = (name: string) => {
      const host = document.createElement("span");
      const at = createRoot(host);
      act(() => at.render(<PropName name={name} />));
      const split = [...host.childNodes].filter((node) => node.nodeType === Node.TEXT_NODE).map((node) => node.textContent);
      act(() => at.unmount());
      return split;
    };
    expect(words("focusableWhenDisabled")).toEqual(["focusable", "When", "Disabled"]);
    expect(words("innerHTML")).toEqual(["inner", "HTML"]);
    expect(words("size")).toEqual(["size"]);
  });
});
