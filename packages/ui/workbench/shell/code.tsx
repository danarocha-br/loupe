// Code as the workbench shows it: coloured by what each token is, with its lines numbered, in a
// block with its language, its name and a button that copies it. The colours are a reading
// palette, not Loupe's: keywords in coral, strings in a pale blue, calls in lilac, numbers and
// props in blue, tags in green, comments in grey (`workbench.css`, `--tk-*`).
//
// The highlighter knows what the workbench shows: TSX (the examples' code, the `.md`s' Usage)
// and CSS. It reads the text once, left to right, and never parses it: a token it doesn't
// know is plain. The line numbers are drawn by CSS counters, so a reader who selects the code
// copies the code alone.

import { Fragment, type ReactNode, useEffect, useId, useState } from "react";

/** What a token is, as it is coloured. */
export type TokenKind = "keyword" | "string" | "number" | "comment" | "function" | "tag" | "attr" | "property" | "plain";

export type Token = { kind: TokenKind; text: string };

const KEYWORDS = new Set(
  "import export from default const let var function return await async new if else for of in while type interface extends implements as typeof keyof true false null undefined this void class switch case break throw try catch".split(" "),
);

/**
 * TSX, token by token. A tag's name and its attributes are known by the `<` before them, and
 * an element's children are text, but for the `{…}` in them, which is code again.
 */
function tsx(source: string): Token[] {
  const tokens: Token[] = [];
  let inTag = false;
  let closing = false;
  // What is open around this point, innermost last: an element, whose children are text, or a
  // `{…}` in children, which is code again, with the `{` open inside it. An element inside a
  // `{…}` opens children of its own, so the nesting goes as deep as the code does.
  const open: ({ kind: "element" } | { kind: "code"; braces: number })[] = [];
  let inValue = 0; // `{` open inside a tag, around an attribute's value
  let at = 0;
  const push = (kind: TokenKind, text: string) => tokens.push({ kind, text });
  while (at < source.length) {
    const rest = source.slice(at);
    const top = open.at(-1);
    const children = !inTag && top?.kind === "element";
    // A tag opens at `<` and a name, or `<>`: in children, or where a value starts (not `a < b`).
    const tag = inTag ? null : /^<(\/?)([A-Za-z][\w.]*|(?=>))/.exec(rest);
    if (tag && (children || !/[\w)\]]$/.test(source.slice(0, at).trimEnd()))) {
      push("plain", `<${tag[1]}`);
      if (tag[2]) push("tag", tag[2]);
      inTag = true;
      closing = tag[1] === "/";
      at += tag[0].length;
      continue;
    }
    if (children) {
      if (rest.startsWith("{")) {
        open.push({ kind: "code", braces: 1 });
        push("plain", "{");
        at += 1;
        continue;
      }
      const text = /^[^<{]+/.exec(rest);
      if (text) {
        push("plain", text[0]);
        at += text[0].length;
        continue;
      }
    }
    if (inTag && rest.startsWith("{")) inValue += 1;
    if (inTag && rest.startsWith("}")) inValue = Math.max(0, inValue - 1);
    if (inTag && inValue === 0 && rest.startsWith("/>")) {
      inTag = false;
      push("plain", "/>");
      at += 2;
      continue;
    }
    if (inTag && inValue === 0 && rest.startsWith(">")) {
      inTag = false;
      // A closing tag ends its element, and any `{…}` left open inside it.
      if (closing) {
        while (open.length > 0 && open.pop()?.kind !== "element") {}
      } else open.push({ kind: "element" });
      push("plain", ">");
      at += 1;
      continue;
    }
    if (!inTag && top?.kind === "code") {
      if (rest.startsWith("{")) top.braces += 1;
      if (rest.startsWith("}")) {
        top.braces -= 1;
        if (top.braces === 0) open.pop();
      }
    }
    const match =
      /^\/\/[^\n]*/.exec(rest) ??
      /^\/\*[\s\S]*?\*\//.exec(rest) ??
      /^"(?:\\.|[^"\\\n])*"/.exec(rest) ??
      /^'(?:\\.|[^'\\\n])*'/.exec(rest) ??
      /^`(?:\\.|[^`\\])*`/.exec(rest);
    if (match) {
      push(match[0].startsWith("/") ? "comment" : "string", match[0]);
      at += match[0].length;
      continue;
    }
    const number = /^\d[\d_]*(?:\.\d+)?/.exec(rest);
    if (number) {
      push("number", number[0]);
      at += number[0].length;
      continue;
    }
    const word = /^[A-Za-z_$][\w$]*/.exec(rest);
    if (word) {
      const text = word[0];
      const after = source.slice(at + text.length);
      if (inTag && inValue === 0) push("attr", text);
      else if (KEYWORDS.has(text)) push("keyword", text);
      else if (/^\s*\(/.test(after) || /^`/.test(after)) push("function", text);
      else push("plain", text);
      at += text.length;
      continue;
    }
    push("plain", source[at] as string);
    at += 1;
  }
  return tokens;
}

/** CSS, token by token: selectors outside a block, properties and their values inside one. */
function css(source: string): Token[] {
  const tokens: Token[] = [];
  let depth = 0;
  let at = 0;
  const push = (kind: TokenKind, text: string) => tokens.push({ kind, text });
  while (at < source.length) {
    const rest = source.slice(at);
    const match = /^\/\*[\s\S]*?\*\//.exec(rest) ?? /^"(?:\\.|[^"\\\n])*"/.exec(rest) ?? /^'(?:\\.|[^'\\\n])*'/.exec(rest);
    if (match) {
      push(match[0].startsWith("/") ? "comment" : "string", match[0]);
      at += match[0].length;
      continue;
    }
    const char = source[at] as string;
    if (char === "{") depth += 1;
    if (char === "}") depth = Math.max(0, depth - 1);
    const atRule = /^@[\w-]+/.exec(rest);
    if (atRule) {
      push("keyword", atRule[0]);
      at += atRule[0].length;
      continue;
    }
    if (depth === 0) {
      const selector = /^[^{}/@"']+/.exec(rest);
      if (selector) {
        push("tag", selector[0]);
        at += selector[0].length;
        continue;
      }
    } else {
      const property = /^(--)?[a-z-]+(?=\s*:)/.exec(rest);
      if (property && /[{;\s]$/.test(source.slice(0, at)) ) {
        push("property", property[0]);
        at += property[0].length;
        continue;
      }
      const call = /^[a-z-]+(?=\()/.exec(rest);
      if (call) {
        push("function", call[0]);
        at += call[0].length;
        continue;
      }
      const number = /^-?\d*\.?\d+(?:px|rem|em|ms|s|%|deg)?/.exec(rest);
      if (number && !/[\w-]$/.test(source.slice(0, at))) {
        push("number", number[0]);
        at += number[0].length;
        continue;
      }
    }
    push("plain", char);
    at += 1;
  }
  return tokens;
}

/** The code's tokens, in a language the highlighter knows; else one plain token. */
export function highlight(code: string, language: string | undefined): Token[] {
  if (language === "css") return css(code);
  if (language === "tsx" || language === "ts" || language === "jsx" || language === "js") return tsx(code);
  return [{ kind: "plain", text: code }];
}

/** Tokens as one line's spans. */
function spans(tokens: Token[]): ReactNode[] {
  return tokens.map((token, index) =>
    token.kind === "plain" ? (
      <Fragment key={index}>{token.text}</Fragment>
    ) : (
      <span key={index} className={`tk-${token.kind}`}>
        {token.text}
      </span>
    ),
  );
}

/** The tokens cut at their line breaks: a token across lines is split in two. */
function lines(tokens: Token[]): Token[][] {
  const found: Token[][] = [[]];
  for (const token of tokens) {
    const parts = token.text.split("\n");
    parts.forEach((part, index) => {
      if (index > 0) found.push([]);
      if (part !== "") (found.at(-1) as Token[]).push({ kind: token.kind, text: part });
    });
  }
  return found;
}

/** One line of code, coloured: the Playground's line a caller would write. */
export function CodeLine({ code }: { code: string }) {
  return <code className="wb-code-line">{spans(highlight(code, "tsx"))}</code>;
}

/**
 * Code's lines, coloured and numbered: a long line wraps under its own number. Each line keeps
 * its line break, so the block's text is the code as written.
 */
export function CodeLines({ code, language, label }: { code: string; language: string | undefined; label?: string }) {
  const rows = lines(highlight(code.replace(/\n$/, ""), language));
  return (
    <pre className="wb-code-lines" tabIndex={0} aria-label={label}>
      <code>
        {rows.map((line, index) => (
          <span key={index} className="wb-code-row">
            {spans(line)}
            {index < rows.length - 1 ? "\n" : null}
          </span>
        ))}
      </code>
    </pre>
  );
}

/** A language as its badge says it. */
const BADGES: Record<string, string> = { tsx: "TSX", ts: "TS", jsx: "JSX", js: "JS", css: "CSS", json: "{ }" };

/** Copies `code` on `copy()`, and says it did for a moment: `copied` is true for 1.6s after. */
export function useCopy(code: string): { copied: boolean; copy(): void } {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 1600);
    return () => clearTimeout(timer);
  }, [copied]);
  const copy = () => {
    navigator.clipboard?.writeText(code).then(
      () => setCopied(true),
      () => {},
    );
  };
  return { copied, copy };
}

/** Two sheets, the copy glyph, at `size` px. */
export const CopyGlyph = ({ size, stroke }: { size: number; stroke: number }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth={stroke} strokeLinejoin="round" aria-hidden="true" focusable="false">
    <rect x="5.5" y="5.5" width="8" height="8" rx="1.5" />
    <path d="M10.5 3.5v-.5A1.5 1.5 0 0 0 9 1.5H4A1.5 1.5 0 0 0 2.5 3v5A1.5 1.5 0 0 0 4 9.5h.5" />
  </svg>
);

/** Copies `code` from an icon button, and says so for a moment. */
export function CopyIconButton({ code, label }: { code: string; label: string }) {
  const { copied, copy } = useCopy(code);
  return (
    <button type="button" className="wb-code-copy" onClick={copy} aria-label={copied ? `${label} copied` : `Copy ${label}`} title={copied ? "Copied" : "Copy"}>
      {copied ? (
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
          <path d="m3.5 8.5 3 3 6-7" />
        </svg>
      ) : (
        <CopyGlyph size={16} stroke={1.5} />
      )}
    </button>
  );
}

/**
 * A block of code: a header with a fold, its language's badge, its name and where it lives, and
 * a copy button; under it, its lines. Folded, the header alone.
 */
export function CodeBlock({ code, language, name }: { code: string; language: string | undefined; name: string }) {
  const id = useId();
  const [open, setOpen] = useState(true);
  const badge = language ? (BADGES[language] ?? language.toUpperCase()) : undefined;
  return (
    <div className="wb-codeblock" data-open={open || undefined}>
      <div className="wb-codeblock-head">
        <button type="button" className="wb-codeblock-fold" aria-expanded={open} aria-controls={id} onClick={() => setOpen((now) => !now)}>
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
            <path d="m4 6 4 4 4-4" />
          </svg>
          {badge && (
            <span className="wb-codeblock-badge" data-language={language}>
              {badge}
            </span>
          )}
          <span className="wb-codeblock-name">{name}</span>
        </button>
        <CopyIconButton code={code} label={`${name}'s code`} />
      </div>
      <div id={id} className="wb-codeblock-body" hidden={!open}>
        <CodeLines code={code} language={language} label={`${name}'s code`} />
      </div>
    </div>
  );
}
