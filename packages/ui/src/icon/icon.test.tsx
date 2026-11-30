// @vitest-environment jsdom
// Icon, inside a real shadow root (ADR 0003): every glyph is drawn to one rule (a 16 viewBox,
// a 1.5 stroke that never scales, `currentColor`), at one of four steps in `size()`, and is
// decoration, hidden from assistive technology; only the wordmark is named.

import { readFileSync } from "node:fs";
import type { ComponentType } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { SYSTEM_STYLESHEET as STYLESHEET } from "../surface/index.js";
import { axeViolations, cleanup, renderInSurface } from "../surface/render.fixture.js";
import * as icons from "./icon.js";
import type { IconProps, IconSize } from "./icon.js";
import CSS from "./icon.css?inline";

const SOURCE = readFileSync(`${process.cwd()}/src/icon/icon.tsx`, "utf8");

afterEach(cleanup);

/** Outside the rule, each until its slice: the wordmark (3.2) and the tree's elbow (3.17). */
const OUTSIDE = ["Wordmark", "ElbowIcon"];

const glyphs = Object.entries(icons).filter(([name, value]) => typeof value === "function" && !OUTSIDE.includes(name)) as [string, ComponentType<IconProps>][];

const STEPS: IconSize[] = [12, 14, 16, 18];
const SHAPES = "path, rect, circle, ellipse, line, polyline, polygon";

/** Ticket 16's set: the 41 glyphs on the rule, named for what they draw. */
const SET = [
  "AlignIcon",
  "ArrowsInIcon",
  "ArrowsOutIcon",
  "BracesIcon",
  "CardOffIcon",
  "CheckIcon",
  "ChevronIcon",
  "CircleSlashIcon",
  "ClockIcon",
  "CloseIcon",
  "CopyIcon",
  "DropIcon",
  "EyeIcon",
  "EyeOffIcon",
  "FileIcon",
  "FileLinesIcon",
  "FlagIcon",
  "FocusIcon",
  "HalfCircleIcon",
  "LayerIcon",
  "LayersDashedIcon",
  "LayersIcon",
  "LockIcon",
  "MagnifierIcon",
  "PaneIcon",
  "PauseIcon",
  "PersonIcon",
  "PointerBoxIcon",
  "PointerIcon",
  "ResetIcon",
  "ResizeIcon",
  "RowsIcon",
  "ServerIcon",
  "SideIcon",
  "SlidersIcon",
  "StateIcon",
  "TagIcon",
  "ToggleIcon",
  "TypeIcon",
  "WarningIcon",
  "WindowsIcon",
];

/** Loupe's words, which never name a glyph (ticket 16, rule 5). */
const DOMAIN = /marks|select|panel|inspect|prop|held|scope|change|sheet|pick/i;

function drawAll(size?: IconSize) {
  return renderInSurface(
    <button type="button">
      {glyphs.map(([name, Glyph]) => (
        <Glyph key={name} size={size} />
      ))}
      Reset
    </button>,
  );
}

describe("Icon", () => {
  it("is ticket 16's set, each named for what it draws", () => {
    expect(glyphs.map(([name]) => name).sort()).toEqual(SET);
    for (const [name] of glyphs) expect(name, name).not.toMatch(DOMAIN);
    expect("PROP_ICONS" in icons).toBe(false);
  });

  it("draws every glyph on a 16 viewBox, at 1.5 in currentColor, with every stroked shape non-scaling", () => {
    const screen = drawAll();
    const svgs = [...screen.shadow.querySelectorAll("svg")];
    expect(svgs.length).toBe(SET.length);
    for (const svg of svgs) {
      expect([svg.getAttribute("viewBox"), svg.getAttribute("stroke-width"), svg.getAttribute("stroke"), svg.getAttribute("fill")]).toEqual(["0 0 16 16", "1.5", "currentColor", "none"]);
      const shapes = [...svg.querySelectorAll(SHAPES)];
      expect(shapes.length).toBeGreaterThan(0);
      for (const shape of shapes) {
        // No weight of its own: the root's 1.5 is the only one.
        expect(shape.hasAttribute("stroke-width"), shape.outerHTML).toBe(false);
        if (shape.getAttribute("stroke") === "none") {
          // A fill inside a drawing, in the colour it sits in.
          expect(shape.getAttribute("fill"), shape.outerHTML).toBe("currentColor");
        } else {
          expect(shape.getAttribute("vector-effect"), shape.outerHTML).toBe("non-scaling-stroke");
          expect(shape.hasAttribute("stroke"), shape.outerHTML).toBe(false);
        }
      }
    }
  });

  it("dashes only as drawn: 2 on and 2 off, butt-capped, on the two dashed glyphs", () => {
    const screen = drawAll();
    const dashed = [...screen.shadow.querySelectorAll("[stroke-dasharray]")];
    expect(dashed.map((shape) => [shape.getAttribute("stroke-dasharray"), shape.getAttribute("stroke-linecap")])).toEqual([
      ["2 2", "butt"],
      ["2 2", "butt"],
    ]);
  });

  it("draws at the step the call site says, 16 unless it says another", () => {
    for (const size of STEPS) {
      const screen = drawAll(size);
      for (const svg of screen.shadow.querySelectorAll("svg")) {
        expect([svg.getAttribute("data-size"), svg.getAttribute("width"), svg.getAttribute("height")]).toEqual([`${size}`, `${size}`, `${size}`]);
      }
      cleanup();
    }
    const screen = drawAll();
    for (const svg of screen.shadow.querySelectorAll("svg")) expect(svg.getAttribute("data-size")).toBe("16");
  });

  it("points a chevron where it says, right unless it says otherwise", () => {
    const screen = renderInSurface(
      <>
        <icons.ChevronIcon />
        {(["right", "down", "left", "up"] as const).map((direction) => (
          <icons.ChevronIcon key={direction} direction={direction} />
        ))}
      </>,
    );
    const drawn = [...screen.shadow.querySelectorAll("svg")].map((svg) => [svg.getAttribute("data-chevron"), svg.querySelector("path")?.getAttribute("d")]);
    expect(drawn.map(([direction]) => direction)).toEqual(["right", "right", "down", "left", "up"]);
    expect(new Set(drawn.slice(1).map(([, d]) => d)).size).toBe(4);
  });

  it("hides every glyph from assistive technology", async () => {
    const screen = drawAll();
    for (const svg of screen.shadow.querySelectorAll("svg")) {
      expect([svg.getAttribute("aria-hidden"), svg.getAttribute("focusable"), svg.hasAttribute("data-icon")]).toEqual(["true", "false", true]);
    }
    // The button is named by its words alone.
    expect(screen.getByRole("button").textContent).toBe("Reset");
    expect(screen.getByRole("button", { name: "Reset" })).toBeTruthy();
    expect(await axeViolations(screen.host)).toEqual([]);
  });

  it("names the wordmark, the one image that means something by itself, and hides the elbow", () => {
    const screen = renderInSurface(
      <>
        <icons.Wordmark />
        <icons.ElbowIcon />
      </>,
    );
    expect(screen.getByRole("img", { name: "Loupe" })).toBeTruthy();
    expect(screen.shadow.querySelector("[data-icon]")?.getAttribute("aria-hidden")).toBe("true");
  });

  it("sizes each step in size(), takes its colour from what it sits in, and never shrinks in a line", () => {
    expect(CSS).toContain("[data-icon] { display: block; flex: none; }");
    for (const size of STEPS) {
      expect(CSS).toContain(`[data-icon][data-size="${size}"] { width: calc(var(--loupe-px) * ${size}); height: calc(var(--loupe-px) * ${size}); }`);
    }
    expect(STYLESHEET).toContain(CSS.trim());
    expect(CSS).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(/i);
    // No colour literal in a drawing either: every glyph is `currentColor`.
    expect(SOURCE).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(/i);
  });
});
