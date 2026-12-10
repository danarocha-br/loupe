// Tweak mode's colours and shadows (tweak.tsx, tweaks/themed.ts) on a primitive, in Chromium: a
// swatch chosen in a column of the Part panel is set on that theme's board alone, so its parts draw
// the step there and the other board draws as it did; the trace reads the step back on its row;
// arrows move the choice; Reset puts the board back. The swatches' names and the copies are
// `tweak.test.tsx`'s.

import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { userEvent } from "vitest/browser";
import { Button } from "../../../src/index.js";
import { RAMPS, SHADOW } from "../../../src/tokens.js";
import { WORKBENCH_STYLESHEET } from "../../stylesheet.js";
import { Example, type Page, WORKBENCH_PAGE_CSS, Workbench } from "../index.js";
import { forgetTweaks, tweaksOf } from "./tweaks/state.js";
import { UI_SOURCES } from "./ui-sources.js";
import { freshView, halfOf } from "./view.fixture.js";

const PAGE: Page = {
  id: "button",
  name: "Button",
  group: "Actions",
  doc: "# Button\n\nPresses.\n",
  examples: [
    <Example key="looks" title="Looks">
      <Button look="secondary">Lift</Button>
      <Button>Soft</Button>
      <Button look="secondary">Lift too</Button>
    </Example>,
  ],
};

const STORAGE = "loupe-test-tweak-themed";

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
  act(() => forgetTweaks());
  history.replaceState(null, "", location.pathname);
});

const boards = () => [...document.querySelectorAll<HTMLElement>("dialog[open] [data-wb-isolated-board]")];
const hostOn = (board: HTMLElement) => board.querySelector("[data-loupe-surface]") as HTMLElement;
const liftOn = (board: HTMLElement) => hostOn(board).shadowRoot?.querySelector('button[data-look="secondary"]') as HTMLElement;
const [light, dark] = [() => boards()[0] as HTMLElement, () => boards()[1] as HTMLElement];

/** A colour or a shadow as Chromium computes it, from a probe in the page. */
function computed(property: "backgroundColor" | "boxShadow" | "color", value: string): string {
  const probe = document.createElement("div");
  probe.style[property] = value;
  document.body.append(probe);
  const read = getComputedStyle(probe)[property];
  probe.remove();
  return read;
}

/** The view of the Looks frame, its secondary Button pinned by a click on the light board, Tweak mode on. */
async function tweaking(stylesheet = WORKBENCH_STYLESHEET, page = PAGE) {
  freshView();
  location.hash = "#button/looks/inspect";
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  act(() => root?.render(<Workbench title="@loupe/test" intro="Pages." nav="Pages" pages={[page]} stylesheet={stylesheet} folder="src/" storage={STORAGE} inspect={[UI_SOURCES]} />));
  await vi.waitFor(() => expect(boards().length === 2 && liftOn(light()) && liftOn(dark())).toBeTruthy());
  await userEvent.click(liftOn(light()));
  const panel = () => document.querySelector("dialog[open] .wb-part-panel") as HTMLElement;
  await vi.waitFor(() => expect(panel()?.querySelector("table")).toBeTruthy());
  await userEvent.click(panel().querySelector('[role="switch"]') as HTMLElement);
  /** A swatch of a group, by the group's name and the step's. */
  const swatch = (group: string, step: string) => {
    const named = [...panel().querySelectorAll<HTMLElement>('[role="radiogroup"]')].find((each) => document.getElementById(each.getAttribute("aria-labelledby") as string)?.textContent === group);
    return named?.querySelector<HTMLInputElement>(`input[aria-label="${step}"]`) as HTMLInputElement;
  };
  await vi.waitFor(() => expect(swatch("raised, dark", "grey[29]")).toBeTruthy());
  return { panel, swatch };
}

/** A row of the panel by its property: its value cells' words. */
function values(panel: HTMLElement, property: string) {
  const header = [...panel.querySelectorAll('th[scope="row"]')].find((cell) => cell.textContent?.replace(", tweaked", "") === property) as HTMLElement;
  return [...(header.parentElement as HTMLElement).querySelectorAll("td")].slice(0, -1).map((cell) => cell.textContent?.trim());
}

describe("Tweak mode's colours on a primitive", () => {
  // The click that pins the light board's Button leaves it hovered, its fill `hover`: its ink, and
  // the dark board's fill, are what these change.
  const color = (board: HTMLElement) => [...(hostOn(board).shadowRoot?.querySelectorAll("button") ?? [])].map((button) => getComputedStyle(button).color);

  it("draws a colour's step on its own theme's board alone, read back on its row; Reset puts it back", async () => {
    const { panel, swatch } = await tweaking();
    const before = { light: color(light()), dark: color(dark()) };
    const every = (hex: string) => [0, 1, 2].map(() => computed("color", hex));
    expect(before).toEqual({ light: every(RAMPS.grey[14]), dark: every(RAMPS.grey[96]) });

    // Ink draws every Button's text: all move, on the light board alone.
    await userEvent.click(swatch("ink, light, color", "grey[37]"));
    await vi.waitFor(() => expect(color(light())).toEqual(every(RAMPS.grey[37])));
    expect(color(dark())).toEqual(before.dark);
    expect(hostOn(light()).style.getPropertyValue("--ink")).toBe(RAMPS.grey[37]);
    expect(hostOn(dark()).getAttribute("style") ?? "").toBe("");
    await vi.waitFor(() => expect(values(panel(), "color")).toEqual([RAMPS.grey[37], RAMPS.grey[96]]));
    // Only the light board says so.
    expect(boards().map((board) => halfOf(board).querySelector(".wb-isolated-tweaked")?.textContent ?? null)).toEqual(["Tweaked", null]);

    const fill = getComputedStyle(liftOn(light())).backgroundColor;
    await userEvent.click(swatch("raised, dark", "grey[35]"));
    await vi.waitFor(() => expect(getComputedStyle(liftOn(dark())).backgroundColor).toBe(computed("backgroundColor", RAMPS.grey[35])));
    expect(getComputedStyle(liftOn(light())).backgroundColor).toBe(fill);
    expect(hostOn(light()).style.getPropertyValue("--raised")).toBe("");

    await userEvent.click(panel().querySelector('[aria-label="Reset ink, light, color"]') as HTMLElement);
    await vi.waitFor(() => expect(color(light())).toEqual(before.light));
    expect(hostOn(light()).getAttribute("style") ?? "").toBe("");
    expect(document.activeElement).toBe(swatch("ink, light, color", "grey[14]"));
    expect(getComputedStyle(liftOn(dark())).backgroundColor).toBe(computed("backgroundColor", RAMPS.grey[35]));
  });

  it("moves the choice by arrow keys, each step drawn on its board as it is reached", async () => {
    const { swatch } = await tweaking();
    act(() => swatch("raised, dark", "grey[29]").focus());
    await userEvent.keyboard("{ArrowRight}");
    await vi.waitFor(() => expect(getComputedStyle(liftOn(dark())).backgroundColor).toBe(computed("backgroundColor", RAMPS.grey[27])));
    expect(document.activeElement).toBe(swatch("raised, dark", "grey[27]"));
    await userEvent.keyboard("{ArrowLeft}{ArrowLeft}");
    await vi.waitFor(() => expect(getComputedStyle(liftOn(dark())).backgroundColor).toBe(computed("backgroundColor", RAMPS.grey[31])));
    expect(swatch("raised, dark", "grey[31]").checked).toBe(true);
  });

  it("outlines the other part a dark colour changes on the dark board alone, the one its tweak draws on", async () => {
    const { swatch } = await tweaking();
    const outlines = (board: HTMLElement) => halfOf(board).querySelectorAll('.wb-pick-outline[data-look="also"]');
    act(() => swatch("raised, dark", "grey[29]").focus());
    await vi.waitFor(() => expect(outlines(dark())).toHaveLength(1));
    expect(outlines(light())).toHaveLength(0);
    act(() => swatch("raised, dark", "grey[29]").blur());
    await vi.waitFor(() => expect(outlines(dark())).toHaveLength(0));
  });

  it("counts a colour on each board that draws it: a rule dark alone writes draws it on one more part there", async () => {
    // A primary Button, whose text is `on-primary`: dark alone outlines it in `ink`. Light's ink
    // changes the other two Buttons; dark's those and the primary one.
    const page: Page = {
      ...PAGE,
      examples: [
        <Example key="looks" title="Looks">
          <Button look="secondary">Lift</Button>
          <Button>Soft</Button>
          <Button look="secondary">Lift too</Button>
          <Button look="primary">Go</Button>
        </Example>,
      ],
    };
    const ring = ':host([data-loupe-theme="dark"]) [data-button][data-look="primary"] { outline: 1px solid var(--ink); }';
    const { swatch } = await tweaking(`${WORKBENCH_STYLESHEET}\n${ring}`, page);
    const said = (group: string) => swatch(group, "grey[37]").closest(".wb-tweak-edit")?.textContent;
    await vi.waitFor(() => expect(said("ink, dark, color")).toContain("also changes 3 parts"));
    expect(said("ink, light, color")).toContain("also changes 2 parts");
    const outlines = (board: HTMLElement) => halfOf(board).querySelectorAll('.wb-pick-outline[data-look="also"]');
    act(() => swatch("ink, dark, color", "grey[37]").focus());
    await vi.waitFor(() => expect(outlines(dark())).toHaveLength(3));
    expect(outlines(light())).toHaveLength(0);
    // Its tweak, as the copies read it, carries the dark board's count.
    await userEvent.click(swatch("ink, dark, color", "grey[37]"));
    await vi.waitFor(() => expect(tweaksOf("button/looks").map(({ record }) => [record.target, record.theme, record.kind === "token-value" && record.alsoMoves])).toEqual([["ink", "dark", 3]]));
  });
});

describe("Tweak mode's shadows on a primitive", () => {
  it("draws a lift chosen for the light board there alone, and a faded colour inside the dark one's ring on its own", async () => {
    const { swatch } = await tweaking();
    expect(getComputedStyle(liftOn(light())).boxShadow).toBe(computed("boxShadow", SHADOW.light["lift-card"]));
    const darkBefore = getComputedStyle(liftOn(dark())).boxShadow;

    await userEvent.click(swatch("lift-card, light", "lift-popover"));
    await vi.waitFor(() => expect(getComputedStyle(liftOn(light())).boxShadow).toBe(computed("boxShadow", SHADOW.light["lift-popover"])));
    expect(getComputedStyle(liftOn(dark())).boxShadow).toBe(darkBefore);

    // Dark alone rings a secondary Button, by `edge`: the other one it changes is counted on the dark board.
    await vi.waitFor(() => expect(swatch("edge, dark", "grey[100]").closest(".wb-tweak-edit")?.textContent).toContain("also changes 1 part"));
    // At 7%: its step keeps the alpha.
    await userEvent.click(swatch("edge, dark", "grey[84]"));
    await vi.waitFor(() => expect(getComputedStyle(liftOn(dark())).boxShadow).toBe(computed("boxShadow", `inset 0 0 0 1px ${RAMPS.grey[84]}12`)));
    expect(getComputedStyle(liftOn(light())).boxShadow).toBe(computed("boxShadow", SHADOW.light["lift-popover"]));
  });
});
