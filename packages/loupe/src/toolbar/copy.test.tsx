// @vitest-environment jsdom
import { within } from "@testing-library/dom";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { ANCHOR_ATTRIBUTE, callSiteHint, callSiteId, instanceId, SOURCE_ATTRIBUTE } from "../call-site.js";
import { devMount } from "../mount.js";
import { readProposal } from "../proposal/read.js";
import type { Proposal } from "../proposal/types.js";
import { createAdapter } from "../runtime/adapter.js";
import { debugOf, type LoupeDebug } from "../runtime/debug.js";
import { registry } from "../runtime/registry.js";
import { resetLoupe } from "../runtime/slot.js";
import { BLOCKED } from "./copy.js";
import { COPY_WORDS } from "./panel-view/index.js";
import { tooltipWords } from "@loupe/ui/tooltip-words";
import { type Heard, listen } from "@loupe/ui/listen";
import { OPEN_KEY } from "./launcher-place.js";
import { loadPanel } from "./start.js";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

vi.mock("./project-server.js", () => ({
  readProjectContext: async () => ({ repo: "orbix-ai", commit: "abcdef1234567", dirty: false, playgroundVersion: "0.0.3", install: { app: "apps/app", layer: "packages/loupe" }, packageManager: "pnpm" }),
}));
vi.mock("./notices.js", () => ({
  useLayerStatus: () => null,
  staleComponents: () => new Set(),
  notGeneratedComponents: () => [],
}));

const { default: Toolbar } = await import("./index.js");
const { copyForm } = await import("./copy.js");
const { HOST_ATTRIBUTE } = await import("./styles.js");

const Button = createAdapter("Button", (props: { variant?: string; children?: string }) => (
  <button type="button" data-variant={props.variant}>
    {props.children}
  </button>
));
const ROW_KEY = { path: "app/members.tsx", enclosing: "MemberRow", component: "Button", ordinal: 1 };
const ROW = callSiteId(ROW_KEY);
const ROW_HINT = callSiteHint(ROW_KEY, { line: 12, column: 9, total: 1 });
const writes = JSON.stringify({ attributes: [{ name: "variant", writtenAs: "literal" }], spreads: false, children: "text" });

function Page() {
  return (
    <main>
      {["ana", "bia"].map((member) => (
        <Button key={member} {...({ [ANCHOR_ATTRIBUTE]: ROW, [SOURCE_ATTRIBUTE]: ROW_HINT, "data-ds-writes": writes } as object)} variant="ghost">
          {member}
        </Button>
      ))}
    </main>
  );
}

const LoupeMount = devMount(Toolbar);
let container: HTMLDivElement;
let root: Root;
let loupe: LoupeDebug;
/** Every text put on the clipboard. */
let copies: string[] = [];

const settle = () => act(async () => await new Promise((resolve) => setTimeout(resolve, 50)));
/** Settles until `done` holds: building a Proposal takes longer on a loaded machine. */
async function until(done: () => boolean, tries = 100): Promise<void> {
  for (let i = 0; i < tries && !done(); i++) await settle();
  expect(done()).toBe(true);
}
const shadow = () => document.querySelector(`[${HOST_ATTRIBUTE}]`)?.shadowRoot as ShadowRoot;
/** The toolbar's shadow root, queried by role. */
const screen = () => within(shadow() as unknown as HTMLElement);
/** The popover over the footer: the details to copy with. */
const popover = () => screen().queryByRole("dialog");
/** A refused copy's card, at the top of the middle. */
const card = () => shadow().querySelector<HTMLElement>("[data-not-copied]");
/** The card's heading, where focus moves as it comes. */
const cardHeading = () => within(card() as HTMLElement).getByRole("heading", { level: 3 });
/** The Proposal's text in the card, to copy by hand. */
const byHand = () => (card() ? within(card() as HTMLElement).queryByRole("textbox", { name: "The Proposal" }) : null) as HTMLTextAreaElement;
/** Esc, as a browser sends it: composed, so it reaches the window escape.ts listens on. */
const escape = (target: Element) =>
  act(() => {
    target.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, composed: true }));
  });
const toast = () => shadow().querySelector<HTMLElement>("[data-copy-toast]");
/** What a screen reader hears from the toolbar's announcer, since the toolbar mounted. */
let heard: Heard;
/** The copies the announcer said, apart from the count's changes. */
const copied = () => heard.polite.filter((said) => said.startsWith("Copied"));
const button = (text: string, scope: ParentNode = shadow()) =>
  [...scope.querySelectorAll<HTMLButtonElement>("button")].find((candidate) => candidate.textContent === text);
/** A text box in the popover, by name: "Title", "Designer optional", "The Proposal". */
const field = <T extends HTMLInputElement | HTMLTextAreaElement = HTMLInputElement>(name: string) => {
  const open = popover();
  return (open ? within(open).queryByRole("textbox", { name }) : null) as T;
};
/** The copy button's two halves: Copy Proposal, and the chevron that opens the details; and the split they make. */
const copy = () => shadow().querySelector<HTMLButtonElement>("[data-copy]") as HTMLButtonElement;
const more = () => shadow().querySelector<HTMLButtonElement>("[data-copy-details]") as HTMLButtonElement;
const split = () => shadow().querySelector<HTMLElement>("[data-copy-split]") as HTMLElement;

/** Types into a controlled field the way React hears it. */
function type(element: HTMLInputElement | HTMLTextAreaElement, value: string): void {
  const proto = element instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, "value")?.set?.call(element, value);
  act(() => {
    element.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

/** The Proposal in the last copied text, read back the way `loupe locate` reads it. */
function copiedProposal(): Proposal {
  const text = copies.at(-1);
  if (text === undefined) throw new Error("nothing was copied");
  const proposal = readProposal(text);
  if (typeof proposal === "string") throw new Error(proposal);
  return proposal;
}

/** Whether the details' Title is prefilled from the suggestion. */
const titlePrefilled = () => (field("Title")?.value ?? "") !== "";

/** Opens the details popover, once its title is prefilled from the suggestion. */
async function openDetails(): Promise<void> {
  act(() => more().click());
  await until(titlePrefilled);
}

/** A change, so there is something to copy. */
async function change(): Promise<void> {
  act(() => loupe.set(instanceId(ROW, "ana"), "variant", "outline", "group"));
  await settle();
  // The footer's count is said a moment later: a copy pressed before then is said with it, in one message.
  await until(() => heard.polite.includes("1 change"));
}

// The open panel's module, loaded before the first test, so that one opens in the click as the rest do.
beforeAll(async () => {
  await loadPanel();
});

beforeEach(async () => {
  resetLoupe();
  // These read the open panel: it was left open in this browser.
  localStorage.setItem(OPEN_KEY, "open");
  copies = [];
  // jsdom has no clipboard: the one a browser on localhost gives, as far as text goes.
  Object.defineProperty(navigator, "clipboard", {
    configurable: true,
    value: { writeText: async (text: string) => void copies.push(text) },
  });
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  loupe = debugOf();
  act(() =>
    root.render(
      <>
        <Page />
        <LoupeMount />
      </>,
    ),
  );
  await settle();
  await settle();
  heard = listen(shadow());
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  for (const host of document.querySelectorAll(`[${HOST_ATTRIBUTE}]`)) host.remove();
  Reflect.deleteProperty(navigator, "clipboard");
  vi.restoreAllMocks();
});

describe("Copy Proposal (Copy flow v2 · A: a button that splits, a small popover, and a refused copy's card)", () => {
  it("copies in one click under the suggested title, then says so on the button and in a toast", async () => {
    // Nothing to copy yet: both halves stay in the Tab order, off, and say why; a press does nothing.
    for (const half of [copy(), more()]) {
      expect(half.disabled).toBe(false);
      expect(half.getAttribute("aria-disabled")).toBe("true");
    }
    // Why both halves are off, in their tooltips, on hover and on keyboard focus.
    expect(tooltipWords(copy())).toBe("Nothing to copy yet");
    expect(tooltipWords(more())).toBe("Nothing to copy yet");
    act(() => copy().click());
    act(() => more().click());
    await settle();
    expect(copies).toEqual([]);
    expect(more().getAttribute("aria-expanded")).toBe("false");
    await change();
    expect(copy().hasAttribute("aria-disabled")).toBe(false);
    expect(tooltipWords(copy())).toBe("Copy the Proposal for your coding agent or an engineer");
    act(() => copy().click());
    await until(() => copies.length === 1);
    await settle();

    expect(copiedProposal().title).toBe("Button variant in MemberRow");
    expect(copyForm().title).toBeNull();
    expect(copy().getAttribute("aria-label")).toBe("Copied");
    expect(copy().textContent).toBe("Copied");
    expect(split().getAttribute("data-state")).toBe("copied");
    // A one-click copy opens nothing: the split stands only under the pointer or focus.
    expect(split().hasAttribute("data-open")).toBe(false);
    expect(toast()?.textContent).toBe("Copied “Button variant in MemberRow”Paste it into your coding agent");
    // On Bar, in the footer's bar slot over the card, never in it or over the middle.
    expect(toast()?.hasAttribute("data-bar")).toBe(true);
    expect(toast()?.parentElement?.hasAttribute("data-footer-slot")).toBe(true);
    expect(toast()?.parentElement?.nextElementSibling?.matches("footer[data-footer]")).toBe(true);
    // The toast is for the eye: the announcer says it, once.
    await until(() => copied().length > 0);
    expect(copied()).toEqual(["Copied “Button variant in MemberRow”. Paste it into your coding agent."]);
    expect(heard.assertive).toEqual([]);
    expect(popover()).toBeNull();
    // The tick stands for 2.5s, then the button is ready again.
    await until(() => copy().getAttribute("aria-label") === "Copy Proposal");
    expect(split().getAttribute("data-state")).toBe("idle");
  });

  it("keeps a control focused in the middle in view as the toast comes back when the details close", async () => {
    const scrolled: Element[] = [];
    const had = Object.getOwnPropertyDescriptor(Element.prototype, "scrollIntoView");
    Element.prototype.scrollIntoView = function (this: Element) {
      scrolled.push(this);
    };
    try {
      await change();
      act(() => copy().click());
      await until(() => toast() !== null);
      // The details hide the toast while they stand, inside its 4 seconds.
      await openDetails();
      expect(toast()).toBeNull();
      scrolled.length = 0;
      // Focus moving into the middle closes them (Tab out, or a press there), and the toast comes
      // back over the footer with focus already on the control.
      const control = shadow().querySelector<HTMLElement>("[data-sheet-middle] button") as HTMLElement;
      act(() => {
        control.dispatchEvent(new MouseEvent("pointerdown", { bubbles: true, composed: true }));
        control.focus();
      });
      await settle();
      expect(popover()).toBeNull();
      expect(toast()).not.toBeNull();
      expect(shadow().activeElement).toBe(control);
      expect(scrolled).toContain(control);
    } finally {
      if (had) Object.defineProperty(Element.prototype, "scrollIntoView", had);
      else delete (Element.prototype as { scrollIntoView?: unknown }).scrollIntoView;
    }
  });

  it("keeps the toast as it leaves, inert, then takes it out", async () => {
    // A page that plays motion: jsdom has no matchMedia, and the toast then goes at once.
    vi.stubGlobal("matchMedia", (query: string) => ({ matches: false, media: query, addEventListener() {}, removeEventListener() {} }));
    try {
      await change();
      act(() => copy().click());
      await until(() => toast() !== null);
      expect(toast()?.hasAttribute("data-leaving")).toBe(false);
      // The details take the toast away: it fades, reached by nothing, then goes. Read in the
      // chevron's own act, before anything waits: the fade runs on a real timer, which a slow
      // machine's waits for the Title's prefill would outlast.
      act(() => more().click());
      expect(toast()?.hasAttribute("data-leaving")).toBe(true);
      expect(toast()?.hasAttribute("inert")).toBe(true);
      await until(() => toast() === null);
      // And the details open as ever, their Title prefilled.
      await until(titlePrefilled);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("announces each copy once, two of the same title in a row included", async () => {
    await change();
    act(() => copy().click());
    await until(() => copies.length === 1 && copied().length === 1);
    act(() => copy().click());
    await until(() => copies.length === 2 && copied().length === 2);
    await settle();
    await settle();
    const said = "Copied “Button variant in MemberRow”. Paste it into your coding agent.";
    expect(copied()).toEqual([said, said]);
  });

  it("opens the details from the chevron, prefilled and focused, and copies with them", async () => {
    await change();
    const records = registry().store.records();
    expect(split().hasAttribute("data-open")).toBe(false);
    await openDetails();
    expect(more().getAttribute("aria-expanded")).toBe("true");
    // The details stand, so the split stays open whatever the pointer and focus do.
    expect(split().hasAttribute("data-open")).toBe(true);
    expect(popover()).toBe(screen().getByRole("dialog", { name: "Copy with details" }));
    const title = field("Title");
    expect(title.value).toBe("Button variant in MemberRow");
    expect(shadow().activeElement).toBe(title);
    expect(field("Designer optional").placeholder).toBe("Who is asking for this?");

    type(title, "Calmer rows");
    type(field("Designer optional"), "Dana");
    act(() => button("Copy with these details")?.click());
    await until(() => copies.length === 1);
    await settle();

    const text = copies[0] ?? "";
    expect(text.startsWith("# Calmer rows\norbix-ai@abcdef1 · by Dana\n")).toBe(true);
    expect(text).toContain("`pnpm -C apps/app exec loupe locate` with this whole Proposal");
    expect(copiedProposal()).toMatchObject({ formatVersion: 3, title: "Calmer rows", designer: "Dana" });
    expect(popover()).toBeNull();
    expect(split().hasAttribute("data-open")).toBe(false);
    expect(toast()?.textContent).toContain("Copied “Calmer rows”");
    // Copying clears nothing, and the next copy starts from what was typed.
    expect(registry().store.records()).toEqual(records);
    expect(shadow().activeElement).toBe(more());
    await openDetails();
    expect(field("Title").value).toBe("Calmer rows");
    expect(field("Designer optional").value).toBe("Dana");
  });

  it("holds the details' copy back while the title is empty, and says so under the field", async () => {
    await change();
    await openDetails();
    const submit = button("Copy with these details");
    const title = field("Title");
    type(title, "   ");
    // Never disabled with no reason given (review 2026-11-20): pressed, it says what is missing.
    expect(submit?.disabled).toBe(false);
    act(() => submit?.click());
    await settle();
    expect(copies).toEqual([]);
    expect(popover()).not.toBeNull();
    expect(title.getAttribute("aria-invalid")).toBe("true");
    expect(popover()?.querySelector(`#${title.getAttribute("aria-describedby")}`)?.textContent).toBe(COPY_WORDS.titleMissing);
    expect(shadow().activeElement).toBe(title);
    // Focus was in the field already (Enter there, as far as focus goes): nothing moved to read it, so it is said.
    await until(() => heard.assertive.length === 1);
    expect(heard.assertive).toEqual([COPY_WORDS.titleMissing]);
    type(title, "Calmer rows");
    expect(title.hasAttribute("aria-invalid")).toBe(false);
    expect(within(popover() as HTMLElement).queryByText(COPY_WORDS.titleMissing)).toBeNull();
    // Empty, it says the same in the page: the browser's own bubble would sit outside Loupe.
    type(title, "");
    // Pressed from the button, focus moves to the field, whose description reads the error: not said twice.
    act(() => submit?.focus());
    act(() => submit?.click());
    await settle();
    await settle();
    expect(copies).toEqual([]);
    expect(shadow().activeElement).toBe(title);
    expect(within(popover() as HTMLElement).getByText(COPY_WORDS.titleMissing)).toBeDefined();
    expect(heard.assertive).toEqual([COPY_WORDS.titleMissing]);
    expect(heard.polite).not.toContain(COPY_WORDS.titleMissing);
  });

  it("moves focus to an empty title only once its error describes it, from the button the first time", async () => {
    await change();
    await openDetails();
    const title = field("Title");
    type(title, "");
    const submit = button("Copy with these details") as HTMLButtonElement;
    // What a screen reader reads as focus lands: the field's description at that moment.
    let readOnFocus: string | null = null;
    title.addEventListener("focus", () => {
      const ids = title.getAttribute("aria-describedby")?.split(/\s+/) ?? [];
      readOnFocus = ids.map((id) => shadow().getElementById(id)?.textContent ?? "").join(" ");
    });
    act(() => submit.focus());
    act(() => submit.click());
    await settle();
    await settle();
    expect(shadow().activeElement).toBe(title);
    expect(title.getAttribute("aria-invalid")).toBe("true");
    expect(readOnFocus).toBe(COPY_WORDS.titleMissing);
    // Focus moved and read it: the announcer says nothing more.
    expect(heard.assertive).toEqual([]);
  });

  it("leaves a press on the chevron to the chevron, which says what it opens; a press on the main half closes the details and copies what was typed", async () => {
    await change();
    await openDetails();
    // The chevron is the details' trigger: it names them, and points at them while they stand.
    expect(more().getAttribute("aria-haspopup")).toBe("dialog");
    expect(more().getAttribute("aria-controls")).toBe(popover()?.id);
    expect(popover()?.getAttribute("aria-labelledby")).toBe(more().id);
    act(() => {
      more().dispatchEvent(new MouseEvent("pointerdown", { bubbles: true, composed: true }));
    });
    expect(popover()).not.toBeNull();
    type(field("Title"), "Typed so far");
    // The main half is outside the details: its press closes them, as any press outside does...
    act(() => {
      copy().dispatchEvent(new MouseEvent("pointerdown", { bubbles: true, composed: true }));
    });
    expect(popover()).toBeNull();
    expect(more().getAttribute("aria-expanded")).toBe("false");
    expect(more().hasAttribute("aria-controls")).toBe(false);
    // ...and its click copies under the title typed there, focus on it.
    act(() => copy().click());
    await until(() => copies.length === 1);
    expect(copiedProposal().title).toBe("Typed so far");
    expect(shadow().activeElement).toBe(copy());
  });

  it("closes the details on a press on the page, copying nothing", async () => {
    await change();
    await openDetails();
    act(() => {
      document.querySelector("main button")?.dispatchEvent(new MouseEvent("pointerdown", { bubbles: true, composed: true }));
    });
    expect(popover()).toBeNull();
    expect(more().getAttribute("aria-expanded")).toBe("false");
    expect(copies).toEqual([]);
  });

  it("keeps the details open as Shift+Tab moves focus from the title back to the chevron", async () => {
    await change();
    await openDetails();
    expect(shadow().activeElement).toBe(field("Title"));
    // Focus leaving the details for their trigger, as Shift+Tab moves it: not leaving them.
    act(() => more().focus());
    expect(popover()).not.toBeNull();
    expect(more().getAttribute("aria-expanded")).toBe("true");
    // From there the chevron closes them, and focus stays on it.
    act(() => more().click());
    expect(popover()).toBeNull();
    expect(shadow().activeElement).toBe(more());
  });

  it("keeps the details open as focus moves on from the chevron to the main half: only focus leaving the details closes them", async () => {
    await change();
    await openDetails();
    act(() => more().focus());
    // Shift+Tab on, as a browser moves it: focus left the chevron, never the details.
    act(() => copy().focus());
    expect(popover()).not.toBeNull();
    expect(more().getAttribute("aria-expanded")).toBe("true");
    expect(shadow().activeElement).toBe(copy());
    // Esc there still closes them, and hands focus to nothing new: it stays on the main half.
    escape(copy());
    expect(popover()).toBeNull();
    expect(shadow().activeElement).toBe(copy());
  });

  it("says why, with no text to copy, when the Proposal itself couldn't be built", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const proposal = await import("./proposal.js");
    vi.spyOn(proposal, "collectProposal").mockRejectedValue(new Error("The project server didn’t answer."));
    await change();
    act(() => copy().click());
    await until(() => card() !== null);
    expect(within(card() as HTMLElement).getByText("The project server didn’t answer.")).toBeDefined();
    await until(() => heard.assertive.length > 0);
    expect(heard.assertive).toEqual(["The project server didn’t answer."]);
    expect(byHand()).toBeNull();
    expect(button("Select all")).toBeUndefined();
    expect(button("Try again")).toBeDefined();
  });

  it("closes the details on Escape and on the chevron again, copying nothing", async () => {
    await change();
    await openDetails();
    act(() => {
      // Composed, as a browser's key events are: it reaches the window the popover listens on.
      field("Title").dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, composed: true }));
    });
    expect(popover()).toBeNull();
    expect(shadow().activeElement).toBe(more());
    await openDetails();
    // A click that brings no focus, as a tap in WebKit: focus was in the title, and goes back to the chevron.
    expect(shadow().activeElement).toBe(field("Title"));
    act(() => more().click());
    expect(popover()).toBeNull();
    expect(more().getAttribute("aria-expanded")).toBe("false");
    expect(shadow().activeElement).toBe(more());
    expect(copies).toEqual([]);
  });

  it("says Not copied when the browser refuses the clipboard, in a card at the top of the middle that stands until it is closed", async () => {
    let refuse = true;
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: async (text: string) => (refuse ? Promise.reject(new Error("Write permission denied.")) : void copies.push(text)) },
    });
    const info = vi.spyOn(console, "info").mockImplementation(() => {});
    vi.spyOn(console, "warn").mockImplementation(() => {});
    await change();
    act(() => copy().focus());
    act(() => copy().click());
    await until(() => (byHand()?.value ?? "") !== "");

    expect(copy().getAttribute("aria-label")).toBe("Not copied");
    expect(split().getAttribute("data-state")).toBe("failed");
    expect(split().hasAttribute("data-open")).toBe(true);
    // A card, not a popover: the chevron opened nothing.
    expect(popover()).toBeNull();
    expect(more().getAttribute("aria-expanded")).toBe("false");
    // At the top of the middle, before the notices and the list.
    expect(shadow().querySelector("[data-sheet-middle]")?.firstElementChild).toBe(card());
    // Focus moves to its heading.
    expect(cardHeading().textContent).toBe("Couldn’t copy automatically");
    expect(shadow().activeElement).toBe(cardHeading());
    expect(within(card() as HTMLElement).getByText("Not copied")).toBeDefined();
    // Shown in the card, and said once, assertively: the heading says nothing of why.
    expect(within(card() as HTMLElement).getByText("Write permission denied. Your Proposal is below.")).toBeDefined();
    await until(() => heard.assertive.length > 0);
    expect(heard.assertive).toEqual(["Write permission denied. Your Proposal is below."]);
    expect(byHand().readOnly).toBe(true);
    expect(byHand().value.startsWith("# Button variant in MemberRow\n")).toBe(true);
    expect(String(info.mock.calls[0]?.[0])).toMatch(/^\[loupe\] Proposal:\n\n# Button variant in MemberRow\n/);

    // It stands: a press elsewhere, and time, leave it.
    act(() => {
      shadow().querySelector("[data-footer-count]")?.dispatchEvent(new MouseEvent("pointerdown", { bubbles: true, composed: true }));
    });
    await settle();
    expect(card()).not.toBeNull();

    // Escape closes it, and focus goes back to Copy.
    act(() => (button("Try again") as HTMLButtonElement).focus());
    escape(button("Try again") as HTMLButtonElement);
    expect(card()).toBeNull();
    // Split now by focus within it, not by the card.
    expect(split().hasAttribute("data-open")).toBe(false);
    expect(copy().getAttribute("aria-label")).toBe("Copy Proposal");
    expect(shadow().activeElement).toBe(copy());

    // Refused again, then its ×: the card goes, and focus goes back to Copy.
    act(() => copy().click());
    await until(() => card() !== null);
    expect(shadow().activeElement).toBe(cardHeading());
    act(() => button("Select all")?.click());
    expect([byHand().selectionStart, byHand().selectionEnd]).toEqual([0, byHand().value.length]);
    act(() => (shadow().querySelector("[data-not-copied] [data-not-copied-close]") as HTMLButtonElement).click());
    expect(card()).toBeNull();
    expect(shadow().activeElement).toBe(copy());

    // Refused again, then Try again refused once more: the card stays, focus stays on Try again, and the reason is said again.
    act(() => copy().click());
    await until(() => card() !== null);
    await settle();
    const said = heard.assertive.length;
    act(() => (button("Try again") as HTMLButtonElement).focus());
    act(() => button("Try again")?.click());
    await until(() => heard.assertive.length === said + 1);
    expect(card()).not.toBeNull();
    expect(shadow().activeElement).toBe(button("Try again"));

    // Try again landing: the card goes, focus goes back to Copy, and the button says Copied.
    refuse = false;
    act(() => button("Try again")?.click());
    await until(() => copies.length === 1);
    await settle();
    expect(card()).toBeNull();
    expect(shadow().activeElement).toBe(copy());
    expect(copy().getAttribute("aria-label")).toBe("Copied");
  });

  it("takes the card away when a copy from the button lands, leaving focus where it is", async () => {
    let refuse = true;
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: async (text: string) => (refuse ? Promise.reject(new Error("Write permission denied.")) : void copies.push(text)) },
    });
    vi.spyOn(console, "info").mockImplementation(() => {});
    vi.spyOn(console, "warn").mockImplementation(() => {});
    await change();
    act(() => copy().click());
    await until(() => card() !== null);
    refuse = false;
    act(() => copy().focus());
    act(() => copy().click());
    await until(() => copies.length === 1);
    await settle();
    expect(card()).toBeNull();
    expect(shadow().activeElement).toBe(copy());
  });

  it("closes the card on an Esc from the app's page, leaving focus in the page; its × always hands focus to Copy", async () => {
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: async () => Promise.reject(new Error("Write permission denied.")) } });
    vi.spyOn(console, "info").mockImplementation(() => {});
    vi.spyOn(console, "warn").mockImplementation(() => {});
    await change();
    act(() => copy().click());
    await until(() => card() !== null);
    const pageButton = container.querySelector("button") as HTMLButtonElement;
    act(() => pageButton.focus());
    escape(pageButton);
    expect(card()).toBeNull();
    expect(document.activeElement).toBe(pageButton);
    expect(shadow().activeElement).toBeNull();

    // Its ×, pressed with focus elsewhere (WebKit doesn't focus a pressed button): focus goes to Copy.
    act(() => copy().click());
    await until(() => card() !== null);
    act(() => pageButton.focus());
    act(() => (shadow().querySelector("[data-not-copied] [data-not-copied-close]") as HTMLButtonElement).click());
    expect(card()).toBeNull();
    expect(shadow().activeElement).toBe(copy());
  });

  it("names the secure origin when the page has no clipboard at all, moving focus from the details to the card", async () => {
    Reflect.deleteProperty(navigator, "clipboard");
    vi.spyOn(console, "info").mockImplementation(() => {});
    vi.spyOn(console, "warn").mockImplementation(() => {});
    await change();
    await openDetails();
    const chevronFocused: unknown[] = [];
    const onChevronFocus = (event: Event) => chevronFocused.push(event.target);
    more().addEventListener("focus", onChevronFocus);
    act(() => button("Copy with these details")?.click());
    await until(() => card() !== null && popover() === null);
    await settle();
    more().removeEventListener("focus", onChevronFocus);

    // The details closed and the card came: focus is on its heading, and never went back to the chevron on the way.
    expect(shadow().activeElement).toBe(cardHeading());
    expect(chevronFocused).toEqual([]);
    expect(within(card() as HTMLElement).getByText(`${BLOCKED} Your Proposal is below.`)).toBeDefined();
    await until(() => heard.assertive.length > 0);
    expect(heard.assertive).toEqual([`${BLOCKED} Your Proposal is below.`]);
    // A refusal from the details shows its warning on the button too; the chevron's popover is closed.
    expect(copy().getAttribute("aria-label")).toBe("Not copied");
    expect(split().getAttribute("data-state")).toBe("failed");
    expect(more().getAttribute("aria-expanded")).toBe("false");

    // The details opened again over the card, then closed with Esc: focus goes back to the chevron, and the card stays.
    await openDetails();
    escape(field("Title"));
    expect(popover()).toBeNull();
    expect(card()).not.toBeNull();
    expect(shadow().activeElement).toBe(more());
  });
});
