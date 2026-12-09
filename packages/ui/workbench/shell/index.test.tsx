// @vitest-environment jsdom
// The workbench shell (index.tsx, page.tsx): what the address names, the page it draws, and the
// reader's settings. A fragment names one page by its folder, and after a slash one of its
// sections; one that names no page, or isn't valid percent-encoding, shows the front page, on
// load and as the address changes, rather than the page throwing before it draws.

import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NARROW, type Page, PAGE_THEME_ATTRIBUTE, Workbench } from "./index.js";
import PAGE_CSS from "./workbench.css?inline";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const page = (id: string, name: string, group: string): Page => ({
  id,
  name,
  group,
  doc: `# ${name}\n\n${name} does one thing.\n\n## Properties\n\n| Prop | Type | Default | Description |\n| --- | --- | --- | --- |\n| \`size\` | \`md\` \`lg\` | \`md\` | Its height. |\n\n## ARIA and keys\n\nA native button.`,
  States: () => <p>{name}'s states</p>,
});
const PAGES = [page("one", "One", "Controls"), page("two", "Two", "Controls"), page("three", "Three", "Marks")];

let container: HTMLElement;
let root: Root;
const draw = () => {
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  act(() => root.render(<Workbench title="@loupe/test" intro="Pages." nav="Pages" pages={PAGES} stylesheet="" folder="src/" storage="loupe-test-workbench" />));
};
/** The page drawn, by its heading: a page's name, or the package's on the front page. */
const shown = () => container.querySelector("main h1")?.textContent;
/** The page the side marks current: a page in the nav, or the front page's link. */
const current = () => container.querySelector('aside [aria-current="page"]')?.textContent;
const go = (hash: string) =>
  act(() => {
    location.hash = hash;
    dispatchEvent(new HashChangeEvent("hashchange"));
  });

// jsdom has no `matchMedia`, which the reader's media features read: none is on.
beforeEach(() => {
  vi.stubGlobal("matchMedia", (query: string) => ({ matches: false, media: query, addEventListener() {}, removeEventListener() {} }));
});

afterEach(() => {
  act(() => root.unmount());
  vi.unstubAllGlobals();
  container.remove();
  history.replaceState(null, "", location.pathname);
});

describe("the workbench shell's address", () => {
  it("draws the page its fragment names, and the front page for #all", () => {
    location.hash = "#two";
    draw();
    expect(shown()).toBe("Two");
    expect(current()).toBe("Two");
    go("#all");
    expect(shown()).toBe("@loupe/test");
    expect(current()).toBe("@loupe/test");
  });

  it("draws the page a section's address names", () => {
    location.hash = "#three/properties";
    draw();
    expect(shown()).toBe("Three");
  });

  it("draws the front page for a fragment that isn't valid percent-encoding, on load", () => {
    location.hash = "#%";
    draw();
    expect(shown()).toBe("@loupe/test");
  });

  it("draws the front page when the fragment changes to one that isn't valid percent-encoding", () => {
    location.hash = "#one";
    draw();
    expect(shown()).toBe("One");
    go("#%E0%A4%A");
    expect(shown()).toBe("@loupe/test");
  });
});

describe("the workbench shell's nav and pages", () => {
  it("names each group's list by its heading", () => {
    location.hash = "#one";
    draw();
    const lists = [...container.querySelectorAll('nav[aria-label="Pages"] ul')];
    expect(lists.map((list) => document.getElementById(list.getAttribute("aria-labelledby") ?? "")?.textContent)).toEqual(["Controls", "Marks"]);
  });

  it("folds the side to a button naming the page on a narrow window, which opens it, and closes it as a page opens", () => {
    vi.stubGlobal("matchMedia", (query: string) => ({ matches: query === NARROW, media: query, addEventListener() {}, removeEventListener() {} }));
    location.hash = "#one";
    draw();
    const toggle = container.querySelector<HTMLButtonElement>("aside button[aria-expanded]") as HTMLButtonElement;
    const body = () => document.getElementById(toggle.getAttribute("aria-controls") ?? "") as HTMLElement;
    expect(toggle.textContent).toBe("One");
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    expect(body().hidden).toBe(true);
    act(() => toggle.click());
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    expect(body().hidden).toBe(false);
    go("#three");
    expect(toggle.textContent).toBe("Three");
    expect(body().hidden).toBe(true);
  });

  it("keeps the side open, with no button, on a wide window", () => {
    location.hash = "#one";
    draw();
    expect(container.querySelector("aside button[aria-expanded]")).toBeNull();
    expect(container.querySelector<HTMLElement>(".wb-side-body")?.hidden).toBe(false);
  });

  it("lists the pages by group, and the front page each with its .md's lead", () => {
    location.hash = "#all";
    draw();
    const groups = [...container.querySelectorAll('nav[aria-label="Pages"] .wb-nav-group')].map((group) => [...group.querySelectorAll("p > span:first-child, a")].map((item) => item.textContent));
    expect(groups).toEqual([
      ["Controls", "One", "Two"],
      ["Marks", "Three"],
    ]);
    // Each heading counts its pages, for the eye alone: the list says how many it holds.
    const counts = [...container.querySelectorAll(".wb-nav-count")];
    expect(counts.map((count) => [count.textContent, count.getAttribute("aria-hidden")])).toEqual([
      ["2", "true"],
      ["1", "true"],
    ]);
    expect([...container.querySelectorAll("main .wb-tiles a")].map((tile) => tile.textContent)).toEqual(["OneOne does one thing.", "TwoTwo does one thing.", "ThreeThree does one thing."]);
  });

  it("draws a page's lead, its .md's sections after its states, numbered on the rail, and its neighbours", () => {
    location.hash = "#two";
    draw();
    expect(container.querySelector("main .wb-lead")?.textContent).toBe("Two does one thing.");
    const headings = [...container.querySelectorAll("main .wb-section-heading")].map((heading) => heading.textContent);
    expect(headings).toEqual(["Every state", "Properties", "ARIA and keys"]);
    const rail = [...container.querySelectorAll('nav[aria-label="On this page"] a')];
    expect(rail.map((link) => [link.textContent, link.getAttribute("href")])).toEqual([
      ["1Every state", "#two/states-drawn"],
      ["2Properties", "#two/properties"],
      ["3ARIA and keys", "#two/aria-and-keys"],
    ]);
    expect([...container.querySelectorAll(".wb-pager a")].map((link) => link.getAttribute("href"))).toEqual(["#one", "#three"]);
  });
});

describe("the workbench shell's stage", () => {
  /** The sidebar's surface: "Both themes" is the system's own Switch, drawn in a shadow root. */
  const surface = () => container.querySelector<HTMLElement>(".wb-setting-surface > [data-loupe-surface]") as HTMLElement;
  const toggle = () => surface().shadowRoot?.querySelector<HTMLButtonElement>('[role="switch"]') as HTMLButtonElement;
  const halves = () => [...container.querySelectorAll(".wb-stage-half")].map((half) => half.getAttribute("data-theme"));
  afterEach(() => {
    localStorage.removeItem("loupe-test-workbench:both-themes");
    localStorage.removeItem("loupe-test-workbench:page-theme");
  });

  it("draws both themes, light over dark, until the reader turns that off, then the page's own, and keeps the choice", () => {
    location.hash = "#one";
    draw();
    expect(toggle().getAttribute("aria-checked")).toBe("true");
    expect(halves()).toEqual(["light", "dark"]);
    act(() => toggle().click());
    expect(toggle().getAttribute("aria-checked")).toBe("false");
    expect(halves()).toEqual(["light"]);
    expect(localStorage.getItem("loupe-test-workbench:both-themes")).toBe("false");
    act(() => (container.querySelector('input[aria-label="Dark"]') as HTMLInputElement).click());
    expect(halves()).toEqual(["dark"]);
  });

  it("draws the system's Switch in a surface of its own, named by its row, whose name flips it too", () => {
    draw();
    expect(toggle().hasAttribute("data-switch")).toBe(true);
    expect(toggle().getAttribute("aria-label")).toBe("Both themes");
    const name = toggle().closest("label");
    expect(name?.textContent).toBe("Both themes");
    act(() => (name?.querySelector("span") as HTMLElement).click());
    expect(toggle().getAttribute("aria-checked")).toBe("false");
  });

  it("draws that surface in the page's theme", () => {
    localStorage.setItem("loupe-test-workbench:page-theme", JSON.stringify("dark"));
    draw();
    expect(surface().getAttribute("data-loupe-theme")).toBe("dark");
  });
});

describe("the workbench shell's text size", () => {
  afterEach(() => localStorage.removeItem("loupe-test-workbench:text-size"));

  it("has no control, and still reads the size the visual check keeps", () => {
    localStorage.setItem("loupe-test-workbench:text-size", "20");
    location.hash = "#one";
    draw();
    expect(container.querySelector('input[name="text-size"]')).toBeNull();
    expect(container.textContent).not.toContain("Text size");
    const stages = [...container.querySelectorAll<HTMLElement>(".wb-stage-half > [aria-label]")];
    expect(stages.length).toBeGreaterThan(0);
    expect(stages.every((surface) => surface.style.fontSize === "20px")).toBe(true);
  });
});

describe("the workbench shell's page theme", () => {
  const radio = (label: string) => container.querySelector<HTMLInputElement>(`input[name="page-theme"][aria-label="${label}"]`) as HTMLInputElement;
  const theme = () => document.documentElement.getAttribute(PAGE_THEME_ATTRIBUTE);
  afterEach(() => localStorage.removeItem("loupe-test-workbench:page-theme"));

  it("offers light and dark, follows the system until the reader chooses, puts the choice on <html>, and keeps it", () => {
    draw();
    expect([...container.querySelectorAll('input[name="page-theme"]')].map((input) => input.getAttribute("aria-label"))).toEqual(["Light", "Dark"]);
    // The system's, light here: checked, and nothing on <html>.
    expect(radio("Light").checked).toBe(true);
    expect(theme()).toBeNull();
    act(() => radio("Dark").click());
    expect(theme()).toBe("dark");
    expect(localStorage.getItem("loupe-test-workbench:page-theme")).toBe('"dark"');

    act(() => root.unmount());
    // Gone with the workbench: nothing of it stays on the page.
    expect(theme()).toBeNull();
    container.remove();
    draw();
    expect(radio("Dark").checked).toBe(true);
    expect(theme()).toBe("dark");
    act(() => radio("Light").click());
    expect(theme()).toBe("light");
  });
});

describe("the workbench shell's stylesheet", () => {
  it("folds its layout at the query the side folds at", () => {
    expect(PAGE_CSS).toContain(`@media ${NARROW} {`);
  });
});
