// @vitest-environment jsdom
// The workbench's Markdown (markdown.tsx): what the primitives' `.md` files write, as elements.

import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";
import { Markdown } from "./markdown.js";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLElement;
const draw = (source: string) => {
  container = document.createElement("div");
  document.body.append(container);
  const root = createRoot(container);
  act(() => root.render(<Markdown source={source} />));
  return container;
};

afterEach(() => container.remove());

describe("the workbench's Markdown", () => {
  it("draws headings under a section's own h2, paragraphs and inline marks", () => {
    const doc = draw("# Button\n\nRuns an `action`, **bold** and *Enter*,\nover two lines.\n\n### Under a section");
    expect(doc.querySelector("h2")?.textContent).toBe("Button");
    expect(doc.querySelector("h3")?.textContent).toBe("Under a section");
    expect(doc.querySelector("p")?.textContent).toBe("Runs an action, bold and Enter, over two lines.");
    expect(doc.querySelector("p code")?.textContent).toBe("action");
    expect(doc.querySelector("p strong")?.textContent).toBe("bold");
    expect(doc.querySelector("p em")?.textContent).toBe("Enter");
  });

  it("nests a list by two spaces, and joins a line that continues an item", () => {
    const doc = draw("- `variant`:\n  - `plain`: padded\n  - `list`: flush\n- `ref`: the card's\n  element");
    const top = doc.querySelectorAll(":scope > ul > li");
    expect(top).toHaveLength(2);
    expect(top[0]?.querySelectorAll("ul > li")).toHaveLength(2);
    expect(top[1]?.textContent).toBe("ref: the card's element");
  });

  it("draws numbered steps as an ordered list, a bulleted list nested in one as its own", () => {
    // As prop-row.md writes "What it draws, in order".
    const doc = draw("Intro:\n1. **The line**: the delta\n2. **The change line**,\n   under it\n3. **The control**\n  - chips\n4. **Under the control**\n\nAfter.");
    const steps = doc.querySelectorAll(":scope > ol > li");
    expect([...steps].map((step) => step.querySelector("strong")?.textContent)).toEqual(["The line", "The change line", "The control", "Under the control"]);
    expect(steps[1]?.textContent).toBe("The change line, under it");
    expect(steps[2]?.querySelectorAll("ul > li")).toHaveLength(1);
    expect([...doc.querySelectorAll(":scope > p")].map((p) => p.textContent)).toEqual(["Intro:", "After."]);
  });

  it("draws a table, a pipe inside code staying in its cell", () => {
    const doc = draw("| Attribute | Draws |\n| --- | --- |\n| `data-a` · `a|b` | A block. |");
    expect([...doc.querySelectorAll("th")].map((cell) => cell.textContent)).toEqual(["Attribute", "Draws"]);
    expect([...doc.querySelectorAll("td")].map((cell) => cell.textContent)).toEqual(["data-a · a|b", "A block."]);
    expect(doc.querySelector("caption")).toBeNull();
  });

  it("reads a pipe written `\\|` as the character, in code too, as GitHub does", () => {
    const doc = draw("| Prop | Type |\n| --- | --- |\n| `ref` | `RefObject<T \\| null>` |");
    expect([...doc.querySelectorAll("td")].map((cell) => cell.textContent)).toEqual(["ref", "RefObject<T | null>"]);
  });

  it("labels each cell with its column's name, so a narrow page can stack a row", () => {
    const doc = draw("| Attribute | `Draws` |\n| --- | --- |\n| `data-a` | A block. |");
    expect([...doc.querySelectorAll("td")].map((cell) => cell.dataset.label)).toEqual(["Attribute", "Draws"]);
    expect(doc.querySelector("table")?.getAttribute("role")).toBe("table");
    expect([...doc.querySelectorAll("td")].every((cell) => cell.getAttribute("role") === "cell")).toBe(true);
    expect(doc.querySelector("table")?.hasAttribute("data-code-lead")).toBe(true);
    expect(draw("| Site | Dot |\n| --- | --- |\n| Notice cards | `error` |").querySelector("table")?.hasAttribute("data-code-lead")).toBe(false);
  });

  it("captions a table keyed by one attribute with it and its count of values, its first column Value", () => {
    const doc = draw("| `data-size` | Height |\n| --- | --- |\n| `md` | 28px |\n| `lg` | 36px |");
    const caption = doc.querySelector("caption");
    expect(caption?.querySelector("code")?.textContent).toBe("data-size");
    expect(caption?.textContent).toBe("data-size2 values");
    expect([...doc.querySelectorAll("th")].map((cell) => cell.textContent)).toEqual(["Value", "Height"]);
    expect([...doc.querySelectorAll("td")].map((cell) => cell.dataset.label)).toEqual(["Value", "Height", "Value", "Height"]);
    expect(draw("| `data-one` | Draws |\n| --- | --- |\n| `a` | A. |").querySelector(".md-table-count")?.textContent).toBe("1 value");
  });

  it("keeps fenced code as written, and markup in it as text", () => {
    const doc = draw("```tsx\n<Button onClick={go}>\n  Go\n</Button>\n```");
    expect(doc.querySelector(".wb-codeblock-badge")?.textContent).toBe("TSX");
    expect(doc.querySelector("pre code")?.textContent).toBe("<Button onClick={go}>\n  Go\n</Button>");
    expect(doc.querySelector("pre button")).toBeNull();
  });

  it("names a code block for the heading it sits under", () => {
    const doc = draw("## Usage\n\n```tsx\n<Button />\n```");
    expect(doc.querySelector(".wb-codeblock-name")?.textContent).toBe("Usage");
  });
});
