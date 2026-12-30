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
import { expectPatternCss, styleRules } from "../css.fixture.js";
import { GONE, IDENTITY, IDENTITY_LONG, NOT_GENERATED, TO_READ_PROPS, WORDS } from "../samples.js";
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
    expect(screen.getByText("Supported").getAttribute("data-tag-variant")).toBe("ok");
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

  it("says where it is written, after a file glyph, and its path and key on hover", () => {
    const screen = renderInSurface(<Identity words={WORDS.inspector} identity={IDENTITY} />);
    const where = screen.getByTestId("instance-id");
    expect([where.textContent, where.getAttribute("title"), where.getAttribute("data-id")]).toEqual([
      "member-row-menu.tsx:37 · use 2 of 3",
      IDENTITY.whereTitle,
      IDENTITY.id,
    ]);
    // The file glyph is decoration; the file and its line are one run of words.
    expect(where.querySelector("[data-icon]")?.getAttribute("aria-hidden")).toBe("true");
    expect(screen.getByText("member-row-menu.tsx:37 · use 2 of 3").parentElement).toBe(where);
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
    // Each a step further in than the last; the elbows are CSS, so the rows hold their buttons alone.
    const rows = [...inside.querySelectorAll("li")];
    expect(inside.querySelector("ol")?.style.getPropertyValue("--step-count")).toBe("2");
    expect(screen.getAllByRole("list").map((list) => list.getAttribute("role"))).toEqual(["list"]);
    expect(rows.map((row) => row.style.getPropertyValue("--depth"))).toEqual(["0", "1", "2"]);
    expect(rows.every((row) => row.children.length === 1)).toBe(true);
    await user.click(screen.getByRole("button", { name: "MemberRow" }));
    expect(onCrumb).toHaveBeenCalledWith("row");
  });

  it("keeps a long call site and long names whole, for the card to wrap", () => {
    const screen = renderInSurface(<Identity words={WORDS.inspector} identity={IDENTITY_LONG} />);
    expect(screen.getByTestId("instance-id").textContent).toBe("workspace-member-row-actions-menu.tsx:137 · use 2 of 3");
    expect(screen.getByRole("button", { name: "WorkspaceMemberRowActionsMenuWithInvitationControls" }).parentElement?.style.getPropertyValue("--depth")).toBe("2");
  });

  it("says when its component isn't generated, with the command that would read it, and no mark of its own", () => {
    const screen = renderInSurface(
      <Identity words={WORDS.inspector} identity={{ ...IDENTITY, status: NOT_GENERATED, notGenerated: { tag: NOT_GENERATED, command: "npx loupe generate", toReadProps: TO_READ_PROPS } }} />,
    );
    const block = screen.getByTestId("not-generated");
    expect(block.textContent).toBe("Not generated yet Run npx loupe generate from the repo root to read its props.");
    expect(block.querySelector("[data-identity-not-generated-title]")?.textContent).toBe("Not generated yet");
    // No chip, dot or glyph of its own: the verdict chip on the first line carries the warning.
    expect(block.querySelector("[data-tag-variant], [data-dot], [data-icon]")).toBeNull();
    // The one mark is the verdict chip's glyph.
    expect(screen.shadow.querySelectorAll("[data-identity-status] [data-tag-mark] [data-icon]")).toHaveLength(1);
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
    expect(screen.getByTestId("instance-id").textContent).toBe("member-row-menu.tsx:37");
    expect(screen.getByTestId("instance-id").querySelector("[data-icon]")).not.toBeNull();
    expect(screen.getByText("It shows here again when it mounts.").tagName).toBe("P");
    expect(screen.getByTestId("held-values").textContent).toBe('variant: "outline"');
    expect(screen.getAllByRole("list").map((list) => list.getAttribute("role"))).toEqual(["list"]);
    expect(screen.getByRole("button", { name: "Reset this Instance" }).parentElement?.hasAttribute("data-identity-actions")).toBe(true);
    expect(screen.queryByTestId("inside")).toBeNull();
  });

  it("passes axe, at the Inspector and once gone", async () => {
    const screen = renderInSurface(
      <>
        <Identity words={WORDS.inspector} identity={{ ...IDENTITY, notGenerated: { tag: NOT_GENERATED, command: "npx loupe generate", toReadProps: TO_READ_PROPS } }} />
        <Identity words={WORDS.inspector} identity={GONE} />
      </>,
    );
    expect(await axeViolations(screen.host)).toEqual([]);
  });
});

describe("Identity's CSS", () => {
  it("sits in the patterns layer, written against attributes, its values the tokens'", () => {
    expectPatternCss(CSS);
    for (const step of ["headline", "mono-small", "small", "meta", "body", "body-strong", "mono"]) expect(CSS).toContain(`var(--font-${step})`);
  });

  it("writes where it is in faint, at text's floor, and Inside on nest", () => {
    const drawn = (selector: string) => styleRules(CSS).find((rule) => rule.selector === selector)?.declares;
    expect(drawn("[data-identity-where]")?.color).toBe("var(--faint)");
    expect(drawn("[data-identity-inside]")?.background).toBe("var(--nest)");
  });

  it("draws each elbow as two borders in tree, in size(), stretched over a row that wraps", () => {
    const elbow = styleRules(CSS).find((rule) => rule.selector === "[data-identity-inside] li:not(:first-child)::before");
    expect(elbow?.forced).toBe(false);
    expect(CSS).toMatch(/border-inline-start: 1px solid var\(--tree\); border-block-end: 1px solid var\(--tree\); border-end-start-radius: calc\(var\(--loupe-px\) \* 3\);/);
    // Its foot is set from the row's middle, not by a height of its own.
    expect(CSS).toContain("inset-block: calc(var(--loupe-px) * 3) calc(50% - var(--loupe-px) * 2);");
    // In a deep tree the steps shrink to half the list between them; the elbow and its length follow the step.
    expect(CSS).toContain("--step: min(var(--loupe-px) * 13 + var(--space-xs), 50% / var(--step-count));");
    expect(CSS).toContain("padding-left: calc(var(--depth) * var(--step) + var(--space-xs));");
    expect(CSS).toContain("inset-inline-start: calc((var(--depth) - 1) * var(--step) + var(--space-xs));");
    expect(CSS).toContain("width: calc(var(--step) - var(--space-xs) - var(--loupe-px));");
  });

  it("flows the change numbers after the name's last word, and keeps a name with none a block", () => {
    expect(CSS).toMatch(/\[data-identity-name\] \{ display: inline;/);
    expect(CSS).toMatch(/\[data-identity-name\]:only-child \{ display: block; \}/);
    expect(CSS).toMatch(/\[data-identity-headline\] \[data-keys\] \{ flex-wrap: wrap;/);
  });
});
