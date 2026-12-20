// Checkbox's motion as Chromium draws it: still as it mounts, the drop running to the walls and
// handing over to the box's own background, a press in the middle turning it round from where it
// is, and only a fade under reduced motion. jsdom runs no transitions.

import { afterEach, expect, it } from "vitest";
import { cdp, userEvent } from "vitest/browser";
import { act, useState } from "react";
import { cleanup, renderInSurface } from "../surface/render.fixture.js";
import { DURATION } from "../tokens.js";
import { Checkbox, type CheckboxChecked } from "./checkbox.js";

/** Whether a computed colour draws nothing: `transparent`, or, mid-transition to an `oklch()` fill, `oklab(0 0 0 / 0)`. */
const clear = (value: string) => value === "rgba(0, 0, 0, 0)" || /\/ 0\)$/.test(value);

const media = (name: string, value: string) => cdp().send("Emulation.setEmulatedMedia", { features: [{ name, value }] });
const motion = (value: "reduce" | "no-preference") => media("prefers-reduced-motion", value);

afterEach(async () => {
  cleanup();
  await motion("no-preference");
});

const frame = () => new Promise(requestAnimationFrame);

function Kept({ initial }: { initial: CheckboxChecked }) {
  const [checked, setChecked] = useState<CheckboxChecked>(initial);
  return (
    <>
      <Checkbox checked={checked} onCheckedChange={setChecked}>
        Primary button
      </Checkbox>
      <button type="button" onClick={() => setChecked("mixed")}>
        Some
      </button>
    </>
  );
}

function draw(initial: CheckboxChecked = false) {
  const screen = renderInSurface(<Kept initial={initial} />);
  const box = screen.getByRole("checkbox", { name: "Primary button" });
  const part = (name: string) => box.querySelector<SVGElement>(`[data-checkbox-${name}]`)!;
  const press = async () => {
    await act(async () => box.click());
    await frame();
  };
  /** Every transition under the box, the box's own too. */
  const running = () => box.getAnimations({ subtree: true }) as CSSTransition[];
  const on = (element: Element, property: string) => running().find((animation) => (animation.effect as KeyframeEffect).target === element && animation.transitionProperty === property);
  const finish = async () => {
    for (const animation of running()) animation.finish();
    await frame();
  };
  const scaleAcross = () => new DOMMatrix(getComputedStyle(part("across")).transform).a;
  return { screen, box, part, press, running, on, finish, scaleAcross };
}

it("is still as it mounts, ticked, mixed or not", async () => {
  for (const initial of [true, "mixed", false] as const) {
    const { running, screen } = draw(initial);
    await frame();
    expect(running()).toEqual([]);
    screen.unmount();
  }
});

it("centres the goo on the box, however the browser draws its border", async () => {
  const { box, part, press } = draw();
  await press();
  const middle = (element: Element) => {
    const { x, y, width, height } = element.getBoundingClientRect();
    return [x + width / 2, y + height / 2];
  };
  // The box is pressed by a script here, so it isn't scaled.
  const [x, y] = middle(box);
  const [goox, gooy] = middle(part("goo"));
  expect(goox).toBeCloseTo(x!, 1);
  expect(gooy).toBeCloseTo(y!, 1);
});

it("spreads the drop to the walls as it ticks, then hands over to the box's own background", async () => {
  const { box, part, press, on, finish, scaleAcross } = draw();
  await press();
  expect(on(part("across"), "transform")?.effect?.getTiming().duration).toBe(DURATION.check);
  expect(on(part("mark"), "clip-path")?.effect?.getTiming().duration).toBe(DURATION.toast);
  expect(getComputedStyle(part("goo")).visibility).toBe("visible");
  await finish();
  expect(scaleAcross()).toBe(1);
  expect(getComputedStyle(part("goo")).opacity).toBe("0");
  expect(clear(getComputedStyle(box).backgroundColor)).toBe(false);
});

it("lets go of the walls as it unticks, and the goo goes once it has", async () => {
  const { box, part, press, on, finish, scaleAcross } = draw(true);
  await press();
  expect(on(part("across"), "transform")?.effect?.getTiming().duration).toBe(DURATION.uncheck);
  expect(clear(getComputedStyle(box).backgroundColor)).toBe(true);
  expect(getComputedStyle(part("goo")).visibility).toBe("visible");
  expect(getComputedStyle(part("goo")).opacity).toBe("1");
  await finish();
  expect(scaleAcross()).toBe(0);
  expect(getComputedStyle(part("goo")).visibility).toBe("hidden");
});

it("turns round from where it is when pressed again mid-way", async () => {
  const { part, press, on, scaleAcross, box } = draw();
  await press();
  const spreading = on(part("across"), "transform")!;
  spreading.pause();
  spreading.currentTime = 60;
  const reached = scaleAcross();
  expect(reached).toBeGreaterThan(0.2);
  expect(reached).toBeLessThan(1);
  await press();
  const back = on(part("across"), "transform")!;
  back.pause();
  back.currentTime = 0;
  expect(scaleAcross()).toBeCloseTo(reached, 1);
  expect(box.getAttribute("aria-checked")).toBe("false");
});

it("keeps waiting for the drop when pressed again before it has settled", async () => {
  const { box, part, press, on } = draw();
  await press();
  on(part("across"), "transform")!.pause();
  // Paused too, so a slow machine can't run out its delay first. A rule that drops it still cancels it.
  on(box, "background-color")!.pause();
  box.focus();
  // Space held down, so the box is :active, which a scripted click never is.
  await act(async () => userEvent.keyboard("{ >}"));
  await frame();
  expect(box.matches(":active")).toBe(true);
  expect(on(box, "background-color")).toBeDefined();
  expect(clear(getComputedStyle(box).backgroundColor)).toBe(true);
  await act(async () => userEvent.keyboard("{/ }"));
});

it("turns the tick into the dash in place", async () => {
  const { screen, part, on } = draw(true);
  await act(async () => screen.getByRole("button", { name: "Some" }).click());
  await frame();
  expect(on(part("mark").querySelector("path")!, "d")?.effect?.getTiming().duration).toBe(DURATION.check);
});

it("only fades under reduced motion: nothing grows, nothing is wiped, no goo", async () => {
  await motion("reduce");
  const { part, press, running } = draw();
  await press();
  expect(getComputedStyle(part("goo")).display).toBe("none");
  expect(running().map((animation) => animation.transitionProperty).filter((property) => !property.includes("color") && property !== "opacity")).toEqual([]);
  expect(running().length).toBeGreaterThan(0);
});

it("moves nothing under forced colours", async () => {
  await media("forced-colors", "active");
  const { part, press, running, box } = draw();
  await press();
  expect(running()).toEqual([]);
  expect(getComputedStyle(part("goo")).display).toBe("none");
  expect(getComputedStyle(box).scale).toBe("none");
});
