// The files the Part panel points into (the inspect plan's slice 5b; its tickets 05, point 2, and
// 06, points 1 and 5): each package's workbench hands the shell its `.css`, its `tokens.ts` and
// its components' `.tsx`, as Vite serves them, the primitives' as `@loupe/ui/workbench` gives them
// (`UI_SOURCES`, `ui-sources.ts`), and the panel finds lines in them: the line a token
// is written on in `tokens.ts`, the line a part's component is written on, and the explain layer
// (`explain/`) the line a literal's rule is. A row's token, a literal's source and the part's file
// open there in the editor, by Vite's own open-in-editor (`/__open-in-editor`), which the
// workbench's dev server resolves from the repository's root (`../../vite.ts`).
//
// Every path here is the repository's: `packages/ui/src/tokens.ts`. Never shipped, nothing from
// Loupe: the shell's alone.

import type { ComponentMeta, PropsFile } from "../../props-file.js";
import type { CssSource } from "./explain/index.js";
import type { Location } from "./explain/source.js";
import { kebab, type Part } from "./parts.js";

/**
 * Files a package gives the inspect view to point into, each as `import.meta.glob` gives it, keyed
 * by the path from the module the glob is written in. A workbench gives a list of them: the
 * primitives' (`UI_SOURCES`), and its own.
 */
export type InspectSources = {
  /** The folder the globs are written in, from the repository's root: `packages/ui/workbench/`. */
  from: string;
  /** The `.css` the surfaces' stylesheet is made of, read raw and at once: `import.meta.glob("../src/**\/*.css", { query: "?raw", import: "default", eager: true })`. */
  css?: Readonly<Record<string, string>>;
  /** The `tokens.ts` of a package whose tokens the surface declares, the same way. */
  tokens?: Readonly<Record<string, string>>;
  /** The components' `.tsx`, read raw once a part of theirs is pinned: the same glob, not eager. */
  code?: Readonly<Record<string, () => Promise<unknown>>>;
  /** The package's `workbench/props.json`, which `pnpm props` writes, read at once: `import.meta.glob("./props.json", { import: "default", eager: true })`. */
  props?: Readonly<Record<string, unknown>>;
};

/** The sources as the view reads them: every path the repository's. */
export type Sources = {
  css: readonly CssSource[];
  tokens: readonly CssSource[];
  /** Reads a component's file, by its path: undefined for a file the workbench didn't give. */
  code(file: string): Promise<string> | undefined;
  /** What the props files say of a component, by the file it is written in and its name: undefined for one no props file has. */
  props?(file: string, name: string): ComponentMeta | undefined;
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

/** Resolved once for each list a workbench gives: the explain layer keeps its index of the `.css` by the array's identity. */
const resolved = new WeakMap<readonly InspectSources[], Sources>();

/** A workbench's sources, every path made the repository's. */
export function resolveSources(given: readonly InspectSources[]): Sources {
  const known = resolved.get(given);
  if (known) return known;
  const files = (pick: (each: InspectSources) => Readonly<Record<string, string>> | undefined) =>
    given.flatMap((each) => Object.entries(pick(each) ?? {}).map(([path, text]) => ({ file: repoPath(each.from, path), text })));
  const code = new Map(given.flatMap((each) => Object.entries(each.code ?? {}).map(([path, read]) => [repoPath(each.from, path), read] as const)));
  const components = new Map<string, ComponentMeta>();
  for (const each of given) {
    for (const [path, file] of Object.entries(each.props ?? {})) {
      // `packages/ui/workbench/props.json` keys its modules from its package: `src/button/button.tsx`.
      const pkg = repoPath(each.from, path).replace(/workbench\/props\.json$/, "");
      for (const [module, { components: named }] of Object.entries((file as PropsFile).modules)) {
        for (const [name, meta] of Object.entries(named)) components.set(`${pkg}${module}#${name}`, meta);
      }
    }
  }
  const sources: Sources = {
    css: files((each) => each.css),
    tokens: files((each) => each.tokens),
    code: (file) => code.get(file)?.().then((text) => String(text)),
    props: (file, name) => components.get(`${file}#${name}`),
  };
  resolved.set(given, sources);
  return sources;
}

export type { Location };

/** A file's own name, without its folders: `chip-group.css`. */
export const fileName = (file: string): string => file.slice(file.lastIndexOf("/") + 1);

/** A token's kebab name as `tokens.ts` may key it in camel case: `body-strong` → `bodyStrong`. */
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
export function tokenLocation(token: string, files: readonly CssSource[]): Location | undefined {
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

/**
 * The line, from 1, a part is written on in its file's `text`: its component's declaration, or for
 * a part a component marks by an attribute (`Row › meta`), where the attribute is written, by its
 * name there (`Part.source`, a page's renaming aside). Undefined where neither is found.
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
