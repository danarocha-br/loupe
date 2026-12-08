// @vitest-environment jsdom
// Copy Proposal's parts, by role, inside a real shadow root (ADR 0003): the copy button,
// round and split, in each state, the details' form, a refused copy's card, and the toast. Each draws and
// calls back; the copy, its state and its timers are the view's (copy.test.tsx).

import { act, type ReactNode, useRef } from "react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { axeViolations, cleanup, renderInSurface, tooltipWords } from "../testing.fixture.js";
import { expectPatternCss, styleRules } from "../css.fixture.js";
import { CheckIcon, CopyIcon, PersonIcon, Popover, PopoverPanel, TypeIcon, WarningIcon } from "@loupe/ui";
import { COPIED_TITLE, REFUSED, WORDS } from "../samples.js";
import { CopySplit, type CopySplitProps, CopyToast, DetailsForm, type DetailsFormProps, NotCopied } from "./copy-flow.js";
import CSS from "./copy-flow.css?inline";

afterEach(cleanup);

type SplitProps = Partial<CopySplitProps> & {
  /** The details stand open: the Popover the split is drawn in. */
  detailsOpen?: boolean;
  /** What the chevron asks of that Popover. */
  askDetails?(open: boolean): void;
};

/** The split as the view draws it: inside the details' Popover, whose trigger its chevron is. */
function Split({ detailsOpen = false, askDetails = () => {}, ...props }: SplitProps) {
  const footer = useRef<HTMLDivElement>(null);
  return (
    <Popover open={detailsOpen} onOpenChange={askDetails}>
      <div ref={footer}>
        <CopySplit state="idle" busy={false} nothingToCopy={null} open={false} words={WORDS.copy} onCopy={() => {}} {...props} />
      </div>
      <PopoverPanel anchor={footer}>
        <p>The details</p>
      </PopoverPanel>
    </Popover>
  );
}

function split(props: SplitProps = {}) {
  const calls = { onCopy: vi.fn(), askDetails: vi.fn() };
  const screen = renderInSurface(<Split {...calls} {...props} />);
  return { screen, ...calls };
}

/** A button's name: its `aria-label`, its tooltip's words where they name it, else its text. */
const buttonName = (button: HTMLElement) => button.getAttribute("aria-label") ?? (button.hasAttribute("aria-labelledby") ? tooltipWords(button) : button.textContent);

describe("CopySplit", () => {
  it("copies from its main half, and opens the details from its chevron", async () => {
    const user = userEvent.setup({ document });
    const { screen, onCopy, askDetails } = split();
    const main = screen.getByRole("button", { name: "Copy Proposal" });
    expect(tooltipWords(main)).toBe(WORDS.copy.mainTitle);
    await user.click(main);
    expect(onCopy).toHaveBeenCalledTimes(1);
    const chevron = screen.getByRole("button", { name: "Copy with details" });
    expect(chevron.getAttribute("aria-haspopup")).toBe("dialog");
    expect(chevron.getAttribute("aria-expanded")).toBe("false");
    await user.click(chevron);
    expect(askDetails.mock.calls).toEqual([[true]]);
  });

  it("is the details' trigger only inside their Popover: alone, a plain button", () => {
    const screen = renderInSurface(<CopySplit state="idle" busy={false} nothingToCopy={null} open={false} words={WORDS.copy} onCopy={() => {}} />);
    const chevron = screen.getByRole("button", { name: "Copy with details" });
    expect(chevron.hasAttribute("aria-expanded")).toBe(false);
  });

  it("keeps one name in both drawings, round and split, and shows the split's words only in it", () => {
    for (const open of [false, true]) {
      const { screen } = split({ open });
      const main = screen.getByRole("button", { name: "Copy Proposal" });
      // The name is the state's words; the split's own words start it (WCAG 2.5.3).
      expect(main.getAttribute("aria-label")).toBe(WORDS.copy.idle);
      expect(main.querySelector("[data-copy-words]")?.textContent).toBe(WORDS.copy.idleSeen);
      expect(WORDS.copy.idle.startsWith(WORDS.copy.idleSeen)).toBe(true);
      // The round drawing is Button's primary lg round icon-only look.
      expect([main.getAttribute("data-look"), main.getAttribute("data-size")]).toEqual(["primary", "lg"]);
      expect([main.hasAttribute("data-round"), main.hasAttribute("data-icon-only")]).toEqual([true, true]);
      expect(screen.shadow.querySelector("[data-copy-split]")?.hasAttribute("data-open")).toBe(open);
      cleanup();
    }
  });

  it("takes focus on a press, which WebKit doesn't give a tapped button, so the split opens where nothing hovers", () => {
    const { screen, onCopy } = split();
    const main = screen.getByRole("button", { name: "Copy Proposal" });
    // A click with no pointer's focus before it, as a tap in WebKit is.
    act(() => main.click());
    expect(screen.shadow.activeElement).toBe(main);
    expect(onCopy).toHaveBeenCalledTimes(1);
    // Focus already here (as the keyboard leaves it before Enter) is left alone, its ring with it.
    const focus = vi.spyOn(main, "focus");
    act(() => main.click());
    expect(focus).not.toHaveBeenCalled();
    expect(onCopy).toHaveBeenCalledTimes(2);
  });

  it("keeps focus within it on a press of the chevron, and from outside leaves a press to the browser", () => {
    const { screen, askDetails } = split();
    const main = screen.getByRole("button", { name: "Copy Proposal" });
    const chevron = screen.getByRole("button", { name: "Copy with details" });
    const press = () => new MouseEvent("mousedown", { bubbles: true, cancelable: true, composed: true });
    act(() => main.focus());
    const within = press();
    chevron.dispatchEvent(within);
    expect(within.defaultPrevented).toBe(true);
    expect(screen.shadow.activeElement).toBe(main);
    // From outside, a press focuses as the browser does: a mouse brings no focus ring.
    act(() => main.blur());
    const outside = press();
    chevron.dispatchEvent(outside);
    expect(outside.defaultPrevented).toBe(false);
    // Either way the click lands on the chevron.
    act(() => chevron.click());
    expect(askDetails.mock.calls).toEqual([[true]]);
  });

  it("changes only its glyph with its state: the copy icon, a tick, a warning", () => {
    const glyph = (icon: ReactNode) => {
      const drawn = renderInSurface(<>{icon}</>);
      const svg = drawn.shadow.querySelector("svg")?.outerHTML;
      cleanup();
      return svg;
    };
    const glyphs = { idle: glyph(<CopyIcon size={16} />), copied: glyph(<CheckIcon size={16} />), failed: glyph(<WarningIcon size={16} />) };
    for (const state of ["idle", "copied", "failed"] as const) {
      const { screen } = split({ state });
      const main = screen.getByRole("button", { name: WORDS.copy[state] });
      expect(main.querySelector("svg")?.outerHTML).toBe(glyphs[state]);
      // The same ink in every state: no state colours the button.
      expect(main.getAttribute("data-look")).toBe("primary");
      cleanup();
    }
  });

  it("says each state on its main half, and on its chevron whether the details stand open, and where", () => {
    const { screen } = split({ state: "copied", detailsOpen: true });
    expect(screen.getByRole("button", { name: "Copied" })).toBeTruthy();
    const chevron = screen.getByRole("button", { name: "Copy with details" });
    expect(chevron.getAttribute("aria-expanded")).toBe("true");
    expect(chevron.getAttribute("aria-controls")).toBe(screen.getByRole("dialog", { name: "Copy with details" }).id);
    screen.rerender(<Split state="failed" open />);
    expect(screen.getByRole("button", { name: "Not copied" })).toBeTruthy();
    expect(screen.shadow.querySelector("[data-copy-split]")?.getAttribute("data-state")).toBe("failed");
  });

  it("keeps both halves focusable but off with nothing to copy, saying so, and says a copy out on the split", async () => {
    const user = userEvent.setup({ document });
    const { screen, onCopy, askDetails } = split({ nothingToCopy: WORDS.footer.nothingToCopy, busy: true });
    const main = screen.getByRole("button", { name: "Copy Proposal", description: WORDS.footer.nothingToCopy });
    const chevron = screen.getByRole("button", { name: "Copy with details", description: WORDS.footer.nothingToCopy });
    for (const button of [main, chevron]) {
      expect(button.getAttribute("aria-disabled")).toBe("true");
      expect((button as HTMLButtonElement).disabled).toBe(false);
      await user.click(button);
    }
    expect(onCopy).not.toHaveBeenCalled();
    expect(askDetails).not.toHaveBeenCalled();
    main.focus();
    expect(screen.shadow.activeElement).toBe(main);
    expect(screen.shadow.querySelector("[data-copy-split]")?.getAttribute("aria-busy")).toBe("true");
    expect(await axeViolations(screen.host)).toEqual([]);
  });

  it("has no axe violations in any state", async () => {
    for (const state of ["idle", "copied", "failed"] as const) {
      const { screen } = split({ state });
      expect(await axeViolations(screen.host)).toEqual([]);
      cleanup();
    }
  });
});

function form(props: Partial<DetailsFormProps> = {}) {
  const calls = { onTitle: vi.fn(), onDesigner: vi.fn(), onSubmit: vi.fn() };
  const screen = renderInSurface(<DetailsForm title={COPIED_TITLE} designer="" missing={false} busy={false} words={WORDS.copy} {...calls} {...props} />);
  return { screen, ...calls };
}

describe("DetailsForm", () => {
  it("asks for a title and an optional designer, and hands each edit back", async () => {
    const user = userEvent.setup({ document });
    const { screen, onTitle, onDesigner } = form();
    const title = screen.getByRole("textbox", { name: "Title" }) as HTMLInputElement;
    expect(title.value).toBe(COPIED_TITLE);
    expect(title.required).toBe(true);
    const designer = screen.getByRole("textbox", { name: "Designer optional" }) as HTMLInputElement;
    expect(designer.placeholder).toBe(WORDS.copy.designerHint);
    await user.type(designer, "D");
    expect(onDesigner).toHaveBeenLastCalledWith("D");
    await user.type(title, "!");
    expect(onTitle).toHaveBeenLastCalledWith(`${COPIED_TITLE}!`);
  });

  it("draws Paper 7a's glyph beside each section, from the icon set, for the eye alone", async () => {
    const drawn = (icon: ReactNode) => {
      const view = renderInSurface(<>{icon}</>);
      const svg = view.shadow.querySelector("svg")?.outerHTML;
      cleanup();
      return svg;
    };
    const expected = [drawn(<TypeIcon size={18} />), drawn(<PersonIcon size={18} />)];
    const { screen } = form();
    const parts = [...screen.shadow.querySelectorAll("[data-copy-part]")];
    expect(parts).toHaveLength(2);
    parts.forEach((part, index) => {
      const glyph = part.querySelector("[data-copy-glyph]") as HTMLElement;
      // Hidden from assistive tech, and first in its section, before its field.
      expect(glyph.getAttribute("aria-hidden")).toBe("true");
      expect(glyph.querySelector("svg")?.outerHTML).toBe(expected[index]);
      expect(glyph.nextElementSibling?.hasAttribute("data-copy-field")).toBe(true);
    });
    // Nothing of them is in the tree: no image, and the fields keep their own names.
    expect(screen.queryByRole("img")).toBeNull();
    expect(screen.getByRole("textbox", { name: "Title" })).toBeTruthy();
    expect(screen.getByRole("textbox", { name: "Designer optional" })).toBeTruthy();
    expect(await axeViolations(screen.host)).toEqual([]);
  });

  it("submits from its button or Enter, without leaving the page", async () => {
    const user = userEvent.setup({ document });
    const { screen, onSubmit } = form();
    await user.click(screen.getByRole("button", { name: "Copy with these details" }));
    await user.type(screen.getByRole("textbox", { name: "Title" }), "{Enter}");
    expect(onSubmit).toHaveBeenCalledTimes(2);
  });

  it("says a missing title under its field, and describes the field with it", async () => {
    const { screen } = form({ title: "", missing: true });
    const title = screen.getByRole("textbox", { name: "Title" });
    expect(screen.getByText(WORDS.copy.titleMissing).hasAttribute("data-field-error")).toBe(true);
    expect(await axeViolations(screen.host)).toEqual([]);
    expect(title.getAttribute("aria-invalid")).toBe("true");
  });

  it("has no axe violations", async () => {
    const { screen } = form({ busy: true });
    expect(screen.getByRole("button", { name: "Copy with these details" }).getAttribute("aria-disabled")).toBe("true");
    expect(await axeViolations(screen.host)).toEqual([]);
  });
});

describe("NotCopied", () => {
  const said = WORDS.copy.notCopiedText(REFUSED.reason, true);

  it("is a card: its heading, why and its tag; the Proposal to copy by hand; Try again, Select all and its close", async () => {
    const user = userEvent.setup({ document });
    const onRetry = vi.fn();
    const onClose = vi.fn();
    const screen = renderInSurface(<NotCopied said={said} text={REFUSED.text} busy={false} words={WORDS.copy} onRetry={onRetry} onClose={onClose} />);
    const card = screen.shadow.querySelector("[data-not-copied]") as HTMLElement;
    expect(card.hasAttribute("data-card")).toBe(true);
    const heading = screen.getByRole("heading", { level: 3, name: WORDS.copy.notCopied });
    // Focusable for the view to move focus to, out of the Tab order.
    expect(heading.getAttribute("tabindex")).toBe("-1");
    expect(screen.getByText(said).tagName).toBe("P");
    expect(screen.getByText(WORDS.copy.notCopiedTag).hasAttribute("data-tag-look")).toBe(true);
    expect(screen.getByRole("heading", { level: 4, name: WORDS.copy.byHand })).toBeTruthy();
    // In reading order: the heading, its tag, why; then the text by hand (its field's hidden name first), Try again, Select all, and the ×.
    expect(card.textContent).toBe(`${WORDS.copy.notCopied}${WORDS.copy.notCopiedTag}${said}${WORDS.copy.byHand}${WORDS.copy.proposal}${REFUSED.text}${WORDS.copy.retry}${WORDS.copy.selectAll}`);
    expect(screen.getAllByRole("button").map(buttonName)).toEqual([WORDS.copy.retry, WORDS.copy.selectAll, WORDS.copy.closeCard]);
    const text = screen.getByRole("textbox", { name: "The Proposal" }) as HTMLTextAreaElement;
    expect(text.readOnly).toBe(true);
    expect(text.value).toBe(REFUSED.text);
    await user.click(screen.getByRole("button", { name: "Select all" }));
    expect(screen.shadow.activeElement).toBe(text);
    expect([text.selectionStart, text.selectionEnd]).toEqual([0, REFUSED.text.length]);
    await user.click(screen.getByRole("button", { name: "Try again" }));
    expect(onRetry).toHaveBeenCalledTimes(1);
    const close = screen.getByRole("button", { name: WORDS.copy.closeCard });
    expect(tooltipWords(close)).toBe(WORDS.copy.closeCard);
    await user.click(close);
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(await axeViolations(screen.host)).toEqual([]);
  });

  it("reads its tag right after the heading, before why, though the line draws it at the heading's end", () => {
    const screen = renderInSurface(<NotCopied said={said} text={REFUSED.text} busy={false} words={WORDS.copy} onRetry={() => {}} onClose={() => {}} />);
    const heading = screen.getByRole("heading", { level: 3, name: WORDS.copy.notCopied });
    const tag = screen.getByText(WORDS.copy.notCopiedTag);
    const why = screen.getByText(said);
    const follows = (before: Node, after: Node) => Boolean(before.compareDocumentPosition(after) & Node.DOCUMENT_POSITION_FOLLOWING);
    expect(follows(heading, tag)).toBe(true);
    expect(follows(tag, why)).toBe(true);
    // The three are siblings in one lane, so what is drawn where is the CSS's, not the markup's: no `order` moves any.
    expect([heading, tag, why].map((node) => node.parentElement?.hasAttribute("data-not-copied-why"))).toEqual([true, true, true]);
    const rules = styleRules(CSS).filter((rule) => rule.selector.startsWith("[data-not-copied-why]"));
    expect(rules.filter((rule) => rule.declares.order !== undefined)).toEqual([]);
  });

  it("offers only another try, and its close, when the Proposal wasn't built", async () => {
    const screen = renderInSurface(<NotCopied said={REFUSED.reason} text="" busy words={WORDS.copy} onRetry={() => {}} onClose={() => {}} />);
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(screen.queryByRole("heading", { level: 4 })).toBeNull();
    expect(screen.getAllByRole("button").map(buttonName)).toEqual(["Try again", WORDS.copy.closeCard]);
    expect(screen.getByRole("button", { name: "Try again" }).getAttribute("aria-disabled")).toBe("true");
    expect(screen.shadow.querySelector("[data-copy-actions]")?.hasAttribute("data-alone")).toBe(true);
    expect(await axeViolations(screen.host)).toEqual([]);
  });
});

describe("CopyToast", () => {
  it("shows what went on Bar, the ok badge first, the title isolated, and stays out of the accessibility tree", async () => {
    const screen = renderInSurface(<CopyToast title={COPIED_TITLE} words={WORDS.copy} />);
    const toast = screen.shadow.querySelector("[data-copy-toast]") as HTMLElement;
    expect(toast.hasAttribute("data-bar")).toBe(true);
    expect(toast.getAttribute("aria-hidden")).toBe("true");
    expect(toast.querySelector("[data-bar-lead] [data-bar-ok]")).not.toBeNull();
    expect(toast.querySelector("[data-bar-title]")?.textContent).toBe(`Copied “${COPIED_TITLE}”`);
    expect(toast.querySelector("bdi")?.textContent).toBe(COPIED_TITLE);
    expect(toast.querySelector("[data-bar-detail]")?.textContent).toBe(WORDS.copy.pasteIt);
    // No action: nothing on it to reach, so its 4 seconds take nothing away (WCAG 2.2.1).
    expect(toast.querySelector("[data-bar-action], button")).toBeNull();
    expect(await axeViolations(screen.host)).toEqual([]);
  });

  it("leaving, is marked so and reached by nothing", () => {
    const screen = renderInSurface(<CopyToast title={COPIED_TITLE} leaving words={WORDS.copy} />);
    const toast = screen.shadow.querySelector("[data-copy-toast]") as HTMLElement;
    expect(toast.hasAttribute("data-leaving")).toBe(true);
    expect(toast.hasAttribute("inert")).toBe(true);
    expect(toast.getAttribute("aria-hidden")).toBe("true");
  });

  it("says in words what the toast shows, for the announcer", () => {
    expect(WORDS.copy.copiedText(COPIED_TITLE)).toBe(`Copied “${COPIED_TITLE}”. ${WORDS.copy.pasteIt}.`);
  });
});

describe("Copy Proposal's CSS", () => {
  it("sits in the patterns layer, written against attributes, its values the tokens'", () => {
    expectPatternCss(CSS);
    expect(CSS).toContain("@keyframes loupe-toast-in");
  });

  it("at rest folds the chevron away from the eye alone, so Tab still reaches it", () => {
    const rules = styleRules(CSS);
    // One rest drawing where a pointer can hover and one where none can: a tap leaves no hover behind.
    const folded = rules.filter((rule) => rule.selector.startsWith("[data-copy-split]:not(") && rule.declares["grid-template-columns"] === "auto 0px 0px");
    expect(folded.map((rule) => rule.selector.includes(":hover")).sort()).toEqual([false, true]);
    for (const rule of folded) {
      expect(rule.selector).toContain(":focus-within");
      expect(rule.selector).toContain("[data-open]");
    }
    // Its words hide with their lane, so the round button's tree is its name alone.
    for (const rule of folded) {
      const words = rules.find((other) => other.selector === `${rule.selector} [data-copy-words]`);
      expect(words?.declares.visibility).toBe("hidden");
    }
    // Its lanes run to 0 inside a pill that clips them: the chevron isn't hidden, so Tab reaches it.
    expect(rules.find((rule) => rule.selector === "[data-copy-split]")?.declares.overflow).toBe("clip");
    for (const rule of rules.filter((rule) => rule.selector.includes("[data-copy-details]"))) {
      expect(rule.declares.display).not.toBe("none");
      expect(rule.declares.visibility).toBeUndefined();
    }
  });

  it("eases its width open over land and shut over the drawer, and snaps under reduced motion", () => {
    const rules = styleRules(CSS);
    expect(rules.find((rule) => rule.selector === "[data-copy-split]")?.declares.transition).toBe(
      "grid-template-columns var(--duration-close) var(--ease-land)",
    );
    for (const rule of rules.filter((rule) => rule.declares["grid-template-columns"] === "auto 0px 0px")) {
      expect(rule.declares["transition-duration"]).toBe("var(--duration-open)");
      expect(rule.declares["transition-timing-function"]).toBe("var(--ease-drawer)");
    }
    // Snapped, the hover's wash still fades: it is the first of the main half's transitions, so it keeps the first duration.
    expect(CSS).toMatch(/@media \(prefers-reduced-motion: reduce\)\s*\{\s*\[data-copy-split\], \[data-copy-words\] \{ transition-property: none; \}\s*\[data-copy-split\] \[data-copy\] \{ transition-property: background-color; \}/);
    for (const rule of rules.filter((rule) => rule.selector.endsWith("[data-copy]") && rule.declares["transition-duration"])) {
      expect(rule.declares["transition-duration"]).toMatch(/^var\(--duration-hover\)/);
    }
  });

  it("draws each details section's glyph in a fixed lane before its field, at the top", () => {
    const rules = styleRules(CSS);
    expect(rules.find((rule) => rule.selector === "[data-copy-part]")?.declares).toMatchObject({ display: "flex", "align-items": "flex-start", gap: "var(--space-lg)" });
    expect(rules.find((rule) => rule.selector === "[data-copy-glyph]")?.declares).toMatchObject({ flex: "none", width: "calc(var(--loupe-px) * 18)", height: "calc(var(--loupe-px) * 18)", color: "var(--icon)" });
    expect(rules.find((rule) => rule.selector === "[data-copy-field]")?.declares).toMatchObject({ "min-width": "0" });
  });

  it("lets the split's words go where the footer's row is too narrow for them, so it stays on the row", () => {
    expect(CSS).toMatch(/@container footer-row \(width < 16\.5em\)\s*\{\s*\[data-copy-split\] \[data-copy\] \{\s*grid-template-columns: var\(--copy-glyph\) 0fr;/);
    expect(CSS).toMatch(/@container footer-row \(width < 16\.5em\)[^@]*\[data-copy-split\] \[data-copy-words\] \{ visibility: hidden; \}/);
  });

  it("keeps a leaving toast at the room's top, out of its flow, as it sinks and fades", () => {
    const declares = styleRules(CSS).find((rule) => rule.selector === "[data-copy-toast][data-leaving]")?.declares ?? {};
    expect(declares).toMatchObject({ position: "absolute", top: "0", opacity: "0", translate: "0 var(--space-md)" });
    expect(declares.transition).toBe("opacity var(--duration-close) var(--ease-land), translate var(--duration-close) var(--ease-land)");
  });
});
