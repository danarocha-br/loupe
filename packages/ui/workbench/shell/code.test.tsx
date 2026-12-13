// @vitest-environment jsdom
// The workbench's code (code.tsx): coloured by what each token is, numbered, folded and copied.

import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";
import { CodeBlock, highlight, type TokenKind } from "./code.js";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

/** The tokens of a kind, as their text. */
const of = (kind: TokenKind, code: string, language = "tsx") =>
  highlight(code, language)
    .filter((token) => token.kind === kind)
    .map((token) => token.text);

let container: HTMLElement;
afterEach(() => container?.remove());

describe("the workbench's highlighter", () => {
  it("reads TSX: keywords, strings, calls, numbers and comments", () => {
    const code = 'const size = 14; // px\nasync function go() {\n  return await render("x");\n}';
    expect(of("keyword", code)).toEqual(["const", "async", "function", "return", "await"]);
    expect(of("string", code)).toEqual(['"x"']);
    expect(of("function", code)).toEqual(["go", "render"]);
    expect(of("number", code)).toEqual(["14"]);
    expect(of("comment", code)).toEqual(["// px"]);
  });

  it("reads JSX: tags and attributes, and an element's children as text but for their braces", () => {
    const code = '<Button variant="select" onClick={widen}>\n  <ArrowIcon size={14} />\n  Widen to All on page · 7 {count}\n</Button>';
    expect(of("tag", code)).toEqual(["Button", "ArrowIcon", "Button"]);
    expect(of("attr", code)).toEqual(["variant", "onClick", "size"]);
    expect(of("string", code)).toEqual(['"select"']);
    // The text's 7 is words, not a number; the attribute's 14 is.
    expect(of("number", code)).toEqual(["14"]);
    expect(of("plain", code).join("")).toContain("Widen to All on page · 7 {count}");
  });

  it("reads an element inside a `{…}` in children, its own children as text, and what follows it", () => {
    const code = "<Announcer>\n  {ready && <Button onClick={go}>Go now</Button>}\n  <Kbd>Esc</Kbd>\n</Announcer>";
    expect(of("tag", code)).toEqual(["Announcer", "Button", "Button", "Kbd", "Kbd", "Announcer"]);
    expect(of("attr", code)).toEqual(["onClick"]);
    // The nested Button's words are its children, text; `ready` after the brace is code.
    expect(of("plain", code).join("")).toContain("Go now");
    expect(of("plain", code)).toContain("ready");
  });

  it("leaves a comparison alone: `a < b` opens no tag", () => {
    expect(of("tag", "const less = a < b;")).toEqual([]);
  });

  it("reads CSS: selectors, properties, values and calls", () => {
    const code = ".wb-tool:hover {\n  color: var(--ink);\n  padding: 0 9px;\n}";
    expect(of("tag", code, "css")).toEqual([".wb-tool:hover "]);
    expect(of("property", code, "css")).toEqual(["color", "padding"]);
    expect(of("function", code, "css")).toEqual(["var"]);
    expect(of("number", code, "css")).toEqual(["0", "9px"]);
  });

  it("keeps a language it doesn't know as one plain token", () => {
    expect(highlight("a = 1", "sh")).toEqual([{ kind: "plain", text: "a = 1" }]);
  });
});

describe("the workbench's code block", () => {
  const draw = () => {
    container = document.createElement("div");
    document.body.append(container);
    act(() => createRoot(container).render(<CodeBlock code={"<Button>\n\n  Go\n</Button>"} language="tsx" name="Usage" />));
    return container;
  };

  it("names its language and itself, and keeps the code as written, a line to a row", () => {
    const block = draw();
    expect(block.querySelector(".wb-codeblock-badge")?.textContent).toBe("TSX");
    expect(block.querySelector(".wb-codeblock-name")?.textContent).toBe("Usage");
    expect(block.querySelector("pre code")?.textContent).toBe("<Button>\n\n  Go\n</Button>");
    expect(block.querySelectorAll(".wb-code-row")).toHaveLength(4);
    expect(block.querySelector("pre")?.getAttribute("aria-label")).toBe("Usage's code");
  });

  it("folds to its head and opens again", () => {
    const block = draw();
    const fold = block.querySelector<HTMLButtonElement>(".wb-codeblock-fold") as HTMLButtonElement;
    expect(fold.getAttribute("aria-expanded")).toBe("true");
    act(() => fold.click());
    expect(fold.getAttribute("aria-expanded")).toBe("false");
    expect(block.querySelector<HTMLElement>(".wb-codeblock-body")?.hidden).toBe(true);
    act(() => fold.click());
    expect(block.querySelector<HTMLElement>(".wb-codeblock-body")?.hidden).toBe(false);
  });
});
