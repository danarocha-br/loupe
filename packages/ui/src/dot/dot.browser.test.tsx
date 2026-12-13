// A dot's fill as Chromium draws it: with `step`, a disc grows from the dot's middle as it
// turns `current`, that many staggers after the change, and shrinks as it turns back; under
// reduced motion it changes at once.

import { afterEach, expect, it } from "vitest";
import { cdp } from "vitest/browser";
import { act, useState } from "react";
import { cleanup, renderInSurface } from "../surface/render.fixture.js";
import { DURATION } from "../tokens.js";
import { Dot } from "./dot.js";

const motion = (value: "reduce" | "no-preference") => cdp().send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value }] });

afterEach(async () => {
  cleanup();
  await motion("no-preference");
});

let turn: (on: boolean) => void;
function Kept() {
  const [on, setOn] = useState(false);
  turn = setOn;
  return <Dot data-testid="dot" small tone={on ? "current" : "off"} step={2} />;
}

function draw() {
  const screen = renderInSurface(<Kept />);
  const dot = screen.getByTestId("dot");
  const disc = () => getComputedStyle(dot, "::before");
  const running = () => (dot.getAnimations({ subtree: true }) as CSSTransition[]).filter((each) => each.transitionProperty === "scale");
  void disc().scale;
  const flip = async (on: boolean) => {
    await act(async () => turn(on));
    void disc().scale;
  };
  return { dot, disc, running, flip };
}

it("grows its disc from the middle after its steps, and shrinks it back", async () => {
  const { disc, running, flip } = draw();
  expect(disc().scale).toBe("0");
  await flip(true);
  const [fill] = running();
  expect(fill!.effect!.getTiming().delay).toBe(2 * DURATION.stagger);
  fill!.finish();
  expect(disc().scale).toBe("1");
  expect(disc().width).toBe("6px");
  await flip(false);
  for (const each of running()) each.finish();
  expect(disc().scale).toBe("0");
});

it("changes at once under reduced motion", async () => {
  await motion("reduce");
  const { dot, disc, running, flip } = draw();
  await flip(true);
  expect(running()).toHaveLength(0);
  expect(disc().content).toBe("none");
  expect(getComputedStyle(dot).backgroundColor).not.toBe("rgba(0, 0, 0, 0)");
});
