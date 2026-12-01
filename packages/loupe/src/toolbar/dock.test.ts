// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { SheetMode } from "@loupe/patterns";
import { columnFor, columnWidthFor, DOCK_KEY, pageWidth, releaseColumn, reserveColumn, reservedWidth, storedDock, useColumn } from "./dock.js";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

afterEach(() => {
  document.documentElement.removeAttribute("style");
  localStorage.clear();
});

describe("the sheet's place", () => {
  it("is 360px, 400px from 1600px wide, in a column 16px wider than it, docked", () => {
    expect(columnFor(1024)).toEqual({ mode: "docked", width: 360, column: 376 });
    expect(columnFor(1599)).toEqual({ mode: "docked", width: 360, column: 376 });
    expect(columnFor(1600)).toEqual({ mode: "docked", width: 400, column: 416 });
  });

  it("is the same width floating, with no column", () => {
    expect(columnFor(1024, "floating")).toEqual({ mode: "floating", width: 360, column: 0 });
    expect(columnFor(1600, "floating")).toEqual({ mode: "floating", width: 400, column: 0 });
  });

  it("floats under 720px whatever the preference, and docks again from 720px", () => {
    expect(columnFor(719, "docked")).toEqual({ mode: "floating", width: 360, column: 0 });
    expect(columnFor(700, "floating")).toEqual({ mode: "floating", width: 360, column: 0 });
    expect(columnFor(720, "docked")).toEqual({ mode: "docked", width: 360, column: 376 });
  });

  it("is never wider than the viewport less its margins, so nothing of it is off-screen at 320px", () => {
    expect(columnFor(370)).toEqual({ mode: "floating", width: 354, column: 0 });
    expect(columnFor(320)).toEqual({ mode: "floating", width: 304, column: 0 });
  });

  it("gives no column where the sheet floats", () => {
    expect(columnWidthFor(1280)).toBe(376);
    expect(columnWidthFor(1600)).toBe(416);
    expect(columnWidthFor(1280, "floating")).toBe(0);
    expect(columnWidthFor(700)).toBe(0);
    reserveColumn(columnWidthFor(700));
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
  function render(open: boolean, preference: SheetMode, root: ReturnType<typeof createRoot>) {
    function Probe() {
      useColumn(open, preference);
      return null;
    }
    act(() => root.render(createElement(Probe)));
  }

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
