// The app's package.json: the Product layer as a dependency, and Loupe's npm package as a devDependency (ADR 0016).
// In a single app, where the layer is a folder and no package, Loupe's npm package alone (ADR 0017).
// Loupe 0.1.0 and earlier put both in "devDependencies"; `init` moves the Product layer out of there.

// jsonc-parser ships UMD as `main`, which Node can't read named exports from.
import jsonc from "jsonc-parser";
import type { LayerPlace } from "../../layer-place.js";
import { NPM_PACKAGE, PRODUCT_LAYER } from "../../names.js";
import type { Applied, TouchPoint } from "../touch-points.js";
import { asideFromBom, type Candidates, isRecord, type JsonObject, jsonFormatting, readObject, revertToCandidate } from "./shared.js";

const FIELDS = ["dependencies", "devDependencies"] as const;
type Field = (typeof FIELDS)[number];

/** Each package Loupe adds: the field it goes in, and the one Loupe 0.1.0 and earlier put it in. */
type Place = { name: string; field: Field; before: Field };
const LAYER: Place = { name: PRODUCT_LAYER.name, field: "dependencies", before: "devDependencies" };
const LOUPE: Place = { name: NPM_PACKAGE, field: "devDependencies", before: "devDependencies" };
/** In this order, so a "dependencies" made here comes first. */
const BOTH = [LAYER, LOUPE] as const;
const LOUPE_ALONE = [LOUPE] as const;

/** What `init` writes: Loupe's exact version, and the range that names a workspace package. */
export type Wanted = { version: string; workspaceRange: string };

export function packageJson(file: string, place: LayerPlace, wanted: Wanted): TouchPoint {
  return place.kind === "folder" ? loupeAlone(file, wanted.version) : layerAndLoupe(file, wanted);
}

/** A single app's: one devDependency. No Loupe has written another form of it. */
function loupeAlone(file: string, version: string): TouchPoint {
  const tp: TouchPoint = {
    id: "package-json",
    role: "adds-dependencies",
    file,
    applyByHand: () => [`In ${file}, add to "${LOUPE.field}", keeping its alphabetical order:`, `  "${LOUPE.name}": "${version}",`],
    revertByHand: `remove ${LOUPE.name} from "${LOUPE.field}"`,
    find(text) {
      const loupe = rangeIn(readObject(text), LOUPE.field, LOUPE.name);
      if (loupe === undefined) return undefined;
      return { canonical: JSON.stringify({ [LOUPE.field]: [LOUPE.name] }), exact: loupe === version };
    },
    apply: (text) => edit(file, { [LOUPE.name]: version }, text, LOUPE_ALONE),
    revert(text) {
      const there = { [LOUPE.name]: rangeIn(readObject(text), LOUPE.field, LOUPE.name) ?? version };
      const redo = { find: tp.find, apply: (t: string | undefined) => edit(file, there, t, LOUPE_ALONE) };
      return revertToCandidate(redo, text, candidates(text, LOUPE_ALONE), "removed Loupe's devDependency");
    },
  };
  return asideFromBom(tp);
}

function layerAndLoupe(file: string, wanted: Wanted): TouchPoint {
  const ranges: Record<string, string> = { [LAYER.name]: wanted.workspaceRange, [LOUPE.name]: wanted.version };
  const tp: TouchPoint = {
    id: "package-json",
    role: "adds-dependencies",
    file,
    applyByHand: () => [
      `In ${file}, add to "${LAYER.field}", keeping its alphabetical order:`,
      `  "${LAYER.name}": "${wanted.workspaceRange}",`,
      `and to "${LOUPE.field}", taking ${LAYER.name} out of it if it is there:`,
      `  "${LOUPE.name}": "${wanted.version}",`,
    ],
    // True of either shape: the text can't say which one the file holds.
    revertByHand: `remove ${LAYER.name} from "${LAYER.field}" or "${LAYER.before}", and ${LOUPE.name} from "${LOUPE.field}"`,
    find(text) {
      const json = readObject(text);
      const loupe = rangeIn(json, LOUPE.field, LOUPE.name);
      const placed = rangeIn(json, LAYER.field, LAYER.name);
      const before = rangeIn(json, LAYER.before, LAYER.name);
      const layer = placed ?? before;
      if (loupe === undefined || layer === undefined) return undefined;
      const exact = loupe === ranges[LOUPE.name] && layer === ranges[LAYER.name];
      // Loupe's version stays out of the hash, so a version bump never reads as drift.
      const now = { [LAYER.field]: { [LAYER.name]: layer }, [LOUPE.field]: [LOUPE.name] };
      // In both fields: added by hand to the new one, and never taken out of the old.
      if (placed !== undefined && before !== undefined) return { canonical: JSON.stringify([now, before]), exact: false, outdated: true };
      const canonical = JSON.stringify(now);
      // As Loupe 0.1.0 and earlier recorded it, and as 0.0.4 and earlier did, with Loupe's version in the hash.
      const older = JSON.stringify([[LOUPE.name], [LAYER.name, layer]]);
      const oldest = (version: string) => JSON.stringify([[LOUPE.name, version], [LAYER.name, layer]]);
      return placed === undefined
        ? { canonical: older, exact, aliases: (version) => [canonical, oldest(version)], outdated: true }
        : { canonical, exact, aliases: (version) => [older, oldest(version)] };
    },
    apply(text) {
      return edit(file, ranges, text, BOTH);
    },
    revert(text) {
      // Checked against the ranges in the file, not the ones this Loupe would add: an upgrade since,
      // or another workspace protocol, must not hide the original.
      const json = readObject(text);
      const there = { ...ranges };
      for (const { name, field, before } of BOTH) there[name] = rangeIn(json, field, name) ?? rangeIn(json, before, name) ?? there[name] ?? "";
      const older = tp.find(text)?.outdated === true;
      const redo = { find: tp.find, apply: (t: string | undefined) => (older ? addAsBefore(there, t) : edit(file, there, t, BOTH)) };
      return revertToCandidate(redo, text, candidates(text, BOTH), "removed Loupe's dependency and devDependency");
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
 * where Loupe 0.1.0 or earlier put it in "devDependencies". `places`: the packages to put, in order.
 */
function edit(file: string, ranges: Record<string, string>, text: string | undefined, places: readonly Place[]): Applied {
  if (text === undefined) return { unexpected: `${file} doesn't exist.` };
  const json = readObject(text);
  if (!json) return { unexpected: `${file} isn't a JSON object.` };
  for (const field of FIELDS) {
    if (json[field] !== undefined && !isRecord(json[field])) return { unexpected: `"${field}" in ${file} isn't an object.` };
  }
  const moved = places.includes(LAYER) ? rangeIn(json, LAYER.before, LAYER.name) : undefined;
  const loupe = rangeIn(json, LOUPE.before, LOUPE.name);
  // An older install, whole: the ranges in the file are the ones it recorded, so they stay as they are.
  const wanted = moved !== undefined && loupe !== undefined ? { [LAYER.name]: moved, [LOUPE.name]: loupe } : ranges;
  if (moved !== undefined && rangeIn(json, LAYER.field, LAYER.name) !== undefined) {
    return { unexpected: `${LAYER.name} is in both "${LAYER.field}" and "${LAYER.before}".` };
  }
  let next = text;
  const added: string[] = [];
  for (const { name, field } of places) {
    for (const at of FIELDS) {
      const range = (json[at] as JsonObject | undefined)?.[name];
      if (range === undefined) continue;
      if (name === LOUPE.name && at !== LOUPE.field) return { unexpected: `${name} is already in "${at}".` };
      if (range !== wanted[name]) return { unexpected: `${name} is already "${String(range)}".` };
    }
    if (rangeIn(json, field, name) !== undefined) continue;
    next = insert(next, field, name, wanted[name] ?? "");
    if (name !== LAYER.name || moved === undefined) added.push(`${name} to ${field}`);
  }
  if (moved !== undefined) next = without(next, LAYER.before, LAYER.name);
  const summary = [
    ...(moved === undefined ? [] : [`moved ${LAYER.name} from ${LAYER.before} to ${LAYER.field}`]),
    ...(added.length === 0 ? [] : [`added ${added.join(" and ")}`]),
  ];
  return { text: next, summary: summary.join(", ") };
}

/** What Loupe 0.1.0 and earlier wrote, to tell the original of a file that still holds it. */
function addAsBefore(ranges: Record<string, string>, text: string | undefined): Applied {
  let next = text ?? "";
  for (const { name, before } of [LOUPE, LAYER]) {
    if (rangeIn(readObject(next), before, name) === undefined) next = insert(next, before, name, ranges[name] ?? "");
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

/** `text` with `name` taken out of `field`, if it is in it. */
function without(text: string, field: Field, name: string): string {
  if (rangeIn(readObject(text), field, name) === undefined) return text;
  return jsonc.applyEdits(text, jsonc.modify(text, [field, name], undefined, { formattingOptions: jsonFormatting(text) }));
}

function candidates(text: string, places: readonly Place[]): Candidates {
  const options = { formattingOptions: jsonFormatting(text) };
  // Each package out of the fields some Loupe has put it in, and no other: one a person added elsewhere stays.
  const next = places.reduce((t, { name, field, before }) => without(without(t, field, name), before, name), text);
  // An emptied field redoes the same as none at all; none is likelier, as apply creates it.
  let proposed = [next];
  for (const field of FIELDS) {
    const deps = readObject(next)?.[field];
    if (!isRecord(deps) || Object.keys(deps).length > 0) continue;
    proposed = proposed.flatMap((t) => [jsonc.applyEdits(t, jsonc.modify(t, [field], undefined, options)), t]);
  }
  return { candidates: proposed, fallback: next };
}
