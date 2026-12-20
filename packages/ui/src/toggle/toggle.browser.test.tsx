// Toggle's `wrap` as Chromium lays it out: Button's, since Toggle draws with Button's variants.
// Long words wrap inside a narrow slot, the toggle grows from its height, its first line padded
// as a one-line toggle's. jsdom lays nothing out.

import { afterEach, expect, it } from "vitest";
import { cleanup, renderInSurface } from "../surface/render.fixture.js";
import { Toggle } from "./toggle.js";

afterEach(cleanup);

const WORDS = "MemberRowMenu at src/app/settings/members/member-row.tsx:118";

function draw(wrap: boolean, size?: "md" | "lg") {
  const screen = renderInSurface(
    <div style={{ display: "flex", width: "160px" }}>
      <Toggle size={size} wrap={wrap} pressed onPressedChange={() => {}}>
        {WORDS}
      </Toggle>
    </div>,
  );
  const toggle = screen.getByRole("button", { name: WORDS, pressed: true });
  const style = getComputedStyle(toggle);
  return { box: toggle.getBoundingClientRect(), line: parseFloat(style.lineHeight), paddingTop: parseFloat(style.paddingTop) };
}

it("wraps inside its slot, growing from its height, its first line where a one-line toggle's is", () => {
  for (const [size, height] of [["md", 28], ["lg", 36]] as const) {
    const { box, line, paddingTop } = draw(true, size);
    expect(box.width).toBeLessThanOrEqual(160);
    expect(box.height).toBeGreaterThan(2 * line);
    expect(paddingTop).toBeCloseTo((height - line) / 2, 1);
    cleanup();
  }
});

it("keeps an icon-only toggle square with it", () => {
  const screen = renderInSurface(
    <Toggle variant="tool" iconOnly wrap pressed={false} onPressedChange={() => {}}>
      <svg aria-hidden="true" width="18" height="18" viewBox="0 0 18 18">
        <rect width="18" height="18" />
      </svg>
      <span className="sr-only">Hide marks</span>
    </Toggle>,
  );
  const box = screen.getByRole("button", { name: "Hide marks" }).getBoundingClientRect();
  expect([box.width, box.height]).toEqual([28, 28]);
});

it("keeps one line at its height without it", () => {
  const { box } = draw(false);
  expect(box.height).toBe(28);
  expect(box.width).toBeGreaterThan(160);
});
