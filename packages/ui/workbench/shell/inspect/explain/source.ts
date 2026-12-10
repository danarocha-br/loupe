// Where a rule is written: its file and the line of the declaration that gave a value. The CSSOM
// has no source positions, so they come from the `.css` files themselves, as Vite serves them
// (`import.meta.glob("…/*.css", { query: "?raw" })`, which the caller hands over as `CssSource`s).
//
// A file is parsed twice: by the browser, into the same kind of rule the surface holds, and by a
// small scanner that knows only braces, strings and comments, for each rule's line and each
// declaration's. The two lists must agree rule for rule, or the file is left out: the browser
// drops a rule it can't parse, and a count that differs would put every line after it wrong. A live
// rule is then found by what it is, its conditions and its serialized text (the browser's own
// canonical form on both sides), and named only when exactly one rule in the sources is that. A
// rule in two files, a file that didn't line up, a rule written in TypeScript (the ground's, UI
// SDK's): no file, and the caller says "source unclear". Never a guess.

import { unforced } from "../states/rewrite.js";
import { collect, type Entry } from "./cascade.js";

/** A source file as Vite serves it, a `.css` or a `tokens.ts`: its path, and its text. */
export type CssSource = { file: string; text: string };

/**
 * A glob's result, `{ "../../src/button/button.css": "…" }`, as sources: the path kept as the
 * glob gave it, less the `../` and `./` that only say where the importing module sits.
 */
export function cssSources(modules: Readonly<Record<string, string>>): CssSource[] {
  return Object.entries(modules).map(([path, text]) => ({ file: path.replace(/^(?:\.{1,2}\/)+/, ""), text }));
}

/** A rule's place in a file: where it starts, and the line each of its declarations starts on, by lowercase property name. */
type Scanned = { line: number; declarations: ReadonlyMap<string, number> };

/** At-rules whose blocks hold rules the browser lists; every other block's content is no style rule of its own. */
const RULE_BLOCKS = new Set(["media", "supports", "layer", "container", "scope", "starting-style"]);

/**
 * The style rules of a stylesheet's text, in order, each with its lines. It reads braces, strings,
 * comments and parentheses and nothing more, so it counts a rule the browser would drop: the
 * caller checks the count.
 */
export function scan(text: string): Scanned[] {
  type Frame = { kind: "rules" | "declarations" | "skip"; rule?: { line: number; declarations: Map<string, number> } };
  const found: Scanned[] = [];
  const stack: Frame[] = [{ kind: "rules" }];
  let line = 1;
  let buffer = "";
  /** The line the buffer's first character that isn't a space was written on. */
  let from = 0;
  let depth = 0;
  let quote = "";

  /** A declaration ends: its name and the line it began on. */
  const declare = (frame: Frame) => {
    const colon = buffer.indexOf(":");
    if (frame.kind === "declarations" && colon > 0) frame.rule?.declarations.set(buffer.slice(0, colon).trim().toLowerCase(), from);
  };

  for (let at = 0; at < text.length; at++) {
    const char = text[at] as string;
    const top = stack[stack.length - 1] as Frame;
    if (char === "\n") line++;
    if (quote) {
      buffer += char;
      if (char === "\\") {
        // An escaped newline in a string is still a line.
        const escaped = text[++at] ?? "";
        if (escaped === "\n") line++;
        buffer += escaped;
      }
      else if (char === quote) quote = "";
      continue;
    }
    if (char === "/" && text[at + 1] === "*") {
      const end = text.indexOf("*/", at + 2);
      const comment = text.slice(at, end < 0 ? text.length : end + 2);
      line += comment.split("\n").length - 1;
      at += comment.length - 1;
      continue;
    }
    if (char === '"' || char === "'") quote = char;
    else if (char === "(") depth++;
    else if (char === ")") depth--;
    if (depth > 0 || quote || (char !== "{" && char !== "}" && char !== ";")) {
      if (buffer.trim() === "" && char.trim() !== "") from = line;
      buffer += char;
      continue;
    }
    if (char === ";") declare(top);
    else if (char === "{") {
      const prelude = buffer.trim();
      if (top.kind !== "rules") stack.push({ kind: "skip" });
      else if (prelude.startsWith("@")) stack.push({ kind: RULE_BLOCKS.has(/^@([\w-]+)/.exec(prelude)?.[1]?.toLowerCase() ?? "") ? "rules" : "skip" });
      else {
        const rule = { line: from, declarations: new Map<string, number>() };
        found.push(rule);
        stack.push({ kind: "declarations", rule });
      }
    } else {
      declare(top);
      if (stack.length > 1) stack.pop();
    }
    buffer = "";
    from = line;
  }
  return found;
}

/** What a live rule and a source's rule have in common when they are the same: their conditions and their text. */
// A rule of a surface held in a forced state (`../states/rewrite.ts`) is found as the rule it was written as.
const fingerprint = ({ chain, rule }: Entry) => `${chain.join(" ")} ${unforced(rule.cssText)}`;

/** Where a rule is: the file, and the line of the declaration. */
export type Location = { file: string; line: number };

/** The rules of a set of files, found by what they are. */
export type Index = {
  /**
   * The file and line of the declaration that set `names` last in the rule that is `entry`, and the
   * name it is written by there; or null where it is none, or many, or unlined.
   */
  locate(entry: Entry, names: readonly string[]): (Location & { name: string }) | null;
};

type Written = { file: string; scanned: Scanned };

/** Indexes `sources`, each parsed by `view`'s browser; a file whose rules the scanner doesn't count the same is left out. */
export function indexSources(sources: readonly CssSource[], view: Window & typeof globalThis): Index {
  const byText = new Map<string, Written[]>();
  for (const { file, text } of sources) {
    const sheet = new view.CSSStyleSheet();
    sheet.replaceSync(text);
    const entries = collect([sheet], view).entries;
    const scanned = scan(text);
    if (entries.length !== scanned.length) continue;
    entries.forEach((entry, at) => {
      const key = fingerprint(entry);
      byText.set(key, [...(byText.get(key) ?? []), { file, scanned: scanned[at] as Scanned }]);
    });
  }
  return {
    locate(entry, names) {
      const same = byText.get(fingerprint(entry));
      if (same?.length !== 1) return null;
      const { file, scanned } = same[0] as Written;
      // The last declaration of the property, or of a shorthand that sets it, is the one that won.
      const lines = names.flatMap((name) => {
        const line = scanned.declarations.get(name);
        return line === undefined ? [] : [{ name, line }];
      });
      const last = lines.reduce<{ name: string; line: number } | undefined>((won, next) => (won === undefined || next.line > won.line ? next : won), undefined);
      return last ? { file, ...last } : null;
    },
  };
}
