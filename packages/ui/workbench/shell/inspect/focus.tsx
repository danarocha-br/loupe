// Focus, the isolated view (the inspect plan's slice 1): a frame's component alone, over the
// page, light and dark in two equal halves, magnified in steps. A native `<dialog>` opened with
// `showModal()`, so the page is inert behind it and Esc reaches it as `cancel`; named
// "Inspect: <frame title>". Its address is the frame's own, `#<page>/<frame>/inspect`, a step
// in the history: Back closes it, a link or a reload opens it (`index.tsx` reads the address).
//
// The component keeps its frame's own width, so it lays out as it does on the page; zoom only
// magnifies it: 1× (the default), 2×, 4× or Fit, never under 1×. The boards are surfaces at the
// page's text size, and forced colours reach them as they reach the page.
//
// Pointing at a part on a board outlines it, on both boards, and a click pins it (`pick.tsx`,
// by the parts `parts.ts` reads): the breadcrumb in the top bar names the pinned part and every
// part around it, and the status region says what was pinned. Esc unpins first, then closes.
//
// The pinned part comes to the middle of both boards (`centre.ts`) and everything else on them
// fades toward their ground (`fade.tsx`), in one glide with the Part panel; let go of, it all goes back.
//
// The keyboard does the same (`cursor.ts`): each board is a tab stop, where the arrows move a
// cursor through the parts, drawn as the pointer's hover is, and Enter or Space pins. The view
// opens with focus on the light board. The tab stop is the board's scroller, so a component
// magnified past its room scrolls from the keyboard too: Page Up and Page Down, and the cursor,
// which brings each part it moves to into view (WCAG 2.1.1, axe's `scrollable-region-focusable`).
//
// The tool strip at the foot (`tools.tsx`) holds the inspect tools, one on at a time, Bounds as
// the view opens (`bounds.tsx`), Spacing (`spacing.tsx`), Text (`text.tsx`) and Radius
// (`radius.tsx`), each drawing its labels (`labels.tsx`); the tool that is on, pressed again,
// turns tools off, and the component is live. Then the Parts toggle, which opens the parts tree
// (`tree.tsx`) at the left, sharing the cursor and the pin, and the list of keys (`keys.tsx`). A
// tool's letter, P and `?` act only on a board or the strip, never in the component, the tree or
// a field.
//
// A part pinned is read on each board (`reading.ts`): its values traced to their tokens, its
// literals explained. The Part panel (`panel.tsx`) opens at the right with them, and the boards
// share what is left; the pinned part's pills add their tokens (`labels.tsx`), as a part pointed
// at's do once the pointer rests on it (`pointed.ts`), and a pill with no room, a numbered dot,
// gives its number to its row there. The status region says the pin once its values are read: how
// many the panel lists. While the page is at a text size of its own, the top bar says so: "20px".
//
// The panel's Tweak switch turns on Tweak mode (`tweak.tsx`): the frame's tweaks are set on the
// boards' hosts (`tweaks/apply.ts`), a theme-free value on both and a colour or a shadow on its own
// theme's, kept per frame through closing and opening the view again (`tweaks/state.ts`),
// "Tweaked" on each board while any of them draws there; a token swapped for one part on that
// part's own style, on both boards (`tweaks/swaps.ts`), and the parts they were made on dotted
// in the parts tree. A token's field pointed at or focused outlines the other parts it changes.
//
// Under Tweak, the Props section changes the pinned part's component's props on both boards, that
// instance alone, through React (`tweaks/overrides.ts`; the workbench-props spec's decision 6): kept
// while it, or a part inside it, stays pinned, let go as it is unpinned, Reset, or the view closes.
// Where its box is drawn anew, its new box is pinned.
//
// While Tweak mode is on, the panel's State section (`states/`) holds the pinned part in a forced
// state on both boards, Hover, Focus ring or Active, until a new pick lets it go; Replay runs its
// entrance again on both, and Slow ×4 plays every animation and transition in the view at a
// quarter of its rate. View settings: the switch turned off, or the view closed, lets them go.

import { type FocusEvent, type KeyboardEvent, type ReactNode, useCallback, useEffect, useEffectEvent, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { CloseIcon } from "../../../src/index.js";
import { Surface, type Theme } from "../../../src/surface/index.js";
import { FrameTheme, FrameWidth, type FrameWidthValue, namedWidth } from "../frame.js";
import type { PlaygroundSpec, Props, Value } from "../doc.js";
import type { StageSettings } from "../page.js";
import { FORCED_COLORS, REDUCED_MOTION, useMedia } from "../media.js";
import { sectionId } from "../sections.js";
import { byKeyboard, CURSOR_KEYS, cursorWords, moved, pathOn, placed } from "./cursor.js";
import { hasPopupOpen, heldBy, slideIn, useCentred } from "./centre.js";
import { Fade } from "./fade.js";
import { KeysList } from "./keys.js";
import { boxOfInstance, type Instance, instanceOf, instanceProps, NOT_SHOWN, ownPath, type Part, type PartPath, type PartsCuration, partOf, partsAlong } from "./parts.js";
import { isPlain } from "./prop-rows.js";
import { BoundsDrawing } from "./bounds.js";
import { type Dot, hueProperties, type Rect } from "./labels.js";
import { PartPanel, panelRows, valueCount } from "./panel.js";
import { focusProp } from "./props.js";
import { Crumbs, type Drawing, followed, inCrumbs, isWithin, OutlineLayer, PartOutline, type Pinned, pinnedWords, samePath, type Target, unpinnedWords, useBoardParts, usePointing } from "./pick.js";
import { RadiusDrawing } from "./radius.js";
import { usePointedReading } from "./pointed.js";
import { carryHomes, type Read, readPart, transitionsIn, withHomes } from "./reading.js";
import type { Reading, Row } from "./rows.js";
import { SpacingDrawing } from "./spacing.js";
import { replayEntrance, runningOn, useForcedStates, useSlow } from "./states/apply.js";
import type { ForcedState } from "./states/rewrite.js";
import type { Staging } from "./states/section.js";
import { TextDrawing } from "./text.js";
import { FIRST_TOOL, STRIP_ATTRIBUTE, type Tool, toolKeysWords, ToolStrip, toolOfKey, toolWords } from "./tools.js";
import { PartsTree } from "./tree.js";
import { saveToken } from "./save.js";
import { fileName, openInEditor } from "./sources.js";
import type { ActiveToken, Tweaking } from "./tweak.js";
import { partsMovedBy, useHostValues } from "./tweaks/apply.js";
import { refresh, useRevision } from "./store.js";
import { hostValues, isEditable, movedKey } from "./tweaks/editable.js";
import { playgroundState, usePressed } from "./tweaks/playground.js";
import { stylesheetDrawn, useHeldSwaps, useSaving } from "./tweaks/held.js";
import { keepProps, letGo } from "./tweaks/overrides.js";
import { rendererProblem } from "./tweaks/renderer.js";
import {
  changesOf,
  instancePropKey,
  instanceTweaksOf,
  isInstanceProp,
  isPropTweak,
  isSwapTweak,
  letGoInstances,
  mapTweaks,
  resetAll,
  resetTweak,
  setInstancePropTweak,
  setPropTweak,
  setSwapTweak,
  setTweak,
  swapKey,
  type SwapTweakEntry,
  type Tweak,
  useTweaks,
} from "./tweaks/state.js";
import { alsoMovesOf, type BoardSwap, boardSwapOf, placeAgain, placedAlike, swapFrom, swapOptions, tokenCss, useSwaps, writtenAt } from "./tweaks/swaps.js";
import { isThemedEditable, namesOf } from "./tweaks/themed.js";
import { type Zoom, ZOOMS } from "./zoom.js";

/** The props an instance was written with that its JSX line writes: words, numbers, on and off, its words between its tags; never a handler, an object or its class. */
function plainProps(props: Readonly<Record<string, unknown>>): Record<string, Value> {
  return Object.fromEntries(
    Object.entries(props).filter((entry): entry is [string, Value] => (entry[0] === "children" || !NOT_SHOWN.has(entry[0])) && isPlain(entry[1])),
  );
}

/** Whether what an instance draws between its tags is more than words: elements, which its JSX line leaves out. */
const hasElements = (children: unknown): boolean => children !== undefined && children !== null && !isPlain(children);

/** The address of a frame's isolated view: `#button/variants/inspect`. */
export function inspectHash(page: string, frame: string): string {
  return `#${page}/${frame}/${INSPECT_SEGMENT}`;
}

/** The last part of an isolated view's address. */
export const INSPECT_SEGMENT = "inspect";

/** Marks each frame's Inspect button: where focus goes back to as the view closes. */
export const INSPECT_ATTRIBUTE = "data-wb-inspect";

/** What a frame gives its isolated view: what it draws, and how its stage draws it. */
export type FocusSpec = {
  /** What the frame draws, as its stage draws it. */
  content: ReactNode;
  /** On the ground rather than a card. */
  bare?: boolean;
  /** The width the frame names, if any: px, or `"fluid"`. */
  width?: FrameWidthValue;
  /** Drawn as wide as its stage (a page drawn in one frame). */
  fill?: boolean;
  /** The page's say over its parts: a part hidden or renamed. */
  parts?: PartsCuration;
  /** The Playground the frame is, if it is one: its view shares its props, and the Props section changes them (T4). */
  playground?: PlaygroundSpec<Props>;
};


/** The most Fit magnifies. */
const FIT_MAX = 4;

/**
 * The magnification that fits a component of `natural` size in `room`, the board's content box
 * (inside its padding), in quarter steps: never under 1× (a component too big scrolls), never
 * over `FIT_MAX`. Unmeasured, 1×.
 */
export function fitScale(natural: { width: number; height: number }, room: { width: number; height: number }): number {
  if (natural.width <= 0 || natural.height <= 0 || room.width <= 0 || room.height <= 0) return 1;
  const across = room.width / natural.width;
  const down = room.height / natural.height;
  return Math.max(1, Math.min(FIT_MAX, Math.floor(Math.min(across, down) * 4) / 4));
}

/** The keys that zoom, by the key's value: never with a modifier, nor typed in a board's component, the parts tree, the list of keys or a field. */
const ZOOM_KEYS = new Map(ZOOMS.map(({ zoom, key }) => [key, zoom]));

/** A board: a tab stop of its own, the scroller its component is magnified in. */
const BOARD = "[data-wb-isolated-board]";

/** The selector of the board of `theme`: its tab stop. */
const boardSelector = (theme: Theme) => `${BOARD}[data-theme="${theme}"]`;

/** The Part panel, beside the boards while a part is pinned. */
const PANEL = ".wb-part-panel";

/** Where focus goes once the frame's own component is pinned again: a prop's field, or the Tweak switch. */
type Refocus = { prop: string } | "switch";

/** What keeps its keys from the view: the component on a board, the parts tree, the list of keys, or a field. */
const OWNS_KEYS = `${BOARD}, [role="tree"], .wb-keys, input, textarea, select, [contenteditable]:not([contenteditable="false"])`;

/** Whether a key was typed on a board itself, not in its component. */
function onBoard(event: Event): boolean {
  const [origin] = event.composedPath();
  return origin instanceof Element && origin.matches(BOARD);
}

/** Whether a key was typed on a board itself or on the tool strip: where the view's letter keys act. */
function takesLetters(event: Event): boolean {
  const [origin] = event.composedPath();
  return onBoard(event) || (origin instanceof Element && origin.closest(`[${STRIP_ATTRIBUTE}]`) !== null);
}

/**
 * Whether a key belongs to where it was typed rather than to the view. By the event's composed
 * path: a key typed in a board's component is typed inside its surface's shadow root, which
 * `closest()` can't climb out of. One typed on a board itself is the view's.
 */
function ownsKeys(event: Event): boolean {
  return !onBoard(event) && event.composedPath().some((node) => node instanceof Element && node.matches(OWNS_KEYS));
}

/** No parts: what nothing outlines. */
const NO_PATHS: readonly PartPath[] = [];

/** No forced state: the part as it draws. */
const NO_STATES: ReadonlySet<ForcedState> = new Set();

/** A path as a key: `0.2.1`. */
const pathKey = (path: PartPath | undefined) => path?.join(".") ?? "";

/** Whether a record is of a `title`, which draws nothing: pointing holds it back as it passes (`pick.tsx`). */
const isTitle = (record: MutationRecord) => record.type === "attributes" && record.attributeName === "title";

/**
 * Whether a record, among `records`, leaves its node as it was: an attribute changed and put back
 * (the first of its node's records for it had the value it has now). A child or text changed is a change.
 */
const restored = (records: readonly MutationRecord[]) => (record: MutationRecord) => {
  if (record.type !== "attributes" || !(record.target instanceof Element) || !record.attributeName) return false;
  const first = records.find((each) => each.target === record.target && each.attributeName === record.attributeName);
  return first?.oldValue === record.target.getAttribute(record.attributeName);
};

/** A pin of the part at `path` on a board: the board, the path, and the parts along it on that board's `parts`. */
const pinOf = (theme: Theme, parts: readonly Part[], path: PartPath): Omit<Pinned, "pin"> => ({ theme, path, along: partsAlong(parts, path) });

/** A size measured from an element, and kept as it changes. */
type Size = { width: number; height: number };

/** A size `measure` reads from `element`, read again as `element` resizes; zero until both are there. */
function useMeasured(element: HTMLElement | null, measure: ((element: HTMLElement) => Size) | undefined): Size {
  const [size, setSize] = useState<Size>({ width: 0, height: 0 });
  useLayoutEffect(() => {
    if (!element || !measure) return;
    const read = () => {
      const next = measure(element);
      setSize((now) => (now.width === next.width && now.height === next.height ? now : next));
    };
    read();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(read);
    observer.observe(element);
    return () => observer.disconnect();
  }, [element, measure]);
  return size;
}

/** The size `element` lays out at, transforms aside, kept as it changes: its border box. */
const borderBox = (element: HTMLElement): Size => ({ width: element.offsetWidth, height: element.offsetHeight });
const useSize = (element: HTMLElement | null): Size => useMeasured(element, borderBox);

/**
 * The room a component has in `scroller`, kept as it changes: its client box, less the padding
 * of `padded`, what it scrolls. Zero until both are there.
 */
function useRoom(scroller: HTMLElement | null, padded: HTMLElement | null): Size {
  const measure = useMemo(
    () =>
      padded
        ? (element: HTMLElement): Size => {
            const style = getComputedStyle(padded);
            const across = (parseFloat(style.paddingLeft) || 0) + (parseFloat(style.paddingRight) || 0);
            const down = (parseFloat(style.paddingTop) || 0) + (parseFloat(style.paddingBottom) || 0);
            // In the board's own place, whatever its half holds over it as it glides (`centre.ts`).
            const held = element.parentElement ? heldBy(element.parentElement) : 0;
            return { width: Math.max(0, element.clientWidth - held - across), height: Math.max(0, element.clientHeight - down) };
          }
        : undefined,
    [padded],
  );
  return useMeasured(scroller, measure);
}

/**
 * The width a frame that names none lays out at on the page: its stage's content box, read from
 * the frame's first surface once it has drawn, and followed as the window resizes. Undefined
 * until then, and where nothing lays out (jsdom).
 */
function usePageWidth(page: string, frame: string, needed: boolean): number | undefined {
  const [width, setWidth] = useState<number>();
  useEffect(() => {
    if (!needed) return;
    let tries = 0;
    let handle = 0;
    let observer: ResizeObserver | undefined;
    const find = () => {
      const host = document.getElementById(sectionId(page, frame))?.querySelector("[data-loupe-surface]");
      const content = host?.shadowRoot?.querySelector<HTMLElement>(".wb-preview-content");
      if (content && content.offsetWidth > 0) {
        const read = () => setWidth(content.offsetWidth || undefined);
        read();
        if (typeof ResizeObserver !== "undefined") {
          observer = new ResizeObserver(read);
          observer.observe(content);
        }
      }
      // The page's surfaces draw a frame after they mount: on a reload, they mount with the view.
      else if (++tries < 60) handle = requestAnimationFrame(find);
    };
    find();
    return () => {
      cancelAnimationFrame(handle);
      observer?.disconnect();
    };
  }, [page, frame, needed]);
  return width;
}

/** What a board measures, for Fit: the component's size, transforms aside, and the room inside the board's padding. */
type Measured = { natural: Size; room: Size };

/** A board's reading of the part pinned on it, by the pin it was read for. */
type BoardRead = { pin: number; read: Read };

/**
 * One theme's board: the component alone in a surface of that theme, at its width, magnified.
 * With `onMeasure`, it says what it measures (Fit reads the light board's). The parts pointed at
 * and pinned, on either board, are outlined on it; their chip only on the board they were
 * pointed at or pinned on.
 *
 * A tab stop of its own, where the arrows move the cursor through its parts (`cursor.ts`), Enter
 * or Space pins the part under it, and a click on a part brings focus to it. Focused by the
 * keyboard, it takes the cursor: where it is, else on the pinned part, else on the outermost.
 *
 * The tab stop is the scroller, page markup around the surface: a component magnified past its
 * room, or with a part of it centred, scrolls in it, so the keyboard scrolls what it reaches (Page
 * Up, Page Down, and the cursor, which brings its part into view). Its theme's tag, the fade and
 * the outlines stay over it, in the half, still as it scrolls; inside the surface, the board grows
 * to the magnified component, its padding round it.
 */
function Board({
  theme,
  label,
  spec,
  width,
  scale,
  settings,
  pointed,
  pinned,
  tool,
  hint,
  onMeasure,
  onParts,
  onPoint,
  onCursor,
  onPin,
  onMoved,
  reading,
  onRead,
  onDots,
  tweaks,
  also,
  held,
  slow,
}: {
  theme: Theme;
  label: string;
  spec: FocusSpec;
  width: number | undefined;
  scale: number;
  settings: StageSettings;
  pointed: Target | undefined;
  pinned: Pinned | undefined;
  /** The inspect tool on, or none: the component is live. */
  tool: Tool | undefined;
  /** The id of what says the board's keys. */
  hint: string;
  onMeasure?(measured: Measured): void;
  /** Its parts, as they are read again. */
  onParts(parts: Part[]): void;
  onPoint(target: Target | undefined): void;
  /** The cursor moved to a part on this board by the keyboard, and what the move says. */
  onCursor(target: Target, words: string): void;
  /** A click on a part: its path and the parts along it. */
  onPin(pinned: Omit<Pinned, "pin">): void;
  /** The part pinned on this board, at its new place as the component changed, or none once it is gone; with the board's parts as they are now. */
  onMoved(pinned: Pinned | undefined, parts: readonly Part[]): void;
  /** The pinned part's reading on this board, as the view keeps it: its pills add their tokens. */
  reading: Reading | undefined;
  /** The pinned part as this board reads it, as it is pinned and again as it changes; none while nothing is. */
  onRead(read: BoardRead | undefined): void;
  /** The pinned part's numbered dots, as its drawing on this board places its labels; none as it goes. */
  onDots(dots: readonly Dot[]): void;
  /**
   * The frame's tweaks as this board's host's custom properties, and the token swaps its parts draw;
   * their key, which changes as they do; and whether any tweak draws on this board, a prop's included.
   */
  tweaks: { values: Readonly<Record<string, string>>; swaps: readonly BoardSwap[]; key: string; any: boolean };
  /** The parts the token being tweaked also changes, outlined dashed. */
  also: readonly PartPath[];
  /** The states the pinned part is held in (`states/`). */
  held: ReadonlySet<ForcedState>;
  /** Slow ×4: every animation and transition in the board at a quarter of its rate. */
  slow: boolean;
}) {
  const [half, setHalf] = useState<HTMLElement | null>(null);
  const [scroller, setScroller] = useState<HTMLElement | null>(null);
  // Takes the component's magnified size: what an outline hears the component's layout on.
  const [sizer, setSizer] = useState<HTMLElement | null>(null);
  const [inner, setInner] = useState<HTMLElement | null>(null);
  const [content, setContent] = useState<HTMLElement | null>(null);
  // The board's ground inside the surface, its padding round the component.
  const [ground, setGround] = useState<HTMLElement | null>(null);
  const parts = useBoardParts(inner, spec.parts);
  // The tweaks on the host, before the pinned part is read again with them.
  useHostValues(inner, tweaks.values, tweaks.key);
  useSwaps(parts, tweaks.swaps);
  useLayoutEffect(() => onParts(parts), [onParts, parts]);
  usePointing(
    half,
    inner,
    parts,
    (path) => onPoint(path && { theme, path }),
    (path) => {
      // A click on a part brings focus to its board, so the arrows go on from there.
      // The board itself, not just something in it: focus in its component is in it too.
      if (scroller && document.activeElement !== scroller) scroller.focus({ preventScroll: true });
      onPin(pinOf(theme, parts, path));
    },
    tool === undefined,
  );
  /** Puts the cursor on `path`, in view, and says which part it is on, at the component's own size. */
  const cursorOn = (path: PartPath | undefined) => {
    const along = path ? partsAlong(parts, path) : [];
    const part = along.at(-1);
    if (!path || !part) return;
    const box = part.element.getBoundingClientRect();
    part.element.scrollIntoView?.({ block: "nearest", inline: "nearest" });
    onCursor({ theme, path }, cursorWords(along, { width: box.width / scale, height: box.height / scale }));
  };
  // Focused by the keyboard, the board takes the cursor; as the view opens, once its parts are read.
  const [taking, setTaking] = useState(false);
  const take = () => cursorOn(placed(parts, pointed?.path, pinned?.path));
  useLayoutEffect(() => {
    if (!taking || !parts.length) return;
    setTaking(false);
    take();
  });
  const onFocus = (event: FocusEvent<HTMLDivElement>) => {
    if (event.target !== event.currentTarget || !byKeyboard()) return;
    if (parts.length) take();
    else setTaking(true);
  };
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    // Keys typed in the component are its own.
    if (event.target !== event.currentTarget || event.ctrlKey || event.metaKey || event.altKey) return;
    if (CURSOR_KEYS.has(event.key)) {
      event.preventDefault();
      const from = pathOn(parts, pointed?.path);
      cursorOn(from ? moved(parts, from, event.key) : placed(parts, pinned?.path));
    } else if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      const path = pathOn(parts, pointed?.path);
      if (path) onPin(pinOf(theme, parts, path));
    }
  };
  const partAt = (path: PartPath | undefined) => (path ? partsAlong(parts, path).at(-1) : undefined);
  // The part pinned on this board is its element: on the board pinned on, the one clicked; on the
  // other, the one at the same path as the pin began. Each board's component keeps its own state,
  // so each follows its own element, and marks nothing once it is gone.
  const [marked, setMarked] = useState<{ pin: number; element: Element | undefined }>();
  useLayoutEffect(() => {
    if (!pinned || (marked?.pin === pinned.pin && marked.element)) return;
    const element = pinned.theme === theme ? pinned.along.at(-1)?.element : partAt(pinned.path)?.element;
    if (marked?.pin !== pinned.pin || element) setMarked({ pin: pinned.pin, element });
  });
  // On the board pinned on, the pin follows its element to its new place in the parts, and goes
  // once its element does.
  useLayoutEffect(() => {
    if (!pinned || pinned.theme !== theme || !inner) return;
    const now = followed(parts, pinned);
    if (now !== pinned) onMoved(now, parts);
  });
  const markedElement = pinned && marked?.pin === pinned.pin ? marked.element : undefined;
  // The pinned part held in its forced states, and the board slowed: the pinned part is read again
  // as their attributes change, so the panel says what the state draws.
  useForcedStates(markedElement?.isConnected ? markedElement : undefined, inner, held, settings.stylesheet);
  useSlow(inner, slow);
  // The pinned part read on this board as it is pinned, and again as the component changes (a chip
  // selected with the tools off), at a new text size or stylesheet, and as forced colours turn on
  // or off. The trace's own probes change the part's style: their records are dropped. Tweak mode's
  // count puts every style it changes back as it was: records that leave an attribute as it was are
  // no change.
  const pin = pinned?.pin;
  const forced = useMedia(FORCED_COLORS);
  const markedFor = marked?.pin;
  // The pinned part's last reading with its literals' homes found, by the pin it was read for.
  const lastHomed = useRef<{ pin: number; reading: Reading }>(undefined);
  useLayoutEffect(() => {
    if (pin === undefined) {
      onRead(undefined);
      return;
    }
    // Not yet marked for this pin: nothing to say of it, so the view waits for its reading.
    if (markedFor !== pin) return;
    if (!markedElement?.isConnected) {
      onRead({ pin, read: "absent" });
      return;
    }
    // A pin, a tweak or a new stylesheet is read at once: the panel never waits to name a part.
    // A literal by design's home is read from its component's source after: the reading is said
    // at once, with the homes found last for this pin carried over (`carryHomes`), so neither a
    // re-read nor the effect run again drops them while the file is read; then with its own,
    // unless a newer reading or another pin came first.
    let asked = 0;
    let current = true;
    const readNow = () => {
      const read = readPart(markedElement, settings.inspect);
      const ask = ++asked;
      const homed = typeof read === "object" ? withHomes(read, settings.inspect) : undefined;
      if (typeof read !== "object" || !homed) {
        lastHomed.current = undefined;
        onRead({ pin, read });
        return;
      }
      const shown = carryHomes(read, lastHomed.current?.pin === pin ? lastHomed.current.reading : undefined);
      onRead({ pin, read: shown });
      const settle = (found: Reading) => {
        if (!current || ask !== asked) return;
        lastHomed.current = found.homes ? { pin, reading: found } : undefined;
        if (found !== shown) onRead({ pin, read: found });
      };
      // A file that couldn't be read: the reading stands without homes, none carried over.
      homed.then(settle, () => settle(read));
    };
    readNow();
    if (!inner || typeof MutationObserver !== "function") {
      return () => {
        current = false;
      };
    }
    let frame = 0;
    let waiting = false;
    // The board changed (a forced state, a component's own change): read once its transitions have
    // run, since the trace turns transitions off as it reads, which would cut one short (a forced
    // state's, slowed ×4 or not). Any on the board, the pinned part's or another's, holds the
    // reading back until it ends. Asking for them starts them. One wait at a time: a change made
    // while it waits is read as it ends. Each reading's own changes are swept as it ends, deferred
    // or not, so none reads again.
    const readWhenStill = () => {
      if (waiting) return;
      const moving = transitionsIn(inner);
      if (!moving) {
        readNow();
        observer.takeRecords();
        return;
      }
      waiting = true;
      void moving.then(() => {
        waiting = false;
        if (current) readWhenStill();
      });
    };
    const observer = new MutationObserver((records) => {
      if (records.every(restored(records)) || records.every(isTitle)) return;
      frame ||= requestAnimationFrame(() => {
        frame = 0;
        readWhenStill();
      });
    });
    observer.observe(inner, { attributes: true, attributeOldValue: true, childList: true, characterData: true, subtree: true });
    return () => {
      current = false;
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [pin, markedFor, markedElement, inner, onRead, settings.inspect, settings.textSize, settings.stylesheet, forced, tweaks.key]);
  const pinnedPart = markedElement && partOf(parts, markedElement)?.along.at(-1);
  const pointedAt = partAt(pointed?.path);
  const onPinned = pointedAt !== undefined && pointedAt === pinnedPart;
  const pointedPart = onPinned ? undefined : pointedAt;
  const pinnedChip = pinned?.theme === theme || (onPinned && pointed?.theme === theme);
  const pointedChip = pointed?.theme === theme;
  // Where the pinned part's chip and labels sit: the chip of another part pointed at keeps clear of them.
  const [taken, setTaken] = useState<readonly Rect[]>([]);
  const alsoParts = also.flatMap((path) => partAt(path) ?? []).filter((part) => part !== pinnedPart && part !== pointedPart);
  const tweaked = tweaks.any;
  // The tool's full drawing, on one board alone: the pinned part's, on the board it is pointed at
  // on, else the board it was pinned on; the part pointed at, only while none is pinned, else its
  // outline and chip alone.
  // A drawing has its part's reading, so its pills add their tokens: the pinned part's, which also
  // says its dots, and the one pointed at's, once the pointer has rested on it.
  // Text and Radius draw nothing of a part with no text of its own or no rounded corner: its
  // outline and chip alone.
  const drawingOf = (full: boolean, part: Part, reading?: Reading, dots?: (dots: readonly Dot[]) => void): Drawing | undefined => {
    if (!full) return undefined;
    switch (tool) {
      case "bounds":
        return ({ box, room, avoid }) => <BoundsDrawing box={box} room={room} scale={scale} avoid={avoid} reading={reading} onDots={dots} />;
      case "spacing":
        return ({ element, box, room, avoid }) => <SpacingDrawing element={element} box={box} room={room} scale={scale} avoid={avoid} reading={reading} onDots={dots} />;
      case "text":
        return ({ box, room, avoid }) => <TextDrawing part={part} box={box} room={room} scale={scale} avoid={avoid} reading={reading} onDots={dots} />;
      case "radius":
        return ({ element, box, room, avoid }) => <RadiusDrawing element={element} box={box} room={room} scale={scale} avoid={avoid} reading={reading} onDots={dots} />;
      default:
        return undefined;
    }
  };
  const pointedFull = pointedChip && !pinned;
  const pointedReading = usePointedReading(pointedFull ? pointedPart?.element : undefined, tool, inner, settings.inspect, [settings.textSize, settings.stylesheet, forced, tweaks.key, parts]);
  const pinnedFull = onPinned ? pointed?.theme === theme : pinned?.theme === theme;
  const natural = useSize(content);
  // The room inside the ground's padding, measured on the scroller: the ground grows past it with a
  // component magnified past it, the scroller doesn't.
  const room = useRoom(scroller, ground);
  useLayoutEffect(() => onMeasure?.({ natural, room }), [onMeasure, natural, room]);
  // The pinned part in the middle of the board, and what is drawn over it carried with it (`centre.ts`).
  const waiting = pinned !== undefined && marked?.pin !== pinned.pin;
  const moves = useCentred({ half, scroller, ground, sizer }, { part: markedElement, open: pinned !== undefined, waiting, scale, ...natural });
  // The board's own ground, for what page CSS draws in it: the fade, and what a glide would uncover past the surface.
  useLayoutEffect(() => {
    if (half && ground) half.style.setProperty("--board-ground", getComputedStyle(ground).backgroundColor);
  }, [half, ground, settings.stylesheet, forced, tweaks.key]);
  return (
    <div
      ref={setHalf}
      className="wb-stage-half wb-isolated-half"
      data-theme={theme}
      // The colours its drawings read: each tool's hue, in this board's theme.
      style={hueProperties(theme)}
    >
      <span className="wb-stage-tag" aria-hidden="true">
        {theme}
      </span>
      <div
        ref={setScroller}
        className="wb-isolated-scroller"
        data-wb-isolated-board=""
        data-theme={theme}
        // A tab stop: the arrows move its cursor, Page Up and Page Down scroll it.
        tabIndex={0}
        role="group"
        aria-roledescription="board"
        aria-label={`${theme === "light" ? "Light" : "Dark"} board${tweaked ? ", tweaked" : ""}`}
        aria-describedby={hint}
        onFocus={onFocus}
        onBlur={(event) => event.target === event.currentTarget && setTaking(false)}
        onKeyDown={onKeyDown}
      >
        <Surface stylesheet={settings.stylesheet} theme={theme} textSize={settings.textSize === 16 ? undefined : settings.textSize} label={label}>
          <FrameTheme value={theme}>
            <FrameWidth value={settings.frameWidth}>
              <div ref={setGround} className="wb-isolated-board" data-bare={spec.bare || undefined}>
                {/* Takes the magnified size, so a component magnified past the board scrolls, and one smaller stays centred. */}
                <div ref={setSizer} className="wb-isolated-sizer" style={natural.width ? { width: `${natural.width * scale}px`, height: `${natural.height * scale}px` } : undefined}>
                  <div ref={setContent} className="wb-isolated-scale" style={{ scale: scale === 1 ? undefined : String(scale) }}>
                    <div ref={setInner} className="wb-preview-content" style={width === undefined ? undefined : { width: `${width}px` }}>
                      {spec.content}
                    </div>
                  </div>
                </div>
              </div>
            </FrameWidth>
          </FrameTheme>
        </Surface>
      </div>
      {tweaked && (
        <span className="wb-isolated-tweaked" aria-hidden="true">
          Tweaked
        </span>
      )}
      <div className="wb-isolated-over">
        <Fade part={markedElement} eased={alsoParts.length > 0} half={half} scroller={scroller} sizer={sizer} scale={scale} placed={moves} />
        {(pinnedPart || pointedPart || alsoParts.length > 0) && (
          <OutlineLayer>
            {alsoParts.map((part) => (
              <PartOutline key={pathKey(partOf(parts, part.element)?.path)} part={part} look="also" chip={false} half={half} scroller={scroller} sizer={sizer} scale={scale} placed={moves} />
            ))}
            {pinnedPart && <PartOutline part={pinnedPart} look="pinned" chip={pinnedChip} drawing={drawingOf(pinnedFull, pinnedPart, reading, onDots)} onTaken={setTaken} half={half} scroller={scroller} sizer={sizer} scale={scale} placed={moves} />}
            {pointedPart && <PartOutline part={pointedPart} look="pointed" chip={pointedChip} drawing={drawingOf(pointedFull, pointedPart, pointedReading)} avoid={taken} half={half} scroller={scroller} sizer={sizer} scale={scale} placed={moves} />}
          </OutlineLayer>
        )}
      </div>
      <span className="wb-isolated-frame" data-wb-frame="" aria-hidden="true" />
    </div>
  );
}

/**
 * The isolated view of one frame, open while it is mounted: `showModal()` as it mounts, closed as
 * it unmounts, with focus back on the frame's Inspect button. Esc, Close or the dialog closing
 * by itself ask `onClose`, which changes the address; the view closes once the address does.
 */
export function FocusView({
  page,
  frame,
  title,
  spec,
  settings,
  onClose,
}: {
  /** The page's id, and its name, for the boards' names. */
  page: { id: string; name: string };
  /** The frame's id, its address on the page. */
  frame: string;
  title: string;
  spec: FocusSpec;
  /** The page's: its stylesheet, its text size and the workbench's frame width, for a frame that names none. */
  settings: StageSettings;
  onClose(): void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [zoom, setZoom] = useState<Zoom>(1);
  const [measured, setMeasured] = useState<Measured>({ natural: { width: 0, height: 0 }, room: { width: 0, height: 0 } });
  const scale = zoom === "fit" ? fitScale(measured.natural, measured.room) : zoom;
  // The frame's own width: what it names, else the workbench's, else what it lays out at on the
  // page, so it wraps where the page wraps it.
  const named = namedWidth(spec, settings.frameWidth);
  const onPage = usePageWidth(page.id, frame, named === undefined);
  const width = named ?? onPage;

  // Asked once: Esc pressed twice, or Esc and the dialog closing after it, close it once.
  const asked = useRef(false);
  const close = () => {
    if (asked.current) return;
    asked.current = true;
    onClose();
  };
  const closedByItself = useEffectEvent(close);

  // What is pointed at and pinned, and what the status region last said: empty as the view opens.
  const [pointed, setPointed] = useState<Target>();
  const [pinned, setPinned] = useState<Pinned>();
  // Each saying is a new node in the status region, so the same words said again are said again.
  const [said, setSaid] = useState({ words: "", n: 0 });
  const say = useCallback((words: string) => setSaid((now) => ({ words, n: now.n + 1 })), []);
  // Whether the pointer pointed last, rather than the keyboard's cursor: tools going off leave the
  // component the pointer, and what it pointed at is pointed at no more.
  const byPointer = useRef(false);
  const point = (next: Target | undefined) => setPointed((now) => (now?.theme === next?.theme && (now === next || samePath(now?.path, next?.path)) ? now : next));
  // Pinning the part pinned already only moves its chip to the board clicked: nothing new to say.
  const pins = useRef(0);
  // Where focus goes once the frame's own component, pinned, is pinned again: a change to its props
  // that draws it anew (a Button a Tooltip comes to wrap, or stops wrapping) pins it again, and focus
  // goes back to the prop's field, or to the Tweak switch after Reset all.
  const keepOwn = useRef<Refocus>(undefined);
  const refocus = useRef<Refocus>(undefined);
  const pin = (next: Omit<Pinned, "pin">) => {
    const part = next.along.at(-1);
    if (!part) return;
    keepOwn.current = undefined;
    const again = pinned && samePath(pinned.path, next.path);
    const number = again ? pinned.pin : (pins.current += 1);
    setPinned({ ...next, pin: number });
    // Said once both boards have read it, with how many values the Part panel lists.
    if (!again) {
      setToSay({ pin: number, part });
      setForcedStates(NO_STATES);
    }
  };
  const unpin = () => {
    const part = pinned?.along.at(-1);
    keepOwn.current = undefined;
    if (!pinned || !part) return;
    setToSay(undefined);
    // Focus on a crumb or in the Part panel would go with them: it goes to the board the part was pinned on.
    if (inCrumbs(document.activeElement) || document.activeElement?.closest(PANEL)) boardOf(pinned.theme)?.focus({ preventScroll: true });
    setPinned(undefined);
    setForcedStates(NO_STATES);
    say(unpinnedWords(part));
  };

  // The cursor, the keyboard's pointing: moved by a board's keys, said in the status region; moved
  // by the parts tree's focus, which says its rows itself.
  const cursorTo = (target: Target, words: string) => {
    byPointer.current = false;
    point(target);
    say(words);
  };
  /** A board's tab stop. */
  const boardOf = (theme: Theme) => dialog.current?.querySelector<HTMLElement>(boardSelector(theme));

  // Each board's parts, as it reads them: the parts tree lists the light board's.
  const [boardParts, setBoardParts] = useState<Record<Theme, Part[]>>({ light: [], dark: [] });
  // Each board's reading of the pinned part, for the Part panel.
  const [reads, setReads] = useState<Record<Theme, BoardRead | undefined>>({ light: undefined, dark: undefined });
  const readFor = useRef(new Map<Theme, (read: BoardRead | undefined) => void>());
  const onRead = (theme: Theme) => {
    let report = readFor.current.get(theme);
    if (!report) {
      report = (read) => setReads((now) => (now[theme] === read ? now : { ...now, [theme]: read }));
      readFor.current.set(theme, report);
    }
    return report;
  };
  /** A board's reading, if it is of the part pinned now. */
  const readOf = (theme: Theme): Read | undefined => {
    const read = reads[theme];
    return read && read.pin === pinned?.pin ? read.read : undefined;
  };
  /** A board's values of the part pinned now, where it read them. */
  const readingOf = (theme: Theme) => {
    const read = readOf(theme);
    return typeof read === "object" ? read : undefined;
  };
  const pinnedPart = pinned?.along.at(-1);
  // The State section's view settings: the states the pinned part is held in, which a new pick
  // lets go, and Slow ×4.
  const [forcedStates, setForcedStates] = useState<ReadonlySet<ForcedState>>(NO_STATES);
  const [slow, setSlow] = useState(false);
  // The pin waiting to be said, until both boards have read the part: its words count the panel's values.
  const [toSay, setToSay] = useState<{ pin: number; part: Part }>();
  const forced = useMedia(FORCED_COLORS);
  const pinNow = pinned?.pin;
  useEffect(() => {
    if (!toSay || pinNow !== toSay.pin) return;
    const light = reads.light?.pin === pinNow ? reads.light.read : undefined;
    const dark = reads.dark?.pin === pinNow ? reads.dark.read : undefined;
    if (light === undefined || dark === undefined) return;
    setToSay(undefined);
    const rows = panelRows(toSay.part, light, dark, forced);
    say(pinnedWords(toSay.part, rows && valueCount(rows)));
  }, [toSay, pinNow, reads, forced, say]);
  // The pinned part's numbered dots, as the board drawing it in full places them, for its panel's
  // rows: only the pinned part's drawing says them, and says none as it goes.
  const [dots, setDots] = useState<readonly Dot[]>([]);
  const partsFor = useRef(new Map<Theme, (parts: Part[]) => void>());
  const onParts = (theme: Theme) => {
    let report = partsFor.current.get(theme);
    if (!report) {
      report = (parts) => setBoardParts((now) => (now[theme] === parts ? now : { ...now, [theme]: parts }));
      partsFor.current.set(theme, report);
    }
    return report;
  };
  // The inspect tool on, Bounds as the view opens; none, and the component is live.
  const [tool, setTool] = useState<Tool | undefined>(FIRST_TOOL);
  const choose = (pressed: Tool) => {
    const next = tool === pressed ? undefined : pressed;
    setTool(next);
    if (next === undefined && byPointer.current) point(undefined);
    say(toolWords(next));
  };
  // The parts tree, opened by its toggle or P; the list of keys, by its button or ?.
  const [tree, setTree] = useState(false);
  const [keys, setKeys] = useState(false);
  const treeId = useId();
  const hintId = useId();

  // Tweak mode: the switch, off as the view opens; the frame's tweaks, kept as long as the page is.
  const frameKey = `${page.id}/${frame}`;
  const stored = useTweaks(frameKey);
  const [tweakOn, setTweakOn] = useState(false);
  // The Playground the view was opened from, if it was: its props as the page's frame draws them,
  // what was pressed there, and the frame's own component on each board, whose props the Props
  // section changes.
  const pressed = usePressed(frameKey);
  const shared = spec.playground && playgroundState(spec.playground, frameKey, pressed, stored);
  // The tweaks as they stand: a prop's runs from its base now, and one at its base is none.
  const tweaks = shared?.tweaks ?? stored;
  const anyProp = tweaks.some(isPropTweak);
  // A type role's numbers no tweak changes, and a colour's or a shadow's steps, are `tokens.ts`'s now: read again as the shell's store takes a new one.
  const tokensRevision = useRevision();
  // Swaps a Save wrote, still drawn by their own style until the stylesheet draws their rule (`tweaks/held.ts`).
  const held = useHeldSwaps(frameKey);
  // Let go once the surfaces have adopted a stylesheet carrying their file's written text: their refs adopt it before this runs.
  useLayoutEffect(() => stylesheetDrawn(settings.stylesheet), [settings.stylesheet]);
  const hostTweaks = useMemo(() => {
    const changes = changesOf(stored);
    // A swap, on its part on both boards: its row's sides, each at the token it is swapped to.
    const swaps: BoardSwap[] = [...stored.filter(isSwapTweak).map(boardSwapOf), ...held];
    // Each board's own: a theme-free value on both, a colour or a shadow on its theme's; "Tweaked"
    // there while one of them is, a swap or a prop, which both boards draw.
    const valuesOn = (theme: Theme) => {
      const values = hostValues(changes, theme);
      return { values, swaps, key: JSON.stringify([values, swaps]), any: anyProp || swaps.length > 0 || Object.keys(values).length > 0 };
    };
    return { light: valuesOn("light"), dark: valuesOn("dark") };
  }, [stored, held, anyProp, tokensRevision]);
  const ownPathOn = (theme: Theme) => (spec.playground ? ownPath(boardParts[theme], spec.playground.name) : undefined);
  const ownPinned = pinned !== undefined && samePath(pinned.path, ownPathOn(pinned.theme));
  /**
   * The part a tweak is drawn on now: a prop's, the frame's own component; a token's, the part it
   * was made on, while a part of its name, or built from it, is drawn there (a prop can draw
   * another in its place).
   */
  const tweakPath = (tweak: Tweak): PartPath | undefined => {
    if (isInstanceProp(tweak)) return partsAlong(boardParts[tweak.part.theme], tweak.part.path).at(-1) ? tweak.part.path : undefined;
    if (isPropTweak(tweak)) return ownPathOn(tweak.part.theme) ?? tweak.part.path;
    const there = partsAlong(boardParts[tweak.part.theme], tweak.part.path).at(-1);
    return there && (there.name === tweak.part.name || there.builtFrom.some((maker) => maker.name === tweak.part.name)) ? tweak.part.path : undefined;
  };
  // The other parts each of the pinned part's tokens changes, counted while Tweak mode is on: a
  // colour or a shadow on each board that draws it, by its token and theme (`well:dark`), since a
  // rule one theme alone writes can draw it on other parts there; any other value once, on the light
  // board, or on the dark one if it alone draws it. The token whose field is pointed at or focused
  // outlines them, a colour's or a shadow's on its own theme's board alone, the one its tweak draws on.
  const [active, setActive] = useState<ActiveToken>();
  const [movedBy, setMovedBy] = useState<{ pin: number; paths: ReadonlyMap<string, PartPath[]> }>();
  const editableIn = (theme: Theme) => Object.keys(readingOf(theme)?.trace.tokens ?? {}).filter(isEditable);
  const lightTokens = editableIn("light");
  const tokensKey = [
    ...lightTokens.map((token) => `light:${token}`),
    ...editableIn("dark").flatMap((token) => (isThemedEditable(token) || !lightTokens.includes(token) ? [`dark:${token}`] : [])),
  ].join(" ");
  const pinnedOn = (theme: Theme) => pinned && (pinned.theme === theme ? pinned.along.at(-1)?.element : partsAlong(boardParts[theme], pinned.path).at(-1)?.element);
  useEffect(() => {
    if (!tweakOn || pinNow === undefined || !tokensKey) return;
    const counted = tokensKey.split(" ").map((key) => {
      const [theme, token] = key.split(/:(.*)/) as [Theme, string];
      return [movedKey(token, theme), partsMovedBy(boardParts[theme], token, pinnedOn(theme))] as const;
    });
    setMovedBy({ pin: pinNow, paths: new Map(counted) });
    // Counted again for a new pin, new tokens or new parts: not as the tweaks change, which move no token to another part.
  }, [tweakOn, pinNow, tokensKey, boardParts.light, boardParts.dark]);
  const movedNow = movedBy && movedBy.pin === pinNow ? movedBy.paths : undefined;
  const counts = useMemo(() => new Map([...(movedNow ?? [])].map(([token, paths]) => [token, paths.length])), [movedNow]);
  const also = (active && tweakOn && movedNow?.get(movedKey(active.token, active.theme))) || NO_PATHS;
  const alsoOn = (theme: Theme) => (active?.theme && active.theme !== theme ? NO_PATHS : also);
  const chosen = useRef(false);
  useEffect(() => {
    const back = refocus.current;
    refocus.current = undefined;
    if (back === "switch") dialog.current?.querySelector<HTMLElement>(`${PANEL} .wb-tweak-switch`)?.focus();
    else if (back) {
      const section = dialog.current?.querySelector(`${PANEL} .wb-part-props`);
      if (section) focusProp(section, back.prop);
    }
    if (!chosen.current) return;
    chosen.current = false;
    dialog.current?.querySelector<HTMLElement>(`${PANEL} .wb-tweak-count`)?.focus();
  }, [pinNow]);
  // The props tweaked on instances (P3), set on each board's instance through React: each instance
  // by the path of the part it is the component of, the same on both boards, pinned or not. One no
  // longer tweaked is let go. One React no longer draws (taken away, or drawn anew: a remount, a hot
  // update that remounts it) takes its tweaks with it, never left in the list pointing at nothing,
  // nor moved onto another instance with what the first was written with.
  const instances = useRef(new Map<string, Instance>());
  useLayoutEffect(() => {
    const wanted = new Map<string, { instance: Instance; props: Map<string, Value> }>();
    // Each instance tweaked: whether React let go of one it was drawn as; else whether either board
    // draws it, or a board read before its last change leaves that unknown.
    const seen = new Map<string, { dropped: boolean; found: boolean; unsure: boolean }>();
    for (const tweak of stored.filter(isInstanceProp)) {
      const { component, instance: at } = tweak.record;
      if (!component || at === undefined) continue;
      const state = seen.get(at) ?? { dropped: false, found: false, unsure: false };
      seen.set(at, state);
      for (const theme of ["light", "dark"] as const) {
        const key = `${theme}:${at}`;
        const element = partsAlong(boardParts[theme], tweak.part.path).at(-1)?.element;
        if (element && !element.isConnected) state.unsure = true;
        const held = instances.current.get(key);
        if (held && !instanceProps(held)) {
          state.dropped = true;
          continue;
        }
        const instance = wanted.get(key)?.instance ?? held ?? (element && instanceOf(element, component));
        if (!instance) continue;
        state.found = true;
        const props = wanted.get(key)?.props ?? new Map<string, Value>();
        props.set(tweak.record.target, tweak.record.to);
        wanted.set(key, { instance, props });
      }
    }
    for (const [key, instance] of instances.current) {
      if (wanted.get(key)?.instance === instance) continue;
      letGo(instance);
      instances.current.delete(key);
    }
    for (const [key, { instance, props }] of wanted) {
      instances.current.set(key, instance);
      keepProps(instance, props);
    }
    const gone = new Set([...seen].flatMap(([at, { dropped, found, unsure }]) => (dropped || !(found || unsure) ? [at] : [])));
    if (gone.size > 0) letGoInstances(frameKey, (at) => !gone.has(at));
  }, [stored, boardParts, frameKey]);
  // As the view closes, or leaves the frame, every instance's props go back as written, their tweaks with them.
  useLayoutEffect(
    () => () => {
      letGoInstances(frameKey, () => false);
      for (const instance of instances.current.values()) letGo(instance);
      instances.current.clear();
    },
    [frameKey],
  );
  /** The part an instance tweaked on the pinned board draws now, where its box was drawn anew; none where it is gone or isn't tweaked. */
  const instancePartOn = (parts: readonly Part[]): { path: PartPath; along: Part[] } | undefined => {
    if (!pinned) return undefined;
    for (const tweak of stored.filter(isInstanceProp)) {
      const path = tweak.part.path;
      if (!isWithin(pinned.path, path)) continue;
      const instance = instances.current.get(`${pinned.theme}:${tweak.record.instance}`);
      const box = instance && boxOfInstance(instance);
      const found = box && partOf(parts, box);
      if (found) return found;
    }
    return undefined;
  };
  /** The pinned part gone from its board: the frame's own component pinned again where a prop of it just changed, else unpinned. */
  const lostPin = (parts: readonly Part[]) => {
    const back = keepOwn.current;
    // An instance whose props are tweaked, drawn anew: its new box is pinned, its tweaks kept.
    const redrawn = instancePartOn(parts);
    const path = redrawn?.path ?? (back && pinned && spec.playground ? ownPath(parts, spec.playground.name) : undefined);
    const along = redrawn?.along ?? (path ? partsAlong(parts, path) : []);
    const part = along.at(-1);
    // Gone before the board read its parts again: the parts it has name the element just removed. It says so again once they are read.
    if (part && !part.element.isConnected) return;
    if (!pinned || !path || !part) {
      unpin();
      return;
    }
    // A new pin, so each board marks the element drawn now; said as any pin is.
    const number = (pins.current += 1);
    keepOwn.current = undefined;
    refocus.current = back;
    setPinned({ theme: pinned.theme, path, along, pin: number });
    setToSay({ pin: number, part });
  };
  // The tokens each row of the pinned part can swap to, read once for its element and stylesheet: a
  // colour's family reads every token's value. A new part or stylesheet starts it again.
  const swapsFor = useRef<{ element: Element; stylesheet: unknown; options: Map<string, string[] | undefined> }>(undefined);
  /** The swap a row of the pinned part has, if any. */
  const swapOf = (row: Row): SwapTweakEntry | undefined =>
    pinned ? tweaks.find((tweak): tweak is SwapTweakEntry => tweak.key === swapKey(pinned.path, row.property) && isSwapTweak(tweak)) : undefined;
  /**
   * What a placed swap carries for its Save (the Save map's S5): its declaration's line as placed, the
   * parts on the pinned board its rule draws too, and, where the other board's part is drawn by another
   * rule, that it stays to copy.
   */
  const saveFieldsOf = (from: { file?: string; line?: number }, row: string): { written?: string; alsoMoves?: number; stays?: "themes" } => {
    const css = settings.inspect?.css ?? [];
    const element = pinned?.along.at(-1)?.element;
    if (!pinned || !element || from.file === undefined || from.line === undefined) return {};
    const placed = { file: from.file, line: from.line };
    const also = alsoMovesOf(boardParts[pinned.theme], element, row, placed, css);
    const written = writtenAt(css, placed);
    // A swap whose themes' rules differ keeps its line too: placed again as its file moves, it may come to be one rule.
    const alike = placedAlike(pinnedOn(pinned.theme === "light" ? "dark" : "light"), row, placed, css);
    return { ...(written === undefined ? {} : { written }), ...(also > 0 ? { alsoMoves: also } : {}), ...(alike ? {} : { stays: "themes" as const }) };
  };
  // A swap whose file's text moved under it, by anything but its own tab's Save (which rebases it by the
  // text): placed again on its part on both boards, once the store holds the new text and the boards
  // draw it. Where it can't be, it stays to copy, "its rule changed: swap it again". A frame's swaps are
  // placed as its view opens too, for a change made while it was shut.
  const savingNow = useSaving(frameKey);
  useEffect(() => {
    const css = settings.inspect?.css;
    if (!css || savingNow) return;
    const moved = stored.filter(isSwapTweak).filter(({ record }) => record.file !== undefined && record.line !== undefined && record.written !== undefined && writtenAt(css, { file: record.file, line: record.line }) !== record.written);
    if (moved.length === 0) return;
    const elementOn = (theme: Theme, tweak: SwapTweakEntry) => {
      const there = partsAlong(boardParts[theme], tweak.part.path).at(-1);
      return there && (there.name === tweak.part.name || there.builtFrom.some((maker) => maker.name === tweak.part.name)) ? there.element : undefined;
    };
    const again = new Map<SwapTweakEntry, SwapTweakEntry | null>();
    for (const tweak of moved) {
      const own = elementOn(tweak.part.theme, tweak);
      const other = elementOn(tweak.part.theme === "light" ? "dark" : "light", tweak);
      // Placed once both boards draw its part.
      if (!own || !other) continue;
      // What its placing gave it goes, and comes again from where it is placed now.
      const record = { ...tweak.record };
      delete record.stays;
      delete record.written;
      delete record.alsoMoves;
      const placed = placeAgain([own], tweak.row, css);
      if (!placed) {
        // No line: the copy describes it, naming its file.
        delete record.line;
        again.set(tweak, { ...tweak, record: { ...record, stays: "changed" } });
        continue;
      }
      if (placed.from === record.to) {
        again.set(tweak, null);
        continue;
      }
      const also = alsoMovesOf(boardParts[tweak.part.theme], own, tweak.row, placed, css);
      const alike = placedAlike(other, tweak.row, placed, css);
      again.set(tweak, { ...tweak, record: { ...record, ...placed, ...(also > 0 ? { alsoMoves: also } : {}), ...(alike ? {} : { stays: "themes" as const }) } });
    }
    if (again.size === 0) return;
    mapTweaks((tweak, frame) => (frame === frameKey && isSwapTweak(tweak) && again.has(tweak) ? (again.get(tweak) ?? undefined) : tweak));
  }, [stored, tokensRevision, settings.inspect, boardParts.light, boardParts.dark, frameKey, savingNow]);
  // Save (the Save map's S4): only where the dev server put its token in the page. While its popover
  // stands, the view's Esc closes it alone, as Esc unpins before it closes the view.
  const [token] = useState(saveToken);
  const escapeHeld = useRef<() => void>(undefined);
  const holdEscape = useCallback((close: (() => void) | undefined) => {
    escapeHeld.current = close;
  }, []);
  const files = useMemo(() => Object.fromEntries([...(settings.inspect?.tokens ?? []), ...(settings.inspect?.css ?? [])].map(({ file, text }) => [file, text])), [settings.inspect]);
  const tweaking: Tweaking = {
    on: tweakOn,
    onSwitch: (on) => {
      setTweakOn(on);
      if (on) return;
      // The State section goes with the switch, and what it set with it.
      setActive(undefined);
      setForcedStates(NO_STATES);
      setSlow(false);
    },
    tweaks,
    users: counts,
    set: (edit, to) => {
      const part = pinned?.along.at(-1);
      if (!pinned || !part) return;
      setTweak(frameKey, { token: edit.token, field: edit.field, from: edit.from, to, part: { name: part.name, theme: pinned.theme, path: pinned.path }, alsoMoves: counts.get(edit.token) });
    },
    setStep: (edit, step) => {
      const part = pinned?.along.at(-1);
      if (!pinned || !part) return;
      setTweak(frameKey, { token: edit.token, theme: edit.theme, from: edit.from, to: step.source, names: namesOf(edit, step), part: { name: part.name, theme: pinned.theme, path: pinned.path }, alsoMoves: counts.get(movedKey(edit.token, edit.theme)) });
    },
    reset: (key) => resetTweak(frameKey, key),
    resetAll: () => {
      // A prop put back can draw the frame's own component anew: pinned, it is pinned again.
      if (ownPinned && anyProp) keepOwn.current = "switch";
      resetAll(frameKey);
    },
    choose: (tweak) => {
      const path = tweakPath(tweak);
      const along = path ? partsAlong(boardParts[tweak.part.theme], path) : [];
      if (!path || !along.at(-1)) {
        say(`${tweak.part.name} isn't drawn now`);
        return;
      }
      // Another part's panel takes this one's place, the list with it: focus goes to its tweaks.
      chosen.current = !pinned || !samePath(pinned.path, path);
      pin({ theme: tweak.part.theme, path, along });
    },
    onActive: setActive,
    ...(pinned && pinnedPart
      ? {
          swaps: {
            of: swapOf,
            options: (row) => {
              // A swap draws in every state, by the part's own style, and copies as the rule it reads now: while a
              // state is held, that is the state's rule alone, so no row swaps until it is let go.
              if (forcedStates.size > 0) return undefined;
              if (swapsFor.current?.element !== pinnedPart.element || swapsFor.current.stylesheet !== settings.stylesheet) {
                swapsFor.current = { element: pinnedPart.element, stylesheet: settings.stylesheet, options: new Map() };
              }
              const { options } = swapsFor.current;
              const key = `${row.property}\0${JSON.stringify(row.token)}`;
              if (!options.has(key)) options.set(key, swapOptions(pinnedPart.element, row));
              return options.get(key);
            },
            set: (row, token) => {
              const was = swapOf(row);
              if (token === undefined) {
                if (was) resetTweak(frameKey, was.key);
                return;
              }
              const part = { name: pinnedPart.name, theme: pinned.theme, path: pinned.path };
              if (was) {
                setSwapTweak(frameKey, { row: row.property, part, record: { ...was.record, to: tokenCss(token) } });
                return;
              }
              // Where it lands is found once, as the row is first swapped: once swapped, the part's own style wins.
              const from = swapFrom(pinnedPart.element, row, readingOf(pinned.theme), settings.inspect);
              if (!from) {
                say(`${pinnedPart.name}'s ${row.property} isn't read yet: nothing swapped`);
                return;
              }
              setSwapTweak(frameKey, { row: row.property, part, record: { kind: "token-swap", target: pinnedPart.name, theme: null, ...from, ...saveFieldsOf(from, row.property), to: tokenCss(token) } });
            },
          },
        }
      : {}),
    context: { files, title: `${page.name}, ${title}`, address: frameKey, ...(spec.playground ? { playground: { spec: spec.playground, base: pressed } } : {}) },
    ...(pinned && pinnedPart
      ? {
          instance: {
            problem: rendererProblem(),
            tweaks: instanceTweaksOf(tweaks, pinned.path),
            set: (rendered, prop, from, to) => {
              // What the instance was written with is read once, as its first prop changes: after that, React draws it with its tweaks.
              const first = instanceTweaksOf(stored, pinned.path)[0]?.record;
              keepOwn.current = { prop };
              setInstancePropTweak(frameKey, {
                path: pinned.path,
                prop,
                from,
                to,
                component: rendered.name,
                written: first?.written ?? plainProps(rendered.props),
                ...((first ? first.elements : hasElements(rendered.props.children)) ? { elements: true as const } : {}),
                part: { name: pinnedPart.name, theme: pinned.theme, path: pinned.path },
              });
            },
            reset: (prop) => resetTweak(frameKey, instancePropKey(pinned.path, prop)),
          },
        }
      : {}),
    ...(token ? { save: { token, frame: frameKey, workbench: settings.workbench ?? "@loupe/ui", refresh, open: (where) => void openInEditor(where).catch(() => say(`Couldn't open ${fileName(where.file)}: the dev server didn't answer`)), holdEscape } } : {}),
    ...(spec.playground && shared
      ? {
          playground: {
            spec: spec.playground,
            props: shared.props,
            fallbacks: shared.fallbacks,
            own: ownPinned,
            set: (prop, to) => {
              const part = pinned?.along.at(-1);
              if (!pinned || !part) return;
              keepOwn.current = { prop };
              setPropTweak(frameKey, { prop, from: shared.baseOf(prop), to, part: { name: part.name, theme: pinned.theme, path: pinned.path }, component: spec.playground?.name });
            },
          },
        }
      : {}),
  };
  const reduced = useMedia(REDUCED_MOTION);
  // The Part panel opens with the pin, and the boards glide to make it room: it comes in with them. Another pin's, in its place, is just there.
  const panelOpen = pinned !== undefined;
  useLayoutEffect(() => {
    const panel = panelOpen ? dialog.current?.querySelector<HTMLElement>(PANEL) : undefined;
    if (panel) slideIn(panel);
  }, [panelOpen]);
  const staging: Staging = {
    states: forcedStates,
    onState: (state, on) =>
      setForcedStates((now) => {
        const next = new Set(now);
        if (on) next.add(state);
        else next.delete(state);
        return next;
      }),
    slow,
    onSlow: setSlow,
    onReplay: () => {
      const part = pinned?.along.at(-1);
      if (!pinned || !part) return;
      // On both boards: each the element at the pin's path on it, the board pinned on its own.
      const elements = (["light", "dark"] as const).flatMap((theme) => (theme === pinned.theme ? part.element : partsAlong(boardParts[theme], pinned.path).at(-1)?.element) ?? []);
      for (const element of elements) replayEntrance(element);
      // What started is running by the next frame: none, and the part has no entrance to run.
      requestAnimationFrame(() => {
        // The view closed, or the part went, in between: nothing to say.
        if (!part.element.isConnected) return;
        const running = runningOn(part.element);
        say(running > 0 ? `Replayed ${part.name}'s entrance${reduced ? ", with reduced motion" : ""}${slow ? ", slowed ×4" : ""}` : `${part.name} has no entrance to replay`);
      });
    },
  };

  useLayoutEffect(() => {
    const element = dialog.current;
    if (!element) return;
    asked.current = false;
    if (!element.open) element.showModal();
    // Focus on the light board, which takes the cursor: on the outermost part.
    element.querySelector<HTMLElement>(boardSelector("light"))?.focus({ preventScroll: true });
    // A dialog the browser closes by itself (an Esc it won't let the page hold) is asked to close
    // too; one opened again since (Strict Mode mounts twice) is not.
    const closed = () => {
      if (!element.open) closedByItself();
    };
    element.addEventListener("close", closed);
    return () => {
      element.removeEventListener("close", closed);
      if (element.open) element.close();
      document.getElementById(sectionId(page.id, frame))?.querySelector<HTMLElement>(`[${INSPECT_ATTRIBUTE}]`)?.focus();
    };
  }, [page.id, frame]);

  /** Esc closes Save's popover alone, where it stands; then unpins; with nothing pinned, it closes. */
  const onEscape = () => {
    if (escapeHeld.current) escapeHeld.current();
    else if (pinned) unpin();
    else close();
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDialogElement>) => {
    // An Esc that keeps the view open is held here, as its key: the browser lets a page hold a
    // dialog's `cancel` once per user activation, so the next would close the view under its pin.
    // One that closes a popup on a board, or a list of options, is the popup's.
    if (event.key === "Escape" && !event.defaultPrevented && !event.nativeEvent.isComposing && (escapeHeld.current || pinned) && !(event.target instanceof HTMLSelectElement) && !hasPopupOpen(event.currentTarget)) {
      event.preventDefault();
      onEscape();
      return;
    }
    if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey || ownsKeys(event.nativeEvent)) return;
    // Letter keys act on a board or the strip alone (WCAG 2.1.4): never in the component, the
    // tree or a field. A tool's key not drawn yet does nothing, as its button does.
    if (takesLetters(event.nativeEvent)) {
      const named = toolOfKey(event.key);
      if (named) {
        event.preventDefault();
        if (named.ready) choose(named.tool);
        return;
      }
      if (event.key === "p" || event.key === "P") {
        event.preventDefault();
        setTree((open) => !open);
        return;
      }
      if (event.key === "?") {
        event.preventDefault();
        setKeys(true);
        return;
      }
    }
    const next = ZOOM_KEYS.get(event.key);
    if (next === undefined) return;
    event.preventDefault();
    setZoom(next);
  };

  const boards = (["light", "dark"] as const).map((theme) => (
    <Board
      key={theme}
      theme={theme}
      label={`${page.name}, ${title}, ${theme}`}
      spec={spec}
      width={width}
      scale={scale}
      settings={settings}
      pointed={pointed}
      pinned={pinned}
      tool={tool}
      hint={hintId}
      // Fit reads the light board, and the component in it: the dark one is the same size.
      onMeasure={theme === "light" ? setMeasured : undefined}
      onParts={onParts(theme)}
      onPoint={(target) => {
        byPointer.current = true;
        point(target);
      }}
      onCursor={cursorTo}
      onPin={pin}
      onMoved={(next, parts) => (next ? setPinned(next) : lostPin(parts))}
      reading={readingOf(theme)}
      onRead={onRead(theme)}
      onDots={setDots}
      tweaks={hostTweaks[theme]}
      also={alsoOn(theme)}
      held={forcedStates}
      slow={slow}
    />
  ));

  return (
    <dialog
      ref={dialog}
      className="wb-isolated"
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        onEscape();
      }}
      onKeyDown={onKeyDown}
    >
      <div className="wb-isolated-bar">
        <h2 id={titleId} className="wb-isolated-title">
          Inspect: {title}
        </h2>
        <span className="wb-isolated-page" aria-hidden="true">
          {page.name}
        </span>
        {settings.textSize !== 16 && (
          <span className="wb-isolated-size">
            <span className="sr-only">Text size </span>
            {settings.textSize}px
          </span>
        )}
        {pinned && <Crumbs along={pinned.along} onPin={(depth) => pin({ theme: pinned.theme, path: pinned.path.slice(0, depth + 1), along: pinned.along.slice(0, depth + 1) })} />}
        <div className="wb-isolated-zooms" role="group" aria-label="Zoom">
          {ZOOMS.map((step) => (
            <button key={step.label} type="button" className="wb-isolated-zoom-step" aria-pressed={zoom === step.zoom} aria-keyshortcuts={step.key} onClick={() => setZoom(step.zoom)}>
              {step.label}
            </button>
          ))}
        </div>
        <button type="button" className="wb-tool" onClick={close}>
          <CloseIcon size={14} />
          Close
        </button>
      </div>
      <div className="wb-isolated-boards">
        {tree && (
          <div id={treeId} className="wb-parts">
            <h3 id={`${treeId}-title`} className="wb-parts-title">
              Parts
            </h3>
            <PartsTree
              parts={boardParts.light}
              cursor={pointed?.path}
              pinned={pinned?.path}
              labelledBy={`${treeId}-title`}
              // Its rows are the light board's parts, so its cursor and its pins are on the light
              // board: the dark one's component keeps its own state, and may have other parts.
              onCursor={(path) => {
                byPointer.current = false;
                point({ theme: "light", path });
              }}
              onPin={(path) => pin(pinOf("light", boardParts.light, path))}
              tweaked={tweaks.flatMap((tweak) => {
                const path = tweakPath(tweak);
                return path ? [path] : [];
              })}
            />
          </div>
        )}
        {boards}
        {pinned && pinnedPart && <PartPanel key={pinned.pin} part={pinnedPart} light={readOf("light")} dark={readOf("dark")} sources={settings.inspect} say={say} dots={dots} tweaking={tweaking} staging={staging} />}
      </div>
      <ToolStrip tool={tool} onTool={choose} tree={tree} treeId={treeId} onTree={() => setTree((open) => !open)} onKeys={() => setKeys(true)} />
      <p id={hintId} hidden>
        Arrows move between its parts, Enter pins one, Page Up and Page Down scroll it. {toolKeysWords()}, P shows the parts tree, ? lists every key.
      </p>
      <p role="status" className="sr-only">
        <span key={said.n}>{said.words}</span>
      </p>
      {keys && <KeysList onClose={() => setKeys(false)} />}
    </dialog>
  );
}
