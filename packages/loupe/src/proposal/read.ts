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

/** `routes[0].changes`, from `routes[0]` and `changes`. */
function field(at: string, key: string): string {
  return at === "" ? key : `${at}.${key}`;
}

function item(at: string, index: number): string {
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
  for (const key of required) if (!Object.hasOwn(fields, key)) fault(field(at, key), "is missing");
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

function textOrNull(value: unknown, at: string): void {
  if (value !== null) text(value, at);
}

function bool(value: unknown, at: string): void {
  if (typeof value !== "boolean") fault(at, "isn't true or false");
}

function boolOrNull(value: unknown, at: string): void {
  if (value !== null) bool(value, at);
}

function number(value: unknown, at: string): void {
  if (typeof value !== "number") fault(at, "isn't a number");
}

function count(value: unknown, at: string): void {
  if (typeof value !== "number" || !Number.isInteger(value) || value < 1) fault(at, "isn't a whole number of 1 or more");
}

function countOrNull(value: unknown, at: string): void {
  if (value !== null) count(value, at);
}

function yes(value: unknown, at: string): void {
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

function nameOrNull(kind: NameKind, value: unknown, at: string): void {
  if (value !== null) name(kind, value, at);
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

function dateTimeOrNull(value: unknown, at: string): void {
  if (value !== null) dateTime(value, at);
}

const CHANGE_ID = /^c\d+$/;
const LINE_HINT = /^\d+:\d+$/;
const APP_CONTROLS_VIA = /^on[A-Z]\w*Change$/;
const SCOPES = ["instance", "call-site", "page"] as const;
const WRITTEN_AS = ["literal", "expression", "spread", "unset", "unknown"] as const;

/**
 * An Instance id taken apart: its anchor, a `~n` the page adds to tell two alike apart,
 * then `#` and its key path, which must be the Instance's own. The anchor is a name or
 * page text, so the id is no longer than the two capped parts it is made of.
 */
function instanceIdField(value: unknown, at: string, keyPath: string): void {
  const id = text(value, at);
  const anchors = [id, id.replace(/~\d+$/, "")].flatMap((base) => {
    if (keyPath === "") return [base.replace(/~\d+$/, "")];
    const tail = `#${keyPath}`;
    return base.endsWith(tail) ? [base.slice(0, -tail.length).replace(/~\d+$/, "")] : [];
  });
  const anchor = anchors.find((entry) => entry !== "" && (isName("anchor", entry) || codePoints(entry) <= PAGE_TEXT_IN_JSON));
  if (anchor === undefined) fault(at, "isn't a call site's id followed by this Instance's key");
}

function project(value: unknown, at: string): void {
  const fields = record(value, at, ["repo", "commit", "dirty", "playgroundVersion", "install"]);
  nameOrNull("repo", fields.repo, field(at, "repo"));
  nameOrNull("commit", fields.commit, field(at, "commit"));
  boolOrNull(fields.dirty, field(at, "dirty"));
  textOrNull(fields.playgroundVersion, field(at, "playgroundVersion"));
  const installAt = field(at, "install");
  if (fields.install === null) return;
  const install = record(fields.install, installAt, ["app", "layer"]);
  name("appPath", install.app, field(installAt, "app"));
  name("path", filled(install.layer, field(installAt, "layer")), field(installAt, "layer"));
}

function route(value: unknown, at: string): void {
  const fields = record(value, at, ["url", "route", "viewport", "dpr", "theme", "flags", "capturedAt", "changes", "statesShown"]);
  // A page's address is the one name with no page-text form: the writer drops one that isn't.
  if (fields.url !== null && !isName("url", text(fields.url, field(at, "url")))) fault(field(at, "url"), "isn't a page's address");
  name("route", fields.route, field(at, "route"));
  if (fields.viewport !== null) {
    const viewport = list(fields.viewport, field(at, "viewport"));
    if (viewport.length !== 2) fault(field(at, "viewport"), "isn't a width and a height");
    viewport.forEach((side, index) => number(side, item(field(at, "viewport"), index)));
  }
  if (fields.dpr !== null) number(fields.dpr, field(at, "dpr"));
  oneOf(fields.theme, field(at, "theme"), ["light", "dark", null]);
  const flags = object(fields.flags, field(at, "flags"));
  for (const key of Object.keys(flags)) name("flag", key, `${field(at, "flags")}[${pageText(key)}]`);
  dateTimeOrNull(fields.capturedAt, field(at, "capturedAt"));
  list(fields.changes, field(at, "changes")).forEach((entry, index) => change(entry, item(field(at, "changes"), index)));
  list(fields.statesShown, field(at, "statesShown")).forEach((entry, index) => stateShown(entry, item(field(at, "statesShown"), index)));
}

function callSite(value: unknown, at: string): void {
  const fields = record(value, at, ["path", "enclosing", "component", "nth", "total", "anchor", "lineHint"], ["anchorCut"]);
  name("path", filled(fields.path, field(at, "path")), field(at, "path"));
  name("enclosing", fields.enclosing, field(at, "enclosing"));
  name("component", filled(fields.component, field(at, "component")), field(at, "component"));
  count(fields.nth, field(at, "nth"));
  countOrNull(fields.total, field(at, "total"));
  name("anchor", filled(fields.anchor, field(at, "anchor")), field(at, "anchor"));
  if (Object.hasOwn(fields, "anchorCut")) yes(fields.anchorCut, field(at, "anchorCut"));
  if (fields.lineHint !== null) matching(fields.lineHint, field(at, "lineHint"), LINE_HINT, "a line and a column");
}

function prop(value: unknown, at: string): void {
  const fields = record(
    value,
    at,
    ["name", "writtenAs"],
    ["current", "currentCut", "currentCounts", "proposed", "proposedUnset", "expression", "perCallSite"],
  );
  name("prop", filled(fields.name, field(at, "name")), field(at, "name"));
  if (typeof fields.current === "string") pageTextField(fields.current, field(at, "current"));
  if (Object.hasOwn(fields, "currentCut")) yes(fields.currentCut, field(at, "currentCut"));
  if (Object.hasOwn(fields, "currentCounts")) {
    const counts = object(fields.currentCounts, field(at, "currentCounts"));
    const keys = Object.keys(counts);
    if (keys.length < 2) fault(field(at, "currentCounts"), "has fewer than 2 values");
    for (const key of keys) {
      const keyAt = `${field(at, "currentCounts")}[${pageText(key)}]`;
      pageTextField(key, keyAt);
      count(counts[key], keyAt);
    }
  }
  if (Object.hasOwn(fields, "proposedUnset")) yes(fields.proposedUnset, field(at, "proposedUnset"));
  oneOf(fields.writtenAs, field(at, "writtenAs"), [...WRITTEN_AS, "varies"]);
  if (Object.hasOwn(fields, "expression")) text(fields.expression, field(at, "expression"));
  if (Object.hasOwn(fields, "perCallSite")) {
    list(fields.perCallSite, field(at, "perCallSite")).forEach((entry, index) => {
      const entryAt = item(field(at, "perCallSite"), index);
      const site = record(entry, entryAt, ["anchor", "writtenAs"], ["expression"]);
      name("anchor", site.anchor, field(entryAt, "anchor"));
      oneOf(site.writtenAs, field(entryAt, "writtenAs"), WRITTEN_AS);
      if (Object.hasOwn(site, "expression")) text(site.expression, field(entryAt, "expression"));
    });
  }
  const proposed = Object.hasOwn(fields, "proposed");
  if (proposed === Object.hasOwn(fields, "proposedUnset")) fault(at, "needs either a proposed value or proposedUnset, not both");
  if (Object.hasOwn(fields, "current") && Object.hasOwn(fields, "currentCounts")) fault(at, "has both current and currentCounts");
  if (Object.hasOwn(fields, "currentCut") && !Object.hasOwn(fields, "current")) fault(field(at, "currentCut"), "is there without current");
  if ((fields.writtenAs === "varies") !== Object.hasOwn(fields, "perCallSite")) {
    fault(field(at, "perCallSite"), fields.writtenAs === "varies" ? "is missing" : "is there when writtenAs isn't varies");
  }
}

function keyed(value: unknown, at: string, required: readonly string[], optional: readonly string[]): Fields {
  const fields = record(value, at, [...required, "keyPath"], [...optional, "keyCut"]);
  pageTextField(fields.keyPath, field(at, "keyPath"));
  if (Object.hasOwn(fields, "keyCut")) yes(fields.keyCut, field(at, "keyCut"));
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
  matching(fields.id, field(at, "id"), CHANGE_ID, "a change's id");
  oneOf(fields.action, field(at, "action"), ["apply", "ask-first"]);
  const askFirst = list(fields.askFirst, field(at, "askFirst"));
  askFirst.forEach((reason, index) => filled(reason, item(field(at, "askFirst"), index)));
  if (fields.action === "apply" && askFirst.length > 0) fault(field(at, "askFirst"), "has reasons on an Apply change");
  if (fields.action === "ask-first" && askFirst.length === 0) fault(field(at, "askFirst"), "has no reason on an Ask first change");
  oneOf(fields.scope, field(at, "scope"), SCOPES);
  name("component", fields.component, field(at, "component"));
  textOrNull(fields.origin, field(at, "origin"));
  list(fields.callSites, field(at, "callSites")).forEach((entry, index) => callSite(entry, item(field(at, "callSites"), index)));
  const props = list(fields.props, field(at, "props"));
  if (props.length === 0) fault(field(at, "props"), "is empty");
  props.forEach((entry, index) => prop(entry, item(field(at, "props"), index)));
  list(fields.instances, field(at, "instances")).forEach((entry, index) => {
    const entryAt = item(field(at, "instances"), index);
    const instance = keyed(entry, entryAt, ["id", "included", "onScreenAtExport"], []);
    bool(instance.included, field(entryAt, "included"));
    bool(instance.onScreenAtExport, field(entryAt, "onScreenAtExport"));
    instanceIdField(instance.id, field(entryAt, "id"), instance.keyPath as string);
  });
  textOrNull(fields.needsCondition, field(at, "needsCondition"));
  list(fields.serverRendered, field(at, "serverRendered")).forEach((entry, index) => {
    const entryAt = item(field(at, "serverRendered"), index);
    const server = keyed(entry, entryAt, ["id", "anchor"], []);
    name("anchor", server.anchor, field(entryAt, "anchor"));
    instanceIdField(server.id, field(entryAt, "id"), server.keyPath as string);
  });
  list(fields.overriddenBy, field(at, "overriddenBy")).forEach((id, index) => matching(id, item(field(at, "overriddenBy"), index), CHANGE_ID, "a change's id"));
  list(fields.alsoRendersOn, field(at, "alsoRendersOn")).forEach((path, index) => name("route", path, item(field(at, "alsoRendersOn"), index)));
  bool(fields.onScreenAtExport, field(at, "onScreenAtExport"));
  textOrNull(fields.note, field(at, "note"));
}

function stateShown(value: unknown, at: string): void {
  const fields = keyed(value, at, ["anchor", "component", "prop", "forced", "controlled", "appControlsVia", "onScreenAtExport"], []);
  name("anchor", fields.anchor, field(at, "anchor"));
  name("component", fields.component, field(at, "component"));
  name("prop", filled(fields.prop, field(at, "prop")), field(at, "prop"));
  bool(fields.controlled, field(at, "controlled"));
  matching(fields.appControlsVia, field(at, "appControlsVia"), APP_CONTROLS_VIA, "a handler's name");
  bool(fields.onScreenAtExport, field(at, "onScreenAtExport"));
}

function held(value: unknown, at: string): void {
  const fields = record(value, at, ["scope", "component", "anchor", "route", "reason", "detail", "props"]);
  oneOf(fields.scope, field(at, "scope"), SCOPES);
  name("component", fields.component, field(at, "component"));
  name("anchor", fields.anchor, field(at, "anchor"));
  name("route", fields.route, field(at, "route"));
  oneOf(fields.reason, field(at, "reason"), ["code-changed", "ambiguous"]);
  text(fields.detail, field(at, "detail"));
  list(fields.props, field(at, "props")).forEach((entry, index) => {
    const entryAt = item(field(at, "props"), index);
    const heldProp = record(entry, entryAt, ["name"], ["proposed", "proposedUnset"]);
    name("prop", heldProp.name, field(entryAt, "name"));
    if (Object.hasOwn(heldProp, "proposedUnset")) yes(heldProp.proposedUnset, field(entryAt, "proposedUnset"));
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
    list(fields.routes, "routes").forEach((entry, index) => route(entry, item("routes", index)));
    list(fields.heldForReview, "heldForReview").forEach((entry, index) => held(entry, item("heldForReview", index)));
  } catch (error) {
    if (!(error instanceof Fault)) throw error;
    const where = error.at === "" ? "This Proposal" : `This Proposal's ${error.at}`;
    return `${where} ${error.problem}. ${COPY_AGAIN}`;
  }
  return data as Proposal;
}

/** The fenced ```json blocks in a text, last first. A fence closes only on its own length. */
function jsonBlocks(pasted: string): string[] {
  const blocks: string[] = [];
  const pattern = /^(`{3,})json[ \t]*\r?\n([\s\S]*?)\r?\n\1[ \t]*$/gm;
  for (let match = pattern.exec(pasted); match !== null; match = pattern.exec(pasted)) blocks.push(match[2] ?? "");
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
