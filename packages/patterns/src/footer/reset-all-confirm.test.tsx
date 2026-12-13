// @vitest-environment jsdom
// ResetAllConfirm, by role, inside a real shadow root (ADR 0003): ↺ asks before Reset all
// drops anything. A modal alertdialog over the footer, named by its question and described by
// its sentence, listing what it drops in order; it opens on Cancel, makes the rest of the
// footer and the list inert, and hands focus back to ↺ on Cancel or Escape, and to Undo on
// Reset all.

import { within } from "@testing-library/dom";
import { userEvent } from "@testing-library/user-event";
import { act, useRef, useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { axeViolations, cleanup, renderInSurface } from "../testing.fixture.js";
import { FOOTER, RESET_ALL_LONG, RESET_ALL_SHORT, UNDO_OFFER, WORDS } from "../samples.js";
import type { ResetAllView } from "../view.js";
import { PanelFooter } from "./footer.js";
import { ResetAllConfirm } from "./reset-all-confirm.js";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const setup = () => userEvent.setup({ document });

/** UI SDK makes the page inert after the dialog's first paint: a frame, then a task. */
const painted = () => act(() => new Promise<void>((done) => requestAnimationFrame(() => setTimeout(done))));

/** Whether `element` or anything around it is inert: UI SDK sets the property, which jsdom doesn't reflect. */
function inert(element: Element | null): boolean {
  for (let node: Node | null = element; node; node = node instanceof ShadowRoot ? node.host : node.parentNode) {
    if (node instanceof HTMLElement && (node.inert === true || node.hasAttribute("inert"))) return true;
  }
  return false;
}

/** The list, then the footer as a view draws it: ↺ stands the confirm, and its answer takes it down, Reset all offering Undo. */
function Harness({
  onConfirm = () => {},
  confirm = RESET_ALL_SHORT,
  handsToList = false,
}: {
  onConfirm?(reset: boolean): void;
  confirm?: ResetAllView;
  /** The view sends focus outside the footer instead, to the list's row. */
  handsToList?: boolean;
}) {
  const [standing, setStanding] = useState(false);
  const [undo, setUndo] = useState<string | null>(null);
  const undoButton = useRef<HTMLButtonElement>(null);
  const row = useRef<HTMLButtonElement>(null);
  const reset = useRef(false);
  const [returnTo] = useState(() => ({
    get current() {
      if (handsToList) return row.current;
      return reset.current ? undoButton.current : null;
    },
  }));
  return (
    <>
      <div data-list="">
        <button type="button" ref={row}>
          A row
        </button>
      </div>
      <PanelFooter
        footer={{ ...FOOTER, confirm: standing ? confirm : null }}
        words={WORDS.footer}
        undo={undo}
        theme="light"
        undoRef={undoButton}
        confirmReturnFocus={returnTo}
        onResetAll={() => setStanding(true)}
        onConfirm={(answer) => {
          onConfirm(answer);
          reset.current = answer;
          setStanding(false);
          if (answer) setUndo(UNDO_OFFER);
        }}
        onUndo={() => setUndo(null)}
        onTheme={() => {}}
        copy={<button type="button">Copy Proposal</button>}
      />
    </>
  );
}

describe("ResetAllConfirm", () => {
  it("is what ↺ opens: ↺ says it opens a dialog, and whether it stands", async () => {
    const user = setup();
    const screen = renderInSurface(<Harness />);
    const reset = screen.getByRole("button", { name: "Reset all" });
    expect(reset.getAttribute("aria-haspopup")).toBe("dialog");
    expect(reset.getAttribute("aria-expanded")).toBe("false");
    expect(screen.queryByRole("alertdialog")).toBeNull();
    await user.click(reset);
    expect(screen.getByRole("button", { name: "Reset all", hidden: true, expanded: true })).toBe(reset);
  });

  it("asks its question, says what goes, and lists it in order, each row led by its component", async () => {
    const user = setup();
    const screen = renderInSurface(<Harness />);
    await user.click(screen.getByRole("button", { name: "Reset all" }));
    const dialog = screen.getByRole("alertdialog", { name: "Reset everything on /billing?" });
    const sentence = screen.getByText(RESET_ALL_SHORT.sentence);
    expect(dialog.getAttribute("aria-describedby")).toBe(sentence.closest("[id]")?.id);
    expect(sentence.hasAttribute("data-reset-sentence")).toBe(true);
    expect(dialog.getAttribute("aria-modal")).toBe("true");
    // In the footer, which it stands over.
    expect(dialog.closest("[data-footer]")).not.toBeNull();
    expect(dialog.getAttribute("data-reset-confirm")).toBe("modal");
    expect(screen.getAllByRole("list").map((list) => list.getAttribute("role"))).toEqual(["list"]);
    const rows = screen.getAllByRole("listitem");
    expect(rows.map((row) => row.getAttribute("data-reset-item"))).toEqual(["change", "change", "held-open", "review"]);
    expect(rows.map((row) => row.textContent)).toEqual(RESET_ALL_SHORT.items.map((item) => `${item.component} ${item.text}`));
    // A component's name breaks only where its words meet.
    expect(rows[2]?.querySelector("[data-reset-component]")?.innerHTML).toBe("Dropdown<wbr>Menu");
    // The marks repeat in a picture what the words say: a change's prop glyph, the lock, review's idle ring.
    const marks = rows.map((row) => row.querySelector("[data-reset-mark]"));
    expect(marks.every((mark) => mark?.getAttribute("aria-hidden") === "true")).toBe(true);
    expect(marks[0]?.querySelector("svg[data-icon]")).not.toBeNull();
    expect(marks[3]?.querySelector('[data-dot="idle"]')).not.toBeNull();
    // Its answers, the least destructive first.
    const answers = within(dialog).getAllByRole("button");
    expect(answers.map((button) => button.textContent)).toEqual(["Cancel", "Reset all"]);
    expect(answers[1]?.getAttribute("data-variant")).toBe("primary");
  });

  it("opens on Cancel, and makes the rest of the footer and the list behind it inert", async () => {
    const user = setup();
    const screen = renderInSurface(<Harness />);
    const reset = screen.getByRole("button", { name: "Reset all" });
    await user.click(reset);
    expect(screen.shadow.activeElement).toBe(screen.getByRole("button", { name: "Cancel" }));
    await painted();
    const dialog = screen.getByRole("alertdialog");
    expect(inert(screen.shadow.querySelector("[data-list]"))).toBe(true);
    expect(inert(reset)).toBe(true);
    expect(inert(screen.shadow.querySelector("[data-footer-theme]"))).toBe(true);
    expect(inert(screen.getByRole("button", { name: "Copy Proposal", hidden: true }))).toBe(true);
    expect(inert(dialog)).toBe(false);
  });

  it("keeps Cancel first when what it lists scrolls and takes a stop of its own", async () => {
    vi.spyOn(HTMLElement.prototype, "scrollHeight", "get").mockImplementation(function (this: HTMLElement) {
      return this.querySelectorAll("li").length * 30;
    });
    vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(100);
    const user = setup();
    const screen = renderInSurface(<Harness confirm={RESET_ALL_LONG} />);
    await user.click(screen.getByRole("button", { name: "Reset all" }));
    const list = screen.getByRole("group", { name: RESET_ALL_LONG.heading });
    expect(list.getAttribute("tabindex")).toBe("0");
    expect(screen.shadow.activeElement).toBe(screen.getByRole("button", { name: "Cancel" }));
  });

  it("closes on Cancel, dropping nothing, and hands focus back to ↺", async () => {
    const user = setup();
    const onConfirm = vi.fn();
    const screen = renderInSurface(<Harness onConfirm={onConfirm} />);
    const reset = screen.getByRole("button", { name: "Reset all" });
    await user.click(reset);
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onConfirm).toHaveBeenLastCalledWith(false);
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(screen.shadow.activeElement).toBe(reset);
    expect(reset.getAttribute("aria-expanded")).toBe("false");
    await painted();
    expect(inert(screen.shadow.querySelector("[data-list]"))).toBe(false);
  });

  it("closes on Escape, dropping nothing, and hands focus back to ↺", async () => {
    const user = setup();
    const onConfirm = vi.fn();
    const screen = renderInSurface(<Harness onConfirm={onConfirm} />);
    const reset = screen.getByRole("button", { name: "Reset all" });
    await user.click(reset);
    await user.keyboard("{Escape}");
    expect(onConfirm).toHaveBeenLastCalledWith(false);
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(screen.shadow.activeElement).toBe(reset);
  });

  it("resets all on its answer, and hands focus to the Undo the same render draws", async () => {
    const user = setup();
    const onConfirm = vi.fn();
    const screen = renderInSurface(<Harness onConfirm={onConfirm} />);
    await user.click(screen.getByRole("button", { name: "Reset all" }));
    const dialog = screen.getByRole("alertdialog");
    await user.click(within(dialog).getByRole("button", { name: "Reset all" }));
    expect(onConfirm).toHaveBeenLastCalledWith(true);
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(screen.shadow.activeElement).toBe(screen.getByRole("button", { name: "Undo" }));
  });

  /** What is asked to come into view, and how: jsdom draws no layout, and the test setup's `scrollIntoView` does nothing. */
  const scrollRequests = () => {
    const asked: [string, unknown][] = [];
    vi.spyOn(Element.prototype, "scrollIntoView").mockImplementation(function (this: Element, how?: unknown) {
      asked.push([this.textContent ?? "", how]);
    });
    return asked;
  };

  it("marks the footer as asking only while it stands, and brings what takes focus after it into view", async () => {
    const user = setup();
    const scrolled = scrollRequests();
    const screen = renderInSurface(<Harness />);
    const footer = screen.shadow.querySelector<HTMLElement>("[data-footer]")!;
    const ask = screen.getByRole("button", { name: "Reset all" });
    expect(footer.hasAttribute("data-asking")).toBe(false);
    for (const [answer, takes] of [["Cancel", "Reset all"], ["Reset all", WORDS.footer.undo]] as const) {
      await user.click(ask);
      await painted();
      expect(footer.hasAttribute("data-asking")).toBe(true);
      expect(scrolled).toEqual([]);
      await user.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: answer }));
      await painted();
      expect(footer.hasAttribute("data-asking")).toBe(false);
      expect(scrolled.splice(0)).toEqual([[takes, { block: "nearest" }]]);
    }
  });

  it("brings into view what takes focus outside the footer too, as the view's heading does when the confirm goes with nothing left", async () => {
    const user = setup();
    const scrolled = scrollRequests();
    const screen = renderInSurface(<Harness handsToList />);
    await user.click(screen.getByRole("button", { name: "Reset all" }));
    await painted();
    await user.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Cancel" }));
    await painted();
    expect(screen.shadow.activeElement?.textContent).toBe("A row");
    expect(scrolled).toEqual([["A row", { block: "nearest" }]]);
  });

  it("has no axe violations while it stands", async () => {
    const user = setup();
    const screen = renderInSurface(<Harness />);
    await user.click(screen.getByRole("button", { name: "Reset all" }));
    await painted();
    expect(await axeViolations(screen.host)).toEqual([]);
  });

  it("names the route a row is on beside its component when it isn't this page's, and asks with no route then", () => {
    const screen = renderInSurface(<ResetAllConfirm static confirm={RESET_ALL_LONG} words={WORDS.footer} />);
    expect(screen.getByRole("alertdialog", { name: "Reset everything?" })).toBeTruthy();
    const rows = screen.getAllByRole("listitem");
    expect(rows.map((row) => row.querySelector("[data-reset-elsewhere]")?.textContent ?? null)).toEqual(
      RESET_ALL_LONG.items.map((item) => (item.kind === "held-open" ? null : item.elsewhere)),
    );
    // Read in order: the component, where it is, then what goes.
    expect(rows[3]?.textContent).toBe("Input on /settings disabled false → true");
  });

  it("draws static for a workbench: open in place, not modal, short and long, with no axe violations", async () => {
    for (const confirm of [RESET_ALL_SHORT, RESET_ALL_LONG]) {
      const screen = renderInSurface(<ResetAllConfirm static confirm={confirm} words={WORDS.footer} />);
      const dialog = screen.getByRole("alertdialog", { name: confirm.heading });
      expect(dialog.hasAttribute("aria-modal")).toBe(false);
      expect(dialog.getAttribute("data-reset-confirm")).toBe("static");
      expect(screen.getAllByRole("listitem")).toHaveLength(confirm.items.length);
      expect(await axeViolations(screen.host)).toEqual([]);
      cleanup();
    }
  });
});
