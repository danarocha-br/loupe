// @vitest-environment jsdom
// React's renderer as Tweak mode reaches it (renderer.ts, overrides.ts; the workbench-props spec,
// decision 6): this fails loudly where React stops handing DevTools `overrideProps`, or stops
// drawing again the one instance it is called on. The hook goes in before React DOM loads, so
// `renderer.js` is this file's first import, as it is each workbench's `main.tsx`'s.

import { installRendererHook, rendererOf, rendererProblem } from "./renderer.js";
import { act, version } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";
import { instanceOf, instanceProps } from "../parts.js";
import { keepProps, keptInstances, letGo, UNSET } from "./overrides.js";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

/** How many times each Chip drew, by its words as written. */
const draws = new Map<string, number>();

function Chip({ words, tone = "plain", children }: { words: string; tone?: string; children?: string }) {
  draws.set(words, (draws.get(words) ?? 0) + 1);
  return (
    <span data-tone={tone} data-words={words}>
      {children ?? words}
    </span>
  );
}

function Row({ n }: { n: number }) {
  return (
    <div data-n={n}>
      <Chip words="one">One</Chip>
      <Chip words="two" tone="loud" />
    </div>
  );
}

let root: Root | undefined;
let container: HTMLElement | undefined;

afterEach(() => {
  for (const instance of keptInstances()) act(() => letGo(instance));
  act(() => root?.unmount());
  container?.remove();
  root = undefined;
  container = undefined;
  draws.clear();
});

function draw(n = 1) {
  container ??= document.body.appendChild(document.createElement("div"));
  root ??= createRoot(container);
  act(() => root?.render(<Row n={n} />));
}

const chip = (words: string) => container?.querySelector(`[data-words="${words}"]`) as HTMLElement;

describe("React's renderer, as DevTools reaches it", () => {
  it("is injected through the hook, with overrideProps: React's own version", () => {
    draw();
    expect(rendererProblem()).toBeUndefined();
    const renderer = rendererOf();
    expect(renderer?.rendererPackageName).toBe("react-dom");
    expect(renderer?.version).toBe(version);
    expect(typeof renderer?.overrideProps).toBe("function");
  });

  it("draws again the one instance a prop is set on, and puts it back as it is let go", () => {
    draw();
    const one = instanceOf(chip("one"), "Chip");
    expect(one).toBeDefined();
    const before = { one: draws.get("one"), two: draws.get("two") };
    act(() => keepProps(one!, new Map([["tone", "loud"], ["children", "Uno"]])));
    expect(chip("one").dataset.tone).toBe("loud");
    expect(chip("one").textContent).toBe("Uno");
    expect(draws.get("one")).toBeGreaterThan(before.one ?? 0);
    expect(draws.get("two")).toBe(before.two);
    expect(instanceProps(one!)).toMatchObject({ tone: "loud", children: "Uno" });
    act(() => letGo(one!));
    expect(chip("one").dataset.tone).toBe("plain");
    expect(chip("one").textContent).toBe("One");
    expect(instanceProps(one!)).not.toHaveProperty("tone");
  });

  it("takes a prop away with UNSET, and gives it back as written", () => {
    draw();
    const two = instanceOf(chip("two"), "Chip");
    act(() => keepProps(two!, new Map([["tone", UNSET]])));
    expect(chip("two").dataset.tone).toBe("plain");
    act(() => letGo(two!));
    expect(chip("two").dataset.tone).toBe("loud");
  });

  it("sets a prop again where its parent draws the instance with what it wrote", async () => {
    draw(1);
    const one = instanceOf(chip("one"), "Chip");
    act(() => keepProps(one!, new Map([["tone", "loud"]])));
    await act(async () => {
      root?.render(<Row n={2} />);
      await Promise.resolve();
    });
    expect(container?.querySelector("[data-n]")?.getAttribute("data-n")).toBe("2");
    expect(chip("one").dataset.tone).toBe("loud");
    expect(instanceOf(chip("one"), "Chip")).toBe(one);
  });

  it("wraps a hook already there once, keeps a renderer it already holds, and gives what it keeps to a second call", () => {
    const inject = (internals: object) => (internals ? 7 : 0);
    const held = { rendererPackageName: "react-dom", version: "19", overrideProps() {} };
    const host = { __REACT_DEVTOOLS_GLOBAL_HOOK__: { supportsFiber: true, inject, renderers: new Map([[1, held]]) } };
    const first = installRendererHook(host);
    expect(first.renderer).toBe(held);
    const wrapped = host.__REACT_DEVTOOLS_GLOBAL_HOOK__.inject;
    // A hot update of the module calls it again: the same hook, the same renderer.
    expect(installRendererHook(host)).toBe(first);
    expect(host.__REACT_DEVTOOLS_GLOBAL_HOOK__.inject).toBe(wrapped);
    expect(wrapped({})).toBe(7);
  });
});
