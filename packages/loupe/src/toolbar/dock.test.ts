// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { SheetMode } from "@loupe/patterns";
import { columnFor, DOCK_KEY, keepDock, type Place, placeColumn, pageWidth, releaseColumn, reserveColumn, reservedWidth, storedDock, useColumn } from "./dock.js";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

afterEach(() => {
  document.documentElement.removeAttribute("style");
  localStorage.clear();
  releaseColumn();
  // jsdom's own width, should a test that moved it fail before putting it back.
  Object.defineProperty(window, "innerWidth", { configurable: true, value: 1024 });
});

describe("the sheet's place", () => {
  it("is 360px, 400px from 1600px wide, in a column 16px wider than it, docked", () => {
    expect(columnFor(1024, "docked")).toEqual({ mode: "docked", width: 360, columnWidth: 376, dockable: true });
    expect(columnFor(1599, "docked")).toEqual({ mode: "docked", width: 360, columnWidth: 376, dockable: true });
    expect(columnFor(1600, "docked")).toEqual({ mode: "docked", width: 400, columnWidth: 416, dockable: true });
  });

  it("is the same width floating, with no column", () => {
    expect(columnFor(1024, "floating")).toEqual({ mode: "floating", width: 360, columnWidth: 0, dockable: true });
    expect(columnFor(1600, "floating")).toEqual({ mode: "floating", width: 400, columnWidth: 0, dockable: true });
  });

  it("floats under 720px whatever the preference, and docks again from 720px", () => {
    expect(columnFor(719, "docked")).toEqual({ mode: "floating", width: 360, columnWidth: 0, dockable: false });
    expect(columnFor(700, "floating")).toEqual({ mode: "floating", width: 360, columnWidth: 0, dockable: false });
    expect(columnFor(720, "docked")).toEqual({ mode: "docked", width: 360, columnWidth: 376, dockable: true });
  });

  it("is never wider than the viewport less its margins, so nothing of it is off-screen at 320px", () => {
    expect(columnFor(370, "docked")).toEqual({ mode: "floating", width: 354, columnWidth: 0, dockable: false });
    expect(columnFor(320, "docked")).toEqual({ mode: "floating", width: 304, columnWidth: 0, dockable: false });
  });

  it("gives no column where the sheet floats, and reserving none takes nothing", () => {
    reserveColumn(columnFor(700, "docked").columnWidth);
    expect(document.documentElement.style.marginRight).toBe("");
    expect(reservedWidth()).toBe(0);
  });
});

describe("the mode kept in this browser", () => {
  it("is docked on a first visit", () => {
    expect(storedDock()).toBe("docked");
  });

  it("is floating once it was left floating, and docked for anything else", () => {
    localStorage.setItem(DOCK_KEY, "floating");
    expect(storedDock()).toBe("floating");
    localStorage.setItem(DOCK_KEY, "docked");
    expect(storedDock()).toBe("docked");
    localStorage.setItem(DOCK_KEY, "sideways");
    expect(storedDock()).toBe("docked");
  });

  it("is kept as Float panel leaves it, and a press still works where storage can't be written", () => {
    keepDock("floating");
    expect(storedDock()).toBe("floating");
    keepDock("docked");
    expect(storedDock()).toBe("docked");
    const write = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("full", "QuotaExceededError");
    });
    try {
      expect(() => keepDock("floating")).not.toThrow();
    } finally {
      write.mockRestore();
    }
  });

  it("is docked when storage can't be read", () => {
    const read = vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new DOMException("blocked", "SecurityError");
    });
    try {
      expect(storedDock()).toBe("docked");
    } finally {
      read.mockRestore();
    }
  });
});

describe("the panel's column", () => {
  /** The place the hook returned last, as a component drawn with it would have it. */
  let place: Place | null = null;
  function Probe({ open, preference }: { open: boolean; preference: SheetMode }) {
    place = useColumn(open, preference);
    return null;
  }
  function render(open: boolean, preference: SheetMode, root: ReturnType<typeof createRoot>): Place {
    act(() => root.render(createElement(Probe, { open, preference })));
    return place as unknown as Place;
  }

  it("is taken or given back in the press of Float panel, for the mode it was pressed to", () => {
    Object.defineProperty(window, "innerWidth", { configurable: true, value: 1280 });
    placeColumn("docked");
    expect(reservedWidth()).toBe(376);
    placeColumn("floating");
    expect([reservedWidth(), document.documentElement.style.marginRight]).toEqual([0, ""]);
    // Under 720px it floats whatever was pressed: nothing to take.
    Object.defineProperty(window, "innerWidth", { configurable: true, value: 700 });
    placeColumn("docked");
    expect(reservedWidth()).toBe(0);
    Object.defineProperty(window, "innerWidth", { configurable: true, value: 1024 });
  });

  it("says a change of mode is a switch when the preference moved alone, and not when the window moved", () => {
    Object.defineProperty(window, "innerWidth", { configurable: true, value: 1280 });
    const root = createRoot(document.createElement("div"));
    expect(render(true, "docked", root)).toMatchObject({ mode: "docked", switching: false, dockable: true });
    expect(render(true, "floating", root)).toMatchObject({ mode: "floating", switching: true });
    expect(render(true, "docked", root)).toMatchObject({ mode: "docked", switching: true });
    Object.defineProperty(window, "innerWidth", { configurable: true, value: 700 });
    act(() => window.dispatchEvent(new Event("resize")));
    expect(render(true, "docked", root)).toMatchObject({ mode: "floating", switching: false, dockable: false });
    Object.defineProperty(window, "innerWidth", { configurable: true, value: 1280 });
    act(() => window.dispatchEvent(new Event("resize")));
    expect(render(true, "docked", root)).toMatchObject({ mode: "docked", switching: false, dockable: true });
    act(() => root.unmount());
    Object.defineProperty(window, "innerWidth", { configurable: true, value: 1024 });
  });

  it("takes the root's right margin while open and docked, and puts the app's own back when it closes", () => {
    document.documentElement.style.setProperty("margin-right", "8px");
    Object.defineProperty(window, "innerWidth", { configurable: true, value: 1280 });
    const root = createRoot(document.createElement("div"));
    render(true, "docked", root);
    expect(document.documentElement.style.marginRight).toBe("376px");
    expect(reservedWidth()).toBe(376);
    expect(pageWidth()).toBe(904);

    render(false, "docked", root);
    expect(document.documentElement.style.marginRight).toBe("8px");
    expect(reservedWidth()).toBe(0);
    act(() => root.unmount());
  });

  it("takes nothing while it floats: the page keeps its whole width", () => {
    Object.defineProperty(window, "innerWidth", { configurable: true, value: 1280 });
    const root = createRoot(document.createElement("div"));
    render(true, "floating", root);
    expect(document.documentElement.style.marginRight).toBe("");
    expect(pageWidth()).toBe(1280);
    act(() => root.unmount());
  });

  it("gives the column back as the window narrows under 720px, and takes it again as it widens", () => {
    Object.defineProperty(window, "innerWidth", { configurable: true, value: 1280 });
    const root = createRoot(document.createElement("div"));
    render(true, "docked", root);
    expect(reservedWidth()).toBe(376);
    Object.defineProperty(window, "innerWidth", { configurable: true, value: 700 });
    act(() => window.dispatchEvent(new Event("resize")));
    expect(reservedWidth()).toBe(0);
    expect(document.documentElement.style.marginRight).toBe("");
    Object.defineProperty(window, "innerWidth", { configurable: true, value: 1700 });
    act(() => window.dispatchEvent(new Event("resize")));
    expect(reservedWidth()).toBe(416);
    act(() => root.unmount());
    Object.defineProperty(window, "innerWidth", { configurable: true, value: 1024 });
  });

  it("is taken and given back at once, from the click that opens and the callback that unmounts (2026-11-22)", () => {
    document.documentElement.style.setProperty("margin-right", "12px");
    reserveColumn(376);
    expect(document.documentElement.style.marginRight).toBe("376px");
    expect(reservedWidth()).toBe(376);
    reserveColumn(416);
    expect(document.documentElement.style.marginRight).toBe("416px");
    expect(reservedWidth()).toBe(416);
    releaseColumn();
    expect(document.documentElement.style.marginRight).toBe("12px");
    expect(reservedWidth()).toBe(0);
  });
});
