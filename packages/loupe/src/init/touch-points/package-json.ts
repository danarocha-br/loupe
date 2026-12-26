// The app's package.json: the Product layer as a dependency, and Loupe's npm package as a devDependency (ADR 0016).
// Loupe 0.1.0 and earlier put both in "devDependencies"; `init` moves the Product layer out of there.

// jsonc-parser ships UMD as `main`, which Node can't read named exports from.
import jsonc from "jsonc-parser";
import { NPM_PACKAGE, PRODUCT_LAYER } from "../../names.js";
import type { Applied, TouchPoint } from "../touch-points.js";
import { asideFromBom, type Candidates, isRecord, type JsonObject, jsonFormatting, readObject, revertToCandidate } from "./shared.js";

type Field = "dependencies" | "devDependencies";

/** Each package Loupe adds, and the field it goes in. In this order, so a "dependencies" made here comes first. */
const PLACES: readonly { name: string; field: Field }[] = [
  { name: PRODUCT_LAYER.name, field: "dependencies" },
  { name: NPM_PACKAGE, field: "devDependencies" },
];
const NAMES = PLACES.map((p) => p.name).sort();

/** What `init` writes: Loupe's exact version, and the range that names a workspace package. */
export type Wanted = { version: string; workspaceRange: string };

export function packageJson(file: string, wanted: Wanted): TouchPoint {
  const ranges: Record<string, string> = { [PRODUCT_LAYER.name]: wanted.workspaceRange, [NPM_PACKAGE]: wanted.version };
  const tp: TouchPoint = {
    id: "package-json",
    role: "adds-dependencies",
    file,
    applyByHand: [
      `In ${file}, add to "dependencies", keeping its alphabetical order:`,
      `  "${PRODUCT_LAYER.name}": "${wanted.workspaceRange}",`,
      `and to "devDependencies":`,
      `  "${NPM_PACKAGE}": "${wanted.version}",`,
    ],
    revertByHand: `remove ${PLACES.map(({ name, field }) => `${name} from "${field}"`).join(" and ")}`,
    find(text) {
      const json = readObject(text);
      const loupe = rangeIn(json, "devDependencies", NPM_PACKAGE);
      const inDependencies = rangeIn(json, "dependencies", PRODUCT_LAYER.name);
      const inDev = rangeIn(json, "devDependencies", PRODUCT_LAYER.name);
      const layer = inDependencies ?? inDev;
      if (loupe === undefined || layer === undefined) return undefined;
      const exact = loupe === ranges[NPM_PACKAGE] && layer === ranges[PRODUCT_LAYER.name];
      // Loupe's version stays out of the hash, so a version bump never reads as drift.
      const now = { dependencies: { [PRODUCT_LAYER.name]: layer }, devDependencies: [NPM_PACKAGE] };
      // A second Product layer, left in "devDependencies", is nobody's edit but a hand's.
      if (inDependencies !== undefined && inDev !== undefined) return { canonical: JSON.stringify([now, inDev]), exact: false };
      const canonical = JSON.stringify(now);
      // As Loupe 0.1.0 and earlier recorded it, and as 0.0.4 and earlier did, with Loupe's version in the hash.
      const older = JSON.stringify([[NPM_PACKAGE], [PRODUCT_LAYER.name, layer]]);
      const oldest = (version: string) => JSON.stringify([[NPM_PACKAGE, version], [PRODUCT_LAYER.name, layer]]);
      const aliases = (version: string) => [canonical, older, oldest(version)];
      return inDependencies === undefined ? { canonical: older, exact, aliases, outdated: true } : { canonical, exact, aliases };
    },
    apply(text) {
      return edit(file, ranges, text);
    },
    revert(text) {
      // Checked against the ranges in the file, not the ones this Loupe would add: an upgrade since,
      // or another workspace protocol, must not hide the original.
      const json = readObject(text);
      const there = { ...ranges };
      for (const name of NAMES) there[name] = rangeIn(json, "dependencies", name) ?? rangeIn(json, "devDependencies", name) ?? there[name] ?? "";
      const older = tp.find(text)?.outdated === true;
      const redo = { find: tp.find, apply: (t: string | undefined) => (older ? addAsBefore(there, t) : edit(file, there, t)) };
      return revertToCandidate(redo, text, candidates(text), "removed Loupe's dependency and devDependency");
    },
  };
  return asideFromBom(tp);
}

/** The range `json` gives `name` in `field`; undefined when it gives none. */
function rangeIn(json: JsonObject | undefined, field: Field, name: string): string | undefined {
  const deps = json?.[field];
  const range = isRecord(deps) ? deps[name] : undefined;
  return typeof range === "string" ? range : undefined;
}

/**
 * Puts each package in its field, in alphabetical order. The Product layer is moved, with the range the file gives it,
 * where Loupe 0.1.0 or earlier put it in "devDependencies".
 */
function edit(file: string, ranges: Record<string, string>, text: string | undefined): Applied {
  if (text === undefined) return { unexpected: `${file} doesn't exist.` };
  const json = readObject(text);
  if (!json) return { unexpected: `${file} isn't a JSON object.` };
  for (const field of ["dependencies", "devDependencies"] as const) {
    if (json[field] !== undefined && !isRecord(json[field])) return { unexpected: `"${field}" in ${file} isn't an object.` };
  }
  const moved = rangeIn(json, "devDependencies", PRODUCT_LAYER.name);
  const loupe = rangeIn(json, "devDependencies", NPM_PACKAGE);
  // An older install, whole: the ranges in the file are the ones it recorded, so they stay as they are.
  const ours = moved !== undefined && loupe !== undefined ? { [PRODUCT_LAYER.name]: moved, [NPM_PACKAGE]: loupe } : ranges;
  if (moved !== undefined && rangeIn(json, "dependencies", PRODUCT_LAYER.name) !== undefined) {
    return { unexpected: `${PRODUCT_LAYER.name} is in both "dependencies" and "devDependencies".` };
  }
  let next = text;
  const added: string[] = [];
  for (const { name, field } of PLACES) {
    for (const at of ["dependencies", "devDependencies"] as const) {
      const range = (json[at] as JsonObject | undefined)?.[name];
      if (range === undefined) continue;
      if (name === NPM_PACKAGE && at === "dependencies") return { unexpected: `${name} is already in "dependencies".` };
      if (range !== ours[name]) return { unexpected: `${name} is already "${String(range)}".` };
    }
    if (rangeIn(json, field, name) !== undefined) continue;
    next = insert(next, field, name, ours[name] ?? "");
    if (name !== PRODUCT_LAYER.name || moved === undefined) added.push(`${name} to ${field}`);
  }
  if (moved !== undefined) next = without(next, "devDependencies", [PRODUCT_LAYER.name]);
  const summary = [
    ...(moved === undefined ? [] : [`moved ${PRODUCT_LAYER.name} from devDependencies to dependencies`]),
    ...(added.length === 0 ? [] : [`added ${added.join(" and ")}`]),
  ];
  return { text: next, summary: summary.join(", ") };
}

/** What Loupe 0.1.0 and earlier wrote, to tell the original of a file that still holds it. */
function addAsBefore(ranges: Record<string, string>, text: string | undefined): Applied {
  let next = text ?? "";
  for (const name of NAMES) {
    if (rangeIn(readObject(next), "devDependencies", name) === undefined) next = insert(next, "devDependencies", name, ranges[name] ?? "");
  }
  return { text: next, summary: "" };
}

function insert(text: string, field: Field, name: string, range: string): string {
  const edits = jsonc.modify(text, [field, name], range, {
    formattingOptions: jsonFormatting(text),
    getInsertionIndex: (keys) => {
      const at = keys.findIndex((k) => k > name);
      return at === -1 ? keys.length : at;
    },
  });
  return jsonc.applyEdits(text, edits);
}

/** `text` with `names` taken out of `field`. */
function without(text: string, field: Field, names: readonly string[]): string {
  const options = { formattingOptions: jsonFormatting(text) };
  return names
    .filter((name) => rangeIn(readObject(text), field, name) !== undefined)
    .reduce((t, name) => jsonc.applyEdits(t, jsonc.modify(t, [field, name], undefined, options)), text);
}

function candidates(text: string): Candidates {
  const options = { formattingOptions: jsonFormatting(text) };
  const fields = ["dependencies", "devDependencies"] as const;
  const next = fields.reduce((t, field) => without(t, field, NAMES), text);
  // An emptied field redoes the same as none at all; none is likelier, as apply creates it.
  let proposed = [next];
  for (const field of fields) {
    const deps = readObject(next)?.[field];
    if (!isRecord(deps) || Object.keys(deps).length > 0) continue;
    proposed = proposed.flatMap((t) => [jsonc.applyEdits(t, jsonc.modify(t, [field], undefined, options)), t]);
  }
  return { candidates: proposed, fallback: next };
}
