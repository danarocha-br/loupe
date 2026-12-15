// Each token's description, read from the doc comment over its entry in a `tokens.ts`: what a
// Foundations page says of it. The files are plain objects, one line to a token (Save finds
// its lines the same way, `inspect/copy/tokens-source.ts`), so the text is read and not parsed.
//
// Never shipped, nothing from Loupe.

/** A token object of a `tokens.ts`, by its `const`'s name, and the custom property each of its keys becomes, without its `--`. */
export type TokenBlock = { object: string; property(key: string): string };

/** `bodyStrong` → `body-strong`: a key as a custom property writes it. */
export const kebab = (name: string): string => name.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);

/** `@loupe/ui`'s token objects. A colour and a shadow are described once, over their light value. */
export const UI_BLOCKS: readonly TokenBlock[] = [
  { object: "LIGHT_COLOR", property: (key) => key },
  { object: "LIGHT_SHADOW", property: (key) => key },
  { object: "TYPE", property: (key) => `font-${kebab(key)}` },
  { object: "SPACE", property: (key) => `space-${key}` },
  { object: "RADIUS", property: (key) => `radius-${key}` },
  { object: "HEIGHT", property: (key) => `height-${key}` },
  { object: "OPACITY", property: (key) => `opacity-${key}` },
  { object: "DURATION", property: (key) => `duration-${key}` },
  { object: "EASE", property: (key) => `ease-${key}` },
];

/** A `/** … *\/` comment's words, on one line. */
const words = (lines: readonly string[]) =>
  lines
    .join("\n")
    .replace(/^\s*\/\*\*/, "")
    .replace(/\*\/\s*$/, "")
    .split("\n")
    .map((line) => line.replace(/^\s*\*(?!\/)/, "").trim())
    .filter(Boolean)
    .join(" ");

/**
 * Each token's doc comment, by its custom property's name. A token with none has no entry. A
 * comment is the next entry's alone: a `//` line or a blank one may stand between them.
 */
export function tokenDocs(source: string, blocks: readonly TokenBlock[] = UI_BLOCKS): Map<string, string> {
  const docs = new Map<string, string>();
  const lines = source.split(/\r?\n/);
  let block: TokenBlock | undefined;
  let doc = "";
  for (let at = 0; at < lines.length; at++) {
    const line = lines[at] as string;
    if (!block) {
      const opened = /^(?:export )?const (\w+)\b.*\{$/.exec(line);
      if (opened) block = blocks.find(({ object }) => object === opened[1]);
      doc = "";
      continue;
    }
    if (line.startsWith("}")) block = undefined;
    else if (line.trimStart().startsWith("/**")) {
      const from = at;
      while (at < lines.length - 1 && !(lines[at] as string).includes("*/")) at++;
      doc = words(lines.slice(from, at + 1));
    } else {
      const entry = /^ {2}(?:"([\w-]+)"|([\w-]+))\s*:/.exec(line);
      if (!entry) continue;
      if (doc) docs.set(block.property((entry[1] ?? entry[2]) as string), doc);
      doc = "";
    }
  }
  return docs;
}
