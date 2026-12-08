// The Code tab of an example, from its own source: the workbench's dev server gives each
// `<Example>` in a states file the JSX of its children as written, a `code` prop, so nothing is
// written twice and the code shown is the code drawn. `Variants` and `Variant` are the
// workbench's own wrappers, which a caller never writes, so they are taken off and their
// children kept, each snippet a line or a block of its own, dedented to its own first line.
// Runs on the server alone (`vite.ts`), on Vite's own parser.

import { type ESTree, parseSync, Visitor } from "vite";

/** The workbench's wrappers, taken off the code shown. */
const WRAPPERS = new Set(["Variants", "Variant"]);

type Node = ESTree.JSXElement["children"][number];

/** An element's name, as a plain identifier: `Button`, or none for `Foo.Bar` and fragments. */
function nameOf(node: ESTree.JSXElement): string | undefined {
  const name = node.openingElement.name;
  return name.type === "JSXIdentifier" ? name.name : undefined;
}

/** The text from `start` to `end`, every line after the first moved left by the first line's indent. */
function dedented(source: string, start: number, end: number): string {
  const lineStart = source.lastIndexOf("\n", start - 1) + 1;
  const indent = /^[ \t]*/.exec(source.slice(lineStart, start))?.[0].length ?? 0;
  return source
    .slice(start, end)
    .split("\n")
    .map((line, index) => (index === 0 ? line : line.replace(new RegExp(`^[ \\t]{0,${indent}}`), "")))
    .join("\n");
}

/** The snippets a list of children shows: each element or expression as written, a wrapper's children in its place. */
function snippets(source: string, children: readonly Node[]): string[] {
  const out: string[] = [];
  for (const child of children) {
    if (child.type === "JSXText") {
      const text = child.value.trim();
      if (text) out.push(text);
    } else if (child.type === "JSXElement" && WRAPPERS.has(nameOf(child) ?? "")) {
      out.push(...snippets(source, child.children));
    } else if (child.type === "JSXExpressionContainer" && child.expression.type === "JSXEmptyExpression") {
      // A `{/* comment */}`: nothing a caller writes.
    } else {
      out.push(dedented(source, child.start, child.end));
    }
  }
  return out;
}

/** The code an `<Example>` shows: its children, unwrapped, a snippet a line. */
export function exampleSnippet(source: string, example: ESTree.JSXElement): string {
  return snippets(source, example.children).join("\n");
}

/**
 * The states file with each `<Example>` given its `code`, or the file as it was when it has
 * none, or one already names its own. Throws on a file Vite's parser refuses: the page
 * would fail on it anyway.
 */
export function withExampleCode(source: string, file = "states.tsx"): string {
  const parsed = parseSync(file, source, { lang: "tsx" });
  if (parsed.errors.length > 0) throw new Error(`${file}: ${parsed.errors[0]?.message ?? "can't be parsed"}`);
  const edits: { at: number; text: string }[] = [];
  new Visitor({
    JSXElement(node: ESTree.JSXElement) {
      if (nameOf(node) !== "Example") return;
      const named = node.openingElement.attributes.some((attribute) => attribute.type === "JSXAttribute" && attribute.name.type === "JSXIdentifier" && attribute.name.name === "code");
      if (named) return;
      edits.push({ at: node.openingElement.name.end, text: ` code={${JSON.stringify(exampleSnippet(source, node))}}` });
    },
  }).visit(parsed.program);
  let out = source;
  for (const { at, text } of edits.sort((a, b) => b.at - a.at)) out = out.slice(0, at) + text + out.slice(at);
  return out;
}
