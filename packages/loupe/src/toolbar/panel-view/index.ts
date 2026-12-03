// The panel's view (PER-214): one call takes the page and the selection and
// returns, as typed data with its words, everything the panel shows. The Toolbar's
// components only render it. This file is the only one they import.

import { createReads } from "./reads.js";
import { inspectorBody } from "./inspector.js";
import { changeKeys } from "./keys.js";
import { changeItems, hueOf, listBody, stateItems } from "./list.js";
import { type Page, readPage } from "./page.js";
import { present, scopeView } from "./scopes.js";
import { resetAllView } from "./reset-all.js";
import { share } from "./share.js";
import type { GoneBody, InspectorBody, ListBody, PanelInput, PanelView, SeenComponents } from "./types.js";
import { layerNotice, noticesSaid, overridesOffNotice } from "./notices.js";
import { footerCount, footerCountText, pageName } from "./words.js";

export type * from "./types.js";
export { LAUNCHER_WORDS, OUTLINE_WORDS, SHEET_WORDS } from "./chrome.js";
export { flagsCard } from "./flags.js";
export { isSwitch } from "./inspector.js";
export { sameMembers } from "./share.js";
export {
  COMMAND_WORDS,
  COPY_WORDS,
  FOOTER_WORDS,
  HEADER_WORDS,
  INSPECTOR_WORDS,
  isolate,
  LIST_WORDS,
  sourceText,
  stripText,
  stripView,
  TEXT,
  THIS_INSTANCE,
} from "./words.js";

/** Nothing seen yet: a first call with neither a last view nor a memory. */
const NONE_SEEN: SeenComponents = { route: "", components: new Set() };

/**
 * Reads the page through `input.debug`, each Instance at most once, and decides
 * what the panel shows. It writes nothing, and never throws because an Instance
 * has gone: the selected one then reads "Not on the page now". Given the last
 * view as `input.previous`, it hands back that view's objects wherever nothing in
 * them changed, and that view itself when nothing did.
 */
export function panelView(input: PanelInput): PanelView {
  return share(input.previous ?? null, decide(input));
}

function decide(input: PanelInput): PanelView {
  const { selected } = input;
  const reads = createReads(input.debug);
  const page = readPage(input.debug, input.previous?.seen ?? input.seen ?? NONE_SEEN, input.layer);
  const row = selected === null ? null : (page.rows.find((candidate) => candidate.id === selected) ?? null);
  // The picked scope applies while the Instance has it: mounted, adapted, with a call
  // site for a group, and Overrides on. Otherwise This instance does.
  const view =
    row !== null && row.adapted && input.scope !== "instance" && page.status.overrides
      ? scopeView(page.rows, page.records, row, input.scope)
      : null;
  const scoped = view && present(view, reads);
  const scope = scoped ? input.scope : "instance";
  const keys = changeKeys(page.records, page.rows, page.route);
  const changes = changeItems(keys, page, reads);
  // State props an Instance Override holds: Overrides, but shown as states, not numbered changes.
  const states = stateItems(page, reads);
  const layer = layerNotice(input.layer);
  const overridesOff = page.status.overrides ? null : overridesOffNotice(page.status.reason);
  const body = selected === null ? listBody(page, reads, keys) : inspectorBody(selected, row, page, reads, { scope, scoped }, keys);
  const count = footerCount(changes.length, states.length);
  // `discard` takes a record's target, so it also drops a record whose Instance
  // isn't mounted, where `reset(id)` throws (PER-128).
  const resetAll = page.overrideCount > 0 && page.status.overrides ? page.records.map((record) => record.target) : [];
  return {
    scope,
    seen: page.seen,
    // An Adapter carries its own metadata.
    metaAnchor: row && !row.adapted ? row.anchor : null,
    outline: {
      label: selected === null ? null : (reads.inspect(selected)?.component ?? null),
      members: scoped?.members ?? null,
    },
    instanceCount: page.instanceCount,
    marks: keys.marks,
    header: headerOf(body, page, input.previous ?? null),
    notices: [layer, overridesOff].filter((notice) => notice !== null),
    announcements: noticesSaid(layer, overridesOff),
    footer: {
      count,
      countText: footerCountText(count),
      resetAll,
      // The confirm stands only while there is something for it to drop.
      confirm: input.confirming === true && resetAll.length > 0 ? resetAllView(page, reads, keys, states) : null,
      copyEnabled: page.records.length > 0,
    },
    body,
  };
}

/**
 * What the header names: the page, while nothing is selected; else the selected Instance's
 * component, in the hue the list gives it. An Instance whose component the list no longer has
 * (it unmounted, and nothing holds it) keeps the hue it was shown in, from the last view.
 */
function headerOf(body: ListBody | InspectorBody | GoneBody, page: Page, previous: PanelView | null): PanelView["header"] {
  if (body.kind === "list") return { kind: "page", name: pageName(page.route), route: page.route };
  const component = body.kind === "inspector" ? body.component : (body.component ?? body.identity.name);
  return { kind: "instance", component, hue: hueOf(page, component) ?? hueShown(previous, body.id), title: component };
}

/** The hue the last view's header gave the same Instance; null when it showed another, or none. */
function hueShown(previous: PanelView | null, id: string): number | null {
  if (previous === null || previous.body.kind === "list" || previous.body.id !== id) return null;
  return previous.header.kind === "instance" ? previous.header.hue : null;
}
