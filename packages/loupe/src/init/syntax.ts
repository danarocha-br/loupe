import { createHash } from "node:crypto";
import ts from "typescript";

/** sha256 hex of a string. */
export function sha256(text: string): string {
  return createHash("sha256").update(text, "utf8").digest("hex");
}

/** Generated files are hashed with their line endings normalised to LF. */
export function fileHash(content: string): string {
  return sha256(content.replace(/\r\n?/g, "\n"));
}

export function parse(file: string, text: string): ts.SourceFile {
  const kind = file.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
  return ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, kind);
}

const printer = ts.createPrinter({ removeComments: true, newLine: ts.NewLineKind.LineFeed });

/** An inserted node reprinted without comments, parentheses or quote style, so only semantic edits change it. */
export function canonical(node: ts.Node, sf: ts.SourceFile): string {
  const strip: ts.TransformerFactory<ts.Node> = (context) => {
    const visit = (n: ts.Node): ts.Node => {
      if (ts.isParenthesizedExpression(n)) return visit(n.expression);
      if (ts.isStringLiteral(n)) return ts.factory.createStringLiteral(n.text);
      return ts.visitEachChild(n, visit, context);
    };
    return (root) => visit(root);
  };
  const result = ts.transform(node, [strip]);
  try {
    return printer.printNode(ts.EmitHint.Unspecified, result.transformed[0] as ts.Node, sf);
  } finally {
    result.dispose();
  }
}

export function unwrap(node: ts.Expression): ts.Expression {
  return ts.isParenthesizedExpression(node) ? unwrap(node.expression) : node;
}

export function hasDefaultModifier(node: ts.Node): boolean {
  const modifiers = ts.canHaveModifiers(node) ? ts.getModifiers(node) : undefined;
  return modifiers?.some((m) => m.kind === ts.SyntaxKind.DefaultKeyword) ?? false;
}

export function isIdentifier(node: ts.Node, name: string): boolean {
  return ts.isIdentifier(node) && node.text === name;
}

export function defaultExportAssignment(sf: ts.SourceFile): ts.ExportAssignment | undefined {
  return sf.statements.find((s): s is ts.ExportAssignment => ts.isExportAssignment(s) && !s.isExportEquals);
}

/** The first node, depth first, that passes `test`. */
export function findNode(root: ts.Node, test: (n: ts.Node) => boolean): ts.Node | undefined {
  let found: ts.Node | undefined;
  const visit = (n: ts.Node): void => {
    if (found) return;
    if (test(n)) found = n;
    else ts.forEachChild(n, visit);
  };
  visit(root);
  return found;
}

/** Every node that passes `test`, without looking inside one that does. */
export function findAll(root: ts.Node, test: (n: ts.Node) => boolean): ts.Node[] {
  const found: ts.Node[] = [];
  const visit = (n: ts.Node): void => {
    if (test(n)) found.push(n);
    else ts.forEachChild(n, visit);
  };
  visit(root);
  return found;
}

/** An import line as `canonical` prints it. */
export function canonicalImport(line: string): string {
  const sf = parse("import.ts", line);
  return canonical(sf.statements[0] as ts.Statement, sf);
}

/** The import declaration that brings `name` in from `from`, if any. */
export function findImport(sf: ts.SourceFile, name: string, from: string): ts.ImportDeclaration | undefined {
  return sf.statements.find(
    (s): s is ts.ImportDeclaration =>
      ts.isImportDeclaration(s) &&
      ts.isStringLiteral(s.moduleSpecifier) &&
      s.moduleSpecifier.text === from &&
      importsName(s, name),
  );
}

/** Whether any import in the file binds `name`. */
export function bindsName(sf: ts.SourceFile, name: string): boolean {
  return sf.statements.some((s) => ts.isImportDeclaration(s) && importsName(s, name));
}

function importsName(decl: ts.ImportDeclaration, name: string): boolean {
  const clause = decl.importClause;
  if (!clause) return false;
  if (clause.name?.text === name) return true;
  const bindings = clause.namedBindings;
  if (!bindings) return false;
  if (ts.isNamespaceImport(bindings)) return bindings.name.text === name;
  return bindings.elements.some((e) => e.name.text === name);
}

/**
 * Where a new import goes. A package's: before the first package import that sorts
 * after it, so a sorted block stays sorted; else after the last import, else
 * after any directive. Side-effect and relative imports are skipped. A relative import goes after the last import.
 * A CommonJS file has no import, so a `require` line goes after its directives. With none of these, the line goes at
 * the top. A `#!` line and a leading `// @ts-check` stay above it either way.
 */
export function insertImport(text: string, sf: ts.SourceFile, line: string, from: string): string {
  const imports = sf.statements.filter(ts.isImportDeclaration);
  const after = imports.find((s) => {
    if (from.startsWith(".") || !s.importClause || !ts.isStringLiteral(s.moduleSpecifier)) return false;
    const spec = s.moduleSpecifier.text;
    return !spec.startsWith(".") && spec > from;
  });
  if (after) {
    // Above the import's own comment lines, which belong to it.
    const own = lineStart(text, after.getStart(sf));
    let at = own;
    while (at > 0) {
      const previous = lineStart(text, at - 1);
      if (!/^\s*\/\//.test(text.slice(previous, at))) break;
      at = previous;
    }
    // Comments reaching the top of the file are its header, not the import's.
    if (at <= topOf(text)) at = own;
    return `${text.slice(0, at)}${line}\n${text.slice(at)}`;
  }
  const last = imports.at(-1) ?? directives(sf).at(-1);
  if (last) return `${text.slice(0, last.end)}\n${line}${text.slice(last.end)}`;
  const top = topOf(text);
  return `${text.slice(0, top)}${line}\n${text.slice(top)}`;
}

/** Below a `#!` line and a leading `// @ts-check` (or `@ts-nocheck`), which TypeScript reads only above all code: 0 without. */
function topOf(text: string): number {
  const pragma = ts.getLeadingCommentRanges(text, 0)?.filter((c) => /^\/\/\/?\s*@ts-(no)?check\b/.test(text.slice(c.pos, c.end))).at(-1);
  if (!pragma && !text.startsWith("#!")) return 0;
  return text.indexOf("\n", pragma?.end ?? 0) + 1;
}

function directives(sf: ts.SourceFile): ts.Statement[] {
  const found: ts.Statement[] = [];
  for (const s of sf.statements) {
    if (!ts.isExpressionStatement(s) || !ts.isStringLiteral(s.expression)) break;
    found.push(s);
  }
  return found;
}

export function lineStart(text: string, offset: number): number {
  return text.lastIndexOf("\n", offset - 1) + 1;
}

/** The whitespace that opens the line holding `offset`. */
export function indentAt(text: string, offset: number): string {
  const start = lineStart(text, offset);
  return /^[ \t]*/.exec(text.slice(start))?.[0] ?? "";
}
