// The small picture that leads each row of the Part panel (panel.tsx), drawn from the row's own
// value, so a reader finds a row by sight: a corner at its radius, a bar as wide as a padding or a
// gap in the hue the Spacing tool draws it in, arrows for a width or a height, a tile lifted by
// the shadow, a swatch split light and dark, a clock for a duration, the curve itself for a curve,
// "Ag" in the face for a font. Each is hidden from assistive technology: the row says its value in
// words. Never shipped, nothing from Loupe.

import type { CSSProperties, ReactNode } from "react";
import { HUES, type Hue } from "./labels.js";
import { listOf } from "./lists.js";
import type { Cell, Row } from "./rows.js";
import { tokenValues } from "./store.js";

/** A picture's box, in px: the widest a bar or the largest a corner is drawn. */
const BOX = 18;

/** The four numbers of a curve's keyword. */
const KEYWORDS: Readonly<Record<string, readonly [number, number, number, number]>> = {
  linear: [0, 0, 1, 1],
  ease: [0.25, 0.1, 0.25, 1],
  "ease-in": [0.42, 0, 1, 1],
  "ease-out": [0, 0, 0.58, 1],
  "ease-in-out": [0.42, 0, 0.58, 1],
};

/** How many steps of `steps()` are drawn as steps: more would read as a line. */
const MOST_STEPS = 6;

/**
 * A curve as an SVG path in a square `size` wide, time across and progress up: a keyword or a
 * `cubic-bezier()` as its own Bézier, `steps()` as its stairs. Undefined for one it can't draw
 * (`linear()`'s stops).
 */
export function curvePath(curve: string, size: number): string | undefined {
  const at = (x: number, y: number) => `${Number((x * size).toFixed(2))} ${Number(((1 - y) * size).toFixed(2))}`;
  const text = curve.trim();
  const bezier = KEYWORDS[text] ?? /^cubic-bezier\(([^)]*)\)$/.exec(text)?.[1]?.split(",").map(Number);
  if (bezier?.length === 4 && bezier.every(Number.isFinite)) {
    const [x1, y1, x2, y2] = bezier as [number, number, number, number];
    return `M${at(0, 0)}C${at(x1, y1)} ${at(x2, y2)} ${at(1, 1)}`;
  }
  const steps = text === "step-start" ? ["1", "start"] : text === "step-end" ? ["1", "end"] : /^steps\(\s*(\d+)\s*(?:,\s*([\w-]+)\s*)?\)$/.exec(text)?.slice(1);
  const count = Math.min(Number(steps?.[0] ?? 0), MOST_STEPS);
  if (count < 1) return undefined;
  const early = /start$/.test(steps?.[1] ?? "");
  const stairs = Array.from({ length: count }, (_, step) => {
    const height = (step + (early ? 1 : 0)) / count;
    return `L${at(step / count, height)}L${at((step + 1) / count, height)}`;
  });
  return `M${at(0, 0)}${stairs.join("")}L${at(1, 1)}`;
}

/** A hue's line, as the page's own theme draws it. */
const lineOf = (hue: Hue) => `light-dark(${HUES[hue].light.line}, ${HUES[hue].dark.line})`;

/** A cell's number, `36` or `120ms`; undefined for a word. */
const numberOf = (cell: Cell): number | undefined => {
  const value = Number.parseFloat(cell.text);
  return Number.isFinite(value) ? value : undefined;
};

/** Which way a spacing measures: across, or down. */
const DOWN = /-(?:top|bottom|block)$|^row-gap$/;

/** Which corner a radius is of, as its picture is turned: the top left one, or all four. */
const TURNS: Readonly<Record<string, string>> = { "border-top-right-radius": "90deg", "border-bottom-right-radius": "180deg", "border-bottom-left-radius": "270deg" };

const svg = (children: ReactNode) => (
  <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
    {children}
  </svg>
);

/** A colour in two halves, light then dark, each on its own theme's card, so a see-through one reads as its board draws it. */
function swatch(row: Row): ReactNode {
  const { COLOR } = tokenValues();
  const halves = (light: string, dark: string) => `linear-gradient(90deg, ${light} 50%, ${dark} 50%)`;
  return <span className="wb-part-swatch" style={{ background: `${halves(row.light.swatch ?? "transparent", row.dark.swatch ?? "transparent")}, ${halves(COLOR.light.card, COLOR.dark.card)}` }} />;
}

/** What a row's value looks like; nothing for one with no picture of its own (a line height, a border's width of nothing). */
function drawing(row: Row): ReactNode {
  const { property } = row;
  const cell = numberOf(row.light) === undefined && numberOf(row.dark) !== undefined ? row.dark : row.light;
  const number = numberOf(cell);
  if (row.light.swatch !== undefined || row.dark.swatch !== undefined) return swatch(row);
  if (/width$/.test(property) && row.group === "Size") return svg(<path d="M1.5 8h13M4.5 5l-3 3 3 3M11.5 5l3 3-3 3" />);
  if (/height$/.test(property) && row.group === "Size") return svg(<path d="M8 1.5v13M5 4.5l3-3 3 3M5 11.5l3 3 3-3" />);
  if (row.group === "Spacing" && number !== undefined) {
    const hue: Hue = property.includes("gap") ? "gap" : property.startsWith("margin") ? "margin" : "padding";
    const length = Math.min(Math.max(Math.abs(number), 1), BOX);
    const size: CSSProperties = DOWN.test(property) ? { width: 14, height: length } : { width: length, height: 14 };
    return <span className="wb-part-bar" style={{ ...size, "--wb-part-hue": lineOf(hue) } as CSSProperties} />;
  }
  if (/-radius$/.test(property) && number !== undefined) return <span className="wb-part-corner" style={{ borderStartStartRadius: Math.min(number, 15), rotate: TURNS[property] }} />;
  if (property === "box-shadow") {
    const [theme, shadow] = row.light.text === "none" || row.light.text === "—" ? (["dark", row.dark.text] as const) : (["light", row.light.text] as const);
    const { COLOR } = tokenValues();
    return (
      <span className="wb-part-lift" style={{ background: COLOR[theme].well }}>
        <span style={{ background: COLOR[theme].card, boxShadow: shadow }} />
      </span>
    );
  }
  if (/-width$/.test(property) && number !== undefined) return <span className="wb-part-line" style={{ height: Math.min(Math.max(number, 0.5), 8) }} />;
  if (property === "opacity" && number !== undefined) return <span className="wb-part-shade" style={{ "--wb-part-opacity": number } as CSSProperties} />;
  if (/-duration$/.test(property)) {
    return svg(
      <>
        <circle cx="8" cy="8" r="6.5" />
        <path d="M8 4.5V8l2.25 1.5" />
      </>,
    );
  }
  if (/-timing-function$/.test(property)) {
    const path = curvePath(listOf(row.light.text)[0] as string, 13);
    return path && svg(<path d={path} transform="translate(1.5 1.5)" />);
  }
  if (property === "font-family") {
    return (
      <span className="wb-part-face" style={{ fontFamily: `"${row.light.text}", ${row.light.text.replace(/[^\w -]/g, "")}` }}>
        Ag
      </span>
    );
  }
  return null;
}

/** The picture that leads `row`, drawn from its value. */
export const RowPicture = ({ row }: { row: Row }) => (
  <span className="wb-part-picture" aria-hidden="true">
    {drawing(row)}
  </span>
);

/** The sun or the moon before a value one theme alone draws. */
export const ThemeGlyph = ({ theme }: { theme: "light" | "dark" }) => (
  <svg className="wb-part-theme" width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {theme === "light" ? (
      <>
        <circle cx="8" cy="8" r="3" />
        <path d="M8 1v1.5M8 13.5V15M1 8h1.5M13.5 8H15M3 3l1 1M12 12l1 1M3 13l1-1M12 4l1-1" />
      </>
    ) : (
      <path d="M13.5 9.6A6 6 0 0 1 6.4 2.5a6 6 0 1 0 7.1 7.1Z" />
    )}
  </svg>
);
