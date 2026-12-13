// Switch's motion as Chromium draws it: still as it mounts, the thumb crossing on its spring with
// a drop drawn after it, a press in the middle turning it round from where it is, the squash of a
// held press, and nothing moving under reduced motion or forced colours. jsdom runs no transitions.

import { afterEach, expect, it } from "vitest";
import { cdp, userEvent } from "vitest/browser";
import { act, useState } from "react";
import { cleanup, renderInSurface } from "../surface/render.fixture.js";
import { DURATION } from "../tokens.js";
import { Switch } from "./switch.js";

const media = (name: string, value: string) => cdp().send("Emulation.setEmulatedMedia", { features: [{ name, value }] });
const motion = (value: "reduce" | "no-preference") => media("prefers-reduced-motion", value);

afterEach(async () => {
  cleanup();
  await motion("no-preference");
});

const frame = () => new Promise(requestAnimationFrame);

function Kept({ initial, disabled }: { initial: boolean; disabled?: boolean }) {
  const [checked, setChecked] = useState(initial);
  return <Switch label="open" checked={checked} disabled={disabled} onCheckedChange={setChecked} />;
}

function draw(initial = false, disabled = false) {
  const screen = renderInSurface(<Kept initial={initial} disabled={disabled} />);
  const control = screen.getByRole("switch", { name: "open" });
  const part = (name: "thumb" | "goo" | "drop" | "tail") => control.querySelector<SVGElement>(`[data-switch-${name}]`)!;
  const press = async () => {
    await act(async () => control.click());
    await frame();
  };
  /** Every transition under the switch, the track's own too. */
  const running = () => control.getAnimations({ subtree: true }) as CSSTransition[];
  const on = (element: Element, property: string) => running().find((animation) => (animation.effect as KeyframeEffect).target === element && animation.transitionProperty === property);
  const seek = (time: number) => {
    for (const animation of running()) {
      animation.pause();
      animation.currentTime = time;
    }
  };
  const finish = async () => {
    for (const animation of running()) animation.finish();
    await frame();
  };
  /** How far along the track a part is, in px. */
  const at = (name: "thumb" | "drop" | "tail") => parseFloat(getComputedStyle(part(name)).translate) || 0;
  return { screen, control, part, press, running, on, seek, finish, at };
}

/** `inner` lies within `outer`, to a tenth of a pixel. */
function within(inner: Element, outer: Element) {
  const a = inner.getBoundingClientRect();
  const b = outer.getBoundingClientRect();
  expect(a.left).toBeGreaterThanOrEqual(b.left - 0.1);
  expect(a.right).toBeLessThanOrEqual(b.right + 0.1);
  expect(a.top).toBeGreaterThanOrEqual(b.top - 0.1);
  expect(a.bottom).toBeLessThanOrEqual(b.bottom + 0.1);
}

it("is still as it mounts, on or off, its liquid within the thumb", async () => {
  for (const initial of [true, false]) {
    const { running, part, screen } = draw(initial);
    await frame();
    expect(running()).toEqual([]);
    within(part("drop"), part("thumb"));
    within(part("tail"), part("thumb"));
    screen.unmount();
  }
});

it("crosses on its spring, the late drop left behind and then drawn in", async () => {
  const { part, press, on, seek, finish, at } = draw();
  await press();
  for (const name of ["thumb", "drop", "tail"] as const) expect(on(part(name), "translate")?.effect?.getTiming().duration).toBe(DURATION.flip);
  seek(100);
  expect(at("drop")).toBeCloseTo(at("thumb"), 1);
  // Far enough behind the thumb to show, joined to it by a neck.
  expect(at("thumb") - at("tail")).toBeGreaterThan(5);
  expect(at("thumb") - at("tail")).toBeLessThan(10);
  await finish();
  expect([at("thumb"), at("drop"), at("tail")]).toEqual([14, 14, 14]);
  within(part("tail"), part("thumb"));
});

it("turns round from where it is when pressed again mid-way", async () => {
  const { control, part, press, on, at } = draw();
  await press();
  const crossing = on(part("thumb"), "translate")!;
  crossing.pause();
  crossing.currentTime = 40;
  const reached = at("thumb");
  expect(reached).toBeGreaterThan(3);
  expect(reached).toBeLessThan(13);
  await press();
  const back = on(part("thumb"), "translate")!;
  back.pause();
  back.currentTime = 0;
  expect(at("thumb")).toBeCloseTo(reached, 1);
  expect(control.getAttribute("aria-checked")).toBe("false");
});

it("squashes while held, and not while disabled", async () => {
  for (const disabled of [false, true]) {
    const { control, part, finish, screen } = draw(false, disabled);
    control.focus();
    // Space held down, so the switch is :active, which a scripted click never is.
    await act(async () => userEvent.keyboard("{ >}"));
    await frame();
    await finish();
    for (const name of ["thumb", "drop"] as const) expect(getComputedStyle(part(name)).scale).toBe(disabled ? "none" : "1.1 0.94");
    await act(async () => userEvent.keyboard("{/ }"));
    screen.unmount();
  }
});

it("is simply there under reduced motion: nothing travels, no liquid", async () => {
  await motion("reduce");
  const { part, press, running, at } = draw();
  await press();
  expect(running()).toEqual([]);
  expect(at("thumb")).toBe(14);
  expect(getComputedStyle(part("goo")).display).toBe("none");
});

it("moves nothing under forced colours", async () => {
  await media("forced-colors", "active");
  const { part, press, running, at, control } = draw();
  control.focus();
  await press();
  await act(async () => userEvent.keyboard("{ >}"));
  await frame();
  expect(running()).toEqual([]);
  expect(getComputedStyle(part("goo")).display).toBe("none");
  expect(getComputedStyle(part("thumb")).scale).toBe("none");
  expect(at("thumb")).toBe(14);
  await act(async () => userEvent.keyboard("{/ }"));
});
