// What View code shows for an example, from its own source: the workbench's dev server gives each
// `<Example>` in a states file the JSX of its children as written, a `code` prop, so nothing is
// written twice and the code shown is the code drawn. `Variants` and `Variant` are the
// workbench's own wrappers, which a caller never writes, so they are taken off and their
// children kept, each snippet a line or a block of its own, dedented to its own first line.
// What the snippet uses that the states file declares itself (a helper component, a list of
// values) comes first, so the code copied is whole but for its imports from `@loupe/ui`.
// Runs on the server alone (`vite.ts`), on Vite's own parser.

import { type ESTree, parseSync, Visitor } from "vite";

/** The workbench's wrappers, taken off the code shown. */
const WRAPPERS = new Set(["Variants", "Variant"]);

/** The workbench's own lines beside what is drawn, left out of the code shown: what a callback said. */
const ASIDES = new Set(["Said"]);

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
    } else if (child.type === "JSXElement" && ASIDES.has(nameOf(child) ?? "")) {
      // `<Said />`: the workbench's, nothing a caller writes.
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

/** A declaration at the top of the file: its name, where it is, and the names it uses. */
type Declaration = { name: string; start: number; end: number; uses: Set<string> };

/** The names used between `start` and `end`, from the file's identifiers. */
function namesIn(identifiers: readonly { name: string; start: number }[], start: number, end: number): Set<string> {
  return new Set(identifiers.filter((identifier) => identifier.start >= start && identifier.start < end).map(({ name }) => name));
}

/** The file's own top-level declarations a snippet uses, and those they use in turn, in the file's order, as written. */
function helpersOf(source: string, declarations: readonly Declaration[], used: Set<string>): string[] {
  const byName = new Map(declarations.map((declaration) => [declaration.name, declaration]));
  const needed = new Set<Declaration>();
  const visit = (names: Iterable<string>) => {
    for (const name of names) {
      const declaration = byName.get(name);
      if (!declaration || needed.has(declaration)) continue;
      needed.add(declaration);
      visit(declaration.uses);
    }
  };
  visit(used);
  return declarations.filter((declaration) => needed.has(declaration)).map(({ start, end }) => dedented(source, start, end));
}

/**
 * The states file with each `<Example>` given its `code`, or the file as it was when it has
 * none, or one already names its own. Throws on a file Vite's parser refuses: the page
 * would fail on it anyway.
 */
export function withExampleCode(source: string, file = "states.tsx"): string {
  const parsed = parseSync(file, source, { lang: "tsx" });
  if (parsed.errors.length > 0) throw new Error(`${file}: ${parsed.errors[0]?.message ?? "can't be parsed"}`);
  const identifiers: { name: string; start: number }[] = [];
  const examples: ESTree.JSXElement[] = [];
  new Visitor({
    Identifier(node: { name: string; start: number }) {
      identifiers.push({ name: node.name, start: node.start });
    },
    JSXIdentifier(node: ESTree.JSXIdentifier) {
      identifiers.push({ name: node.name, start: node.start });
    },
    JSXElement(node: ESTree.JSXElement) {
      if (nameOf(node) !== "Example") return;
      const named = node.openingElement.attributes.some((attribute) => attribute.type === "JSXAttribute" && attribute.name.type === "JSXIdentifier" && attribute.name.name === "code");
      if (!named) examples.push(node);
    },
  }).visit(parsed.program);
  // The file's own declarations, not exported: a page's exports are its examples and its Playground.
  const declarations: Declaration[] = [];
  for (const statement of parsed.program.body) {
    const names =
      statement.type === "FunctionDeclaration" && statement.id
        ? [statement.id.name]
        : statement.type === "VariableDeclaration"
          ? statement.declarations.flatMap((declarator) => (declarator.id.type === "Identifier" ? [declarator.id.name] : []))
          : statement.type === "TSTypeAliasDeclaration"
            ? [statement.id.name]
            : [];
    for (const name of names) declarations.push({ name, start: statement.start, end: statement.end, uses: namesIn(identifiers, statement.start, statement.end) });
  }
  const edits: { at: number; text: string }[] = [];
  for (const example of examples) {
    // What its children use: a constant its own props use, a width say, is the stage's, not the code's.
    const helpers = helpersOf(source, declarations, namesIn(identifiers, example.openingElement.end, example.end));
    const code = [...helpers, exampleSnippet(source, example)].join("\n\n");
    edits.push({ at: example.openingElement.name.end, text: ` code={${JSON.stringify(code)}}` });
  }
  let out = source;
  for (const { at, text } of edits.sort((a, b) => b.at - a.at)) out = out.slice(0, at) + text + out.slice(at);
  return out;
}
