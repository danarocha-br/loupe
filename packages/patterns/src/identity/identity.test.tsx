// @vitest-environment jsdom
// Identity, by role, inside a real shadow root (ADR 0003): where it is written, with the
// verdict at its right; the name as the view's level-2 heading, which takes focus, its change
// numbers at the end of its line;
// only the exceptions; the view's actions in their place; and the Instances it is inside,
// each a button that selects it. Back and the component are the header's.

import { userEvent } from "@testing-library/user-event";
import { createRef } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { axeViolations, cleanup, renderInSurface } from "../testing.fixture.js";
import { expectPatternCss } from "../css.fixture.js";
import { GONE, IDENTITY, NOT_GENERATED, WORDS } from "../samples.js";
import { Identity } from "./identity.js";
import CSS from "./identity.css?inline";

afterEach(cleanup);

describe("Identity", () => {
  it("names what is selected: where it is written first, the verdict at its right, then the name as the heading", () => {
    const heading = createRef<HTMLHeadingElement>();
    const screen = renderInSurface(<Identity words={WORDS.inspector} heading={heading} nameLang="pt-BR" identity={IDENTITY} />);
    // Back and the component are the header's now.
    expect(screen.queryByRole("button", { name: "All components" })).toBeNull();
    const title = screen.shadow.querySelector("[data-identity-title]")!;
    expect(title.firstElementChild).toBe(screen.getByTestId("instance-id"));
    expect(title.lastElementChild?.contains(screen.getByText("Supported"))).toBe(true);
    expect(screen.getByText("Supported").getAttribute("data-tag-look")).toBe("ok");
    const name = screen.getByRole("heading", { level: 2, name: "Remove Caio from the workspace" });
    expect([name.getAttribute("lang"), name.tabIndex, name.hasAttribute("data-view-heading")]).toEqual(["pt-BR", -1, true]);
    expect(heading.current).toBe(name);
  });

  it("ends the headline's line with its change numbers, beside the heading and not in its name", () => {
    const screen = renderInSurface(<Identity words={WORDS.inspector} identity={IDENTITY} />);
    const name = screen.getByRole("heading", { level: 2, name: "Remove Caio from the workspace" });
    const headline = name.parentElement!;
    // The line takes its direction from the name it holds, so an app's right-to-left one reads as it did.
    expect([headline.hasAttribute("data-identity-headline"), headline.getAttribute("dir"), name.hasAttribute("dir")]).toEqual([true, "auto", false]);
    const numbers = screen.getAllByRole("img");
    expect(numbers.map((badge) => badge.getAttribute("aria-label"))).toEqual(["Change 1", "Change 2", "Change 3"]);
    expect(numbers.every((badge) => headline.contains(badge) && !name.contains(badge) && badge.hasAttribute("data-badge"))).toBe(true);
    expect(headline.textContent).toBe("Remove Caio from the workspace 123");
    expect(screen.shadow.querySelector("[data-identity-status] [role=img]")).toBeNull();
    cleanup();
    const bare = renderInSurface(<Identity words={WORDS.inspector} identity={{ ...IDENTITY, keys: [] }} />);
    expect(bare.shadow.querySelector("[data-identity-headline]")?.textContent).toBe("Remove Caio from the workspace");
  });

  it("says where it is written, its line set apart, and its path and key on hover", () => {
    const screen = renderInSurface(<Identity words={WORDS.inspector} identity={IDENTITY} />);
    const where = screen.getByTestId("instance-id");
    expect([where.textContent, where.getAttribute("title"), where.getAttribute("data-id")]).toEqual([
      "member-row-menu.tsx:37 · use 2 of 3",
      IDENTITY.whereTitle,
      IDENTITY.id,
    ]);
    expect(screen.getByText(":37 · use 2 of 3").hasAttribute("data-identity-line")).toBe(true);
  });

  it("says only the exceptions: its tags and the scopes acting on it", () => {
    const screen = renderInSurface(<Identity words={WORDS.inspector} identity={IDENTITY} />);
    expect(screen.getByTestId("chips").textContent).toBe("Not visible now" + "Also in All on page");
    cleanup();
    const bare = renderInSurface(<Identity words={WORDS.inspector} identity={{ ...IDENTITY, tags: [], chips: [] }} />);
    expect(bare.queryByTestId("chips")).toBeNull();
  });

  it("lists the Instances it is inside, outermost first, each a button that selects it", async () => {
    const user = userEvent.setup({ document });
    const onCrumb = vi.fn();
    const screen = renderInSurface(<Identity words={WORDS.inspector} onCrumb={onCrumb} identity={IDENTITY} />);
    const inside = screen.getByTestId("inside");
    expect(inside.textContent?.startsWith("Inside")).toBe(true);
    const crumbs = [...inside.querySelectorAll("button")].map((button) => button.textContent);
    expect(crumbs).toEqual(["MembersList", "MemberRow", "MemberRowMenu"]);
    await user.click(screen.getByRole("button", { name: "MemberRow" }));
    expect(onCrumb).toHaveBeenCalledWith("row");
  });

  it("warns when its component isn't generated, with the command that would read it", () => {
    const screen = renderInSurface(
      <Identity words={WORDS.inspector} identity={{ ...IDENTITY, notGenerated: { tag: NOT_GENERATED, command: "npx loupe generate" } }} />,
    );
    expect(screen.getByTestId("not-generated").textContent).toBe("Not generated yet Run npx loupe generate from the repo root to read its props.");
  });

  it("places the view's actions, and heads a gone Instance with what it still holds", () => {
    const screen = renderInSurface(
      <Identity
        words={WORDS.inspector}
        nameLang="pt-BR"
        identity={{ ...GONE, note: "It shows here again when it mounts.", held: ['variant: "outline"'] }}
        actions={<button type="button">Reset this Instance</button>}
      />,
    );
    // Its component's name, Loupe's word: not read in the app's language.
    expect([screen.getByRole("heading", { level: 2 }).textContent, screen.getByRole("heading", { level: 2 }).getAttribute("lang")]).toEqual(["Button", null]);
    expect(screen.getByText("Not on the page now").querySelector("[data-tag-mark] [data-dot]")?.getAttribute("data-dot")).toBe("off");
    expect(screen.getByTestId("instance-id").querySelector("svg")).toBeNull();
    expect(screen.getByText("It shows here again when it mounts.").tagName).toBe("P");
    expect(screen.getByTestId("held-values").textContent).toBe('variant: "outline"');
    expect(screen.getByRole("button", { name: "Reset this Instance" }).parentElement?.hasAttribute("data-identity-actions")).toBe(true);
    expect(screen.queryByTestId("inside")).toBeNull();
  });

  it("passes axe, at the Inspector and once gone", async () => {
    const screen = renderInSurface(
      <>
        <Identity words={WORDS.inspector} identity={{ ...IDENTITY, notGenerated: { tag: NOT_GENERATED, command: "npx loupe generate" } }} />
        <Identity words={WORDS.inspector} identity={GONE} />
      </>,
    );
    expect(await axeViolations(screen.host)).toEqual([]);
  });
});

describe("Identity's CSS", () => {
  it("sits in the patterns layer, written against attributes, its values the tokens'", () => {
    expectPatternCss(CSS);
    for (const step of ["headline", "mono-small", "small"]) expect(CSS).toContain(`var(--font-${step})`);
  });

  it("flows the change numbers after the name's last word, and keeps a name with none a block", () => {
    expect(CSS).toMatch(/\[data-identity-name\] \{ display: inline;/);
    expect(CSS).toMatch(/\[data-identity-name\]:only-child \{ display: block; \}/);
    expect(CSS).toMatch(/\[data-identity-headline\] \[data-keys\] \{ flex-wrap: wrap;/);
  });
});
