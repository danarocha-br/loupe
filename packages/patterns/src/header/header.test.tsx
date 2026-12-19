// @vitest-environment jsdom
// PanelHeader and StatusStrip, by role, inside a real shadow root (ADR 0003): the page's
// capsule, Loupe's lens in its tile, or Back and the component's; the select tools as one
// radio group, checked and armed; Hide marks and Float panel as toggles, focus on Float panel moving as it goes; Hide; the
// Tab order; and the strip under them, each kind's glyph hidden, its aside's keys in `kbd`, its
// second line.

import { userEvent } from "@testing-library/user-event";
import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { axeViolations, cleanup, renderInSurface, tooltipWords } from "../testing.fixture.js";
import { expectPatternCss, forcedColorRules, styleRules } from "../css.fixture.js";
import { EyeOffIcon, WindowsIcon } from "@loupe/ui";
import { HEIGHT } from "@loupe/ui/tokens";
import { HEADER_INSTANCE, HEADER_PAGE, STRIP_COVERED, STRIP_MARKS_HIDDEN, STRIP_PICK_MANY, STRIP_PICK_ONE, WORDS } from "../samples.js";
import type { StripView } from "../view.js";
import { PanelHeader, type PanelHeaderProps, StatusStrip } from "./header.js";
import CSS from "./header.css?inline";

afterEach(cleanup);

function draw(props: Partial<PanelHeaderProps> = {}) {
  const calls = { onTool: vi.fn(), onMarks: vi.fn(), onDock: vi.fn(), onBack: vi.fn(), onHide: vi.fn() };
  const header = (more: Partial<PanelHeaderProps> = {}) => (
    <PanelHeader view={HEADER_PAGE} mode="one" armed={false} marksHidden={false} dock={{ floating: false }} words={WORDS.header} {...calls} {...props} {...more} />
  );
  const screen = renderInSurface(header());
  return { screen, header, ...calls };
}

describe("PanelHeader", () => {
  it("draws Loupe's lens in the page's tile, the pill's brand mark, hidden from assistive tech", () => {
    const { screen } = draw();
    const mark = screen.shadow.querySelector<HTMLElement>('[data-header-capsule="page"] [data-header-mark]')!;
    expect(mark.getAttribute("aria-hidden")).toBe("true");
    // The lens alone: Paper's three filled arcs in currentColor, on its 24 × 22 box, no stroked glyph of the icon set.
    expect(mark.children).toHaveLength(1);
    const lens = mark.querySelector("svg[data-lens]");
    expect([lens?.getAttribute("viewBox"), lens?.getAttribute("fill"), lens?.querySelectorAll("path").length]).toEqual(["0 0 24 22", "currentColor", 3]);
    expect([lens?.getAttribute("aria-hidden"), lens?.getAttribute("focusable")]).toEqual(["true", "false"]);
    expect(mark.querySelector("[data-icon], [stroke]")).toBeNull();
    // None of the pill's own parts, so the launcher's CSS never reaches it.
    expect(mark.querySelector("[data-launcher-mark]")).toBeNull();
  });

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
    expect(tooltipWords(back)).toBe(WORDS.header.back.title);
    expect(tooltipWords(back)).toContain("(Esc)");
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

  it("goes Back, the select tools (one stop), Hide marks, Float panel, then Hide panel, in that Tab order", () => {
    const { screen } = draw({ view: HEADER_INSTANCE });
    // jsdom's Tab doesn't walk a shadow root: the stops in document order, as the browser tabs through them.
    const stops = [...screen.shadow.querySelectorAll<HTMLElement>("button, [tabindex]")].filter((element) => element.tabIndex >= 0);
    expect(stops.map((stop) => stop.textContent)).toEqual(["All components", "Select one", "Hide marks", "Float panel", "Hide panel"]);
  });

  it("draws the select tools as one radio group, the mode checked, and picks the other", async () => {
    const user = userEvent.setup({ document });
    const { screen, onTool } = draw();
    const group = screen.getByRole("radiogroup", { name: "Select" });
    const [one, many] = [screen.getByRole("radio", { name: "Select one" }), screen.getByRole("radio", { name: "Select multiple" })];
    expect(group.contains(one) && group.contains(many)).toBe(true);
    expect(one.getAttribute("aria-checked")).toBe("true");
    expect(many.getAttribute("aria-checked")).toBe("false");
    expect(tooltipWords(many)).toBe(WORDS.header.tools.many.title);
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
    expect(tooltipWords(marks)).toBe(WORDS.header.marks.hide);
    await user.click(marks);
    expect(onMarks).toHaveBeenCalledTimes(1);
    cleanup();
    const hidden = draw({ marksHidden: true }).screen.getByRole("button", { name: "Hide marks" });
    expect(hidden.getAttribute("aria-pressed")).toBe("true");
    expect(tooltipWords(hidden)).toBe(WORDS.header.marks.show);
  });

  it("presses Float panel while the panel floats, one name and one glyph, its tooltip saying what a press does", async () => {
    const user = userEvent.setup({ document });
    const { screen, onDock } = draw();
    const dock = screen.getByRole("button", { name: "Float panel" });
    expect(dock.getAttribute("aria-pressed")).toBe("false");
    expect(tooltipWords(dock)).toBe("Float the panel over the page");
    const glyph = dock.querySelector("svg")?.outerHTML;
    await user.click(dock);
    expect(onDock).toHaveBeenCalledOnce();
    cleanup();
    const floating = draw({ dock: { floating: true } }).screen.getByRole("button", { name: "Float panel" });
    expect(floating.getAttribute("aria-pressed")).toBe("true");
    expect(tooltipWords(floating)).toBe("Dock the panel beside the page");
    expect(floating.querySelector("svg")?.outerHTML).toBe(glyph);
  });

  it("leaves Float panel out where the window is too narrow to dock", () => {
    const { screen } = draw({ dock: null });
    expect(screen.queryByRole("button", { name: "Float panel" })).toBeNull();
    expect(screen.shadow.querySelector("[data-dock]")).toBeNull();
  });

  it("moves focus on Float panel to Hide marks, never to Hide panel, as the window narrows past docking", () => {
    const { screen, header } = draw();
    act(() => screen.getByRole("button", { name: "Float panel" }).focus());
    screen.rerender(header({ dock: null }));
    expect(screen.shadow.activeElement?.textContent).toBe("Hide marks");
  });

  it("leaves focus where it is when the window narrows and Float panel didn't have it", () => {
    const { screen, header } = draw();
    act(() => screen.getByRole("button", { name: "Hide panel" }).focus());
    screen.rerender(header({ dock: null }));
    expect(screen.shadow.activeElement?.textContent).toBe("Hide panel");
    screen.rerender(header({ dock: { floating: false } }));
    act(() => (screen.shadow.activeElement as HTMLElement | null)?.blur());
    screen.rerender(header({ dock: null }));
    expect(screen.shadow.activeElement).toBeNull();
  });

  it("hides the panel through its callback", async () => {
    const user = userEvent.setup({ document });
    const { screen, onHide } = draw();
    await user.click(screen.getByRole("button", { name: "Hide panel" }));
    expect(onHide).toHaveBeenCalledTimes(1);
  });

  it("has no axe violations, idle and armed with the marks hidden and the panel floating", async () => {
    const { screen } = draw();
    expect(await axeViolations(screen.host)).toEqual([]);
    cleanup();
    const armed = draw({ view: HEADER_INSTANCE, mode: "many", armed: true, marksHidden: true, dock: { floating: true } }).screen;
    expect(await axeViolations(armed.host)).toEqual([]);
  });
});

describe("StatusStrip", () => {
  it("draws picking: its line, Esc cancels at its right in kbd, the dot hidden", async () => {
    const screen = renderInSurface(<StatusStrip view={STRIP_PICK_ONE} />);
    const strip = screen.shadow.querySelector("[data-strip]");
    expect(strip?.getAttribute("data-strip")).toBe("pick");
    expect(strip?.querySelector("[data-strip-text]")?.textContent).toBe("Click an Instance on the page");
    expect(strip?.querySelector("[data-strip-aside]")?.textContent).toBe("Esc cancels");
    expect(strip?.querySelector("kbd")?.textContent).toBe("Esc");
    expect(strip?.querySelector("[data-strip-detail]")).toBeNull();
    // The glyph is for the eye: hidden, so the strip reads as its words, the line and its aside apart.
    const glyph = strip?.querySelector("[data-strip-glyph]");
    expect(glyph?.getAttribute("aria-hidden")).toBe("true");
    expect(glyph?.querySelector('[data-dot="current"]')).not.toBeNull();
    expect(strip?.textContent).toBe("Click an Instance on the page Esc cancels");
    expect(await axeViolations(screen.host)).toEqual([]);
  });

  it("draws each kind with its own glyph: the dot picking, the windows covered, the struck eye with the marks hidden", () => {
    const glyph = (view: StripView) => {
      const screen = renderInSurface(<StatusStrip view={view} />);
      const svg = screen.shadow.querySelector("[data-strip-glyph] svg");
      cleanup();
      return svg?.innerHTML;
    };
    const covered = renderInSurface(<WindowsIcon size={18} />).shadow.querySelector("svg")?.innerHTML;
    const eyeOff = renderInSurface(<EyeOffIcon size={18} />).shadow.querySelector("svg")?.innerHTML;
    cleanup();
    expect(glyph(STRIP_PICK_MANY)).toBeUndefined();
    expect(glyph(STRIP_COVERED)).toBe(covered);
    expect(glyph(STRIP_MARKS_HIDDEN)).toBe(eyeOff);
  });

  it("draws a dialog under the panel with hold Alt at its right, its key in kbd", async () => {
    const screen = renderInSurface(<StatusStrip view={STRIP_COVERED} />);
    expect(screen.shadow.querySelector("[data-strip]")?.getAttribute("data-strip")).toBe("covered");
    expect(screen.shadow.querySelector("[data-strip-text]")?.textContent).toBe("A dialog runs under the panel");
    expect(screen.shadow.querySelector("[data-strip-aside]")?.textContent).toBe("hold Alt");
    expect(screen.shadow.querySelector("kbd")?.textContent).toBe("Alt");
    expect(await axeViolations(screen.host)).toEqual([]);
  });

  it("draws the marks hidden with no aside, what stays on its second line", async () => {
    const screen = renderInSurface(<StatusStrip view={STRIP_MARKS_HIDDEN} />);
    expect(screen.shadow.querySelector("[data-strip]")?.getAttribute("data-strip")).toBe("marks-hidden");
    expect(screen.shadow.querySelector("[data-strip-text]")?.textContent).toBe("Outlines are hidden on the page");
    expect(screen.shadow.querySelector("[data-strip-aside]")).toBeNull();
    expect(screen.shadow.querySelector("[data-strip-detail]")?.textContent).toBe("The selection stays.");
    expect(screen.shadow.querySelector("kbd")).toBeNull();
    expect(await axeViolations(screen.host)).toEqual([]);
  });

  it("keeps its region while it says nothing", () => {
    const screen = renderInSurface(<StatusStrip view={STRIP_PICK_ONE} />);
    screen.rerender(<StatusStrip view={null} />);
    expect(screen.shadow.querySelector("[data-strip-region]")).not.toBeNull();
    expect(screen.shadow.querySelector("[data-strip]")).toBeNull();
  });
});

describe("PanelHeader's CSS", () => {
  /** What the rules for a selector declare, outside forced colours. */
  const declared = (selector: string) =>
    Object.assign({}, ...styleRules(CSS).filter((rule) => !rule.forced && rule.selector === selector).map((rule) => rule.declares)) as Record<string, string>;

  it("sits in the patterns layer, written against attributes, its values the tokens'", () => {
    expectPatternCss(CSS);
    for (const step of ["title", "mono", "body", "small"]) expect(CSS).toContain(`var(--font-${step})`);
  });

  it("draws the tools as md boxes 4px apart, no divider between them", () => {
    const { screen } = draw();
    const tools = [...screen.shadow.querySelectorAll<HTMLElement>("[data-header-tools] [data-button]")];
    expect(tools.map((tool) => [tool.getAttribute("data-variant"), tool.getAttribute("data-size"), tool.hasAttribute("data-icon-only")])).toEqual(
      Array(5).fill(["tool", "md", true]),
    );
    // The select tools' group and the two toggles and Hide: nothing else sits among them.
    const row = [...screen.shadow.querySelector("[data-header-tools]")!.children];
    expect(row.map((child) => child.hasAttribute("data-select-tools") || child.hasAttribute("data-button"))).toEqual([true, true, true, true]);
    expect(declared("[data-header-tools]").gap).toBe("var(--space-xs)");
    expect(declared("[data-select-tools]").gap).toBe("var(--space-xs)");
    expect(declared("[data-select-tools]")["flex-wrap"]).toBe("nowrap");
    expect(declared("[data-select-tools]").background).toBeUndefined();
  });

  it("draws a focused tool's ring inside its box, so it never meets the next tool", () => {
    const { screen } = draw();
    const rule = declared("[data-header-tools] [data-button]:focus-visible");
    expect([rule["outline-offset"], rule["box-shadow"], rule["z-index"]]).toEqual(["-1px", "inset 0 0 0 4px var(--focus-halo)", undefined]);
    expect(screen.shadow.querySelectorAll("[data-header-tools] [data-button]")).toHaveLength(5);
  });

  it("grows the tiles and the tool boxes with the reader's text size, never under their token", () => {
    const least = (step: keyof typeof HEIGHT) => `max(var(--height-${step}), calc(var(--loupe-px) * ${HEIGHT[step]}))`;
    expect(declared("[data-header-capsule]")["min-height"]).toBe(least("lg"));
    expect(declared("[data-header-capsule]").height).toBeUndefined();
    expect(declared("[data-header-mark]").width).toBe(least("sm"));
    // The lens in it: 14px wide, a glyph's step, following the text size; its height from its own box.
    expect([declared("[data-header-mark] [data-lens]").width, declared("[data-header-mark] [data-lens]").height]).toEqual(["calc(var(--loupe-px) * 14)", "auto"]);
    expect([declared("[data-header-back]").width, declared("[data-header-back]").height]).toEqual([least("lg"), least("lg")]);
    expect(declared("[data-header-tools] [data-button]").height).toBe(least("md"));
    // Every scaled height in the file, these and any added: its number is its token's, so a step revalued can't leave
    // the larger text sizes on the old one.
    const scaled = [...CSS.matchAll(/max\(var\(--height-(\w+)\), calc\(var\(--loupe-px\) \* (\d+)\)\)/g)];
    expect(scaled.length).toBeGreaterThanOrEqual(6);
    expect(scaled.map(([, step, px]) => [step, Number(px)])).toEqual(scaled.map(([, step]) => [step, HEIGHT[step as keyof typeof HEIGHT]]));
    // And no token's height is scaled without that floor.
    expect(CSS.match(new RegExp(`calc\\(var\\(--loupe-px\\) \\* (${Object.values(HEIGHT).join("|")})\\)`, "g"))).toHaveLength(scaled.length);
    // A box keeps its width, so the tools never take more of the row.
    expect(declared("[data-header-tools] [data-button]").width).toBeUndefined();
  });

  it("cuts a capsule's one line of words short from its end, so the route goes first, then the name", () => {
    expect(declared("[data-header-capsule]")["white-space"]).toBe("nowrap");
    expect([declared("[data-header-words]").overflow, declared("[data-header-words]")["text-overflow"]]).toEqual(["hidden", "ellipsis"]);
    expect(declared("[data-header-words]")["min-width"]).toMatch(/^0(px)?$/);
    expect(declared("[data-header-tools]").flex).toMatch(/^(none|0 0 auto)$/);
  });

  it("draws the strip on Card, drawing no surface of its own, the picking dot in the colour of what is in hand", () => {
    const screen = renderInSurface(<StatusStrip view={STRIP_PICK_ONE} />);
    expect(screen.shadow.querySelector("[data-strip]")?.getAttribute("data-card")).toBe("plain");
    const strip = declared("[data-strip]");
    expect([strip.background, strip["border-radius"], strip["box-shadow"]]).toEqual([undefined, undefined, undefined]);
    expect(declared('[data-strip="pick"] [data-strip-glyph]').color).toBe("var(--select)");
  });

  it("draws the capsule's swatch in CanvasText under forced colours, after every rule that gives it its hue", () => {
    const { screen } = draw({ view: HEADER_INSTANCE });
    const swatch = screen.shadow.querySelector("[data-header-capsule] [data-swatch]")!;
    // The hue's rule beats Swatch's own `CanvasText`, being in the patterns layer. The forced one beats it in turn only
    // by coming after it at the same selector: so these two, in this order, are the only rules in header.css that
    // colour the swatch.
    const colouring = styleRules(CSS).filter((rule) => rule.declares.color !== undefined && swatch.matches(rule.selector));
    expect(colouring.map((rule) => [rule.selector, rule.forced, rule.declares.color?.toLowerCase()])).toEqual([
      ["[data-header-capsule] [data-swatch]", false, "var(--hue)"],
      ["[data-header-capsule] [data-swatch]", true, "canvastext"],
    ]);
  });

  it("draws a box on the armed tool alone, never on the mode at rest", () => {
    const rules = styleRules(CSS).filter((rule) => !rule.forced && /\[data-select-tool\]/.test(rule.selector));
    // Nothing keyed to the mode alone fills, inks or rings a tool.
    expect(rules.filter((rule) => rule.selector.includes("[data-checked]"))).toEqual([]);
    const armed = rules.find((rule) => rule.selector === "[data-select-tool][data-armed]");
    expect([armed?.declares.background, armed?.declares.color]).toEqual(["var(--select-wash)", "var(--select)"]);
    expect(rules.find((rule) => rule.selector === "[data-select-tool][data-armed]::after")?.declares["border-color"]).toBe("var(--select)");
  });

  it("travels the box only from one armed tool to the other, never from rest", async () => {
    const { screen, header } = draw();
    const group = screen.host.shadowRoot!.querySelector<HTMLElement>("[data-select-tools]")!;
    const moves: string[] = [];
    const watch = new MutationObserver((records) => {
      // The fill is set and taken away in one go where nothing animates (jsdom): each time it was set counts.
      for (const record of records) if (record.oldValue === null) moves.push("travel");
    });
    watch.observe(group, { attributes: true, attributeOldValue: true, attributeFilter: ["data-filling"] });
    // From rest, Select multiple pressed: the box appears on it.
    await act(async () => screen.rerender(header({ mode: "many", armed: true })));
    expect(moves).toEqual([]);
    // Armed, the other tool chosen: the box travels.
    await act(async () => screen.rerender(header({ mode: "one", armed: true })));
    expect(moves).toEqual(["travel"]);
    watch.disconnect();
  });

  it("keeps a border forced colours draw on the capsules, the armed ring, and no outline on the mode at rest", () => {
    const forced = forcedColorRules(CSS);
    const border = forced.find((rule) => rule.selector === "[data-header-capsule]");
    expect(border?.declares.border).toContain("solid transparent");
    expect(forced.find((rule) => rule.selector === "[data-select-tool][data-checked]:not([data-armed]):not(:focus-visible)")?.declares.outline).toBe("none");
    expect(forced.find((rule) => rule.selector === "[data-select-tool][data-armed]::after")?.declares["border-color"]?.toLowerCase()).toBe("highlight");
  });
});
