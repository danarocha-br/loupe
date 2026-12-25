import { readFileSync } from "node:fs";
import { URL as NodeUrl } from "node:url";
import { Ajv2020 } from "ajv/dist/2020.js";
import addFormats from "ajv-formats";
import type { Step } from "./result.js";

/** The `install` step as every Result carries it in a pnpm repo: the install that may rewrite the lockfile, at the repo root. */
export const PNPM_INSTALL: Extract<Step, { kind: "install" }> = {
  kind: "install",
  argv: ["pnpm", "install", "--no-frozen-lockfile"],
  cwd: ".",
};

/** `result.schema.json`, as the file ships. */
export function resultSchemaJson(): Record<string, any> {
  return JSON.parse(readFileSync(new NodeUrl("../result.schema.json", import.meta.url), "utf8")) as Record<string, any>;
}

/** The published schema, compiled the way the Proposal's tests compile theirs. */
export function resultSchema(): ((data: unknown) => boolean) & { errors?: unknown } {
  const ajv = new Ajv2020({ allErrors: true, strict: true, strictRequired: false, allowUnionTypes: true });
  addFormats.default(ajv);
  return ajv.compile(resultSchemaJson());
}
