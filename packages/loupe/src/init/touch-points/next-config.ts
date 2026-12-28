// The app's Next config: withLoupe, imported from the Product layer and wrapped
// around the exported config, outermost. An ES module or TypeScript config imports
// it and wraps `export default`; a CommonJS one requires it and wraps `module.exports =`.

import ts from "typescript";
import type { LayerPlace } from "../../layer-place.js";
import {
  bindsName,
  canonical,
  canonicalImport,
  defaultExportAssignment,
  findAll,
  findImport,
  findNode,
  hasDefaultModifier,
  insertImport,
  isIdentifier,
  parse,
  unwrap,
} from "../syntax.js";
import type { TouchPoint } from "../touch-points.js";
import { asideFromBom, type Candidates, cut, lines, type Range, revertToCandidate } from "./shared.js";

const isWithLoupeCall = (n: ts.Node) => ts.isCallExpression(n) && isIdentifier(n.expression, "withLoupe");

/** The touch point in `file`, the app's next.config. */
export function nextConfig(file: string, place: LayerPlace): TouchPoint {
  const { nextEntry } = place;
  const nextImport = `import { withLoupe } from "${nextEntry}";`;
  const nextRequire = `const { withLoupe } = require("${nextEntry}");`;
  const tp: TouchPoint = {
    id: "next-config",
    role: "imports-layer",
    file,
    applyByHand(text) {
      // Only a single app's step has the CommonJS form: what a workspace install prints stays as it was.
      const required = place.kind === "folder" && text !== undefined && isCommonJs(file, text);
      return [
        `In ${file}, import withLoupe:`,
        `  ${required ? nextRequire : nextImport}`,
        `and make it the outermost wrapper of the ${required ? "exported config" : "default export"}:`,
        `  ${required ? "module.exports =" : "export default"} withLoupe(<your config>);`,
      ];
    },
    revertByHand: `remove the withLoupe import and unwrap the ${place.kind === "folder" ? "exported config" : "default export"}: withLoupe(<your config>) becomes <your config>`,
    find(text) {
      const sf = parse(file, text);
      const commonJs = isCommonJs(file, text);
      const imp = importOf(sf, commonJs, nextEntry);
      const call = findNode(sf, isWithLoupeCall);
      if (!imp && !call) return undefined;
      const exported = commonJs ? moduleExports(sf)[0]?.right : defaultExportAssignment(sf)?.expression;
      const outer = exported ? unwrap(exported) : undefined;
      const exact =
        imp !== undefined &&
        canonical(imp, sf) === canonicalImport(commonJs ? nextRequire : nextImport) &&
        outer !== undefined &&
        outer === call &&
        ts.isCallExpression(outer) &&
        outer.arguments.length === 1;
      // Only the wrapper is Loupe's: its argument is the app's config and may change freely.
      const wrapper = call && ts.isCallExpression(call) ? `withLoupe(${call.arguments.length} argument${call.arguments.length === 1 ? "" : "s"})` : "";
      const found = { canonical: `${imp ? canonical(imp, sf) : ""}\n${wrapper}${call && call === outer ? ", outermost" : ""}`, exact };
      // Loupe 0.2.1 and earlier read neither the `require` nor `module.exports`, so a hand-wrapped CommonJS config was hashed without them.
      return commonJs ? { ...found, aliases: () => [`\n${wrapper}`] } : found;
    },
    apply(text) {
      if (text === undefined) return { unexpected: `${file} doesn't exist.` };
      const sf = parse(file, text);
      if (bindsName(sf, "withLoupe") || declaresName(sf, "withLoupe")) return { unexpected: `${file} already imports a withLoupe.` };
      const commonJs = isCommonJs(file, text);
      const expr = commonJs ? onlyModuleExports(sf) : onlyDefaultExport(sf);
      if (!expr) {
        return {
          unexpected: commonJs
            ? `${file} doesn't set its config in one top-level \`module.exports = <expression>\`.`
            : `${file} doesn't have exactly one \`export default <expression>\`.`,
        };
      }
      const value = unwrap(expr);
      if (ts.isArrowFunction(value) || ts.isFunctionExpression(value)) {
        return { unexpected: `${file} exports a function, not a config object.` };
      }
      const start = expr.getStart(sf);
      const wrapped = `${text.slice(0, start)}withLoupe(${text.slice(start, expr.end)})${text.slice(expr.end)}`;
      const withImport = insertImport(wrapped, parse(file, wrapped), commonJs ? nextRequire : nextImport, nextEntry);
      return { text: withImport, summary: `wrapped the ${commonJs ? "exported config" : "default export"} in withLoupe` };
    },
    revert(text) {
      return revertToCandidate(tp, text, candidates(file, text, nextEntry), `unwrapped the ${isCommonJs(file, text) ? "exported config" : "default export"} and removed the withLoupe import`);
    },
  };
  return asideFromBom(tp);
}

/**
 * Whether a config is CommonJS by what it is written in. A `.js` one with neither an `import` nor an `export` can be
 * nothing else that exports a config, whatever the app's package.json says.
 */
function isCommonJs(file: string, text: string): boolean {
  return file.endsWith(".js") && !ts.isExternalModule(parse(file, text));
}

/** The statement that brings `withLoupe` in from `nextEntry`: an import, or in a CommonJS config a `require`. */
function importOf(sf: ts.SourceFile, commonJs: boolean, nextEntry: string): ts.Statement | undefined {
  if (!commonJs) return findImport(sf, "withLoupe", nextEntry);
  return sf.statements.find((s) => {
    if (!ts.isVariableStatement(s) || !declares(s, "withLoupe")) return false;
    const [only, ...others] = s.declarationList.declarations;
    const from = only?.initializer;
    if (others.length > 0 || !from || !ts.isCallExpression(from) || !isIdentifier(from.expression, "require")) return false;
    const [entry] = from.arguments;
    return entry !== undefined && ts.isStringLiteral(entry) && entry.text === nextEntry;
  });
}

/** Whether a top-level statement other than an import declares `name`, so an import of it would be a second one. */
function declaresName(sf: ts.SourceFile, name: string): boolean {
  return sf.statements.some((s) => declares(s, name));
}

function declares(statement: ts.Statement, name: string): boolean {
  if (ts.isFunctionDeclaration(statement) || ts.isClassDeclaration(statement)) return statement.name?.text === name;
  const binds = (n: ts.BindingName): boolean =>
    ts.isIdentifier(n) ? n.text === name : n.elements.some((e) => ts.isBindingElement(e) && binds(e.name));
  return ts.isVariableStatement(statement) && statement.declarationList.declarations.some((d) => binds(d.name));
}

/** The value of the file's one default export, when it is written `export default <expression>`. */
function onlyDefaultExport(sf: ts.SourceFile): ts.Expression | undefined {
  const assignments = sf.statements.filter((s): s is ts.ExportAssignment => ts.isExportAssignment(s) && !s.isExportEquals);
  const otherDefaults = sf.statements.some(
    (s) =>
      hasDefaultModifier(s) ||
      (ts.isExportDeclaration(s) &&
        s.exportClause !== undefined &&
        ts.isNamedExports(s.exportClause) &&
        s.exportClause.elements.some((e) => e.name.text === "default")),
  );
  return assignments.length === 1 && !otherDefaults ? assignments[0]?.expression : undefined;
}

const isModuleExports = (n: ts.Node) =>
  (ts.isPropertyAccessExpression(n) && isIdentifier(n.expression, "module") && n.name.text === "exports") ||
  (ts.isElementAccessExpression(n) && isIdentifier(n.expression, "module"));

/** `exports` as a value: not a property's name, as in `config.exports` or `{ exports: … }`. */
const isBareExports = (n: ts.Node) =>
  isIdentifier(n, "exports") &&
  !(ts.isPropertyAccessExpression(n.parent) && n.parent.name === n) &&
  !(ts.isPropertyAssignment(n.parent) && n.parent.name === n);

/** Every top-level `module.exports = <expression>`. */
function moduleExports(sf: ts.SourceFile): ts.BinaryExpression[] {
  return sf.statements.flatMap((s) => {
    const e = ts.isExpressionStatement(s) ? s.expression : undefined;
    const assigns = e && ts.isBinaryExpression(e) && e.operatorToken.kind === ts.SyntaxKind.EqualsToken && isModuleExports(e.left);
    return assigns ? [e] : [];
  });
}

/**
 * The value of a CommonJS config's one `module.exports = <expression>`. None when the file names its exports anywhere
 * else: withLoupe returns a function, so what is added to or read from them would no longer be the config.
 */
function onlyModuleExports(sf: ts.SourceFile): ts.Expression | undefined {
  const [assignment] = moduleExports(sf);
  const mentions = findAll(sf, (n) => isModuleExports(n) || isBareExports(n));
  return mentions.length === 1 ? assignment?.right : undefined;
}

function candidates(file: string, text: string, nextEntry: string): Candidates {
  const sf = parse(file, text);
  const imp = importOf(sf, isCommonJs(file, text), nextEntry);
  const calls = findAll(sf, isWithLoupeCall);
  const call = calls[0];
  if (!imp || calls.length !== 1 || !call || !ts.isCallExpression(call) || call.arguments.length !== 1) {
    return { manual: "withLoupe isn't one call with one argument, as loupe init wrote it" };
  }
  const arg = call.arguments[0] as ts.Expression;
  const importRange = lines(text, imp.getStart(sf), imp.end);
  const callRange: Range = [call.getStart(sf), call.end];
  // Everything between the parentheses as written, then the bare argument.
  const between = cut(text, [importRange, callRange], ["", text.slice(call.arguments.pos, call.arguments.end)]);
  const bare = cut(text, [importRange, callRange], ["", text.slice(arg.getStart(sf), arg.end)]);
  // An import put in after a statement brought the newline above it. What follows on its line, a comment say, was that statement's.
  const start = imp.getStart(sf);
  const afterStatement = cut(text, [[text[start - 1] === "\n" ? start - 1 : start, imp.end], callRange], ["", text.slice(call.arguments.pos, call.arguments.end)]);
  return { candidates: [between, bare, afterStatement], fallback: between };
}
