// The board cursor (the inspect plan's slice 3, its ticket 07, point 2): the keyboard's hover. Each
// board is one tab stop, and on it the arrows walk the parts as the parts tree lists them:
// ↓ and ↑ the next and previous part in the tree's order (a part, then the parts inside it), →
// into a part's first child, ← out to its parent, Home and End the first and the last. Enter or
// Space pins the part it is on. It draws what the pointer's hover draws, and the boards and the
// parts tree (`tree.tsx`) share it: it is the view's one pointed-at part, by its path.
//
// What each move says in the view's status region: the part's name and kind, its size in the
// component's px (not the zoom's), and the part around it.

import { type Part, type PartPath, partsAlong } from "./parts.js";
import { samePath } from "./pick.js";

/** Keys that only modify another: pressed alone, they say nothing of how the reader moves (a Shift-click). */
const MODIFIERS = new Set(["Shift", "Control", "Alt", "Meta", "CapsLock", "Fn"]);

/**
 * Whether the reader's last input was a key, not a pointer: a board taking focus takes the cursor
 * only then, so a view opened by a click shows none until a key is pressed, and one opened by a
 * key, a link or a reload shows it. Read from the page's own events, as early as they reach it:
 * `:focus-visible` can't tell, since Chrome matches it on the board a script focuses after a click.
 */
let lastByKeyboard = true;
if (typeof document !== "undefined") {
  document.addEventListener("keydown", (event) => !MODIFIERS.has(event.key) && (lastByKeyboard = true), true);
  document.addEventListener("pointerdown", () => (lastByKeyboard = false), true);
}

/** Whether the reader's last input was a key. */
export const byKeyboard = (): boolean => lastByKeyboard;

/** Every part's path, in the parts tree's order: each part, then the parts inside it. */
export function inTreeOrder(parts: readonly Part[]): PartPath[] {
  const order: PartPath[] = [];
  const down = (level: readonly Part[], path: PartPath) =>
    level.forEach((part, index) => {
      const here = [...path, index];
      order.push(here);
      down(part.children, here);
    });
  down(parts, []);
  return order;
}

/** Each key that moves the cursor, and where it moves it from `index`, `at` in tree order `order`. */
const MOVES: Record<string, (order: PartPath[], index: number, at: PartPath, parts: readonly Part[]) => PartPath | undefined> = {
  Home: (order) => order[0],
  End: (order) => order.at(-1),
  ArrowDown: (order, index) => order[index + 1],
  ArrowUp: (order, index) => order[index - 1],
  ArrowRight: (_, __, at, parts) => (partsAlong(parts, at).at(-1)?.children.length ? [...at, 0] : undefined),
  ArrowLeft: (_, __, at) => (at.length > 1 ? at.slice(0, -1) : undefined),
};

/** The keys that move the cursor. */
export const CURSOR_KEYS: ReadonlySet<string> = new Set(Object.keys(MOVES));

/**
 * Where `key` moves the cursor from `at`; undefined where it can't (the last part's ↓, a part
 * with nothing inside it's →, an outermost part's ←), so it stays. From a path the parts no longer
 * have, any key starts it on the first part.
 */
export function moved(parts: readonly Part[], at: PartPath, key: string): PartPath | undefined {
  const order = inTreeOrder(parts);
  const index = order.findIndex((path) => samePath(path, at));
  if (index < 0) return order[0];
  return MOVES[key]?.(order, index, at, parts);
}

/** `path`, if it names a part on these parts; else none. */
export function pathOn(parts: readonly Part[], path: PartPath | undefined): PartPath | undefined {
  return path && partsAlong(parts, path).length === path.length ? path : undefined;
}

/** Where the cursor goes as a board takes it: where it is, else on the pinned part, else on the outermost; none while the board has no parts. */
export function placed(parts: readonly Part[], ...candidates: (PartPath | undefined)[]): PartPath | undefined {
  return candidates.find((path) => pathOn(parts, path)) ?? (parts.length ? [0] : undefined);
}

/**
 * What the status region says as the cursor lands on the last of `along`, the parts to it,
 * outermost first: `CollapsibleTrigger, Primitive, 120 by 28, in Collapsible`. `size` is in the component's
 * px, the zoom aside.
 */
export function cursorWords(along: readonly Part[], size: { width: number; height: number }): string {
  const part = along.at(-1);
  if (!part) return "";
  const around = along.at(-2);
  return `${part.name}, ${part.kind}, ${Math.round(size.width)} by ${Math.round(size.height)}${around ? `, in ${around.name}` : ""}`;
}
