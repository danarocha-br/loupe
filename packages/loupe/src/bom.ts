// The byte order mark some editors save at the start of a UTF-8 file, Visual Studio and Notepad among them. Read as
// "utf8" it is the text's first character, U+FEFF. Node, npm, pnpm and TypeScript skip it; `JSON.parse` throws on
// it, and jsonc-parser reports it as an invalid symbol. So a file a person owns is parsed without it.
//
// A write keeps it. Loupe edits such a file in its own text, which still starts with the mark, and writes that
// text back whole: the mark is never dropped, and never written twice.

/** `text` without a byte order mark at its start. */
export function withoutBom(text: string): string {
  return text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
}

/** `JSON.parse` for the text of a file a person may have saved, which can start with a byte order mark. */
export function parseJsonText(text: string): unknown {
  return JSON.parse(withoutBom(text));
}
