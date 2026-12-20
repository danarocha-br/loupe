// @vitest-environment jsdom
// AlertDialog, by role, inside a real shadow root (ADR 0003): an always-modal alertdialog,
// named by its heading and described by its sentence, that opens on its first answer, that
// Escape closes with focus back on what opened it, and that makes the rest of the page
// inert while it stands, the host's page outside the shadow root included.

import { userEvent } from "@testing-library/user-event";
import { act, useRef, useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SYSTEM_STYLESHEET as STYLESHEET } from "../surface/index.js";
import { axeViolations, cleanup, renderInSurface } from "../surface/render.fixture.js";
import { AlertDialog, AlertDialogClose } from "./alert-dialog.js";
import CSS from "./alert-dialog.css?inline";

afterEach(() => {
  cleanup();
  document.body.replaceChildren();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const setup = () => userEvent.setup({ document });

/** UI SDK makes the page inert after the dialog's first paint: a frame, then a task. */
const painted = () => act(() => new Promise<void>((done) => requestAnimationFrame(() => setTimeout(done))));

/**
 * Whether `element` or anything around it is inert, across shadow roots. UI SDK sets the
 * `inert` property, which jsdom keeps without reflecting it as an attribute.
 */
function inert(element: Element | null): boolean {
  for (let node: Node | null = element; node; node = node instanceof ShadowRoot ? node.host : node.parentNode) {
    if (node instanceof HTMLElement && (node.inert === true || node.hasAttribute("inert"))) return true;
  }
  return false;
}

/** A trigger, something else on the surface, and the dialog it opens: as a caller draws them. */
function Harness({
  onOpenChange = () => {},
  inContainer = false,
  answerFocus = false,
}: {
  onOpenChange?(open: boolean, answer?: string): void;
  inContainer?: boolean;
  answerFocus?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [container, setContainer] = useState<HTMLDivElement | null>(null);
  const [cleared, setCleared] = useState(false);
  const undo = useRef<HTMLButtonElement>(null);
  return (
    <>
      <div data-list="">
        <button type="button">Elsewhere</button>
      </div>
      <button type="button" aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(true)}>
        Clear
      </button>
      {cleared && (
        <button ref={undo} type="button">
          Undo
        </button>
      )}
      <div ref={setContainer} data-layer="" />
      <AlertDialog
        open={open}
        onOpenChange={(next, answer) => {
          onOpenChange(next, answer);
          if (answer === "confirm") setCleared(true);
          setOpen(next);
        }}
        heading="Clear everything?"
        sentence="3 things go back to how they were."
        container={inContainer ? container : undefined}
        returnFocus={answerFocus ? undo : undefined}
        actions={
          <>
            <AlertDialogClose>Cancel</AlertDialogClose>
            <AlertDialogClose variant="primary" value="confirm">
              Clear all
            </AlertDialogClose>
          </>
        }
      >
        <ul>
          <li>One</li>
        </ul>
      </AlertDialog>
    </>
  );
}

describe("AlertDialog", () => {
  it("opens as an alertdialog named by its heading and described by its sentence, on Cancel", async () => {
    const user = setup();
    const screen = renderInSurface(<Harness />);
    expect(screen.queryByRole("alertdialog")).toBeNull();
    await user.click(screen.getByRole("button", { name: "Clear" }));
    const dialog = screen.getByRole("alertdialog", { name: "Clear everything?" });
    expect(dialog.getAttribute("aria-describedby")).toBe(screen.getByText("3 things go back to how they were.").id);
    expect(dialog.hasAttribute("data-alert-dialog")).toBe(true);
    // Focus starts on the first answer, the least destructive.
    expect(screen.shadow.activeElement).toBe(screen.getByRole("button", { name: "Cancel" }));
    // In the top layer, inside the surface's shadow root.
    expect(dialog.getRootNode()).toBe(screen.shadow);
    expect(dialog.getAttribute("popover")).toBe("manual");
    // The answers draw as Buttons.
    expect(screen.getByRole("button", { name: "Cancel" }).getAttribute("data-variant")).toBe("secondary");
    expect(screen.getByRole("button", { name: "Clear all" }).getAttribute("data-variant")).toBe("primary");
  });

  it("makes the rest of the page inert while it stands, the host's page included, and restores it", async () => {
    const user = setup();
    const app = document.createElement("main");
    app.innerHTML = "<button>The app's own button</button>";
    document.body.prepend(app);
    const screen = renderInSurface(<Harness />);
    const list = screen.shadow.querySelector<HTMLElement>("[data-list]");
    await user.click(screen.getByRole("button", { name: "Clear" }));
    const dialog = screen.getByRole("alertdialog");
    await painted();
    // Inside the shadow root: everything beside the dialog's line of ancestors.
    expect(inert(list)).toBe(true);
    expect(inert(screen.getByRole("button", { name: "Clear", hidden: true }))).toBe(true);
    // Outside it: the app's page.
    expect(inert(app)).toBe(true);
    // The dialog itself, and the surface around it, never are.
    expect(inert(dialog)).toBe(false);
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(inert(app)).toBe(false);
    expect(inert(list)).toBe(false);
  });

  it("closes on Escape and hands focus back to what opened it", async () => {
    const user = setup();
    const onOpenChange = vi.fn();
    const screen = renderInSurface(<Harness onOpenChange={onOpenChange} />);
    const trigger = screen.getByRole("button", { name: "Clear" });
    await user.click(trigger);
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(onOpenChange).toHaveBeenLastCalledWith(false, undefined);
    expect(screen.shadow.activeElement).toBe(trigger);
  });

  it("reports which answer closed it, and sends focus where its caller says, read after the closing render", async () => {
    const user = setup();
    const onOpenChange = vi.fn();
    const screen = renderInSurface(<Harness onOpenChange={onOpenChange} answerFocus />);
    await user.click(screen.getByRole("button", { name: "Clear" }));
    await user.click(screen.getByRole("button", { name: "Clear all" }));
    expect(onOpenChange).toHaveBeenLastCalledWith(false, "confirm");
    expect(screen.queryByRole("alertdialog")).toBeNull();
    // Undo is drawn by the render that closes it: focus finds it there.
    expect(screen.shadow.activeElement).toBe(screen.getByRole("button", { name: "Undo" }));
  });

  it("keeps the surface's live regions live while the rest goes inert", async () => {
    const user = setup();
    const screen = renderInSurface(<Harness />);
    await user.click(screen.getByRole("button", { name: "Clear" }));
    await painted();
    expect(inert(screen.shadow.querySelector("[data-list]"))).toBe(true);
    const regions = screen.shadow.querySelectorAll('[role="status"], [role="alert"]');
    expect(regions.length).toBeGreaterThan(0);
    for (const region of regions) expect(inert(region)).toBe(false);
  });

  it("makes what it lists a tab stop, a group named by the heading, only while it scrolls", () => {
    // jsdom lays nothing out: the list is as tall as its lines say, the box 100px.
    vi.spyOn(HTMLElement.prototype, "scrollHeight", "get").mockImplementation(function (this: HTMLElement) {
      return this.querySelectorAll("li").length * 30;
    });
    const boxHeight = (px: number) => vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(px);
    boxHeight(100);
    // A ResizeObserver this test can fire, as a browser would when the box changes size.
    const callbacks: (() => void)[] = [];
    vi.stubGlobal(
      "ResizeObserver",
      class {
        constructor(callback: () => void) {
          callbacks.push(callback);
        }
        observe() {}
        disconnect() {}
      },
    );
    const resized = () => act(() => callbacks.forEach((callback) => callback()));
    const draw = (count: number) => (
      <AlertDialog static heading="Clear everything?" sentence="3 things go back to how they were." actions={<AlertDialogClose>Cancel</AlertDialogClose>}>
        <ul>
          {Array.from({ length: count }, (_, at) => (
            <li key={at}>Line {at + 1}</li>
          ))}
        </ul>
      </AlertDialog>
    );
    const screen = renderInSurface(draw(3));
    const body = () => screen.shadow.querySelector<HTMLElement>("[data-alert-dialog-body]")!;
    expect(body().hasAttribute("tabindex")).toBe(false);
    expect(screen.queryByRole("group", { name: "Clear everything?" })).toBeNull();
    // More lines than the box holds.
    screen.rerender(draw(12));
    expect(body().getAttribute("tabindex")).toBe("0");
    expect(screen.getByRole("group", { name: "Clear everything?" })).toBe(body());
    // The box grows to hold them: the observer measures again, and the stop goes.
    boxHeight(400);
    resized();
    expect(body().hasAttribute("tabindex")).toBe(false);
    // Shrunk again, and focused: coming to fit keeps the stop, so focus stays in the dialog.
    boxHeight(100);
    resized();
    act(() => body().focus());
    boxHeight(400);
    resized();
    expect(body().getAttribute("tabindex")).toBe("0");
    expect(screen.shadow.activeElement).toBe(body());
    // Focus moves on: it measures again, and the stop goes.
    act(() => screen.getByRole("button", { name: "Cancel" }).focus());
    expect(body().hasAttribute("tabindex")).toBe(false);
    expect(screen.queryByRole("group")).toBeNull();
  });

  it("stays open on a press outside", async () => {
    const user = setup();
    const screen = renderInSurface(<Harness />);
    await user.click(screen.getByRole("button", { name: "Clear" }));
    await user.click(document.body);
    expect(screen.getByRole("alertdialog")).toBeTruthy();
  });

  it("renders into its container in the shadow root", async () => {
    const user = setup();
    const screen = renderInSurface(<Harness inContainer />);
    await user.click(screen.getByRole("button", { name: "Clear" }));
    const dialog = screen.getByRole("alertdialog", { name: "Clear everything?" });
    expect(screen.shadow.querySelector("[data-layer]")?.contains(dialog)).toBe(true);
    expect(screen.shadow.activeElement).toBe(screen.getByRole("button", { name: "Cancel" }));
    // As modal there: the rest of the surface is inert, the dialog isn't.
    await painted();
    expect(inert(screen.shadow.querySelector("[data-list]"))).toBe(true);
    expect(inert(screen.getByRole("button", { name: "Clear", hidden: true }))).toBe(true);
    expect(inert(dialog)).toBe(false);
  });

  it("draws static: open, in place, with nothing made inert and focus left alone", async () => {
    const app = document.createElement("main");
    app.innerHTML = "<button>The app's own button</button>";
    document.body.prepend(app);
    const screen = renderInSurface(
      <>
        <button type="button">Elsewhere</button>
        <AlertDialog
          static
          heading="Clear everything?"
          sentence="3 things go back to how they were."
          actions={<AlertDialogClose>Cancel</AlertDialogClose>}
        />
      </>,
    );
    await painted();
    const dialog = screen.getByRole("alertdialog", { name: "Clear everything?" });
    expect(dialog.getAttribute("aria-describedby")).toBe(screen.getByText("3 things go back to how they were.").id);
    expect(dialog.hasAttribute("popover")).toBe(false);
    expect(inert(app)).toBe(false);
    expect(inert(screen.getByRole("button", { name: "Elsewhere" }))).toBe(false);
    expect(screen.shadow.activeElement).toBeNull();
    expect(screen.getByRole("button", { name: "Cancel" }).getAttribute("data-variant")).toBe("secondary");
    expect(await axeViolations(screen.host)).toEqual([]);
  });

  it("has no axe violations, open", async () => {
    const user = setup();
    const screen = renderInSurface(<Harness />);
    await user.click(screen.getByRole("button", { name: "Clear" }));
    expect(await axeViolations(screen.host)).toEqual([]);
  });
});

describe("AlertDialog's CSS", () => {
  it("scrolls whole when capped lower than its question and answers, opening at its end, its answers pinned", () => {
    const rule = (selector: string) => CSS.match(new RegExp(`(?:^|\\n)${selector.replace(/[[\]-]/g, "\\$&")} \\{([^}]*)\\}`))?.[1] ?? "";
    // A box's scroll starts at its end where its parts run from the end; `order` puts them back.
    expect(rule("[data-alert-dialog]")).toMatch(/flex-direction: column-reverse;[\s\S]*overflow: auto;/);
    const order = ["heading", "sentence", "body", "actions"].map((part) => rule(`[data-alert-dialog-${part}]`).match(/order: (\d)/)?.[1]);
    expect(order).toEqual(["4", "3", "2", "1"]);
    const actions = rule("[data-alert-dialog-actions]");
    expect(actions).toMatch(/position: sticky; z-index: 1; bottom: calc\(-1 \* var\(--space-2xl\)\);/);
    expect(actions).toContain("background: var(--tile);");
    // The body's ring and halo inside its edge: the answers stand flush under it, and the box's scrolling clips at its edges.
    expect(rule("[data-alert-dialog-body]:focus-visible")).toContain("outline-offset: -1px; box-shadow: inset 0 0 0 4px var(--focus-halo);");
  });

  it("sits in the primitives layer of the stylesheet the surface adopts", () => {
    const at = STYLESHEET.indexOf(CSS);
    expect(at).toBeGreaterThan(STYLESHEET.indexOf("@layer primitives {"));
    expect(at).toBeLessThan(STYLESHEET.indexOf("@layer patterns"));
  });

  it("names states, not Loupe's classes or ARIA, and draws in the popover's look from the tokens", () => {
    const selectors = CSS.replace(/\/\*[\s\S]*?\*\//g, "")
      .split("{")
      .map((chunk) => chunk.split("}").pop()?.trim() ?? "")
      .filter((selector) => selector && !selector.startsWith("@"));
    expect(selectors.length).toBeGreaterThan(1);
    for (const selector of selectors) {
      expect(selector, selector).not.toMatch(/(^|[\s>+~,(])\.[a-z]/i);
      expect(selector, selector).not.toMatch(/aria-|role=/);
    }
    expect(CSS).not.toMatch(/#[0-9a-f]{3,8}\b/i);
    expect(CSS).not.toMatch(/\d+ms|border-radius: *\d/);
    expect(CSS).not.toMatch(/(gap|padding|margin)[^;]*\b\d+px/);
    for (const variant of ["var(--radius-3xl)", "var(--tile)", "var(--lift-popover)"]) expect(CSS).toContain(variant);
  });
});

describe("AlertDialogClose", () => {
  it("keeps a `data-wrap` its caller gives it, for a long answer in a narrow dialog", () => {
    const screen = renderInSurface(
      <AlertDialog
        static
        heading="Clear everything?"
        sentence="3 things go back to how they were."
        actions={
          <>
            <AlertDialogClose>Cancel</AlertDialogClose>
            <AlertDialogClose variant="primary" data-wrap="">
              Reset everything on /settings/members
            </AlertDialogClose>
          </>
        }
      />,
    );
    expect(screen.getByRole("button", { name: "Reset everything on /settings/members" }).getAttribute("data-wrap")).toBe("");
    expect(screen.getByRole("button", { name: "Cancel" }).hasAttribute("data-wrap")).toBe(false);
  });
});
