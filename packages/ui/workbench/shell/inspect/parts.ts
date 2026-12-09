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
  /** Its folder, from the packages: `ui/src/fold`. None for a UI SDK part. */
  folder?: string;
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

/** Whether `node` holds `element`, through the shadow roots between them. */
function holds(node: Node, element: Element): boolean {
  for (let at: Node | null = element; at; at = at instanceof ShadowRoot ? at.host : at.parentNode) if (at === node) return true;
  return false;
}

/**
 * An element's fiber in the tree React has committed. The one kept on the element is the one it
 * was made with, which after a render can be the other of its pair, whose children are stale, or
 * detached once removed: so this goes up to the root, then down its current tree to the element.
 */
function currentFiberOf(element: Element): Fiber | undefined {
  let top = fiberOf(element);
  while (top?.return) top = top.return;
  if (top?.tag !== HOST_ROOT) return undefined;
  const current = (top.stateNode as { current?: Fiber } | null)?.current;
  const down = (at: Fiber | null | undefined): Fiber | undefined => {
    for (let f = at; f; f = f.sibling) {
      if (f.stateNode === element) return f;
      // A host that doesn't hold the element holds none of its fibers either; a portal may.
      if (HOSTS.has(f.tag) && f.stateNode instanceof Node && !holds(f.stateNode, element)) continue;
      const found = down(f.child);
      if (found) return found;
    }
    return undefined;
  };
  return down(current?.child);
}

/** A component's name: its `displayName`, else its function's, through `memo` and `forwardRef`. */
function nameOf(type: unknown): string | undefined {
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
  if (!stack) return undefined;
  for (const line of stack.split("\n").slice(1)) {
    const file = FRAME.exec(line.trim())?.[1];
    if (file && !REACT_FRAME.test(file)) return file.split(/[?#]/)[0];
  }
  return undefined;
}

/** A file in one of Loupe's packages' `src`: the package, and the path from it, `ui/src/fold/fold.tsx`. */
const LOUPE_FILE = /\/packages\/(ui|patterns)\/src\/(.+)$/;

/** The kind and folder of a Loupe file; none for any other (the workbench's, UI SDK's). */
function loupeFile(file: string | undefined): { kind: Kind; folder: string } | undefined {
  const match = file && LOUPE_FILE.exec(file);
  if (!match) return undefined;
  const [, pkg, path] = match as unknown as [string, string, string];
  const folder = `${pkg}/src/${path.split("/").slice(0, -1).join("/")}`.replace(/\/$/, "");
  return { kind: pkg === "patterns" ? "Pattern" : "Primitive", folder };
}

/** The shell's own files, beside its entry: a Loupe component used there (the Card `page.tsx` draws a page's states in) is the workbench's frame, never a part. */
const SHELL_FILE = /\/workbench\/shell\/[^/]+$/;

/** `ScopeSection` as its attributes spell it: `scope-section`. */
const kebab = (name: string) => name.replace(/([a-z0-9])([A-Z])/g, "$1-$2").toLowerCase();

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

/** What the reader learns of each fiber, read once per walk. */
type Reading = {
  /** Each component's defining file: where the first element it made was written. */
  defined: Map<Fiber, string | undefined>;
};

/** A Loupe component's kind and folder, if it is one and isn't the shell's frame. */
function loupeComponent(fiber: Fiber, reading: Reading): { name: string; kind: Kind; folder: string } | undefined {
  const name = nameOf(fiber.type);
  if (!name) return undefined;
  const file = loupeFile(reading.defined.get(fiber));
  if (!file) return undefined;
  if (SHELL_FILE.test(callSite(fiber) ?? "")) return undefined;
  return { name, ...file };
}

/** Records each component's defining file: the call site of the first fiber, in render order, that it owns. */
function readDefinitions(root: Fiber): Reading {
  const defined = new Map<Fiber, string | undefined>();
  const down = (at: Fiber | null) => {
    for (let f = at; f; f = f.sibling) {
      // A child names the owner it was made by, which may be the other fiber of the owner's pair.
      const owner = f._debugOwner;
      if (owner && !defined.has(owner)) {
        const site = callSite(f);
        defined.set(owner, site);
        if (owner.alternate) defined.set(owner.alternate, site);
      }
      down(f.child);
    }
  };
  down(root.child);
  return { defined };
}

/**
 * The part an element is, if any: by the Loupe components drawing it alone, outermost first, its
 * `data-slot`, or a part attribute of the Loupe component that made it.
 */
function partFor(host: Fiber, walkRoot: Fiber, reading: Reading): Omit<Part, "children"> | undefined {
  const element = host.stateNode as Element;
  // What draws inside an `<svg>` is the svg's: an Icon's paths.
  if (element instanceof SVGElement && element.ownerSVGElement) return undefined;
  // The components above this element, up to the element or the walk's root above them, outermost first.
  const chain: Fiber[] = [];
  for (let f = host.return; f && f !== walkRoot && !HOSTS.has(f.tag); f = f.return) {
    if (COMPONENTS.has(f.tag) && boxesOf(f).length === 1) chain.unshift(f);
  }
  const makers = chain.flatMap((f) => {
    const loupe = loupeComponent(f, reading);
    return loupe ? [loupe] : [];
  });
  const slot = element.getAttribute("data-slot");
  const sdk: Maker[] = slot ? [{ name: slot, kind: "UI SDK" }] : [];
  const [named, ...rest] = makers;
  if (named) return { name: named.name, kind: named.kind, folder: named.folder, element, builtFrom: [...rest.map(({ name, kind }) => ({ name, kind })), ...sdk] };
  if (slot) return { name: slot, kind: "UI SDK", element, builtFrom: [] };
  // A part attribute of the Loupe component whose render made the element.
  const owner = host._debugOwner && loupeComponent(host._debugOwner, reading);
  if (!owner) return undefined;
  const prefix = `data-${kebab(owner.name)}-`;
  const marked = [...element.attributes].find((attribute) => attribute.name.startsWith(prefix))?.name.slice(prefix.length) ?? element.getAttribute("data-part");
  if (!marked) return undefined;
  return { name: `${owner.name} › ${marked}`, kind: owner.kind, folder: owner.folder, element, builtFrom: [] };
}

/**
 * The parts of what renders inside `root` (a board's content), outermost first, each nested in
 * the part around it, as React nests them (a popup's in its trigger's component, wherever its
 * element is). Empty where React keeps no fibers or no development stacks.
 */
export function readParts(root: Element, curation: PartsCuration = {}): Part[] {
  const walkRoot = currentFiberOf(root);
  if (!walkRoot) return [];
  const reading = readDefinitions(walkRoot);
  const hidden = new Set(curation.hide ?? []);
  const rename = curation.rename ?? {};
  const top: Part[] = [];
  const down = (at: Fiber | null, into: Part[]) => {
    for (let f = at; f; f = f.sibling) {
      const found = HOSTS.has(f.tag) ? partFor(f, walkRoot, reading) : undefined;
      if (found && !hidden.has(found.name)) {
        const part: Part = { ...found, name: rename[found.name] ?? found.name, children: [] };
        into.push(part);
        down(f.child, part.children);
      } else down(f.child, into);
    }
  };
  down(walkRoot.child, top);
  return top;
}

/** Where a part is in its tree: the index of it and of each part around it, outermost first. */
export type PartPath = readonly number[];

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

/** What a part is built from, as its detail says it: `Button (primitive) · button (UI SDK)`. */
export function builtFromLine(part: Part): string {
  return part.builtFrom.map(({ name, kind }) => `${name} (${kind === "UI SDK" ? kind : kind.toLowerCase()})`).join(" · ");
}
