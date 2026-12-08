// @vitest-environment jsdom
// RovingGroup, by role, inside a real shadow root (ADR 0003): one Tab stop, all four
// arrows in the order the buttons are drawn, Home and End, nothing past an end or with a
// modifier, and focus kept on a button the caller draws in a new place.

import { userEvent } from "@testing-library/user-event";
import { act } from "react";
import { afterEach, describe, expect, it, onTestFinished, vi } from "vitest";
import { axeViolations, cleanup, renderInSurface } from "../surface/render.fixture.js";
import { RovingButton, RovingGroup } from "./roving-group.js";

afterEach(cleanup);

const SEATS = ["a1", "a2", "b1", "b2"];

/** Four buttons, drawn in `order`, a level inside the group as a caller may place them. */
function Seats({ order = SEATS, onPress = () => {} }: { order?: readonly string[]; onPress?(seat: string): void }) {
  return (
    <RovingGroup label="Seats" data-seats="">
      <div>
        {order.map((seat) => (
          <RovingButton key={seat} value={seat} onClick={() => onPress(seat)}>
            Seat {seat}
          </RovingButton>
        ))}
      </div>
    </RovingGroup>
  );
}

const setup = () => userEvent.setup({ document });
/** Each key pressed from here on, with whether a handler prevented it (the browser's default), read once every handler has run. */
function keysPressed() {
  const pressed: [string, boolean][] = [];
  const record = (event: KeyboardEvent) => {
    if (!["Alt", "Control", "Meta", "Shift"].includes(event.key)) pressed.push([event.key, event.defaultPrevented]);
  };
  document.addEventListener("keydown", record);
  onTestFinished(() => document.removeEventListener("keydown", record));
  return pressed;
}

type Screen = ReturnType<typeof renderInSurface>;
const seat = (screen: Screen, name: string) => screen.getByRole("button", { name: `Seat ${name}` });
const stops = (screen: Screen) =>
  screen
    .getAllByRole("button")
    .filter((button) => button.tabIndex === 0)
    .map((button) => button.textContent);

describe("RovingGroup", () => {
  it("is a named toolbar of buttons, passing the caller's attributes through", () => {
    const screen = renderInSurface(<Seats />);
    const toolbar = screen.getByRole("toolbar", { name: "Seats" });
    expect(toolbar.hasAttribute("data-seats")).toBe(true);
    expect([toolbar.getAttribute("data-slot"), screen.getAllByRole("button")[0]?.getAttribute("data-slot")]).toEqual(["roving-group", "roving-group-button"]);
    // A button's `value` is the group's, not the element's.
    expect(screen.getAllByRole("button").some((button) => button.hasAttribute("value") || button.hasAttribute("id"))).toBe(false);
    expect(screen.getAllByRole("button").map((button) => [button.textContent, button.getAttribute("type")])).toEqual(SEATS.map((name) => [`Seat ${name}`, "button"]));
  });

  it("is one Tab stop, on the first button drawn", () => {
    // user-event's Tab doesn't walk into a shadow root: the stop is read from `tabIndex`.
    const screen = renderInSurface(<Seats order={["b2", "a1", "a2", "b1"]} />);
    expect(stops(screen)).toEqual(["Seat b2"]);
    expect(screen.getAllByRole("button").filter((button) => button.tabIndex === -1)).toHaveLength(3);
  });

  it("moves with all four arrows in the order the buttons are drawn, Home and End to the ends, and nothing past them", async () => {
    const user = setup();
    const screen = renderInSurface(<Seats />);
    seat(screen, "a1").focus();
    await user.keyboard("{ArrowRight}");
    expect(screen.shadow.activeElement).toBe(seat(screen, "a2"));
    await user.keyboard("{ArrowDown}");
    expect(screen.shadow.activeElement).toBe(seat(screen, "b1"));
    await user.keyboard("{ArrowLeft}");
    expect(screen.shadow.activeElement).toBe(seat(screen, "a2"));
    await user.keyboard("{ArrowUp}");
    expect(screen.shadow.activeElement).toBe(seat(screen, "a1"));
    // Nothing before the first, nor after the last: no wrapping.
    await user.keyboard("{ArrowUp}{ArrowLeft}");
    expect(screen.shadow.activeElement).toBe(seat(screen, "a1"));
    await user.keyboard("{End}");
    expect(screen.shadow.activeElement).toBe(seat(screen, "b2"));
    await user.keyboard("{ArrowRight}{ArrowDown}");
    expect(screen.shadow.activeElement).toBe(seat(screen, "b2"));
    await user.keyboard("{Home}");
    expect(screen.shadow.activeElement).toBe(seat(screen, "a1"));
  });

  it("leaves a key held with a modifier to the browser, Shift included", async () => {
    const user = setup();
    const screen = renderInSurface(<Seats />);
    seat(screen, "a1").focus();
    const pressed = keysPressed();
    for (const modifier of ["Alt", "Control", "Meta", "Shift"]) {
      await user.keyboard(`{${modifier}>}{ArrowRight}{End}{/${modifier}}`);
      expect(screen.shadow.activeElement, modifier).toBe(seat(screen, "a1"));
    }
    // Not prevented either: the key is the browser's to act on.
    expect(pressed.filter(([, prevented]) => prevented)).toEqual([]);
    expect(pressed).toHaveLength(8);
  });

  it("uses up an arrow at an end, so it doesn't scroll what holds the group", async () => {
    const user = setup();
    const screen = renderInSurface(<Seats />);
    seat(screen, "b2").focus();
    const pressed = keysPressed();
    await user.keyboard("{ArrowRight}{ArrowDown}{End}");
    expect(screen.shadow.activeElement).toBe(seat(screen, "b2"));
    expect(pressed).toEqual([
      ["ArrowRight", true],
      ["ArrowDown", true],
      ["End", true],
    ]);
  });

  it("leaves a key to a caller's handler that prevents it", async () => {
    const user = setup();
    const screen = renderInSurface(
      <RovingGroup label="Seats">
        <RovingButton value="a1" onKeyDown={(event) => event.preventDefault()}>
          Seat a1
        </RovingButton>
        <RovingButton value="a2">Seat a2</RovingButton>
      </RovingGroup>,
    );
    seat(screen, "a1").focus();
    await user.keyboard("{ArrowRight}");
    expect(screen.shadow.activeElement).toBe(seat(screen, "a1"));
  });

  it("moves the Tab stop with focus, and keeps it on the button last focused", async () => {
    const user = setup();
    const screen = renderInSurface(<Seats />);
    seat(screen, "a1").focus();
    await user.keyboard("{ArrowRight}{ArrowRight}");
    expect(stops(screen)).toEqual(["Seat b1"]);
    act(() => seat(screen, "b1").blur());
    expect(stops(screen)).toEqual(["Seat b1"]);
    // A press focuses too.
    await user.click(seat(screen, "b2"));
    expect(stops(screen)).toEqual(["Seat b2"]);
  });

  it("gives the stop to the first button drawn when the one that held it goes, and back when it returns", async () => {
    const screen = renderInSurface(<Seats />);
    act(() => seat(screen, "b1").focus());
    act(() => seat(screen, "b1").blur());
    await act(async () => screen.rerender(<Seats order={["a1", "a2", "b2"]} />));
    expect(stops(screen)).toEqual(["Seat a1"]);
    await act(async () => screen.rerender(<Seats />));
    expect(stops(screen)).toEqual(["Seat b1"]);
  });

  it("keeps the stop on the first button drawn, before any is focused, as the caller draws them in a new order", async () => {
    const screen = renderInSurface(<Seats />);
    expect(stops(screen)).toEqual(["Seat a1"]);
    await act(async () => screen.rerender(<Seats order={["b1", "a1", "a2", "b2"]} />));
    expect(stops(screen)).toEqual(["Seat b1"]);
  });

  it("keeps focus on a button the caller draws in a new place, which moves its node", async () => {
    const screen = renderInSurface(<Seats />);
    act(() => seat(screen, "a1").focus());
    await act(async () => screen.rerender(<Seats order={["a2", "b1", "a1", "b2"]} />));
    expect(screen.getAllByRole("button")[0]?.textContent).toBe("Seat a2");
    expect(screen.shadow.activeElement).toBe(seat(screen, "a1"));
    expect(stops(screen)).toEqual(["Seat a1"]);
  });

  it("lets focus go when it's let go right after a render that moved nothing", async () => {
    const screen = renderInSurface(<Seats />);
    act(() => seat(screen, "a1").focus());
    screen.rerender(<Seats />);
    // Let go to the page within the same task, before a microtask could take it back.
    seat(screen, "a1").blur();
    await act(() => new Promise((resolve) => setTimeout(resolve, 0)));
    expect(screen.shadow.activeElement).toBeNull();
  });

  it("doesn't take focus back from elsewhere as it draws its buttons in a new place", async () => {
    const screen = renderInSurface(
      <>
        <Seats />
        <button type="button">Elsewhere</button>
      </>,
    );
    act(() => screen.getByRole("button", { name: "Elsewhere" }).focus());
    await act(async () =>
      screen.rerender(
        <>
          <Seats order={["a2", "b1", "a1", "b2"]} />
          <button type="button">Elsewhere</button>
        </>,
      ),
    );
    expect(screen.shadow.activeElement).toBe(screen.getByRole("button", { name: "Elsewhere" }));
  });

  it("presses a button with Enter and Space, as a click", async () => {
    const user = setup();
    const onPress = vi.fn();
    const screen = renderInSurface(<Seats onPress={onPress} />);
    seat(screen, "a2").focus();
    await user.keyboard("{Enter}");
    await user.keyboard(" ");
    expect(onPress.mock.calls).toEqual([["a2"], ["a2"]]);
  });

  it("has no axe violations", async () => {
    const screen = renderInSurface(<Seats />);
    expect(await axeViolations(screen.host)).toEqual([]);
  });
});
