// @vitest-environment jsdom
// Popover, by role, inside a real shadow root (ADR 0003): a non-modal dialog over its
// anchor, named by its trigger, that the trigger opens and closes and says so of, that
// Escape and a press outside close, and that hands focus back to what opened it.

import { userEvent } from "@testing-library/user-event";
import { act, useLayoutEffect, useRef, useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SYSTEM_STYLESHEET as STYLESHEET, UI_SDK_CSS } from "../surface/index.js";
import { axeViolations, cleanup, renderInSurface } from "../surface/render.fixture.js";
import { Popover, PopoverPanel, PopoverTrigger } from "./popover.js";
import CSS from "./popover.css?inline";

afterEach(cleanup);

const setup = () => userEvent.setup({ document });

type HarnessProps = {
  focusTitle?: boolean;
  /** Hand focus back to the Elsewhere button instead of the trigger. */
  returnElsewhere?: boolean;
  /** The trigger stays focusable but opens nothing. */
  off?: boolean;
  onOpenChange?(open: boolean): void;
};

/** A footer, its trigger and the popover over it, as Copy Proposal draws them. */
function Harness({ focusTitle = false, returnElsewhere = false, off = false, onOpenChange = () => {} }: HarnessProps) {
  const [open, setOpen] = useState(false);
  const footer = useRef<HTMLDivElement>(null);
  const elsewhere = useRef<HTMLButtonElement>(null);
  const title = useRef<HTMLInputElement>(null);
  const change = (next: boolean) => {
    onOpenChange(next);
    setOpen(next);
  };
  return (
    <>
      <button ref={elsewhere} type="button">
        Elsewhere
      </button>
      <Popover open={open} onOpenChange={change}>
        <div ref={footer}>
          <button type="button">Copy</button>
          <PopoverTrigger disabled={off} focusableWhenDisabled data-trigger="">
            Details
          </PopoverTrigger>
        </div>
        <PopoverPanel anchor={footer} returnFocus={returnElsewhere ? elsewhere : undefined} initialFocus={focusTitle ? title : undefined}>
          <button type="button">First</button>
          <input ref={title} aria-label="Title" defaultValue="A suggested title" />
          <button type="button" onClick={() => change(false)}>
            Done
          </button>
        </PopoverPanel>
      </Popover>
    </>
  );
}

describe("Popover", () => {
  it("opens from its trigger as a dialog named by it, focusing the first thing in it", async () => {
    const user = setup();
    const screen = renderInSurface(<Harness />);
    expect(screen.queryByRole("dialog")).toBeNull();
    const trigger = screen.getByRole("button", { name: "Details" });
    await user.click(trigger);
    const dialog = screen.getByRole("dialog", { name: "Details" });
    expect(dialog.getAttribute("aria-labelledby")).toBe(trigger.id);
    expect(screen.shadow.activeElement).toBe(screen.getByRole("button", { name: "First" }));
    // In place, beside what opened it, and in the top layer.
    expect(dialog.parentElement).toBe(trigger.parentElement?.parentElement);
    expect(dialog.getAttribute("popover")).toBe("manual");
    // Nothing hangs off it: no caret part, no caret attribute.
    expect(dialog.querySelector("[data-popover-caret], svg")).toBeNull();
    expect(dialog.hasAttribute("data-caret")).toBe(false);
  });

  it("says on its trigger what it opens, whether it is open, and which box while it is", async () => {
    const user = setup();
    const screen = renderInSurface(<Harness />);
    const trigger = screen.getByRole("button", { name: "Details" });
    expect([trigger.getAttribute("type"), trigger.getAttribute("aria-haspopup"), trigger.getAttribute("aria-expanded")]).toEqual(["button", "dialog", "false"]);
    expect(trigger.hasAttribute("aria-controls")).toBe(false);
    // The caller's attributes pass through.
    expect(trigger.hasAttribute("data-trigger")).toBe(true);
    await user.click(trigger);
    expect(trigger.getAttribute("aria-expanded")).toBe("true");
    expect(trigger.getAttribute("aria-controls")).toBe(screen.getByRole("dialog").id);
    await user.keyboard("{Escape}");
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
    expect(trigger.hasAttribute("aria-controls")).toBe(false);
  });

  it("opens from its trigger by Enter and by Space, asking its caller each time", async () => {
    const user = setup();
    const asked = vi.fn();
    const screen = renderInSurface(<Harness onOpenChange={asked} />);
    const trigger = screen.getByRole("button", { name: "Details" });
    act(() => trigger.focus());
    await user.keyboard("{Enter}");
    expect(screen.queryByRole("dialog")).not.toBeNull();
    expect(asked).toHaveBeenLastCalledWith(true);
    await user.keyboard("{Escape}");
    expect(screen.shadow.activeElement).toBe(trigger);
    await user.keyboard(" ");
    expect(screen.queryByRole("dialog")).not.toBeNull();
  });

  it("keeps a disabled trigger focusable, saying so, and opening nothing", async () => {
    const user = setup();
    const asked = vi.fn();
    const screen = renderInSurface(<Harness off onOpenChange={asked} />);
    const trigger = screen.getByRole("button", { name: "Details" }) as HTMLButtonElement;
    expect([trigger.disabled, trigger.getAttribute("aria-disabled")]).toEqual([false, "true"]);
    await user.click(trigger);
    act(() => trigger.focus());
    await user.keyboard("{Enter}");
    expect(screen.shadow.activeElement).toBe(trigger);
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(asked).not.toHaveBeenCalled();
  });

  it("is named by its label without a trigger, and focuses the first thing in it without selecting a field's text", async () => {
    const user = setup();
    function FieldFirst() {
      const [open, setOpen] = useState(false);
      const footer = useRef<HTMLDivElement>(null);
      const toggle = useRef<HTMLButtonElement>(null);
      return (
        <>
          <div ref={footer}>
            <button ref={toggle} type="button" onClick={() => setOpen(true)}>
              Rename
            </button>
          </div>
          <Popover open={open} onOpenChange={setOpen}>
            <PopoverPanel label="Rename the file" anchor={footer} returnFocus={toggle}>
              <input aria-label="Name" defaultValue="A saved name" />
            </PopoverPanel>
          </Popover>
        </>
      );
    }
    const screen = renderInSurface(<FieldFirst />);
    await user.click(screen.getByRole("button", { name: "Rename" }));
    expect(screen.getByRole("dialog", { name: "Rename the file" })).toBeTruthy();
    const name = screen.getByRole("textbox", { name: "Name" }) as HTMLInputElement;
    expect(screen.shadow.activeElement).toBe(name);
    expect(name.selectionEnd! - name.selectionStart!).toBe(0);
    await user.keyboard("{Escape}");
    expect(screen.shadow.activeElement).toBe(screen.getByRole("button", { name: "Rename" }));
  });

  it("focuses the caller's choice as it opens, without selecting a field's text", async () => {
    const user = setup();
    const screen = renderInSurface(<Harness focusTitle />);
    await user.click(screen.getByRole("button", { name: "Details" }));
    const title = screen.getByRole("textbox", { name: "Title" }) as HTMLInputElement;
    expect(screen.shadow.activeElement).toBe(title);
    expect(title.selectionEnd! - title.selectionStart!).toBe(0);
  });

  it("closes on Escape and hands focus back to its trigger", async () => {
    const user = setup();
    const asked = vi.fn();
    const screen = renderInSurface(<Harness onOpenChange={asked} />);
    const trigger = screen.getByRole("button", { name: "Details" });
    await user.click(trigger);
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(asked).toHaveBeenLastCalledWith(false);
    expect(screen.shadow.activeElement).toBe(trigger);
  });

  it("hands focus back where its caller says, when it says", async () => {
    const user = setup();
    const screen = renderInSurface(<Harness returnElsewhere />);
    await user.click(screen.getByRole("button", { name: "Details" }));
    await user.keyboard("{Escape}");
    expect(screen.shadow.activeElement).toBe(screen.getByRole("button", { name: "Elsewhere" }));
  });

  it("stays open as focus moves from inside to its trigger, and closes on Escape there", async () => {
    const user = setup();
    const screen = renderInSurface(<Harness />);
    const trigger = screen.getByRole("button", { name: "Details" });
    await user.click(trigger);
    // Shift+Tab from the first thing inside, as a browser moves it.
    await user.tab({ shift: true });
    expect(screen.shadow.activeElement).toBe(trigger);
    expect(screen.queryByRole("dialog")).not.toBeNull();
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.shadow.activeElement).toBe(trigger);
  });

  it("takes Escape after the window's capture, so a layer claimed there keeps the key from those beneath", async () => {
    // A layer claimed at the window, in capture, hears the key
    // first, unhandled, and the selection beneath never does. The app hears it handled.
    const user = setup();
    const heard: string[] = [];
    const capture = (event: KeyboardEvent) => heard.push(`capture ${event.defaultPrevented}`);
    const bubble = (event: KeyboardEvent) => heard.push(`bubble ${event.defaultPrevented}`);
    window.addEventListener("keydown", capture, true);
    window.addEventListener("keydown", bubble);
    try {
      const screen = renderInSurface(<Harness />);
      await user.click(screen.getByRole("button", { name: "Details" }));
      await user.keyboard("{Escape}");
      expect(heard).toEqual(["capture false", "bubble true"]);
    } finally {
      window.removeEventListener("keydown", capture, true);
      window.removeEventListener("keydown", bubble);
    }
  });

  it("closes on a press outside, a button beside its trigger included, leaving focus where the press put it", async () => {
    const user = setup();
    const screen = renderInSurface(<Harness />);
    for (const name of ["Elsewhere", "Copy"]) {
      await user.click(screen.getByRole("button", { name: "Details" }));
      const outside = screen.getByRole("button", { name });
      await user.click(outside);
      expect(screen.queryByRole("dialog")).toBeNull();
      expect(screen.shadow.activeElement).toBe(outside);
    }
  });

  it("leaves a press on its trigger to the trigger, and stays open for a press inside", async () => {
    const user = setup();
    const asked = vi.fn();
    const screen = renderInSurface(<Harness onOpenChange={asked} />);
    const trigger = screen.getByRole("button", { name: "Details" });
    await user.click(trigger);
    await user.click(screen.getByRole("textbox", { name: "Title" }));
    expect(screen.queryByRole("dialog")).not.toBeNull();
    // Not an outside press: the trigger's own click closes it, once.
    asked.mockClear();
    await user.click(trigger);
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(asked.mock.calls).toEqual([[false]]);
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
    expect(screen.shadow.activeElement).toBe(trigger);
  });

  it("hands focus back when the caller closes it with focus inside", async () => {
    const user = setup();
    const screen = renderInSurface(<Harness />);
    const trigger = screen.getByRole("button", { name: "Details" });
    await user.click(trigger);
    await user.click(screen.getByRole("button", { name: "Done" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.shadow.activeElement).toBe(trigger);
  });

  it("draws its trigger as a plain button outside a Popover", () => {
    const screen = renderInSurface(<PopoverTrigger>Details</PopoverTrigger>);
    const trigger = screen.getByRole("button", { name: "Details" });
    expect(trigger.getAttribute("type")).toBe("button");
    expect(trigger.hasAttribute("aria-expanded")).toBe(false);
  });

  it("has its anchor and its width when UI SDK first measures it, as it opens", async () => {
    // UI SDK places the box as it mounts, and again only on its next frame, which a
    // throttled tab may not run for a second. It measures the box first and only then
    // writes `--anchor-width`: a box sized by that stood 41px off-centre until that frame,
    // and Copy Proposal's details landed at x = 694 or x = 735 from run to run. A box
    // mounted before its anchor was known stood at the viewport's corner. So UI SDK
    // measures it as the open's click lands, and whatever its width reads, a token
    // aside, is the anchor's width by then: its layout width, which a zoom around them
    // both would scale again, on every open, however it has changed since the last.
    const declarations = /\[data-popover\]\s*\{([^}]*)\}/.exec(CSS)?.[1] ?? "";
    const width = /(?:^|[\s;])width:\s*([^;]+);/.exec(declarations)?.[1] ?? "";
    const variables = [...width.matchAll(/var\((--[\w-]+)\)/g)].map(([, name]) => name!).filter((name) => !STYLESHEET.includes(`${name}:`));
    expect(variables.length, width).toBeGreaterThan(0);
    // jsdom lays nothing out: the footer Copy Proposal stands over, drawn at a zoom of 1.5.
    let footerWidth = 332;
    const ZOOM = 1.5;
    let footer: HTMLElement | null = null;
    let measured: Record<string, string> | undefined;
    const offsetWidth = vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockImplementation(function (this: HTMLElement) {
      if (this === footer) return footerWidth;
      if (!measured && this.hasAttribute("data-popover")) {
        measured = Object.fromEntries(variables.map((name) => [name, this.style.getPropertyValue(name)]));
      }
      return 0;
    });
    function Footer() {
      const [open, setOpen] = useState(false);
      const anchor = useRef<HTMLDivElement>(null);
      useLayoutEffect(() => {
        footer = anchor.current!;
        footer.getBoundingClientRect = () => {
          const drawn = footerWidth * ZOOM;
          return { x: 942, y: 684, left: 942, top: 684, right: 942 + drawn, bottom: 786, width: drawn, height: 102, toJSON: () => ({}) };
        };
      }, []);
      return (
        <Popover open={open} onOpenChange={setOpen}>
          <div ref={anchor}>
            <PopoverTrigger>Copy with details</PopoverTrigger>
          </div>
          <PopoverPanel anchor={anchor}>
            <button type="button">First</button>
          </PopoverPanel>
        </Popover>
      );
    }
    try {
      const user = setup();
      const screen = renderInSurface(<Footer />);
      const toggle = screen.getByRole("button", { name: "Copy with details" });
      // Opened, then opened again after the footer widened while it was closed, with no
      // ResizeObserver to say so (jsdom has none; a browser's may not have reported yet).
      // No waiting: measured on UI SDK's next frame would be too late.
      for (const next of [332, 372]) {
        footerWidth = next;
        measured = undefined;
        await user.click(toggle);
        screen.getByRole("dialog", { name: "Copy with details" });
        expect(measured).toEqual(Object.fromEntries(variables.map((name) => [name, `${next}px`])));
        await user.click(toggle);
        expect(screen.queryByRole("dialog")).toBeNull();
      }
    } finally {
      offsetWidth.mockRestore();
    }
  });

  it("passes axe, closed and open", async () => {
    const user = setup();
    const screen = renderInSurface(<Harness />);
    expect(await axeViolations(screen.host)).toEqual([]);
    await user.click(screen.getByRole("button", { name: "Details" }));
    expect(await axeViolations(screen.host)).toEqual([]);
  });
});

describe("what Popover leaves in the host's document", () => {
  it("is UI SDK's two documented styles, in its lowest layer, each matching only UI SDK's own parts", async () => {
    // UI SDK writes these to the document, never a shadow root: they don't reach Loupe's
    // shadow tree, and in the host they match only `data-slot` elements, at zero specificity.
    // A new one fails here: a style that reaches the app is a decision, not a side effect.
    const user = setup();
    const screen = renderInSurface(<Harness />);
    await user.click(screen.getByRole("button", { name: "Details" }));
    const styles = [...document.querySelectorAll<HTMLStyleElement>("style[id^='ui-sdk-']")];
    const adopted = (document.adoptedStyleSheets ?? []).flatMap((sheet) => [...sheet.cssRules].map((rule) => rule.cssText));
    const css = [...styles.map((style) => style.textContent ?? ""), ...adopted];
    expect(styles.map((style) => style.id).sort()).toEqual(["ui-sdk-hidden", "ui-sdk-popover-reset"]);
    for (const text of css) {
      expect(text, text).toMatch(/^\s*@layer ui-sdk\s*\{\s*:where\(\[data-slot/);
    }
  });
});

describe("Popover's CSS", () => {
  it("leaves the browser's `[popover]` reset to the surface's `ui-sdk` layer, which every part gets", async () => {
    const user = setup();
    const screen = renderInSurface(<Harness />);
    await user.click(screen.getByRole("button", { name: "Details" }));
    const panel = screen.getByRole("dialog", { name: "Details" });
    expect(panel.hasAttribute("popover")).toBe(true);
    // The layer's selector (its rule is held equal to UI SDK's in surface/ui-sdk.test.ts) reaches the part inside the shadow root...
    const selector = UI_SDK_CSS.match(/(:where\(\[data-slot\]\[popover\]\)) \{/)?.[1];
    expect(selector).toBeDefined();
    expect(panel.matches(selector as string)).toBe(true);
    // ...so the primitive no longer undoes the browser's `[popover]` rules itself.
    expect(CSS.replace(/\/\*[\s\S]*?\*\//g, "")).not.toMatch(/max-width|overflow|border: 0|color: inherit/);
  });

  it("sits in the primitives layer of the stylesheet the surface adopts", () => {
    const at = STYLESHEET.indexOf(CSS);
    expect(at).toBeGreaterThan(STYLESHEET.indexOf("@layer primitives {"));
    expect(at).toBeLessThan(STYLESHEET.indexOf("@layer patterns"));
  });

  it("names states, not Loupe's classes or ARIA, and takes its values from the tokens", () => {
    const selectors = CSS.replace(/\/\*[\s\S]*?\*\//g, "")
      .split("{")
      .map((chunk) => chunk.split("}").pop()?.trim() ?? "")
      .filter((selector) => selector && !selector.startsWith("@"));
    expect(selectors.length).toBeGreaterThan(1);
    for (const selector of selectors) {
      expect(selector, selector).not.toMatch(/(^|[\s>+~,(])\.[a-z]/i);
      expect(selector, selector).not.toMatch(/aria-/);
    }
    expect(CSS).not.toMatch(/#[0-9a-f]{3,8}\b/i);
    expect(CSS).not.toMatch(/\d+ms|border-radius: *\d/);
    expect(CSS).not.toMatch(/(gap|padding)[^;]*\b\d+px/);
    expect(CSS).toContain("var(--radius-3xl)");
    expect(CSS).toContain("var(--tile)");
    expect(CSS).toContain("var(--lift-popover)");
    expect(CSS).not.toMatch(/caret/);
  });
});
