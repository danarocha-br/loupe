// A pinned component's props changed through React's real renderer (tweaks/renderer.ts,
// tweaks/overrides.ts; the workbench-props spec, decision 6), in Chromium, on a real Button in the
// surface: a size kept on one instance lays it out anew, its sibling as written; its parent's own
// draws keep it; let go, it is as written again. Two kept at once, as tweaks that outlast the pin
// keep them, each draws its own, and letting one go leaves the other. The Part panel's fields, copies and tags over it
// are `props-change.test.tsx`'s: the browser runner serves `src` without the `packages/ui` an
// example's components are named by, so the view finds no component there to change. The hook
// goes in before React DOM loads: `renderer.js` is this file's first import, as it is each
// workbench's `main.tsx`'s.

import "./tweaks/renderer.js";
import { act } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { Button } from "../../../src/index.js";
import { cleanup, renderInSurface } from "../../../src/surface/render.fixture.js";
import { instanceOf } from "./parts.js";
import { keepProps, keptInstances, letGo } from "./tweaks/overrides.js";
import { rendererProblem } from "./tweaks/renderer.js";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

afterEach(() => {
  for (const instance of keptInstances()) act(() => letGo(instance));
  cleanup();
});

/** Two soft Buttons, md as their variant draws them; `words` the second's. */
const Pair = ({ words = "Keep" }: { words?: string }) => (
  <>
    <Button variant="soft">Widen</Button>
    <Button variant="soft">{words}</Button>
  </>
);

describe("a component's props, through React's renderer", () => {
  it("reaches the renderer, with overrideProps", () => {
    expect(rendererProblem()).toBeUndefined();
  });

  it("lays out the one instance changed anew, keeps it across its parent's draws, and lets it go", async () => {
    const screen = renderInSurface(<Pair />);
    const buttons = () => screen.getAllByRole("button") as HTMLButtonElement[];
    const heights = () => buttons().map((button) => button.offsetHeight);
    expect(heights()).toEqual([28, 28]);

    const first = instanceOf(buttons()[0] as Element, "Button");
    expect(first).toBeDefined();
    act(() => keepProps(first as NonNullable<typeof first>, new Map([["size", "lg"], ["children", "Widened"]])));
    expect(heights()).toEqual([36, 28]);
    expect(buttons().map((button) => button.textContent)).toEqual(["Widened", "Keep"]);

    // Its parent draws again, writing its props as they were: the change goes back in.
    screen.rerender(<Pair words="Kept" />);
    await act(async () => {});
    expect(heights()).toEqual([36, 28]);
    expect(buttons().map((button) => button.textContent)).toEqual(["Widened", "Kept"]);

    act(() => letGo(first as NonNullable<typeof first>));
    expect(heights()).toEqual([28, 28]);
    expect(buttons().map((button) => button.textContent)).toEqual(["Widen", "Kept"]);
  });

  it("keeps two instances at once, each its own, and lets one go without the other", async () => {
    const screen = renderInSurface(<Pair />);
    const buttons = () => screen.getAllByRole("button") as HTMLButtonElement[];
    const [first, second] = buttons().map((button) => instanceOf(button, "Button")) as [NonNullable<ReturnType<typeof instanceOf>>, NonNullable<ReturnType<typeof instanceOf>>];
    act(() => keepProps(first, new Map([["size", "lg"]])));
    act(() => keepProps(second, new Map([["size", "sm"], ["children", "Small"]])));
    const sizes = () => buttons().map((button) => [button.textContent, button.offsetHeight]);
    const both = sizes();
    expect(both[0]).toEqual(["Widen", 36]);
    expect(both[1]?.[0]).toBe("Small");
    expect(both[1]?.[1]).toBeLessThan(28);
    screen.rerender(<Pair words="Kept" />);
    await act(async () => {});
    expect(sizes()).toEqual(both);
    act(() => letGo(first));
    expect(sizes()).toEqual([["Widen", 28], both[1]]);
    expect(keptInstances()).toEqual([second]);
  });
});
