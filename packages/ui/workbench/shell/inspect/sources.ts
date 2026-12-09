// The files the Part panel points into (the inspect plan's slice 5b; its tickets 05, point 2, and
// 06, points 1 and 5): each package's workbench hands the shell its `.css`, its `tokens.ts` and
// its components' `.tsx`, as Vite serves them, and the panel finds lines in them: the line a token
// is written on in `tokens.ts`, the line a part's component is written on, and the explain layer
// (`explain/`) the line a literal's rule is. A row's token, a literal's source and the part's file
// open there in the editor, by Vite's own open-in-editor (`/__open-in-editor`), which the
// workbench's dev server resolves from the repository's root (`../../vite.ts`).
//
// Every path here is the repository's: `packages/ui/src/tokens.ts`. Never shipped, nothing from
// Loupe: the shell's alone.

import type { CssSource } from "./explain/index.js";
import type { Part } from "./parts.js";

/**
 * What a package's workbench gives the inspect view to point into, each as `import.meta.glob`
 * gives it, keyed by the path from the module the glob is written in.
 */
export type InspectSources = {
  /** The folder the globs are written in, from the repository's root: `packages/ui/workbench/`. */
  from: string;
  /** The `.css` the stylesheet is made of, read raw and at once: `import.meta.glob("../src/**\/*.css", { query: "?raw", import: "default", eager: true })`. */
  css: Readonly<Record<string, string>>;
  /** The `tokens.ts` of every package whose tokens the surface declares, the same way. */
  tokens: Readonly<Record<string, string>>;
  /** The components' `.tsx`, read raw once a part of theirs is pinned: the same glob, not eager. */
  code: Readonly<Record<string, () => Promise<unknown>>>;
};

/** A file of the repository and its text. */
export type SourceFile = { file: string; text: string };

/** The sources as the view reads them: every path the repository's. */
export type Sources = {
  css: readonly CssSource[];
  tokens: readonly SourceFile[];
  /** Reads a component's file, by its path: undefined for a file the workbench didn't give. */
  code(file: string): Promise<string> | undefined;
};

/** A path from `from`, a folder of the repository, made the repository's own: `packages/ui/workbench/` and `../src/a.css` are `packages/ui/src/a.css`. */
export function repoPath(from: string, path: string): string {
  const parts: string[] = [];
  for (const segment of `${from}/${path}`.split("/")) {
    if (segment === "" || segment === ".") continue;
    if (segment === "..") parts.pop();
    else parts.push(segment);
  }
  return parts.join("/");
}

/** Resolved once for each object a workbench gives: the explain layer keeps its index of the `.css` by the array's identity. */
const resolved = new WeakMap<InspectSources, Sources>();

/** A workbench's sources, every path made the repository's. */
export function resolveSources(given: InspectSources): Sources {
  const known = resolved.get(given);
  if (known) return known;
  const files = (modules: Readonly<Record<string, string>>) => Object.entries(modules).map(([path, text]) => ({ file: repoPath(given.from, path), text }));
  const code = new Map(Object.entries(given.code).map(([path, read]) => [repoPath(given.from, path), read]));
  const sources: Sources = {
    css: files(given.css),
    tokens: files(given.tokens),
    code: (file) => code.get(file)?.().then((text) => String(text)),
  };
  resolved.set(given, sources);
  return sources;
}

/** Where something is written: a file of the repository and a line of it, from 1. */
export type Location = { file: string; line: number };

/** A file's own name, without its folders: `chip-group.css`. */
export const fileName = (file: string): string => file.slice(file.lastIndexOf("/") + 1);

/** `control` → `bodyStrong`'s kind of key: a custom property's name as `tokens.ts` keys it, `body-strong` → `bodyStrong`. */
const camel = (name: string) => name.replace(/-([a-z0-9])/g, (_, letter: string) => letter.toUpperCase());

/** The keys a token may be written under in `tokens.ts`, as its kebab name or its camel one, quoted or not. */
const keyLine = (key: string) => new RegExp(`^\\s*(?:"${key}"|'${key}'|${/^[A-Za-z_$][\w$]*$/.test(key) ? key : "(?!)"}|"${camel(key)}"|${camel(key)})\\s*:`);

/**
 * Where a token's value is written, as `tokens.ts` names its blocks: `space-lg` is `lg` in `SPACE`,
 * `font-control` is `control` in `TYPE`, a colour or a shadow its role in the light block, a
 * pattern's `map-hue-3` the line of `MAP_HUES`. Each candidate is a block and a key in it, or a
 * block alone, whose own line is the place.
 */
function candidates(token: string): { block: string; key?: string }[] {
  const scales: [string, string][] = [
    ["space-", "SPACE"],
    ["radius-", "RADIUS"],
    ["height-", "HEIGHT"],
    ["opacity-", "OPACITY"],
    ["ease-", "EASE"],
    ["font-", "TYPE"],
    ["peek-", "PEEK"],
  ];
  if (token === "loupe-px") return [{ block: "size" }];
  if (token === "duration-map") return [{ block: "MAP_DURATION" }];
  if (/^map-hue-\d+$/.test(token)) return [{ block: "MAP_HUES" }];
  const shadow = /^page-(.+)-shadow$/.exec(token);
  if (shadow) return [{ block: "PAGE_SHADOW", key: shadow[1] as string }];
  if (token.startsWith("duration-")) return [{ block: "DURATION", key: token.slice("duration-".length) }];
  if (token.startsWith("page-")) return [{ block: "PAGE", key: token.slice("page-".length) }];
  const scale = scales.find(([prefix]) => token.startsWith(prefix));
  if (scale) return [{ block: scale[1], key: token.slice(scale[0].length) }];
  // A role: its colour, else its shadow, in the light block, where every role is written first.
  return [
    { block: "LIGHT_COLOR", key: token },
    { block: "LIGHT_SHADOW", key: token },
  ];
}

/** The line, from 1, a token's value is written on in one of `files`, or undefined where none writes it. */
export function tokenLocation(token: string, files: readonly SourceFile[]): Location | undefined {
  for (const { block, key } of candidates(token)) {
    for (const { file, text } of files) {
      const lines = text.split("\n");
      const start = lines.findIndex((line) => new RegExp(`^(?:export\\s+)?const\\s+${block}\\b`).test(line));
      if (start < 0) continue;
      if (key === undefined) return { file, line: start + 1 };
      const matcher = keyLine(key);
      for (let at = start + 1; at < lines.length && !/^\S/.test(lines[at] as string); at++) {
        if (matcher.test(lines[at] as string)) return { file, line: at + 1 };
      }
    }
  }
  return undefined;
}

/** `FoldTrigger` as its attributes spell it: `fold-trigger`. */
const kebab = (name: string) => name.replace(/([a-z0-9])([A-Z])/g, "$1-$2").toLowerCase();

/**
 * The line, from 1, a part is written on in its file's `text`: its component's declaration, or for
 * a part a component marks by an attribute (`Row › meta`), where the attribute is written. Undefined
 * where neither is found: a part the page renamed.
 */
export function partLine(part: Pick<Part, "name">, text: string): number | undefined {
  const lines = text.split("\n");
  const [owner, mark] = part.name.split(" › ") as [string, string | undefined];
  const found = mark
    ? lines.findIndex((line) => line.includes(`data-${kebab(owner)}-${mark}`) || new RegExp(`data-part=\\{?["']${mark}["']`).test(line))
    : lines.findIndex((line) => new RegExp(`^\\s*(?:export\\s+)?(?:default\\s+)?(?:function|const|let|class)\\s+${owner}\\b`).test(line));
  return found < 0 ? undefined : found + 1;
}

/**
 * Opens `file` at `line` in the reader's editor, through the dev server's open-in-editor. Resolves
 * once the server has it, rejects where there is no server to ask.
 */
export async function openInEditor({ file, line }: Location): Promise<void> {
  const response = await fetch(`/__open-in-editor?file=${encodeURIComponent(`${file}:${line}`)}`);
  if (!response.ok) throw new Error(`The dev server couldn't open ${file}.`);
}
