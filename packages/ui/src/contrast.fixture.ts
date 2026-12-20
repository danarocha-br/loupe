// Colour maths for the token tests (`@loupe/ui/contrast`, never shipped): WCAG 2 contrast,
// compositing a translucent value onto its ground, a role as it draws, and OKLCH hue. The
// palette's swatch sheet measured with the same formulas but rounded a composited colour to
// 8 bits and laid a translucent foreground over the card, not over the ground it was measured
// on; this lays it where it draws and doesn't round, so the two agree within 0.05
// (contrast.test.ts).

import { COLOR, type Theme } from "./tokens.js";

/** A colour as sRGB channels and alpha, each 0 … 1. */
export interface Rgba {
  r: number;
  g: number;
  b: number;
  a: number;
}

const gamma = (v: number) => (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055);

/** `oklch(L C H)` or `oklch(L C H / a)`, L 0 … 1, as sRGB channels, each clamped to 0 … 1 (Björn Ottosson's OKLab). */
function fromOklch(L: number, C: number, H: number, a: number): Rgba {
  const [A, B] = [C * Math.cos((H * Math.PI) / 180), C * Math.sin((H * Math.PI) / 180)];
  const l = (L + 0.3963377774 * A + 0.2158037573 * B) ** 3;
  const m = (L - 0.1055613458 * A - 0.0638541728 * B) ** 3;
  const s = (L - 0.0894841775 * A - 1.291485548 * B) ** 3;
  const channel = (v: number) => gamma(Math.min(1, Math.max(0, v)));
  return {
    r: channel(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
    g: channel(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
    b: channel(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s),
    a,
  };
}

/** `oklch(…)` as the tokens write them, `#RRGGBB`, `#RRGGBBAA`, `rgb(…)`, `rgba(…)` or `transparent`. */
export function parse(value: string): Rgba {
  if (value === "transparent") return { r: 0, g: 0, b: 0, a: 0 };
  const perceptual = /^oklch\(\s*(\d*\.?\d+)\s+(\d*\.?\d+)\s+(\d*\.?\d+)\s*(?:\/\s*(\d*\.?\d+)\s*)?\)$/.exec(value);
  if (perceptual) {
    const [, L = "0", C = "0", H = "0", a = "1"] = perceptual;
    return fromOklch(Number(L), Number(C), Number(H), Number(a));
  }
  const functional = /^rgba?\(\s*(\d+(?:\.\d+)?)\s*,\s*(\d+(?:\.\d+)?)\s*,\s*(\d+(?:\.\d+)?)\s*(?:,\s*(\d*\.?\d+)\s*)?\)$/.exec(value);
  if (functional) {
    const [, r = "0", g = "0", b = "0", a = "1"] = functional;
    return { r: Number(r) / 255, g: Number(g) / 255, b: Number(b) / 255, a: Number(a) };
  }
  const hex = /^#([0-9A-Fa-f]{6})([0-9A-Fa-f]{2})?$/.exec(value);
  if (!hex) throw new Error(`Not a colour the tokens write: ${value}`);
  const [, rgb = "", alpha] = hex;
  const channel = (at: number) => Number.parseInt(rgb.slice(at, at + 2), 16) / 255;
  return { r: channel(0), g: channel(2), b: channel(4), a: alpha === undefined ? 1 : Number.parseInt(alpha, 16) / 255 };
}

const color = (value: string | Rgba): Rgba => (typeof value === "string" ? parse(value) : value);

/** `top` laid over `bottom`: an opaque colour, if `bottom` is. */
export function over(top: string | Rgba, bottom: string | Rgba): Rgba {
  const [f, b] = [color(top), color(bottom)];
  const mix = (x: number, y: number) => x * f.a + y * (1 - f.a);
  return { r: mix(f.r, b.r), g: mix(f.g, b.g), b: mix(f.b, b.b), a: f.a + b.a * (1 - f.a) };
}

const linear = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);

function luminance(value: Rgba): number {
  return 0.2126 * linear(value.r) + 0.7152 * linear(value.g) + 0.0722 * linear(value.b);
}

/**
 * WCAG 2 contrast of `foreground` on `ground`. A translucent foreground is laid over the
 * ground first, as it draws; the ground must be opaque (lay a translucent one over what it
 * sits on with `over()`), since contrast against a see-through ground isn't a number.
 */
export function contrast(foreground: string | Rgba, ground: string | Rgba): number {
  const base = color(ground);
  if (base.a < 1) throw new Error("contrast() needs an opaque ground: lay it over what it sits on first");
  const [high, low] = [luminance(over(foreground, base)), luminance(base)].sort((x, y) => y - x) as [number, number];
  return (high + 0.05) / (low + 0.05);
}

/**
 * What a translucent role is laid over before it is measured: the card, unless named here,
 * as the palette's scripts lay them. Some name roles still to come, so their rows need no
 * change here when they land.
 */
export const LAID_OVER: Readonly<Record<string, string>> = {
  "changed-wash-strong": "changed-wash",
  "mixed-edge": "mixed",
  "on-primary-rule": "primary",
  "on-primary-wash": "primary",
  hairline: "sunk",
  edge: "ground",
  "select-edge": "select-wash",
};

/** A role as it draws in `theme`, opaque: a translucent one laid over what it sits on (`LAID_OVER`). */
export function solid(theme: Theme, role: string, seen: readonly string[] = []): Rgba {
  const written = (COLOR[theme] as Readonly<Record<string, string>>)[role];
  if (written === undefined) throw new Error(`No role ${role} in the tokens`);
  const value = parse(written);
  if (value.a === 1) return value;
  const base = LAID_OVER[role] ?? "card";
  if (base === role || seen.includes(role)) throw new Error(`${role} is laid over itself: ${[...seen, role].join(" → ")}`);
  return over(value, solid(theme, base, [...seen, role]));
}

/** OKLCH lightness (0 … 1), chroma and hue in degrees (0 … 360). Alpha is ignored. */
export function oklch(value: string | Rgba): { L: number; C: number; H: number } {
  const { r, g, b } = color(value);
  const [R, G, B] = [linear(r), linear(g), linear(b)];
  const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B);
  const m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B);
  const s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B);
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const Bb = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  const H = (Math.atan2(Bb, A) * 180) / Math.PI;
  return { L, C: Math.hypot(A, Bb), H: H < 0 ? H + 360 : H };
}

/** How far apart two colours' OKLCH hues are, the short way round the circle: 0 … 180 degrees. */
export function hueGap(a: string | Rgba, b: string | Rgba): number {
  const gap = Math.abs(oklch(a).H - oklch(b).H) % 360;
  return gap > 180 ? 360 - gap : gap;
}
