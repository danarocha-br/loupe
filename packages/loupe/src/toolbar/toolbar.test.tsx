// @vitest-environment jsdom
// The Toolbar's wiring: that the panel redraws as the page changes, that
// selecting, the select tools, Hide and the outline work, and that each button makes the
// `__loupe` call its data names. What the panel shows is `panel-view.test.tsx`'s,
// asked of `panelView()` directly.

import { within } from "@testing-library/dom";
import { userEvent } from "@testing-library/user-event";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { devMount } from "../mount.js";
import { debugOf, type LoupeDebug } from "../runtime/debug.js";
import { disableOverrides, onRegistryChange } from "../runtime/registry.js";
import { resetLoupe } from "../runtime/slot.js";
import { VIEW_HEADING } from "./focus-return.js";
import { LINGER, sizePlace, tagPlace } from "./highlight.js";
import Toolbar from "./index.js";
import { DOCK_KEY } from "./dock.js";
import { OPEN_KEY } from "./launcher-place.js";
import { ANA, BIA, Button, CONFIRM, DIALOG, GROUP, members, MENU, Page, site } from "./members.fixture.js";
import { loadPanel } from "./start.js";
import { HOST_ATTRIBUTE } from "./styles.js";
import { type Heard, listen } from "@loupe/ui/listen";
import { dismissUndo } from "./undo.js";
import { tooltipWords } from "@loupe/ui/tooltip-words";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const LoupeMount = devMount(Toolbar);

let container: HTMLDivElement;
let root: Root;
let loupe: LoupeDebug;

// The open panel's module, loaded before the first test, so that one opens in the click as the rest do.
beforeAll(async () => {
  await loadPanel();
});

beforeEach(() => {
  resetLoupe();
  // These read the open panel: it was left open in this browser.
  localStorage.setItem(OPEN_KEY, "open");
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  loupe = debugOf();
});

afterEach(() => {
  // The offer has no timer (undo.ts): one test's must not reach the next.
  act(() => dismissUndo());
  localStorage.removeItem(DOCK_KEY);
  act(() => root.unmount());
  container.remove();
  for (const host of document.querySelectorAll(`[${HOST_ATTRIBUTE}]`)) host.remove();
  vi.restoreAllMocks();
});

/** Lets the lazy Toolbar, its effects and its once-a-frame refresh settle. */
const settle = () => act(async () => await new Promise((resolve) => setTimeout(resolve, 50)));

async function mount(onRowClick: (member: string) => void = () => {}, page: { confirmTotal?: number; twice?: boolean; loose?: boolean } = {}) {
  act(() =>
    root.render(
      <>
        <Page onRowClick={onRowClick} {...page} />
        <LoupeMount />
      </>,
    ),
  );
  heard = listen(shadow());
  await settle();
  await settle();
}

/** What the toolbar's announcer has said since `mount()`. */
let heard: Heard;
/** Settles until the announcer has said `text` at `politeness`; how many times it has. */
async function saidTimes(text: string, politeness: "polite" | "assertive" = "polite"): Promise<number> {
  const times = () => heard[politeness].filter((said) => said === text).length;
  for (let i = 0; i < 40 && times() === 0; i++) await settle();
  // A second saying would land within the announcer's delay: give it the time.
  await settle();
  await settle();
  return times();
}

/** As `saidTimes`, counting the messages `text` is part of: what came in one commit is said as one (the announcer joins it). */
async function saidWithin(text: string, politeness: "polite" | "assertive" = "polite"): Promise<number> {
  const times = () => heard[politeness].filter((said) => said.includes(text)).length;
  for (let i = 0; i < 40 && times() === 0; i++) await settle();
  await settle();
  await settle();
  return times();
}

const shadow = () => document.querySelector(`[${HOST_ATTRIBUTE}]`)?.shadowRoot as ShadowRoot;
const panelText = () => shadow().querySelector("[data-sheet]")?.textContent ?? "";
const instanceButtons = () => [...shadow().querySelectorAll<HTMLButtonElement>("button[data-instance]")];
const clickInPanel = async (element: Element) => {
  act(() => element.dispatchEvent(new MouseEvent("click", { bubbles: true, composed: true })));
  await settle();
};
const hover = async (element: Element) => {
  act(() => element.dispatchEvent(new MouseEvent("mouseover", { bubbles: true, composed: true })));
  await settle();
};
const pageButton = (text: string) => [...container.querySelectorAll("button")].find((button) => button.textContent === text) as HTMLButtonElement;
const panelButton = (text: string) =>
  [...shadow().querySelectorAll("button")].find((button) => button.textContent === text) as HTMLButtonElement;
/** ↺, then the confirm's own Reset all: Reset all asks first. */
const resetAll = async () => {
  await clickInPanel(panelButton("Reset all"));
  const confirm = shadow().querySelector<HTMLElement>("[data-reset-confirm-reset]");
  if (!confirm) throw new Error("the Reset all confirm never stood");
  await clickInPanel(confirm);
};
const instanceButton = (id: string) => instanceButtons().find((button) => button.dataset.instance === id) as HTMLButtonElement;
/** Picks an Instance from the list as a designer does: its component's row opened first, then its dot. */
const select = async (id: string) => {
  const trigger = instanceButton(id).closest("[data-collapsible]")?.querySelector<HTMLButtonElement>(":scope > [data-collapsible-trigger]");
  if (trigger?.getAttribute("aria-expanded") === "false") {
    await clickInPanel(trigger);
    // Focus moves on to the dot, as it does when a designer reaches for it: the row stops outlining.
    act(() => trigger.blur());
    await settle();
  }
  const button = instanceButton(id);
  // Reachable: not inside a fold that is still closed.
  expect(button.closest("[hidden]")).toBeNull();
  await clickInPanel(button);
};
const backToList = async () => clickInPanel(panelButton("All components"));
const row = (prop: string) => shadow().querySelector<HTMLElement>(`[data-prop=${prop}]`) as HTMLElement;
const inRow = (prop: string, text: string) =>
  [...row(prop).querySelectorAll("button")].find((button) => button.textContent === text) as HTMLButtonElement;
/** An option of the row's table; for a true/false prop, its switch, which sets the other value. */
const pill = (prop: string, option: string) =>
  (row(prop).querySelector<HTMLButtonElement>(`button[data-option='${option}']`) ??
    row(prop).querySelector<HTMLButtonElement>(`[role=switch][aria-checked="${option === "true" ? "false" : "true"}"]`)) as HTMLButtonElement;
const textField = () => row("children").querySelector("textarea") as HTMLTextAreaElement;
const type = async (field: HTMLTextAreaElement, text: string) => {
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set?.call(field, text);
    field.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await settle();
};
const scopeButton = (scope: string) => shadow().querySelector<HTMLButtonElement>(`[data-scope=${scope}]`) as HTMLButtonElement;
/** The panel, for Testing Library's role queries. */
const screen = () => within(shadow() as unknown as HTMLElement);
/** The view's heading, where focus goes: the list's On this page, or the Instance's name. The list's other cards are level-2 headings too. */
const viewHeading = () => shadow().querySelector<HTMLElement>(VIEW_HEADING) as HTMLElement;
/** The list's heading, which says the rows' order. */
const listHeading = () => screen().getByRole("heading", { level: 2, name: "On this page · most used first" });
/** A header select tool: a radio in the "Select" group, checked for the mode. */
const selectTool = (name: "Select one" | "Select multiple") =>
  within(screen().getByRole("radiogroup", { name: "Select" })).getByRole("radio", { name });
/** A start tile: the same two modes, a radio group at the list's start. */
const startTile = (name: "Select one" | "Select multiple") =>
  within(screen().getByRole("radiogroup", { name: "Start selecting" })).getByRole("radio", { name: new RegExp(`^${name}`) });
/** "On this page"'s row for a component, and its own button, which opens it: named by the component and its count. */
const componentTrigger = (component: string) =>
  within(screen().getByRole("list", { name: "Components on this page" })).getByRole("button", {
    // A name breaks where its words meet, which a screen reader hears as a space: "Menu Item ×1". An inspect-only
    // row says so after it: "MenuItem inspect only ×1".
    name: (name) => name.replace(/ inspect only(?= ×)/, "").replaceAll(" ", "").startsWith(`${component}×`),
  });
const componentRow = (component: string) => componentTrigger(component).closest("li") as HTMLElement;
/** Whether a select tool is armed: a state of the page, said by the status strip, not by the button. */
/** The status strip shows how to pick (and the announcer says it): read from the strip, not the announcer's region. */
const armed = () => screen().queryAllByText(/^Click an Instance/, { ignore: "[role=status], script, style" }).length > 0;
/** Ends picking, which a select tool arms, so the page's own clicks go through again. */
const escape = async () => {
  act(() => window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" })));
  await settle();
};
/** An Instance's box in the scope section, by role inside its Checkbox row. */
const member = (id: string) => shadow().querySelector<HTMLElement>(`[data-member="${id}"] [role="checkbox"]`) as HTMLElement;
/** An Instance's chip at All on page: a button that presses in or out. */
const chip = (id: string) => shadow().querySelector<HTMLButtonElement>(`[data-scope-chip="${id}"]`) as HTMLButtonElement;
/** Reset this scope, the row at the Inspector card's foot. */
const scopeReset = () => shadow().querySelector<HTMLButtonElement>("[data-scope-reset]") as HTMLButtonElement;
/** A call site's box at All on page. */
const siteBox = (anchor: string) => shadow().querySelector<HTMLElement>(`[data-site="${anchor}"] [role="checkbox"]`) as HTMLElement;
const ringKinds = () => [...shadow().querySelectorAll<HTMLElement>("[data-ring]")].map((ring) => ring.dataset.ring);
const variants = () => ["ana", "bia", "caio", "dani"].map((name) => pageButton(name).dataset.variant);

describe("the Toolbar", () => {
  it("says a dialog of the app's runs under the docked panel as it opens, and stops as it closes", async () => {
    await mount();
    const strip = () => shadow().querySelector("[data-sheet]")?.textContent ?? "";
    expect(strip()).not.toContain("runs under the panel");
    // Not an Instance: no row of the panel's data changes as it comes and goes, only the page.
    const dialog = document.createElement("div");
    dialog.setAttribute("role", "dialog");
    dialog.getBoundingClientRect = () => new DOMRect(window.innerWidth - 300, 100, 300, 200);
    act(() => document.body.append(dialog));
    await settle();
    await settle();
    expect(strip()).toContain("A dialog runs under the panel");
    act(() => dialog.remove());
    await settle();
    await settle();
    expect(strip()).not.toContain("runs under the panel");
  });

  it("says a dialog runs under the panel while it floats too, and not one clear of the sheet", async () => {
    localStorage.setItem(DOCK_KEY, "floating");
    await mount();
    expect(shadow().querySelector("[data-sheet]")?.getAttribute("data-mode")).toBe("floating");
    const strip = () => shadow().querySelector("[data-sheet]")?.textContent ?? "";
    const dialog = document.createElement("div");
    dialog.setAttribute("role", "dialog");
    // Clear of the sheet: it ends 8px short of the sheet's left edge, 8px in from the window's right.
    dialog.getBoundingClientRect = () => new DOMRect(100, 100, window.innerWidth - 8 - 360 - 8 - 100, 200);
    act(() => document.body.append(dialog));
    await settle();
    await settle();
    expect(strip()).not.toContain("runs under the panel");
    dialog.getBoundingClientRect = () => new DOMRect(window.innerWidth - 300, 100, 300, 200);
    act(() => dialog.remove());
    act(() => document.body.append(dialog));
    await settle();
    await settle();
    expect(strip()).toContain("A dialog runs under the panel");
    act(() => dialog.remove());
  });

  it("redraws the list as a menu mounts and unmounts", async () => {
    await mount();
    expect(panelText()).toContain("Button ×5");
    expect(panelText()).not.toContain("MenuItem");

    act(() => pageButton("Menu").click());
    await settle();
    // It has no Editable prop: its name says "inspect only" in words, as the row greys it.
    expect(panelText()).toContain("MenuItem inspect only ×1");
    // A component's name is never cut short: it may break only where its words meet, "Menu·Item".
    expect(componentTrigger("MenuItem").querySelectorAll("wbr")).toHaveLength(1);

    act(() => pageButton("Menu").click());
    await settle();
    expect(panelText()).not.toContain("MenuItem inspect only ×1");
  });

  it("selects from the list, and goes back to it", async () => {
    await mount();
    await select(BIA);
    expect(shadow().querySelector("[data-testid=instance-id]")?.getAttribute("data-id")).toBe(BIA);
    // What a library set: one collapsed line.
    // Inside Inspect only, which is folded too: hidden, so asked for as such.
    expect(screen().getByRole("button", { name: "1 set by the library", expanded: false, hidden: true })).toBeTruthy();
    await backToList();
    expect(shadow().querySelector("[data-testid=instance-id]")).toBeNull();
    expect(panelText()).toContain("On this page");
  });

  it("picks the right one of four repeated row Instances by clicking the page, without the page reacting", async () => {
    const clicked: string[] = [];
    await mount((member) => clicked.push(member));
    await clickInPanel(selectTool("Select one"));
    expect(armed()).toBe(true);

    act(() => {
      pageButton("caio").dispatchEvent(new MouseEvent("pointerdown", { bubbles: true, composed: true }));
      pageButton("caio").click();
    });
    await settle();
    expect(clicked).toEqual([]);
    expect(shadow().querySelector("[data-testid=instance-id]")?.getAttribute("data-id")).toBe("app/members.tsx › Members › Button[1]#caio");
    expect(armed()).toBe(false);

    // Picking is off again: the page's own clicks go through.
    act(() => pageButton("dani").click());
    expect(clicked).toEqual(["dani"]);
  });

  it("keeps its rows and reach for a scope move, and draws new ones for another selection, so only the first moves", async () => {
    await mount();
    await select(BIA);
    await clickInPanel(selectTool("Select multiple"));
    const meter = () => shadow().querySelector("[data-scope-meter]");
    const kept = { row: row("variant"), meter: meter() };
    await clickInPanel(scopeButton("page"));
    expect(row("variant")).toBe(kept.row);
    expect(meter()).toBe(kept.meter);

    // Picked on the page, with the Inspector standing: nothing of the last selection is reused.
    if (!armed()) await clickInPanel(selectTool("Select multiple"));
    act(() => {
      pageButton("caio").dispatchEvent(new MouseEvent("pointerdown", { bubbles: true, composed: true }));
      pageButton("caio").click();
    });
    await settle();
    expect(member("app/members.tsx › Members › Button[1]#caio").closest("li")?.querySelector("[data-picked]")).not.toBeNull();
    expect(row("variant")).not.toBe(kept.row);
    expect(meter()).not.toBe(kept.meter);
  });

  it("arms a select tool from a start tile: the mode is checked in both groups, armed is said by the status strip", async () => {
    await mount();
    expect(startTile("Select one").getAttribute("aria-checked")).toBe("true");
    expect(armed()).toBe(false);
    await clickInPanel(startTile("Select multiple"));
    expect(armed()).toBe(true);
    expect(startTile("Select multiple").getAttribute("aria-checked")).toBe("true");
    expect(selectTool("Select multiple").getAttribute("aria-checked")).toBe("true");
    // Nothing says armed on the button: `aria-pressed` is gone from both groups.
    for (const name of ["Start selecting", "Select"]) expect(screen().getByRole("radiogroup", { name }).querySelector("[aria-pressed]")).toBeNull();
    // The checked tool pressed again while armed stops picking.
    await clickInPanel(selectTool("Select multiple"));
    expect(armed()).toBe(false);
    expect(selectTool("Select multiple").getAttribute("aria-checked")).toBe("true");
  });

  it("lets Esc and Hide end picking, after which the page's clicks go through", async () => {
    const clicked: string[] = [];
    await mount((member) => clicked.push(member));
    const button = (text: string) => [...shadow().querySelectorAll("button")].find((b) => b.textContent === text) as HTMLButtonElement;
    await clickInPanel(selectTool("Select one"));
    act(() => window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" })));
    await settle();
    expect(armed()).toBe(false);
    act(() => pageButton("ana").click());
    expect(clicked).toEqual(["ana"]);

    await clickInPanel(selectTool("Select one"));
    await clickInPanel(button("Hide panel"));
    act(() => pageButton("bia").click());
    expect(clicked).toEqual(["ana", "bia"]);
    expect(shadow().querySelector("[data-sheet]")).toBeNull();
  });

  it("shows the Overrides-off banner and hides Reset all when the React self-check fails", async () => {
    await mount();
    act(() => {
      loupe.set(ANA, "variant", "default");
    });
    act(() => disableOverrides("React reported no fiber while an Adapter rendered."));
    await settle();
    expect(screen().getByTestId("overrides-off-notice").textContent).toContain("Everything is inspect-only");
    expect(panelButton("Reset all")).toBeUndefined();
  });

  it("Reset all drops every record, including one whose Instance isn't mounted", async () => {
    await mount();
    act(() => pageButton("Menu").click());
    await settle();
    const item = loupe.list("MenuItem")[0]?.id as string;
    act(() => {
      loupe.set(item, "children", "Sair");
      loupe.set(ANA, "variant", "default");
    });
    act(() => pageButton("Menu").click());
    await settle();
    expect(() => loupe.reset(item)).toThrow(/No mounted Instance/);
    expect(panelText()).toContain("2 changes");

    const before = loupe.records();
    await resetAll();
    expect(loupe.records()).toEqual([]);
    expect(shadow().querySelector("[data-footer-count]")?.textContent).toBe("No changes");
    // Nothing is left to reset: ↺ goes, rather than standing off.
    expect(panelButton("Reset all")).toBeUndefined();

    // The footer offers to put them back, and says what it dropped: the offer, made with the
    // count's change, is the one said.
    expect(shadow().querySelector("[data-footer-undo]")?.textContent).toBe("Reset 2 OverridesUndo");
    expect(await saidTimes("Reset 2 Overrides"), JSON.stringify(heard)).toBe(1);
    expect(heard.polite).not.toContain("No changes");
    // The changes made above may have been said already, as the test's timing goes: count from here.
    const twoChanges = () => heard.polite.filter((said) => said === "2 changes").length;
    const saidBefore = twoChanges();
    await clickInPanel(panelButton("Undo"));
    expect(loupe.records().map((record) => record.values)).toEqual(before.map((record) => record.values));
    expect(shadow().querySelector("[data-footer-undo]")).toBeNull();
    // The count says what Undo put back, in the words it shows, once.
    expect(shadow().querySelector("[data-footer-count]")?.textContent).toBe("2 changes");
    for (let i = 0; i < 40 && twoChanges() === saidBefore; i++) await settle();
    await settle();
    await settle();
    expect(twoChanges() - saidBefore, JSON.stringify(heard)).toBe(1);
    expect(tooltipWords(panelButton("Reset all"))).toBe("Reset all…");
  });

  it("lists a scope that only leaves an Instance out, drops it with the rest, and Undo puts it back", async () => {
    await mount();
    act(() => {
      loupe.exclude(ANA, "page");
      loupe.set(BIA, "variant", "outline");
    });
    await settle();
    const before = loupe.records();
    expect(before).toHaveLength(2);
    await clickInPanel(panelButton("Reset all"));
    const dialog = screen().getByRole("alertdialog");
    expect(dialog.textContent).toContain("2 changes go back to the app’s values.");
    expect([...dialog.querySelectorAll("[data-reset-text]")].map((text) => text.textContent)).toEqual([
      'variant "ghost" → "outline"',
      "Left out of All on page",
    ]);
    await clickInPanel(dialog.querySelector<HTMLElement>("[data-reset-confirm-reset]") as HTMLElement);
    expect(loupe.records()).toEqual([]);
    // The left-out scope sets no value, and still counts: the offer names both records.
    expect(shadow().querySelector("[data-footer-undo]")?.textContent).toBe("Reset 2 OverridesUndo");
    await clickInPanel(panelButton("Undo"));
    expect(loupe.records()).toEqual(before);
  });

  it("asks before Reset all drops anything: what goes, listed, and Cancel or Esc drop nothing", async () => {
    await mount();
    act(() => {
      loupe.set(ANA, "variant", "default");
      loupe.set(DIALOG, "open", true);
    });
    await settle();
    await select(BIA);
    const reset = panelButton("Reset all");
    expect(reset.getAttribute("aria-expanded")).toBe("false");
    act(() => reset.focus());
    await clickInPanel(reset);
    const dialog = screen().getByRole("alertdialog", { name: `Reset everything on ${location.pathname}?` });
    expect(reset.getAttribute("aria-expanded")).toBe("true");
    expect(dialog.textContent).toContain("1 change and 1 held-open state go back to the app’s values.");
    const rows = [...dialog.querySelectorAll("[data-reset-item]")];
    expect(rows.map((row) => row.getAttribute("data-reset-item"))).toEqual(["change", "held-open"]);
    expect(rows[1]?.textContent).toContain("open held at true");
    expect(shadow().activeElement?.textContent).toBe("Cancel");
    // The sheet's middle behind it is inert, which its CSS dims.
    expect(shadow().querySelector<HTMLElement>("[data-sheet-middle]")?.inert).toBe(true);
    // Cancel: nothing goes, focus back on ↺.
    await clickInPanel(screen().getByRole("button", { name: "Cancel" }));
    expect(screen().queryByRole("alertdialog")).toBeNull();
    expect(loupe.records()).toHaveLength(2);
    expect(shadow().activeElement).toBe(reset);
    // Esc: the same, and the selection under it stays. Focus goes back to ↺ even where the
    // click that opened it didn't focus it, as Safari's and Firefox's on macOS don't.
    const inspecting = viewHeading().textContent;
    act(() => viewHeading().focus());
    await clickInPanel(reset);
    const cancel = screen().getByRole("button", { name: "Cancel" });
    act(() => cancel.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, composed: true })));
    await settle();
    expect(screen().queryByRole("alertdialog")).toBeNull();
    expect(loupe.records()).toHaveLength(2);
    expect(viewHeading().textContent).toBe(inspecting);
    expect(shadow().activeElement).toBe(reset);
  });

  it("takes the confirm down when what it would drop goes some other way, and doesn't stand it again unasked", async () => {
    await mount();
    act(() => {
      loupe.set(ANA, "variant", "default");
    });
    await settle();
    await clickInPanel(panelButton("Reset all"));
    expect(screen().getByRole("alertdialog")).toBeTruthy();
    expect(shadow().activeElement?.textContent).toBe("Cancel");
    // The app's own `__loupe` drops the record while the confirm stands.
    act(() => loupe.reset(ANA));
    await settle();
    expect(screen().queryByRole("alertdialog")).toBeNull();
    // ↺ went with it: focus goes to the view's heading, not nowhere.
    expect(panelButton("Reset all")).toBeUndefined();
    expect(shadow().activeElement).toBe(viewHeading());
    // The next change brings ↺ back, and no confirm with it.
    act(() => {
      loupe.set(ANA, "variant", "outline");
    });
    await settle();
    expect(panelButton("Reset all").getAttribute("aria-expanded")).toBe("false");
    expect(screen().queryByRole("alertdialog")).toBeNull();
  });

  it("says a change made while the Undo offer is up, after Reset all has said its offer", async () => {
    await mount();
    act(() => {
      loupe.set(ANA, "variant", "default");
      loupe.set(BIA, "variant", "default");
    });
    await settle();
    await resetAll();
    expect(await saidTimes("Reset 2 Overrides")).toBe(1);
    // The offer is still up as the next change lands: the count says it.
    act(() => loupe.set(ANA, "variant", "outline"));
    expect(await saidTimes("1 change")).toBe(1);
    expect(heard.polite).not.toContain("No changes");
  });

  it("draws the footer's count in its parts as the one phrase it says, a State prop held open beside the changes", async () => {
    await mount();
    act(() => {
      loupe.set(DIALOG, "open", true);
    });
    await settle();
    const count = shadow().querySelector("[data-footer-count]");
    expect(count?.querySelector("[data-footer-held-open-words]")?.textContent).toBe("1 held open");
    expect(count?.textContent).toBe("No changes · 1 held open");
    expect(await saidTimes("No changes · 1 held open")).toBe(1);
  });

  it("outlines every Instance a change reaches, a few pixels out, numbered in the panel", async () => {
    await mount();
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({ top: 10, left: 20, width: 80, height: 24 } as DOMRect);
    act(() => {
      loupe.set(ANA, "variant", "outline");
    });
    await settle();
    const marks = [...shadow().querySelectorAll<HTMLElement>("[data-mark]")];
    expect(marks.map((mark) => mark.dataset.mark)).toEqual(["1"]);
    expect([marks[0]?.style.top, marks[0]?.style.left, marks[0]?.style.width, marks[0]?.style.height]).toEqual(["7px", "17px", "86px", "30px"]);
    // No number on the page: it is on the change's row.
    expect(marks[0]?.textContent).toBe("");
    expect(screen().getByRole("list", { name: "Changes" }).textContent).toContain("1variant");
  });

  it("rings the selected Instance on the page", async () => {
    await mount();
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({ top: 10, left: 20, width: 80, height: 24 } as DOMRect);
    await clickInPanel(instanceButtons()[0] as HTMLButtonElement);
    const ring = shadow().querySelector<HTMLElement>("[data-ring]");
    expect(ring?.style.top).toBe("7px");
    // Tagged with its component and the size of its box.
    expect([...(ring?.querySelectorAll("[data-tag-name], [data-tag-detail]") ?? [])].map((part) => part.textContent)).toEqual(["Button", "80 × 24"]);
  });

  it("outlines what a row names when the pointer comes straight from the page", async () => {
    await mount();
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({ top: 10, left: 20, width: 80, height: 24 } as DOMRect);
    // React skips an enter whose pointer left an element it renders: only `mouseover` sees it.
    const fromPage = async (element: Element) => {
      act(() => element.dispatchEvent(new MouseEvent("mouseover", { bubbles: true, composed: true, relatedTarget: pageButton("ana") })));
      await settle();
    };
    const leave = async (element: Element) => {
      act(() => element.dispatchEvent(new MouseEvent("mouseout", { bubbles: true, composed: true, relatedTarget: pageButton("ana") })));
      await settle();
    };
    const buttonRow = componentTrigger("Button");
    await fromPage(buttonRow as HTMLElement);
    expect(ringKinds()).toEqual(["hover", "hover", "hover", "hover", "hover"]);
    await leave(buttonRow as HTMLElement);
    expect(ringKinds()).toEqual([]);

    const instance = instanceButtons().find((button) => button.dataset.instance === BIA) as HTMLButtonElement;
    await fromPage(instance);
    expect(ringKinds()).toEqual(["hover"]);
    await leave(instance);

    // The selection card's Instances, and a page scope's call sites.
    await select(BIA);
    await clickInPanel(selectTool("Select multiple"));
    await escape();
    await fromPage(member(ANA).closest("li") as HTMLElement);
    expect(ringKinds()).toEqual(["ring", "hover"]);
    await leave(member(ANA).closest("li") as HTMLElement);
    await clickInPanel(scopeButton("page"));
    const menuSite = siteBox(MENU).closest("label") as HTMLElement;
    await fromPage(menuSite);
    expect(ringKinds()).toEqual(["ring", "hover"]);
  });

  it("adds its methods to __loupe as it mounts, and again after resetLoupe()", async () => {
    const methods = ["proposal", "proposalText"];
    const onLoupe = () => methods.filter((name) => typeof (debugOf() as unknown as Record<string, unknown>)[name] === "function");
    await mount();
    expect(onLoupe()).toEqual(methods);
    act(() => root.unmount());
    resetLoupe();
    expect(onLoupe()).toEqual([]);
    root = createRoot(container);
    await mount();
    expect(onLoupe()).toEqual(methods);
  });
});

describe("controls at This instance", () => {
  it("moves through a table of options with the arrow keys and chooses with Space, one Tab stop for the table (critique 2026-11-20)", async () => {
    // The keys themselves are ChipGroup's (chip-group.test.tsx); this is the row's wiring:
    // moving writes nothing (ADR 0003, manual activation), choosing writes the Override.
    const user = userEvent.setup({ document });
    await mount();
    await select(BIA);
    const group = within(row("variant")).getByRole("radiogroup");
    const radios = () => within(group).getAllByRole("radio");
    // One stop: the chosen option, the app's ghost.
    const ghost = within(group).getByRole("radio", { checked: true });
    expect(ghost.dataset.option).toBe('"ghost"');
    expect(radios().filter((radio) => radio.tabIndex === 0)).toEqual([ghost]);
    const next = radios()[(radios().indexOf(ghost) + 1) % radios().length] as HTMLElement;
    ghost.focus();
    await user.keyboard("{ArrowRight}");
    await settle();
    expect(shadow().activeElement).toBe(next);
    expect(loupe.props(BIA).overrides).toEqual({});
    await user.keyboard(" ");
    await settle();
    expect(next.getAttribute("aria-checked")).toBe("true");
    expect(loupe.props(BIA).overrides).toEqual({ variant: JSON.parse(next.dataset.option as string) });
  });

  it("overrides an option on one Instance and resets it", async () => {
    await mount();
    await select(BIA);
    await clickInPanel(pill("variant", '"default"'));
    expect(loupe.props(BIA).overrides).toEqual({ variant: "default" });
    expect(pageButton("bia").dataset.variant).toBe("default");
    // Only this Instance: the other rows keep the app's value.
    expect(pageButton("ana").dataset.variant).toBe("ghost");
    // The chosen chip shows the Override's value; the way back under the name says what the app's was.
    expect(row("variant").querySelector("[data-prop-back]")?.textContent).toBe('Reset to "ghost"');

    await clickInPanel(inRow("variant", 'Reset to "ghost"'));
    expect(loupe.props(BIA).overrides).toEqual({});
    expect(pageButton("bia").dataset.variant).toBe("ghost");
  });

  it("drops the change when its chip goes back to the app's own value, as Reset would", async () => {
    await mount();
    await select(BIA);
    await clickInPanel(pill("variant", '"default"'));
    expect(row("variant").querySelector("[data-prop-back]")?.textContent).toBe('Reset to "ghost"');
    expect(row("variant").querySelector("[data-badge]")).not.toBeNull();
    await clickInPanel(pill("variant", '"ghost"'));
    expect(loupe.records()).toEqual([]);
    // Nothing is left to say it changed: no way back, no change number.
    expect(row("variant").querySelector("[data-prop-reset]")).toBeNull();
    expect(row("variant").querySelector("[data-badge]")).toBeNull();
    expect(pill("variant", '"ghost"').getAttribute("aria-checked")).toBe("true");
  });

  it("edits label text in a field and resets the whole Instance", async () => {
    await mount();
    await select(BIA);
    const field = textField();
    expect(field.value).toBe("bia");
    await type(field, "Bianca");
    await clickInPanel(pill("variant", '"default"'));
    expect(loupe.props(BIA).overrides).toEqual({ children: "Bianca", variant: "default" });
    expect(container.textContent).toContain("Bianca");

    const resetInstance = panelButton("Reset this Instance");
    expect(resetInstance.disabled).toBe(false);
    await clickInPanel(resetInstance);
    expect(loupe.records()).toEqual([]);
    expect(pageButton("bia")).toBeTruthy();
    // With nothing left to reset, the button goes rather than sitting disabled (critique 2026-11-20).
    expect(panelButton("Reset this Instance")).toBeUndefined();

    // The footer offers to put both back (review 2026-11-20).
    expect(shadow().querySelector("[data-footer-undo]")?.textContent).toBe("Reset 2 OverridesUndo");
    await clickInPanel(panelButton("Undo"));
    expect(loupe.props(BIA).overrides).toEqual({ children: "Bianca", variant: "default" });
    expect(shadow().querySelector("[data-footer-undo]")).toBeNull();
  });

  it("keeps the undo offer until the Overrides change some other way", async () => {
    await mount();
    await select(BIA);
    await clickInPanel(pill("variant", '"default"'));
    await resetAll();
    expect(shadow().querySelector("[data-footer-undo]")?.textContent).toBe("Reset 1 OverrideUndo");
    // Redraws that change no Override leave it (it has no timer either: undo.test.ts).
    await settle();
    expect(shadow().querySelector("[data-footer-undo]")?.textContent).toBe("Reset 1 OverrideUndo");
    // A new change ends it: putting the old records back would undo this one too.
    await type(textField(), "Bianca");
    await settle();
    expect(shadow().querySelector("[data-footer-undo]")).toBeNull();
    expect(loupe.props(BIA).overrides).toEqual({ children: "Bianca" });
  });

  it("ends the undo offer when another Override changes, though the footer's counts read the same", async () => {
    await mount();
    act(() => {
      loupe.set(ANA, "variant", "default");
      loupe.set(BIA, "variant", "default");
    });
    await select(ANA);
    await clickInPanel(panelButton("Reset this Instance"));
    expect(shadow().querySelector("[data-footer-undo]")?.textContent).toBe("Reset 1 OverrideUndo");
    // Bia's Override takes another value: still one change, the same reset target, so
    // the footer's data is the last view's own (panel-view/share.ts). The offer ends
    // all the same: putting Ana's back now would no longer be undoing the last drop.
    act(() => loupe.set(BIA, "variant", "outline"));
    await settle();
    await settle();
    expect(shadow().querySelector("[data-footer-undo]")).toBeNull();
    expect(loupe.records().map((record) => record.target)).toEqual([{ scope: "instance", id: BIA }]);
  });

  it("offers Reset this Instance for a selected Instance that isn't mounted, through discard", async () => {
    await mount();
    act(() => pageButton("Menu").click());
    await settle();
    const item = loupe.list("MenuItem")[0]?.id as string;
    await select(item);
    act(() => {
      loupe.set(item, "children", "Sair");
    });
    act(() => pageButton("Menu").click());
    await settle();
    expect(panelText()).toContain("Not on the page now");
    await clickInPanel(panelButton("Reset this Instance"));
    expect(loupe.records()).toEqual([]);
    expect(loupe.lastSeen(item)).toBeNull();
  });

  it("resets a held State prop from its notice", async () => {
    await mount();
    await select(DIALOG);
    await clickInPanel(pill("open", "true"));
    expect(container.querySelector("[role=dialog]")).not.toBeNull();
    act(() => pageButton("Abrir").click());
    await settle();
    // The app tries to close it: the Override holds, and the row says so, with its Reset.
    act(() => pageButton("Fechar").click());
    await settle();
    const notice = row("open").querySelector("[data-testid=held]") as HTMLElement;
    // Its Reset is named by the prop it resets: "Reset open".
    expect(notice.textContent).toBe("Your Override holds this at true; the app tried to set false. Reset open");
    // The notice is for the eye; the announcer says it as the app pushes back, once (with the
    // footer's count when that changes in the same moment: one message).
    expect(await saidWithin("Your Override holds this at true; the app tried to set false.")).toBe(1);
    await clickInPanel(within(notice).getByRole("button", { name: "Reset open" }));
    expect(container.querySelector("[role=dialog]")).toBeNull();
    expect(row("open").querySelector("[data-testid=held]")).toBeNull();
  });
});

describe("group and page scopes", () => {
  beforeEach(() => {
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({ top: 10, left: 20, width: 80, height: 24 } as DOMRect);
  });

  it("switches to a group with Select multiple, rings and changes all four, and keeps the tool for the next selection", async () => {
    await mount();
    await select(BIA);
    expect(ringKinds()).toEqual(["ring"]);
    await clickInPanel(selectTool("Select multiple"));
    expect(selectTool("Select multiple").getAttribute("aria-checked")).toBe("true");
    // The selected one solid, the others from its call site dashed.
    expect(ringKinds()).toEqual(["member", "ring", "member", "member"]);

    await clickInPanel(pill("variant", '"default"'));
    expect(variants()).toEqual(["default", "default", "default", "default"]);
    expect(loupe.records().map((record) => record.target)).toEqual([{ scope: "group", anchor: members("Button", 1) }]);
    expect(loupe.props(MENU).overrides).toEqual({});

    // Hovering one row of the Instances list outlines that one as pointed at, beside the selected one; the others step aside.
    await hover(member(ANA).closest("li") as HTMLElement);
    expect(ringKinds()).toEqual(["ring", "hover"]);

    // The select tool is kept: the next selection opens at its call site too.
    await backToList();
    await select(ANA);
    expect(selectTool("Select multiple").getAttribute("aria-checked")).toBe("true");
    expect(member(BIA).getAttribute("aria-checked")).toBe("true");
  });

  it("says the selection's scope as it moves, with how far it reaches, and the reach as a box changes it", async () => {
    await mount();
    await select(BIA);
    // A new selection says nothing of its scope: focus goes to its heading.
    await settle();
    expect(heard.polite.filter((said) => said.includes("Scope:"))).toEqual([]);

    // Select multiple with an Instance in hand moves its scope to its call site: the radio reads only its own state.
    await clickInPanel(selectTool("Select multiple"));
    // Said with the strip, which the tool's arming changed in the same commit: one message.
    expect(await saidWithin(`Scope: ${GROUP}. Reaches 4 of 4.`)).toBe(1);
    // A box left out reads "not checked" itself; what it does to the scope is said.
    await clickInPanel(member(BIA));
    expect(await saidTimes("Reaches 3 of 4")).toBe(1);
    await clickInPanel(member(BIA));
    expect(await saidTimes("Reaches 4 of 4")).toBe(1);

    // The next selection opens at its call site too: its heading names the Instance alone, so the scope is said.
    await backToList();
    await select(ANA);
    expect(await saidWithin(`Scope: ${GROUP}. Reaches 4 of 4.`)).toBe(2);

    await clickInPanel(selectTool("Select one"));
    expect(await saidWithin("Scope: This instance.")).toBe(1);
    // A new selection at This instance says nothing of its scope.
    await backToList();
    await select(BIA);
    expect(await saidWithin("Scope: This instance.")).toBe(1);
  });

  it("holds a State prop open at a wider scope with a toggle of one name, its state in aria-pressed", async () => {
    await mount();
    await select(DIALOG);
    await clickInPanel(selectTool("Select multiple"));
    await escape();
    const hold = screen().getByRole("button", { name: "Hold open", pressed: false });
    await clickInPanel(hold);
    expect(loupe.props(DIALOG).overrides).toEqual({ open: true });
    // The same button, the same name: only its pressed state says it holds.
    expect(screen().getByRole("button", { name: "Hold open", pressed: true })).toBe(hold);
    expect(hold.textContent).toBe("Hold open");
    await clickInPanel(hold);
    expect(loupe.props(DIALOG).overrides).toEqual({});
    expect(screen().getByRole("button", { name: "Hold open", pressed: false })).toBe(hold);
  });

  it("names each Reset by the prop it resets, and each Discard by the record it drops", async () => {
    await mount();
    await select(ANA);
    await clickInPanel(pill("variant", '"default"'));
    await type(textField(), "Ana");
    // Each says what it goes back to, and is named apart by its prop after that.
    expect(screen().getByRole("button", { name: 'Reset to "ghost" for variant' }).textContent).toBe('Reset to "ghost"');
    expect(screen().getByRole("button", { name: 'Reset to "ana" for children' }).textContent).toBe('Reset to "ana"');
    await clickInPanel(screen().getByRole("button", { name: 'Reset to "ghost" for variant' }));
    expect(loupe.props(ANA).overrides).toEqual({ children: "Ana" });
  });

  it("leaves one Instance out with its box, rings it dotted, and resetting the group keeps an Instance Override", async () => {
    await mount();
    await select(BIA);
    await clickInPanel(selectTool("Select multiple"));
    await clickInPanel(pill("variant", '"default"'));
    await clickInPanel(member(BIA));
    expect(member(BIA).getAttribute("aria-checked")).toBe("false");
    expect(variants()).toEqual(["default", "ghost", "default", "default"]);
    expect(ringKinds().filter((kind) => kind === "out")).toHaveLength(1);
    // Hovering its row, the selected one's, rings it as the selection.
    await hover(member(BIA).closest("li") as HTMLElement);
    expect(ringKinds()).toEqual(["ring"]);

    // Ana gets her own value on top of the group's, with Select one.
    await backToList();
    await select(ANA);
    await clickInPanel(selectTool("Select one"));
    await clickInPanel(pill("variant", '"ghost"'));
    // Its way back is to the group's value, not the app's: it says so.
    expect(inRow("variant", "Reset to group value").getAttribute("aria-label")).toBe("Reset to group value for variant");

    await clickInPanel(selectTool("Select multiple"));
    // The row at the card's foot says what it drops: the call site's one prop, on the three it reaches (Bia is left out).
    expect(scopeReset().textContent).toBe("Reset this scope 1 change · 3 Instances");
    await clickInPanel(scopeReset());
    expect(loupe.records().map((record) => record.target)).toEqual([{ scope: "instance", id: ANA }]);
    expect(variants()).toEqual(["ghost", "ghost", "ghost", "ghost"]);
    expect(loupe.props(ANA).overrides).toEqual({ variant: "ghost" });
    expect(shadow().querySelector("[data-footer-undo]")?.textContent).toBe("Reset 1 OverrideUndo");
  });

  it("selects the Instances a narrower scope keeps, from the row's note", async () => {
    await mount();
    act(() => {
      loupe.set(ANA, "children", "Ana");
    });
    await select(BIA);
    await clickInPanel(selectTool("Select multiple"));
    act(() => {
      loupe.set(BIA, "children", "Membro", "group");
    });
    await settle();
    await clickInPanel(within(row("children")).getByRole("button", { name: /keeps its own value$/ }));
    expect(shadow().querySelector("[data-testid=instance-id]")?.getAttribute("data-id")).toBe(ANA);
    expect(selectTool("Select one").getAttribute("aria-checked")).toBe("true");
  });

  it("keeps Select multiple when a scoped Instance comes back after unmounting", async () => {
    await mount();
    act(() => pageButton("Menu").click());
    await settle();
    const item = loupe.list("MenuItem")[0]?.id as string;
    await select(item);
    await clickInPanel(selectTool("Select multiple"));
    expect(selectTool("Select multiple").getAttribute("aria-checked")).toBe("true");
    await escape();
    act(() => pageButton("Menu").click());
    await settle();
    act(() => pageButton("Menu").click());
    await settle();
    expect(selectTool("Select multiple").getAttribute("aria-checked")).toBe("true");
    expect(shadow().querySelector("[data-testid=members]")).not.toBeNull();
  });

  it("widens Select multiple to the page, and leaves a whole call site out of it in one click", async () => {
    await mount();
    await select(BIA);
    await clickInPanel(selectTool("Select multiple"));
    // The scope's meter takes the component's hue, as the header's capsule does.
    const hue = shadow().querySelector("[data-header-capsule]")?.getAttribute("data-hue");
    expect(hue).toMatch(/^\d$/);
    expect(shadow().querySelector("[data-scope-meter]")?.getAttribute("data-hue")).toBe(hue);
    await clickInPanel(scopeButton("page"));
    expect(ringKinds()).toHaveLength(5);
    expect(siteBox(MENU).getAttribute("aria-checked")).toBe("true");
    // One of a call site pressed out: its chip says so, its site's box is mixed, and ticks it all back in.
    const buttons = members("Button", 1);
    expect(member(BIA)).toBeNull();
    await clickInPanel(chip(BIA));
    expect(chip(BIA).getAttribute("aria-pressed")).toBe("false");
    expect(siteBox(buttons).getAttribute("aria-checked")).toBe("mixed");
    await clickInPanel(siteBox(buttons));
    expect(siteBox(buttons).getAttribute("aria-checked")).toBe("true");
    await clickInPanel(siteBox(MENU));
    expect(siteBox(MENU).getAttribute("aria-checked")).toBe("false");
    expect(loupe.records()[0]?.excluded).toEqual([MENU]);
    await clickInPanel(pill("variant", '"default"'));
    expect(loupe.props(MENU).overrides).toEqual({});
    expect(variants()).toEqual(["default", "default", "default", "default"]);
  });
});

describe("hovering the page while a select tool is armed", () => {
  beforeEach(() => {
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({ top: 10, left: 20, width: 80, height: 24 } as DOMRect);
  });

  /** Moves the pointer onto an element, of the page or of the panel. */
  const pointTo = async (element: Element) => {
    act(() => element.dispatchEvent(new MouseEvent("pointermove", { bubbles: true, composed: true })));
    await settle();
  };
  const tag = () => shadow().querySelector<HTMLElement>("[data-pick-tag]");
  const sizePill = () => shadow().querySelector<HTMLElement>("[data-pick-size]");
  /** The pick tag's words as it draws them: the component's name, then what goes with it. */
  const tagParts = () => [...(tag()?.querySelectorAll("[data-tag-name], [data-tag-detail]") ?? [])].map((part) => part.textContent);
  const CAIO = "app/members.tsx › Members › Button[1]#caio";

  it("outlines, tags and measures the Instance under the pointer, beside the selected one, until the pointer leaves the page", async () => {
    await mount();
    await select(BIA);
    expect(ringKinds()).toEqual(["ring"]);
    await clickInPanel(selectTool("Select one"));

    await pointTo(pageButton("caio"));
    expect(ringKinds()).toEqual(["ring", "pick"]);
    expect(tag()?.textContent).toBe("Button");
    expect(tag()?.dataset.pickTag).toBe(CAIO);
    expect(sizePill()?.textContent).toBe("80 × 24");
    // The pointer's line is on the box itself, the selection's stands off it, without its size tag meanwhile.
    expect([...shadow().querySelectorAll<HTMLElement>("[data-ring]")].map((ring) => ring.style.top)).toEqual(["7px", "10px"]);
    expect(shadow().querySelector("[data-ring-label]")).toBeNull();
    // Marks on the page are for the eye: the panel and its status strip say what they show.
    expect(tag()?.getAttribute("aria-hidden")).toBe("true");
    expect([...shadow().querySelectorAll("[data-ring]")].map((ring) => ring.getAttribute("aria-hidden"))).toEqual(["true", "true"]);

    // On the selected one, its own outline is the one tagged.
    await pointTo(pageButton("bia"));
    expect(ringKinds()).toEqual(["ring"]);
    expect(tag()?.dataset.pickTag).toBe(BIA);

    // Onto another one, then onto the panel: nothing on the page is hovered there.
    await pointTo(pageButton("Menu"));
    expect(tag()?.dataset.pickTag).toBe(MENU);
    await pointTo(selectTool("Select one"));
    expect(ringKinds()).toEqual(["ring"]);
    expect(tag()).toBeNull();
    expect(sizePill()).toBeNull();
    expect(shadow().querySelector("[data-ring-label]")).not.toBeNull();

    // Out of the window, and Esc: the selection's outline is back, untagged.
    await pointTo(pageButton("dani"));
    act(() => window.dispatchEvent(new MouseEvent("pointerout", { relatedTarget: null })));
    await settle();
    expect(tag()).toBeNull();
    await pointTo(pageButton("dani"));
    await escape();
    expect(ringKinds()).toEqual(["ring"]);
    expect(tag()).toBeNull();
  });

  it("in Select multiple, outlines every Instance a click would select and counts them on the tag", async () => {
    await mount();
    await clickInPanel(selectTool("Select multiple"));

    await pointTo(pageButton("caio"));
    expect(ringKinds()).toEqual(["pick", "pick", "pick", "pick"]);
    expect(tagParts()).toEqual(["Button", "4 from this call site"]);
    expect(tag()?.dataset.pickTag).toBe(CAIO);

    // Along the same call site, the outlines stay and the tag moves.
    await pointTo(pageButton("ana"));
    expect(ringKinds()).toEqual(["pick", "pick", "pick", "pick"]);
    expect(tag()?.dataset.pickTag).toBe(ANA);

    // The Menu's call site has one.
    await pointTo(pageButton("Menu"));
    expect(ringKinds()).toEqual(["pick"]);
    expect(tagParts()).toEqual(["Button", "1 from this call site"]);

    // The click selects what was outlined.
    act(() => pageButton("caio").click());
    await settle();
    expect(selectTool("Select multiple").getAttribute("aria-checked")).toBe("true");
    expect(ringKinds()).toEqual(["member", "member", "ring", "member"]);
    expect(tag()).toBeNull();
  });

  it("dots an Instance left out of the call site's group, as the click will", async () => {
    await mount();
    await select(BIA);
    await clickInPanel(selectTool("Select multiple"));
    await clickInPanel(pill("variant", '"default"'));
    await clickInPanel(member(BIA));
    await backToList();
    // Re-scoping armed Select multiple, and it stays armed.
    expect(armed()).toBe(true);

    await pointTo(pageButton("ana"));
    expect(ringKinds()).toEqual(["pick", "out", "pick", "pick"]);
    expect(tagParts()).toEqual(["Button", "4 from this call site"]);
  });

  it("says Inspect only of an Instance no Override can reach, and previews it alone in Select multiple", async () => {
    await mount();
    act(() => disableOverrides("React reported no fiber while an Adapter rendered."));
    await settle();
    await clickInPanel(selectTool("Select multiple"));

    await pointTo(pageButton("caio"));
    expect(ringKinds()).toEqual(["pick"]);
    expect(tagParts()).toEqual(["Button", "Inspect only"]);
  });
});

describe("leaving a selection, and hiding the marks", () => {
  beforeEach(() => {
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({ top: 10, left: 20, width: 80, height: 24 } as DOMRect);
  });

  const selectedId = () => shadow().querySelector("[data-testid=instance-id]")?.getAttribute("data-id") ?? null;
  /** A click with the pointer: a keyboard's or a script's has no `detail`. */
  const press = async (element: Element) => {
    act(() => element.dispatchEvent(new MouseEvent("click", { bubbles: true, composed: true, detail: 1 })));
    await settle();
  };
  const keyEscape = async (target: EventTarget) => {
    act(() => target.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, composed: true })));
    await settle();
  };
  const hideMarks = () => shadow().querySelector<HTMLButtonElement>("button[data-marks]") as HTMLButtonElement;
  const changeOutlines = () => shadow().querySelectorAll("[data-mark]").length;
  const status = () => shadow().querySelector("[data-strip]")?.textContent ?? "";

  it("goes back to the list on Esc, and the app still gets the key", async () => {
    await mount();
    const keys: string[] = [];
    const listen = (event: KeyboardEvent) => keys.push(event.key);
    document.addEventListener("keydown", listen);
    await select(BIA);
    await keyEscape(document.body);
    document.removeEventListener("keydown", listen);
    expect(selectedId()).toBeNull();
    expect(panelText()).toContain("On this page");
    expect(ringKinds()).toEqual([]);
    expect(keys).toEqual(["Escape"]);
  });

  it("leaves Esc to a select tool first, to the app's open dialog, and to a text field", async () => {
    await mount();
    await select(ANA);
    // Armed, Esc stops picking and keeps the selection; the next Esc deselects.
    await clickInPanel(selectTool("Select one"));
    await escape();
    expect(armed()).toBe(false);
    expect(selectedId()).toBe(ANA);

    // The app's dialog closes on its own Esc.
    act(() => pageButton("Abrir").click());
    await settle();
    await escape();
    expect(selectedId()).toBe(ANA);
    act(() => pageButton("Fechar").click());
    await settle();

    await keyEscape(textField());
    expect(selectedId()).toBe(ANA);

    // Copy Proposal's popover closes on its own Esc, wherever its focus is.
    await clickInPanel(pill("variant", '"default"'));
    await clickInPanel(shadow().querySelector("[data-copy-details]") as HTMLButtonElement);
    const copyButton = [...shadow().querySelectorAll<HTMLButtonElement>("[data-popover] button")].at(-1) as HTMLButtonElement;
    act(() => copyButton.focus());
    await keyEscape(copyButton);
    expect(shadow().querySelector("[data-popover]")).toBeNull();
    expect(selectedId()).toBe(ANA);

    await escape();
    expect(selectedId()).toBeNull();
  });

  it("closes a tool's tooltip on Esc before it goes back to the list", async () => {
    await mount();
    await select(ANA);
    // Focus from the keyboard opens Back's tooltip; Esc closes it alone, and the next Esc deselects.
    const back = shadow().querySelector("[data-header-back]") as HTMLButtonElement;
    await userEvent.setup().keyboard("{Tab}");
    act(() => back.focus());
    await settle();
    const openTooltip = () => shadow().querySelector('[role="tooltip"][data-open]');
    expect(openTooltip()?.textContent).toBe(tooltipWords(back));
    await keyEscape(back);
    expect(openTooltip()).toBeNull();
    expect(selectedId()).toBe(ANA);
    await keyEscape(back);
    expect(selectedId()).toBeNull();
  });

  it("goes back to the list on a click on the page outside the selection, which still reaches the app", async () => {
    const clicked: string[] = [];
    await mount((member) => clicked.push(member));
    await select(BIA);
    await press(pageButton("ana"));
    expect(clicked).toEqual(["ana"]);
    expect(selectedId()).toBeNull();
  });

  it("keeps the selection on a click on a selected Instance, in the panel, or from the keyboard", async () => {
    const clicked: string[] = [];
    await mount((member) => clicked.push(member));
    await select(BIA);
    await press(pageButton("bia"));
    await press(shadow().querySelector("[data-sheet]") as HTMLElement);
    act(() => pageButton("ana").click());
    await settle();
    expect(clicked).toEqual(["bia", "ana"]);
    expect(selectedId()).toBe(BIA);

    // With Select multiple, every Instance from the call site is selected; another one isn't.
    await clickInPanel(selectTool("Select multiple"));
    await escape();
    await press(pageButton("dani"));
    expect(selectedId()).toBe(BIA);
    await press(pageButton("Menu"));
    expect(selectedId()).toBeNull();
    expect(clicked).toEqual(["bia", "ana", "dani"]);
  });

  it("hides the selection's outlines and the changes', keeping the selection, the preview and a hovered row", async () => {
    await mount();
    act(() => {
      loupe.set(MENU, "variant", "default");
    });
    await select(BIA);
    await clickInPanel(selectTool("Select multiple"));
    await escape();
    expect(ringKinds()).toEqual(["member", "ring", "member", "member"]);
    expect(changeOutlines()).toBe(1);

    await clickInPanel(hideMarks());
    expect(hideMarks().getAttribute("aria-pressed")).toBe("true");
    expect(ringKinds()).toEqual([]);
    expect(changeOutlines()).toBe(0);
    expect(selectedId()).toBe(BIA);
    expect(shadow().querySelector("[data-strip-text]")?.textContent).toBe("Outlines are hidden on the page");
    expect(shadow().querySelector("[data-strip-detail]")?.textContent).toBe("The selection stays.");
    // The toggle reads its own "pressed": the strip it brings isn't said a second time.
    expect(await saidWithin("Outlines are hidden on the page")).toBe(0);

    // What follows the pointer still shows: a hovered row of the Instances list, and a pick's preview.
    await hover(member(ANA).closest("li") as HTMLElement);
    expect(ringKinds()).toEqual(["hover"]);
    act(() => member(ANA).closest("li")?.dispatchEvent(new MouseEvent("mouseout", { bubbles: true, composed: true })));
    await settle();
    expect(ringKinds()).toEqual([]);
    await clickInPanel(selectTool("Select one"));
    act(() => pageButton("caio").dispatchEvent(new MouseEvent("pointermove", { bubbles: true, composed: true })));
    await settle();
    expect(ringKinds()).toEqual(["pick"]);
    await escape();
    // Back from a pick, which Hide marks didn't end, the strip's words are news: said once, its second line too.
    expect(await saidTimes("Outlines are hidden on the page. The selection stays.")).toBe(1);

    // Select one re-scoped the selection to BIA alone.
    await clickInPanel(hideMarks());
    expect(hideMarks().getAttribute("aria-pressed")).toBe("false");
    expect(ringKinds()).toEqual(["ring"]);
    expect(changeOutlines()).toBe(1);
    expect(status()).toBe("");
  });
});

describe("a change landing on the page", () => {
  beforeEach(() => {
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({ top: 10, left: 20, width: 80, height: 24 } as DOMRect);
    LINGER.ms = 120;
  });
  afterEach(() => {
    LINGER.ms = 2000;
  });

  /** Longer than the shortened linger. */
  const linger = async () => {
    for (let i = 0; i < 4; i++) await settle();
  };
  const quiet = () => [...shadow().querySelectorAll<HTMLElement>("[data-ring], [data-mark]")].map((outline) => outline.hasAttribute("data-quiet"));
  const changeRow = () => within(screen().getByRole("list", { name: "Changes" })).getAllByRole("button")[0] as HTMLButtonElement;
  const leave = async (element: Element) => {
    act(() => element.dispatchEvent(new MouseEvent("mouseout", { bubbles: true, composed: true })));
    await settle();
  };

  it("outlines what a change reaches as it lands, then fades the outlines, the selection's too", async () => {
    await mount();
    await select(BIA);
    await clickInPanel(selectTool("Select multiple"));
    await escape();
    // Nothing has changed yet: the selection stays outlined.
    await linger();
    expect(quiet()).toEqual([false, false, false, false]);

    await clickInPanel(pill("variant", '"default"'));
    expect(quiet()).toEqual([false, false, false, false]);
    await linger();
    expect(ringKinds()).toEqual(["member", "ring", "member", "member"]);
    expect(quiet()).toEqual([true, true, true, true]);

    // Another value lands again, under the same number (one no pill offers: the other pill, ghost, is the app's own, and drops the change).
    act(() => loupe.set(BIA, "variant", "outline", "group"));
    await settle();
    expect(quiet()).toEqual([false, false, false, false]);
    await linger();
    expect(quiet()).toEqual([true, true, true, true]);
  });

  it("with nothing selected, outlines a change's Instances while its row is pointed at, and on selecting one", async () => {
    await mount();
    await select(BIA);
    await clickInPanel(selectTool("Select multiple"));
    await escape();
    await clickInPanel(pill("variant", '"default"'));
    await backToList();
    await linger();
    expect(shadow().querySelectorAll("[data-mark]").length).toBe(4);
    expect(quiet()).toEqual([true, true, true, true]);

    // Outlined as what the pointer is on, its change's outline stepping aside; and pointed at straight from the app's page.
    act(() => changeRow().dispatchEvent(new MouseEvent("mouseover", { bubbles: true, composed: true, relatedTarget: pageButton("ana") })));
    await settle();
    expect(quiet()).toEqual([false, false, false, false]);
    expect(ringKinds()).toEqual(["hover", "hover", "hover", "hover"]);
    await leave(changeRow());
    expect(quiet()).toEqual([true, true, true, true]);

    // Focus on the row outlines the same, so a keyboard sees what the change reaches (review 2026-11-20).
    act(() => changeRow().focus());
    await settle();
    expect(quiet()).toEqual([false, false, false, false]);
    act(() => changeRow().blur());
    await settle();
    expect(quiet()).toEqual([true, true, true, true]);

    // Selecting one it reaches shows the selection a moment, then it steps back.
    await select(ANA);
    expect(quiet()).toEqual([false, false, false, false]);
    await linger();
    expect(quiet()).toEqual([true, true, true, true]);
  });
});

describe("sizePlace", () => {
  const page = { width: 1000, height: 800 };
  const size = { width: 50, height: 20 };
  const chipOver = (ring: { top: number; left: number }) => ({ top: ring.top - 24, left: ring.left, width: 60, height: 20 });

  it("goes centred under the ring, and on the page", () => {
    const ring = { top: 100, left: 40, width: 200, height: 30 };
    expect(sizePlace(ring, size, page, chipOver(ring))).toEqual({ top: 134, left: 115 });
    const edge = { top: 100, left: 0, width: 20, height: 30 };
    expect(sizePlace(edge, size, page, chipOver(edge)).left).toBe(6);
  });

  it("goes over the ring at the page's foot, beside the chip where they would meet", () => {
    const wide = { top: 760, left: 40, width: 400, height: 30 };
    expect(sizePlace(wide, size, page, chipOver(wide))).toEqual({ top: 736, left: 215 });
    const narrow = { top: 760, left: 40, width: 40, height: 30 };
    expect(sizePlace(narrow, size, page, chipOver(narrow))).toEqual({ top: 736, left: 104 });
    // At the page's right edge there is no room past the chip's right: its left side, then.
    const corner = { top: 760, left: 940, width: 40, height: 30 };
    expect(sizePlace(corner, size, page, { top: 736, left: 934, width: 60, height: 20 })).toEqual({ top: 736, left: 880 });
  });

  it("keeps clear of a chip that is under the ring itself, and goes inside a ring taller than the page", () => {
    const top = { top: 4, left: 40, width: 40, height: 30 };
    expect(sizePlace(top, size, page, { top: 38, left: 40, width: 60, height: 20 })).toEqual({ top: 38, left: 104 });
    expect(sizePlace({ top: -50, left: 0, width: 1000, height: 900 }, size, page, { top: 6, left: 6, width: 60, height: 20 })).toEqual({ top: 774, left: 475 });
  });
});

describe("tagPlace", () => {
  const page = { width: 1000, height: 700 };
  const size = { width: 120, height: 21 };

  it("sits on the ring's top left", () => {
    expect(tagPlace({ top: 100, left: 40, width: 200, height: 30 }, size, page)).toEqual({ top: 75, left: 40 });
  });

  it("goes below the ring when there is no room above", () => {
    expect(tagPlace({ top: 10, left: 40, width: 200, height: 30 }, size, page)).toEqual({ top: 44, left: 40 });
  });

  it("goes inside the ring's top when it fills the page", () => {
    expect(tagPlace({ top: -50, left: 0, width: 1000, height: 900 }, size, page)).toEqual({ top: 6, left: 6 });
  });

  it("slides back onto the page at either side", () => {
    expect(tagPlace({ top: 100, left: 950, width: 40, height: 30 }, size, page).left).toBe(874);
    expect(tagPlace({ top: 100, left: -30, width: 40, height: 30 }, size, page).left).toBe(6);
  });
});

describe("the Text row", () => {
  it("is a single-line field that grows, applies live, and may be left empty", async () => {
    await mount();
    await select(BIA);
    // The name as written in code; its label, Text, in the tooltip.
    const name = row("children").querySelector("[data-row-name]");
    expect(name?.textContent).toBe("children");
    expect(name?.getAttribute("title")).toBe("Text");
    const field = textField();
    // It grows to its text: the height follows the content.
    Object.defineProperty(field, "scrollHeight", { configurable: true, get: () => 42 });
    await type(field, "Bianca Souza");
    expect(loupe.props(BIA).overrides).toEqual({ children: "Bianca Souza" });
    // The same field: the first keystroke makes an Override, and typing must not lose focus to a remount.
    expect(textField()).toBe(field);
    expect(pageButton("Bianca Souza")).toBeTruthy();
    expect(textField().style.height).toBe("42px");

    // Enter inserts no line break, and a pasted one becomes a space.
    const enter = new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true });
    act(() => textField().dispatchEvent(enter));
    expect(enter.defaultPrevented).toBe(true);
    await type(textField(), "Bianca\nSouza");
    expect(loupe.props(BIA).overrides).toEqual({ children: "Bianca Souza" });
    // The field shows what was written, still focused: no second line waits for a blur.
    expect(textField().value).toBe("Bianca Souza");

    await type(textField(), "");
    expect(loupe.props(BIA).overrides).toEqual({ children: "" });
    expect(row("children").querySelector("[data-testid=empty]")?.textContent).toBe("empty");

    await clickInPanel(inRow("children", 'Reset to "bia"'));
    expect(loupe.props(BIA).overrides).toEqual({});
    expect(textField().value).toBe("bia");
    expect(row("children").querySelector("[data-testid=empty]")).toBeNull();
  });

  it("is changed for a whole call site, and reset", async () => {
    await mount();
    await select(BIA);
    await clickInPanel(selectTool("Select multiple"));
    const field = textField();
    await type(field, "Membro");
    expect(textField()).toBe(field);
    expect(loupe.records().map((record) => [record.target, record.values])).toEqual([
      [{ scope: "group", anchor: members("Button", 1) }, { children: "Membro" }],
    ]);
    expect([...container.querySelectorAll("li button")].map((button) => button.textContent)).toEqual(["Membro", "Membro", "Membro", "Membro"]);
    // The members' own labels differ: Reset gives each its own back.
    await clickInPanel(inRow("children", "Reset to the app\u2019s values"));
    expect(loupe.records()).toEqual([]);
    expect(pageButton("ana")).toBeTruthy();
  });
});

describe("held for review", () => {
  /** An Override on the dialog's confirm Button, then held: its call site's code changed. Returns the card. */
  async function holdConfirm(): Promise<HTMLElement> {
    await mount();
    act(() => pageButton("Abrir").click());
    await settle();
    act(() => {
      loupe.set(CONFIRM, "variant", "default");
    });
    act(() => pageButton("Fechar").click());
    await settle();
    // A same-component call was added above it: the call site now has four uses, which
    // its next render finds.
    await mount(() => {}, { confirmTotal: 4 });
    act(() => pageButton("Abrir").click());
    await settle();
    return reviewCard();
  }
  const reviewCard = () => screen().getByRole("heading", { level: 2, name: "Held for review" }).closest("[data-card]") as HTMLElement;
  const kept = () => loupe.records().map(({ target, values, suspended }) => ({ target, values, suspended: suspended !== null }));

  it("stands Copy Proposal's details over the undo bar while one stands, over the footer otherwise; a press on Undo closes them", async () => {
    // jsdom lays nothing out: the footer and its bar slot, told apart by their widths.
    const widths = new Map<string, number>([
      ["[data-footer]", 332],
      ["[data-footer-slot]", 316],
    ]);
    const offsetWidth = vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockImplementation(function (this: HTMLElement) {
      for (const [selector, width] of widths) if (this.matches(selector)) return width;
      return 0;
    });
    try {
      const chevron = () => shadow().querySelector<HTMLButtonElement>("[data-copy-details]") as HTMLButtonElement;
      const details = () => shadow().querySelector<HTMLElement>('[role="dialog"][data-popover]');
      const over = () => details()?.style.getPropertyValue("--popover-anchor-width");
      // Kept, the record applies again (something to copy) and Undo stands in the bar slot.
      const review = await holdConfirm();
      await clickInPanel(within(review).getByRole("button", { name: `Keep ${CONFIRM}` }));
      expect(shadow().querySelector("[data-footer-undo]")).not.toBeNull();
      await clickInPanel(chevron());
      expect(over()).toBe("316px");
      // Undo is outside the details: its press closes them, and its click takes the offer.
      const undo = panelButton("Undo");
      act(() => undo.dispatchEvent(new MouseEvent("pointerdown", { bubbles: true, composed: true })));
      expect(details()).toBeNull();
      await clickInPanel(undo);
      expect(shadow().querySelector("[data-footer-undo]")).toBeNull();
      // With no undo bar, they stand over the whole footer.
      act(() => loupe.set(ANA, "variant", "default"));
      await settle();
      await clickInPanel(chevron());
      expect(over()).toBe("332px");
    } finally {
      offsetWidth.mockRestore();
    }
  });

  it("Keep applies a record held for changed code again, and offers to put it back in review", async () => {
    const review = await holdConfirm();
    const held = loupe.records();
    expect(loupe.props(CONFIRM).sources.variant).toBe("app");
    // Named by the record it keeps in full, its call site's path included, after the word it shows.
    const keep = within(review).getByRole("button", { name: `Keep ${CONFIRM}` });
    expect(keep.textContent).toBe("Keep");
    act(() => keep.focus());
    await clickInPanel(keep);
    expect(kept()).toEqual(held.map(({ target, values }) => ({ target, values, suspended: false })));
    expect(loupe.props(CONFIRM).sources.variant).toBe("instance");
    // The card went with its record: the keyboard is on the view's heading, and the offer is
    // what is said, not the count it moved.
    expect(screen().queryByRole("heading", { level: 2, name: "Held for review" })).toBeNull();
    expect(shadow().activeElement).toBe(viewHeading());
    expect(shadow().querySelector("[data-footer-undo]")?.textContent).toBe("Kept 1 held OverrideUndo");
    expect(await saidTimes("Kept 1 held Override"), JSON.stringify(heard)).toBe(1);

    // Undo puts it back in review, applying to nothing.
    await clickInPanel(panelButton("Undo"));
    expect(kept()).toEqual(held.map(({ target, values }) => ({ target, values, suspended: true })));
    expect(loupe.props(CONFIRM).sources.variant).toBe("app");
    expect(within(reviewCard()).getByRole("button", { name: `Keep ${CONFIRM}` })).toBeTruthy();
  });

  /** What the card offers a record whose id came to match two Instances. */
  const expectDiscardOnly = () => {
    expect(loupe.records()[0]?.suspended).toEqual({ reason: "ambiguous", ids: [CONFIRM] });
    expect(within(reviewCard()).queryByRole("button", { name: `Keep ${CONFIRM}` })).toBeNull();
    expect(within(reviewCard()).getByRole("button", { name: `Discard ${CONFIRM}` })).toBeTruthy();
  };

  it("Undo puts a discarded record back with no Keep once a second Instance has taken its id", async () => {
    const review = await holdConfirm();
    await clickInPanel(within(review).getByRole("button", { name: `Discard ${CONFIRM}` }));
    await mount(() => {}, { confirmTotal: 4, twice: true });
    await clickInPanel(panelButton("Undo"));
    expectDiscardOnly();
  });

  it("Undo after Reset all holds a record that applied, once a second Instance has taken its id", async () => {
    await mount();
    act(() => pageButton("Abrir").click());
    await settle();
    act(() => {
      loupe.set(CONFIRM, "variant", "default");
    });
    await settle();
    await resetAll();
    await mount(() => {}, { twice: true });
    await clickInPanel(panelButton("Undo"));
    expectDiscardOnly();
  });

  it("Undo after Reset all holds a record that applied, once its call site's code has changed", async () => {
    await mount();
    act(() => pageButton("Abrir").click());
    await settle();
    act(() => {
      loupe.set(CONFIRM, "variant", "default");
    });
    await settle();
    await resetAll();
    await mount(() => {}, { confirmTotal: 4 });
    await clickInPanel(panelButton("Undo"));
    expect(loupe.records()[0]?.suspended).toEqual({ reason: "code-changed", anchor: CONFIRM, was: 3, now: 4 });
    expect(loupe.props(CONFIRM).sources.variant).toBe("app");
    expect(within(reviewCard()).getByRole("button", { name: `Keep ${CONFIRM}` })).toBeTruthy();
  });

  it("counts a held record that only leaves an Instance out as one, kept or discarded", async () => {
    await mount();
    act(() => pageButton("Abrir").click());
    await settle();
    act(() => {
      loupe.exclude(CONFIRM, "group");
    });
    act(() => pageButton("Fechar").click());
    await settle();
    await mount(() => {}, { confirmTotal: 4 });
    act(() => pageButton("Abrir").click());
    await settle();
    const offer = () => shadow().querySelector("[data-footer-undo]")?.textContent;
    await clickInPanel(within(reviewCard()).getByRole("button", { name: /^Keep / }));
    expect(offer()).toBe("Kept 1 held OverrideUndo");
    await clickInPanel(panelButton("Undo"));
    await clickInPanel(within(reviewCard()).getByRole("button", { name: /^Discard / }));
    expect(offer()).toBe("Discarded 1 held OverrideUndo");
  });

  it("offers no Keep once Overrides are off, since nothing can be written", async () => {
    await holdConfirm();
    act(() => disableOverrides("React reported no fiber while an Adapter rendered."));
    await settle();
    expect(within(reviewCard()).queryByRole("button", { name: `Keep ${CONFIRM}` })).toBeNull();
    expect(within(reviewCard()).getByRole("button", { name: `Discard ${CONFIRM}` })).toBeTruthy();
  });

  it("Discard clears a record held for review", async () => {
    const review = await holdConfirm();
    expect(review.textContent).toContain("Code changed here");
    // Above the start's tiles, the page map and the list's heading: Shift+Tab goes up to it from where focus lands.
    expect(review.compareDocumentPosition(startTile("Select one")) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const held = loupe.records();
    // Named by the record it drops in full, its call site's path included, after the word it shows.
    const discard = within(review).getByRole("button", { name: `Discard ${CONFIRM}` });
    expect(discard.textContent).toBe("Discard");
    await clickInPanel(discard);
    expect(loupe.records()).toEqual([]);
    expect(screen().queryByRole("heading", { level: 2, name: "Held for review" })).toBeNull();

    // Discard asks nothing: the footer offers the held record back, still held.
    expect(shadow().querySelector("[data-footer-undo]")?.textContent).toBe("Discarded 1 held OverrideUndo");
    await clickInPanel(panelButton("Undo"));
    expect(loupe.records().map(({ target, values, suspended }) => ({ target, values, suspended: suspended !== null }))).toEqual(
      held.map(({ target, values }) => ({ target, values, suspended: true })),
    );
  });
});

describe("keyboard focus (review 2026-11-20)", () => {
  const focusIn = (element: HTMLElement) => act(() => element.focus());

  it("follows a selection made in the panel to the new view's heading, and Back to the row it was made from", async () => {
    await mount();
    const bia = instanceButtons().find((button) => button.dataset.instance === BIA) as HTMLButtonElement;
    focusIn(bia);
    await clickInPanel(bia);
    expect(shadow().activeElement).toBe(viewHeading());
    const back = panelButton("All components");
    focusIn(back);
    await clickInPanel(back);
    expect(panelText()).toContain("On this page · most used first");
    // The list comes back with its rows folded: focus is on the row Bia's dot was in, an Enter from it.
    expect(shadow().activeElement).toBe(componentTrigger("Button"));
  });

  it("goes back to the change a selection was made from, by Back or by Esc", async () => {
    await mount();
    act(() => {
      loupe.set(ANA, "variant", "default");
    });
    await settle();
    const change = () => shadow().querySelector<HTMLButtonElement>("button[data-change]") as HTMLButtonElement;
    focusIn(change());
    await clickInPanel(change());
    expect(shadow().activeElement).toBe(viewHeading());
    focusIn(panelButton("All components"));
    await backToList();
    expect(shadow().activeElement).toBe(change());

    await clickInPanel(change());
    expect(shadow().activeElement).toBe(viewHeading());
    await escape();
    expect(panelText()).toContain("On this page · most used first");
    expect(shadow().activeElement).toBe(change());
  });

  it("takes Back to the row a selection was clicked from, though focus wasn't in the panel as it was made", async () => {
    await mount();
    // Clicked, as a pointer does in a browser that doesn't focus a pressed button (Safari).
    await select(BIA);
    expect(shadow().activeElement).toBeNull();
    focusIn(panelButton("All components"));
    await backToList();
    expect(shadow().activeElement).toBe(componentTrigger("Button"));
  });

  it("takes Back to the heading after a pick on the page, though the start tile that armed it kept focus", async () => {
    await mount();
    const tile = startTile("Select one");
    focusIn(tile);
    await clickInPanel(tile);
    expect(armed()).toBe(true);
    // The picker keeps the page's press from moving focus: the tile still has it as the pick lands.
    act(() => {
      pageButton("caio").dispatchEvent(new MouseEvent("pointerdown", { bubbles: true, composed: true }));
      pageButton("caio").click();
    });
    await settle();
    expect(panelText()).not.toContain("On this page · most used first");
    focusIn(panelButton("All components"));
    await backToList();
    expect(shadow().activeElement).toBe(viewHeading());
  });

  it("goes back to the change a selection was made from after Hide and Show, the selection kept", async () => {
    await mount();
    act(() => {
      loupe.set(ANA, "variant", "default");
    });
    await settle();
    const change = () => shadow().querySelector<HTMLButtonElement>("button[data-change]") as HTMLButtonElement;
    focusIn(change());
    await clickInPanel(change());
    focusIn(panelButton("Hide panel"));
    await clickInPanel(panelButton("Hide panel"));
    await clickInPanel(shadow().querySelector("[data-launcher]") as HTMLElement);
    expect(shadow().activeElement).toBe(viewHeading());
    focusIn(panelButton("All components"));
    await backToList();
    expect(shadow().activeElement).toBe(change());
  });

  it("hands focus on from a change row turned off as its Instance unmounts", async () => {
    await mount();
    act(() => pageButton("Menu").click());
    await settle();
    // A change to the MenuItem alone, then one to Ana: the first goes off as the menu closes.
    const item = loupe.list("MenuItem")[0]?.id as string;
    act(() => {
      loupe.set(item, "children", "Sair");
      loupe.set(ANA, "variant", "default");
    });
    await settle();
    const rows = () => [...shadow().querySelectorAll<HTMLButtonElement>("button[data-change]")];
    const menuRow = rows().find((row) => row.textContent?.includes("Sair")) as HTMLButtonElement;
    focusIn(menuRow);
    act(() => pageButton("Menu").click());
    await settle();
    expect(menuRow.isConnected && menuRow.disabled).toBe(true);
    expect(document.activeElement).toBe(document.querySelector(`[${HOST_ATTRIBUTE}]`));
    expect(shadow().activeElement).toBe(rows().find((row) => row !== menuRow));
  });

  it("hands focus to the row beside one that goes with the page, rather than dropping it to the page", async () => {
    await mount();
    act(() => pageButton("Menu").click());
    await settle();
    const gone = componentRow("MenuItem");
    const beside = (gone.nextElementSibling ?? gone.previousElementSibling)?.querySelector("[data-collapsible-trigger]");
    expect(beside).toBeTruthy();
    focusIn(componentTrigger("MenuItem"));
    act(() => pageButton("Menu").click());
    await settle();
    // Its row has gone from "On this page" (it is listed under "Appears on interaction" now).
    expect(gone.isConnected).toBe(false);
    expect(document.activeElement).toBe(document.querySelector(`[${HOST_ATTRIBUTE}]`));
    expect(shadow().activeElement).toBe(beside);
  });

  it("moves focus to the Gone view's heading when the selected Instance unmounts under it", async () => {
    await mount();
    act(() => pageButton("Abrir").click());
    await settle();
    await select(CONFIRM);
    focusIn(pill("variant", '"default"'));
    expect(shadow().activeElement).toBe(pill("variant", '"default"'));
    act(() => pageButton("Fechar").click());
    await settle();
    expect(panelText()).toContain("Not on the page now");
    // Still in the shadow root, not dropped to the page's <body>.
    expect(document.activeElement).toBe(document.querySelector(`[${HOST_ATTRIBUTE}]`));
    expect(shadow().activeElement).toBe(viewHeading());
    // And back to the Inspector's heading when it mounts again.
    focusIn(panelButton("All components"));
    act(() => pageButton("Abrir").click());
    await settle();
    expect(shadow().querySelector("[data-testid=instance-id]")?.getAttribute("data-id")).toBe(CONFIRM);
    expect(shadow().activeElement).toBe(viewHeading());
  });

  it("moves focus to the heading when Widen widens an Instance with no call site, and takes its button away", async () => {
    await mount(() => {}, { loose: true });
    const anchored = [members("Button", 1), MENU, CONFIRM];
    const loose = loupe.list("Button").find((instance) => !anchored.includes(instance.anchor))?.id as string;
    await select(loose);
    await clickInPanel(selectTool("Select multiple"));
    await escape();
    const widen = screen().getByRole("button", { name: /^Widen to All on page/ });
    expect(widen.textContent).toContain("Widen to");
    focusIn(widen);
    await clickInPanel(widen);
    expect(screen().queryByRole("button", { name: /^Widen to/ })).toBeNull();
    expect(shadow().activeElement).toBe(viewHeading());
  });

  it("leaves focus alone when nothing in the panel had it, as after a pick on the page", async () => {
    await mount();
    await select(BIA);
    expect(shadow().activeElement).toBeNull();
  });

  it("moves focus to Undo after Reset all, and back to Reset all once Undo is taken", async () => {
    await mount();
    act(() => {
      loupe.set(ANA, "variant", "default");
    });
    await settle();
    focusIn(panelButton("Reset all"));
    await resetAll();
    expect(shadow().activeElement?.textContent).toBe("Undo");
    // Undo is the undo bar's, in the bar slot over the footer card, never in it: between the
    // middle and the card, in the sheet's flow, so it covers neither.
    const slot = shadow().activeElement?.closest("[data-footer-slot]");
    const card = shadow().querySelector("footer[data-footer]");
    expect(slot?.nextElementSibling).toBe(card);
    expect(slot?.previousElementSibling?.hasAttribute("data-sheet-middle")).toBe(true);
    expect(card?.contains(shadow().activeElement as Node)).toBe(false);
    await clickInPanel(panelButton("Undo"));
    await settle();
    expect(loupe.props(ANA).overrides).toEqual({ variant: "default" });
    expect(shadow().activeElement).toBe(panelButton("Reset all"));
  });

  it("moves focus to the view's heading once Undo is taken, while ↺ stays hidden", async () => {
    await mount();
    act(() => {
      loupe.set(ANA, "variant", "default");
    });
    await settle();
    focusIn(panelButton("Reset all"));
    await resetAll();
    expect(shadow().activeElement?.textContent).toBe("Undo");
    // Overrides go off under the offer: Undo puts nothing back, and ↺ stays hidden.
    act(() => disableOverrides("React reported no fiber while an Adapter rendered."));
    await settle();
    await clickInPanel(panelButton("Undo"));
    await settle();
    expect(loupe.records()).toEqual([]);
    expect(panelButton("Reset all")).toBeUndefined();
    expect(shadow().querySelector("[data-footer-undo]")).toBeNull();
    expect(shadow().activeElement).toBe(viewHeading());
  });

  it("keeps a control focused in the middle in view as the undo bar takes its room", async () => {
    const scrolled: Element[] = [];
    const had = Object.getOwnPropertyDescriptor(Element.prototype, "scrollIntoView");
    Element.prototype.scrollIntoView = function (this: Element) {
      scrolled.push(this);
    };
    try {
      await mount();
      await select(BIA);
      await clickInPanel(pill("variant", '"default"'));
      scrolled.length = 0;
      // Reset this Instance takes its own button away, and focus moves to the view's heading, in
      // the middle, as the undo bar comes over the footer.
      await clickInPanel(panelButton("Reset this Instance"));
      await settle();
      expect(shadow().querySelector("[data-footer-undo]")).not.toBeNull();
      const middle = shadow().querySelector("[data-sheet-middle]") as HTMLElement;
      const focused = shadow().activeElement as Element;
      expect(middle.contains(focused)).toBe(true);
      expect(scrolled).toContain(focused);
    } finally {
      if (had) Object.defineProperty(Element.prototype, "scrollIntoView", had);
      else delete (Element.prototype as { scrollIntoView?: unknown }).scrollIntoView;
    }
  });

  it("speaks English whatever the app's language, and reads the app's own names in the app's", async () => {
    document.documentElement.lang = "pt-BR";
    try {
      await mount();
      expect(document.querySelector(`[${HOST_ATTRIBUTE}]`)?.getAttribute("lang")).toBe("en");
      await select(BIA);
      expect(viewHeading().getAttribute("lang")).toBe("pt-BR");
    } finally {
      document.documentElement.removeAttribute("lang");
    }
  });

  it("hands focus between Hide and the tab that shows the panel again", async () => {
    await mount();
    focusIn(panelButton("Hide panel"));
    await clickInPanel(panelButton("Hide panel"));
    const tab = shadow().querySelector<HTMLButtonElement>("[data-launcher]") as HTMLButtonElement;
    expect(tab.getAttribute("aria-label")).toBe("Show Loupe");
    expect(shadow().activeElement).toBe(tab);
    await clickInPanel(tab);
    expect(shadow().activeElement).toBe(viewHeading());
  });

  it("says the status strip's words through the announcer as they change, once, and the count as it changes", async () => {
    await mount();
    // One polite and one assertive region in the whole surface: the announcer's (listen() checks it).
    expect(within(shadow() as unknown as HTMLElement).getAllByRole("status")).toHaveLength(1);
    expect(within(shadow() as unknown as HTMLElement).getAllByRole("alert")).toHaveLength(1);
    await clickInPanel(selectTool("Select one"));
    // Drawn as its line and its aside, and said as one message, once.
    const strip = shadow().querySelector("[data-strip]");
    expect(strip?.querySelector("[data-strip-text]")?.textContent).toBe("Click an Instance on the page");
    expect(strip?.querySelector("[data-strip-aside]")?.textContent).toBe("Esc cancels");
    expect(await saidTimes("Click an Instance on the page · Esc cancels")).toBe(1);

    act(() => loupe.set(ANA, "variant", "default"));
    expect(await saidTimes("1 change")).toBe(1);
  });
});

describe("onRegistryChange", () => {
  it("fires when an Instance mounts, commits and unmounts", () => {
    const calls = vi.fn();
    const stop = onRegistryChange(calls);
    act(() => root.render(<Button {...(site(1, ["variant"]) as object)} variant="ghost" />));
    const mounted = calls.mock.calls.length;
    expect(mounted).toBeGreaterThan(0);
    act(() => root.render(null));
    expect(calls.mock.calls.length).toBeGreaterThan(mounted);
    stop();
  });
});

describe("LoupeMount", () => {
  it("is the null stub outside development, and loads the Toolbar from inside the NODE_ENV and LOUPE_SWITCH condition", async () => {
    const { LoupeMount: stub } = await import("../mount.js");
    expect(stub()).toBeNull();
    const { readFileSync } = await import("node:fs");
    const source = readFileSync(`${process.cwd()}/src/mount.ts`, "utf8");
    // The bundler folds the condition; the import has to be inside it to be dropped with it.
    expect(source).toMatch(/process\.env\.NODE_ENV === "development" && process\.env\.LOUPE_SWITCH === "on"\s*\?\s*devMount\(lazy\(\(\) => import\("\.\/toolbar\/index\.js"\)\)\)/);
    expect(source.match(/import\(/g)).toHaveLength(1);
  });
});

describe("the list: its order, its headings and focus", () => {
  /** Each card in the middle, by what it is. */
  const cards = () =>
    [...shadow().querySelectorAll<HTMLElement>("[data-card]")].map((card) => {
      for (const [attribute, name] of [
        ["data-notice", "notice"],
        ["data-held-for-review", "held"],
        ["data-start", "start"],
        ["data-on-this-page", "on this page"],
        ["data-change-list", "changes"],
        ["data-interaction", "interaction"],
        ["data-flags", "flags"],
      ] as const)
        if (card.hasAttribute(attribute)) return name;
      return card.getAttribute("data-card");
    });

  it("draws the notices, the start's tiles, On this page, the changes, what appears on interaction and the flags, in that order", async () => {
    await mount();
    act(() => {
      loupe.set(ANA, "variant", "default");
    });
    // The menu opened and closed: its items are seen, not mounted now.
    act(() => pageButton("Menu").click());
    await settle();
    act(() => pageButton("Menu").click());
    act(() => disableOverrides("React reported no fiber while an Adapter rendered."));
    await settle();
    expect(cards()).toEqual(["notice", "start", "on this page", "changes", "interaction", "flags"]);
    // A flat outline: every card with a title heads it at level 2, the notice's too, and On this page's is the view's.
    expect(screen().queryAllByRole("heading", { level: 1 })).toEqual([]);
    expect(screen().queryAllByRole("heading", { level: 3 })).toEqual([]);
    expect(screen().getAllByRole("heading", { level: 2 }).map((heading) => heading.textContent)).toEqual([
      "Overrides are off",
      "On this page · most used first",
      "Changes",
      "Appears on interaction",
      "Feature flags",
    ]);
    expect(viewHeading()).toBe(listHeading());
  });

  it("heads the list with On this page, which says the rows' order, the start being its tiles alone", async () => {
    await mount();
    expect(viewHeading()).toBe(listHeading());
    // The start is the tiles alone, its group still named.
    expect(within(shadow().querySelector("[data-start]") as HTMLElement).queryByRole("heading")).toBeNull();
    expect(screen().getByRole("radiogroup", { name: "Start selecting" })).toBeTruthy();
  });

  it("lands focus on On this page as the list opens, back from a selection made on the page", async () => {
    await mount();
    await clickInPanel(selectTool("Select one"));
    act(() => {
      pageButton("caio").dispatchEvent(new MouseEvent("pointerdown", { bubbles: true, composed: true }));
      pageButton("caio").click();
    });
    await settle();
    act(() => panelButton("All components").focus());
    await backToList();
    // A selection made on the page: no control of the list made it, so focus lands on the list's heading.
    expect(shadow().activeElement).toBe(listHeading());
    // The tiles sit above it, past the page map: before it in the document, after the notices and what is held.
    expect(startTile("Select one").compareDocumentPosition(listHeading()) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});

describe("On this page: the page map, then its rows", () => {
  beforeEach(() => {
    // jsdom lays nothing out: every Instance a box, so the map has something to draw.
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({ top: 10, left: 20, width: 80, height: 24 } as DOMRect);
  });

  /** The card "On this page" heads. */
  const section = () => listHeading().closest("[data-card]") as HTMLElement;
  const map = () => screen().queryByRole("toolbar", { name: "Page map" });
  const blocks = () => within(map() as HTMLElement).getAllByRole("button");
  const buttonBlocks = () => blocks().filter((block) => block.textContent?.startsWith("Inspect Button "));
  const lit = (elements: HTMLElement[]) => elements.filter((element) => element.hasAttribute("data-lit"));

  it("draws the map in the list's flow, a card of its own between the start's tiles and the rows, which are its legend", async () => {
    await mount();
    expect(screen().getAllByRole("toolbar", { name: "Page map" })).toHaveLength(1);
    // Its own card in the middle, under the tiles and over the card "On this page" heads.
    const card = map()?.closest("[data-page-map]") as HTMLElement;
    expect(card.parentElement?.hasAttribute("data-sheet-middle")).toBe(true);
    expect(section().contains(map())).toBe(false);
    expect(card.nextElementSibling).toBe(section());
    expect(startTile("Select one").compareDocumentPosition(card) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    // One Tab stop in it, and the next stop after it is a row's: the heading between them is no stop.
    // Read from `tabIndex`, since user-event's Tab doesn't walk into a shadow root.
    const stops = [...shadow().querySelectorAll<HTMLElement>("button, [tabindex], input")].filter(
      (element) => element.tabIndex >= 0 && !element.matches(":disabled") && !element.closest("[inert], [hidden]"),
    );
    const inMap = stops.filter((stop) => card.contains(stop));
    expect(inMap).toHaveLength(1);
    const at = stops.indexOf(inMap[0] as HTMLElement);
    // The stop before it is a start tile, the one after it a row.
    expect(stops[at - 1]?.closest("[data-start]")).toBeTruthy();
    const rows = within(section()).getByRole("list", { name: "Components on this page" });
    expect(rows.contains(stops[at + 1] ?? null)).toBe(true);
    // The count is the components alone: each row counts its own Instances.
    expect(listHeading().parentElement?.textContent).toMatch(/^On this page · most used first\d+ components?$/);
    expect(within(section()).getByRole("list", { name: "Components on this page" })).toBeTruthy();
    expect(buttonBlocks()).toHaveLength(5);
    // A block and its row share their component's hue.
    const hue = buttonBlocks()[0]?.getAttribute("data-hue");
    expect(hue).toMatch(/^\d$/);
    expect(componentRow("Button").getAttribute("data-hue")).toBe(hue);
  });

  it("adds and removes nothing in the middle as a row is pointed at or focused, so no row moves under the pointer", async () => {
    await mount();
    const middle = section().parentElement as HTMLElement;
    // Every element in the middle, the map's and the rows' included: the very same ones, in the same order.
    // The overlay never mounted or dropped nodes either; what it did was place the map by an attribute,
    // which the last line rules out. The rows' boxes themselves are `pnpm visual`'s to measure.
    const drawn = () => [...middle.querySelectorAll("*")];
    const before = drawn();
    const same = () => {
      const now = drawn();
      expect(now).toHaveLength(before.length);
      before.forEach((element, at) => expect(now[at]).toBe(element));
    };
    await hover(componentTrigger("Button"));
    expect(componentRow("Button").hasAttribute("data-lit")).toBe(true);
    same();
    act(() => componentTrigger("Dialog").focus());
    expect(componentRow("Dialog").hasAttribute("data-lit")).toBe(true);
    same();
    // Nothing places the map by where the pointer or focus is: no attribute says where it draws.
    expect(middle.querySelector("[data-map]")).toBeNull();
  });

  it("lights a component's blocks and its row from either one, and outlines it on the page", async () => {
    await mount();
    await hover(buttonBlocks()[0] as HTMLButtonElement);
    expect(map()?.hasAttribute("data-lit")).toBe(true);
    expect(lit(blocks())).toHaveLength(5);
    expect(componentRow("Button").hasAttribute("data-lit")).toBe(true);
    expect(ringKinds().length).toBeGreaterThan(0);

    await hover(componentTrigger("Dialog"));
    expect(componentRow("Button").hasAttribute("data-lit")).toBe(false);
    expect(lit(buttonBlocks())).toHaveLength(0);
  });

  it("inspects the Instance a block stands for", async () => {
    await mount();
    // Each block is named for its own Instance: the one it inspects shows that name as its headline.
    const block = buttonBlocks()[1] as HTMLButtonElement;
    const who = block.querySelector('[dir="auto"]')?.textContent;
    await clickInPanel(block);
    expect(shadow().querySelector("[data-testid=instance-id]")?.getAttribute("data-id")).not.toBeNull();
    expect(viewHeading().textContent).toBe(who);
    expect(map()).toBeNull();
  });

  it("outlines nothing it pointed at once the panel is hidden and shown again", async () => {
    await mount();
    // A block pointed at, then inspected: it goes with the list, and no leave or blur says so.
    const block = buttonBlocks()[1] as HTMLButtonElement;
    await hover(block);
    await clickInPanel(block);
    await clickInPanel(panelButton("Hide panel"));
    await clickInPanel(shadow().querySelector("[data-launcher]") as HTMLButtonElement);
    expect(ringKinds().filter((kind) => kind === "hover")).toEqual([]);
  });
});
