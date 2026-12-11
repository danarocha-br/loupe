// Parts (the inspect plan's slice 2, its tickets 03 and 09): what a component on a board is made
// of, read from React's own tree as it renders, in development. No page declares it; a page may
// at most hide or rename a part (`PartsCuration`).
//
// A part is a named piece of what draws the component, one per box:
// - a Loupe component (a pattern, a primitive, or a child part of either, exported or not)
//   whose render comes down to one element: its box. Several drawing one box
//   (`ScopeMoveButton → Button → Button → <button>`) are one part, named by the outermost Loupe
//   component, and built from the rest: "Button (primitive) · button (UI SDK)";
// - an element UI SDK marks `data-slot` that no Loupe component draws: `collapsible-trigger`;
// - an element a Loupe component marks by a part attribute, `data-<its name>-<part>` or
//   `data-part`: `Row › meta`.
// Not parts: plain unmarked elements (they belong to the part around them), what draws inside
// an `<svg>`, the workbench's own frames and wrappers (a Loupe Card the shell draws a page's
// states in included), and providers, contexts and fragments.
//
// Where it reads:
// - every element React made carries its fiber under a `__reactFiber$<random>` key;
// - a fiber's `_debugOwner` is the component whose render made it, and its `_debugStack`
//   the stack its JSX was made on, whose first frame outside React is the JSX's call site;
// - a component is defined in the file where the first element it makes was written;
// - its kind is by that file: `packages/patterns/src/` a pattern, `packages/ui/src/` a
//   primitive; a `data-slot` element's, UI SDK.
// React's internals, read in development alone: React is pinned, and `parts.test.tsx` pins this
// on a primitive and a pattern, so an upgrade that moves a field fails there, not on the page.

/** Where a part comes from. */
export type Kind = "Pattern" | "Primitive" | "UI SDK";

/** One of the components or marks a part's box is drawn by, after the one it is named by. */
export type Maker = { name: string; kind: Kind };

/** A named piece of what draws a component: one box. */
export type Part = {
  /** Its Code Name: `FoldTrigger`, `Row › meta`, `collapsible-trigger`. */
  name: string;
  kind: Kind;
  /**
   * Where it is written: its component's file, from the repository's root
   * (`packages/ui/src/fold/fold.tsx`), and its name there, a page's renaming aside
   * (`FoldTrigger`, `Row › meta`). None for a UI SDK part.
   */
  source?: { file: string; name: string };
  /** What else draws its box, outermost first. */
  builtFrom: Maker[];
  /** Its box. */
  element: Element;
  /** The parts inside it, in the order they render. */
  children: Part[];
};

/** A page's say over its parts, at most: a part hidden (what is inside it stays, in its parent), or renamed. By name. */
export type PartsCuration = {
  hide?: readonly string[];
  rename?: Readonly<Record<string, string>>;
};

/** React's fiber, as far as this reads it. */
type Fiber = {
  tag: number;
  type: unknown;
  stateNode: unknown;
  child: Fiber | null;
  sibling: Fiber | null;
  return: Fiber | null;
  alternate: Fiber | null;
  _debugOwner?: Fiber | null;
  _debugStack?: { stack?: string } | null;
  memoizedProps?: Readonly<Record<string, unknown>> | null;
};

// Fiber tags (react-reconciler's ReactWorkTags).
const FUNCTION = 0;
const CLASS = 1;
const HOST_ROOT = 3;
const HOST_PORTAL = 4;
const HOST = 5;
const FORWARD_REF = 11;
const MEMO = 14;
const SIMPLE_MEMO = 15;
const HOST_HOISTABLE = 26;
const HOST_SINGLETON = 27;
const COMPONENTS = new Set([FUNCTION, CLASS, FORWARD_REF, MEMO, SIMPLE_MEMO]);
const HOSTS = new Set([HOST, HOST_HOISTABLE, HOST_SINGLETON]);

/** The fiber React keeps on an element it made, under a key random to each load. */
function fiberOf(element: Element): Fiber | undefined {
  for (const key of Object.keys(element)) if (key.startsWith("__reactFiber$")) return (element as unknown as Record<string, Fiber>)[key];
  return undefined;
}

/**
 * A fiber's other of its pair, or itself: whichever is in the tree React has committed. The fiber
 * kept on an element is the one it was made with, and after a render it can be the stale one,
 * whose children are stale too, or detached once removed. So the pair is found among its parent's
 * committed children, the parent's pair found the same way, up to the root, which knows its
 * current tree. A `return` may name either of its parent's pair; either leads to the same root.
 */
function committed(fiber: Fiber): Fiber | undefined {
  if (fiber.tag === HOST_ROOT) return (fiber.stateNode as { current?: Fiber } | null)?.current;
  const parent = fiber.return ? committed(fiber.return) : undefined;
  for (let f = parent?.child ?? null; f; f = f.sibling) if (f === fiber || f === fiber.alternate) return f;
  return undefined;
}

/** A component's name: its `displayName`, else its function's, through `memo` and `forwardRef`. */
export function nameOf(type: unknown): string | undefined {
  if (!type || (typeof type !== "function" && typeof type !== "object")) return undefined;
  const t = type as { displayName?: string; name?: string; type?: unknown; render?: unknown };
  return t.displayName || (typeof type === "function" ? t.name : undefined) || nameOf(t.type) || nameOf(t.render) || undefined;
}

/** A frame of a stack, V8's (`at Name (url:1:2)`, `at url:1:2`) or Firefox's and Safari's (`Name@url:1:2`): its file, query and position off. */
const FRAME = /(?:\(|@|at\s)((?:[a-z][\w+.-]*:\/\/)?[^\s()@]*?)(?::\d+){1,2}\)?\s*$/;

/** React's own frames, below every call site: its JSX runtimes, `createElement`, its reconciler. */
const REACT_FRAME = /\/react(?:-dom)?\/cjs\/|\/\.vite\/deps\/(?:react|react-dom)[_./]|\/react_jsx|\/react-dom_/;

/** The file a fiber's element was made in: the first frame of its `_debugStack` outside React. */
function callSite(fiber: Fiber): string | undefined {
  const stack = fiber._debugStack?.stack;
  // Past its limit, React gives every element the one stack of its stand-in owner, `UnknownOwner`.
  if (!stack || /\bUnknownOwner\b/.test(stack)) return undefined;
  for (const line of stack.split("\n").slice(1)) {
    const file = FRAME.exec(line.trim())?.[1];
    if (file && !REACT_FRAME.test(file)) return file.split(/[?#]/)[0];
  }
  return undefined;
}

/** A file in one of Loupe's packages' `src`: the package, and the path from it, `ui/src/fold/fold.tsx`. */
const LOUPE_FILE = /\/packages\/(ui|patterns)\/src\/(.+)$/;

/** The kind and file of a Loupe file, from the repository's root; none for any other (the workbench's, UI SDK's). */
function loupeFile(file: string | undefined): { kind: Kind; file: string } | undefined {
  const match = file && LOUPE_FILE.exec(file);
  if (!match) return undefined;
  const [, pkg, path] = match as unknown as [string, string, string];
  return { kind: pkg === "patterns" ? "Pattern" : "Primitive", file: `packages/${pkg}/src/${path}` };
}

/** A part's folder, from the packages, as the parts tree names it: `ui/src/fold`. None for a UI SDK part. */
export const partFolder = (part: Pick<Part, "source">): string | undefined => part.source?.file.replace(/^packages\//, "").replace(/\/[^/]*$/, "");

/** The shell's own files, beside its entry: a Loupe component used there (the Card `page.tsx` draws a page's states in) is the workbench's frame, never a part. */
const SHELL_FILE = /\/workbench\/shell\/[^/]+$/;

/** `ScopeSection` as its attributes spell it: `scope-section`. */
export const kebab = (name: string) => name.replace(/([a-z0-9])([A-Z])/g, "$1-$2").toLowerCase();

/** The elements a component's render comes down to: its first elements, never through another element or a portal. */
function boxesOf(fiber: Fiber): Element[] {
  const found: Element[] = [];
  const down = (at: Fiber | null) => {
    for (let f = at; f; f = f.sibling) {
      if (HOSTS.has(f.tag)) found.push(f.stateNode as Element);
      else if (f.tag !== HOST_PORTAL) down(f.child);
    }
  };
  down(fiber.child);
  return found;
}

/**
 * Each component's defining file, by its type: where the elements it makes are written, learned
 * from the first of them a walk meets with a stack. Kept between walks, since React gives real
 * stacks to the first 10,000 elements it makes in a second only.
 */
const definitions = new WeakMap<object, string>();

/** A Loupe component's name, kind and file, if it is one and isn't the shell's frame. */
function loupeComponent(fiber: Fiber): { name: string; kind: Kind; file: string } | undefined {
  const name = nameOf(fiber.type);
  if (!name) return undefined;
  const file = loupeFile(typeof fiber.type === "object" || typeof fiber.type === "function" ? definitions.get(fiber.type as object) : undefined);
  if (!file) return undefined;
  if (SHELL_FILE.test(callSite(fiber) ?? "")) return undefined;
  return { name, ...file };
}

/** Learns the defining file of each component under `root` not known yet: the call site of an element it made. */
function learnDefinitions(root: Fiber): void {
  const down = (at: Fiber | null) => {
    for (let f = at; f; f = f.sibling) {
      const type = f._debugOwner?.type;
      if (type && (typeof type === "object" || typeof type === "function") && !definitions.has(type)) {
        const site = callSite(f);
        if (site) definitions.set(type, site);
      }
      down(f.child);
    }
  };
  down(root.child);
}

/** Props never shown as a prop: what the component draws inside it, and the class the page gives it. */
export const NOT_SHOWN = new Set(["children", "className"]);

/**
 * The Loupe file an element was written in, from the repository's root: its JSX's own call site,
 * else the file of the component whose render made it. None for the workbench's, UI SDK's, or an
 * element React didn't make. The explain layer's literals by design are looked for there.
 */
export function writtenIn(element: Element): string | undefined {
  const fiber = fiberOf(element);
  if (!fiber) return undefined;
  return loupeFile(callSite(fiber))?.file ?? (fiber._debugOwner ? loupeComponent(fiber._debugOwner)?.file : undefined);
}

/**
 * The part an element is, if any: by the Loupe components drawing it alone, outermost first, its
 * `data-slot`, or a part attribute of the Loupe component that made it. `above` is the components
 * between it and the element above it, outermost first, as the walk down the committed tree met
 * them: a `return` can name a stale fiber, so the walk never climbs back up.
 */
function partFor(host: Fiber, above: readonly Fiber[]): Omit<Part, "children"> | undefined {
  const element = host.stateNode as Element;
  // What draws inside an `<svg>` is the svg's: an Icon's paths.
  if (element instanceof SVGElement && element.ownerSVGElement) return undefined;
  // The components drawing this element alone, of those between it and the element above it.
  const makers = above.filter((f) => boxesOf(f).length === 1).flatMap((f) => {
    const loupe = loupeComponent(f);
    return loupe ? [loupe] : [];
  });
  const slot = element.getAttribute("data-slot");
  const sdk: Maker[] = slot ? [{ name: slot, kind: "UI SDK" }] : [];
  const [named, ...rest] = makers;
  if (named) return { name: named.name, kind: named.kind, source: { file: named.file, name: named.name }, element, builtFrom: [...rest.map(({ name, kind }) => ({ name, kind })), ...sdk] };
  if (slot) return { name: slot, kind: "UI SDK", element, builtFrom: [] };
  // A part attribute of the Loupe component whose render made the element.
  const owner = host._debugOwner && loupeComponent(host._debugOwner);
  if (!owner) return undefined;
  const prefix = `data-${kebab(owner.name)}-`;
  const marked = [...element.attributes].find((attribute) => attribute.name.startsWith(prefix))?.name.slice(prefix.length) ?? element.getAttribute("data-part");
  if (!marked) return undefined;
  const name = `${owner.name} › ${marked}`;
  return { name, kind: owner.kind, source: { file: owner.file, name }, element, builtFrom: [] };
}

/**
 * The parts of what renders inside `root` (a board's content), outermost first, each nested in
 * the part around it, as React nests them (a popup's in its trigger's component, wherever its
 * element is). Empty where React keeps no fibers or no development stacks.
 */
export function readParts(root: Element, curation: PartsCuration = {}): Part[] {
  const kept = fiberOf(root);
  const walkRoot = kept && committed(kept);
  if (!walkRoot) return [];
  learnDefinitions(walkRoot);
  const hidden = new Set(curation.hide ?? []);
  const rename = curation.rename ?? {};
  const top: Part[] = [];
  const down = (at: Fiber | null, into: Part[], above: readonly Fiber[]) => {
    for (let f = at; f; f = f.sibling) {
      if (!HOSTS.has(f.tag)) {
        down(f.child, into, COMPONENTS.has(f.tag) ? [...above, f] : above);
        continue;
      }
      const found = partFor(f, above);
      if (found && !hidden.has(found.name)) {
        const part: Part = { ...found, name: rename[found.name] ?? found.name, children: [] };
        into.push(part);
        down(f.child, part.children, []);
      } else down(f.child, into, []);
    }
  };
  down(walkRoot.child, top, []);
  return top;
}

/** A Loupe component as it was last rendered: its name, the file it is written in, from the repository's root, and the props it was given, every one, as passed. */
export type Rendered = { name: string; file: string; props: Readonly<Record<string, unknown>> };

/**
 * The component a part is named by, as it was last rendered (the inspect plan's ticket 10, point
 * 4): by `element`, the part's box, read from React's committed tree as it is now, so a prop
 * changed since the parts were read shows. The component named is the outermost Loupe component
 * drawing the box alone, between it and the element above, as `readParts` names it; with `name`,
 * the outermost of those so named (a Button a Tooltip wraps), else none. None for a box no Loupe
 * component draws (a UI SDK part, an attribute's).
 */
export function liveComponent(element: Element, name?: string): Rendered | undefined {
  const kept = fiberOf(element);
  const host = kept && committed(kept);
  let named: { fiber: Fiber; name: string; file: string } | undefined;
  const up = (fiber: Fiber) => (fiber.return ? committed(fiber.return) : undefined);
  for (let f = host && up(host); f && !HOSTS.has(f.tag) && f.tag !== HOST_ROOT && f.tag !== HOST_PORTAL; f = up(f)) {
    if (!COMPONENTS.has(f.tag) || boxesOf(f).length !== 1) continue;
    const loupe = loupeComponent(f);
    if (loupe && (name === undefined || loupe.name === name)) named = { fiber: f, name: loupe.name, file: loupe.file };
  }
  return named && { name: named.name, file: named.file, props: named.fiber.memoizedProps ?? {} };
}

/** The component a part is its own part of, by name: none for a child slot (`Fold › trigger`), an attribute's part or a UI SDK part. */
export function ownComponentName(part: Part): string | undefined {
  return part.kind === "UI SDK" || !part.source || part.source.name.includes(" › ") ? undefined : part.source.name;
}

/**
 * The first component named `name` under `root`, and the props it was given, as written where it
 * is drawn, read from React's committed tree: never a default, which a component gives itself in
 * its body. Without `name`, or where none is so named, the outermost Loupe component. None where
 * React keeps no fibers, or no such component renders.
 */
export function passedProps(root: Element, name?: string): Pick<Rendered, "name" | "props"> | undefined {
  const kept = fiberOf(root);
  const walkRoot = kept && committed(kept);
  if (!walkRoot) return undefined;
  learnDefinitions(walkRoot);
  const first = (match: (fiber: Fiber) => boolean): Fiber | undefined => {
    const down = (at: Fiber | null): Fiber | undefined => {
      for (let f = at; f; f = f.sibling) {
        if (COMPONENTS.has(f.tag) && match(f)) return f;
        const inside = down(f.child);
        if (inside) return inside;
      }
      return undefined;
    };
    return down(walkRoot.child);
  };
  const found = (name !== undefined ? first((f) => nameOf(f.type) === name) : undefined) ?? first((f) => loupeComponent(f) !== undefined);
  return found ? { name: nameOf(found.type) ?? "", props: found.memoizedProps ?? {} } : undefined;
}

/** Where a part is in its tree: the index of it and of each part around it, outermost first. */
export type PartPath = readonly number[];

/**
 * The frame's own component among `parts`: the outermost part named by the Playground's component,
 * or built from it (a Button a Tooltip wraps). Where none is (a component that draws no one box of
 * its own, an AlertDialog's trigger and popup), the outermost part: what the Playground draws.
 */
export function ownPath(parts: readonly Part[], name: string): PartPath | undefined {
  const down = (level: readonly Part[], path: PartPath): PartPath | undefined => {
    for (const [index, part] of level.entries()) {
      const here = [...path, index];
      if (part.kind !== "UI SDK" && (part.name === name || part.builtFrom.some((maker) => maker.name === name))) return here;
      const inside = down(part.children, here);
      if (inside) return inside;
    }
    return undefined;
  };
  return down(parts, []) ?? (parts.length > 0 ? [0] : undefined);
}

/** The part at `path`, and every part around it, outermost first; empty if the tree has no such part. */
export function partsAlong(parts: readonly Part[], path: PartPath): Part[] {
  const along: Part[] = [];
  let level = parts;
  for (const index of path) {
    const part = level[index];
    if (!part) return [];
    along.push(part);
    level = part.children;
  }
  return along;
}

/**
 * The innermost part whose box holds `element`, by its path; undefined if none does. Every
 * level is searched, not only the boxes that hold it: a popup put elsewhere by a portal is
 * still its trigger's component's.
 */
export function pathTo(parts: readonly Part[], element: Element): PartPath | undefined {
  let best: number[] | undefined;
  const down = (level: readonly Part[], path: number[]) => {
    level.forEach((part, index) => {
      const here = [...path, index];
      if (part.element.contains(element) && (!best || here.length > best.length)) best = here;
      down(part.children, here);
    });
  };
  down(parts, []);
  return best;
}

/** The part whose box is `element`, with its path; undefined where `element` is no part's box. */
export function partOf(parts: readonly Part[], element: Element): { path: PartPath; along: Part[] } | undefined {
  const path = pathTo(parts, element);
  const along = path ? partsAlong(parts, path) : [];
  return path && along.at(-1)?.element === element ? { path, along } : undefined;
}

/** What a part is built from, as its detail says it: `Button (primitive) · button (UI SDK)`. */
/**
 * A part's name read after its parent's: an attribute part's own (`glyph`), not its owner's again
 * (`Row › glyph`). The breadcrumb and the parts tree both read names so.
 */
export function nameUnder(part: Part, parent: Part | undefined): string {
  const owner = parent && `${parent.name} › `;
  return owner && part.name.startsWith(owner) ? part.name.slice(owner.length) : part.name;
}

export function builtFromLine(part: Part): string {
  return part.builtFrom.map(({ name, kind }) => `${name} (${kind === "UI SDK" ? kind : kind.toLowerCase()})`).join(" · ");
}

/**
 * A component's instance on a board, as Tweak mode changes its props (`tweaks/overrides.ts`): the
 * same token for as long as React keeps the instance, whichever of its fiber's pair is current.
 */
export type Instance = { readonly component: string };

/** Each instance's fiber, either of its pair; and each fiber's instance, both of its pair once seen. */
const instanceFibers = new WeakMap<Instance, Fiber>();
const fiberInstances = new WeakMap<Fiber, Instance>();

/**
 * The instance of the component named `name` that draws `element` alone, as `liveComponent` finds
 * it: the outermost so named between the element and the element above. None where no such
 * component draws it.
 */
export function instanceOf(element: Element, name: string): Instance | undefined {
  const kept = fiberOf(element);
  const host = kept && committed(kept);
  let found: Fiber | undefined;
  const up = (fiber: Fiber) => (fiber.return ? committed(fiber.return) : undefined);
  for (let f = host && up(host); f && !HOSTS.has(f.tag) && f.tag !== HOST_ROOT && f.tag !== HOST_PORTAL; f = up(f)) {
    if (COMPONENTS.has(f.tag) && boxesOf(f).length === 1 && nameOf(f.type) === name) found = f;
  }
  if (!found) return undefined;
  const known = fiberInstances.get(found) ?? (found.alternate ? fiberInstances.get(found.alternate) : undefined);
  const instance = known ?? { component: name };
  fiberInstances.set(found, instance);
  if (found.alternate) fiberInstances.set(found.alternate, instance);
  instanceFibers.set(instance, found);
  return instance;
}

/** An instance's fiber as React has committed it, or none once it is gone. */
function committedFiber(instance: Instance): Fiber | undefined {
  const fiber = instanceFibers.get(instance);
  return fiber && committed(fiber);
}

/** The fiber an instance's props are changed on, for React's `overrideProps`; none once it is gone. */
export const fiberOfInstance = (instance: Instance): unknown => committedFiber(instance);

/** An instance's props as React drew it last, every one, as passed (or as Tweak mode set them); none once it is gone. */
export const instanceProps = (instance: Instance): Readonly<Record<string, unknown>> | undefined => {
  const fiber = committedFiber(instance);
  return fiber ? (fiber.memoizedProps ?? {}) : undefined;
};

/** The box an instance draws now, where it draws one alone; none once it is gone. */
export function boxOfInstance(instance: Instance): Element | undefined {
  const fiber = committedFiber(instance);
  const boxes = fiber ? boxesOf(fiber) : [];
  return boxes.length === 1 ? boxes[0] : undefined;
}
