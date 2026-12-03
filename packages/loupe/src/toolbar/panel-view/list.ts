// The component list (nothing selected): every component on the page with its
// verdict and its Instances, the records Suspended for review, and the components
// seen on this page that aren't mounted now.

import type { ScopeTarget } from "../../runtime/store.js";
import { formatCurrent } from "../format.js";
import { callSiteLabels } from "../../call-site.js";
import type { ChangeKey, Keys } from "./keys.js";
import { notGeneratedNotice } from "./notices.js";
import { instanceRecord, type Page } from "./page.js";
import type { Reads } from "./reads.js";
import type { InstanceRow } from "../../runtime/debug.js";
import type { ListBody, StateItem } from "./types.js";
import type { CallSiteItem, ChangeItem, GroupItem, InstanceItem, Tag } from "@loupe/patterns";
import { componentVerdict } from "./verdict.js";
import { MAP_HUES } from "@loupe/patterns/tokens";
import {
  blockLead,
  heldValues,
  inspectText,
  instanceLabel,
  listSummary,
  LIST_WORDS,
  NOT_GENERATED,
  notMountedNote,
  NOT_SET,
  overridesNote,
  pageName,
  reachText,
  siteNames,
  sitesText,
  siteWhere,
  stateDetail,
  suspendedMeta,
  suspensionReason,
  TAGS,
  targetFullLabel,
  targetLabel,
  timesText,
  unmountedTag,
} from "./words.js";

/** The list's order: most used first, so the bars read as a ranking; ties stay alphabetical. */
const ranked = (page: Page) => [...page.groups].sort((a, b) => b.instances.length - a.instances.length);

/** The hue of the list's row at `index`: one of the map's, in turn. */
const hueAt = (index: number) => index % MAP_HUES.length;

/** A component's hue, by its place in the list; null when the list doesn't have it. */
export function hueOf(page: Page, component: string): number | null {
  const at = ranked(page).findIndex((group) => group.component === component);
  return at === -1 ? null : hueAt(at);
}

export function listBody(page: Page, reads: Reads, keys: Keys): ListBody {
  const marked = new Map(keys.marks.map((mark) => [mark.id, mark.keys]));
  const most = Math.max(1, ...page.groups.map((group) => group.instances.length));
  const groups = ranked(page).map((group, index): GroupItem => {
    const verdict = componentVerdict(group, reads, page);
    const notGenerated = !verdict.supported && verdict.reason === "not-generated";
    const notes: GroupItem["notes"] = [];
    // The verdict's words, first: the row has no status chip, and its tooltip (`statusTitle`) is the command to run.
    if (notGenerated) notes.push({ kind: "not-generated", text: NOT_GENERATED.text });
    if (group.overrides > 0) notes.push({ kind: "overrides", text: overridesNote(group.overrides) });
    if (page.stale.has(group.component)) notes.push({ kind: "stale", text: TAGS.stale.text });
    if (group.held.length > 0) notes.push({ kind: "not-mounted", text: notMountedNote(group.held.length) });
    // Why it is inspect only is the eye's, in the row's tooltip (`statusTitle`): the line keeps Not generated yet and what changed.
    const mounted = group.instances.map((row, nth): InstanceItem => {
      const tags: Tag[] = [];
      if (row.rendered === "server") tags.push(TAGS.server);
      if (instanceRecord(page.records, row.id)?.suspended) tags.push(TAGS.suspended);
      const label = instanceLabel(row.id, row.hint);
      const name = reads.name(row.id);
      return {
        id: row.id,
        label,
        name,
        keys: marked.get(row.id) ?? [],
        mounted: true,
        tags,
        values: [],
        // Loupe's words, then the Instance's own: what it shows on screen is the app's, in its language.
        block: { lead: blockLead(group.component, nth + 1, group.instances.length), who: name ?? label, own: name !== null },
      };
    });
    const unmounted = group.held.map(
      (entry): InstanceItem => ({
        id: entry.id,
        label: instanceLabel(entry.id, entry.lastSeen?.hint ?? null),
        name: null,
        keys: [],
        mounted: false,
        tags: [unmountedTag(entry.record.suspended !== null)],
        // A Suspended record's values are on the "Held for review" card above.
        values: entry.record.suspended ? [] : heldValues(entry.record.values, entry.lastSeen),
        block: null,
      }),
    );
    return {
      component: group.component,
      count: timesText(group.instances.length),
      mountedCount: group.instances.length,
      share: group.instances.length / most,
      // A component with nothing mounted has no tag, and no eye either.
      inspectOnly: !verdict.supported && verdict.status !== null ? LIST_WORDS.onPage.inspectOnly : null,
      sites: callSites(group.instances, reads, verdict.supported),
      sitesText: sitesText(new Set(group.instances.map((row) => row.anchor)).size),
      verdict,
      statusTitle: verdict.supported ? null : notGenerated ? page.command : verdict.reasonText,
      notes,
      outlineIds: group.instances.map((row) => row.id),
      instances: [...mounted, ...unmounted],
      hue: hueAt(index),
      mapTitle: `${group.component} ${timesText(group.instances.length)}`,
    };
  });
  const notGenerated = page.groups.map((group) => group.component).filter((component) => page.notGenerated.has(component));
  // Suspended for review (PER-95): they apply to nothing until discarded.
  const suspended = page.records.flatMap((record) =>
    record.suspended === null
      ? []
      : [
          {
            target: record.target,
            label: targetLabel(record.target),
            full: targetFullLabel(record.target),
            why: suspensionReason(record.suspended),
            values: heldValues(record.values, record.target.scope === "instance" ? reads.lastSeen(record.target.id) : null),
          },
        ],
  );
  return {
    kind: "list",
    page: { name: pageName(page.route), route: page.route },
    notGenerated: notGeneratedNotice(notGenerated, page.command),
    suspended,
    suspendedMeta: suspendedMeta(suspended.length),
    summary: listSummary(page.groups.length),
    changes: changeItems(keys, page, reads),
    groups,
    interaction: page.interaction,
  };
}

/** A component's mounted Instances by call site, in page order, each named by what its Instances show. */
function callSites(rows: readonly InstanceRow[], reads: Reads, supported: boolean): CallSiteItem[] {
  const bySite = new Map<string, InstanceRow[]>();
  for (const row of rows) bySite.set(row.anchor, [...(bySite.get(row.anchor) ?? []), row]);
  return [...bySite].map(([anchor, siteRows]) => {
    const [first] = siteRows as [InstanceRow];
    const instances = siteRows.map((row) => {
      const label = reads.name(row.id) ?? instanceLabel(row.id, row.hint);
      return { id: row.id, label, inspect: inspectText(label) };
    });
    const label = siteWhere(anchor, first.hint);
    const names = siteNames(instances.map((instance) => instance.label));
    return {
      anchor,
      label,
      names,
      ids: instances.map((instance) => instance.id),
      inspect: inspectText(`${label}: ${names}`),
      instances,
      select: first.id,
      // An Instance on the server, or one with no Adapter, keeps the component's own word.
      supported: supported && siteRows.every((row) => row.rendered === "client" && row.adapted),
    };
  });
}

/** The plot key's numbered changes as the panel lists them: what each changes, from what to what, and where. */
export function changeItems(keys: Keys, page: Page, reads: Reads): ChangeItem[] {
  return keys.changes.map(({ n, record, props }): ChangeItem => {
    const reached = reachedBy(record.target, record.excluded, page);
    const [first] = reached;
    const named = first ? reads.name(first) : null;
    return {
      n,
      props: props.join(", "),
      detail: changeDetail(record.values, props, first ?? null, reads),
      where: named ? reachText(named, reached.length) : targetLabel(record.target),
      select: first ?? null,
      reached,
    };
  });
}

/**
 * What a change sets, each prop from the app's value to the Override's: 'variant "ghost" →
 * "outline"', the app's value read from `first`, the first mounted Instance it reaches; with
 * none mounted, each prop and the Override's value alone.
 */
export function changeDetail(values: Readonly<Record<string, unknown>>, props: readonly string[], first: string | null, reads: Reads): string {
  return props
    .map((prop) => {
      const from = first ? (reads.appValue(first, prop)?.label ?? NOT_SET) : null;
      const to = formatCurrent(values[prop]);
      return from === null ? `${prop} → ${to}` : `${prop} ${from} → ${to}`;
    })
    .join(", ");
}

/** The mounted Instances a change reaches now, in page order: its own, or those its scope reaches. */
export const reached = (change: Pick<ChangeKey, "record">, page: Page) => reachedBy(change.record.target, change.record.excluded, page);

/** Each State prop an Instance Override holds: what the Proposal lists as a state shown, not a change. */
export function stateItems(page: Page, reads: Reads): StateItem[] {
  const stateProps = new Map(page.rows.map((row) => [row.id, row.stateProps]));
  return page.records.flatMap((record) => {
    if (record.target.scope !== "instance" || record.suspended) return [];
    const { id } = record.target;
    const held = Object.keys(record.values).filter((prop) => stateProps.get(id)?.includes(prop));
    const mounted = page.rows.some((row) => row.id === id && row.rendered === "client");
    const where = (mounted ? reads.name(id) : null) ?? targetLabel(record.target);
    const { component } = callSiteLabels(id);
    return held.map((prop) => ({ detail: stateDetail(prop, formatCurrent(record.values[prop])), where, component }));
  });
}

/** The mounted Instances a change reaches now, in page order: its own, or those its scope reaches. */
function reachedBy(target: ScopeTarget, excluded: readonly string[], page: Page): string[] {
  return page.rows
    .filter((candidate) => {
      if (candidate.rendered !== "client" || excluded.includes(candidate.id)) return false;
      switch (target.scope) {
        case "instance":
          return candidate.id === target.id;
        case "group":
          return candidate.anchor === target.anchor;
        case "page":
          return candidate.component === target.component && page.route === target.route;
      }
    })
    .map((candidate) => candidate.id);
}
