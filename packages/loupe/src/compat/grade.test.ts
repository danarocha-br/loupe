import { describe, expect, it, vi } from "vitest";
import { grade } from "./grade.js";
import { IN_PACKAGE } from "../layer-place.js";
import { installable, makeRepo } from "./repo.fixture.js";
import { detectSetup } from "./setup.js";

// The folder a format 1 adapt-list.json reads is the one place that says which components folder Loupe has been proven on.
vi.mock("../adapt-list.js", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../adapt-list.js")>()),
  FORMAT_1_COMPONENTS: "src",
}));

describe("the components folder the check calls proven", () => {
  it("is the one a format 1 adapt-list.json reads", () => {
    const found = detectSetup(makeRepo({}, installable));
    if (!("setup" in found)) throw new Error(found.refused);
    const item = grade({ setup: found.setup, layer: { place: IN_PACKAGE, taken: false }, nodeVersion: "22.22.2", mode: "full" }).items.find((i) => i.key === "designSystem");
    expect(item).toMatchObject({
      grade: "untested",
      label: "Design system @repo/design-system (shadcn on Base UI, components in components)",
      detail: "Loupe has only been proven reading the components from a design system's src folder; here it reads packages/design-system/components.",
    });
  });
});
