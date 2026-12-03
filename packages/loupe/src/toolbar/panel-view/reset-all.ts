// The Reset all confirm (DESIGN.md "Reset all"): what Reset all drops, as the confirm lists it
// before it does. Changes first, in the Proposal's order, then the State props held open,
// then the records held for review, each led by its component's name as written in code.

import { callSiteLabels } from "../../call-site.js";
import type { ScopeTarget } from "../../runtime/store.js";
import type { Keys } from "./keys.js";
import { changeDetail, reachedBy } from "./list.js";
import type { Page } from "./page.js";
import type { Reads } from "./reads.js";
import { glyphOf } from "./rows.js";
import type { StateItem } from "./types.js";
import { FOOTER_WORDS, suspensionReason } from "./words.js";
import type { PropGlyph, ResetAllView, ResetItem } from "@loupe/patterns";

/** The component a record names: its own, at page scope; else the one its id or call site ends in. */
function componentOf(target: ScopeTarget): string {
  return target.scope === "page" ? target.component : callSiteLabels(target.scope === "instance" ? target.id : target.anchor).component;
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
  const changes = keys.changes.map((change): ResetItem => {
    const first = reachedBy(change.record.target, change.record.excluded, page)[0] ?? null;
    return {
      kind: "change",
      component: componentOf(change.record.target),
      text: changeDetail(change.record.values, change.props, first, reads),
      glyph: changeGlyph(change.props, first, reads),
    };
  });
  const heldOpen = states.map((state): ResetItem => ({ kind: "held-open", component: state.component, text: state.detail }));
  const review = page.records.flatMap((record): ResetItem[] =>
    record.suspended === null ? [] : [{ kind: "review", component: componentOf(record.target), text: suspensionReason(record.suspended) }],
  );
  return {
    heading: FOOTER_WORDS.confirm.heading(page.route),
    sentence: FOOTER_WORDS.confirm.sentence({ changes: changes.length, heldOpen: heldOpen.length, review: review.length }),
    items: [...changes, ...heldOpen, ...review],
  };
}
