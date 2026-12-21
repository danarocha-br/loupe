// Records one tree: starts its servers, drives every scene in headless Chromium and writes,
// per scene, the structural snapshot and a screenshot of each Loupe root (`files.ts`).
//
// Deterministic by construction rather than by waiting:
// - a fixed viewport, device scale 1, locale, time zone and a fake clock at a fixed date;
// - at each capture the clock stops and runs 3s ahead (`settle`), so each timer due by then
//   has fired: the landing ring's `data-quiet` (LINGER, 2s), the sheet's close fallback, the
//   theme switch, an announcement. Then the snapshot is retaken until two in a row are equal;
// - transitions, animations and the caret are off in every root (`freeze`), and an animation a
//   script began, which that can't turn off, is waited out (`still`);
// - a workbench's front page is scrolled, to draw its cards, with the clock stopped, and draws
//   a frame before the clock moves again (`drawCards`);
// - the mouse rests in a corner of the page unless the scene is a hover;
// - Chromium rasters a whole tile whenever it rasters one (`BROWSER_ARGS`).
//
// Each Toolbar scene, and each workbench page at 16px, is also audited: axe-core in the page,
// colour contrast included, on the Loupe roots, after the screenshots (`audit.ts`).
//
// The base is recorded leniently: a flow whose step it can't drive (a control the base predates)
// is written to `skipped.json` from that step on, and the diff counts its scenes as new. A
// capture that fails is no missing control, and stops the run on either side. The head is
// strict: a scene it can't drive stops the check (exit 2).

import { mkdirSync, writeFileSync } from "node:fs";
import { type Browser, type BrowserContext, type BrowserContextOptions, chromium, type ElementHandle, errors, type Locator, type Page, type Request } from "playwright";
import { type Audit, audit } from "./audit.ts";
import { manifestFile, mayselect, sceneFile, selects, shotFile, skippedFile } from "./files.ts";
import { cannedSave, SAVE_PATH } from "./save.ts";
import { hasWorkbench, type Server, startFixture, startWorkbench, type Workbench } from "./servers.ts";
import { animating, freeze, type Snapshot, snapshot, type Within, withinScope } from "./snapshot.ts";

export type Recording = Snapshot & { aria: Record<string, string>; axe?: Audit };

const CONTEXT: BrowserContextOptions = {
  viewport: { width: 1280, height: 800 },
  deviceScaleFactor: 1,
  locale: "en-US",
  timezoneId: "UTC",
  colorScheme: "light",
  reducedMotion: "no-preference",
  forcedColors: "none",
};
const CLOCK_TIME = new Date("2026-01-15T12:00:00Z");

/**
 * Partial raster off. With it on, Chromium repaints only the rectangle of a tile that changed,
 * clipped to it, and a blur or a path's antialiased edge across the clip comes out a few levels
 * apart from a whole tile's raster. Where the clip falls hangs on which frames were drawn on the
 * way, which varies from run to run: PropRow's old Delta triangles (10 pixels, up to 6/255, a
 * capture taken partly below the window, whose tiles are rastered then) and the Toolbar's
 * header in 06-inspector on Linux (6 pixels in a band across the Sheet's edge and the
 * wordmark). Off, a tile's pixels depend on what it draws, not on how it got there.
 */
const BROWSER_ARGS = ["--disable-partial-raster"];

/** The pages whose clock has stopped: from their first capture on. */
const paused = new WeakSet<Page>();

/**
 * Stops the page's clock, if it still runs, and moves it 3s on, firing every timer due by
 * then. The clock stays stopped from the first capture on: the steps between captures happen
 * at one instant of the page's time, and only `runFor` moves it, so no timer (an announcement
 * clearing, a ring going quiet) can fire between the snapshot, the ARIA tree and the
 * screenshots, or land on either side of them. A scene left out by `--only` still advances
 * it, so the scenes after it are drawn at the page time a whole run draws them at.
 */
async function advance(page: Page): Promise<void> {
  await pause(page);
  await page.clock.runFor(3000);
}

/**
 * Stops the page's clock, if it still runs. The flows after the hand harness's call it as soon
 * as the page has loaded, so their steps before the first capture happen at one instant too:
 * Reset all announces twice, 2s apart, and a clock left running would let the second land
 * before or after the capture by how fast the steps went. A workbench's front page calls it
 * before its cards are scrolled into view (`drawCards`).
 */
async function pause(page: Page): Promise<void> {
  if (paused.has(page)) return;
  // Ahead of now, since the clock still runs while this is asked.
  const now = await page.evaluate(() => Date.now());
  await page.clock.pauseAt(now + 1000);
  paused.add(page);
}

/**
 * Loads the fixture, waits for the pill, stops the clock, turns transitions and animations off,
 * runs the clock past the panel's preload and rests the mouse. Off before anything opens: CSS animations run on the browser's own clock,
 * not the page's, and the sheet's opening scale, cut short at a moment that varies, leaves the
 * header's composited layer rastered at the scale it had then (858 pixels of the wordmark and
 * icons a little soft, in states/light/undo). The hand harness's flows capture the pill first,
 * which turns them off before the sheet opens.
 */
async function load(page: Page, url: string): Promise<void> {
  await page.goto(url);
  await page.locator("[data-loupe-toolbar] [data-launcher]").first().waitFor();
  await pause(page);
  await page.evaluate(freeze);
  // Past the panel's preload (start.ts: when idle, within 4s), as the pill's capture takes the hand harness's flows.
  await page.clock.runFor(5000);
  await page.waitForLoadState("networkidle");
  await rest(page);
}

/** Each page's requests still out, which `still` waits for. */
const loading = new WeakMap<Page, Set<Request>>();

function track(page: Page): void {
  const out = new Set<Request>();
  loading.set(page, out);
  page.on("request", (request) => out.add(request));
  page.on("requestfinished", (request) => out.delete(request));
  page.on("requestfailed", (request) => out.delete(request));
}

/**
 * Waits until nothing animates (`animating`) and no request is out, two polls in a row, the
 * second giving the page the time to draw what the last answer brought.
 *
 * The isolated view's boards glide to a part as it
 * is pinned (`element.animate`, which `freeze` can't turn off and the page's stopped clock
 * doesn't hold), and keep their old width, and their room to it, until the glide's end is
 * handled: the same on every snapshot until then. Acting on the page on the way is noise too:
 * Playwright retries a click on what moves, and every fourth try scrolls it to the top of what
 * holds it, which left the Part panel 3px down in some runs alone.
 *
 * The Part panel imports a component's source to say its line (`legend.tsx:18`). The panel is in
 * no Loupe root, so two snapshots match before it has, and only the screenshot would tell.
 */
async function still(page: Page): Promise<void> {
  const out = loading.get(page)!;
  let quiet = 0;
  for (let i = 0; i < 240; i++) {
    quiet = out.size === 0 && !(await page.evaluate(animating)) ? quiet + 1 : 0;
    if (quiet === 2) return;
    await page.waitForTimeout(25);
  }
  const waiting = out.size ? `waiting on ${[...out].map((request) => request.url()).join(", ")}` : "animating";
  throw new Unsettled(`${page.url()} was still ${waiting} after 6s`);
}

/** `advance`, then waits until nothing moves or loads (`still`) and two snapshots in a row match, of the roots `within` names. */
async function settle(page: Page, within: Within): Promise<Recording> {
  await advance(page);
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  let last = "";
  for (let i = 0; i < 40; i++) {
    await page.evaluate(freeze);
    await page.waitForTimeout(i === 0 ? 50 : 150);
    await still(page);
    const shot = await page.evaluate(snapshot, within);
    const text = JSON.stringify(shot);
    if (text === last) return { ...shot, aria: {} };
    last = text;
  }
  throw new Error(`${page.url()} never settled: its snapshot kept changing for 6s`);
}

/**
 * Moves the stopped clock on 50ms at a time until `done` holds in the page, for a step that
 * waits on a timer of the app's and on something outside the page (a server's answer):
 * Copy Proposal's. Stopped, the clock would never get there; running, it would land anywhere.
 * Where it lands within those 50ms doesn't show: the capture after it runs 3s on, past what
 * the step waited for and short of what follows it (the toast's 4s).
 */
async function until(page: Page, done: () => boolean, what: string): Promise<void> {
  for (let i = 0; i < 200; i++) {
    if (await page.evaluate(done)) return;
    await page.clock.runFor(50);
    await page.waitForTimeout(25);
  }
  const said = await page.evaluate(() => document.querySelector("[data-loupe-toolbar]")?.shadowRoot?.querySelector("footer, [data-footer]")?.textContent ?? "");
  throw new Error(`${what} never happened in 10s of the page's time; the footer: ${said}`);
}

/**
 * A step's wait that ran out once its control was there: the base has the control, so this is
 * no missing control to skip leniently (`undriven`), and it stops the run on either side.
 */
export class Unsettled extends Error {}

/** A flow's step: its scene's name, what brings it about, and whether axe audits it (by default). */
type Step = [name: string, act: () => Promise<unknown>, audited?: boolean];

export class Recorder {
  browser: Browser;
  out: string;
  only: string | undefined;
  lenient: boolean;
  scenes: string[] = [];
  /** The scenes a lenient recording couldn't drive, and why. */
  skipped: Record<string, string> = {};
  /** The checkout recorded, whose `tokens.ts` a Save's canned answer is built from (`save.ts`). */
  root: string;
  constructor(browser: Browser, out: string, only: string | undefined, lenient: boolean, root: string) {
    this.browser = browser;
    this.out = out;
    this.only = only;
    this.lenient = lenient;
    this.root = root;
  }

  /** Whether the scene is wanted: `only` lists prefixes of scene names. */
  wanted(scene: string): boolean {
    return selects(this.only, scene);
  }

  /** Whether any scene under `prefix` may be wanted. */
  wants(prefix: string): boolean {
    return mayselect(this.only, prefix);
  }

  async context(options: BrowserContextOptions = {}, storage: Record<string, string> = {}): Promise<BrowserContext> {
    const context = await this.browser.newContext({ ...CONTEXT, ...options });
    context.on("page", track);
    await context.clock.install({ time: CLOCK_TIME });
    // A workbench's Save is answered here, never by its server, so no run writes the checkout (`save.ts`).
    await context.route(`**${SAVE_PATH}`, (route) => {
      if (route.request().method() !== "POST") return route.continue();
      const { status, body } = cannedSave(this.root, route.request().postData());
      return route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });
    });
    if (Object.keys(storage).length) {
      await context.addInitScript((entries) => {
        for (const [k, v] of Object.entries(entries)) localStorage.setItem(k, v);
      }, storage);
    }
    return context;
  }

  /**
   * Settles the page, then writes its snapshot, its ARIA tree and a screenshot of each root;
   * with `audited`, then axe's violations, last, so nothing it does is in the pictures. With
   * `scope`, a selector, only the surfaces inside what it names are recorded and audited.
   */
  async capture(page: Page, scene: string, audited = false, scope?: string): Promise<void> {
    if (!this.wanted(scene)) return advance(page);
    const within = withinScope(scope);
    const shot: Recording = await settle(page, within);
    for (const [name, root] of Object.entries(shot.roots)) {
      const locator: Locator = root.index === undefined ? page.locator("[data-loupe-toolbar]") : page.locator(within.surfaces).nth(root.index);
      shot.aria[name] = await locator.ariaSnapshot().catch((error: Error) => `(no ARIA snapshot: ${error.message.split("\n")[0]})`);
      const path = shotFile(this.out, scene, name);
      if (root.index === undefined) await page.screenshot({ path, animations: "disabled", caret: "hide" });
      else await locator.screenshot({ path, animations: "disabled", caret: "hide" });
    }
    if (audited) shot.axe = await audit(page, within);
    writeFileSync(sceneFile(this.out, scene), JSON.stringify(shot));
    this.scenes.push(scene);
    const violations = shot.axe ? `, ${Object.values(shot.axe.failed).reduce((n, nodes) => n + nodes.length, 0)} axe violation(s)` : "";
    process.stdout.write(`  ${scene}: ${Object.values(shot.roots).reduce((n, r) => n + Object.keys(r.entries).length, 0)} elements${violations}\n`);
  }

  /**
   * Drives a flow: each step's action, then its capture. It stops after the last wanted
   * scene, so a focused run (`--only toolbar/light/01-pill`) never fails on a later control.
   * Leniently, a step whose action throws skips the rest of the flow's wanted scenes, with the
   * error: the base has no such control yet. A capture that throws (a screenshot, the audit),
   * or a wait that ran out once its control was there (`Unsettled`), is no missing control,
   * and stops the run on either side.
   * Every scene is audited unless its step says `false` (the peek, see-through by design).
   */
  async flow(page: Page, prefix: string, steps: Step[]): Promise<void> {
    const wanted = steps.map(([name]) => `${prefix}/${name}`).filter((scene) => this.wanted(scene));
    const last = steps.findLastIndex(([name]) => this.wanted(`${prefix}/${name}`));
    for (const [name, act, audited = true] of steps.slice(0, last + 1)) {
      try {
        await act();
      } catch (error) {
        this.undriven(`${prefix}/${name}`, wanted, error);
        return;
      }
      await this.capture(page, `${prefix}/${name}`, audited);
    }
  }

  /**
   * A step that couldn't drive `scene`: leniently, it and the `wanted` scenes not yet taken (the
   * flow's later ones) are new to the diff, with the error, since the base has no such control
   * yet. Otherwise, or when the step's control was there (`Unsettled`), the error stands.
   */
  undriven(scene: string, wanted: string[], error: unknown): void {
    if (!this.lenient || error instanceof Unsettled) throw error;
    const reason = (error instanceof Error ? error.message : String(error)).split("\n")[0]!;
    for (const later of wanted.filter((s) => !this.scenes.includes(s))) this.skipped[later] = reason;
    process.stdout.write(`  ${scene}: couldn't be driven here, so it and the flow's later scenes are new to the diff (${reason})\n`);
  }
}

/** Puts the mouse where it hovers nothing: the page's top-left corner. */
const rest = (page: Page) => page.mouse.move(1, 1);

/**
 * A Toolbar button by the start of its accessible label or its text, the first in the shadow
 * root's order, as the hand harness found them. A handle, not a locator: a piercing locator's
 * `nth()` doesn't follow that order (the page map's "Button ×7" would come before the row's).
 */
async function button(page: Page, label: string): Promise<ElementHandle<Element>> {
  const handle = await page.evaluateHandle((label) => {
    const buttons = [...(document.querySelector("[data-loupe-toolbar]")?.shadowRoot?.querySelectorAll("button") ?? [])];
    return buttons.find((b) => (b.getAttribute("aria-label") || b.textContent || "").trim().startsWith(label)) ?? null;
  }, label);
  const element = handle.asElement();
  if (!element) throw new Error(`the Toolbar has no button "${label}"`);
  return element;
}

/**
 * Clicks in the page, as the hand harness did (`el.click()`): a row low in the middle is clicked
 * where it is, with no scroll a real pointer would need first, and the pointer stays at rest, so
 * no state is measured under a hover it didn't ask for. The hover scenes move the real mouse.
 */
const click = async (target: ElementHandle<Element> | Locator): Promise<void> => {
  const handle: ElementHandle<Element> | null = "elementHandle" in target ? await target.elementHandle() : target;
  if (!handle) throw new Error(`nothing to click: ${String(target)}`);
  await handle.evaluate((el) => (el as HTMLElement).click());
};

const press = async (page: Page, label: string) => click(await button(page, label));

const inToolbar = (page: Page, selector: string) => page.locator(`[data-loupe-toolbar] ${selector}`).first();

/** The hand harness's ten states, in one theme, plus the hovered pill. */
async function toolbarStates(r: Recorder, url: string, theme: "light" | "dark"): Promise<void> {
  const prefix = `toolbar/${theme}`;
  if (!r.wants(prefix)) return;
  const context = await r.context({ colorScheme: theme });
  const page = await context.newPage();
  const launcher = inToolbar(page, "[data-launcher]");
  const group = () => button(page, "Button ×7");
  await r.flow(page, prefix, [
    [
      "01-pill",
      async () => {
        await page.goto(url);
        await launcher.waitFor();
        await rest(page);
      },
    ],
    ["01-pill-hover", () => launcher.hover()],
    [
      "02-list",
      async () => {
        await rest(page);
        await click(launcher);
        await inToolbar(page, "[data-sheet]").waitFor();
      },
    ],
    ["03-row-hover", async () => (await group()).hover()],
    [
      "04-row-open",
      async () => {
        await rest(page);
        await click(await group());
      },
    ],
    [
      "05-armed",
      async () => {
        await click(await group());
        await press(page, "Select one");
      },
    ],
    [
      "06-inspector",
      async () => {
        await press(page, "Select one");
        await press(page, "Inspect Button 1 of 7");
        await page.waitForFunction(() => {
          const root = document.querySelector("[data-loupe-toolbar]")?.shadowRoot;
          return ![...(root?.querySelectorAll("button") ?? [])].some((b) => (b.getAttribute("aria-label") ?? "").startsWith("Inspect Button 2 of 7"));
        });
      },
    ],
    ["07-inspector-multiple", () => press(page, "Select multiple")],
    [
      // A change: the first unchecked chip of a prop row.
      "08-changed",
      async () => {
        await press(page, "Select one");
        await click(page.locator('[data-loupe-toolbar] [data-prop] [role="radio"][aria-checked="false"]').first());
      },
    ],
    [
      // Copy Proposal's details popover.
      "09-details",
      async () => {
        await press(page, "Copy with details");
        await inToolbar(page, '[role="dialog"]').waitFor();
        await suggestedTitle(page);
      },
    ],
    [
      "10-marks-hidden",
      async () => {
        await page.keyboard.press("Escape");
        await page.clock.runFor(1000);
        await press(page, "Hide marks");
      },
    ],
  ]);
  await context.close();
}

/** At 700 × 860 the sheet overlays the page instead of taking a column. */
async function overlay(r: Recorder, url: string, theme: "light" | "dark"): Promise<void> {
  const prefix = `overlay/${theme}`;
  if (!r.wants(prefix)) return;
  const context = await r.context({ colorScheme: theme, viewport: { width: 700, height: 860 } });
  const page = await context.newPage();
  await r.flow(page, prefix, [
    [
      "list",
      async () => {
        await page.goto(url);
        await rest(page);
        await click(inToolbar(page, "[data-launcher]"));
        await inToolbar(page, "[data-sheet]").waitFor();
      },
    ],
    ["inspector", () => press(page, "Inspect Button 1 of 7")],
  ]);
  await context.close();
}

/**
 * The sheet floating over the page in a window wide enough to dock: left floating in this
 * browser (`loupe:dock`), so Float panel is drawn pressed. A base that reads `loupe:dock` but
 * has no Float panel floats the sheet all the same, so it records these scenes too, and what
 * the two share, an axe violation included, isn't new.
 */
async function floating(r: Recorder, url: string, theme: "light" | "dark"): Promise<void> {
  const prefix = `float/${theme}`;
  if (!r.wants(prefix)) return;
  const context = await r.context({ colorScheme: theme }, { "loupe:dock": "floating" });
  const page = await context.newPage();
  await r.flow(page, prefix, [
    [
      "list",
      async () => {
        await load(page, url);
        await openSheet(page);
        const drawn = await page.evaluate(() => {
          const sheet = document.querySelector("[data-loupe-toolbar]")?.shadowRoot?.querySelector('[data-sheet][data-mode="floating"]');
          const tool = sheet?.querySelector("[data-dock]");
          return { floating: sheet != null, tool: tool != null, pressed: tool?.getAttribute("aria-pressed") === "true" };
        });
        if (!drawn.floating) throw new Error("the sheet isn't floating");
        // Where there is a Float panel, it says the sheet floats.
        if (drawn.tool && !drawn.pressed) throw new Error("Float panel isn't pressed while the sheet floats");
      },
    ],
    ["inspector", () => inspectFirst(page)],
  ]);
  await context.close();
}

/** The Toolbar's shadow root's focused element matches `selector`, and `:focus-visible`: a keyboard put it there. */
async function focused(page: Page, selector: string): Promise<void> {
  await page.waitForFunction(
    (selector) => {
      const active = document.querySelector("[data-loupe-toolbar]")?.shadowRoot?.activeElement;
      return Boolean(active?.matches(selector) && active.matches(":focus-visible"));
    },
    selector,
    { polling: 100 },
  );
}

/** Whether the Toolbar's focused element matches `selector` now, without waiting for it. */
const isFocused = (page: Page, selector: string): Promise<boolean> =>
  page.evaluate((selector) => Boolean(document.querySelector("[data-loupe-toolbar]")?.shadowRoot?.activeElement?.matches(selector)), selector);

/** Presses Tab until `target` has focus, then checks the keys put it there (`:focus-visible`). */
async function tabTo(page: Page, target: ElementHandle<Element> | Locator, what: string): Promise<void> {
  const handle: ElementHandle<Element> | null = "elementHandle" in target ? await target.elementHandle() : target;
  if (!handle) throw new Error(`nothing to Tab to: ${what}`);
  const has = (selector: string) => handle.evaluate((el, selector) => el.matches(selector), selector);
  for (let i = 0; i < 120 && !(await has(":focus")); i++) await page.keyboard.press("Tab");
  if (!(await has(":focus-visible"))) throw new Error(`Tab never brought keyboard focus to ${what}`);
}

/** Waits for the Toolbar to draw a button whose label or text starts with `label`, moving the clock on for it. */
async function hasButton(page: Page, label: string): Promise<void> {
  const drawn = (label: string) =>
    [...(document.querySelector("[data-loupe-toolbar]")?.shadowRoot?.querySelectorAll("button") ?? [])].some((b) => (b.getAttribute("aria-label") || b.textContent || "").trim().startsWith(label));
  for (let i = 0; i < 200; i++) {
    if (await page.evaluate(drawn, label)) return;
    await page.clock.runFor(50);
    await page.waitForTimeout(25);
  }
  throw new Error(`the Toolbar never drew a button "${label}"`);
}

/** Opens the sheet from the pill, as 02-list does; the stopped clock moves on until it shows, should its code still be loading. */
async function openSheet(page: Page): Promise<void> {
  await rest(page);
  await click(inToolbar(page, "[data-launcher]"));
  await until(page, () => document.querySelector("[data-loupe-toolbar]")?.shadowRoot?.querySelector("[data-sheet]") != null, "the sheet open");
}

/** The Inspector on the first Button, as 06-inspector has it. */
async function inspectFirst(page: Page): Promise<void> {
  await press(page, "Inspect Button 1 of 7");
  await inspector(page);
}

/** Waits for the Inspector's props, moving the stopped clock on for them. */
const inspector = (page: Page) => until(page, () => document.querySelector("[data-loupe-toolbar]")?.shadowRoot?.querySelector("[data-prop]") != null, "the Inspector");

/**
 * Waits for Copy Proposal's details to take the suggested title. The popover opens with its
 * Title field empty and fills it once `suggestTitle()` answers, which waits on the server
 * (`readProjectContext`'s git commands, behind any Server Action still queued) and the flags'
 * read. `settle` takes two equal snapshots 150ms apart, both empty when that answer is slow:
 * on a full run, a busy machine drew the field without its value and `data-filled` on one
 * side and with them on the other (toolbar/dark/09-details, on #194).
 *
 * It waits in real time, the page's clock left stopped: no timer of the app's stands between
 * the click and the answer. Moving the clock for it, as `until` does, would move it as far as
 * the answer is slow, and an answer slow enough would take an announcement past its clearing
 * (7s) before the capture. The popover is open by then, so a field that never fills throws
 * `Unsettled`: the base's recording doesn't skip the scene as one it can't drive.
 */
async function suggestedTitle(page: Page): Promise<void> {
  const title = () => {
    const field = document.querySelector("[data-loupe-toolbar]")?.shadowRoot?.querySelector('[data-copy-form] input[name="title"]');
    return field instanceof HTMLInputElement ? { value: field.value, filled: field.hasAttribute("data-filled") } : null;
  };
  for (let i = 0; i < 600; i++) {
    const field = await page.evaluate(title);
    if (field && field.value !== "" && field.filled) return;
    await page.waitForTimeout(50);
  }
  const field = await page.evaluate(title);
  throw new Unsettled(`the suggested title never arrived in 30s; ${field ? `the Title field holds "${field.value}"` : "the popover has no Title field"}`);
}

/**
 * The states the hand harness had no step for: Undo after a reset, the Alt peek, the copy
 * toast, Gone (the selected Instance unmounted under the Inspector), a refused copy's card, and
 * the Reset all confirm.
 */
async function moreStates(r: Recorder, url: string, theme: "light" | "dark"): Promise<void> {
  const prefix = `states/${theme}`;
  if (!r.wants(prefix)) return;
  const context = await r.context({ colorScheme: theme });
  // Copy Proposal writes to the clipboard, and its toast says it did.
  await context.grantPermissions(["clipboard-read", "clipboard-write"], { origin: new URL(url).origin });
  const page = await context.newPage();
  await r.flow(page, prefix, [
    [
      // A change, then Reset all, its confirm answered: the footer offers to put it back.
      "undo",
      async () => {
        await load(page, url);
        await openSheet(page);
        await inspectFirst(page);
        await click(page.locator('[data-loupe-toolbar] [data-prop] [role="radio"][aria-checked="false"]').first());
        await hasButton(page, "Reset this Instance");
        await press(page, "Reset all");
        // ↺ asks first, and its confirm's own Reset all answers it. A base from before the
        // confirm acts at once, and goes straight to Undo.
        await until(
          page,
          () => {
            const root = document.querySelector("[data-loupe-toolbar]")?.shadowRoot;
            return root?.querySelector("[data-reset-confirm-reset]") != null || [...(root?.querySelectorAll("button") ?? [])].some((b) => b.textContent?.trim() === "Undo");
          },
          "the Reset all confirm, or Undo",
        );
        const confirm = inToolbar(page, "[data-reset-confirm-reset]");
        if ((await confirm.count()) > 0) await click(confirm);
        await hasButton(page, "Undo");
      },
    ],
    [
      // A lone Alt, held past PEEK_DELAY (200ms): `settle` runs the clock 3s on with it down.
      // Not audited: the panel is see-through on purpose, for the page under it.
      "peek",
      () => page.keyboard.down("Alt"),
      false,
    ],
    [
      // Undo taken, then Copy Proposal: its toast, 3s into its 4s, alone in the bar slot.
      "copy-toast",
      async () => {
        await page.keyboard.up("Alt");
        // The undo bar's Undo, by its name, which a base from before the bar slot gives
        // its underlined Undo too.
        await press(page, "Undo");
        // Copy Proposal stays off until the footer has counted Undo's change, which it does on a
        // timer: `disabled` before the footer took one row, `aria-disabled` since.
        await until(
          page,
          () => document.querySelector("[data-loupe-toolbar]")?.shadowRoot?.querySelector("[data-copy]:not([disabled]):not([aria-disabled])") != null,
          "Copy Proposal enabled",
        );
        // The count Undo put back ("1 change") is said with it, and the announcer writes it
        // 100ms later. A copy said within those 100ms joins it ("1 change. Copied …"), and
        // whether it is hangs on how fast the clipboard answers. So the count is heard first,
        // as a person who reads it before pressing Copy hears it.
        await until(
          page,
          () => {
            const root = document.querySelector("[data-loupe-toolbar]")?.shadowRoot;
            // Said from hidden text before the footer took one row; its visible words since.
            const count = (root?.querySelector("[data-footer-count] .sr-only") ?? root?.querySelector("[data-footer-count]"))?.textContent?.trim();
            return Boolean(count) && root?.querySelector('[data-announcer] [role="status"]')?.textContent === count;
          },
          "the count said",
        );
        await press(page, "Copy Proposal");
        await until(page, () => Boolean(document.querySelector("[data-loupe-toolbar]")?.shadowRoot?.querySelector("[data-copy-toast]")), "the copy toast");
      },
    ],
    [
      // A menu's item selected while the menu is open, then the menu closed with Esc: "Not on the page now".
      "gone",
      async () => {
        // Back to the list, whose page map has a block for each Instance on the page. The menu
        // opens and closes on the library's timers: the stopped clock is moved on for them.
        await press(page, "All components");
        await hasButton(page, "Inspect DropdownMenu 1 of 6");
        await page.locator('main button[aria-label="Actions for Ana Souza"]').click();
        await until(page, () => document.querySelector('[role="menu"]') !== null, "Ana's menu open");
        await rest(page);
        await hasButton(page, "Inspect DropdownMenuItem 1 of 2");
        await press(page, "Inspect DropdownMenuItem 1 of 2");
        await inspector(page);
        await page.keyboard.press("Escape");
        await until(page, () => document.querySelector('[role="menu"]') === null, "Ana's menu closed");
        await page.waitForFunction(() => document.querySelector("[data-loupe-toolbar]")?.shadowRoot?.textContent?.includes("Not on the page now"), undefined, { polling: 100 });
      },
    ],
    [
      // Back to the list, then Copy Proposal with the clipboard refusing it: the card at the top
      // of the middle, focus on its heading. Last, so the refusing clipboard is left to no other step.
      "copy-refused",
      async () => {
        await press(page, "All components");
        await hasButton(page, "Inspect DropdownMenu 1 of 6");
        await page.evaluate(() => {
          const refuse = () => Promise.reject(new DOMException("Write permission denied.", "NotAllowedError"));
          Object.assign(navigator.clipboard, { write: refuse, writeText: refuse });
        });
        await press(page, "Copy Proposal");
        await until(
          page,
          () => {
            const root = document.querySelector("[data-loupe-toolbar]")?.shadowRoot;
            return root?.activeElement?.matches("[data-not-copied] h3") === true;
          },
          "the refused card, its heading focused",
        );
        await steadyProposal(page);
      },
    ],
    [
      // The refused card closed, then ↺: the Reset all confirm stands over the footer, on Cancel,
      // the list behind it inert and dimmed, which axe's colour contrast then leaves out. Last:
      // a base from before the confirm can't draw it.
      "reset-confirm",
      async () => {
        await click(inToolbar(page, "[data-not-copied-close]"));
        await press(page, "Reset all");
        await until(
          page,
          () => {
            const root = document.querySelector("[data-loupe-toolbar]")?.shadowRoot;
            const active = root?.activeElement;
            return active?.matches("[data-reset-confirm] [data-alert-dialog-close]") === true && active.textContent?.trim() === "Cancel";
          },
          "the Reset all confirm, Cancel focused",
        );
      },
    ],
  ]);
  await context.close();
}

/**
 * The refused card's Proposal text, held steady between runs: it names the checkout's commit
 * and whether its tree was dirty, which differ between the base and the head, and times whose
 * milliseconds follow how long the server took to answer; and, should either differ, the
 * repository's name and Loupe's version. Each is written over in the text box, which is all
 * the snapshot (its text, and its value), the ARIA tree and the screenshot read of it. The
 * field is controlled, so a draw of the card would write the app's text back, as its value
 * and as its default value (its text): both are pinned to the steady text, their setters
 * no-ops, until the page goes.
 */
async function steadyProposal(page: Page): Promise<void> {
  await page.evaluate(() => {
    const box = document.querySelector("[data-loupe-toolbar]")?.shadowRoot?.querySelector<HTMLTextAreaElement>("[data-not-copied] textarea");
    if (!box) throw new Error("the refused card has no Proposal text");
    const steady = box.value
      .replace(/^[\w.-]+@([0-9a-f]{7}|unknown commit)( \(uncommitted changes\))?/m, "<repo>@<commit>")
      .replace(/("repo": )("[^"]*"|null)/g, '$1"<repo>"')
      .replace(/("commit": )("[0-9a-f]{7,40}"|null)/g, '$1"<commit>"')
      .replace(/("dirty": )(true|false|null)/g, "$1false")
      .replace(/("playgroundVersion": )("[^"]*"|null)/g, '$1"<version>"')
      .replace(/\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z/g, "2026-01-15T12:00:00.000Z");
    box.textContent = steady;
    box.value = steady;
    for (const name of ["value", "defaultValue"]) Object.defineProperty(box, name, { configurable: true, get: () => steady, set: () => {} });
  });
}

/**
 * The reader's settings: a 20px default text size (Chromium's own setting, through CDP, as
 * the browser's preference would set it), forced colours, and a 320px window (WCAG 1.4.10),
 * each with the pill, the list and the Inspector.
 */
async function settings(r: Recorder, url: string, theme: "light" | "dark"): Promise<void> {
  const variants: [string, BrowserContextOptions, boolean][] = [
    ["20px", {}, true],
    ["forced", { forcedColors: "active" }, false],
    ["320", { viewport: { width: 320, height: 720 } }, false],
  ];
  for (const [name, options, large] of variants) {
    const prefix = `settings/${theme}/${name}`;
    if (!r.wants(prefix)) continue;
    const context = await r.context({ colorScheme: theme, ...options });
    const page = await context.newPage();
    await r.flow(page, prefix, [
      [
        "pill",
        async () => {
          if (large) await (await context.newCDPSession(page)).send("Page.setFontSizes", { fontSizes: { standard: 20 } });
          await load(page, url);
        },
      ],
      ["list", () => openSheet(page)],
      ["inspector", () => inspectFirst(page)],
    ]);
    await context.close();
  }
}

/** The pill docked at each side of the window, halfway along it (`loupe:launcher`, launcher-place.ts). */
async function pillEdges(r: Recorder, url: string, theme: "light" | "dark"): Promise<void> {
  for (const edge of ["top", "right", "bottom", "left"]) {
    const prefix = `pill/${theme}`;
    if (!r.wanted(`${prefix}/${edge}`)) continue;
    const context = await r.context({ colorScheme: theme }, { "loupe:launcher": JSON.stringify({ edge, at: 0.5 }) });
    const page = await context.newPage();
    await r.flow(page, prefix, [
      [
        edge,
        () => load(page, url),
      ],
    ]);
    await context.close();
  }
}

/**
 * Keyboard focus, from real key presses, so `:focus-visible` matches: Alt+Shift+L to the pill,
 * then, with the sheet open, to the list's heading, Shift+Tab from there back to the start's
 * tiles, and Tab through the page map's stop to the first row; then, with a change
 * made, Tab to Copy Proposal's ⌃ and Enter, so its details open with the Title field focused
 * by the keys.
 */
async function keyboardFocus(r: Recorder, url: string, theme: "light" | "dark"): Promise<void> {
  const prefix = `focus/${theme}`;
  if (!r.wants(prefix)) return;
  const context = await r.context({ colorScheme: theme });
  const page = await context.newPage();
  await r.flow(page, prefix, [
    [
      "pill",
      async () => {
        await load(page, url);
        await page.keyboard.press("Alt+Shift+KeyL");
        await focused(page, "[data-launcher], [data-launcher] *");
      },
    ],
    [
      "heading",
      async () => {
        // Esc gives focus back to the page; the sheet opens; the keys bring focus to its heading.
        await page.keyboard.press("Escape");
        await openSheet(page);
        await page.keyboard.press("Alt+Shift+KeyL");
        await focused(page, "h1, h2, h3, [data-view-heading]");
      },
    ],
    [
      "row",
      async () => {
        // Back from the list's heading to the start's tiles, then Tab through the page map's one
        // stop, under the tiles, and on into the rows: the heading is no stop of its own. Until the
        // tiles rather than a set count, since the base's map sits after the heading: one press
        // there, two here.
        for (let i = 0; i < 4 && !(await isFocused(page, "[data-start-tool]")); i++) await page.keyboard.press("Shift+Tab");
        if (!(await isFocused(page, "[data-start-tool]"))) throw new Error("Shift+Tab from the list's heading never reached the start's tiles");
        await page.keyboard.press("Tab");
        await focused(page, "[data-page-map] [data-map-block]");
        await tabTo(page, await button(page, "Button ×7"), 'the "Button ×7" row');
      },
    ],
    [
      "details",
      async () => {
        // A change, as 08-changed makes it, so the ⌃ takes a press once the footer has counted it.
        await inspectFirst(page);
        await click(page.locator('[data-loupe-toolbar] [data-prop] [role="radio"][aria-checked="false"]').first());
        await until(
          page,
          () => document.querySelector("[data-loupe-toolbar]")?.shadowRoot?.querySelector("[data-copy-details]:not([disabled]):not([aria-disabled])") != null,
          "the ⌃ enabled",
        );
        // Focus in the Toolbar, by its keys if the Inspector didn't keep it there, then Tab to the ⌃.
        const inside = () => page.evaluate(() => document.querySelector("[data-loupe-toolbar]")?.shadowRoot?.activeElement != null);
        if (!(await inside())) await page.keyboard.press("Alt+Shift+KeyL");
        await tabTo(page, inToolbar(page, "[data-copy-details]"), "Copy Proposal's ⌃");
        await page.keyboard.press("Enter");
        await focused(page, '[data-copy-form] input[name="title"]');
        await suggestedTitle(page);
      },
    ],
  ]);
  await context.close();
}

/**
 * Waits until the page has drawn a frame: an IntersectionObserver's first callback comes after
 * one. Not `requestAnimationFrame`, which is the clock's, and never fires while it is stopped.
 *
 * Only the wait running out is `Unsettled`. Anything else it fails with (the browser closed,
 * the page crashed) stands as Playwright said it, so the run's last line names what happened.
 */
export async function drawn(page: Page): Promise<void> {
  await page.evaluate(() => {
    const w = window as unknown as { __visualDrawn?: boolean };
    w.__visualDrawn = false;
    const watch = new IntersectionObserver(() => {
      watch.disconnect();
      w.__visualDrawn = true;
    });
    watch.observe(document.documentElement);
  });
  await page.waitForFunction(() => (window as unknown as { __visualDrawn?: boolean }).__visualDrawn === true, undefined, { polling: 25, timeout: 6000 }).catch((error: unknown) => {
    throw error instanceof errors.TimeoutError ? new Unsettled(`${page.url()} drew no frame in 6s`) : error;
  });
}

/**
 * Brings each of the front page's cards into view until its stage has drawn its surface, then
 * scrolls back to the top. A page from before the cards has none, and draws as it is.
 *
 * The clock is stopped first, and a frame is drawn after the last scroll, before a capture
 * moves the clock, for the Popover card (`ui/all`). UI SDK places its box by CSS anchoring
 * (`position-anchor`, with the offset and the padding as margins: `margin-bottom: 10px` and
 * `margin-top: 8px`), and checks that the box is where its anchor puts it: on each
 * `requestAnimationFrame` while something moves, and every 500ms. After a scroll, Chromium
 * moves an anchored box only as it draws the next frame, so UI SDK lets one check find the box
 * a scroll behind. When the next check finds it behind too, UI SDK drops anchoring for good,
 * and places the box itself from then on (`left`, `top`, `margin: 0`), on those same timers.
 * The clock's `requestAnimationFrame` is a timer, not a frame: while the clock ran, two checks
 * could fire between a scroll and the frame after it, in some runs alone. The snapshot then
 * had both margins at 0, and the card's picture no box: a screenshot scrolls the card into
 * view with the clock stopped, where a box placed from a timer stays behind.
 */
async function drawCards(page: Page): Promise<void> {
  await pause(page);
  const stages = page.locator(".wb-tile-stage");
  for (const stage of await stages.all()) {
    await stage.scrollIntoViewIfNeeded();
    await stage.locator("[data-loupe-surface]").waitFor({ timeout: 5000 });
  }
  await page.evaluate(() => scrollTo(0, 0));
  await drawn(page);
}

/** What tells one package's workbench from another's: its nav's name, and the key the page keeps the reader's settings under. */
const WORKBENCHES: Record<Workbench, { nav: string; storage: string; what: string }> = {
  ui: { nav: "Primitives", storage: "loupe-ui-workbench", what: "primitive" },
  patterns: { nav: "Patterns", storage: "loupe-patterns-workbench", what: "pattern" },
};

/**
 * Each page of a package's workbench (`ui/<primitive>`, `patterns/<pattern>`), by its folder
 * (`#<folder>`), and its front page of cards (`ui/all`, `patterns/all`): at 16px, at 20px and under forced colours. Both are drawn by `@loupe/ui`'s
 * workbench shell, so one recorder reads either. The 16px page is also audited, on its
 * surfaces; the `@20px` and `@forced` recordings aren't.
 */
async function workbench(r: Recorder, url: string, name: Workbench): Promise<void> {
  const { nav, storage, what } = WORKBENCHES[name];
  const variants = [
    ["", {}, "16", true],
    ["@20px", {}, "20", false],
    ["@forced", { forcedColors: "active" }, "16", false],
  ] as const;
  for (const [variant, options, size, audited] of variants) {
    // The text size is kept in storage, which the workbench reads: it has no control of its own.
    const context = await r.context(options, { [`${storage}:text-size`]: size });
    const index = await context.newPage();
    await index.goto(url);
    // The nav is drawn by React after the page loads: wait for it, or no page would be found.
    const links = index.locator(`nav[aria-label="${nav}"] a`);
    await links.first().waitFor();
    const ids = await links.evaluateAll((all) => all.map((a) => (a.getAttribute("href") ?? "").slice(1)).filter((id) => id && id !== "all"));
    if (ids.length === 0) throw new Error(`the ${name} workbench at ${url} lists no ${what}`);
    await index.close();
    // The front page (`<workbench>/all`): a card a page, each drawing its preview as it nears the window, so each is brought into view first, then the page goes back to its top.
    if (r.wanted(`${name}/all${variant}`)) {
      const front = await context.newPage();
      await front.goto(`${url}#all`);
      await front.locator("main h1").waitFor();
      await drawCards(front);
      await rest(front);
      await r.capture(front, `${name}/all${variant}`, audited);
      await front.close();
    }
    for (const id of ids) {
      const scene = `${name}/${id}${variant}`;
      if (!r.wanted(scene)) continue;
      const page = await context.newPage();
      await page.goto(`${url}#${id}`);
      await page.locator("[data-loupe-surface]").first().waitFor();
      await rest(page);
      await r.capture(page, scene, audited);
      await page.close();
    }
    await context.close();
  }
}

/** A prop's field in the Part panel's Props section: its options, a radio each, or on an older base a select of them. */
const propField = (page: Page, field: string) => page.locator(`dialog[open] .wb-part-props :is(select, [role="radiogroup"])[aria-label="${field}"]`);

/** Sets a prop by its field: "N more" opened first, where the prop is under it, as a reader does. */
async function setProp(page: Page, field: string, option: string) {
  const found = propField(page, field);
  if (await found.evaluate((element) => element.tagName === "SELECT")) {
    await found.selectOption({ label: option }, { timeout: 5000 });
    return;
  }
  const fold = page.locator("dialog[open] .wb-part-props details:not([open])", { has: page.locator(`[role="radiogroup"][aria-label="${field}"]`) });
  if ((await fold.count()) > 0) await fold.locator("summary").click({ timeout: 5000 });
  await found.getByRole("radio", { name: option, exact: true }).click({ timeout: 5000 });
}

/** Opens the Part panel's colours and shadows, each from its value, until `swatches` are drawn: on an older base they are drawn from the start. */
async function openSwatches(page: Page, swatches: Locator) {
  const closed = page.locator('dialog[open] .wb-part-panel .wb-tweak-open[aria-expanded="false"]');
  await swatches.or(closed).first().waitFor({ timeout: 5000 });
  while ((await swatches.count()) === 0 && (await closed.count()) > 0) await closed.first().click({ timeout: 5000 });
}

/**
 * The frame each workbench's isolated view is recorded on: a page, its frame's title, and the
 * part pinned in it, the first element on the light board that the selector finds; the part each
 * of Text and Radius is drawn on, one with text of its own and one rounded; the token tweaked
 * on the pinned part in `…-tweak`, by its field's name, and the value typed there; the colour
 * tweaked in `…-tweak-colour`, by its swatches' group (its token and theme) and the step chosen;
 * the row swapped in `…-tweak-swap`, by its property, and the token chosen for it; where the page
 * has a Playground, the prop changed in `…-playground-tweak`, by its field's name, and the option
 * chosen there; the prop of the pinned part's component changed on the frame in `…-prop-tweak`,
 * the same way; and, for `…-state`, the state the pinned part is held in, by its toggle's name and
 * the attribute it sets: the Button's own hover, the ring every part draws as it has the keyboard's
 * focus.
 */
type Inspected = {
  page: string;
  /** The frame's title, then any it had before: a base from before its rename still has the old one. */
  frame: readonly string[];
  part: string;
  text: string;
  radius: string;
  tweak: { field: string; value: string };
  colour: { group: string; step: string };
  /** A token swapped in one row's Swap select, and the `.css` its Save writes. */
  swap: { property: string; token: string; file: string };
  prop?: { field: string; option: string };
  /** A prop of the pinned part's own component changed on the example frame (`…-prop-tweak`), by its field's name, and the option chosen. */
  instance?: { field: string; option: string };
  state: { toggle: string; attribute: string };
};
const INSPECTED: Record<Workbench, Inspected> = {
  ui: {
    page: "button",
    frame: ["Variants", "Looks"],
    part: "button",
    text: "button",
    radius: "button",
    tweak: { field: "height-lg", value: "44" },
    colour: { group: "primary, dark", step: "grey[84]" },
    swap: { property: "border-radius", token: "radius-full", file: "button.css" },
    prop: { field: "size", option: "lg" },
    instance: { field: "size", option: "md" },
    state: { toggle: "Hover", attribute: "data-wb-hover" },
  },
  patterns: {
    page: "legend",
    frame: ["Marks", "Every state"],
    part: "[data-legend]",
    text: "[data-legend]",
    radius: '[data-legend-mark="shown"]',
    tweak: { field: "space-lg", value: "16" },
    colour: { group: "faint, light, color", step: "grey[37]" },
    swap: { property: "min-height", token: "height-lg", file: "legend.css" },
    state: { toggle: "Focus ring", attribute: "data-wb-focus-visible" },
  },
};

/**
 * The isolated view (the shell's `inspect/focus.tsx`) on one frame of each workbench, opened by
 * the frame's Inspect button, the page light and dark: `inspect/<theme>/<workbench>-<page>`;
 * then with a part pinned by a click on the light board, the pointer at rest off the boards
 * (`inspect/<theme>/<workbench>-<page>-pinned`): its outline on both, its chip on the light one.
 * The boards alone are recorded and audited (`dialog[open]`): the page behind is inert, and the
 * workbench's own scenes record it; the outline and its chip, drawn over a board's surface, are
 * in its pictures. A base without the button, or whose view draws no breadcrumb as a part is
 * pinned, can't drive the scene: it is new. One with the button whose view then draws no two
 * boards fails its capture, on either side.
 *
 * Bounds, the tool on as the view opens, draws the pinned part's `W × H` pill and guides there.
 * Then, the part still pinned and focus on the board it was clicked on, B pressed there: tools
 * off, the component live, the pinned outline and chip alone (`…-off`). A base whose strip never
 * says the component is live can't drive it: it is new.
 *
 * Then the view opened again from the keyboard, Enter on the frame's Inspect button: focus on
 * the light board, the cursor on the outermost part, its outline on both boards and its chip on
 * the light one (`…-keyboard`); and P pressed on that board, the parts tree open beside the
 * boards (`…-tree`). The tree is the shell's own markup, not a Loupe root, so these pictures
 * hold the boards it narrows and the outline over them; the shell's tests check the tree's
 * roles and keys. A base whose board takes no focus, or whose view opens no tree, can't drive
 * them: they are new.
 *
 * Then Text and Radius, each on a part pinned by a click on the light board, the tool's key pressed
 * there (`…-text`, `…-radius`): Text's bands, baselines and type pill on a part with text of its
 * own, Radius' arcs and pill on a rounded one, the Part panel open beside the boards. A base whose
 * strip draws the tool disabled can't drive them: they are new.
 *
 * Then the Part panel, at 16px and at the page's 20px text size (`…-panel`, `…-panel@20px`):
 * the part pinned by a click as above, recorded once the panel's table is drawn. The panel is the
 * shell's markup too: these pictures hold the boards it narrows, the pinned pill saying its tokens
 * at either size; the shell's tests check the panel's table and keys. A base with no panel can't
 * drive them: they are new. While a part is pinned the panel is open, so `…-pinned` and `…-off`
 * draw the boards it narrows as well.
 *
 * Then a tweak (`…-tweak`): the part pinned by a click as for `…-panel`, Tweak switched on in the
 * panel's head, and a value typed in one token's field, focus left there. Both boards draw the
 * part at the new value, and the other parts the token moves outlined dashed on both. The panel's
 * marks and the boards' "Tweaked" are the shell's markup, which its tests check. A base with no
 * Tweak switch can't drive it: it is new.
 *
 * Then Save (`…-save`, `…-save-moved`): `…-tweak`'s steps, then "1 tweak" opened and Save…
 * pressed, its confirm popover standing; and, for `…-save-moved`, the popover's Save pressed too,
 * against the canned 409 every context routes a Save to (`save.ts`, so no run writes the checkout):
 * its alert line, and its header rebased on the file's text. The popover is the shell's markup, which
 * its tests check: these pictures hold the boards beside it, still drawing the tweak. A base with no
 * Save can't drive them: they are new.
 *
 * Then a colour tweaked (`…-tweak-colour`): the same, the swatches opened from the value and one chosen for one theme instead,
 * focus left on it. That theme's board alone draws the part, and any other part the colour draws,
 * in the step chosen, and says "Tweaked"; the other draws as it did. A base whose Tweak mode has
 * no swatches can't drive it: it is new.
 *
 * Then a token swapped (`…-tweak-swap`): the same, another token of its family chosen in one row's
 * Swap select, focus left there. Both boards draw the pinned part alone with it, by its own style:
 * the Button's corners at `radius-full`, the Legend's least height at `height-lg`. A base whose Tweak
 * mode has no Swap select can't drive it: it is new.
 *
 * Then that swap saved (`…-tweak-swap-save`): `…-tweak-swap`'s steps, then "1 tweak" opened and
 * Save… pressed, its confirm popover standing, with the `.css` it writes and the parts its rule moves
 * too. Nothing is pressed in it, so no Save reaches the canned answer. A base whose Save leaves a
 * swap to copy can't drive it: it is new.
 *
 * Then a prop (`…-playground-tweak`, `@loupe/ui`'s alone: the patterns have no Playground): the
 * view opened by the Playground frame's Inspect button, its component pinned by a click on the
 * light board, Tweak switched on, and an option chosen in one prop's field, focus left there. Both
 * boards draw the component with the prop changed. A base with no Inspect button on the Playground
 * frame, or no Props to change, can't drive it: it is new.
 *
 * Then a prop on the example's frame (`…-prop-tweak`, `@loupe/ui`'s alone): the view opened by the
 * frame's Inspect button, its part pinned by a click on the light board (the Button, whose
 * component the props file knows), Tweak switched on, and an option chosen in one of its props'
 * fields, focus left there: React's renderer draws that Button alone with it, on both boards, the
 * Primary Button at `md`. A base whose example frames have no Props to change can't drive it: it
 * is new.
 *
 * Then Spacing (`…-spacing`): the part pinned by a click as above, and S pressed on the light
 * board, once its bands are drawn: the Button's padding, the Legend's padding and its gaps, each
 * pill with its token. A base with no Spacing to draw can't drive it: it is new.
 *
 * Last, a forced state (`…-state`): the part pinned by a click and Tweak switched on as for
 * `…-tweak`, and one of the State section's toggles pressed: the Button held in its hover, the
 * Legend in its focus ring, on both boards, drawn from the forced copy of the surface's sheets.
 * The section is the shell's markup, which its tests check. A base with no State section can't
 * drive it: it is new.
 */
async function inspected(r: Recorder, url: string, name: Workbench): Promise<void> {
  const { page: id, frame, part, text, radius, tweak, colour, swap, prop, instance, state } = INSPECTED[name];
  // What the flows below do alike: open the frame's view by its Inspect button, wait for its two
  // boards (one missing fails the run), and pin the part by a click on the light board.
  //
  // Transitions are off (`freeze`) before the view opens, as `load` has them, and again once its
  // boards are there, in their new shadow roots: cut short by a capture's own freeze instead, the
  // opening's 1.01 scale could leave the view's layer rastered at the scale it had then.
  const loaded = async (page: Page) => {
    await page.goto(`${url}#${id}`);
    await page.locator("[data-loupe-surface]").first().waitFor();
    await page.evaluate(freeze);
  };
  const inspect = (page: Page, titles = frame) => page.getByRole("button", { name: new RegExp(`^Inspect: (${titles.join("|")})$`) });
  const boards = async (page: Page) => {
    await page.locator("dialog[open] [data-loupe-surface]").nth(1).waitFor();
    await page.evaluate(freeze);
  };
  // The pin's click is sent in the page, as `click` does on the Toolbar, with the mouse put at
  // rest first: pinning opens the Part panel, which narrows the boards, so a mouse left on one is
  // soon over another part. Chromium then sends a hover of its own, some frames later, which landed
  // before or after the mouse was moved away: the Button's second variant, slid under the pointer,
  // kept its measured box in its label (`variant="secondary" · 98 × 36`) in some runs alone. A board
  // lets a click whose `detail` is 0, the keyboard's, through to its component, so this one says 1.
  // The boards then glide to the part, the panel coming in with them: what follows waits for both.
  const pinByClick = async (page: Page, selector = part) => {
    await rest(page);
    await page.locator("dialog[open] [data-loupe-surface]").first().locator(selector).first().dispatchEvent("click", { detail: 1 }, { timeout: 5000 });
    await still(page);
  };
  for (const theme of ["light", "dark"] as const) {
    const scene = `inspect/${theme}/${name}-${id}`;
    const pinned = `${scene}-pinned`;
    const off = `${scene}-off`;
    // The wanted scenes among those a step leads to: it runs while there is one.
    const leadingTo = (...scenes: string[]) => scenes.filter((each) => r.wanted(each));
    const wanted = leadingTo(scene, pinned, off);
    if (!wanted.length) continue;
    const context = await r.context({ colorScheme: theme });
    try {
      const page = await context.newPage();
      await loaded(page);
      try {
        await inspect(page).click({ timeout: 5000 });
      } catch (error) {
        r.undriven(scene, wanted, error);
        continue;
      }
      await boards(page);
      await rest(page);
      await r.capture(page, scene, true, "dialog[open]");
      if (!leadingTo(pinned, off).length) continue;
      try {
        await pinByClick(page);
        await page.locator('dialog[open] nav[aria-label="Pinned part"]').waitFor({ timeout: 5000 });
      } catch (error) {
        r.undriven(pinned, leadingTo(pinned, off), error);
        continue;
      }
      await r.capture(page, pinned, true, "dialog[open]");
      if (!r.wanted(off)) continue;
      try {
        await page.locator('dialog[open] [data-wb-isolated-board][data-theme="light"]').press("b");
        await page.locator('dialog[open] [role="toolbar"]').getByText("Component live").waitFor({ timeout: 5000 });
      } catch (error) {
        r.undriven(off, [off], error);
        continue;
      }
      await r.capture(page, off, true, "dialog[open]");
    } finally {
      await context.close();
    }
  }
  for (const theme of ["light", "dark"] as const) {
    const keyboard = `inspect/${theme}/${name}-${id}-keyboard`;
    const tree = `inspect/${theme}/${name}-${id}-tree`;
    const wanted = [keyboard, tree].filter((each) => r.wanted(each));
    if (!wanted.length) continue;
    const context = await r.context({ colorScheme: theme });
    try {
      const page = await context.newPage();
      await loaded(page);
      await rest(page);
      const board = page.locator('dialog[open] [data-wb-isolated-board][data-theme="light"]');
      try {
        await inspect(page).focus({ timeout: 5000 });
        await page.keyboard.press("Enter");
      } catch (error) {
        r.undriven(keyboard, wanted, error);
        continue;
      }
      await boards(page);
      try {
        await board.and(page.locator(":focus")).waitFor({ timeout: 5000 });
      } catch (error) {
        r.undriven(keyboard, wanted, error);
        continue;
      }
      await r.capture(page, keyboard, true, "dialog[open]");
      if (!r.wanted(tree)) continue;
      try {
        await board.press("p");
        await page.locator('dialog[open] [role="tree"]').waitFor({ timeout: 5000 });
      } catch (error) {
        r.undriven(tree, [tree], error);
        continue;
      }
      await r.capture(page, tree, true, "dialog[open]");
    } finally {
      await context.close();
    }
  }
  for (const theme of ["light", "dark"] as const) {
    for (const [tool, key, selector] of [
      ["Text", "t", text],
      ["Radius", "r", radius],
    ] as const) {
      const scene = `inspect/${theme}/${name}-${id}-${tool.toLowerCase()}`;
      if (!r.wanted(scene)) continue;
      const context = await r.context({ colorScheme: theme });
      try {
        const page = await context.newPage();
        await loaded(page);
        try {
          await inspect(page).click({ timeout: 5000 });
        } catch (error) {
          r.undriven(scene, [scene], error);
          continue;
        }
        await boards(page);
        // A base whose strip draws the tool disabled leaves it off: the scene is new to it.
        try {
          await pinByClick(page, selector);
          await page.locator('dialog[open] nav[aria-label="Pinned part"]').waitFor({ timeout: 5000 });
          await page.locator('dialog[open] [data-wb-isolated-board][data-theme="light"]').press(key);
          await page.locator('dialog[open] [role="toolbar"]').getByRole("button", { name: tool, pressed: true }).waitFor({ timeout: 5000 });
        } catch (error) {
          r.undriven(scene, [scene], error);
          continue;
        }
        // A tool on whose pinned part draws no pill fails the run, on either side.
        await page.locator("dialog[open] .wb-label").first().waitFor({ timeout: 5000 });
        await r.capture(page, scene, true, "dialog[open]");
      } finally {
        await context.close();
      }
    }
  }
  const { storage } = WORKBENCHES[name];
  for (const theme of ["light", "dark"] as const) {
    for (const [variant, size] of [
      ["", "16"],
      ["@20px", "20"],
    ] as const) {
      const panel = `inspect/${theme}/${name}-${id}-panel${variant}`;
      if (!r.wanted(panel)) continue;
      // The text size is kept in storage, which the workbench reads, as on its pages.
      const context = await r.context({ colorScheme: theme }, { [`${storage}:text-size`]: size });
      try {
        const page = await context.newPage();
        await loaded(page);
        try {
          await inspect(page).click({ timeout: 5000 });
        } catch (error) {
          r.undriven(panel, [panel], error);
          continue;
        }
        await boards(page);
        // A base before the panel draws none: the scene is new to it.
        try {
          await pinByClick(page);
          await page.locator("dialog[open] .wb-part-panel").waitFor({ timeout: 5000 });
        } catch (error) {
          r.undriven(panel, [panel], error);
          continue;
        }
        // A panel drawn whose values never come fails the run, on either side.
        await page.locator("dialog[open] .wb-part-panel table").waitFor({ timeout: 5000 });
        await r.capture(page, panel, true, "dialog[open]");
      } finally {
        await context.close();
      }
    }
  }
  for (const theme of ["light", "dark"] as const) {
    const tweaked = `inspect/${theme}/${name}-${id}-tweak`;
    if (!r.wanted(tweaked)) continue;
    const context = await r.context({ colorScheme: theme });
    try {
      const page = await context.newPage();
      await loaded(page);
      try {
        await inspect(page).click({ timeout: 5000 });
      } catch (error) {
        r.undriven(tweaked, [tweaked], error);
        continue;
      }
      await boards(page);
      // A base before the panel, or before its Tweak switch, can't tweak: the scene is new to it.
      try {
        await pinByClick(page);
        await page.locator("dialog[open] .wb-part-panel table").waitFor({ timeout: 5000 });
        await page.locator('dialog[open] .wb-part-panel [role="switch"]').click({ timeout: 5000 });
      } catch (error) {
        r.undriven(tweaked, [tweaked], error);
        continue;
      }
      // A switch whose field never comes, or whose value never reaches the boards, fails the run.
      await page.locator(`dialog[open] .wb-part-panel input[aria-label="${tweak.field}"]`).fill(tweak.value, { timeout: 5000 });
      await page.locator('dialog[open] [data-wb-isolated-board][aria-label="Light board, tweaked"]').waitFor({ timeout: 5000 });
      await page.locator('dialog[open] .wb-pick-outline[data-look="also"]').first().waitFor({ timeout: 5000 });
      await r.capture(page, tweaked, true, "dialog[open]");
    } finally {
      await context.close();
    }
  }
  for (const theme of ["light", "dark"] as const) {
    for (const [suffix, pressed] of [
      ["save", false],
      ["save-moved", true],
    ] as const) {
      const saved = `inspect/${theme}/${name}-${id}-${suffix}`;
      if (!r.wanted(saved)) continue;
      const context = await r.context({ colorScheme: theme });
      try {
        const page = await context.newPage();
        await loaded(page);
        try {
          await inspect(page).click({ timeout: 5000 });
        } catch (error) {
          r.undriven(saved, [saved], error);
          continue;
        }
        await boards(page);
        // `…-tweak`'s steps: a base before the panel, its Tweak switch or its Save can't drive it, and the scene is new to it.
        const save = page.locator("dialog[open] .wb-part-panel .wb-tweak-actions").getByRole("button", { name: "Save 1 tweak…", exact: true });
        try {
          await pinByClick(page);
          await page.locator("dialog[open] .wb-part-panel table").waitFor({ timeout: 5000 });
          await page.locator('dialog[open] .wb-part-panel [role="switch"]').click({ timeout: 5000 });
          await page.locator(`dialog[open] .wb-part-panel input[aria-label="${tweak.field}"]`).fill(tweak.value, { timeout: 5000 });
          await page.locator('dialog[open] [data-wb-isolated-board][aria-label="Light board, tweaked"]').waitFor({ timeout: 5000 });
          await page.locator("dialog[open] .wb-part-panel").getByRole("button", { name: "1 tweak", exact: true }).click({ timeout: 5000 });
          await save.waitFor({ timeout: 5000 });
        } catch (error) {
          r.undriven(saved, [saved], error);
          continue;
        }
        // Save… pressed, its popover standing; then, for `…-save-moved`, its Save against the canned 409
        // (`save.ts`): the alert line, and the header rebased on the file's text. One that never comes fails the run.
        await save.click({ timeout: 5000 });
        const popover = page.locator('dialog[open] .wb-part-panel [role="dialog"]');
        await popover.waitFor({ timeout: 5000 });
        if (pressed) {
          await popover.getByRole("button", { name: "Save", exact: true }).click({ timeout: 5000 });
          await popover.locator('[role="alert"]', { hasText: "Nothing saved:" }).waitFor({ timeout: 5000 });
        }
        await rest(page);
        await r.capture(page, saved, true, "dialog[open]");
      } finally {
        await context.close();
      }
    }
  }
  for (const theme of ["light", "dark"] as const) {
    const tweaked = `inspect/${theme}/${name}-${id}-tweak-colour`;
    if (!r.wanted(tweaked)) continue;
    const context = await r.context({ colorScheme: theme });
    try {
      const page = await context.newPage();
      await loaded(page);
      try {
        await inspect(page).click({ timeout: 5000 });
      } catch (error) {
        r.undriven(tweaked, [tweaked], error);
        continue;
      }
      await boards(page);
      // A base before the panel, its Tweak switch or its swatches can't tweak a colour: the scene is new to it.
      const swatches = page.locator("dialog[open] .wb-part-panel").getByRole("radiogroup", { name: colour.group, exact: true });
      try {
        await pinByClick(page);
        await page.locator("dialog[open] .wb-part-panel table").waitFor({ timeout: 5000 });
        await page.locator('dialog[open] .wb-part-panel [role="switch"]').click({ timeout: 5000 });
        await openSwatches(page, swatches);
        await swatches.waitFor({ timeout: 5000 });
      } catch (error) {
        r.undriven(tweaked, [tweaked], error);
        continue;
      }
      // A swatch that never comes, or whose step never reaches its board, fails the run.
      await swatches.getByRole("radio", { name: colour.step, exact: true }).click({ timeout: 5000 });
      const board = colour.group.endsWith(", dark") ? "Dark" : "Light";
      await page.locator(`dialog[open] [data-wb-isolated-board][aria-label="${board} board, tweaked"]`).waitFor({ timeout: 5000 });
      await r.capture(page, tweaked, true, "dialog[open]");
    } finally {
      await context.close();
    }
  }
  for (const theme of ["light", "dark"] as const) {
    const swapped = `inspect/${theme}/${name}-${id}-tweak-swap`;
    if (!r.wanted(swapped)) continue;
    const context = await r.context({ colorScheme: theme });
    try {
      const page = await context.newPage();
      await loaded(page);
      try {
        await inspect(page).click({ timeout: 5000 });
      } catch (error) {
        r.undriven(swapped, [swapped], error);
        continue;
      }
      await boards(page);
      // A base before the panel, its Tweak switch or its Swap selects can't swap a token: the scene is new to it.
      const select = page.locator(`dialog[open] .wb-part-panel select[aria-label="Swap ${swap.property} token"]`);
      try {
        await pinByClick(page);
        await page.locator("dialog[open] .wb-part-panel table").waitFor({ timeout: 5000 });
        await page.locator('dialog[open] .wb-part-panel [role="switch"]').click({ timeout: 5000 });
        await select.waitFor({ timeout: 5000 });
      } catch (error) {
        r.undriven(swapped, [swapped], error);
        continue;
      }
      // A token that never comes, or never reaches the boards, fails the run.
      await select.selectOption({ label: swap.token }, { timeout: 5000 });
      await page.locator('dialog[open] [data-wb-isolated-board][aria-label="Light board, tweaked"]').waitFor({ timeout: 5000 });
      await page.locator('dialog[open] [data-wb-isolated-board][aria-label="Dark board, tweaked"]').waitFor({ timeout: 5000 });
      await r.capture(page, swapped, true, "dialog[open]");
    } finally {
      await context.close();
    }
  }
  for (const theme of ["light", "dark"] as const) {
    const saved = `inspect/${theme}/${name}-${id}-tweak-swap-save`;
    if (!r.wanted(saved)) continue;
    const context = await r.context({ colorScheme: theme });
    try {
      const page = await context.newPage();
      await loaded(page);
      try {
        await inspect(page).click({ timeout: 5000 });
      } catch (error) {
        r.undriven(saved, [saved], error);
        continue;
      }
      await boards(page);
      // `…-tweak-swap`'s steps, then "1 tweak" opened: a base before Swap selects, or whose Save leaves a swap to copy, can't drive it, and the scene is new to it.
      const select = page.locator(`dialog[open] .wb-part-panel select[aria-label="Swap ${swap.property} token"]`);
      const save = page.locator("dialog[open] .wb-part-panel .wb-tweak-actions").getByRole("button", { name: "Save 1 tweak…", exact: true });
      try {
        await pinByClick(page);
        await page.locator("dialog[open] .wb-part-panel table").waitFor({ timeout: 5000 });
        await page.locator('dialog[open] .wb-part-panel [role="switch"]').click({ timeout: 5000 });
        await select.selectOption({ label: swap.token }, { timeout: 5000 });
        await page.locator('dialog[open] [data-wb-isolated-board][aria-label="Dark board, tweaked"]').waitFor({ timeout: 5000 });
        await page.locator("dialog[open] .wb-part-panel").getByRole("button", { name: "1 tweak", exact: true }).click({ timeout: 5000 });
        await save.waitFor({ timeout: 2000 });
      } catch (error) {
        r.undriven(saved, [saved], error);
        continue;
      }
      // Save… pressed, its popover standing with the `.css` it writes; one that never comes fails the run.
      await save.click({ timeout: 5000 });
      const popover = page.locator('dialog[open] .wb-part-panel [role="dialog"]');
      await popover.locator(".wb-save-file", { hasText: swap.file }).waitFor({ timeout: 5000 });
      await rest(page);
      await r.capture(page, saved, true, "dialog[open]");
    } finally {
      await context.close();
    }
  }
  for (const theme of ["light", "dark"] as const) {
    const tweaked = `inspect/${theme}/${name}-${id}-playground-tweak`;
    if (!prop || !r.wanted(tweaked)) continue;
    const context = await r.context({ colorScheme: theme });
    try {
      const page = await context.newPage();
      await loaded(page);
      try {
        await inspect(page, ["Playground"]).click({ timeout: 5000 });
      } catch (error) {
        r.undriven(tweaked, [tweaked], error);
        continue;
      }
      await boards(page);
      // A base before the panel can't pin: the scene is new to it.
      try {
        await pinByClick(page);
        await page.locator("dialog[open] .wb-part-panel").waitFor({ timeout: 5000 });
      } catch (error) {
        r.undriven(tweaked, [tweaked], error);
        continue;
      }
      // A panel drawn whose values never come fails the run, on either side.
      await page.locator("dialog[open] .wb-part-panel table").waitFor({ timeout: 5000 });
      // A base before the panel's Tweak switch, or before its Props, can't change a prop: the scene is new to it.
      try {
        await page.locator('dialog[open] .wb-part-panel [role="switch"]').click({ timeout: 5000 });
        await propField(page, prop.field).waitFor({ state: "attached", timeout: 5000 });
      } catch (error) {
        r.undriven(tweaked, [tweaked], error);
        continue;
      }
      // A field whose option never reaches the boards fails the run.
      await setProp(page, prop.field, prop.option);
      await page.locator('dialog[open] [data-wb-isolated-board][aria-label="Light board, tweaked"]').waitFor({ timeout: 5000 });
      await r.capture(page, tweaked, true, "dialog[open]");
    } finally {
      await context.close();
    }
  }
  for (const theme of ["light", "dark"] as const) {
    const changed = `inspect/${theme}/${name}-${id}-prop-tweak`;
    if (!instance || !r.wanted(changed)) continue;
    const context = await r.context({ colorScheme: theme });
    try {
      const page = await context.newPage();
      await loaded(page);
      try {
        await inspect(page).click({ timeout: 5000 });
      } catch (error) {
        r.undriven(changed, [changed], error);
        continue;
      }
      await boards(page);
      // A base before the panel can't pin: the scene is new to it.
      try {
        await pinByClick(page);
        await page.locator("dialog[open] .wb-part-panel").waitFor({ timeout: 5000 });
      } catch (error) {
        r.undriven(changed, [changed], error);
        continue;
      }
      // A panel drawn whose values never come fails the run, on either side.
      await page.locator("dialog[open] .wb-part-panel table").waitFor({ timeout: 5000 });
      // A base whose example frames show their props read-only under Tweak can't change one: the scene is new to it.
      try {
        await page.locator('dialog[open] .wb-part-panel [role="switch"]').click({ timeout: 5000 });
        await propField(page, instance.field).waitFor({ state: "attached", timeout: 5000 });
      } catch (error) {
        r.undriven(changed, [changed], error);
        continue;
      }
      // A field whose option never reaches the boards fails the run.
      await setProp(page, instance.field, instance.option);
      await page.locator('dialog[open] [data-wb-isolated-board][aria-label="Light board, tweaked"]').waitFor({ timeout: 5000 });
      await r.capture(page, changed, true, "dialog[open]");
    } finally {
      await context.close();
    }
  }
  for (const theme of ["light", "dark"] as const) {
    const spacing = `inspect/${theme}/${name}-${id}-spacing`;
    if (!r.wanted(spacing)) continue;
    const context = await r.context({ colorScheme: theme });
    try {
      const page = await context.newPage();
      await loaded(page);
      try {
        await inspect(page).click({ timeout: 5000 });
      } catch (error) {
        r.undriven(spacing, [spacing], error);
        continue;
      }
      await boards(page);
      // Pinned as the panel's scenes are: a base before the panel draws none, and the scene is new to it.
      try {
        await pinByClick(page);
        await page.locator("dialog[open] .wb-part-panel").waitFor({ timeout: 5000 });
      } catch (error) {
        r.undriven(spacing, [spacing], error);
        continue;
      }
      // A panel drawn whose values never come fails the run, on either side.
      await page.locator("dialog[open] .wb-part-panel table").waitFor({ timeout: 5000 });
      try {
        await page.locator('dialog[open] [data-wb-isolated-board][data-theme="light"]').press("s");
        // A base before Spacing draws no band: the scene is new to it.
        await page.locator("dialog[open] .wb-spacing-band").first().waitFor({ timeout: 5000 });
      } catch (error) {
        r.undriven(spacing, [spacing], error);
        continue;
      }
      await r.capture(page, spacing, true, "dialog[open]");
    } finally {
      await context.close();
    }
  }
  for (const theme of ["light", "dark"] as const) {
    const held = `inspect/${theme}/${name}-${id}-state`;
    if (!r.wanted(held)) continue;
    const context = await r.context({ colorScheme: theme });
    try {
      const page = await context.newPage();
      await loaded(page);
      try {
        await inspect(page).click({ timeout: 5000 });
      } catch (error) {
        r.undriven(held, [held], error);
        continue;
      }
      await boards(page);
      // A base before the panel, its Tweak switch or its State section can't hold a state: the scene is new to it.
      try {
        await pinByClick(page);
        await page.locator("dialog[open] .wb-part-panel table").waitFor({ timeout: 5000 });
        await page.locator('dialog[open] .wb-part-panel [role="switch"]').click({ timeout: 5000 });
        await page.locator("dialog[open] .wb-state").getByRole("button", { name: state.toggle, exact: true }).click({ timeout: 5000 });
      } catch (error) {
        r.undriven(held, [held], error);
        continue;
      }
      // A toggle pressed whose state never reaches the dark board, the second, fails the run: an
      // ancestor's attribute on the light board alone doesn't count.
      await page.locator("dialog[open] [data-loupe-surface]").nth(1).locator(`[${state.attribute}]`).first().waitFor({ timeout: 5000 });
      await rest(page);
      await r.capture(page, held, true, "dialog[open]");
    } finally {
      await context.close();
    }
  }
}

/** The prefixes of the scenes recorded on the fixture: the Toolbar's. */
const FIXTURE_SCENES = ["toolbar/", "overlay/", "float/", "states/", "settings/", "pill/", "focus/"];

/**
 * Records the tree at `root` into `out`; `only` keeps the scenes whose name starts with one of
 * its prefixes. `lenient` (the base) skips a flow it can't drive instead of failing, and returns
 * the scenes it skipped: see the head of this file.
 */
export async function record(root: string, out: string, only?: string, lenient = false): Promise<Record<string, string>> {
  mkdirSync(out, { recursive: true });
  const servers: Server[] = [];
  const browser = await chromium.launch({ args: BROWSER_ARGS });
  try {
    const recorder = new Recorder(browser, out, only, lenient, root);
    for (const name of ["ui", "patterns"] as const) {
      if (!hasWorkbench(root, name) || !(recorder.wants(`${name}/`) || recorder.wants(`inspect/`))) continue;
      const server = await startWorkbench(root, name);
      servers.push(server);
      if (recorder.wants(`${name}/`)) await workbench(recorder, server.url, name);
      await inspected(recorder, server.url, name);
      // Still its own once its scenes are taken: a server that died mid-run leaves its port to anyone.
      server.assertOwn();
    }
    if (FIXTURE_SCENES.some((prefix) => recorder.wants(prefix))) {
      const fixture = await startFixture(root);
      servers.push(fixture);
      for (const scenes of [toolbarStates, overlay, floating, moreStates, settings, pillEdges, keyboardFocus]) {
        for (const theme of ["light", "dark"] as const) await scenes(recorder, fixture.url, theme);
      }
      fixture.assertOwn();
    }
    writeFileSync(manifestFile(out), JSON.stringify(recorder.scenes, null, 2));
    writeFileSync(skippedFile(out), JSON.stringify(recorder.skipped, null, 2));
    return recorder.skipped;
  } finally {
    await browser.close();
    for (const server of servers) await server.stop();
  }
}
