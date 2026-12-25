// The byte order mark some editors save at the start of a UTF-8 file, Visual Studio and Notepad among them. Read as
// "utf8" it is the text's first character, U+FEFF. Node, npm, pnpm and TypeScript skip it; `JSON.parse` throws on
// it, and jsonc-parser reports it as an invalid symbol and indents an edit as if it were text. So a file a person
// owns is parsed, and edited, without it.
//
// A write keeps it. Where Loupe edits such a file, it takes the mark off, edits the rest as it edits a file saved
// without one, and puts the mark back: it is never dropped, and never written twice.

/** The byte order mark, as text read as "utf8" starts with it. */
export const BOM = "\uFEFF";

/** `text` without a byte order mark at its start. */
export function withoutBom(text: string): string {
  return text.startsWith(BOM) ? text.slice(BOM.length) : text;
}

/** `JSON.parse` for the text of a file a person may have saved, which can start with a byte order mark. */
export function parseJsonText(text: string): unknown {
  return JSON.parse(withoutBom(text));
}
