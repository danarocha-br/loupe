// Forced states and motion (T5: `states/`, the Part panel's State section) on a primitive, in
// Chromium: a state held on the picked part draws on both boards from the forced copy of the
// surface's sheets, the part's own rules matching as a reader's input would match them; a new pick
// lets it go and puts the surface's own sheets back. The trace reads a transition's durations and
// curves as Motion rows, edited as tokens; Slow ×4 plays every transition at a quarter of its rate;
// Replay runs a part's entrance again. The toggles' names and pressed states are `section.test.tsx`'s.

import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { userEvent } from "vitest/browser";
import { Button } from "../../../../src/index.js";
import { WORKBENCH_STYLESHEET } from "../../../stylesheet.js";
import { Example, type Page, WORKBENCH_PAGE_CSS, Workbench } from "../../index.js";
import { readPart } from "../reading.js";
import { forgetTweaks } from "../tweaks/state.js";
import { UI_SOURCES } from "../ui-sources.js";
import { freshView } from "../view.fixture.js";
import { forceSheets } from "./rewrite.js";

const PAGE: Page = {
  id: "button",
  name: "Button",
  group: "Actions",
  doc: "# Button\n\nPresses.\n",
  examples: [
    <Example key="looks" title="Looks">
      <Button look="primary">Widen</Button>
      <Button>Keep</Button>
    </Example>,
    <Example key="enter" title="Enter">
      <style>{"@keyframes wb-test-enter { from { opacity: 0; } } [data-test-enter] { animation: wb-test-enter 2s linear; }"}</style>
      <Button data-test-enter="">Arrive</Button>
    </Example>,
  ],
};

const STORAGE = "loupe-test-states";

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
const shadowOn = (board: HTMLElement) => hostOn(board).shadowRoot as ShadowRoot;
const buttonsOn = (board: HTMLElement) => [...shadowOn(board).querySelectorAll("button")];
const panel = () => document.querySelector("dialog[open] .wb-part-panel") as HTMLElement;
const toggle = (name: string) => [...panel().querySelectorAll<HTMLButtonElement>(".wb-state button")].find((button) => button.textContent === name) as HTMLButtonElement;
const said = () => document.querySelector("dialog[open] [role='status']")?.textContent ?? "";

/** The view of `frame`, its button at `pick` pinned by a click on the light board, Tweak mode on, the pointer moved off the boards. */
async function staging(frame: "looks" | "enter", pick = 0) {
  freshView();
  location.hash = `#button/${frame}/inspect`;
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  act(() => root?.render(<Workbench title="@loupe/test" intro="Pages." nav="Pages" pages={[PAGE]} stylesheet={WORKBENCH_STYLESHEET} folder="src/" storage={STORAGE} inspect={[UI_SOURCES]} />));
  const count = frame === "looks" ? 2 : 1;
  await vi.waitFor(() => expect(boards().length === 2 && buttonsOn(boards()[0] as HTMLElement).length === count).toBe(true));
  await userEvent.click(buttonsOn(boards()[0] as HTMLElement)[pick] as HTMLElement);
  await vi.waitFor(() => expect(panel()?.querySelector("table")).toBeTruthy());
  await userEvent.click(panel().querySelector('[role="switch"]') as HTMLElement);
  await vi.waitFor(() => expect(toggle("Hover")).toBeTruthy());
  // A real hover would match on the light board's part: the pointer leaves it.
  await userEvent.hover(panel().querySelector("h4") as HTMLElement);
}

/** A row of the panel by its property: its value cells' words and its tokens' words. */
function row(property: string) {
  const header = [...panel().querySelectorAll('th[scope="row"]')].find((cell) => cell.textContent?.replace(", tweaked", "") === property) as HTMLElement | undefined;
  if (!header) return undefined;
  const cells = [...(header.parentElement as HTMLElement).querySelectorAll("td")];
  return { values: cells.slice(0, -1).map((cell) => cell.textContent?.trim()), token: cells.at(-1)?.querySelector(".wb-part-tokens")?.textContent };
}

describe("forced states on a primitive", () => {
  it("draws Hover on the picked part on both boards, from the forced copy of their sheets, and lets it go on a new pick", async () => {
    await staging("looks");
    const [light, dark] = boards() as [HTMLElement, HTMLElement];
    const sheets = boards().map((board) => [...shadowOn(board).adoptedStyleSheets]);
    expect(buttonsOn(light).map((button) => getComputedStyle(button).filter)).toEqual(["none", "none"]);

    await userEvent.click(toggle("Hover"));
    expect(toggle("Hover").getAttribute("aria-pressed")).toBe("true");
    // The primary look's hover, each board's own: brighter in light, dimmer in dark.
    await vi.waitFor(() => expect(getComputedStyle(buttonsOn(light)[0] as HTMLElement).filter).toBe("brightness(1.3)"));
    expect(getComputedStyle(buttonsOn(dark)[0] as HTMLElement).filter).toBe("brightness(0.92)");
    // On the part alone: the other Button isn't held.
    for (const board of boards()) {
      expect(buttonsOn(board).map((button) => button.hasAttribute("data-wb-hover"))).toEqual([true, false]);
      expect(shadowOn(board).adoptedStyleSheets.some((sheet, at) => sheet !== sheets[boards().indexOf(board)]?.[at])).toBe(true);
    }
    expect(getComputedStyle(buttonsOn(light)[1] as HTMLElement).filter).toBe("none");
    // The trace and the explain layer read the part as its files write it, never the copy.
    const reading = readPart(buttonsOn(light)[0] as HTMLElement, undefined);
    expect(JSON.stringify(reading)).not.toContain("data-wb-");

    // A new pick: the state is let go on both boards, the surface's own sheets back, the toggle up.
    await userEvent.click(buttonsOn(light)[1] as HTMLElement);
    await vi.waitFor(() => expect(toggle("Hover")?.getAttribute("aria-pressed")).toBe("false"));
    boards().forEach((board, at) => {
      expect(buttonsOn(board).some((button) => [...button.attributes].some(({ name }) => name.startsWith("data-wb-")))).toBe(false);
      expect([...shadowOn(board).adoptedStyleSheets]).toEqual(sheets[at]);
      expect(shadowOn(board).adoptedStyleSheets.every((sheet, index) => sheet === sheets[at]?.[index])).toBe(true);
    });
    expect(getComputedStyle(buttonsOn(dark)[0] as HTMLElement).filter).toBe("none");
  });

  it("draws the focus ring with Focus ring, and several states at once; the Tweak switch off lets them go", async () => {
    await staging("looks", 1);
    const [light, dark] = boards() as [HTMLElement, HTMLElement];
    const keep = (board: HTMLElement) => buttonsOn(board)[1] as HTMLElement;
    const soft = getComputedStyle(keep(dark)).backgroundColor;
    await userEvent.click(toggle("Focus ring"));
    await userEvent.click(toggle("Hover"));
    for (const board of [light, dark]) {
      await vi.waitFor(() => expect(getComputedStyle(keep(board)).outlineStyle).toBe("solid"));
      expect(getComputedStyle(keep(board)).outlineWidth).toBe("2px");
      for (const attribute of ["data-wb-focus-visible", "data-wb-focus", "data-wb-focus-within", "data-wb-hover"]) expect(keep(board).hasAttribute(attribute)).toBe(true);
    }
    // The soft look's hover fill, once its transition has run.
    await vi.waitFor(() => expect(getComputedStyle(keep(dark)).backgroundColor).not.toBe(soft));
    // The ring is the part's alone: the first Button has none.
    expect(getComputedStyle(buttonsOn(light)[0] as HTMLElement).outlineStyle).toBe("none");

    await userEvent.click(panel().querySelector('[role="switch"]') as HTMLElement);
    for (const board of [light, dark]) {
      await vi.waitFor(() => expect(getComputedStyle(keep(board)).outlineStyle).toBe("none"));
      expect([...keep(board).attributes].some(({ name }) => name.startsWith("data-wb-"))).toBe(false);
    }
  });

  it("keeps the cascade's order and :not() in the forced copy", async () => {
    const host = document.createElement("div");
    document.body.append(host);
    const shadow = host.attachShadow({ mode: "open" });
    const sheet = new CSSStyleSheet();
    sheet.replaceSync("@layer a { p { color: rgb(1, 1, 1); } p:hover { color: rgb(2, 2, 2); } p.late { color: rgb(3, 3, 3); } span:not(:hover) { color: rgb(4, 4, 4); } }");
    shadow.adoptedStyleSheets = [sheet];
    shadow.innerHTML = "<p>held</p><p class='late'>late</p><span>held</span>";
    const [held, late, span] = [...shadow.children] as HTMLElement[];
    const putBack = forceSheets(shadow);
    for (const element of [held, late, span]) element?.setAttribute("data-wb-hover", "");
    expect(getComputedStyle(held as HTMLElement).color).toBe("rgb(2, 2, 2)");
    // A rule after it still wins over it, and a :not(:hover) stops matching.
    expect(getComputedStyle(late as HTMLElement).color).toBe("rgb(3, 3, 3)");
    expect(getComputedStyle(span as HTMLElement).color).not.toBe("rgb(4, 4, 4)");
    putBack();
    expect(shadow.adoptedStyleSheets).toEqual([sheet]);
    expect(shadow.adoptedStyleSheets[0]).toBe(sheet);
    expect(getComputedStyle(held as HTMLElement).color).toBe("rgb(1, 1, 1)");
    host.remove();
  });
});

describe("motion on a primitive", () => {
  it("reads a transition's durations and curves as Motion rows, edited as tokens", async () => {
    await staging("looks");
    expect(row("transition-duration")).toEqual({ values: ["120ms"], token: "duration-hover" });
    expect(row("transition-timing-function")).toEqual({ values: ["ease-out"], token: "ease-out" });
    const field = (name: string) => panel().querySelector(`input[aria-label="${name}"]`) as HTMLInputElement;
    await userEvent.fill(field("duration-hover"), "480");
    for (const board of boards()) {
      await vi.waitFor(() => expect(hostOn(board).style.getPropertyValue("--duration-hover")).toBe("480ms"));
      expect(getComputedStyle(buttonsOn(board)[0] as HTMLElement).transitionDuration).toBe("0.48s, 0.48s, 0.48s");
    }
    await vi.waitFor(() => expect(row("transition-duration")?.values).toEqual(["480ms"]));
    // The other Button draws it too.
    expect(field("duration-hover").closest(".wb-tweak-edit")?.textContent).toContain("also changes 1 part");
    await userEvent.fill(field("ease-out"), "linear");
    for (const board of boards()) await vi.waitFor(() => expect(hostOn(board).style.getPropertyValue("--ease-out")).toBe("linear"));
    await vi.waitFor(() => expect(row("transition-timing-function")?.values).toEqual(["linear"]));
  });

  it("plays every transition at a quarter of its rate with Slow ×4, and at its own once it is off", async () => {
    await staging("looks", 1);
    // The hover's transition a second long, 4s slowed: it still runs once Slow ×4 is off, however
    // long the clicks take. At its own 120ms, 480ms slowed, a click on a busy machine outlasted it.
    await userEvent.fill(panel().querySelector('input[aria-label="duration-hover"]') as HTMLInputElement, "1000");
    await vi.waitFor(() => expect(row("transition-duration")?.values).toEqual(["1000ms"]));
    const slow = toggle("Slow ×4");
    await userEvent.click(slow);
    expect(slow.getAttribute("aria-pressed")).toBe("true");
    // Hover forced on the soft Button: its fill runs its transition, started after Slow ×4, and the
    // panel's reading waits for it rather than cut it short.
    const light = boards()[0] as HTMLElement;
    await userEvent.click(toggle("Hover"));
    await vi.waitFor(() => expect(shadowOn(light).getAnimations().length).toBeGreaterThan(0));
    await vi.waitFor(() => expect(shadowOn(light).getAnimations().map((animation) => animation.playbackRate)).toEqual(shadowOn(light).getAnimations().map(() => 0.25)));
    const running = shadowOn(light).getAnimations();
    expect(running.map((animation) => animation.playState)).toEqual(running.map(() => "running"));
    // Each run's own promise, taken while it runs: one dropped once it has ended gets a new one,
    // which never settles.
    const ends = running.map((animation) => animation.finished);
    await userEvent.click(slow);
    expect(slow.getAttribute("aria-pressed")).toBe("false");
    expect(running.map((animation) => [animation.playState, animation.playbackRate])).toEqual(running.map(() => ["running", 1]));
    // Each runs to its end, never cut short by the panel reading the part again.
    expect((await Promise.allSettled(ends)).map(({ status }) => status)).toEqual(running.map(() => "fulfilled"));
  });

  it("runs a part's entrance again with Replay, and says when it has none", async () => {
    await staging("enter");
    const arrive = (board: HTMLElement) => buttonsOn(board)[0] as HTMLElement;
    // The entrance has had time to start; Replay starts it from its beginning on both boards.
    for (const board of boards()) for (const animation of arrive(board).getAnimations()) animation.currentTime = 1500;
    await userEvent.click(toggle("Replay"));
    for (const board of boards()) {
      const [entrance] = arrive(board).getAnimations();
      expect(entrance?.playState).toBe("running");
      expect(Number(entrance?.currentTime)).toBeLessThan(1000);
    }
    await vi.waitFor(() => expect(said()).toBe("Replayed button's entrance"));

    act(() => root?.unmount());
    container?.remove();
    await staging("looks");
    await userEvent.click(toggle("Replay"));
    await vi.waitFor(() => expect(said()).toBe("button has no entrance to replay"));
  });
});
