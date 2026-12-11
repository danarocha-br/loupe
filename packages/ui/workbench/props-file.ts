// The shape of a package's `workbench/props.json`, which `pnpm props` writes with Loupe's
// generator (`loupe meta`): types alone, so the workbench's page can read the file as data in the
// browser (`shell/inspect/props.tsx`) and the freshness check (`props.ts`) in Node. `@loupe/ui`
// never imports Loupe, not even a type: these are written here, after `meta/types.ts`.

/** What the generator says of one prop: `loupe meta`'s `PropMeta`, as written. */
export type PropMeta =
  | { editable: true; kind: "options"; options: (string | number | boolean)[]; status: string; from: string; default?: PropDefault; state?: true }
  | { editable: true; kind: "text"; from: string; default?: PropDefault; state?: true }
  | { editable: false; reason: string; detail?: string; from: string; default?: PropDefault; state?: true };

/** The default the generator read, from a destructure in the component's own body. */
export type PropDefault =
  | { source: "destructure" | "defaultVariants"; value: string | number | boolean | null; expression?: string }
  | { source: "conflict"; value: string | number | boolean | null; defaultVariants: string | number | boolean | null }
  | { source: "unknown" };

/** One package's `workbench/props.json`. */
export type PropsFile = {
  generator: string;
  formatVersion: number;
  /** Every module of `src` the generator read, as `props.ts`'s `propSources` finds them. */
  sources: string[];
  /** Keyed by the module's path in the package, `src/button/button.tsx`. */
  modules: Record<
    string,
    {
      /** `sha256:<hex>` of the module and of every file of `src` it takes types from. */
      files: Record<string, string>;
      components: Record<string, ComponentMeta>;
    }
  >;
};

/** One component's entry: its props by name, in the order the file writes them. */
export type ComponentMeta = { shape: string; generic?: true; alsoType?: true; props: Record<string, PropMeta> };
