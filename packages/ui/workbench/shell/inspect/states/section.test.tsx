// @vitest-environment jsdom
// The State section (section.tsx, T5), as a reader uses it: first in the Part panel while Tweak
// mode is on, gone while it is off; Hover, Focus ring and Active, each a toggle button named for
// its state and pressed while it is held, several at once; Replay, a plain button; Slow ×4, a
// toggle; a note under reduced motion. Then, in the isolated view: a state held on the pinned part
// on both boards, let go on a new pick and as the part is unpinned. jsdom has no cascade: what a
// state draws, and what Replay and Slow ×4 play, are `states.browser.test.tsx`'s.

import { within } from "@testing-library/dom";
import { userEvent } from "@testing-library/user-event";
import axe from "axe-core";
import { act, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Button } from "../../../../src/index.js";
import { Example, type Page, Workbench } from "../../index.js";
import { forgetTweaks } from "../tweaks/state.js";
import { freshView } from "../view.fixture.js";
import type { ForcedState } from "./rewrite.js";
import { REDUCED_MOTION } from "../../media.js";
import { type Staging, StateSection } from "./section.js";

const TOKENS = Object.values(import.meta.glob<string>("../../../../src/tokens.ts", { query: "?raw", import: "default", eager: true }))[0] as string;

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

HTMLDialogElement.prototype.showModal ??= () => {};
HTMLDialogElement.prototype.close ??= () => {};

let container: HTMLElement | undefined;
let root: Root | undefined;
let replays = 0;
let reduced = false;

beforeEach(() => {
  freshView();
  replays = 0;
  reduced = false;
  vi.stubGlobal("matchMedia", (query: string) => ({ matches: query === REDUCED_MOTION && reduced, media: query, addEventListener() {}, removeEventListener() {} }));
  vi.stubGlobal("fetch", async () => new Response(null, { status: 200 }));
});

afterEach(() => {
  act(() => root?.unmount());
  container?.remove();
  act(() => forgetTweaks());
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/** The section, its states and Slow ×4 kept here as the view keeps them. */
function Harness() {
  const [states, setStates] = useState<ReadonlySet<ForcedState>>(new Set());
  const [slow, setSlow] = useState(false);
  const staging: Staging = {
    states,
    onState: (state, on) =>
      setStates((now) => {
        const next = new Set(now);
        if (on) next.add(state);
        else next.delete(state);
        return next;
      }),
    slow,
    onSlow: setSlow,
    onReplay: () => replays++,
  };
  return <StateSection staging={staging} />;
}

async function drawSection() {
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  await act(async () => root?.render(<Harness />));
  return within(container);
}

const pressed = (button: HTMLElement) => button.getAttribute("aria-pressed");

describe("the State section", () => {
  it("holds a state with its own toggle, several at once, each pressed while it is held", async () => {
    const section = await drawSection();
    expect(section.getByRole("region", { name: "State" })).toBeTruthy();
    const states = within(section.getByRole("group", { name: "Forced state" })).getAllByRole("button");
    expect(states.map((button) => `${button.textContent} ${pressed(button)}`)).toEqual(["Hover false", "Focus ring false", "Active false"]);
    await userEvent.click(section.getByRole("button", { name: "Hover" }));
    await userEvent.click(section.getByRole("button", { name: "Focus ring" }));
    expect(states.map(pressed)).toEqual(["true", "true", "false"]);
    await userEvent.click(section.getByRole("button", { name: "Hover" }));
    expect(states.map(pressed)).toEqual(["false", "true", "false"]);
  });

  it("runs the entrance again with Replay, a plain button, and slows the view with Slow ×4, a toggle", async () => {
    const section = await drawSection();
    const motion = within(section.getByRole("group", { name: "Motion" }));
    const replay = motion.getByRole("button", { name: "Replay" });
    expect(replay.hasAttribute("aria-pressed")).toBe(false);
    await userEvent.click(replay);
    expect(replays).toBe(1);
    const slow = motion.getByRole("button", { name: "Slow ×4" });
    expect(pressed(slow)).toBe("false");
    await userEvent.click(slow);
    expect(pressed(slow)).toBe("true");
    // Keys reach them as any button's do.
    act(() => slow.focus());
    await userEvent.keyboard(" ");
    expect(pressed(slow)).toBe("false");
    await userEvent.keyboard("{Enter}");
    expect(pressed(slow)).toBe("true");
    expect(section.queryByText(/Reduced motion is on/)).toBeNull();
  });

  it("says, under reduced motion, that the boards draw the component's reduced motion", async () => {
    reduced = true;
    const section = await drawSection();
    expect(section.getByText("Reduced motion is on: the boards draw the component's reduced motion.")).toBeTruthy();
  });

  it("has nothing axe objects to, with states held and Slow ×4 on", async () => {
    reduced = true;
    const section = await drawSection();
    await userEvent.click(section.getByRole("button", { name: "Active" }));
    await userEvent.click(section.getByRole("button", { name: "Slow ×4" }));
    const results = await axe.run(container as HTMLElement, { rules: { "color-contrast": { enabled: false } } });
    expect(results.violations).toEqual([]);
  });
});

describe("the State section in the isolated view", () => {
  const PAGE: Page = {
    id: "button",
    name: "Button",
    group: "Actions",
    doc: "# Button\n\nPresses.\n",
    examples: [
      <Example key="variants" title="Variants">
        <Button>Go</Button>
        <Button>Stay</Button>
      </Example>,
    ],
  };
  const dialog = () => document.querySelector("dialog") as HTMLDialogElement;
  const view = () => within(dialog());

  beforeEach(() => {
    vi.spyOn(HTMLDialogElement.prototype, "showModal").mockImplementation(function (this: HTMLDialogElement) {
      this.setAttribute("open", "");
    });
    vi.spyOn(HTMLDialogElement.prototype, "close").mockImplementation(function (this: HTMLDialogElement) {
      this.removeAttribute("open");
      this.dispatchEvent(new Event("close"));
    });
  });
  afterEach(() => history.replaceState(null, "", location.pathname));

  function drawView() {
    location.hash = "#button/variants/inspect";
    container = document.createElement("div");
    document.body.append(container);
    root = createRoot(container);
    function Host() {
      const [inspect] = useState(() => [{ from: "packages/ui/workbench/", tokens: { "../src/tokens.ts": TOKENS } }]);
      return <Workbench title="@loupe/test" intro="Pages." nav="Pages" pages={[PAGE]} stylesheet="" folder="src/" storage="loupe-test-states" inspect={inspect} />;
    }
    act(() => root?.render(<Host />));
  }

  /** Pins the Button at `at` from the parts tree, and gives its panel. */
  async function pin(at: number) {
    act(() => (view().getAllByRole("treeitem", { name: /^Button/ })[at] as HTMLElement).focus());
    await act(() => userEvent.keyboard("{Enter}"));
    return view().getByRole("region", { name: "Button" });
  }

  /** Each board's Buttons, by whether each holds a forced state's attribute. */
  const held = () =>
    [...dialog().querySelectorAll<HTMLElement>("[data-wb-isolated-board] [data-loupe-surface]")].map((host) =>
      [...(host.shadowRoot?.querySelectorAll("button") ?? [])].map((button) => [...button.attributes].filter(({ name }) => name.startsWith("data-wb-") && name !== "data-wb-pick").map(({ name }) => name)),
    );

  it("comes first in the Part panel while Tweak mode is on, and holds the pinned part in a state on both boards until a new pick", async () => {
    drawView();
    await userEvent.click(view().getByRole("button", { name: "Parts" }));
    const panel = await pin(0);
    expect(within(panel).queryByRole("region", { name: "State" })).toBeNull();
    await userEvent.click(within(panel).getByRole("switch", { name: "Tweak" }));
    const section = within(panel).getByRole("region", { name: "State" });
    expect(section.previousElementSibling?.tagName).toBe("HEADER");

    await userEvent.click(within(section).getByRole("button", { name: "Hover" }));
    expect(held()).toEqual([
      [["data-wb-hover"], []],
      [["data-wb-hover"], []],
    ]);
    const results = await axe.run(panel, { rules: { "color-contrast": { enabled: false } } });
    expect(results.violations).toEqual([]);

    // A new pick lets it go on both boards, and its toggle with it.
    await pin(1);
    expect(held()).toEqual([
      [[], []],
      [[], []],
    ]);
    expect(within(view().getByRole("region", { name: "State" })).getByRole("button", { name: "Hover" }).getAttribute("aria-pressed")).toBe("false");

    // Held again, then let go as the part is unpinned.
    await userEvent.click(within(view().getByRole("region", { name: "State" })).getByRole("button", { name: "Active" }));
    expect(held()).toEqual([
      [[], ["data-wb-active"]],
      [[], ["data-wb-active"]],
    ]);
    act(() => dialog().dispatchEvent(new Event("cancel", { cancelable: true })));
    expect(held()).toEqual([
      [[], []],
      [[], []],
    ]);
  });
});
