// An easing drawn as a curve: the SVG path of a CSS easing function, time across and progress
// up, in a box 100 by 100 with its origin at the foot. A spring goes past the top.
//
// Never shipped, nothing from Loupe.

/** The keywords, as the `cubic-bezier`s CSS defines them by. */
const KEYWORDS: Record<string, string> = {
  linear: "cubic-bezier(0, 0, 1, 1)",
  ease: "cubic-bezier(0.25, 0.1, 0.25, 1)",
  "ease-in": "cubic-bezier(0.42, 0, 1, 1)",
  "ease-out": "cubic-bezier(0, 0, 0.58, 1)",
  "ease-in-out": "cubic-bezier(0.42, 0, 0.58, 1)",
};

/** A point of the box, its `y` turned over for SVG, which counts down. */
const point = (x: number, y: number) => `${Number((x * 100).toFixed(2))} ${Number(((1 - y) * 100).toFixed(2))}`;

/** The numbers a function was given, or null where one isn't a plain number. */
function numbers(args: string): number[] | null {
  const found = args.split(",").map((each) => Number(each.trim()));
  return found.every(Number.isFinite) ? found : null;
}

/** The path of `easing`, or null for a form this doesn't draw (`steps()`, a `linear()` with its own positions). */
export function curvePath(easing: string): string | null {
  const value = KEYWORDS[easing.trim()] ?? easing.trim();
  const [, kind, args = ""] = /^(cubic-bezier|linear)\(([^)]*)\)$/.exec(value) ?? [];
  const at = numbers(args);
  if (!at) return null;
  if (kind === "cubic-bezier" && at.length === 4) {
    const [x1, y1, x2, y2] = at as [number, number, number, number];
    return `M ${point(0, 0)} C ${point(x1, y1)}, ${point(x2, y2)}, ${point(1, 1)}`;
  }
  if (kind === "linear" && at.length > 1) return `M ${at.map((y, index) => point(index / (at.length - 1), y)).join(" L ")}`;
  return null;
}

/** One coordinate of a cubic Bézier from 0 to 1 through `one` and `other`, at `s`. */
const bezier = (one: number, other: number, s: number) => 3 * one * s * (1 - s) ** 2 + 3 * other * s ** 2 * (1 - s) + s ** 3;

/**
 * How far along `easing` is at `time`, both from 0 to 1 (a spring goes past 1), or null for a
 * form `curvePath` doesn't draw either. A `cubic-bezier`'s time is solved for by halving.
 */
export function easeAt(easing: string, time: number): number | null {
  const value = KEYWORDS[easing.trim()] ?? easing.trim();
  const [, kind, args = ""] = /^(cubic-bezier|linear)\(([^)]*)\)$/.exec(value) ?? [];
  const at = numbers(args);
  if (!at) return null;
  if (kind === "cubic-bezier" && at.length === 4) {
    const [x1, y1, x2, y2] = at as [number, number, number, number];
    let [low, high] = [0, 1];
    for (let step = 0; step < 32; step++) {
      const middle = (low + high) / 2;
      if (bezier(x1, x2, middle) < time) low = middle;
      else high = middle;
    }
    return bezier(y1, y2, (low + high) / 2);
  }
  if (kind === "linear" && at.length > 1) {
    const place = Math.min(Math.max(time, 0), 1) * (at.length - 1);
    const index = Math.min(Math.floor(place), at.length - 2);
    return at[index]! + (at[index + 1]! - at[index]!) * (place - index);
  }
  return null;
}
