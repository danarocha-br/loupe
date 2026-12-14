// @vitest-environment jsdom
// The Sheet's workbench page, by keyboard: Hide makes the sheet inert while it closes, so
// focus moves to Open, which stands in for the pill; Open gives it back to the sheet's Hide.
// The page's sheets are named apart, by their state and their theme.

import { cleanup, renderInSurface } from "@loupe/ui/testing";
import { userEvent } from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";
import { STYLESHEET } from "../../src/stylesheet.js";
import { SHEET_EXAMPLES } from "./sheet.js";

afterEach(cleanup);

describe("the Sheet's workbench page", () => {
  it("moves focus to Open as the sheet closes, and back to Hide as it opens", async () => {
    const user = userEvent.setup();
    const screen = renderInSurface(
      SHEET_EXAMPLES.map((example) => <div key={example.key}>{example.props.children}</div>),
      { stylesheet: STYLESHEET },
    );
    const region = screen.getByRole("region", { name: "Loupe, light" });
    for (const name of ["over the page", "floating", "hidden"]) expect(screen.getByRole("region", { name: `Loupe, ${name}, light` })).not.toBeNull();
    const hide = () => screen.getAllByRole("button", { name: "Hide panel" })[0];
    hide()?.focus();
    await user.keyboard("{Enter}");
    const open = screen.getByRole("button", { name: "Open" });
    expect(region.hasAttribute("inert")).toBe(true);
    expect(screen.shadow.activeElement).toBe(open);
    await user.keyboard("{Enter}");
    expect(screen.queryByRole("button", { name: "Open" })).toBeNull();
    expect(region.hasAttribute("inert")).toBe(false);
    expect(screen.shadow.activeElement).toBe(hide());
  });
});
