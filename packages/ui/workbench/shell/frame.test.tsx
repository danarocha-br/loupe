// @vitest-environment jsdom
// A frame's width (frame.tsx): its own in px, else the workbench's (`frameWidth`), else none, so it
// fills its column; `"fluid"` fills it whatever the workbench's.

import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";
import { Frame, FrameWidth, type FrameWidthValue } from "./frame.js";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | undefined;
afterEach(() => {
  act(() => root?.unmount());
  document.body.replaceChildren();
});

/** The frame's inline width and max-width, drawn under a workbench's default width, or none. */
function draw(width: FrameWidthValue | undefined, fallback?: number): { width: string; maxWidth: string } {
  act(() => root?.unmount());
  const container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  act(() =>
    root?.render(
      <FrameWidth value={fallback}>
        <Frame title="A state" width={width}>
          <p>drawn</p>
        </Frame>
      </FrameWidth>,
    ),
  );
  const section = container.querySelector<HTMLElement>("section.wb-row");
  if (!section) throw new Error("no frame drawn");
  return { width: section.style.width, maxWidth: section.style.maxWidth };
}

describe("a frame's width", () => {
  it("fills its column when neither it nor the workbench names one", () => {
    expect(draw(undefined)).toEqual({ width: "", maxWidth: "" });
  });

  it("takes the workbench's default, in px, never wider than its column", () => {
    expect(draw(undefined, 344)).toEqual({ width: "344px", maxWidth: "100%" });
  });

  it("takes its own over the workbench's", () => {
    expect(draw(288, 344)).toEqual({ width: "288px", maxWidth: "100%" });
    expect(draw(288)).toEqual({ width: "288px", maxWidth: "100%" });
  });

  it("fills its column when fluid, whatever the workbench's", () => {
    expect(draw("fluid", 344)).toEqual({ width: "", maxWidth: "" });
  });
});
