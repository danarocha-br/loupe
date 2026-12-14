// @vitest-environment jsdom
// The "Last: …" line says what a callback would have done on the stage in use, and on no other.

import { cleanup, renderInSurface } from "@loupe/ui/testing";
import { fireEvent } from "@testing-library/dom";
import { act } from "react";
import { afterEach, expect, it, vi } from "vitest";
import { Said, say } from "./said.js";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const stage = (what: string) =>
  renderInSurface(
    <>
      <button type="button" onClick={() => say(what)}>
        {what}
      </button>
      <Said />
    </>,
  );

it("says it on the stage that was pressed, then stops", () => {
  vi.useFakeTimers();
  const copy = stage("copy");
  const close = stage("close");

  act(() => void fireEvent.click(copy.getByRole("button")));
  expect(copy.getByText("Last: copy")).toBeTruthy();
  expect(close.queryByText(/Last:/)).toBeNull();

  act(() => void fireEvent.click(close.getByRole("button")));
  expect(close.getByText("Last: close")).toBeTruthy();
  expect(copy.queryByText(/Last:/)).toBeNull();

  act(() => vi.runAllTimers());
  expect(close.queryByText(/Last:/)).toBeNull();
});
