// @vitest-environment jsdom
// Tweak mode (tweak.tsx), as a reader uses it: the Part panel's Tweak switch, off as it opens; on,
// a field for each theme-free token value of the pinned part, named for it, saying what else it
// changes; a colour's and a shadow's swatches per theme, each a radio named for its step, the
// chosen one checked, moved by arrows; a tweaked row's dot, "was 36", Reset and its own copy; "2 tweaks" listing each tweak as a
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
import { SHADOW } from "../../../src/tokens.js";
import { Example, type Page, Workbench } from "../index.js";
import { PartPanel } from "./panel.js";
import type { Part } from "./parts.js";
import type { Read } from "./reading.js";
import { resolveSources } from "./sources.js";
import type { Formula, TracedValue } from "./trace.js";
import type { SwapTweaking, Tweaking } from "./tweak.js";
import { forgetTweaks, isSwapTweak, resetAll, resetTweak, type SwapTweakEntry, setSwapTweak, setTweak, swapKey, tweaksOf, useTweaks } from "./tweaks/state.js";
import { tokenCss } from "./tweaks/swaps.js";
import { namesOf, themedOf } from "./tweaks/themed.js";
import { freshView } from "./view.fixture.js";

const TOKENS = Object.values(import.meta.glob<string>("../../../src/tokens.ts", { query: "?raw", import: "default", eager: true }))[0] as string;

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const SOURCES = resolveSources([{ from: "packages/ui/workbench/", tokens: { "../src/tokens.ts": TOKENS } }]);
const FRAME = "button/variants";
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
    tokens: { "on-primary": "oklch(1 0 0)" },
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
function Harness({ read = READ, swappable = false }: { read?: Read; swappable?: boolean }) {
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
    setStep: (edit, step) =>
      setTweak(FRAME, { token: edit.token, theme: edit.theme, from: edit.from, to: step.source, names: namesOf(edit, step), part: PART }),
    reset: (key) => resetTweak(FRAME, key),
    resetAll: () => resetAll(FRAME),
    choose: (tweak) => chosen.push(tweak.key),
    onActive: (each) => active.push(each?.token),
    context: { files: { "packages/ui/src/tokens.ts": TOKENS }, title: "Button, Variants" },
    swaps: swappable ? SWAPS(tweaks) : undefined,
  };
  return <PartPanel part={part} light={read} dark={read} sources={SOURCES} say={(words) => said.push(words)} tweaking={tweaking} />;
}

/**
 * Swaps as the view makes them, by hand: a padding swaps among three space steps, an opacity (a
 * literal) among the opacities; the rest don't swap. Where the declarations are is `swap.browser.test.tsx`'s.
 */
const SWAPS = (tweaks: ReturnType<typeof useTweaks>): SwapTweaking => ({
  of: (row) => tweaks.find((tweak): tweak is SwapTweakEntry => isSwapTweak(tweak) && tweak.row === row.property),
  options: (row) => (row.property === "padding-top" ? ["space-sm", "space-md", "space-lg"] : row.property === "opacity" ? ["opacity-hidden", "opacity-inert"] : undefined),
  set: (row, token) =>
    token === undefined
      ? resetTweak(FRAME, swapKey(PART.path, row.property))
      : setSwapTweak(FRAME, {
          record: { kind: "token-swap", target: "Button", theme: null, property: row.property, from: row.property === "opacity" ? "0.45" : "var(--space-md)", to: tokenCss(token) },
          part: PART,
          row: row.property,
        }),
});

async function drawPanel(read?: Read, swappable = false) {
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  await act(async () => root?.render(<Harness read={read} swappable={swappable} />));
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
    // A colour has no field: its swatches.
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
    expect(within(table).getByRole("rowheader", { name: /^height ?, tweaked$/ }).closest("tr")?.querySelector("td:last-child .wb-part-value[data-tweaked]")).not.toBeNull();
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
    expect(changes?.startsWith("2 tweaks in Button, Variants\n\n- height-lg 36 → 40 (also moves 2 parts)\n- font-control size 12 → 13\n")).toBe(true);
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

describe("Tweak mode's colours and shadows", () => {
  /** A Button's reading: its fill a colour role, its lift a shadow. */
  const THEMED: Read = {
    trace: {
      values: [value("background-color", "rgb(22, 22, 22)", ["well"]), value("box-shadow", SHADOW.light["lift-card"], ["lift-card"])],
      tokens: { well: "oklch(0.2002 0 0)", "lift-card": SHADOW.light["lift-card"] },
      animating: false,
    },
    explained: [],
  };
  const group = (panel: ReturnType<typeof within>, name: string) => within(panel.getByRole("radiogroup", { name }));
  /** Opens a colour's or a shadow's swatches: its value, a button that says whether they are open. */
  const openSteps = (panel: ReturnType<typeof within>, property: string) => userEvent.click(panel.getByRole("button", { name: new RegExp(`^Change ${property}`) }));
  /** Tweak on, and the colour's swatches open. */
  async function editColour(panel: ReturnType<typeof within>) {
    await userEvent.click(panel.getByRole("switch", { name: "Tweak" }));
    await openSteps(panel, "background-color");
  }
  const checked = (panel: ReturnType<typeof within>, name: string) => group(panel, name).getAllByRole("radio").filter((radio) => (radio as HTMLInputElement).checked).map((radio) => radio.getAttribute("aria-label"));

  it("opens a colour's and a shadow's swatches from its value, a group a theme, each a radio named for its step, the one it is checked", async () => {
    const panel = await drawPanel(THEMED);
    expect(panel.queryAllByRole("radiogroup")).toEqual([]);
    await userEvent.click(panel.getByRole("switch", { name: "Tweak" }));
    expect(panel.queryAllByRole("radiogroup")).toEqual([]);
    expect(panel.getByRole("button", { name: /^Change box-shadow/ }).getAttribute("aria-expanded")).toBe("false");
    await openSteps(panel, "box-shadow");
    await openSteps(panel, "background-color");
    expect(panel.getByRole("button", { name: /^Change box-shadow/ }).getAttribute("aria-expanded")).toBe("true");
    // Shape's row before Colour's, each light then dark.
    const named = (each: HTMLElement) => document.getElementById(each.getAttribute("aria-labelledby") as string)?.textContent;
    expect(panel.getAllByRole("radiogroup").map(named)).toEqual(["lift-card, light", "lift-card, dark", "well, light", "well, dark"]);
    const well = themedOf("well", "dark");
    expect(group(panel, "well, dark").getAllByRole("radio").map((radio) => radio.getAttribute("aria-label"))).toEqual(well?.steps.map((step) => step.name));
    expect(checked(panel, "well, light")).toEqual(["stone[98]"]);
    expect(checked(panel, "well, dark")).toEqual(["grey[20]"]);
    expect(group(panel, "lift-card, light").getAllByRole("radio").map((radio) => radio.getAttribute("aria-label"))).toEqual([...Object.keys(SHADOW.light), "none"]);
    expect(checked(panel, "lift-card, light")).toEqual(["lift-card"]);
    expect(checked(panel, "lift-card, dark")).toEqual(["none"]);
  });

  it("tweaks a colour in its theme as a swatch is chosen: checked, the row dotted, was grey[20], Reset back to it and its own copy", async () => {
    const panel = await drawPanel(THEMED);
    await editColour(panel);
    await userEvent.click(group(panel, "well, dark").getByRole("radio", { name: "grey[24]" }));
    expect(tweaksOf(FRAME).map(({ key, record }) => [key, record.theme, record.from, record.to])).toEqual([["well:dark", "dark", "grey[20]", "grey[24]"]]);
    expect(checked(panel, "well, dark")).toEqual(["grey[24]"]);
    // The other theme is its own.
    expect(checked(panel, "well, light")).toEqual(["stone[98]"]);
    expect(within(panel.getByRole("table", { name: "Values" })).getByRole("rowheader", { name: /^background ?, tweaked$/ })).toBeTruthy();
    expect(panel.getByText("was grey[20]")).toBeTruthy();

    await userEvent.click(panel.getByRole("button", { name: "Copy the change to well, dark" }));
    await vi.waitFor(() => expect(said).toEqual(["Copied the change to well, dark"]));
    const copied = writeText.mock.calls[0]?.[0] as string;
    expect(copied.startsWith("- well, dark: grey[20] → grey[24]\n")).toBe(true);
    expect(copied).toContain("\n-    well: grey[20],\n+    well: grey[24],\n");

    await userEvent.click(panel.getByRole("button", { name: "Reset well, dark" }));
    expect(tweaksOf(FRAME)).toEqual([]);
    expect(said.at(-1)).toBe("Reset well, dark to grey[20]");
    expect(document.activeElement).toBe(group(panel, "well, dark").getByRole("radio", { name: "grey[20]" }));
    expect(checked(panel, "well, dark")).toEqual(["grey[20]"]);
  });

  it("moves the choice by arrow keys, each step drawn as it is reached", async () => {
    // user-event finds a radio's group by its name, with CSS.escape, which jsdom lacks.
    vi.stubGlobal("CSS", { escape: (text: string) => text.replace(/[^\w-]/g, (character) => `\\${character}`) });
    const panel = await drawPanel(THEMED);
    await editColour(panel);
    // Tab reaches a group's checked radio: the light well's.
    act(() => group(panel, "well, light").getByRole("radio", { name: "stone[98]" }).focus());
    await userEvent.keyboard("{ArrowRight}");
    expect(checked(panel, "well, light")).toEqual(["stone[96]"]);
    expect(document.activeElement?.getAttribute("aria-label")).toBe("stone[96]");
    await userEvent.keyboard("{ArrowDown}");
    expect(tweaksOf(FRAME).map(({ record }) => [record.target, record.theme, record.to])).toEqual([["well", "light", "stone[94]"]]);
    await userEvent.keyboard("{ArrowLeft}{ArrowUp}");
    expect(tweaksOf(FRAME)).toEqual([]);
    expect(active.at(-1)).toBe("well");
  });

  it("says a shadow by its lifts' names: was lift-card, and the list's line", async () => {
    const panel = await drawPanel(THEMED);
    await userEvent.click(panel.getByRole("switch", { name: "Tweak" }));
    await openSteps(panel, "box-shadow");
    await userEvent.click(group(panel, "lift-card, light").getByRole("radio", { name: "lift-popover" }));
    expect(tweaksOf(FRAME)[0]?.record).toMatchObject({ target: "lift-card", theme: "light", names: { from: "lift-card", to: "lift-popover" } });
    expect(panel.getByText("was lift-card")).toBeTruthy();
    await userEvent.click(panel.getByRole("button", { name: "1 tweak" }));
    expect(within(panel.getByRole("list", { name: "Tweaks" })).getByRole("button").textContent).toBe("lift-card, light: lift-card → lift-popoverButton");
  });

  it("shows a colour's tweak with the switch off: its step in bold, was, its copy, no swatches", async () => {
    setTweak(FRAME, { token: "well", theme: "dark", from: "grey[20]", to: "grey[24]", part: PART });
    const panel = await drawPanel(THEMED);
    expect(panel.queryAllByRole("radiogroup")).toEqual([]);
    expect(panel.getByText("grey[24]").tagName).toBe("STRONG");
    expect(panel.getByText("was grey[20]")).toBeTruthy();
    expect(panel.getByRole("button", { name: "Copy the change to well, dark" })).toBeTruthy();
  });

  it("has nothing axe objects to, with the swatches drawn and a colour tweaked", async () => {
    setTweak(FRAME, { token: "well", theme: "dark", from: "grey[20]", to: "grey[24]", part: PART });
    const panel = await drawPanel(THEMED);
    await editColour(panel);
    await userEvent.click(panel.getByRole("button", { name: "1 tweak" }));
    const results = await axe.run(container as HTMLElement, { rules: { "color-contrast": { enabled: false } } });
    expect(results.violations).toEqual([]);
  });
});

describe("Tweak mode's token swaps", () => {
  /** A Button's reading: a padding one token, an opacity a literal, a height no swap is offered for. */
  const SWAPPABLE: Read = {
    trace: { values: [value("height", "36px", ["height-lg"], one("height-lg")), value("padding-top", "8px", ["space-md"], one("space-md")), value("opacity", "0.45")], tokens: {}, animating: false },
    explained: [],
  };
  const swapSelect = (panel: ReturnType<typeof within>, property: string) => panel.getByRole("combobox", { name: `Swap ${property} token` }) as HTMLSelectElement;
  const optionNames = (select: HTMLSelectElement) => [...select.options].map((option) => option.textContent);

  it("gives a swappable row a select of its family's tokens with the switch on, named for its property, the one it draws chosen", async () => {
    const panel = await drawPanel(SWAPPABLE, true);
    expect(panel.queryAllByRole("combobox")).toEqual([]);
    await userEvent.click(panel.getByRole("switch", { name: "Tweak" }));
    expect(panel.getAllByRole("combobox").map((select) => select.getAttribute("aria-label"))).toEqual(["Swap padding-top token", "Swap opacity token"]);
    expect(optionNames(swapSelect(panel, "padding-top"))).toEqual(["space-sm", "space-md", "space-lg"]);
    expect(swapSelect(panel, "padding-top").value).toBe("var(--space-md)");
    // A literal heads its list as one, chosen.
    expect(optionNames(swapSelect(panel, "opacity"))).toEqual(["literal", "opacity-hidden", "opacity-inert"]);
    expect(swapSelect(panel, "opacity").value).toBe("");
  });

  it("swaps a row's token as one is chosen: was space-md, Reset back to it, its own copy a line where no declaration was found", async () => {
    const panel = await drawPanel(SWAPPABLE, true);
    await userEvent.click(panel.getByRole("switch", { name: "Tweak" }));
    await userEvent.selectOptions(swapSelect(panel, "padding-top"), "var(--space-lg)");
    expect(tweaksOf(FRAME).map(({ key, record }) => [key, record])).toEqual([
      ["swap:0:padding-top", { kind: "token-swap", target: "Button", theme: null, property: "padding-top", from: "var(--space-md)", to: "var(--space-lg)" }],
    ]);
    expect(swapSelect(panel, "padding-top").value).toBe("var(--space-lg)");
    expect(panel.getByText("was space-md")).toBeTruthy();

    await userEvent.click(panel.getByRole("button", { name: "Copy the change to padding-top token" }));
    expect(writeText.mock.calls.at(-1)?.[0]).toContain("Button: padding-top var(--space-md) → var(--space-lg)");
    expect(writeText.mock.calls.at(-1)?.[0]).not.toContain("diff --git");

    await userEvent.click(panel.getByRole("button", { name: "Reset padding-top token" }));
    expect(tweaksOf(FRAME)).toEqual([]);
    expect(document.activeElement).toBe(swapSelect(panel, "padding-top"));
    expect(said.at(-1)).toBe("Reset padding-top token to space-md");
  });

  it("swaps a literal back by its first option, which then says what it was", async () => {
    const panel = await drawPanel(SWAPPABLE, true);
    await userEvent.click(panel.getByRole("switch", { name: "Tweak" }));
    await userEvent.selectOptions(swapSelect(panel, "opacity"), "var(--opacity-inert)");
    expect(optionNames(swapSelect(panel, "opacity"))[0]).toBe("literal, 0.45");
    expect(panel.getByText("was 0.45")).toBeTruthy();
    await userEvent.selectOptions(swapSelect(panel, "opacity"), "");
    expect(tweaksOf(FRAME)).toEqual([]);
  });

  it("shows a swap with the switch off, read-only: its token, was, and its copy, no select or Reset", async () => {
    setSwapTweak(FRAME, { record: { kind: "token-swap", target: "Button", theme: null, property: "padding-top", from: "var(--space-md)", to: "var(--space-lg)" }, part: PART, row: "padding-top" });
    const panel = await drawPanel(SWAPPABLE, true);
    expect(panel.queryAllByRole("combobox")).toEqual([]);
    expect(panel.getByText("space-lg", { selector: "strong" })).toBeTruthy();
    expect(panel.getByText("was space-md")).toBeTruthy();
    expect(panel.getByRole("button", { name: "Copy the change to padding-top token" })).toBeTruthy();
    expect(panel.queryByRole("button", { name: "Reset padding-top token" })).toBeNull();
  });

  it("has nothing axe objects to, with the selects drawn and a row swapped", async () => {
    const panel = await drawPanel(SWAPPABLE, true);
    await userEvent.click(panel.getByRole("switch", { name: "Tweak" }));
    await userEvent.selectOptions(swapSelect(panel, "padding-top"), "var(--space-sm)");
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
      <Example key="variants" title="Variants">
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
    location.hash = "#button/variants/inspect";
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
    expect(view().getByRole("treeitem", { name: /^Button.*, tweaked$/ })).toBe(row);
    act(() => resetAll(FRAME));
    expect(hosts().map((host) => host.style.getPropertyValue("--height-lg"))).toEqual(["", ""]);
    expect(view().getByRole("group", { name: "Light board" })).toBeTruthy();
  });

  it("draws a colour's tweak on its own theme's board alone, and says so on that board", () => {
    drawView();
    act(() => setTweak(FRAME, { token: "well", theme: "dark", from: "grey[20]", to: "grey[24]", part: { name: "Button", theme: "dark", path: [0] } }));
    expect(hosts().map((host) => host.style.getPropertyValue("--well"))).toEqual(["", "oklch(0.2435 0 0)"]);
    expect(view().getByRole("group", { name: "Light board" })).toBeTruthy();
    expect(view().getByRole("group", { name: "Dark board, tweaked" })).toBeTruthy();
    act(() => resetAll(FRAME));
    expect(hosts().map((host) => host.style.getPropertyValue("--well"))).toEqual(["", ""]);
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
