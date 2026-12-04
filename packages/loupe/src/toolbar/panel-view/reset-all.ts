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
import { leftOutOf } from "./scopes.js";
import type { StateItem } from "./types.js";
import { FOOTER_WORDS, suspensionReason } from "./words.js";
import type { PropGlyph, ResetAllView, ResetItem } from "@loupe/patterns";

/** The component a record names: its own, at page scope; else the one its id or call site ends in. */
function componentOf(target: ScopeTarget): string {
  return target.scope === "page" ? target.component : callSiteLabels(target.scope === "instance" ? target.id : target.anchor).component;
}

/**
 * The route a record is on: a page record's own; this page's while an Instance it names is mounted
 * here (a call site's, left out or not); else, for an Instance, the route it last mounted on. Null
 * where that isn't known: a call site with nothing mounted here, which can be on any route.
 */
function routeOf(record: RecordRow, page: Page, reads: Reads): string | null {
  const { target } = record;
  if (target.scope === "page") return target.route;
  if (target.scope === "group") return page.rows.some((row) => row.anchor === target.anchor) ? page.route : null;
  return record.mounted.length > 0 ? page.route : (reads.lastSeen(target.id)?.route ?? null);
}

/** A row's words for the route it is on, when that isn't this page's. */
function elsewhereOf(route: string | null, page: Page): string | null {
  return route !== null && route !== page.route ? FOOTER_WORDS.confirm.elsewhere(route) : null;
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

/** The confirm for the page as it is now: what Reset all would drop, counted and listed. */
export function resetAllView(page: Page, reads: Reads, keys: Keys, states: readonly StateItem[]): ResetAllView {
  // Each row with the route it is on: what its own words name, and what the question does.
  type Listed = { item: ResetItem; route: string | null };
  const changes = keys.changes.map(({ record, props }): Listed => {
    const first = reachedBy(record.target, record.excluded, page)[0] ?? null;
    const route = routeOf(record, page, reads);
    const text = changeDetail(record.values, props, first, reads);
    return { route, item: { kind: "change", component: componentOf(record.target), text, glyph: changeGlyph(props, first, reads), elsewhere: elsewhereOf(route, page) } };
  });
  // A scope that sets nothing but leaves Instances out: Reset all drops it too, so it is listed,
  // in the words of the Inspector's chip on the Instances it leaves out.
  const leftOut = page.records.flatMap((record): Listed[] => {
    const { target } = record;
    if (target.scope === "instance" || record.suspended !== null || record.excluded.length === 0) return [];
    if (Object.keys(record.values).length > 0) return [];
    const seen =
      (target.scope === "group" ? page.rows.find((row) => row.anchor === target.anchor) : undefined) ??
      record.excluded.map((id) => reads.lastSeen(id)).find((last) => last !== null) ??
      null;
    const route = routeOf(record, page, reads);
    return [{ route, item: { kind: "change", component: componentOf(target), text: leftOutOf(target, seen), glyph: "other", elsewhere: elsewhereOf(route, page) } }];
  });
  // A State prop is held open on a mounted Instance: on this page.
  const heldOpen = states.map((state): Listed => ({ route: page.route, item: { kind: "held-open", component: state.component, text: state.detail } }));
  const review = page.records.flatMap((record): Listed[] => {
    if (record.suspended === null) return [];
    const route = routeOf(record, page, reads);
    return [{ route, item: { kind: "review", component: componentOf(record.target), text: suspensionReason(record.suspended), elsewhere: elsewhereOf(route, page) } }];
  });
  const listed = [...changes, ...leftOut, ...heldOpen, ...review];
  // The question names this page's route only while everything it lists is on it.
  const here = listed.every(({ route }) => route === page.route);
  return {
    heading: FOOTER_WORDS.confirm.heading(here ? page.route : null),
    sentence: FOOTER_WORDS.confirm.sentence({ changes: changes.length + leftOut.length, heldOpen: heldOpen.length, review: review.length }),
    items: listed.map(({ item }) => item),
  };
}
