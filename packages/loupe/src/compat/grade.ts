import { posix } from "node:path";
import { FORMAT_1_COMPONENTS } from "../adapt-list.js";
import { installText } from "../command-line.js";
import { packageManagerFor } from "../package-manager/package-manager.js";
import { listed, packageManagerRefusal } from "../package-manager/refusal.js";
import { IN_APP, type LayerPlace } from "../layer-place.js";
import { PRODUCT_LAYER } from "../names.js";
import { coversPackages, leavesOut } from "./repo.js";
import { DEFAULT_COMPONENTS, type Setup, type SetupApp, type SetupDesignSystem } from "./setup.js";
import type { Item } from "./statement.js";

const NEEDS_WORKSPACE = "Loupe needs a pnpm or npm workspace: its Product layer is a workspace package.";

/**
 * Where every install proven so far keeps its design system's components, `<dir>/components`: the folder
 * every Loupe read before adapt-list.json recorded one, and the one a format 1 file gives each root.
 */
const PROVEN_COMPONENTS = FORMAT_1_COMPONENTS;

/** A workspace package the app depends on, as against the app's own folder, which has no name to import. */
type PackageDesignSystem = SetupDesignSystem & { name: string };

const isPackage = (ds: SetupDesignSystem): ds is PackageDesignSystem => ds.name !== null;

/** A design system `generate` couldn't read: it reads the components folder through the package's tsconfig. */
function refusedDesignSystem({ dir, name, kind, components, tsconfig }: PackageDesignSystem): Item | undefined {
  const refused = { key: "designSystem", grade: "unsupported" } as const;
  // pnpm counts the workspace root as a package, but `generate` reads only a design system below it.
  if (dir === ".") {
    return {
      ...refused,
      label: `Design system ${name} is the workspace root`,
      seen: `${name} workspace root`,
      detail: "Loupe needs the design system kept as a workspace package of its own, below the workspace root.",
    };
  }
  // Then, because without it the components can't be read, whatever the folder.
  if (tsconfig === null) {
    return {
      ...refused,
      label: `Design system ${name} has no tsconfig.json`,
      seen: `${name} no tsconfig`,
      detail: `Loupe needs TypeScript: it reads prop types through ${posix.join(dir, "tsconfig.json")}.`,
    };
  }
  if (components === null) {
    // The Setup says where it looked only for `cva`; for `shadcn`, only the rule it followed.
    const where =
      kind === "cva"
        ? `${dir} has no component .tsx file in components or src/components (stories, tests and specs aren't read).`
        : `it found no component .tsx file in ${dir} (stories, tests and specs aren't read) where its components.json's \`ui\` alias points, nor in components or src/components.`;
    return {
      ...refused,
      label: `Design system ${name} has no .tsx source`,
      seen: `${name} no source`,
      detail: `Loupe reads the components' source; ${where}`,
    };
  }
  return undefined;
}

/** The grade of what a design system is, before where its components are: the words inside its label's brackets. */
type Kind = { grade: "supported" | "untested"; kind: string; seen: string; detail?: string };

/** `seenAs`: what `seen` calls it, its package name or its folder. */
function kindOf(ds: SetupDesignSystem, seenAs: string): Kind {
  if (ds.kind === "cva") {
    return {
      grade: "untested",
      kind: "cva, no components.json",
      seen: `${seenAs} cva`,
      detail: "Without a shadcn components.json, Loupe can only guess where the components live.",
    };
  }
  if (ds.builtOn === "base-ui") return { grade: "supported", kind: "shadcn on Base UI", seen: seenAs };
  const radix = ds.builtOn === "radix";
  return {
    grade: "untested",
    kind: `shadcn on ${radix ? "Radix" : "neither Base UI nor Radix"}`,
    seen: `${seenAs} ${radix ? "radix" : "other"}`,
    detail: radix
      ? "Loupe has only been proven on Base UI; with Radix's `asChild`, some components may stay inspect-only."
      : "Loupe has only been proven on shadcn with Base UI.",
  };
}

/** The app's own components folder: what Loupe reads there is what it reads in a package, but no install has proven it. */
function gradeOwnComponents(ds: SetupDesignSystem, appDir: string): Item {
  const { dir } = ds;
  if (ds.components === null) {
    return {
      key: "designSystem",
      grade: "unsupported",
      label: `The app's own components in ${dir} have no .tsx source`,
      seen: `${dir} own no source`,
      detail: `Loupe reads the components' source; it found no component .tsx file in ${dir} (stories, tests and specs aren't read), where the \`ui\` folder of ${posix.join(appDir, "components.json")} is.`,
      fix: "add a component there, as `shadcn add button` does.",
    };
  }
  const { kind, seen, detail } = kindOf(ds, `${dir} own`);
  const own = "Loupe has only been proven on a design system kept as a workspace package, not on an app's own components.";
  return {
    key: "designSystem",
    grade: "untested",
    label: `Design system ${dir} (${kind}, the app's own components)`,
    seen,
    detail: [detail, own].filter(Boolean).join(" "),
  };
}

/** Neither a package the app depends on nor its own components. `uncounted`: the packages that hold `.tsx` all the same. */
function gradeNoDesignSystem(uncounted: Setup["uncounted"], appDir: string): Item {
  const item = { key: "designSystem", grade: "unsupported", label: "No workspace design system", seen: "none" } as const;
  const own = "or else the app's own components, in the folder its components.json's `ui` alias names";
  const [first] = uncounted;
  if (!first) {
    return { ...item, detail: `Loupe needs one design system: a workspace package with its .tsx source, ${own}. ${appDir} has neither.` };
  }
  const words =
    uncounted.length === 1
      ? {
          found: "which holds .tsx files but has",
          counts: "it doesn't count",
          to: first.name,
          folders: DEFAULT_COMPONENTS.map((folder) => posix.join(first.dir, folder)).join(" or "),
        }
      : {
          found: "which hold .tsx files but have",
          counts: uncounted.length === 2 ? "neither counts" : "none of them counts",
          to: "the one that is your design system",
          folders: `its ${DEFAULT_COMPONENTS.join(" or ")} folder`,
        };
  const bare = uncounted.filter((pkg) => pkg.tsconfig === null).map((pkg) => pkg.dir);
  // Said now, or a package that comes to count is refused next for it.
  const tsconfig = bare.length === 0 ? "" : ` ${listed(bare)} ${bare.length === 1 ? "has" : "have"} no tsconfig.json, which Loupe needs too.`;
  return {
    ...item,
    detail: `Loupe needs one design system: a workspace package with a components.json or a class-variance-authority dependency, ${own}. ${appDir} has neither. It depends on ${listed(uncounted.map((pkg) => pkg.name))}, ${words.found} no components.json and no class-variance-authority dependency, so ${words.counts}.`,
    // Where the components are is part of it: a package that counts with none in those folders is refused for no source.
    // Moving them alone would break imports of them: a package's `exports` says where one leads.
    fix: `add a components.json to ${words.to}, or class-variance-authority to its dependencies, and put its components in ${words.folders}. If that moves them, update its \`exports\` and any import the move breaks.${tsconfig}`,
  };
}

function gradeDesignSystem({ designSystem: ds, uncounted, app }: Pick<Setup, "designSystem" | "uncounted" | "app">): Item {
  if (!ds) return gradeNoDesignSystem(uncounted, app.dir);
  if (!isPackage(ds)) return gradeOwnComponents(ds, app.dir);
  const refusal = refusedDesignSystem(ds);
  if (refusal) return refusal;
  const kind = kindOf(ds, ds.name);
  const components = ds.components as string;
  const folder = posix.relative(ds.dir, components);
  // A detail alone, never in `seen`: a yes 0.0.7 recorded for this design system stays a yes.
  const strayDetail =
    ds.strayAlias === null
      ? undefined
      : `Its components.json's \`ui\` alias, "${ds.strayAlias}", leads to no component source, so Loupe reads ${components}, as Loupe 0.0.7 did.`;
  const said = [kind.detail, strayDetail];
  if (folder === PROVEN_COMPONENTS) {
    const { grade, seen } = kind;
    const detail = said.filter(Boolean).join(" ");
    return { key: "designSystem", grade, label: `Design system ${ds.name} (${kind.kind})`, seen, ...(detail ? { detail } : {}) };
  }
  // `generate` reads it, but no install has been proven on one: `seen` names it, so moving it asks again.
  // The stray alias's sentence has named the folder already.
  const here = strayDetail === undefined ? `; here it reads ${components}` : "";
  const elsewhere = `Loupe has only been proven reading the components from a design system's ${PROVEN_COMPONENTS} folder${here}.`;
  return {
    key: "designSystem",
    grade: "untested",
    label: `Design system ${ds.name} (${kind.kind}, components in ${folder || "the package root"})`,
    seen: `${kind.seen} components ${folder || "."}`,
    detail: [...said, elsewhere].filter(Boolean).join(" "),
  };
}

function gradeNext(app: SetupApp, packageManager: Setup["packageManager"]): { item: Item; react?: string } {
  if (!app.next) {
    const installs = packageManagerFor(packageManager);
    return {
      item: {
        key: "next",
        grade: "unsupported",
        label: `Next.js is not installed in ${app.dir}`,
        seen: "missing",
        detail: "Loupe reads the installed Next.js to grade it.",
        fix: installs === null ? `run ${installText(null)}.` : `run \`${installText(installs)}\`.`,
      },
    };
  }
  const { version } = app.next;
  const [major = 0, minor = 0] = version.split(".").map((n) => Number.parseInt(n, 10));
  const base = { key: "next" as const, label: `Next.js ${version}`, seen: version };
  const react = app.next.react ?? undefined;
  if (major === 16 && minor === 3) return { item: { ...base, grade: "supported" }, react };
  if (major === 16) {
    return {
      item: {
        ...base,
        grade: "untested",
        detail: "Loupe has only been proven on Next.js 16.3, so if components don't show up, move to 16.3.",
      },
      react,
    };
  }
  return {
    item: {
      ...base,
      grade: "unsupported",
      detail:
        major < 16
          ? "Loupe needs Next.js 16.3: before 16.0, Turbopack rules have no `development` condition."
          : "Loupe needs Next.js 16.3: later majors haven't been tested yet.",
      fix: major < 16 ? "upgrade to Next.js 16.3." : undefined,
    },
    react,
  };
}

function gradeRouter(app: SetupApp): Item {
  const r = app.routers;
  if (r.app && !r.pages) return { key: "router", grade: "supported", label: "App Router", seen: "app" };
  if (r.app) {
    return {
      key: "router",
      grade: "untested",
      label: "App Router and Pages Router",
      seen: "app+pages",
      detail: "Loupe only covers App Router pages; Pages Router routes haven't been tested.",
    };
  }
  return {
    key: "router",
    grade: "unsupported",
    label: "Pages Router only",
    seen: "pages",
    detail: "Loupe needs the App Router.",
  };
}

function gradeBundler(app: SetupApp): Item {
  const { dev } = app;
  const webpack = Boolean(dev?.webpack);
  // The line and the ledger name the file, not its path.
  const babel = app.babelConfig && posix.basename(app.babelConfig);
  const compiler = app.reactCompiler;
  if (webpack || babel || compiler) {
    // One row, so adding a Babel config or the React Compiler to an app whose webpack
    // setup was accepted changes `seen` and asks again.
    const parts = [
      webpack ? "Dev server uses webpack (`next dev --webpack`)" : "",
      babel ? `Babel config (${app.dir}/${babel})` : "",
      compiler ? "React Compiler" : "",
    ];
    const details = [
      webpack
        ? "`withLoupe` registers the dev loader as a webpack rule too, and it works on this repo's test app, but it has not been proven on another repo. If no component shows up, try Turbopack."
        : "",
      babel || compiler
        ? "Loupe's dev loader hasn't been tested alongside " +
          (webpack ? "the " : "") +
          [babel ? "the Babel config" : "", compiler ? "the React Compiler" : ""].filter(Boolean).join(" or ") +
          ", so if components don't show up, try without it."
        : "",
    ];
    return {
      key: "bundler",
      grade: "untested",
      label: parts.filter(Boolean).join(" and "),
      seen: [webpack ? "webpack" : "", babel, compiler ? "reactCompiler" : ""].filter(Boolean).join("+"),
      detail: details.filter(Boolean).join(" "),
    };
  }
  if (!dev) {
    return {
      key: "bundler",
      grade: "untested",
      label: "No `next dev` in the dev script",
      seen: "no next dev",
      detail: `Loupe couldn't find \`next dev\` in ${app.dir}'s dev script, so it can't tell which bundler runs; it needs Turbopack.`,
    };
  }
  return { key: "bundler", grade: "supported", label: "Turbopack dev", seen: "turbopack" };
}

function gradeRuntime(app: SetupApp, nodeVersion: string): Item {
  if (app.dev?.runtime === "bun") {
    return { key: "runtime", grade: "supported", label: "Dev server runs on Bun", seen: "Bun" };
  }
  const base = { key: "runtime" as const, label: `Dev server runs on Node ${nodeVersion}`, seen: `Node ${nodeVersion}` };
  if (nodeVersion.split(".")[0] === "22") return { ...base, grade: "supported" };
  return {
    ...base,
    grade: "untested",
    detail: "Loupe has only been proven with Node 22 and Bun, so if components don't show up, run the dev server with Node 22.",
  };
}

/** Where each package manager with an adapter reads its workspace packages, as a fix names it. */
const LISTED_IN = { pnpm: "pnpm-workspace.yaml", npm: "`workspaces` in the root package.json" } as const;

/**
 * The workspace, and what installs it: the Product layer is a package of the one, linked by the other. With no
 * workspace it is a folder in the app (ADR 0017). An install stays where it was made, so a folder in what has become a
 * workspace needs nothing listed, and a package whose workspace is gone can't go on.
 */
function gradeWorkspace({ workspace, packageManager, app }: Pick<Setup, "workspace" | "packageManager" | "app">, layer: LayerAt): Item {
  const key = "workspace";
  const { kind } = workspace;
  const refusal = packageManagerRefusal(packageManager);
  const inFolder = layer.place.kind === "folder";
  const noWorkspaceFor = kind === "none" && !inFolder;
  // Both at once where the package has no workspace either, so fixing the one doesn't only lead to the other.
  if (refusal) return { key, grade: "unsupported", seen: kind, ...refusal, detail: noWorkspaceFor ? `${refusal.detail} ${NEEDS_WORKSPACE}` : refusal.detail };
  if (noWorkspaceFor) return { key, grade: "unsupported", label: "No workspace", seen: "none", detail: NEEDS_WORKSPACE };
  if (kind === "none") return gradeSingleApp(layer.taken);
  if (packageManager.name !== kind) {
    // The packages are listed where the repo's own package manager doesn't read them.
    const [lists, reads] = kind === "pnpm" ? ([LISTED_IN.pnpm, "npm"] as const) : ([LISTED_IN.npm, "pnpm"] as const);
    return {
      key,
      grade: "unsupported",
      label: `${kind} workspace in a repo that uses ${reads}`,
      seen: kind,
      detail: `The packages are listed in ${lists}, and ${reads} reads them from ${LISTED_IN[reads]} alone.`,
      fix: `list the packages, \`packages/*\` among them, in ${LISTED_IN[reads]}.`,
    };
  }
  if (!inFolder && !coversPackages(workspace)) {
    return {
      key,
      grade: "unsupported",
      label: `${kind} workspace without packages/*`,
      seen: kind,
      detail: "Loupe adds its Product layer as a workspace package under packages/.",
      fix: `add \`packages/*\` to ${kind === "pnpm" ? LISTED_IN.pnpm : LISTED_IN.npm}.`,
    };
  }
  if (!inFolder && leavesOut(workspace, PRODUCT_LAYER.path)) {
    return {
      key,
      grade: "unsupported",
      label: `${kind} workspace that leaves out ${PRODUCT_LAYER.path}`,
      seen: kind,
      detail: `Loupe adds its Product layer as a workspace package at ${PRODUCT_LAYER.path}, and a \`!\` pattern leaves it out.`,
      fix: `change that pattern in ${LISTED_IN.npm}.`,
    };
  }
  // The app is the root's package: `generate` and the loader read it as the root minus every package below it.
  if (app.dir === ".") {
    return {
      key,
      grade: "untested",
      label: `${kind} workspace, the app at its root`,
      seen: `${kind} app at root`,
      detail: "Loupe reads the app as every file at the root outside a package of its own, which no install has proven yet.",
    };
  }
  if (kind === "pnpm") return { key, grade: "supported", label: "pnpm workspace", seen: "pnpm" };
  return {
    key,
    grade: "untested",
    label: "npm workspace",
    seen: "npm",
    detail: "Loupe has only been proven in pnpm workspaces, so check what npm changes in the lockfile before you commit it.",
  };
}

/** `taken`: something Loupe didn't write is where its folder goes. */
function gradeSingleApp(taken: boolean): Item {
  const key = "workspace";
  if (taken) {
    return {
      key,
      grade: "unsupported",
      label: `${IN_APP.shown} is already there`,
      seen: "none",
      detail: `Loupe keeps its files in ${IN_APP.shown}, and something it didn't write is there.`,
      fix: "move or rename it.",
    };
  }
  return {
    key,
    grade: "untested",
    label: "No workspace, a single app",
    seen: "single app",
    detail: `Loupe keeps its files in a folder inside the app, ${IN_APP.shown}, which no install has proven yet.`,
  };
}

function gradeTypeScript(app: SetupApp): Item {
  if (app.tsconfig !== null) {
    return { key: "typescript", grade: "supported", label: "TypeScript", seen: "tsconfig.json" };
  }
  return {
    key: "typescript",
    grade: "unsupported",
    label: `No tsconfig.json in ${app.dir}`,
    seen: "none",
    detail: "Loupe needs TypeScript: it reads prop types from the checker.",
  };
}

export type Grading = { items: Item[]; react?: string };

/** Where the Product layer is or would go, and whether something else is there. */
export type LayerAt = { place: LayerPlace; taken: boolean };

export type GradeInput = {
  setup: Setup;
  layer: LayerAt;
  nodeVersion: string;
  mode: "full" | "versions";
};

/** `versions` grades only what `generate` rechecks. */
export function grade({ setup, layer, nodeVersion, mode }: GradeInput): Grading {
  const { app } = setup;
  const next = gradeNext(app, setup.packageManager);
  const runtime = gradeRuntime(app, nodeVersion);
  if (mode === "versions") return { items: [next.item, runtime], react: next.react };
  return {
    items: [
      next.item,
      gradeRouter(app),
      gradeBundler(app),
      gradeWorkspace(setup, layer),
      gradeDesignSystem(setup),
      gradeTypeScript(app),
      runtime,
    ],
    react: next.react,
  };
}
