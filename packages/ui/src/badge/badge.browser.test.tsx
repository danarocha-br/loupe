// The badge's pop as Chromium draws it: a number that arrives with `pop` springs up from small
// while what follows it slides over; without it, or under reduced motion, it is just there.
// jsdom runs no transitions and reads no `@starting-style`.

import { afterEach, expect, it } from "vitest";
import { cdp } from "vitest/browser";
import { cleanup, renderInSurface } from "../surface/render.fixture.js";
import { Badge } from "./badge.js";

const motion = (value: "reduce" | "no-preference") => cdp().send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value }] });

afterEach(async () => {
  cleanup();
  await motion("no-preference");
});

function draw(pop: boolean) {
  const screen = renderInSurface(<Badge n={1} label="Change 1" pop={pop} />);
  const badge = screen.getByRole("img", { name: "Change 1" });
  const style = () => getComputedStyle(badge);
  // Reading a style is what starts the transitions.
  void style().scale;
  return { style, running: () => badge.getAnimations() as CSSTransition[] };
}

it("springs up from small as it arrives, and settles whole", async () => {
  const { style, running } = draw(true);
  expect(running().map((each) => each.transitionProperty).sort()).toEqual(["margin-right", "opacity", "scale"]);
  for (const each of running()) {
    each.pause();
    each.currentTime = 0;
  }
  expect(Number(style().scale)).toBeCloseTo(0.4, 2);
  expect(Number(style().opacity)).toBe(0);
  expect(parseFloat(style().marginRight)).toBeLessThan(0);
  for (const each of running()) each.finish();
  expect(style().scale).toBe("none");
  expect(parseFloat(style().marginRight)).toBe(0);
});

it("is just there without `pop`, or under reduced motion", async () => {
  expect(draw(false).running()).toHaveLength(0);
  cleanup();
  await motion("reduce");
  const { style, running } = draw(true);
  expect(running()).toHaveLength(0);
  expect(style().scale).toBe("none");
});
