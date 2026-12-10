// Lists as CSS writes them, comma-separated: a selector list's selectors (the explain layer's
// cascade, forced states' rewrite), a transition's durations and curves (the Part panel's Motion
// rows). Never shipped, nothing from Loupe.

/** A comma-separated list's items, split at its top-level commas: never at one inside parentheses, brackets or a string. */
export function listOf(text: string): string[] {
  const list: string[] = [];
  let depth = 0;
  let quote = "";
  let from = 0;
  for (let at = 0; at < text.length; at++) {
    const char = text[at] as string;
    if (quote) {
      if (char === "\\") at++;
      else if (char === quote) quote = "";
    } else if (char === '"' || char === "'") quote = char;
    else if (char === "(" || char === "[") depth++;
    else if (char === ")" || char === "]") depth--;
    else if (char === "," && depth === 0) {
      list.push(text.slice(from, at).trim());
      from = at + 1;
    }
  }
  list.push(text.slice(from).trim());
  return list;
}
