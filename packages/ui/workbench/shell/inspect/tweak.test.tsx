// @vitest-environment jsdom
// Tweak mode (tweak.tsx), as a reader uses it: the Part panel's Tweak switch, off as it opens; on,
// a field for each theme-free token value of the pinned part, named for it, saying what else it
// changes; a tweaked row's dot, "was 36", Reset and its own copy; "2 tweaks" listing each tweak as a
// button that picks its part, with Copy changes, Copy as JSON and Reset all. Then, in the isolated
// view: a frame's tweaks on both boards' hosts, "tweaked" in each board's name, and a dot in the
// parts tree. jsdom has no cascade: the readings are made by hand, and what a tweak draws is
// `tweak.browser.test.tsx`'s.

import { within } from "@testing-library/dom";
import { userEvent } from "@testing-library/user-event";
import axe from "axe-core";
import { act, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Button } from "../../../src/index.js";
import { Example, type Page, Workbench } from "../index.js";
import { PartPanel } from "./panel.js";
import type { Part } from "./parts.js";
import type { Read } from "./reading.js";
import { resolveSources } from "./sources.js";
import type { Formula, TracedValue } from "./trace.js";
import type { Tweaking } from "./tweak.js";
import { forgetTweaks, resetAll, resetTweak, setTweak, tweaksOf, useTweaks } from "./tweaks/state.js";
import { freshView } from "./view.fixture.js";

const TOKENS = Object.values(import.meta.glob<string>("../../../src/tokens.ts", { query: "?raw", import: "default", eager: true }))[0] as string;

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const SOURCES = resolveSources([{ from: "packages/ui/workbench/", tokens: { "../src/tokens.ts": TOKENS } }]);
const FRAME = "button/looks";
const one = (token: string, times = 1): Formula => ({ terms: [{ token, times }], constant: 0 });
const value = (property: string, drawn: string, tokens: readonly string[] = [], formula?: Formula): TracedValue => ({ property, value: drawn, tokens, formula, literal: tokens.length === 0 });

/** A Button's reading: 36 high, 8 at its top, a type role's size, its text a colour (no field). */
const READ: Read = {
  trace: {
    values: [
      value("height", "36px", ["height-lg"], one("height-lg")),
      value("padding-top", "8px", ["space-md"], one("space-md")),
      value("font-size", "12px", ["loupe-px", "font-control"], one("loupe-px", 12)),
      value("color", "rgb(255, 255, 255)", ["on-primary"]),
    ],
    tokens: { "on-primary": "#FFFFFF" },
    animating: false,
  },
  explained: [],
};

let container: HTMLElement | undefined;
let root: Root | undefined;
let said: string[] = [];
let chosen: string[] = [];
let active: (string | undefined)[] = [];
let writeText = vi.fn(async (_text: string) => {});

const PART = { name: "Button", theme: "light" as const, path: [0] };

/** The panel of a Button, editable by the frame's tweaks as the view makes it, its switch kept here. */
function Harness({ read = READ }: { read?: Read }) {
  const tweaks = useTweaks(FRAME);
  const [on, setOn] = useState(false);
  const element = document.createElement("button");
  const [part] = useState<Part>({ name: "Button", kind: "Primitive", builtFrom: [], element, children: [] });
  const tweaking: Tweaking = {
    on,
    onSwitch: setOn,
    tweaks,
    users: new Map([
      ["height-lg", 2],
      ["space-md", 0],
    ]),
    set: (edit, to) => setTweak(FRAME, { token: edit.token, field: edit.field, from: edit.from, to, part: PART }),
    reset: (key) => resetTweak(FRAME, key),
    resetAll: () => resetAll(FRAME),
    choose: (tweak) => chosen.push(tweak.key),
    onActive: (token) => active.push(token),
    context: { files: { "packages/ui/src/tokens.ts": TOKENS }, title: "Button, Looks" },
  };
  return <PartPanel part={part} light={read} dark={read} sources={SOURCES} say={(words) => said.push(words)} tweaking={tweaking} />;
}

async function drawPanel(read?: Read) {
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  await act(async () => root?.render(<Harness read={read} />));
  return within(container);
}

/** Sets a field to `text`, as typed. */
async function typeIn(field: HTMLElement, text: string) {
  await userEvent.clear(field);
  await userEvent.type(field, text);
}

HTMLDialogElement.prototype.showModal ??= () => {};
HTMLDialogElement.prototype.close ??= () => {};

beforeEach(() => {
  freshView();
  said = [];
  chosen = [];
  active = [];
  writeText = vi.fn(async (_text: string) => {});
  Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
  vi.stubGlobal("matchMedia", (query: string) => ({ matches: false, media: query, addEventListener() {}, removeEventListener() {} }));
  vi.stubGlobal("fetch", async () => new Response(null, { status: 200 }));
});

afterEach(() => {
  act(() => root?.unmount());
  container?.remove();
  act(() => forgetTweaks());
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("Tweak mode in the Part panel", () => {
  it("has a Tweak switch, off as it opens: read-only, no field", async () => {
    const panel = await drawPanel();
    const toggle = panel.getByRole("switch", { name: "Tweak" });
    expect(toggle.getAttribute("aria-checked")).toBe("false");
    expect(panel.queryAllByRole("spinbutton")).toEqual([]);
  });

  it("gives each theme-free token value a field named for it, a type role's by its number, and says what else it changes", async () => {
    const panel = await drawPanel();
    await userEvent.click(panel.getByRole("switch", { name: "Tweak" }));
    expect(panel.getByRole("switch", { name: "Tweak" }).getAttribute("aria-checked")).toBe("true");
    expect(panel.getAllByRole("spinbutton").map((field) => [field.getAttribute("aria-label"), (field as HTMLInputElement).value])).toEqual([
      ["height-lg", "36"],
      ["space-md", "8"],
      ["control size", "12"],
    ]);
    // A colour is T2's: no field.
    expect(panel.queryByRole("spinbutton", { name: /on-primary/ })).toBeNull();
    expect(panel.getAllByText(/^also changes/).map((each) => each.textContent)).toEqual(["also changes 2 parts"]);
  });

  it("tweaks a value as it is typed: the row dotted, its value bold, was 36, Reset and its own copy", async () => {
    const panel = await drawPanel();
    await userEvent.click(panel.getByRole("switch", { name: "Tweak" }));
    await typeIn(panel.getByRole("spinbutton", { name: "height-lg" }), "40");
    expect(tweaksOf(FRAME).map(({ record }) => [record.target, record.from, record.to])).toEqual([["height-lg", 36, 40]]);
    const table = panel.getByRole("table", { name: "Values" });
    // Its name says so: "height, tweaked" (the name's words, by however the reader spaces them).
    expect(within(table).getByRole("rowheader", { name: /^height ?, tweaked$/ })).toBeTruthy();
    expect(within(table).getByRole("rowheader", { name: /^height ?, tweaked$/ }).nextElementSibling?.querySelector("[data-tweaked]")).not.toBeNull();
    expect(panel.getByText("was 36")).toBeTruthy();
    expect(panel.getByRole("button", { name: "1 tweak" }).getAttribute("aria-expanded")).toBe("false");

    await userEvent.click(panel.getByRole("button", { name: "Copy the change to height-lg" }));
    await vi.waitFor(() => expect(said).toEqual(["Copied the change to height-lg"]));
    const copied = writeText.mock.calls[0]?.[0] as string;
    expect(copied.startsWith("- height-lg 36 → 40 (also moves 2 parts)\n")).toBe(true);
    expect(copied).toContain("\n-  lg: 36,\n+  lg: 40,\n");
  });

  it("applies only a number in range, and reads the value again on leaving the field", async () => {
    const panel = await drawPanel();
    await userEvent.click(panel.getByRole("switch", { name: "Tweak" }));
    const field = panel.getByRole("spinbutton", { name: "space-md" }) as HTMLInputElement;
    await typeIn(field, "-3");
    expect(tweaksOf(FRAME)).toEqual([]);
    expect(field.getAttribute("aria-invalid")).toBe("true");
    await userEvent.tab();
    expect(field.value).toBe("8");
    expect(field.hasAttribute("aria-invalid")).toBe(false);
  });

  it("names a value two rows draw by each row's property, so no two controls are named alike", async () => {
    const read: Read = {
      ...READ,
      trace: { ...READ.trace, values: [value("padding-top", "8px", ["space-md"], one("space-md")), value("padding-bottom", "8px", ["space-md"], one("space-md"))] },
    };
    const panel = await drawPanel(read);
    await userEvent.click(panel.getByRole("switch", { name: "Tweak" }));
    expect(panel.getAllByRole("spinbutton").map((field) => field.getAttribute("aria-label"))).toEqual(["space-md, padding-top", "space-md, padding-bottom"]);
    await typeIn(panel.getByRole("spinbutton", { name: "space-md, padding-bottom" }), "10");
    // One token: both its fields say its value.
    expect(panel.getAllByRole("spinbutton").map((field) => (field as HTMLInputElement).value)).toEqual(["10", "10"]);
    expect(panel.getByRole("button", { name: "Reset space-md, padding-top" })).toBeTruthy();
  });

  it("resets a value by its Reset, focus back on its field", async () => {
    const panel = await drawPanel();
    await userEvent.click(panel.getByRole("switch", { name: "Tweak" }));
    await typeIn(panel.getByRole("spinbutton", { name: "control size" }), "14");
    await userEvent.click(panel.getByRole("button", { name: "Reset control size" }));
    expect(tweaksOf(FRAME)).toEqual([]);
    expect(document.activeElement).toBe(panel.getByRole("spinbutton", { name: "control size" }));
    expect(said).toEqual(["Reset control size to 12"]);
    expect(panel.queryByRole("button", { name: "Reset control size" })).toBeNull();
  });

  it("outlines what a token changes while its field is focused or pointed at", async () => {
    const panel = await drawPanel();
    await userEvent.click(panel.getByRole("switch", { name: "Tweak" }));
    act(() => panel.getByRole("spinbutton", { name: "height-lg" }).focus());
    expect(active.at(-1)).toBe("height-lg");
    // Leaving it for the next row's token, nothing is outlined.
    await userEvent.tab();
    expect(active.at(-1)).toBeUndefined();
    act(() => panel.getByRole("spinbutton", { name: "space-md" }).focus());
    expect(active.at(-1)).toBe("space-md");
    // Pointing at another row's value and leaving it, the focused field's token is outlined again.
    const edit = (name: string) => panel.getByRole("spinbutton", { name }).closest(".wb-tweak-edit") as HTMLElement;
    await userEvent.hover(edit("height-lg"));
    expect(active.at(-1)).toBe("height-lg");
    await userEvent.unhover(edit("height-lg"));
    expect(active.at(-1)).toBe("space-md");
  });

  it("lists every tweak with its part, each a button that picks it, with the copies and Reset all", async () => {
    setTweak(FRAME, { token: "height-lg", from: 36, to: 40, part: PART });
    setTweak(FRAME, { token: "font-control", field: "size", from: 12, to: 13, part: { ...PART, name: "Row" } });
    const panel = await drawPanel();
    await userEvent.click(panel.getByRole("button", { name: "2 tweaks" }));
    const list = panel.getByRole("list", { name: "Tweaks" });
    expect(within(list).getAllByRole("button").map((button) => button.textContent)).toEqual(["height-lg 36 → 40Button", "font-control size 12 → 13Row"]);
    await userEvent.click(within(list).getByRole("button", { name: /font-control/ }));
    expect(chosen).toEqual(["font-control.size"]);

    await userEvent.click(panel.getByRole("button", { name: "Copy changes" }));
    await userEvent.click(panel.getByRole("button", { name: "Copy as JSON" }));
    await vi.waitFor(() => expect(said).toEqual(["Copied 2 tweaks", "Copied 2 tweaks as JSON"]));
    const [changes, json] = writeText.mock.calls.map(([text]) => text as string);
    expect(changes?.startsWith("2 tweaks in Button, Looks\n\n- height-lg 36 → 40 (also moves 2 parts)\n- font-control size 12 → 13\n")).toBe(true);
    expect(changes).toContain("+  control: { family: \"sans\", weight: 500, size: 13, lineHeight: 17 },");
    expect(JSON.parse(json as string).map((record: { target: string; to: number; file: string }) => [record.target, record.to, record.file])).toEqual([
      ["height-lg", 40, "packages/ui/src/tokens.ts"],
      ["font-control", 13, "packages/ui/src/tokens.ts"],
    ]);

    await userEvent.click(panel.getByRole("button", { name: "Reset all" }));
    expect(tweaksOf(FRAME)).toEqual([]);
    expect(document.activeElement).toBe(panel.getByRole("switch", { name: "Tweak" }));
    expect(said.at(-1)).toBe("Reset 2 tweaks");
    expect(panel.queryByRole("list", { name: "Tweaks" })).toBeNull();
  });

  it("shows a tweak with the switch off, read-only: its value, was 36 and its copy, no field or Reset", async () => {
    setTweak(FRAME, { token: "height-lg", from: 36, to: 40, part: PART });
    const panel = await drawPanel();
    expect(panel.queryAllByRole("spinbutton")).toEqual([]);
    expect(panel.getByText("was 36")).toBeTruthy();
    expect(panel.getByRole("button", { name: "Copy the change to height-lg" })).toBeTruthy();
    expect(panel.queryByRole("button", { name: "Reset height-lg" })).toBeNull();
  });

  it("has nothing axe objects to, on, with a tweak and the list open", async () => {
    setTweak(FRAME, { token: "height-lg", from: 36, to: 40, part: PART });
    const panel = await drawPanel();
    await userEvent.click(panel.getByRole("switch", { name: "Tweak" }));
    await userEvent.click(panel.getByRole("button", { name: "1 tweak" }));
    const results = await axe.run(container as HTMLElement, { rules: { "color-contrast": { enabled: false } } });
    expect(results.violations).toEqual([]);
  });
});

describe("Tweak mode in the isolated view", () => {
  const PAGE: Page = {
    id: "button",
    name: "Button",
    group: "Actions",
    doc: "# Button\n\nPresses.\n",
    examples: [
      <Example key="looks" title="Looks">
        <Button>Go</Button>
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
    location.hash = "#button/looks/inspect";
    container = document.createElement("div");
    document.body.append(container);
    root = createRoot(container);
    function Host() {
      const [inspect] = useState(() => [{ from: "packages/ui/workbench/", tokens: { "../src/tokens.ts": TOKENS } }]);
      return <Workbench title="@loupe/test" intro="Pages." nav="Pages" pages={[PAGE]} stylesheet="" folder="src/" storage="loupe-test-tweak" inspect={inspect} />;
    }
    act(() => root?.render(<Host />));
  }

  const hosts = () => [...dialog().querySelectorAll<HTMLElement>("[data-wb-isolated-board] [data-loupe-surface]")];

  it("draws the frame's tweaks on both boards' hosts alone, says so in each board's name, and dots the part in the tree", async () => {
    drawView();
    expect(view().getByRole("group", { name: "Light board" })).toBeTruthy();
    await userEvent.click(view().getByRole("button", { name: "Parts" }));
    const row = view().getByRole("treeitem", { name: /^Button/ });
    const path = (row.getAttribute("data-wb-tree-path") as string).split(".").map(Number);
    act(() => setTweak(FRAME, { token: "height-lg", from: 36, to: 40, part: { name: "Button", theme: "light", path } }));
    expect(view().getByRole("group", { name: "Light board, tweaked" })).toBeTruthy();
    expect(view().getByRole("group", { name: "Dark board, tweaked" })).toBeTruthy();
    expect(hosts().map((host) => host.style.getPropertyValue("--height-lg"))).toEqual(["40px", "40px"]);
    // The page's own frames never see a tweak.
    const page = [...document.querySelectorAll<HTMLElement>("[data-loupe-surface]")].filter((host) => !host.closest("dialog"));
    expect(page.length).toBeGreaterThan(0);
    expect(page.map((host) => host.style.getPropertyValue("--height-lg"))).toEqual(page.map(() => ""));
    expect(view().getByRole("treeitem", { name: /^Button/ }).getAttribute("aria-describedby")).toBeTruthy();
    expect(row.querySelector(".wb-tree-about")?.textContent).toMatch(/, tweaked$/);
    act(() => resetAll(FRAME));
    expect(hosts().map((host) => host.style.getPropertyValue("--height-lg"))).toEqual(["", ""]);
    expect(view().getByRole("group", { name: "Light board" })).toBeTruthy();
  });

  it("keeps a frame's tweaks through closing and opening its view again", async () => {
    setTweak(FRAME, { token: "space-lg", from: 10, to: 12, part: { name: "Button", theme: "light", path: [0] } });
    drawView();
    expect(hosts().map((host) => host.style.getPropertyValue("--space-lg"))).toEqual(["12px", "12px"]);
    await userEvent.click(view().getByRole("button", { name: "Close" }));
    act(() => root?.unmount());
    container?.remove();
    drawView();
    expect(hosts().map((host) => host.style.getPropertyValue("--space-lg"))).toEqual(["12px", "12px"]);
  });
});
