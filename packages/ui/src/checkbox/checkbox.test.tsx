// @vitest-environment jsdom
// Checkbox, by role, inside a real shadow root (ADR 0003): a checkbox named by the words its
// label wraps, that says whether it's ticked, not or mixed, asks the caller for the other
// value on a click on the row or Space, and draws its state through UI SDK's attributes.

import { userEvent } from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SYSTEM_STYLESHEET as STYLESHEET } from "../surface/index.js";
import { axeViolations, cleanup, renderInSurface } from "../surface/render.fixture.js";
import { Checkbox, type CheckboxChecked } from "./checkbox.js";
import CSS from "./checkbox.css?inline";

afterEach(cleanup);

const setup = () => userEvent.setup({ document });

function Kept({ initial = false, onCheckedChange = () => {} }: { initial?: CheckboxChecked; onCheckedChange?(checked: boolean): void }) {
  const [checked, setChecked] = useState<CheckboxChecked>(initial);
  return (
    <Checkbox
      checked={checked}
      onCheckedChange={(next) => {
        onCheckedChange(next);
        setChecked(next);
      }}
    >
      Primary button <span>· 4</span>
    </Checkbox>
  );
}

describe("Checkbox", () => {
  it("is a checkbox named by the words beside it, that says ticked, not or mixed", () => {
    for (const [checked, aria] of [[true, "true"], [false, "false"], ["mixed", "mixed"]] as const) {
      const screen = renderInSurface(<Kept initial={checked} />);
      expect(screen.getByRole("checkbox", { name: "Primary button · 4" }).getAttribute("aria-checked")).toBe(aria);
      screen.unmount();
    }
  });

  it("ticks on a click on the box, on its words and on Space, focus staying on it", async () => {
    const user = setup();
    const asked = vi.fn();
    const screen = renderInSurface(<Kept onCheckedChange={asked} />);
    const box = screen.getByRole("checkbox");
    await user.click(box);
    expect(box.getAttribute("aria-checked")).toBe("true");
    await user.click(screen.getByText("Primary button", { exact: false }));
    expect(box.getAttribute("aria-checked")).toBe("false");
    box.focus();
    await user.keyboard(" ");
    expect(box.getAttribute("aria-checked")).toBe("true");
    expect(screen.shadow.activeElement).toBe(box);
    expect(asked.mock.calls).toEqual([[true], [false], [true]]);
  });

  it("stands its box after its words at the end, named and ticked the same way", async () => {
    const user = setup();
    const asked = vi.fn();
    const screen = renderInSurface(
      <Checkbox checked={false} onCheckedChange={asked} boxAt="end" data-testid="row">
        member-row-menu.tsx:37
      </Checkbox>,
    );
    const box = screen.getByRole("checkbox", { name: "member-row-menu.tsx:37" });
    // The words first, then the box: the order read is the order seen.
    const text = screen.getByTestId("row").querySelector("[data-checkbox-text]") as Node;
    expect(box.compareDocumentPosition(text) & Node.DOCUMENT_POSITION_PRECEDING).toBeTruthy();
    await user.click(screen.getByText("member-row-menu.tsx:37"));
    expect(asked).toHaveBeenCalledWith(true);
  });

  it("asks for true from mixed, and never for mixed", async () => {
    const user = setup();
    const asked = vi.fn();
    const screen = renderInSurface(<Kept initial="mixed" onCheckedChange={asked} />);
    await user.click(screen.getByRole("checkbox"));
    expect(asked.mock.calls).toEqual([[true]]);
  });

  it("leaves Enter alone, as a checkbox does", async () => {
    const user = setup();
    const asked = vi.fn();
    const screen = renderInSurface(<Kept onCheckedChange={asked} />);
    screen.getByRole("checkbox").focus();
    await user.keyboard("{Enter}");
    expect(asked).not.toHaveBeenCalled();
  });

  it("follows the caller: nothing ticks until the caller passes the new value", async () => {
    const user = setup();
    const asked = vi.fn();
    const screen = renderInSurface(
      <Checkbox checked={false} onCheckedChange={asked}>
        Primary button
      </Checkbox>,
    );
    const box = screen.getByRole("checkbox", { name: "Primary button" });
    await user.click(box);
    expect(asked).toHaveBeenCalledWith(true);
    expect(box.getAttribute("aria-checked")).toBe("false");
  });

  it("asks nothing while disabled, ticked or not", async () => {
    const user = setup();
    const asked = vi.fn();
    const screen = renderInSurface(
      <>
        <Checkbox checked={false} disabled onCheckedChange={asked}>
          Off
        </Checkbox>
        <Checkbox checked disabled onCheckedChange={asked}>
          On
        </Checkbox>
      </>,
    );
    for (const name of ["Off", "On"]) {
      const box = screen.getByRole("checkbox", { name });
      expect(box).toHaveProperty("disabled", true);
      await user.click(screen.getByText(name));
    }
    expect(asked).not.toHaveBeenCalled();
  });

  it("draws its state through attributes: the tick while ticked, the dash while mixed, and passes data attributes to the row", () => {
    const screen = renderInSurface(
      <>
        <Checkbox checked onCheckedChange={() => {}} data-member="a">
          Ticked
        </Checkbox>
        <Checkbox checked="mixed" onCheckedChange={() => {}}>
          Mixed
        </Checkbox>
        <Checkbox checked={false} disabled onCheckedChange={() => {}}>
          Not
        </Checkbox>
      </>,
    );
    const mark = (box: Element) => box.querySelector("[data-checkbox-tick] [data-checkbox-mark]")?.getAttribute("data-checkbox-mark");
    const ticked = screen.getByRole("checkbox", { name: "Ticked" });
    expect(ticked.closest("label")?.getAttribute("data-member")).toBe("a");
    expect(ticked.hasAttribute("data-checked")).toBe(true);
    expect(mark(ticked)).toBe("tick");
    const mixed = screen.getByRole("checkbox", { name: "Mixed" });
    expect(mixed.hasAttribute("data-indeterminate")).toBe(true);
    expect(mark(mixed)).toBe("dash");
    const not = screen.getByRole("checkbox", { name: "Not" });
    expect(not.hasAttribute("data-unchecked")).toBe(true);
    expect(not.closest("label")?.hasAttribute("data-disabled")).toBe(true);
  });

  it("keeps the mark and the goo in every state, so each has somewhere to move from, the goo's filter its own", () => {
    const screen = renderInSurface(
      <>
        {([true, false, "mixed"] as const).map((checked) => (
          <Checkbox key={String(checked)} checked={checked} onCheckedChange={() => {}}>
            {String(checked)}
          </Checkbox>
        ))}
      </>,
    );
    const boxes = screen.getAllByRole("checkbox");
    for (const box of boxes) {
      expect(box.querySelector("[data-checkbox-mark] path")).not.toBeNull();
      const goo = box.querySelector("[data-checkbox-goo]") as Element;
      expect(goo.getAttribute("aria-hidden")).toBe("true");
      expect(goo.querySelector("g")?.getAttribute("filter")).toBe(`url(#${goo.querySelector("filter")?.id})`);
    }
    expect(new Set(boxes.map((box) => box.querySelector("filter")?.id)).size).toBe(boxes.length);
  });

  it("keeps the dash's shape as it is unticked, so what leaves is what was there", () => {
    const at = (checked: boolean | "mixed") => (
      <Checkbox checked={checked} onCheckedChange={() => {}}>
        Primary
      </Checkbox>
    );
    const screen = renderInSurface(at("mixed"));
    const mark = () => screen.getByRole("checkbox").querySelector("[data-checkbox-mark]")?.getAttribute("data-checkbox-mark");
    screen.rerender(at(false));
    expect(mark()).toBe("dash");
    screen.rerender(at(true));
    expect(mark()).toBe("tick");
    screen.rerender(at(false));
    expect(mark()).toBe("tick");
  });

  it("passes axe, ticked, not, mixed and disabled", async () => {
    const screen = renderInSurface(
      <>
        {([true, false, "mixed"] as const).map((checked) => (
          <Checkbox key={String(checked)} checked={checked} onCheckedChange={() => {}}>
            {String(checked)}
          </Checkbox>
        ))}
        <Checkbox checked={false} disabled onCheckedChange={() => {}}>
          disabled off
        </Checkbox>
        <Checkbox checked disabled onCheckedChange={() => {}}>
          disabled on
        </Checkbox>
      </>,
    );
    expect(await axeViolations(screen.host)).toEqual([]);
  });
});

describe("Checkbox's CSS", () => {
  const body = CSS.replace(/\/\*[\s\S]*?\*\//g, "");

  it("sits in the primitives layer of the stylesheet the surface adopts", () => {
    const at = STYLESHEET.indexOf(CSS);
    expect(at).toBeGreaterThan(STYLESHEET.indexOf("@layer primitives {"));
    expect(at).toBeLessThan(STYLESHEET.indexOf("@layer patterns"));
  });

  it("names states, not Loupe's classes or ARIA, and takes its colours, corners and space from the tokens", () => {
    expect(body).not.toMatch(/(^|[\s>+~,(])\.[a-z]/im);
    expect(body).not.toMatch(/aria-/);
    expect(body).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(|border-radius: *\d/i);
    expect(body).toContain("[data-checked]");
    expect(body).toContain("[data-indeterminate]");
    expect(body).toContain("border-radius: var(--radius-xs)");
  });

  it("draws unticked as a `stroke` border, ticked and mixed `chosen` with `on-chosen` inside, never with a box-shadow", () => {
    expect(body).not.toMatch(/box-shadow/);
    expect(body).toMatch(/\[data-checkbox-box\] \{[^}]*border: 1\.5px solid var\(--stroke\)[^}]*color: var\(--on-chosen\)/);
    expect(body).toMatch(/\[data-checkbox-box\]\[data-checked\], \[data-checkbox-box\]\[data-indeterminate\] \{ border-color: var\(--chosen\); background: var\(--chosen\); \}/);
  });

  it("moves only where motion is welcome, and not at all under forced colours, on the tokens' durations and curves", () => {
    expect(body).not.toMatch(/\b[1-9]\d*m?s\b|cubic-bezier|linear\(/i);
    expect(body.match(/transition/g)?.length).toBeGreaterThan(0);
    const still = body.slice(0, body.indexOf("@media"));
    expect(still).not.toMatch(/transition|animation|scale/);
    expect(still).toContain("[data-checkbox-goo] { display: none; }");
    // Asked for as `(forced-colors: none)`, a browser without the query would get no motion.
    expect(body).not.toContain("forced-colors: none");
    expect(body.slice(body.indexOf("@media (forced-colors: active)"))).toContain("transition: none !important");
    const reduced = body.slice(body.indexOf("@media (prefers-reduced-motion: reduce)"), body.indexOf("@media (forced-colors: active)"));
    expect(reduced).not.toMatch(/scale|transform|clip-path|[\s:]d /);
    expect(reduced).toContain("var(--duration-fade)");
  });

  it("draws ticked and mixed in Highlight under forced colours", () => {
    const forced = body.slice(body.indexOf("@media (forced-colors: active)"));
    expect(forced).toMatch(/\[data-checkbox-box\]\[data-checked\], \[data-checkbox-box\]\[data-indeterminate\] \{ forced-color-adjust: none; border-color: Highlight; background: Highlight; color: HighlightText; \}/);
  });
});
