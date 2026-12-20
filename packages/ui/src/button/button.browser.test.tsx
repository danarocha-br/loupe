// Button's `wrap` as Chromium lays it out: long words wrap inside a narrow slot, the button
// grows from its height, its first line padded as a one-line button's, its icon on that line.
// jsdom lays nothing out.

import type { CSSProperties } from "react";
import { afterEach, expect, it } from "vitest";
import { cleanup, renderInSurface } from "../surface/render.fixture.js";
import { Button } from "./button.js";

afterEach(cleanup);

const WORDS = "Narrow to the call site at src/app/settings/billing/page.tsx:42";

function draw(wrap: boolean, size?: "md" | "lg") {
  const screen = renderInSurface(
    <div style={{ display: "flex", width: "160px" }}>
      <Button variant="select" size={size} wrap={wrap}>
        <svg aria-hidden="true" width="12" height="12" viewBox="0 0 12 12">
          <rect width="12" height="12" />
        </svg>
        {WORDS}
      </Button>
    </div>,
  );
  const button = screen.getByRole("button", { name: WORDS });
  const icon = button.querySelector("svg") as SVGElement;
  const style = getComputedStyle(button);
  return { button: button.getBoundingClientRect(), icon: icon.getBoundingClientRect(), line: parseFloat(style.lineHeight), paddingTop: parseFloat(style.paddingTop) };
}

it("wraps inside its slot, growing from its height, its icon centred on the first line", () => {
  for (const [size, height] of [["md", 28], ["lg", 36]] as const) {
    const { button, icon, line, paddingTop } = draw(true, size);
    expect(button.width).toBeLessThanOrEqual(160);
    expect(button.height).toBeGreaterThan(2 * line);
    // The first line sits where a one-line button's does: padded to its height.
    expect(paddingTop).toBeCloseTo((height - line) / 2, 1);
    expect(icon.top + icon.height / 2).toBeCloseTo(button.top + paddingTop + line / 2, 1);
    cleanup();
  }
});

it("stays its height with an edge, its first line padded inside it", () => {
  for (const [size, height] of [["md", 28], ["lg", 36]] as const) {
    for (const words of ["Widen", WORDS]) {
      const screen = renderInSurface(
        <div style={{ display: "flex", width: "160px" }}>
          <Button variant="select" size={size} wrap style={{ "--button-edge": "1px", borderStyle: "solid" } as CSSProperties}>
            {words}
          </Button>
        </div>,
      );
      const button = screen.getByRole("button", { name: words });
      const style = getComputedStyle(button);
      const [line, edge, paddingTop] = [parseFloat(style.lineHeight), parseFloat(style.borderTopWidth), parseFloat(style.paddingTop)];
      expect(edge).toBe(1);
      expect(edge + paddingTop).toBeCloseTo((height - line) / 2, 1);
      if (words === "Widen") expect(button.getBoundingClientRect().height).toBe(height);
      else expect(button.getBoundingClientRect().height).toBeGreaterThan(2 * line);
      cleanup();
    }
  }
});

it("takes no edge from the page or a container, only from a rule on the button", () => {
  // The host's `all: initial` leaves custom properties alone: an app's own `--button-edge` would reach in.
  document.documentElement.style.setProperty("--button-edge", "4px");
  try {
    const screen = renderInSurface(
      <div style={{ display: "flex", width: "160px", "--button-edge": "4px" } as CSSProperties}>
        <Button variant="select" wrap>
          {WORDS}
        </Button>
      </div>,
    );
    const style = getComputedStyle(screen.getByRole("button", { name: WORDS }));
    expect(parseFloat(style.paddingTop)).toBeCloseTo((28 - parseFloat(style.lineHeight)) / 2, 1);
  } finally {
    document.documentElement.style.removeProperty("--button-edge");
  }
});

it("keeps an icon-only button square, its glyph centred, with it", () => {
  for (const [size, side] of [["md", 28], ["lg", 36]] as const) {
    const screen = renderInSurface(
      <Button variant="tool" size={size} iconOnly wrap>
        <svg aria-hidden="true" width="18" height="18" viewBox="0 0 18 18">
          <rect width="18" height="18" />
        </svg>
        <span className="sr-only">Hide the panel</span>
      </Button>,
    );
    const button = screen.getByRole("button", { name: "Hide the panel" });
    const box = button.getBoundingClientRect();
    const icon = (button.querySelector("svg") as SVGElement).getBoundingClientRect();
    expect([box.width, box.height]).toEqual([side, side]);
    expect(icon.top + icon.height / 2).toBeCloseTo(box.top + side / 2, 1);
    cleanup();
  }
});

it("keeps one line at its height without it", () => {
  const { button } = draw(false);
  expect(button.height).toBe(28);
  expect(button.width).toBeGreaterThan(160);
});
