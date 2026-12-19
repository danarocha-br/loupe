// The port each workbench's dev server listens on, by its package's folder in `packages/`: each
// one's `vite.config.ts` serves on its own, and each links to the other's (`family.ts`). Off the
// fixture's 3100, the other worktrees' 3101 and the visual check's 3300, 3310 and 3320, and
// never 3331, the Save lock's (`save.ts`).
//
// The visual check serves the two on ports of its own, and says so in
// `VITE_LOUPE_WORKBENCH_PORTS` (`fixture/visual/src/servers.ts`), as JSON of the same shape:
// Vite gives the page a `VITE_` variable as `import.meta.env`, so each links to the other where
// that run serves it.

export type WorkbenchName = "ui" | "patterns";

/** The ports `pnpm --filter @loupe/ui dev` and `pnpm --filter @loupe/patterns dev` serve on. */
export const WORKBENCH_PORTS: Readonly<Record<WorkbenchName, number>> = { ui: 3200, patterns: 3201 };

/** The ports as `VITE_LOUPE_WORKBENCH_PORTS` names them, each it leaves out at its own: `WORKBENCH_PORTS` when it names none, or isn't JSON. */
export function workbenchPorts(variable: string | undefined): Readonly<Record<WorkbenchName, number>> {
  if (!variable) return WORKBENCH_PORTS;
  try {
    const named = JSON.parse(variable) as Partial<Record<WorkbenchName, unknown>>;
    const port = (name: WorkbenchName) => (Number.isInteger(named[name]) ? (named[name] as number) : WORKBENCH_PORTS[name]);
    return { ui: port("ui"), patterns: port("patterns") };
  } catch {
    return WORKBENCH_PORTS;
  }
}
