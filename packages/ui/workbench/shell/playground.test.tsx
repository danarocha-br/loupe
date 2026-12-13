// @vitest-environment jsdom
// The Playground on its page (page.tsx's `Playground`), as a reader uses it: the same tools over
// its artboards as every example's, in the same order; its props under them, a radio for each of a
// few values and a switch for one that is on or off; the code a caller would write, in its foot and
// behind View code, kept to the props as they are pressed; and Reset, which puts them all back.
// How it is laid out is `playground.browser.test.tsx`'s.

import { within } from "@testing-library/dom";
import { userEvent } from "@testing-library/user-event";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Button } from "../../src/index.js";
import { BUTTON_PLAYGROUND } from "../states/button.js";
import { Example, type Page, Workbench } from "./index.js";
import { forgetPressed } from "./inspect/tweaks/playground.js";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const PAGE: Page = {
  id: "button",
  name: "Button",
  group: "Actions",
  doc: "# Button\n\nPresses.\n",
  examples: [
    <Example key="variants" title="Variants" code="<Button>Go</Button>">
      <Button>Go</Button>
    </Example>,
  ],
  playground: BUTTON_PLAYGROUND,
};

let container: HTMLElement;
let root: Root;
let writeText: ReturnType<typeof vi.fn>;

beforeEach(() => {
  vi.stubGlobal("matchMedia", (query: string) => ({ matches: false, media: query, addEventListener() {}, removeEventListener() {} }));
  location.hash = "#button";
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  act(() => root.render(<Workbench title="@loupe/test" intro="Pages." nav="Pages" pages={[PAGE]} stylesheet="" folder="src/" storage="loupe-test-playground" />));
  // user-event puts a clipboard of its own in: this one after it.
  userEvent.setup();
  writeText = vi.fn(async () => {});
  Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });
});

afterEach(() => {
  act(() => root.unmount());
  act(() => forgetPressed());
  vi.unstubAllGlobals();
  container.remove();
  history.replaceState(null, "", location.pathname);
});

const section = (id: string) => document.getElementById(`button--${id}`) as HTMLElement;
const play = () => within(section("playground"));
const tools = (id: string) => [...section(id).querySelectorAll(".wb-frame-tools button")].map((button) => button.textContent);
const line = () => section("playground").querySelector(".wb-frame-line")?.textContent;
const radio = (prop: string, value: string) => within(play().getByRole("radiogroup", { name: prop })).getByRole<HTMLInputElement>("radio", { name: new RegExp(`^${value}`) });

describe("the Playground", () => {
  it("has an example's tools, in the same place and order", () => {
    expect(tools("playground")).toEqual(["Inspect", "View code", "Copy code"]);
    expect(tools("playground")).toEqual(tools("variants"));
  });

  it("gives a prop of a few values a radio for each, and one that is on or off a switch, its default said", async () => {
    expect(play().getAllByRole("radiogroup").map((group) => group.getAttribute("aria-labelledby") && within(group).getAllByRole("radio").length)).toEqual([5, 2]);
    expect(radio("variant", "soft").checked).toBe(true);
    expect(play().getByRole("radio", { name: /^soft\s*, the default$/ })).toBeTruthy();
    const disabled = play().getByRole<HTMLInputElement>("switch", { name: /^disabled\s*, the default$/ });
    await userEvent.click(disabled);
    expect(play().getByRole<HTMLInputElement>("switch", { name: "disabled" }).checked).toBe(true);
    expect(line()).toBe("<Button disabled><Icon />Discard</Button>");
  });

  it("shows its code in place of its artboards, its props still under it and the code following them", async () => {
    await userEvent.click(play().getByRole("button", { name: "View code" }));
    const code = () => section("playground").querySelector(".wb-code-lines")?.textContent;
    expect(code()).toBe("<Button><Icon />Discard</Button>");
    expect(line()).toBeUndefined();
    await userEvent.click(radio("variant", "primary"));
    expect(code()).toBe('<Button variant="primary">\n  <Icon />Copy with these details\n</Button>');
    await userEvent.click(play().getByRole("button", { name: "View preview" }));
    expect(code()).toBeUndefined();
    expect(line()).toBe('<Button variant="primary"><Icon />Copy with these details</Button>');
  });

  it("copies the code View code shows", async () => {
    await userEvent.click(radio("variant", "primary"));
    await userEvent.click(play().getByRole("button", { name: "Copy code: Playground" }));
    expect(writeText).toHaveBeenLastCalledWith('<Button variant="primary">\n  <Icon />Copy with these details\n</Button>');
    expect(play().getByRole("button", { name: "Copied Playground" })).toBeTruthy();
  });

  it("offers Reset once a prop is pressed away from its default, which puts every prop back and keeps focus on them", async () => {
    expect(play().queryByRole("button", { name: "Reset" })).toBeNull();
    await userEvent.click(radio("variant", "select"));
    await userEvent.click(play().getByRole("switch", { name: /^iconOnly/ }));
    await userEvent.click(play().getByRole("button", { name: "Reset" }));
    expect(line()).toBe("<Button><Icon />Discard</Button>");
    expect(play().queryByRole("button", { name: "Reset" })).toBeNull();
    expect(document.activeElement).toBe(radio("variant", "soft"));
  });
});
