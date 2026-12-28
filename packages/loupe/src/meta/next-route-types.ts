// `PageProps` and `LayoutProps`, the global types Next.js writes into `.next` for a route's props, given to the checker
// from the app's folders instead. Neither `.next` nor the `next-env.d.ts` beside it is committed, so what a machine has
// of them, all of the routes, some or none, must not change the output.

import { readdirSync } from "node:fs";
import path from "node:path";
import type * as tsm from "ts-morph";
import { isDir } from "../compat/repo.js";
import { compare } from "./sources.js";

/** The first line of a file Next.js generates its types in, whole: the repo's own may begin much like it. */
const GENERATED =
  /^\/\/ (This file is generated automatically by Next\.js( with experimental\.strictRouteTypes)?|Type definitions for Next\.js (cacheLife configs|environment variables|root params \(next\/root-params\)))\r?\n/;

/** What `next-env.d.ts` brings in besides the route types: Next.js's own globals, and the type of an imported image. */
const NEXT_ENV = ["next", "next/image-types/global"].map((types) => `/// <reference types="${types}" />\n`).join("");

/** Has `project` read each file of types Next.js generated as one with nothing in it. Before any file is added to it. */
export function ignoreNextTypes(project: tsm.Project): void {
  const disk = project.getFileSystem();
  const read = disk.readFileSync.bind(disk);
  disk.readFileSync = (file, encoding) => {
    const text = read(file, encoding);
    return GENERATED.test(text) ? "export {};\n" : text;
  };
}

/** Adds the route types to `project`, whose app is at `root`: except one the repo declares itself. In memory only. */
export function addRouteTypes(ns: typeof tsm, project: tsm.Project, root: string): void {
  const declared = globalTypes(ns, project);
  const types = Object.entries(routeTypes(slotsOf(root))).flatMap(([name, text]) => (declared.has(name) ? [] : [text]));
  const text = `${NEXT_ENV}export {};\n${PARAMS}\ndeclare global {\n${types.join("\n")}\n}\n`;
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
 * The names of each layout route's slots, as Next.js finds them: of a `page`, `route` or `default` file, the last
 * `@slot` folder above it is a slot of the route that folder is in. A `_private` folder holds none. The file may end in
 * whatever the app's `pageExtensions` say, `.page.tsx` or `.mdx`.
 */
function slotsOf(root: string): Map<string, Set<string>> {
  const slots = new Map<string, Set<string>>();
  const walk = (dir: string, folders: string[]) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (entry.isDirectory()) {
        if (!entry.name.startsWith("_")) walk(path.join(dir, entry.name), [...folders, entry.name]);
        continue;
      }
      const at = folders.map(isSlot).lastIndexOf(true);
      if (at === -1 || !/^(page|route|default)\./.test(entry.name)) continue;
      // A route's path leaves out its slots, and its `(group)` folders.
      const route = `/${folders.slice(0, at).filter((folder) => !folder.startsWith("@") && !/^\(.*\)$/.test(folder)).join("/")}`;
      slots.set(route, (slots.get(route) ?? new Set()).add((folders[at] as string).slice(1)));
    }
  };
  // Next.js reads `src/app` only where there is no `app`.
  const app = ["app", "src/app"].map((folder) => path.join(root, folder)).find(isDir);
  if (app !== undefined) walk(app, []);
  return slots;
}

/** `children` is the layout's own, whatever folder is named for it. */
const isSlot = (folder: string) => folder.startsWith("@") && folder !== "@children";
