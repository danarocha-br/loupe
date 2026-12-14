// What an example's View code shows comes from its own source (example-code.ts): its children as written,
// each Variant and Variants taken off, dedented, a snippet a line; once, and never over a
// `code` the example names itself.

import { describe, expect, it } from "vitest";
import { withExampleCode } from "./example-code.js";

/** The `code` the transform gave the first `<Example>`. */
function codeOf(source: string): string | undefined {
  const match = /<Example code=\{("(?:[^"\\]|\\.)*")\}/.exec(withExampleCode(source));
  return match ? (JSON.parse(match[1] as string) as string) : undefined;
}

describe("an example's code", () => {
  it("is its children as written, each Variant taken off, a line each", () => {
    const source = `export const VARIANTS = (
  <Example title="Variants">
    <Variants>
      <Variant label="primary">
        <Button variant="primary">Copy · 7</Button>
      </Variant>
      <Variant label="soft">
        <Button>Discard</Button>
      </Variant>
    </Variants>
  </Example>
);`;
    expect(codeOf(source)).toBe('<Button variant="primary">Copy · 7</Button>\n<Button>Discard</Button>');
  });

  it("keeps a snippet over many lines, moved left to its own first line", () => {
    const source = `const x = (
  <Example title="Icon only">
    <Button iconOnly title="Reset">
      <Glyph />
      <span className="sr-only">Reset</span>
    </Button>
  </Example>
);`;
    expect(codeOf(source)).toBe('<Button iconOnly title="Reset">\n  <Glyph />\n  <span className="sr-only">Reset</span>\n</Button>');
  });

  it("leaves out what a callback said, the workbench's own line", () => {
    const source = `const x = <Example title="T"><Button onClick={() => say("copy")} /><Said /></Example>;`;
    expect(codeOf(source)).toBe('<Button onClick={() => say("copy")} />');
  });

  it("leaves out comments, and keeps an expression as written", () => {
    const source = `const x = <Example title="T">{/* a note */}{VARIANTS.map((l) => <Button variant={l} />)}</Example>;`;
    expect(codeOf(source)).toBe("{VARIANTS.map((l) => <Button variant={l} />)}");
  });

  it("puts first what the file declares that the snippet uses, and what that uses, in the file's order", () => {
    const source = [
      "const SEATS = [\"A1\", \"A2\"];",
      "const UNUSED = 1;",
      "function Seats() {",
      "  return SEATS.map((seat) => <Switch key={seat} label={seat} />);",
      "}",
      'export const EXAMPLES = [<Example key="k" title="T"><Seats /></Example>];',
    ].join("\n");
    expect(codeOf(source)).toBe('const SEATS = ["A1", "A2"];\n\nfunction Seats() {\n  return SEATS.map((seat) => <Switch key={seat} label={seat} />);\n}\n\n<Seats />');
  });

  it("leaves out what only the example's own props use", () => {
    const source = ["const STAGE = 480;", 'export const EXAMPLES = [<Example key="k" title="T" width={STAGE}><Sheet /></Example>];'].join("\n");
    expect(codeOf(source)).toBe("<Sheet />");
  });

  it("never replaces a code the example names itself, and leaves a file without examples as it was", () => {
    const named = `const x = <Example code="mine" title="T"><Button /></Example>;`;
    expect(withExampleCode(named)).toBe(named);
    const plain = `const x = <Frame title="T"><Button /></Frame>;`;
    expect(withExampleCode(plain)).toBe(plain);
  });
});
