// @vitest-environment jsdom
// PanelHeader and StatusStrip, by role, inside a real shadow root (ADR 0003): the page's
// capsule, or Back and the component's; the select tools as one radio group, checked and
// armed; Hide marks as a toggle; Hide; the Tab order; and the strip under them, its keys in `kbd`.

import { userEvent } from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { axeViolations, cleanup, renderInSurface } from "../testing.fixture.js";
import { expectPatternCss } from "../css.fixture.js";
import { HEADER_INSTANCE, HEADER_PAGE, WORDS } from "../samples.js";
import { PanelHeader, type PanelHeaderProps, StatusStrip } from "./header.js";
import CSS from "./header.css?inline";

afterEach(cleanup);

function draw(props: Partial<PanelHeaderProps> = {}) {
  const calls = { onTool: vi.fn(), onMarks: vi.fn(), onBack: vi.fn(), onHide: vi.fn() };
  const screen = renderInSurface(<PanelHeader view={HEADER_PAGE} mode="one" armed={false} marksHidden={false} words={WORDS.header} {...calls} {...props} />);
  return { screen, ...calls };
}

describe("PanelHeader", () => {
  it("names the page in its capsule, static text, its route in the tooltip, Loupe's mark hidden", () => {
    const { screen } = draw();
    expect(screen.getByRole("banner")).toBeTruthy();
    const capsule = screen.shadow.querySelector<HTMLElement>('[data-header-capsule="page"]')!;
    expect(capsule.textContent).toBe("Billing /org/acme/settings/billing");
    expect(capsule.getAttribute("title")).toBe("/org/acme/settings/billing");
    expect(capsule.querySelector("button, a, [tabindex]")).toBeNull();
    expect(capsule.querySelector("[data-header-mark]")?.getAttribute("aria-hidden")).toBe("true");
    // Loupe is named by the sheet's region, not by an image in the header.
    expect(screen.queryAllByRole("img")).toEqual([]);
    expect(screen.queryByRole("button", { name: "All components" })).toBeNull();
  });

  it("leads an Instance with Back, its key in the tooltip, and its component's capsule in its hue", async () => {
    const user = userEvent.setup({ document });
    const { screen, onBack } = draw({ view: HEADER_INSTANCE });
    const back = screen.getByRole("button", { name: "All components" });
    expect(back.getAttribute("title")).toBe(WORDS.header.back.title);
    expect(back.getAttribute("title")).toContain("(Esc)");
    await user.click(back);
    expect(onBack).toHaveBeenCalledOnce();
    const capsule = screen.shadow.querySelector<HTMLElement>('[data-header-capsule="instance"]')!;
    expect([capsule.textContent, capsule.getAttribute("title"), capsule.getAttribute("data-hue")]).toEqual(["Button", "Button", "0"]);
    expect(capsule.querySelector("[data-swatch]")?.getAttribute("aria-hidden")).toBe("true");
    expect(screen.shadow.querySelector('[data-header-capsule="page"]')).toBeNull();
  });

  it("draws an Instance with no hue, one the list never had, without its swatch", () => {
    const { screen } = draw({ view: { kind: "instance", component: "Button", hue: null, title: "Button" } });
    const capsule = screen.shadow.querySelector<HTMLElement>('[data-header-capsule="instance"]')!;
    expect([capsule.hasAttribute("data-hue"), capsule.querySelector("[data-swatch]")]).toEqual([false, null]);
  });

  it("goes Back, the select tools (one stop), Hide marks, then Hide panel, in that Tab order", () => {
    const { screen } = draw({ view: HEADER_INSTANCE });
    // jsdom's Tab doesn't walk a shadow root: the stops in document order, as the browser tabs through them.
    const stops = [...screen.shadow.querySelectorAll<HTMLElement>("button, [tabindex]")].filter((element) => element.tabIndex >= 0);
    expect(stops.map((stop) => stop.textContent)).toEqual(["All components", "Select one", "Hide marks", "Hide panel"]);
  });

  it("draws the select tools as one radio group, the mode checked, and picks the other", async () => {
    const user = userEvent.setup({ document });
    const { screen, onTool } = draw();
    const group = screen.getByRole("radiogroup", { name: "Select" });
    const [one, many] = [screen.getByRole("radio", { name: "Select one" }), screen.getByRole("radio", { name: "Select multiple" })];
    expect(group.contains(one) && group.contains(many)).toBe(true);
    expect(one.getAttribute("aria-checked")).toBe("true");
    expect(many.getAttribute("aria-checked")).toBe("false");
    expect(many.getAttribute("title")).toBe(WORDS.header.tools.many.title);
    await user.click(many);
    expect(onTool).toHaveBeenCalledWith("many");
  });

  it("marks the checked tool, and the checked tool armed while it picks on the page", () => {
    const { screen } = draw({ mode: "many", armed: true });
    const [one, many] = [screen.getByRole("radio", { name: "Select one" }), screen.getByRole("radio", { name: "Select multiple" })];
    expect([many.hasAttribute("data-checked"), many.hasAttribute("data-armed")]).toEqual([true, true]);
    expect([one.hasAttribute("data-checked"), one.hasAttribute("data-armed")]).toEqual([false, false]);
    cleanup();
    const idle = draw({ mode: "many" }).screen.getByRole("radio", { name: "Select multiple" });
    expect([idle.hasAttribute("data-checked"), idle.hasAttribute("data-armed")]).toEqual([true, false]);
  });

  it("presses Hide marks while the marks are off the page, its tooltip saying what a press does", async () => {
    const user = userEvent.setup({ document });
    const { screen, onMarks } = draw();
    const marks = screen.getByRole("button", { name: "Hide marks" });
    expect(marks.getAttribute("aria-pressed")).toBe("false");
    expect(marks.getAttribute("title")).toBe(WORDS.header.marks.hide);
    await user.click(marks);
    expect(onMarks).toHaveBeenCalledTimes(1);
    cleanup();
    const hidden = draw({ marksHidden: true }).screen.getByRole("button", { name: "Hide marks" });
    expect(hidden.getAttribute("aria-pressed")).toBe("true");
    expect(hidden.getAttribute("title")).toBe(WORDS.header.marks.show);
  });

  it("hides the panel through its callback", async () => {
    const user = userEvent.setup({ document });
    const { screen, onHide } = draw();
    await user.click(screen.getByRole("button", { name: "Hide panel" }));
    expect(onHide).toHaveBeenCalledTimes(1);
  });

  it("has no axe violations, idle and armed with the marks hidden", async () => {
    const { screen } = draw();
    expect(await axeViolations(screen.host)).toEqual([]);
    cleanup();
    const armed = draw({ view: HEADER_INSTANCE, mode: "many", armed: true, marksHidden: true }).screen;
    expect(await axeViolations(armed.host)).toEqual([]);
  });
});

describe("StatusStrip", () => {
  it("says what the page is doing, its keys in kbd, and keeps its region while it says nothing", async () => {
    const screen = renderInSurface(<StatusStrip parts={WORDS.header.strip.pick.one} />);
    expect(screen.shadow.querySelector("[data-strip]")?.textContent).toBe("Click an Instance on the page · Esc cancels");
    expect(screen.shadow.querySelector("kbd")?.textContent).toBe("Esc");
    expect(await axeViolations(screen.host)).toEqual([]);
    screen.rerender(<StatusStrip parts={null} />);
    expect(screen.shadow.querySelector("[data-strip-region]")).not.toBeNull();
    expect(screen.shadow.querySelector("[data-strip]")).toBeNull();
  });
});

describe("PanelHeader's CSS", () => {
  it("sits in the patterns layer, written against attributes, its values the tokens'", () => {
    expectPatternCss(CSS);
    for (const step of ["title", "mono"]) expect(CSS).toContain(`var(--font-${step})`);
  });
});
