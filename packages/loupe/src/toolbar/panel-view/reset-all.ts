// The Reset all confirm (DESIGN.md "Reset all"): what Reset all drops, as the confirm lists it
// before it does. Changes first, in the Proposal's order, then the scopes that only leave
// Instances out, then the State props held open, then the records held for review, each led by
// its component's name as written in code. Reset all drops every record, whatever route it is
// on: a row on another route names it, and the question names this page's route only while
// everything it lists is on it.

import { callSiteLabels } from "../../call-site.js";
import type { RecordRow } from "../../runtime/debug.js";
import type { ScopeTarget } from "../../runtime/store.js";
import type { Keys } from "./keys.js";
import { changeDetail, reachedBy } from "./list.js";
import type { Page } from "./page.js";
import type { Reads } from "./reads.js";
import { glyphOf } from "./rows.js";
import { labelsOf } from "./scopes.js";
import type { StateItem } from "./types.js";
import { FOOTER_WORDS, groupName, leftOutChip, PAGE_LABEL, suspensionReason } from "./words.js";
import type { PropGlyph, ResetAllView, ResetItem } from "@loupe/patterns";

/** The component a record names: its own, at page scope; else the one its id or call site ends in. */
function componentOf(target: ScopeTarget): string {
  return target.scope === "page" ? target.component : callSiteLabels(target.scope === "instance" ? target.id : target.anchor).component;
}

/**
 * The route a record is on: a page record's own; this page's while it reaches a mounted Instance;
 * else, for an Instance, the route it last mounted on. Null where that isn't known: a call site
 * with nothing mounted here, which can be on any route.
 */
function routeOf(record: RecordRow, page: Page, reads: Reads): string | null {
  const { target } = record;
  if (target.scope === "page") return target.route;
  if (record.mounted.length > 0) return page.route;
  return target.scope === "instance" ? (reads.lastSeen(target.id)?.route ?? null) : null;
}

/**
 * A change's glyph: its prop's, read from the first Instance it reaches when one is mounted,
 * else from the prop's name alone. A change of props with different glyphs takes `other`.
 */
function changeGlyph(props: readonly string[], first: string | null, reads: Reads): PropGlyph {
  const rows = first ? (reads.inspect(first)?.rows ?? []) : [];
  const glyphs = new Set(props.map((prop) => glyphOf(rows.find((row) => row.name === prop) ?? { name: prop })));
  const [only] = glyphs;
  return glyphs.size === 1 && only !== undefined ? only : "other";
}

/** What a scope that leaves Instances out is called, as the Inspector's "Left out of …" chip names it. */
function scopeName(target: Exclude<ScopeTarget, { scope: "instance" }>, page: Page): string {
  if (target.scope === "page") return PAGE_LABEL;
  const row = page.rows.find((candidate) => candidate.anchor === target.anchor) ?? null;
  const { enclosing, component } = callSiteLabels(target.anchor);
  return labelsOf(row).group ?? groupName(enclosing, component, null);
}

/** The confirm for the page as it is now: what Reset all would drop, counted and listed. */
export function resetAllView(page: Page, reads: Reads, keys: Keys, states: readonly StateItem[]): ResetAllView {
  const routes: (string | null)[] = [];
  /** A row's route, when it isn't this page's; every row's route counts toward the question. */
  const elsewhere = (record: RecordRow): string | null => {
    const route = routeOf(record, page, reads);
    routes.push(route);
    return route !== null && route !== page.route ? FOOTER_WORDS.confirm.elsewhere(route) : null;
  };
  const changes = keys.changes.map((change): ResetItem => {
    const first = reachedBy(change.record.target, change.record.excluded, page)[0] ?? null;
    return {
      kind: "change",
      component: componentOf(change.record.target),
      text: changeDetail(change.record.values, change.props, first, reads),
      glyph: changeGlyph(change.props, first, reads),
      elsewhere: elsewhere(change.record),
    };
  });
  // A scope that sets nothing but leaves Instances out: Reset all drops it too, so it is listed.
  const leftOut = page.records.flatMap((record): ResetItem[] => {
    const { target } = record;
    if (target.scope === "instance" || record.suspended !== null || record.excluded.length === 0) return [];
    if (Object.keys(record.values).length > 0) return [];
    return [{ kind: "change", component: componentOf(target), text: leftOutChip(scopeName(target, page)), glyph: "other", elsewhere: elsewhere(record) }];
  });
  // A State prop is held open on a mounted Instance: on this page.
  const heldOpen = states.map((state): ResetItem => ({ kind: "held-open", component: state.component, text: state.detail }));
  const review = page.records.flatMap((record): ResetItem[] =>
    record.suspended === null
      ? []
      : [{ kind: "review", component: componentOf(record.target), text: suspensionReason(record.suspended), elsewhere: elsewhere(record) }],
  );
  const here = routes.every((route) => route === page.route);
  return {
    heading: FOOTER_WORDS.confirm.heading(here ? page.route : null),
    sentence: FOOTER_WORDS.confirm.sentence({ changes: changes.length + leftOut.length, heldOpen: heldOpen.length, review: review.length }),
    items: [...changes, ...leftOut, ...heldOpen, ...review],
  };
}
