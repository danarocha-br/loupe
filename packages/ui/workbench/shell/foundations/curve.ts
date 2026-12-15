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
