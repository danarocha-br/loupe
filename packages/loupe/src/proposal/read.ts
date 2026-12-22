// The Proposal's reader (ADR 0013): what a designer pasted, the Copy Proposal text or
// its JSON alone, back into a Proposal that passed every check, or one sentence that
// names the first field at fault and says to copy it again. The module that writes a
// Proposal reads it too, so the two can't drift: the names are checked by the patterns
// the writer uses (`strings.ts`), and `read.test.ts` runs one set of Proposals through
// this reader and through `ajv` with `proposal.schema.json`, which must agree. Written
// by hand: `ajv` stays a dev dependency, and the sentences are Loupe's own.
//
// One check goes past the schema: an Instance id is taken apart into its anchor and
// its key, since the schema can't cap the length of a string made of two capped ones.

import { isName, type NameKind, PAGE_TEXT_IN_JSON, pageText } from "./strings.js";
import { FORMAT_VERSION, type Proposal } from "./types.js";

/** The most a pasted Proposal can be, in bytes. */
export const PASTED_MAX_BYTES = 2 * 1024 * 1024;

const COPY_AGAIN = "Copy it again with Copy Proposal in the Loupe panel.";

/** What the reader says of a paste over `PASTED_MAX_BYTES`, before it reads any of it. */
export const TOO_LARGE = `This is over ${PASTED_MAX_BYTES / 1024 / 1024} MiB, more than a Proposal can be. ${COPY_AGAIN}`;

/** A field at fault: where it is, and what is wrong with it. */
class Fault {
  constructor(
    readonly at: string,
    readonly problem: string,
  ) {}
}

function fault(at: string, problem: string): never {
  throw new Fault(at, problem);
}

type Fields = Record<string, unknown>;

/** Where a field is, as the refusal names it: `routes[0].changes`, from `routes[0]` and `changes`. */
function fieldAt(at: string, key: string): string {
  return at === "" ? key : `${at}.${key}`;
}

/** Where a list's item is: `routes[0]`. */
function itemAt(at: string, index: number): string {
  return `${at}[${index}]`;
}

function codePoints(text: string): number {
  let count = 0;
  for (const _ of text) count += 1;
  return count;
}

function object(value: unknown, at: string): Fields {
  if (typeof value !== "object" || value === null || Array.isArray(value)) fault(at, "isn't an object");
  return value as Fields;
}

/** An object with these fields and no other: `required` must be there, `optional` may be. */
function record(value: unknown, at: string, required: readonly string[], optional: readonly string[] = []): Fields {
  const fields = object(value, at);
  for (const key of required) if (!Object.hasOwn(fields, key)) fault(fieldAt(at, key), "is missing");
  const known = new Set([...required, ...optional]);
  for (const key of Object.keys(fields)) {
    if (!known.has(key)) fault(at, `has a field Loupe doesn't write: ${pageText(key)}`);
  }
  return fields;
}

function list(value: unknown, at: string): unknown[] {
  if (!Array.isArray(value)) fault(at, "isn't a list");
  return value;
}

function text(value: unknown, at: string): string {
  if (typeof value !== "string") fault(at, "isn't text");
  return value;
}

function filled(value: unknown, at: string): string {
  const read = text(value, at);
  if (read === "") fault(at, "is empty");
  return read;
}

function bool(value: unknown, at: string): void {
  if (typeof value !== "boolean") fault(at, "isn't true or false");
}

function number(value: unknown, at: string): void {
  if (typeof value !== "number") fault(at, "isn't a number");
}

function wholeNumber(value: unknown, at: string): void {
  if (typeof value !== "number" || !Number.isInteger(value) || value < 1) fault(at, "isn't a whole number of 1 or more");
}

/** A check that also takes null. */
function orNull(check: (value: unknown, at: string) => unknown): (value: unknown, at: string) => void {
  return (value, at) => {
    if (value !== null) check(value, at);
  };
}

const textOrNull = orNull(text);
const boolOrNull = orNull(bool);
const wholeNumberOrNull = orNull(wholeNumber);

function onlyTrue(value: unknown, at: string): void {
  if (value !== true) fault(at, "can only be true");
}

function oneOf(value: unknown, at: string, options: readonly unknown[]): void {
  if (!options.includes(value)) fault(at, `isn't one of ${options.map((option) => JSON.stringify(option)).join(", ")}`);
}

function matching(value: unknown, at: string, pattern: RegExp, what: string): void {
  if (!pattern.test(text(value, at))) fault(at, `isn't ${what}`);
}

/** Page text: at most 500 characters, as the writer caps it. */
function pageTextField(value: unknown, at: string): string {
  const read = text(value, at);
  if (codePoints(read) > PAGE_TEXT_IN_JSON) fault(at, `is over ${PAGE_TEXT_IN_JSON} characters`);
  return read;
}

const NAME_WORDS: Readonly<Record<NameKind, string>> = {
  component: "a component's name",
  enclosing: "a function's name",
  prop: "a prop's name",
  path: "a path from the repo root",
  appPath: "a path from the repo root",
  anchor: "a call site's id",
  route: "a page path",
  url: "a page's address",
  flag: "a flag's key",
  repo: "a repository's name",
  commit: "a commit",
};

/** A name from the code: one by its pattern, or page text, as the writer holds one that isn't. */
function name(kind: NameKind, value: unknown, at: string): string {
  const read = text(value, at);
  if (!isName(kind, read) && codePoints(read) > PAGE_TEXT_IN_JSON) fault(at, `isn't ${NAME_WORDS[kind]}, and is over ${PAGE_TEXT_IN_JSON} characters`);
  return read;
}

// The `date-time` format as `ajv-formats` checks it, so the reader and the schema agree on every string.
const DATE = /^(\d\d\d\d)-(\d\d)-(\d\d)$/;
const DAYS = [0, 31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
const TIME = /^(\d\d):(\d\d):(\d\d(?:\.\d+)?)(z|([+-])(\d\d)(?::?(\d\d))?)?$/i;

function isDate(part: string): boolean {
  const matches = DATE.exec(part);
  if (!matches) return false;
  const year = Number(matches[1]);
  const month = Number(matches[2]);
  const day = Number(matches[3]);
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  return month >= 1 && month <= 12 && day >= 1 && day <= (month === 2 && leap ? 29 : (DAYS[month] ?? 0));
}

function isTime(part: string): boolean {
  const matches = TIME.exec(part);
  if (!matches || !matches[4]) return false;
  const [hour, minute, second] = [Number(matches[1]), Number(matches[2]), Number(matches[3])];
  const sign = matches[5] === "-" ? -1 : 1;
  const [zoneHour, zoneMinute] = [Number(matches[6] ?? 0), Number(matches[7] ?? 0)];
  if (zoneHour > 23 || zoneMinute > 59) return false;
  if (hour <= 23 && minute <= 59 && second < 60) return true;
  // A leap second, at 23:59 UTC only.
  const utcMinute = minute - zoneMinute * sign;
  const utcHour = hour - zoneHour * sign - (utcMinute < 0 ? 1 : 0);
  return (utcHour === 23 || utcHour === -1) && (utcMinute === 59 || utcMinute === -1) && second < 61;
}

function dateTime(value: unknown, at: string): void {
  const parts = text(value, at).split(/t|\s/i);
  if (parts.length !== 2 || !isDate(parts[0] ?? "") || !isTime(parts[1] ?? "")) fault(at, "isn't a date and time");
}

/** The schema's own patterns for these fields, which name nothing in the code; a test holds them equal to `proposal.schema.json`'s. */
export const SCHEMA_PATTERNS = {
  changeId: /^c\d+$/,
  lineHint: /^\d+:\d+$/,
  appControlsVia: /^on[A-Z]\w*Change$/,
} as const;
const { changeId: CHANGE_ID, lineHint: LINE_HINT, appControlsVia: APP_CONTROLS_VIA } = SCHEMA_PATTERNS;

/** The deepest a value in a Proposal can nest: deeper than any prop Loupe reads, and shallow enough to print. */
const VALUE_DEPTH = 64;

/** A JSON value nested at most `VALUE_DEPTH` deep, walked without recursion so no paste can overflow the stack. */
function nestedValue(value: unknown, at: string): void {
  const stack: [unknown, number][] = [[value, 1]];
  for (let next = stack.pop(); next !== undefined; next = stack.pop()) {
    const [inner, depth] = next;
    if (typeof inner !== "object" || inner === null) continue;
    if (depth > VALUE_DEPTH) fault(at, `nests more than ${VALUE_DEPTH} levels deep, more than Loupe reads`);
    for (const child of Object.values(inner)) stack.push([child, depth + 1]);
  }
}
const SCOPES = ["instance", "call-site", "page"] as const;
const WRITTEN_AS = ["literal", "expression", "spread", "unset", "unknown"] as const;

/** An anchor as the reader takes one: a name, or page text. */
function isAnchor(anchor: string): boolean {
  return anchor !== "" && (isName("anchor", anchor) || codePoints(anchor) <= PAGE_TEXT_IN_JSON);
}

/**
 * An Instance id taken apart (`instanceId`, `uniqueId`): its anchor, then `#` and its
 * key path, which must be the Instance's own, then the `~n` the page adds to tell two
 * alike apart. The anchor is a name or page text, so the id is no longer than the two
 * capped parts it is made of. A key that itself ends in `~n` is tried both ways.
 */
function instanceIdField(value: unknown, at: string, keyPath: string): void {
  const id = text(value, at);
  const suffix = `${keyPath === "" ? "" : `#${keyPath}`}`;
  const withoutDuplicate = id.replace(/~\d+$/, "");
  const anchorOf = (whole: string) => (whole.endsWith(suffix) ? whole.slice(0, whole.length - suffix.length) : null);
  const anchors = [anchorOf(id), anchorOf(withoutDuplicate)].filter((anchor): anchor is string => anchor !== null);
  if (!anchors.some(isAnchor)) fault(at, "isn't a call site's id followed by this Instance's key");
}

function project(value: unknown, at: string): void {
  const fields = record(value, at, ["repo", "commit", "dirty", "playgroundVersion", "install"]);
  orNull((value, valueAt) => name("repo", value, valueAt))(fields.repo, fieldAt(at, "repo"));
  orNull((value, valueAt) => name("commit", value, valueAt))(fields.commit, fieldAt(at, "commit"));
  boolOrNull(fields.dirty, fieldAt(at, "dirty"));
  textOrNull(fields.playgroundVersion, fieldAt(at, "playgroundVersion"));
  const installAt = fieldAt(at, "install");
  if (fields.install === null) return;
  const install = record(fields.install, installAt, ["app", "layer"]);
  name("appPath", install.app, fieldAt(installAt, "app"));
  name("path", filled(install.layer, fieldAt(installAt, "layer")), fieldAt(installAt, "layer"));
}

function route(value: unknown, at: string): void {
  const fields = record(value, at, ["url", "route", "viewport", "dpr", "theme", "flags", "capturedAt", "changes", "statesShown"]);
  // A page's address is the one name with no page-text form: the writer drops one that isn't.
  if (fields.url !== null && !isName("url", text(fields.url, fieldAt(at, "url")))) fault(fieldAt(at, "url"), "isn't a page's address");
  name("route", fields.route, fieldAt(at, "route"));
  if (fields.viewport !== null) {
    const viewport = list(fields.viewport, fieldAt(at, "viewport"));
    if (viewport.length !== 2) fault(fieldAt(at, "viewport"), "isn't a width and a height");
    viewport.forEach((side, index) => number(side, itemAt(fieldAt(at, "viewport"), index)));
  }
  if (fields.dpr !== null) number(fields.dpr, fieldAt(at, "dpr"));
  oneOf(fields.theme, fieldAt(at, "theme"), ["light", "dark", null]);
  const flags = object(fields.flags, fieldAt(at, "flags"));
  for (const [key, flag] of Object.entries(flags)) {
    const keyAt = `${fieldAt(at, "flags")}[${pageText(key)}]`;
    name("flag", key, keyAt);
    nestedValue(flag, keyAt);
  }
  orNull(dateTime)(fields.capturedAt, fieldAt(at, "capturedAt"));
  list(fields.changes, fieldAt(at, "changes")).forEach((entry, index) => change(entry, itemAt(fieldAt(at, "changes"), index)));
  list(fields.statesShown, fieldAt(at, "statesShown")).forEach((entry, index) => stateShown(entry, itemAt(fieldAt(at, "statesShown"), index)));
}

function callSite(value: unknown, at: string): void {
  const fields = record(value, at, ["path", "enclosing", "component", "nth", "total", "anchor", "lineHint"], ["anchorCut"]);
  name("path", filled(fields.path, fieldAt(at, "path")), fieldAt(at, "path"));
  name("enclosing", fields.enclosing, fieldAt(at, "enclosing"));
  name("component", filled(fields.component, fieldAt(at, "component")), fieldAt(at, "component"));
  wholeNumber(fields.nth, fieldAt(at, "nth"));
  wholeNumberOrNull(fields.total, fieldAt(at, "total"));
  name("anchor", filled(fields.anchor, fieldAt(at, "anchor")), fieldAt(at, "anchor"));
  if (Object.hasOwn(fields, "anchorCut")) onlyTrue(fields.anchorCut, fieldAt(at, "anchorCut"));
  if (fields.lineHint !== null) matching(fields.lineHint, fieldAt(at, "lineHint"), LINE_HINT, "a line and a column");
}

function prop(value: unknown, at: string): void {
  const fields = record(
    value,
    at,
    ["name", "writtenAs"],
    ["current", "currentCut", "currentCounts", "proposed", "proposedUnset", "expression", "perCallSite"],
  );
  name("prop", filled(fields.name, fieldAt(at, "name")), fieldAt(at, "name"));
  if (typeof fields.current === "string") pageTextField(fields.current, fieldAt(at, "current"));
  else nestedValue(fields.current, fieldAt(at, "current"));
  nestedValue(fields.proposed, fieldAt(at, "proposed"));
  if (Object.hasOwn(fields, "currentCut")) onlyTrue(fields.currentCut, fieldAt(at, "currentCut"));
  if (Object.hasOwn(fields, "currentCounts")) {
    const counts = object(fields.currentCounts, fieldAt(at, "currentCounts"));
    const keys = Object.keys(counts);
    if (keys.length < 2) fault(fieldAt(at, "currentCounts"), "has fewer than 2 values");
    for (const key of keys) {
      const keyAt = `${fieldAt(at, "currentCounts")}[${pageText(key)}]`;
      pageTextField(key, keyAt);
      wholeNumber(counts[key], keyAt);
    }
  }
  if (Object.hasOwn(fields, "proposedUnset")) onlyTrue(fields.proposedUnset, fieldAt(at, "proposedUnset"));
  oneOf(fields.writtenAs, fieldAt(at, "writtenAs"), [...WRITTEN_AS, "varies"]);
  if (Object.hasOwn(fields, "expression")) text(fields.expression, fieldAt(at, "expression"));
  if (Object.hasOwn(fields, "perCallSite")) {
    list(fields.perCallSite, fieldAt(at, "perCallSite")).forEach((entry, index) => {
      const entryAt = itemAt(fieldAt(at, "perCallSite"), index);
      const site = record(entry, entryAt, ["anchor", "writtenAs"], ["expression"]);
      name("anchor", site.anchor, fieldAt(entryAt, "anchor"));
      oneOf(site.writtenAs, fieldAt(entryAt, "writtenAs"), WRITTEN_AS);
      if (Object.hasOwn(site, "expression")) text(site.expression, fieldAt(entryAt, "expression"));
    });
  }
  const proposed = Object.hasOwn(fields, "proposed");
  if (proposed === Object.hasOwn(fields, "proposedUnset")) fault(at, "needs either a proposed value or proposedUnset, not both");
  if (Object.hasOwn(fields, "current") && Object.hasOwn(fields, "currentCounts")) fault(at, "has both current and currentCounts");
  if (Object.hasOwn(fields, "currentCut") && !Object.hasOwn(fields, "current")) fault(fieldAt(at, "currentCut"), "is there without current");
  if ((fields.writtenAs === "varies") !== Object.hasOwn(fields, "perCallSite")) {
    fault(fieldAt(at, "perCallSite"), fields.writtenAs === "varies" ? "is missing" : "is there when writtenAs isn't varies");
  }
}

function keyedRecord(value: unknown, at: string, required: readonly string[], optional: readonly string[]): Fields {
  const fields = record(value, at, [...required, "keyPath"], [...optional, "keyCut"]);
  pageTextField(fields.keyPath, fieldAt(at, "keyPath"));
  if (Object.hasOwn(fields, "keyCut")) onlyTrue(fields.keyCut, fieldAt(at, "keyCut"));
  return fields;
}

function change(value: unknown, at: string): void {
  const fields = record(value, at, [
    "id",
    "action",
    "askFirst",
    "scope",
    "component",
    "origin",
    "callSites",
    "props",
    "instances",
    "needsCondition",
    "serverRendered",
    "overriddenBy",
    "alsoRendersOn",
    "onScreenAtExport",
    "note",
  ]);
  matching(fields.id, fieldAt(at, "id"), CHANGE_ID, "a change's id");
  oneOf(fields.action, fieldAt(at, "action"), ["apply", "ask-first"]);
  const askFirst = list(fields.askFirst, fieldAt(at, "askFirst"));
  askFirst.forEach((reason, index) => filled(reason, itemAt(fieldAt(at, "askFirst"), index)));
  if (fields.action === "apply" && askFirst.length > 0) fault(fieldAt(at, "askFirst"), "has reasons on an Apply change");
  if (fields.action === "ask-first" && askFirst.length === 0) fault(fieldAt(at, "askFirst"), "has no reason on an Ask first change");
  oneOf(fields.scope, fieldAt(at, "scope"), SCOPES);
  name("component", fields.component, fieldAt(at, "component"));
  textOrNull(fields.origin, fieldAt(at, "origin"));
  list(fields.callSites, fieldAt(at, "callSites")).forEach((entry, index) => callSite(entry, itemAt(fieldAt(at, "callSites"), index)));
  const props = list(fields.props, fieldAt(at, "props"));
  if (props.length === 0) fault(fieldAt(at, "props"), "is empty");
  props.forEach((entry, index) => prop(entry, itemAt(fieldAt(at, "props"), index)));
  list(fields.instances, fieldAt(at, "instances")).forEach((entry, index) => {
    const entryAt = itemAt(fieldAt(at, "instances"), index);
    const instance = keyedRecord(entry, entryAt, ["id", "included", "onScreenAtExport"], []);
    bool(instance.included, fieldAt(entryAt, "included"));
    bool(instance.onScreenAtExport, fieldAt(entryAt, "onScreenAtExport"));
    instanceIdField(instance.id, fieldAt(entryAt, "id"), instance.keyPath as string);
  });
  textOrNull(fields.needsCondition, fieldAt(at, "needsCondition"));
  list(fields.serverRendered, fieldAt(at, "serverRendered")).forEach((entry, index) => {
    const entryAt = itemAt(fieldAt(at, "serverRendered"), index);
    const server = keyedRecord(entry, entryAt, ["id", "anchor"], []);
    name("anchor", server.anchor, fieldAt(entryAt, "anchor"));
    instanceIdField(server.id, fieldAt(entryAt, "id"), server.keyPath as string);
  });
  list(fields.overriddenBy, fieldAt(at, "overriddenBy")).forEach((id, index) => matching(id, itemAt(fieldAt(at, "overriddenBy"), index), CHANGE_ID, "a change's id"));
  list(fields.alsoRendersOn, fieldAt(at, "alsoRendersOn")).forEach((path, index) => name("route", path, itemAt(fieldAt(at, "alsoRendersOn"), index)));
  bool(fields.onScreenAtExport, fieldAt(at, "onScreenAtExport"));
  textOrNull(fields.note, fieldAt(at, "note"));
}

function stateShown(value: unknown, at: string): void {
  const fields = keyedRecord(value, at, ["anchor", "component", "prop", "forced", "controlled", "appControlsVia", "onScreenAtExport"], []);
  name("anchor", fields.anchor, fieldAt(at, "anchor"));
  name("component", fields.component, fieldAt(at, "component"));
  name("prop", filled(fields.prop, fieldAt(at, "prop")), fieldAt(at, "prop"));
  nestedValue(fields.forced, fieldAt(at, "forced"));
  bool(fields.controlled, fieldAt(at, "controlled"));
  matching(fields.appControlsVia, fieldAt(at, "appControlsVia"), APP_CONTROLS_VIA, "a handler's name");
  bool(fields.onScreenAtExport, fieldAt(at, "onScreenAtExport"));
}

function heldEntry(value: unknown, at: string): void {
  const fields = record(value, at, ["scope", "component", "anchor", "route", "reason", "detail", "props"]);
  oneOf(fields.scope, fieldAt(at, "scope"), SCOPES);
  name("component", fields.component, fieldAt(at, "component"));
  name("anchor", fields.anchor, fieldAt(at, "anchor"));
  name("route", fields.route, fieldAt(at, "route"));
  oneOf(fields.reason, fieldAt(at, "reason"), ["code-changed", "ambiguous"]);
  text(fields.detail, fieldAt(at, "detail"));
  list(fields.props, fieldAt(at, "props")).forEach((entry, index) => {
    const entryAt = itemAt(fieldAt(at, "props"), index);
    const heldProp = record(entry, entryAt, ["name"], ["proposed", "proposedUnset"]);
    name("prop", heldProp.name, fieldAt(entryAt, "name"));
    if (Object.hasOwn(heldProp, "proposedUnset")) onlyTrue(heldProp.proposedUnset, fieldAt(entryAt, "proposedUnset"));
    nestedValue(heldProp.proposed, fieldAt(entryAt, "proposed"));
  });
}

/** Whether `data` is a Proposal this Loupe reads: the Proposal, or one sentence that names the first field at fault. */
export function checkProposal(data: unknown): Proposal | string {
  if (typeof data !== "object" || data === null || Array.isArray(data) || !Object.hasOwn(data, "formatVersion")) {
    return "That JSON isn't a Loupe Proposal.";
  }
  const version = (data as Fields).formatVersion;
  if (version !== FORMAT_VERSION) {
    return typeof version === "number"
      ? `This Proposal is format ${version}; this Loupe reads format ${FORMAT_VERSION}. ${COPY_AGAIN}`
      : `This Proposal's formatVersion isn't a number. ${COPY_AGAIN}`;
  }
  try {
    const fields = record(data, "", ["formatVersion", "title", "createdAt", "designer", "project", "howToApply", "routes", "heldForReview"]);
    filled(fields.title, "title");
    dateTime(fields.createdAt, "createdAt");
    if (fields.designer !== null) filled(fields.designer, "designer");
    project(fields.project, "project");
    filled(fields.howToApply, "howToApply");
    list(fields.routes, "routes").forEach((entry, index) => route(entry, itemAt("routes", index)));
    list(fields.heldForReview, "heldForReview").forEach((entry, index) => heldEntry(entry, itemAt("heldForReview", index)));
  } catch (error) {
    if (!(error instanceof Fault)) throw error;
    const where = error.at === "" ? "This Proposal" : `This Proposal's ${error.at}`;
    return `${where} ${error.problem}. ${COPY_AGAIN}`;
  }
  return data as Proposal;
}

/**
 * The fenced ```json blocks in a text, last first, in one pass over its lines. A fence
 * closes only on its own length; inside one, another fence is text, and one left open
 * at the end runs to the end, as Markdown reads it, so it is no block.
 */
function jsonBlocks(pasted: string): string[] {
  const blocks: string[] = [];
  let open: { fence: string; lines: string[] } | null = null;
  for (const line of pasted.split(/\r?\n/)) {
    if (open === null) {
      const fence = /^(`{3,})json[ \t]*$/.exec(line)?.[1];
      if (fence !== undefined) open = { fence, lines: [] };
    } else if (line.trimEnd() === open.fence && /^`+[ \t]*$/.test(line)) {
      blocks.push(open.lines.join("\n"));
      open = null;
    } else open.lines.push(line);
  }
  return blocks.reverse();
}

/**
 * The Proposal in what a designer pasted: the Copy Proposal text, whose last fenced
 * JSON block is the Proposal (`text.ts`), so a pasted note can't stand in for it; or
 * the JSON alone. Else a sentence saying why there isn't one Loupe can read.
 */
export function readProposal(pasted: string): Proposal | string {
  if (pasted.length > PASTED_MAX_BYTES || new TextEncoder().encode(pasted).length > PASTED_MAX_BYTES) {
    return TOO_LARGE;
  }
  const trimmed = pasted.trim();
  if (trimmed === "") return "Nothing to read: pass the copied Proposal as a file, or pipe it on standard input.";
  const candidates = trimmed.startsWith("{") ? [trimmed] : jsonBlocks(pasted);
  if (candidates.length === 0) return "No Proposal JSON in this text. Copy it again with Copy Proposal in the Loupe panel, and pass the whole text.";
  let data: unknown;
  try {
    data = JSON.parse(candidates[0] ?? "");
  } catch {
    // Not the parser's message: it quotes the pasted text back.
    return `The Proposal JSON doesn't parse. ${COPY_AGAIN}`;
  }
  return checkProposal(data);
}
