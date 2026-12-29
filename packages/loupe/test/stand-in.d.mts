/** The first `name` in a folder of `PATH`, by its full path, to stand in front of. */
export function realProgram(name: string): string;

/**
 * Makes `dir/name` run `source`, a CommonJS script whose arguments are `process.argv.slice(2)`, and returns the file:
 * `dir/name` itself, or on Windows `git.exe` or `node.exe`, a `.exe` where `program` asks, or a `.cmd`.
 */
export function standIn(dir: string, name: string, source: string, options?: { program?: boolean }): string;

/** A `git` that does `before`, a script that may change its `args`, and then hands them to the real one. */
export function gitStandIn(dir: string, before: string): string;
