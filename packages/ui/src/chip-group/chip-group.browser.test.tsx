// ChipGroup's motion as Chromium draws it: the chosen fill travelling from one chip to the next,
// its leading edge ahead, then the chip taking its own fill back; turning round mid-way; and
// nothing travelling onto another line, on a bare group, under reduced motion or forced colours.
// jsdom lays nothing out and runs no transitions.

import { afterEach, expect, it } from "vitest";
import { cdp } from "vitest/browser";
import { act, useState } from "react";
import { cleanup, renderInSurface } from "../surface/render.fixture.js";
import { DURATION } from "../tokens.js";
import { Chip, ChipGroup } from "./chip-group.js";

const media = (name: string, value: string) => cdp().send("Emulation.setEmulatedMedia", { features: [{ name, value }] });
const motion = (value: "reduce" | "no-preference") => media("prefers-reduced-motion", value);

afterEach(async () => {
  cleanup();
  await motion("no-preference");
});

const frame = () => new Promise(requestAnimationFrame);

const SIZES = ["small", "medium", "large"];

function Kept({ initial, variant, travel }: { initial: string | null; variant?: "bare"; travel?: boolean }) {
  const [value, setValue] = useState(initial);
  return (
    <ChipGroup label="size" value={value} onChoose={setValue} variant={variant} travel={travel}>
      {SIZES.map((size) => (
        <Chip key={size} value={size}>
          {size}
        </Chip>
      ))}
    </ChipGroup>
  );
}

function draw(initial: string | null = "small", variant?: "bare", travel?: boolean) {
  const screen = renderInSurface(<Kept initial={initial} variant={variant} travel={travel} />);
  const group = screen.getByRole("radiogroup", { name: "size" });
  const chip = (name: string) => screen.getByRole("radio", { name });
  const choose = async (name: string) => {
    await act(async () => chip(name).click());
    await frame();
  };
  const fill = () => group.querySelector<HTMLElement>("[data-chip-fill]");
  const running = () => group.getAnimations({ subtree: true }) as CSSTransition[];
  const seek = (time: number) => {
    for (const animation of running()) {
      animation.pause();
      animation.currentTime = time;
    }
  };
  const finish = async () => {
    for (const animation of running()) animation.finish();
    await frame();
    await frame();
  };
  const edges = (element: Element) => {
    const { left, right, top, height } = element.getBoundingClientRect();
    return { left, right, top, height };
  };
  const background = (name: string) => getComputedStyle(chip(name)).backgroundColor;
  return { screen, group, chip, choose, fill, running, seek, finish, edges, background };
}

it("is still as it mounts", async () => {
  const { fill, running } = draw();
  await frame();
  expect(fill()).toBeNull();
  expect(running()).toEqual([]);
});

it("carries the fill to the chip chosen, the leading edge ahead, and hands it back", async () => {
  const { chip, choose, fill, running, seek, finish, edges, background } = draw();
  const chosen = background("small");
  const start = edges(chip("small"));
  await choose("large");
  const end = edges(chip("large"));
  const travelling = fill()!;
  expect(background("large")).toBe("rgba(0, 0, 0, 0)");
  expect(travelling.getAttribute("aria-hidden")).toBe("true");
  const right = running().find((animation) => animation.transitionProperty === "right")!;
  expect(right.effect?.getTiming().duration).toBe(DURATION.flip);
  seek(0);
  expect(edges(travelling).left).toBeCloseTo(start.left, 0);
  expect(edges(travelling).right).toBeCloseTo(start.right, 0);
  seek(100);
  const { left, right: front } = edges(travelling);
  const ahead = (front - start.right) / (end.right - start.right);
  const behind = (left - start.left) / (end.left - start.left);
  expect(ahead).toBeGreaterThan(behind + 0.2);
  await finish();
  expect(fill()).toBeNull();
  expect(background("large")).toBe(chosen);
  // Back at once, not faded in: nothing is left running.
  expect(running().filter((animation) => animation.transitionProperty === "background-color")).toEqual([]);
});

it("leads with the other edge on the way back", async () => {
  const { chip, choose, fill, seek, edges } = draw("large");
  const start = edges(chip("large"));
  await choose("small");
  const end = edges(chip("small"));
  seek(100);
  const { left, right } = edges(fill()!);
  expect((left - start.left) / (end.left - start.left)).toBeGreaterThan((right - start.right) / (end.right - start.right) + 0.2);
});

it("turns round from where it is when another is chosen mid-way", async () => {
  const { choose, fill, seek, edges, group } = draw();
  await choose("large");
  seek(60);
  const reached = edges(fill()!);
  await choose("small");
  seek(0);
  expect(group.querySelectorAll("[data-chip-fill]")).toHaveLength(1);
  expect(edges(fill()!).left).toBeCloseTo(reached.left, 0);
  expect(edges(fill()!).right).toBeCloseTo(reached.right, 0);
});

it("carries a bare group's fill under its chips, unpainted, where the caller asks", async () => {
  const { choose, fill, seek, edges, chip } = draw("small", "bare", true);
  await choose("large");
  const box = fill()!;
  expect(getComputedStyle(box).zIndex).toBe("-1");
  expect(getComputedStyle(box).backgroundColor).toBe("rgba(0, 0, 0, 0)");
  seek(DURATION.flip);
  expect(edges(box).left).toBeCloseTo(edges(chip("large")).left, 0);
});

it("travels nowhere onto another line, from nothing chosen, or on a bare group", async () => {
  const wrapped = draw();
  wrapped.group.style.width = `${wrapped.chip("small").offsetWidth + 2}px`;
  await wrapped.choose("medium");
  expect(wrapped.fill()).toBeNull();
  expect(wrapped.group.hasAttribute("data-filling")).toBe(false);
  wrapped.screen.unmount();

  const unset = draw(null);
  await unset.choose("medium");
  expect(unset.fill()).toBeNull();
  unset.screen.unmount();

  const bare = draw("small", "bare");
  await bare.choose("large");
  expect(bare.fill()).toBeNull();
});

it("travels nowhere under reduced motion, where the colour still fades", async () => {
  await motion("reduce");
  const { chip, fill, group } = draw();
  await act(async () => chip("large").click());
  expect(chip("large").getAnimations().map((animation) => (animation as CSSTransition).transitionProperty)).toContain("background-color");
  expect(fill()).toBeNull();
  expect(group.hasAttribute("data-filling")).toBe(false);
});

it("lands on the chip inside a scaled ancestor", async () => {
  const { group, chip, choose, fill, seek, edges } = draw();
  group.style.cssText = "transform: scale(1.5); transform-origin: top left";
  await choose("large");
  seek(DURATION.flip);
  expect(edges(fill()!).left).toBeCloseTo(edges(chip("large")).left, 0);
  expect(edges(fill()!).right).toBeCloseTo(edges(chip("large")).right, 0);
});

it("travels nowhere under forced colours", async () => {
  await media("forced-colors", "active");
  const { choose, fill, group } = draw();
  await choose("large");
  expect(fill()).toBeNull();
  expect(group.hasAttribute("data-filling")).toBe(false);
});
