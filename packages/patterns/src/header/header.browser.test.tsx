// The select tools' motion as Chromium draws it: no box at rest, the armed box appearing on the
// tool pressed, then, armed, travelling ring and all to the other tool under both glyphs, and
// each tool drawing its own again; and nothing travelling under reduced motion. jsdom lays
// nothing out and runs no transitions.

import { afterEach, expect, it } from "vitest";
import { cdp } from "vitest/browser";
import { act, useState } from "react";
import { cleanup, renderInSurface } from "../testing.fixture.js";
import { HEADER_PAGE, WORDS } from "../samples.js";
import type { SelectMode } from "../view.js";
import { PanelHeader } from "./header.js";

const motion = (value: "reduce" | "no-preference") => cdp().send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value }] });

afterEach(async () => {
  cleanup();
  await motion("no-preference");
});

const frame = () => new Promise(requestAnimationFrame);
const nothing = () => {};

function Tools() {
  const [mode, setMode] = useState<SelectMode>("one");
  const [armed, setArmed] = useState(false);
  const onTool = (next: SelectMode) => {
    setArmed(!(armed && next === mode));
    setMode(next);
  };
  return <PanelHeader view={HEADER_PAGE} mode={mode} armed={armed} marksHidden={false} dock={null} words={WORDS.header} onTool={onTool} onMarks={nothing} onDock={nothing} onBack={nothing} onHide={nothing} />;
}

function draw() {
  const screen = renderInSurface(<Tools />);
  const group = screen.getByRole("radiogroup", { name: WORDS.header.select });
  const tool = (mode: SelectMode) => screen.getByRole("radio", { name: WORDS.header.tools[mode].label });
  const choose = async (mode: SelectMode) => {
    await act(async () => tool(mode).click());
    await frame();
  };
  const fill = () => group.querySelector<HTMLElement>("[data-chip-fill]");
  const running = () => group.getAnimations({ subtree: true }) as CSSTransition[];
  const ring = (mode: SelectMode) => getComputedStyle(tool(mode), "::after").borderTopColor;
  /** Every transition run to its end: the tool's fill fades in as Button's does. */
  const settle = async () => {
    for (const animation of running()) animation.finish();
    await frame();
  };
  return { group, tool, choose, fill, running, ring, settle };
}

const CLEAR = "rgba(0, 0, 0, 0)";

it("draws no box at rest, and the armed box on the tool pressed, without travelling", async () => {
  const { tool, choose, fill, group, ring, settle } = draw();
  expect([getComputedStyle(tool("one")).backgroundColor, ring("one")]).toEqual([CLEAR, CLEAR]);
  await choose("many");
  expect(fill()).toBeNull();
  expect(group.hasAttribute("data-filling")).toBe(false);
  await settle();
  expect(getComputedStyle(tool("many")).backgroundColor).not.toBe(CLEAR);
  expect(ring("many")).not.toBe(CLEAR);
  expect([getComputedStyle(tool("one")).backgroundColor, ring("one")]).toEqual([CLEAR, CLEAR]);
});

it("carries the armed box and its ring to the other tool, under the glyphs, and hands it back", async () => {
  const { tool, choose, fill, running, ring, settle } = draw();
  await choose("one");
  await settle();
  const from = tool("one").getBoundingClientRect();
  const armedBackground = getComputedStyle(tool("one")).backgroundColor;
  await choose("many");
  const to = tool("many").getBoundingClientRect();
  const box = fill()!;
  expect(getComputedStyle(box).zIndex).toBe("-1");
  expect(getComputedStyle(box).backgroundColor).toBe(armedBackground);
  expect(getComputedStyle(tool("many")).backgroundColor).toBe(CLEAR);
  expect(ring("many")).toBe(CLEAR);
  for (const animation of running()) {
    animation.pause();
    animation.currentTime = 90;
  }
  // Stretched across the two: the front has arrived further than the back.
  expect(box.getBoundingClientRect().width).toBeGreaterThan(from.width + 4);
  expect(box.getBoundingClientRect().right).toBeGreaterThan(from.right + (to.right - from.right) / 2);
  for (const animation of running()) animation.finish();
  await frame();
  await frame();
  expect(fill()).toBeNull();
  expect(getComputedStyle(tool("many")).backgroundColor).toBe(armedBackground);
  expect(ring("many")).not.toBe(CLEAR);
});

it("travels nowhere under reduced motion", async () => {
  await motion("reduce");
  const { group, choose, fill, ring } = draw();
  await choose("one");
  await choose("many");
  expect(fill()).toBeNull();
  expect(group.hasAttribute("data-filling")).toBe(false);
  expect(ring("many")).not.toBe(CLEAR);
});
