// Collapsible's motion as Chromium draws it: what a panel shows fades in as it opens, its room
// taken at once, and closing is instant, pressed mid-fade too. jsdom runs no transitions.

import { afterEach, expect, it } from "vitest";
import { act } from "react";
import { cleanup, renderInSurface } from "../surface/render.fixture.js";
import { ChevronIcon } from "../icon/icon.js";
import { DURATION } from "../tokens.js";
import { Collapsible, CollapsiblePanel, CollapsibleTrigger } from "./collapsible.js";

afterEach(cleanup);

const frame = () => new Promise(requestAnimationFrame);

function draw(defaultOpen = false) {
  const screen = renderInSurface(
    <Collapsible defaultOpen={defaultOpen}>
      <CollapsibleTrigger>Order details</CollapsibleTrigger>
      <CollapsiblePanel>
        <div style={{ height: 80 }}>Linen shirt</div>
      </CollapsiblePanel>
    </Collapsible>,
  );
  const trigger = screen.getByRole("button", { name: "Order details" });
  const panel = screen.shadow.querySelector<HTMLElement>("[data-collapsible-panel]")!;
  const press = () => act(() => trigger.click());
  const opacity = () => Number(getComputedStyle(panel).opacity);
  /** The fade, once it runs: UI SDK lets go of the first frame's style a frame or two after the press. */
  const fade = async () => {
    for (let i = 0; i < 30; i++) {
      const running = panel.getAnimations().find((animation) => (animation as CSSTransition).transitionProperty === "opacity");
      if (running && !panel.hasAttribute("data-starting-style")) return running;
      await frame();
    }
    throw new Error("The panel never faded in.");
  };
  return { panel, press, opacity, fade };
}

it("fades in what it shows as it opens, at its full height from the first frame", async () => {
  const { panel, press, opacity, fade } = draw();
  press();
  expect(opacity()).toBe(0);
  expect(panel.offsetHeight).toBe(80);
  const running = await fade();
  expect(running.effect?.getTiming().duration).toBe(DURATION.fold);
  await running.finished;
  expect(opacity()).toBe(1);
});

it("closes at once, settled or mid-fade", async () => {
  const { panel, press, fade } = draw();
  press();
  const running = await fade();
  // Held part-way, so the press lands mid-fade however slow the machine is.
  running.pause();
  running.currentTime = 80;
  press();
  await frame();
  await frame();
  expect(panel.getAttribute("hidden")).toBe("until-found");

  press();
  await (await fade()).finished;
  press();
  await frame();
  await frame();
  expect(panel.getAttribute("hidden")).toBe("until-found");
});

it("closes at once while one inside it is still opening", async () => {
  const screen = renderInSurface(
    <Collapsible defaultOpen>
      <CollapsibleTrigger>Inspect only</CollapsibleTrigger>
      <CollapsiblePanel>
        <Collapsible>
          <CollapsibleTrigger>
            <ChevronIcon direction="right" />1 set by the library
          </CollapsibleTrigger>
          <CollapsiblePanel>aria-expanded</CollapsiblePanel>
        </Collapsible>
      </CollapsiblePanel>
    </Collapsible>,
  );
  const [outer, inner] = screen.shadow.querySelectorAll<HTMLElement>("[data-collapsible-panel]");
  const press = (name: string) => act(() => screen.getByRole("button", { name }).click());
  press("1 set by the library");
  for (let i = 0; i < 30 && inner!.hasAttribute("data-starting-style"); i++) await frame();
  const running = outer!.getAnimations({ subtree: true });
  expect(running).toHaveLength(2);
  // The inner panel's fade and its chevron's turn, held part-way however slow the machine is.
  for (const animation of running) animation.pause();
  press("Inspect only");
  await frame();
  await frame();
  expect(outer!.getAttribute("hidden")).toBe("until-found");
});

it("doesn't fade a panel that starts open", async () => {
  const { panel, opacity } = draw(true);
  expect(opacity()).toBe(1);
  await frame();
  expect(opacity()).toBe(1);
  expect(panel.getAnimations()).toEqual([]);
});
