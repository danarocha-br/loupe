// The meter as Chromium draws it when the reach changes: the dots Widen adds fill one after
// another, Narrow empties them from the far end, and nothing moves as the meter is first drawn.
// And the page's chips, edged, at Button's height.

import { afterEach, expect, it } from "vitest";
import { act, useState } from "react";
import { cleanup, renderInSurface } from "../testing.fixture.js";
import { MEMBERS, PAGE_MEMBERS, WORDS } from "../samples.js";
import { ScopeSection } from "./scope-section.js";

afterEach(cleanup);

const nothing = () => {};
let reach: (included: number) => void;

function Kept() {
  const [included, setIncluded] = useState(3);
  reach = setIncluded;
  const members = { ...MEMBERS, reach: { ...MEMBERS.reach, included, total: Math.max(4, included) } };
  return <ScopeSection members={members} selected="" words={WORDS.inspector} onScope={nothing} onToggle={nothing} onHover={nothing} />;
}

function draw() {
  const screen = renderInSurface(<Kept />);
  const meter = screen.shadow.querySelector<HTMLElement>("[data-scope-meter]")!;
  const dots = () => [...meter.querySelectorAll<HTMLElement>("[data-dot]")];
  const disc = (dot: HTMLElement) => getComputedStyle(dot, "::before");
  dots().forEach((dot) => void disc(dot).scale);
  const delays = () =>
    dots().map((dot) => {
      const fill = (dot.getAnimations({ subtree: true }) as CSSTransition[]).find((each) => each.transitionProperty === "scale");
      return fill ? fill.effect!.getTiming().delay : null;
    });
  const change = async (included: number) => {
    await act(async () => reach(included));
    dots().forEach((dot) => void disc(dot).scale);
  };
  return { meter, dots, delays, change };
}

it("fills the dots Widen adds in turn, and empties them from the far end", async () => {
  const { meter, dots, delays, change } = draw();
  expect(meter.getAnimations({ subtree: true })).toHaveLength(0);
  await change(7);
  expect(delays()).toEqual([null, null, null, 0, 60, 120, 180]);
  for (const each of meter.getAnimations({ subtree: true })) each.finish();
  expect(dots().map((dot) => getComputedStyle(dot, "::before").scale)).toEqual(Array(7).fill("1"));
  await change(4);
  expect(delays()).toEqual([null, null, null, null, 120, 60, 0]);
});

it("draws a one-line chip at Button's height, its edge inside it", () => {
  const screen = renderInSurface(<ScopeSection members={PAGE_MEMBERS} selected="" words={WORDS.inspector} onScope={nothing} onToggle={nothing} onHover={nothing} />);
  const chip = screen.getByRole("button", { name: "Invite", pressed: true });
  expect(getComputedStyle(chip).borderTopWidth).toBe("1px");
  expect(chip.getBoundingClientRect().height).toBe(28);
});
