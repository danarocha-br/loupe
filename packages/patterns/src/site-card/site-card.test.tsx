// @vitest-environment jsdom
// SiteCard, by role, inside a real shadow root (ADR 0003): the card a button named for its
// call site and what it shows, a dot a button per Instance; each picks through its
// callback, and pointing outlines the call site, or the one Instance under a dot.

import { userEvent } from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { axeViolations, cleanup, renderInSurface, tooltipWords } from "../testing.fixture.js";
import { expectPatternCss, styleRules } from "../css.fixture.js";
import { BUTTON_GROUP, MENU_ITEM_GROUP } from "../samples.js";
import { SiteCard } from "./site-card.js";
import CSS from "./site-card.css?inline";

afterEach(cleanup);

const SITE = BUTTON_GROUP.sites[0] as (typeof BUTTON_GROUP.sites)[number];

function draw(site = SITE) {
  const calls = { onSite: vi.fn(), onInstance: vi.fn(), onHover: vi.fn() };
  const screen = renderInSurface(<SiteCard site={site} {...calls} />);
  return { screen, ...calls };
}

describe("SiteCard", () => {
  it("is a button named for its call site and what its Instances show, then a button per Instance", () => {
    const { screen } = draw();
    const names = screen.getAllByRole("button").map((button) => button.getAttribute("aria-label"));
    expect(names).toEqual([
      "Inspect member-row-menu.tsx:37: Actions for Ana Souza, Actions for Bia Costa +2",
      "Inspect Actions for Ana Souza",
      "Inspect Actions for Bia Costa",
      "Inspect Actions for Caio Prado",
      "Inspect Actions for Dani Reis",
    ]);
    expect(screen.getByText("member-row-menu.tsx:37")).toBeTruthy();
    expect(tooltipWords(screen.getByRole("button", { name: "Inspect Actions for Ana Souza" }))).toBe("Actions for Ana Souza");
  });

  it("picks the call site from the card and one Instance from its dot", async () => {
    const user = userEvent.setup({ document });
    const { screen, onSite, onInstance } = draw();
    await user.click(screen.getByRole("button", { name: /^Inspect member-row-menu/ }));
    expect(onSite).toHaveBeenCalledWith(SITE);
    await user.click(screen.getByRole("button", { name: "Inspect Actions for Caio Prado" }));
    expect(onInstance).toHaveBeenCalledWith("caio");
  });

  it("draws each Instance's button as a small filled Dot, hidden from assistive technology", () => {
    const { screen } = draw();
    for (const { inspect } of SITE.instances) {
      const dot = screen.getByRole("button", { name: inspect }).querySelector("[data-dot]");
      expect(dot?.getAttribute("data-dot")).toBe("current");
      expect(dot?.hasAttribute("data-small")).toBe(true);
      expect(dot?.getAttribute("aria-hidden")).toBe("true");
    }
  });

  it("outlines the whole call site under the pointer, and only its Instance under a dot", async () => {
    const user = userEvent.setup({ document });
    const { screen, onHover } = draw();
    await user.hover(screen.getByRole("button", { name: /^Inspect member-row-menu/ }));
    expect(onHover).toHaveBeenLastCalledWith(SITE.ids);
    await user.hover(screen.getByRole("button", { name: "Inspect Actions for Bia Costa" }));
    expect(onHover).toHaveBeenLastCalledWith(["bia"]);
    await user.unhover(screen.getByRole("button", { name: "Inspect Actions for Bia Costa" }));
    expect(onHover).toHaveBeenLastCalledWith([]);
  });

  it("marks a call site no Override can reach with the eye", () => {
    const { screen } = draw(MENU_ITEM_GROUP.sites[0]);
    expect(screen.shadow.querySelector("[data-site-names] [data-icon]")).not.toBeNull();
    cleanup();
    const supported = draw();
    expect(supported.screen.shadow.querySelector("[data-site-names] [data-icon]")).toBeNull();
  });

  it("has no axe violations", async () => {
    const { screen } = draw();
    expect(await axeViolations(screen.host)).toEqual([]);
  });
});

describe("SiteCard's CSS", () => {
  const declares = (selector: string) => styleRules(CSS).find((rule) => rule.selector === selector)?.declares;

  it("sits in the patterns layer, written against attributes, its values the tokens'", () => {
    expectPatternCss(CSS);
  });

  it("gives each dot the row's hue as its button's colour, which a current Dot fills with", () => {
    expect(declares("[data-site-dots] button")?.color).toBe("var(--hue)");
  });

  // jsdom lays nothing out, so these hold what the targets' split between neighbouring dots rests on.
  it("ends each dot's target halfway to its neighbours, and lays its own cell over every target's reach", () => {
    const button = declares("[data-site-dots] button");
    const cell = declares("[data-site-dots] button::before");
    const reach = declares("[data-site-dots] button::after");
    expect(declares("[data-site-dots]")).toMatchObject({ gap: "var(--space-xs)", isolation: "isolate" });
    expect(cell).toMatchObject({ content: '""', position: "absolute", inset: "calc(var(--space-xs) / -2)", "z-index": "1" });
    expect(reach).toMatchObject({ content: '""', position: "absolute", inset: "-7px calc(var(--space-xs) / -2)" });
    expect(reach?.["z-index"]).toBeUndefined();
    // The targets hang from the button, which stacks nothing: a z-index on it would trap its cell under a later reach.
    expect(button?.position).toBe("relative");
    expect(button?.["z-index"]).toBeUndefined();
  });
});
