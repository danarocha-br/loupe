// `PageProps` and `LayoutProps`, the global types Next.js writes into `.next` for a route's props, given to the checker
// from the app's folders instead. Neither `.next` nor the `next-env.d.ts` beside it is committed, so what a machine has
// of them, all of the routes, some or none, must not change the output.

import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import type * as tsm from "ts-morph";
import { isDir } from "../compat/repo.js";
import { compare } from "./sources.js";

/** The first line of a file Next.js generates its types in, whole: the repo's own may begin much like it. */
const GENERATED =
  /^\/\/ (This file is generated automatically by Next\.js( with experimental\.strictRouteTypes)?|Type definitions for Next\.js (cacheLife configs|environment variables|root params \(next\/root-params\)))\r?\n/;

/** Next's package stand-in for `.next/types/root-params.d.ts`: a bare module, typed as `any`. */
const ROOT_PARAMS_PLACEHOLDER = /^\/\/ The actual types are generated into \.next\/types\/root-params\.d\.ts/;

/** What `next-env.d.ts` brings in besides the route types: Next.js's own globals, and the type of an imported image. */
const NEXT_ENV = ["next", "next/image-types/global"].map((types) => `/// <reference types="${types}" />\n`).join("");

/** Next.js's `pageExtensions` when the config does not set them. */
const DEFAULT_PAGE_EXTENSIONS = ["tsx", "ts", "jsx", "js"];

/** Next.js's config files, in the order it loads them. */
const CONFIG_FILES = ["next.config.js", "next.config.mjs", "next.config.ts", "next.config.mts"];

/** Has `project` read each file of types Next.js generated as one with nothing in it. Before any file is added to it. */
export function ignoreNextTypes(project: tsm.Project): void {
  const disk = project.getFileSystem();
  const read = disk.readFileSync.bind(disk);
  disk.readFileSync = (file, encoding) => {
    const text = read(file, encoding);
    // The package stand-in types `next/root-params` as `any`, which a later declaration cannot narrow.
    return GENERATED.test(text) || ROOT_PARAMS_PLACEHOLDER.test(text) ? "export {};\n" : text;
  };
}

/** Adds the route types to `project`, whose app is at `root`: except one the repo declares itself. In memory only. */
export function addRouteTypes(ns: typeof tsm, project: tsm.Project, root: string): void {
  const declared = globalTypes(ns, project);
  const extensions = pageExtensionsOf(root);
  const types = Object.entries(routeTypes(slotsOf(root, extensions))).flatMap(([name, text]) => (declared.has(name) ? [] : [text]));
  const rootParams = declaresRootParams(project) ? "" : rootParamsModule(root, extensions);
  const text = `${NEXT_ENV}export {};\n${PARAMS}\n${rootParams}declare global {\n${types.join("\n")}\n}\n`;
  project.createSourceFile(path.join(root, "loupe-next-route-types.d.ts"), text, { overwrite: true });
}

/** A route's params, read from the route itself: `[id]` is a string, `[...slug]` some, `[[...slug]]` some or none. */
const PARAMS = [
  "type Params<Route> = Route extends `${infer Segment}/${infer Rest}` ? Param<Segment> & Params<Rest> : Param<Route>;",
  "type Param<Segment> =",
  "  Segment extends `${string}[[...${infer Name}]]${string}` ? { [Key in Name]?: string[] }",
  "  : Segment extends `${string}[...${infer Name}]${string}` ? { [Key in Name]: string[] }",
  "  : Segment extends `${string}[${infer Name}]${string}` ? { [Key in Name]: string }",
  "  : {};",
].join("\n");

/** As Next.js declares them, for any route. A layout takes each of its parallel routes' slots too. */
function routeTypes(slots: Map<string, Set<string>>): Record<"PageProps" | "LayoutProps", string> {
  const union = (names: Set<string>) => [...names].sort(compare).map((name) => JSON.stringify(name)).join(" | ");
  const map = [...slots].map(([route, names]) => `${JSON.stringify(route)}: ${union(names)};`).join(" ");
  const params = "params: Promise<Params<Route>>;";
  return {
    PageProps: `interface PageProps<Route extends string> { ${params} searchParams: Promise<Record<string, string | string[] | undefined>>; }`,
    LayoutProps:
      `type LayoutProps<Route extends string> = { ${params} children: import("react").ReactNode } & ` +
      `{ [Slot in Route extends keyof { ${map} } ? { ${map} }[Route] : never]: import("react").ReactNode };`,
  };
}

/** Whether the project's own files declare `next/root-params`, as a repo may beside Next's stand-in. */
function declaresRootParams(project: tsm.Project): boolean {
  return project.getSourceFiles().some((file) => file.getModules().some((module) => module.getName().replaceAll(/['"]/g, "") === "next/root-params"));
}

/** The `PageProps` and `LayoutProps` the project's own files declare for every file, as an app may have before Next.js 15.5. */
function globalTypes(ns: typeof tsm, project: tsm.Project): Set<string> {
  const names = new Set<string>();
  const isRouteType = (name: string) => name === "PageProps" || name === "LayoutProps";
  for (const file of project.getSourceFiles()) {
    if (!/\b(Page|Layout)Props\b/.test(file.getFullText())) continue;
    const scopes = ns.ts.isExternalModule(file.compilerNode)
      ? file.getModules().filter((module) => module.getDeclarationKind() === ns.ModuleDeclarationKind.Global)
      : [file];
    for (const scope of scopes) {
      for (const type of [...scope.getInterfaces(), ...scope.getTypeAliases()]) {
        if (isRouteType(type.getName())) names.add(type.getName());
      }
    }
  }
  return names;
}

/**
 * The names of each layout route's slots, as Next.js finds them: of a `page`, `route`, `default` or metadata file, the
 * last `@slot` folder above it is a slot of the route that folder is in. A `_private` folder holds none. The file may
 * end in whatever the app's `pageExtensions` say, `.page.tsx` or `.mdx`.
 */
function slotsOf(root: string, extensions: readonly string[]): Map<string, Set<string>> {
  const slots = new Map<string, Set<string>>();
  const walk = (dir: string, folders: string[]) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (entry.isDirectory()) {
        if (!entry.name.startsWith("_")) walk(path.join(dir, entry.name), [...folders, entry.name]);
        continue;
      }
      const at = folders.map(isSlot).lastIndexOf(true);
      if (at === -1 || !isSlotFile(folders, entry.name, extensions)) continue;
      // A route's path leaves out its slots, and its `(group)` folders.
      const route = `/${folders.slice(0, at).filter((folder) => !folder.startsWith("@") && !/^\(.*\)$/.test(folder)).join("/")}`;
      slots.set(route, (slots.get(route) ?? new Set()).add((folders[at] as string).slice(1)));
    }
  };
  const app = appDirOf(root);
  if (app !== undefined) walk(app, []);
  return slots;
}

/** `children` is the layout's own, whatever folder is named for it. */
const isSlot = (folder: string) => folder.startsWith("@") && folder !== "@children";

/** Next.js reads `src/app` only where there is no `app`. */
function appDirOf(root: string): string | undefined {
  return ["app", "src/app"].map((folder) => path.join(root, folder)).find(isDir);
}

function isSlotFile(folders: string[], name: string, extensions: readonly string[]): boolean {
  return ["page", "route", "default"].some((base) => extensions.some((ext) => name === `${base}.${ext}`)) || isMetadataFile(folders, name, extensions);
}

/**
 * A metadata file Next.js collects as an app route, so a slot that holds only one still exists. Root-only names
 * (`robots`, `manifest`, `favicon`) count only at the app root, as Next.js matches them.
 */
function isMetadataFile(folders: string[], name: string, extensions: readonly string[]): boolean {
  const page = extensions.map((ext) => ext.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|");
  if (folders.length === 0) {
    if (name === "favicon.ico") return true;
    if (new RegExp(`^robots\\.(?:txt|${page})$`).test(name)) return true;
    if (new RegExp(`^manifest\\.(?:json|webmanifest|${page})$`).test(name)) return true;
  }
  if (new RegExp(`^sitemap\\.(?:xml|${page})$`).test(name)) return true;
  const image = (base: string, staticExts: string) => new RegExp(`^${base}\\d?\\.(?:${staticExts}|${page})$`).test(name);
  return (
    image("icon", "ico|jpg|jpeg|png|svg") ||
    image("apple-icon", "jpg|jpeg|png") ||
    image("opengraph-image", "jpg|jpeg|png|gif") ||
    image("twitter-image", "jpg|jpeg|png|gif")
  );
}

function pageExtensionsOf(root: string): string[] {
  const file = CONFIG_FILES.map((name) => path.join(root, name)).find((candidate) => existsSync(candidate));
  if (file === undefined) return DEFAULT_PAGE_EXTENSIONS;
  const match = /pageExtensions\s*:\s*\[([^\]]*)\]/.exec(readFileSync(file, "utf8"));
  if (match === null) return DEFAULT_PAGE_EXTENSIONS;
  const found = [...(match[1] ?? "").matchAll(/['"]([^'"]+)['"]/g)].map((part) => part[1] as string);
  return found.length > 0 ? found : DEFAULT_PAGE_EXTENSIONS;
}

/**
 * `declare module "next/root-params"` from the root layouts' dynamic params, as Next.js writes it into `.next`. A
 * param missing from some root layout can be `undefined`.
 */
function rootParamsModule(root: string, extensions: readonly string[]): string {
  const layouts = layoutRoutes(root, extensions);
  const routes = [...layouts];
  const roots = routes.filter((route) => !routes.some((other) => other !== route && (other === "/" || route.startsWith(`${other}/`))));
  if (roots.length === 0) return "";
  const params = new Map<string, Set<string>>();
  for (const route of roots) {
    for (const [name, types] of paramsOf(route)) {
      const info = params.get(name) ?? new Set<string>();
      for (const type of types) info.add(type);
      params.set(name, info);
    }
  }
  for (const [name, info] of params) {
    if (roots.some((route) => !paramsOf(route).has(name))) info.add("undefined");
  }
  const order = ["string", "string[]", "undefined"];
  const exports = [...params]
    .sort(([a], [b]) => compare(a, b))
    .flatMap(([name, info]) => {
      if (!/^[$A-Z_a-z][$\w]*$/.test(name)) return [];
      return [`  export function ${name}(): Promise<${order.filter((type) => info.has(type)).join(" | ")}>;`];
    });
  return exports.length === 0 ? "" : `declare module "next/root-params" {\n${exports.join("\n")}\n}\n`;
}

function layoutRoutes(root: string, extensions: readonly string[]): Set<string> {
  const routes = new Set<string>();
  const walk = (dir: string, folders: string[]) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (entry.isDirectory()) {
        if (!entry.name.startsWith("_")) walk(path.join(dir, entry.name), [...folders, entry.name]);
        continue;
      }
      if (!extensions.some((ext) => entry.name === `layout.${ext}`)) continue;
      const parts = folders.filter((folder) => !folder.startsWith("@") && !/^\(.*\)$/.test(folder));
      routes.add(`/${parts.join("/")}`);
    }
  };
  const app = appDirOf(root);
  if (app !== undefined) walk(app, []);
  return routes;
}

function paramsOf(route: string): Map<string, string[]> {
  const params = new Map<string, string[]>();
  for (const segment of route.split("/")) {
    const optional = /^\[\[\.\.\.([^\]]+)\]\]$/.exec(segment);
    if (optional?.[1] !== undefined) {
      params.set(optional[1], ["string[]", "undefined"]);
      continue;
    }
    const rest = /^\[\.\.\.([^\]]+)\]$/.exec(segment);
    if (rest?.[1] !== undefined) {
      params.set(rest[1], ["string[]"]);
      continue;
    }
    const one = /^\[([^\]]+)\]$/.exec(segment);
    if (one?.[1] !== undefined) params.set(one[1], ["string"]);
  }
  return params;
}
