import { describe, expect, it, vi } from "vitest";
import { grade } from "./grade.js";
import { installable, makeRepo } from "./repo.fixture.js";
import { detectSetup } from "./setup.js";

// The folder `generate` reads is the one place that says what the check requires of a design system.
vi.mock("../meta/sources.js", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../meta/sources.js")>()),
  DESIGN_SYSTEM_INCLUDE: "src",
}));

describe("the folder the check requires", () => {
  it("is the one generate reads", () => {
    const found = detectSetup(makeRepo({}, installable));
    if (!("setup" in found)) throw new Error(found.refused);
    const item = grade({ setup: found.setup, nodeVersion: "22.22.2", mode: "full" }).items.find((i) => i.key === "designSystem");
    expect(item).toMatchObject({
      grade: "unsupported",
      detail: "Loupe reads the components' source from packages/design-system/src; they are in packages/design-system/components.",
    });
  });
});
