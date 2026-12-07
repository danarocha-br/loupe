// The panel (PER-140; Paper's "Inspector as property rows" since 2026-11-22): a sheet
// in the column the page makes room for, with a pinned header (the page, or Back
// and the selected Instance's component; the select tools, Hide marks, Hide) and footer
// card (light or dark, ↺ for Reset all, the count, Copy Proposal), with its bar slot over
// it (the copied toast, over the undo offer), and a scrolling middle of cards. The middle
// holds a refused copy's card first, while it stands, then either the page's numbered
// changes and component list (nothing selected) or the inspector: one card of property
// rows, at This instance or, with Select multiple, a group or page scope (PER-134). The scope is
// the select tool, as in Figma: there is no scope control in the middle, only a link
// that widens a call site to the page.
//
// Revision marks: every change the Proposal would list carries its number (c1 reads
// 1) on a badge on its row here and in the change list. On the page, the Instances
// it reaches are outlined for a moment as it lands, and while its row is pointed at.
//
// It renders `PanelView` (PER-214): every decision and word comes from
// `panelView()`, and each button makes the `__loupe` call its data names.

import { type ReactNode, type RefObject, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { LoupeDebug } from "../runtime/debug.js";
import type { ScopeTarget } from "../runtime/store.js";
import { attempt, PropRowView } from "./controls.js";
import { type Column, type Place, SHEET_INSET } from "./dock.js";
import { CopyFlow, type CopyFlowState, CopyLanded, copyLanded, CopyRefused, type Landed, useCopyFlow } from "./copy-flow.js";
import { useEscape } from "./escape.js";
import { FlagsCard } from "./flags.js";
import { usePeek } from "./peek.js";
import { Button, Card, Toggle, useAnnounce, useAnnounceChange } from "@loupe/ui";
import {
  COMMAND_WORDS,
  FOOTER_WORDS,
  type GoneBody,
  HEADER_WORDS,
  type InspectorBody,
  INSPECTOR_WORDS,
  isSwitch,
  type ListBody,
  LIST_WORDS,
  type PanelView,
  SHEET_WORDS,
  stripText,
  stripView,
} from "./panel-view/index.js";
import type { GroupItem, PropItem } from "@loupe/patterns";
import { appLang } from "./app-lang.js";
import {
  AppearsOnInteraction,
  ChangeList,
  GroupRow,
  HeldForReview,
  Identity,
  InspectOnly,
  InstanceNote,
  Legend,
  NoGroup,
  Notice,
  OnThisPage,
  PanelFooter,
  PanelHeader,
  ScopeReset,
  ScopeSection,
  Sheet,
  StartCard,
  StatusStrip,
} from "@loupe/patterns";
import { copyToClipboard } from "./clipboard.js";
import { activeIn, findPlace, focusNeighbour, focusPlace, type Held, heldFocus, OPENERS, placeOf, focusViewHeading } from "./focus-return.js";
import { PageMapView, useMapPlace } from "./page-map.js";
import type { SelectMode } from "./picker.js";
import { type ToolbarStore, useToolbar, useToolbarStore } from "./toolbar-store.js";
import { keepUndoWhile, offerUndo, recordsKey, takeUndo, type UndoOffer, useUndoOffer } from "./undo.js";

/**
 * What the panel draws, and the Toolbar's writes it can't make itself. The selection, its
 * tool, Hide marks and what a row points at are the Toolbar's store's (toolbar-store.ts):
 * the panel's views read the slice they draw and write to it, so a row's hover renders
 * the rows it lights and the outlines, not the panel (ADR 0009).
 */
type PanelProps = {
  debug: LoupeDebug;
  view: PanelView;
  /**
   * The page's version. The view keeps its objects while what it shows is unchanged
   * (`panel-view/share.ts`), so this is what tells the panel the page moved: the
   * dialogs it reads under itself, and the Overrides an undo offer waits on.
   */
  version: number;
  column: Place;
  picking: boolean;
  onTool(mode: SelectMode): void;
  /** Float panel pressed: docks the sheet or floats it. */
  onDock(): void;
  onHide(): void;
  /** Left open, the panel came back with the page as it loaded: its sheet is simply there, with no slide. */
  restored?: boolean;
  /** Hide was pressed: the panel slides back out of the window, and goes once it has. */
  closing?: boolean;
  theme: "light" | "dark";
  onTheme(): void;
};

/**
 * The control focus had in the panel as this render began, or null. Read while rendering,
 * before React swaps the view: once the row that had focus is gone, nothing after the
 * commit can tell that focus was in the panel, nor where (review 2026-11-20). A hook of its
 * own because it reads a ref in render: React Compiler skips this hook rather than `Panel`,
 * whose memoised parts keep a peek or Hide marks from re-rendering the list (ADR 0009, as
 * `usePanelView`).
 */
function useFocusAsDrawn(middle: RefObject<HTMLDivElement | null>): RefObject<Held | null> {
  const held = useRef<Held | null>(null);
  held.current = heldFocus(middle.current?.getRootNode());
  return held;
}

/** The view the panel drew last: what is open, and the kind of view it is. */
type Drawn = { opened: string | null; kind: PanelView["body"]["kind"] };

/** How long after a click in the panel a new view still counts as the click's: it opens in the same task, or the next. */
const CLICK_MS = 1000;

/**
 * Where focus goes as the panel draws (DESIGN.md "Focus follows the work"), when it was in
 * the panel: a new selection, or the same one changing kind, takes it to the new view's
 * heading; back to the list, it goes to the control the selection was made from, while
 * that is drawn, and to the list's heading otherwise; and a focused control that goes, or
 * is turned off, hands it to a neighbour.
 *
 * The control a selection was made from is the one a click (or Enter, or Space) landed on
 * in the list. Focus alone can't say: a select tool armed from a focused start tile keeps
 * focus on the tile while the pick is made on the page, and a pick on the page makes none.
 * It is kept in the store, so it lasts as long as the selection, through Hide and Show.
 */
function useFocusFollows(middle: RefObject<HTMLDivElement | null>, heading: RefObject<HTMLHeadingElement | null>, drawn: Drawn, store: ToolbarStore): void {
  const held = useFocusAsDrawn(middle);
  const last = useRef(drawn);
  const clicked = useRef<{ opener: Element | null; at: number } | null>(null);
  useEffect(() => {
    const box = middle.current;
    if (!box) return;
    // In capture, before the row's own handler makes the selection.
    const click = (event: Event) => {
      clicked.current = { opener: event.target instanceof Element ? event.target.closest(OPENERS) : null, at: performance.now() };
    };
    box.addEventListener("click", click, true);
    return () => box.removeEventListener("click", click, true);
  }, [middle]);
  useEffect(() => {
    const was = last.current;
    last.current = drawn;
    const click = clicked.current && performance.now() - clicked.current.at < CLICK_MS ? clicked.current : null;
    clicked.current = null;
    const focus = held.current;
    const root = middle.current?.getRootNode();
    if (was.opened === drawn.opened && was.kind === drawn.kind) {
      // The same view, and focus fell out of the panel with what it was on, or stayed on a
      // control turned off (Chromium blurs one, other engines keep focus on it): unless what
      // took it away put focus somewhere already (a reset, on the heading).
      if (!focus || !(root instanceof ShadowRoot)) return;
      const { element } = focus;
      const off = element.matches(":disabled");
      if (root.activeElement !== null && !(root.activeElement === element && off)) return;
      // Still there and on (a row the view moved): it takes focus back.
      if (element.isConnected && !off && element instanceof HTMLElement) element.focus();
      if (root.activeElement !== element || off) {
        if (!focusNeighbour(focus)) heading.current?.focus();
      }
      return;
    }
    // A new view opens at the top.
    if (middle.current) middle.current.scrollTop = 0;
    if (was.kind === "list") store.keepOpener(click?.opener ? placeOf(click.opener) : null);
    // Another selection made on the page, not in the panel: the list's control didn't make it.
    else if (drawn.kind !== "list" && was.opened !== drawn.opened && click === null) store.keepOpener(null);
    const back = drawn.kind === "list" ? store.opener() : null;
    if (drawn.kind === "list") store.keepOpener(null);
    if (!focus) return;
    const target = back && middle.current ? findPlace(middle.current, back) : null;
    if (!target || !focusPlace(target)) heading.current?.focus();
  });
}

export function Panel({ debug, view, version, column, picking, onTool, onDock, onHide, restored, closing, theme, onTheme }: PanelProps) {
  const store = useToolbarStore();
  const mode = useToolbar((state) => state.mode);
  const marksHidden = useToolbar((state) => state.marksHidden);
  const middle = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const peeking = usePeek();
  const covered = useCoveredDialog(column, version);
  // Copy Proposal draws in two places: its button in the footer, a refusal's card at the top of the middle.
  const copy = useCopyFlow();
  const notices = view.notices.map((notice) => <Notice key={notice.kind} notice={notice} words={COMMAND_WORDS} onCopy={copyToClipboard} />);
  // The notices' cards come and go with the view; what they say is announced from here.
  useAnnounceChange(view.announcements.alert, { politeness: "assertive" });
  useAnnounceChange(view.announcements.status);
  const { body } = view;
  const opened = body.kind === "list" ? null : body.id;
  // The undo offer, in the footer's bar slot: one subscription, for the slot and the footer.
  const offer = useUndoOffer();
  useFocusKeptInView(middle, offer, copyLanded(copy));
  // The same selection changing kind counts as a new view: an Instance that unmounts swaps
  // the Inspector for Gone (and back when it mounts again), and takes the focused control with it.
  useFocusFollows(middle, heading, { opened, kind: body.kind }, store);
  // The strip, once: drawn with its glyph and its keys in `kbd`, and said by the announcer as it changes.
  const strip = stripView({ picking, mode, covered, marksHidden });
  useStripAnnouncement(stripText(strip), marksHidden);
  return (
    <Sheet
      mode={column.mode}
      restored={restored === true}
      switching={column.switching}
      peeking={peeking}
      closing={closing === true}
      width={column.width}
      words={SHEET_WORDS}
      middleRef={middle}
      header={
        <>
          <PanelHeader
            view={view.header}
            mode={mode}
            armed={picking}
            marksHidden={marksHidden}
            // Offered where the window is wide enough to dock; pressed while the sheet floats.
            dock={column.dockable ? { floating: column.mode === "floating" } : null}
            words={HEADER_WORDS}
            onTool={onTool}
            onMarks={store.toggleMarks}
            onDock={onDock}
            onBack={() => store.select(null)}
            onHide={onHide}
          />
          <StatusStrip view={strip} />
        </>
      }
      footer={<Footer debug={debug} footer={view.footer} offer={offer} version={version} theme={theme} onTheme={onTheme} copy={copy} heading={heading} />}
    >
      <CopyRefused flow={copy} />
      {body.kind === "list" ? (
        <ComponentList debug={debug} body={body} notices={notices} heading={heading} middle={middle} onTool={onTool} mode={mode} picking={picking} />
      ) : body.kind === "gone" ? (
        <Gone debug={debug} body={body} notices={notices} heading={heading} />
      ) : (
        <Inspector debug={debug} view={view} mode={mode} body={body} notices={notices} heading={heading} />
      )}
    </Sheet>
  );
}

/**
 * The status strip's words, said as they change, except when Hide marks changed them:
 * the toggle reads its own pressed state, so "Outlines are hidden on the page. …" would be
 * said twice. Brought back by something else (a pick ended, a dialog gone), it is said.
 */
function useStripAnnouncement(text: string, marksHidden: boolean): void {
  const announce = useAnnounce();
  const last = useRef({ text, marksHidden });
  useEffect(() => {
    const seen = last.current;
    if (seen.text === text && seen.marksHidden === marksHidden) return;
    const toggled = seen.marksHidden !== marksHidden;
    last.current = { text, marksHidden };
    if (seen.text !== text && !toggled) announce(text);
  });
}

/**
 * Whether a dialog of the app's, fixed to the viewport, reaches under the panel: past the
 * sheet's left edge, docked or floating. A floating sheet's foot isn't read, so a dialog
 * low on the page beside a short sheet counts too.
 * Read on every redraw, and the page's `version` makes one each time an element comes
 * or goes, a dialog that is no Instance included.
 */
function useCoveredDialog(column: Column, _version: number): boolean {
  if (typeof document === "undefined") return false;
  const edge = window.innerWidth - SHEET_INSET - column.width;
  return [...document.querySelectorAll('[role="dialog"], [role="alertdialog"]')].some((dialog) => {
    const rect = dialog.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0 && rect.right > edge;
  });
}

type Heading = { heading: RefObject<HTMLHeadingElement | null> };

/**
 * A view's part: the Toolbar's debug handle, the body it draws, the notices above it and its heading.
 * A row names its Instances to the store's `hover` on `onMouseOver`, never `onMouseEnter`:
 * React drops an enter that comes straight from the app's page when the app renders
 * `<body>` itself, as the App Router does, so a row reached from the page would outline
 * nothing. A repeat as the pointer crosses the row's children changes nothing (`hover` keeps the ids).
 */
type Part<Body> = Heading & { debug: LoupeDebug; body: Body; notices: ReactNode };

/**
 * One component's row, lit while it or its blocks on the map are pointed at. Each row reads
 * its own light from the store, so pointing renders the two rows whose light changes, not
 * the list (ADR 0009). GroupRow, a pattern, takes it as a prop.
 */
function LitGroupRow({ group, store }: { group: GroupItem; store: ToolbarStore }) {
  const lit = useToolbar((state) => state.lit === group.component);
  return (
    <GroupRow
      group={group}
      lit={lit}
      words={INSPECTOR_WORDS}
      onPoint={store.point}
      // Every Instance from the call site at once, as Select multiple picks them; one alone as Select one.
      onSite={(site) => store.select(site.select, site.ids.length > 1 ? "many" : undefined)}
      onInstance={(id) => store.select(id)}
      onHover={store.hover}
    />
  );
}

/** The page map, its blocks lit with their row. */
function LitPageMap({ debug, groups, store }: { debug: LoupeDebug; groups: GroupItem[]; store: ToolbarStore }) {
  const lit = useToolbar((state) => state.lit);
  return <PageMapView debug={debug} groups={groups} lit={lit} onPoint={store.point} onSelect={store.select} />;
}

function ComponentList({
  debug,
  body,
  notices,
  heading,
  middle,
  onTool,
  mode,
  picking,
}: Part<ListBody> & Pick<PanelProps, "onTool" | "picking"> & { mode: SelectMode; middle: RefObject<HTMLDivElement | null> }) {
  const store = useToolbarStore();
  // The page map draws over the middle while a row or the map is pointed at or focused: when and where is decided here.
  const mapPlace = useRef<HTMLDivElement>(null);
  const { place, onPresence } = useMapPlace(middle, mapPlace);
  // One component pointed at, on the map or on its row, lights both. It goes with the list,
  // as the list's own state did: back from an Instance, nothing is lit.
  useEffect(() => () => store.clearLight(), [store]);
  // Notices first, then what is held for review, the start's tiles, and the list's heading, On
  // this page, where focus lands; then the changes, what appears on interaction, and the flags.
  return (
    <>
      {notices}
      {body.notGenerated && <Notice notice={body.notGenerated} words={COMMAND_WORDS} onCopy={copyToClipboard} />}
      <HeldForReview
        items={body.suspended}
        meta={body.suspendedMeta}
        words={LIST_WORDS}
        onKeep={(target) => {
          keepUndoably(debug, target, FOOTER_WORDS.offer.keep);
          // As Discard: the record leaves the card, which may go with it.
          heading.current?.focus();
        }}
        onDiscard={(target) => {
          dropUndoably(debug, target, FOOTER_WORDS.offer.discard);
          // The card may go with its last record: the keyboard stays in the panel, on the view's heading.
          heading.current?.focus();
        }}
      />
      <StartCard words={LIST_WORDS} mode={mode} armed={picking} onTool={onTool} />
      <OnThisPage
        words={LIST_WORDS}
        summary={body.summary}
        headingRef={heading}
        map={place}
        mapRef={mapPlace}
        onPresence={onPresence}
        pageMap={<LitPageMap debug={debug} groups={body.groups} store={store} />}
      >
        {body.groups.map((group) => (
          <LitGroupRow key={group.component} group={group} store={store} />
        ))}
      </OnThisPage>
      <ChangeList changes={body.changes} words={LIST_WORDS} onSelect={(id) => store.select(id)} onHover={store.hover} />
      <AppearsOnInteraction components={body.interaction} words={LIST_WORDS} />
      <FlagsCard />
    </>
  );
}

/**
 * A button that goes once it has done its job (a Reset with nothing left to reset)
 * hands focus to the heading, so a keyboard doesn't fall out of the panel.
 */
function focusHeading(from: HTMLElement) {
  const root = from.getRootNode();
  if (root instanceof ShadowRoot) focusViewHeading(root);
}

/**
 * How long after an undo offer is made the count's next change still counts as the
 * offer's own: the count reaches the view a commit or two after the offer.
 */
const OFFER_COUNT_MS = 500;

/**
 * The footer's announcements: each undo offer as it is made, and the count as it
 * changes, except the one change that comes with an offer (Reset all says "Reset 2
 * Overrides", not "No changes" too). A change made while an offer is still up is said,
 * and so is the count Undo puts back.
 */
function useFooterAnnouncements(offer: UndoOffer | null, count: string): void {
  const announce = useAnnounce();
  const last = useRef({ offer, count, offerCountUntil: 0 });
  useEffect(() => {
    const seen = last.current;
    if (offer !== seen.offer) {
      seen.offer = offer;
      if (offer) announce(offer.text);
      seen.offerCountUntil = offer ? performance.now() + OFFER_COUNT_MS : 0;
    }
    if (count !== seen.count) {
      seen.count = count;
      if (performance.now() < seen.offerCountUntil) seen.offerCountUntil = 0;
      else announce(count);
    }
  });
}

/**
 * A bar coming into the footer's bar slot takes its room from the middle, from its foot: a
 * control focused there, low in the middle, would scroll out of sight under the slot. It is
 * brought back into view, as little as it takes, in the same frame. `offer` and `toast` are
 * what the slot holds.
 */
function useFocusKeptInView(middle: RefObject<HTMLDivElement | null>, offer: UndoOffer | null, toast: Landed | null): void {
  useLayoutEffect(() => {
    const box = middle.current;
    const focused = box && activeIn(box);
    if (focused && box.contains(focused)) focused.scrollIntoView?.({ block: "nearest" });
  }, [middle, offer, toast]);
}

/**
 * Makes one write to one record and offers to put the record back as it was, or held for
 * review where a call site or id it names has changed since (`store.restore`). Nothing in the
 * panel asks before it changes a designer's work, so every reset, Keep and Discard is
 * undoable, as Reset all is.
 */
function writeUndoably(debug: LoupeDebug, target: ScopeTarget, write: () => void, text: (count: number) => string) {
  const key = JSON.stringify(target);
  const saved = debug.records().filter((record) => JSON.stringify(record.target) === key);
  try {
    write();
  } catch {
    // Nothing was written (Overrides went off), so there is nothing to offer back.
    return;
  }
  // A record that only leaves Instances out sets no value, and still counts as one.
  const count = saved.reduce((sum, record) => sum + Math.max(1, Object.keys(record.values).length), 0);
  offerUndo(text(count), () => attempt(() => debug.restore(saved)), recordsKey(debug));
}

/** Drops one record. */
function dropUndoably(debug: LoupeDebug, target: ScopeTarget, text: (count: number) => string) {
  writeUndoably(debug, target, () => debug.discard(target), text);
}

/** Applies a record held for changed code again. Undo puts it back in review. */
function keepUndoably(debug: LoupeDebug, target: ScopeTarget, text: (count: number) => string) {
  writeUndoably(debug, target, () => debug.reapply(target), text);
}

/** `discard` also drops the record of an Instance that isn't mounted, where `reset(id)` throws (PER-128). */
function ResetInstance({ debug, id, enabled }: { debug: LoupeDebug; id: string; enabled: boolean }) {
  return (
    <Button
      disabled={!enabled}
      onClick={(event) => {
        const button = event.currentTarget;
        dropUndoably(debug, { scope: "instance", id }, FOOTER_WORDS.offer.reset);
        focusHeading(button);
      }}
    >
      {INSPECTOR_WORDS.resetInstance}
    </Button>
  );
}

/** "Not on the page now": what it was and where it is written, why it may be gone, and what it still holds. */
function Gone({ debug, body, notices, heading }: Part<GoneBody>) {
  const store = useToolbarStore();
  return (
    <>
      <Card look="divided">
        <Identity
          identity={body.identity}
          words={INSPECTOR_WORDS}
          heading={heading}
          actions={body.canReset ? <ResetInstance debug={debug} id={body.id} enabled /> : undefined}
        />
      </Card>
      {notices}
    </>
  );
}

function Inspector({ debug, mode, view, body, notices, heading }: Part<InspectorBody> & Pick<PanelProps, "view"> & { mode: SelectMode }) {
  const store = useToolbarStore();
  const { hold } = body;
  // State props first: a menu's `open` is the switch a designer reaches for.
  const switches = body.editable.filter(isSwitch).sort((a, b) => Number(b.state) - Number(a.state));
  const cards = body.editable.filter((item) => !isSwitch(item));
  // At This instance the State prop's own switch holds it; at a wider scope that switch can't, so the button does.
  const holdButton = hold && view.scope !== "instance" ? hold : null;
  const resetInstance = body.editing?.resetInstanceEnabled === true;
  useScopeAnnouncement(body.id, body.said);
  const row = (item: PropItem) => <PropRowView key={item.name} item={item} look="pair" debug={debug} onSelect={store.select} onHover={store.hover} />;
  const propRow = (item: PropItem) => <PropRowView key={item.name} item={item} debug={debug} onSelect={store.select} onHover={store.hover} />;
  return (
    <>
      {notices}
      <Card look="divided">
        <Identity
          identity={body.identity}
          words={INSPECTOR_WORDS}
          nameLang={appLang()}
          heading={heading}
          actions={
            holdButton || resetInstance ? (
              <>
                {holdButton && (
                  <Toggle
                    tone="changed"
                    pressed={holdButton.held}
                    data-hold={holdButton.prop}
                    onPressedChange={(hold) =>
                      attempt(() =>
                        hold
                          ? debug.set(holdButton.write.id, holdButton.write.prop, true, "instance")
                          : debug.reset(holdButton.write.id, holdButton.write.prop, "instance"),
                      )
                    }
                  >
                    {/* One name, held or not: the toggle says pressed, and draws it as a change, with a lock. */}
                    {INSPECTOR_WORDS.hold(holdButton.prop)}
                  </Toggle>
                )}
                {resetInstance && <ResetInstance debug={debug} id={body.id} enabled />}
              </>
            ) : undefined
          }
          onCrumb={(id) => store.select(id)}
        >
          {mode === "many" && body.editing?.noGroup && view.scope === "instance" && (
            <NoGroup
              noGroup={body.editing.noGroup}
              // Widened, this goes, and the page scope has no call site to narrow back to: focus goes to the heading.
              onScope={(scope) => {
                store.setScope(scope);
                heading.current?.focus();
              }}
            />
          )}
        </Identity>
        {body.note && <InstanceNote note={body.note} />}
        {body.members && (
          <ScopeSection
            members={body.members}
            selected={body.id}
            words={INSPECTOR_WORDS}
            nameLang={appLang()}
            onScope={store.setScope}
            onToggle={(action, ids) => {
              const scope = body.members?.scope;
              if (scope) for (const id of ids) attempt(() => (action === "include" ? debug.include(id, scope) : debug.exclude(id, scope)));
            }}
            onHover={store.hover}
          />
        )}
        {cards.map(propRow)}
        {body.legend && <Legend words={INSPECTOR_WORDS} marks={body.legend} />}
        {switches.map(propRow)}
        {/* Reset this scope ends the rows it can change; Inspect only keeps the card's foot. */}
        {body.members && (
          <ScopeReset
            reset={body.members.reset}
            words={INSPECTOR_WORDS}
            onReset={(target) => {
              dropUndoably(debug, target, FOOTER_WORDS.offer.reset);
              heading.current?.focus();
            }}
          />
        )}
        <InspectOnly key={body.id} inspect={body.inspectFold} row={row} />
      </Card>
    </>
  );
}

/**
 * The selection's scope, said as it moves (Widen, Narrow, Select multiple's Widen to the
 * page) with how far it reaches, and how far it reaches as a box leaves an Instance out or
 * brings it back: the box reads its own state, not the scope's. A new selection says its
 * scope only when it is wider than the Instance (a call site's card, a pick with Select
 * multiple): the heading focus goes to names the Instance alone.
 */
function useScopeAnnouncement(id: string, said: InspectorBody["said"]): void {
  const announce = useAnnounce();
  // No selection seen yet: the Inspector mounts with the selection the list made, a new one.
  const last = useRef<{ id: string | null; said: InspectorBody["said"] }>({ id: null, said });
  useEffect(() => {
    const seen = last.current;
    if (seen.id === id && seen.said === said) return;
    last.current = { id, said };
    if (seen.id !== id) {
      if (said.reach !== null) announce(said.text);
      return;
    }
    if (seen.said.scope !== said.scope) announce(said.text);
    else if (said.reach !== null && seen.said.reach !== said.reach) announce(said.reach);
  });
}

/**
 * The footer: light or dark, ↺ (Reset all), how many changes the Proposal will list and
 * the states it holds open, Copy Proposal; and in its bar slot, over it, the undo offer after
 * a reset, a Discard or a Keep, and the copied toast.
 */
function Footer({
  debug,
  footer,
  version,
  theme,
  onTheme,
  offer,
  copy,
  heading,
}: Pick<PanelProps, "debug" | "version" | "theme" | "onTheme"> & {
  footer: PanelView["footer"];
  /** The undo offer, or null: the undo bar's words, and what Undo takes. */
  offer: UndoOffer | null;
  copy: CopyFlowState;
  /** The view's heading: where focus goes when the confirm goes with nothing left to reset. */
  heading: RefObject<HTMLHeadingElement | null>;
}) {
  useFooterAnnouncements(offer, footer.countText);
  // The offer stays until the Overrides move on from what the drop left (undo.ts). Every
  // change to them moves the page's version; the footer's counts may read the same.
  useEffect(() => {
    if (offer !== null) keepUndoWhile(recordsKey(debug));
  }, [offer, version, debug]);
  // ↺ asks first: its confirm stands over the footer while the store says so, and the view
  // lists what it would drop. It goes with the panel: the next open starts without it.
  const store = useToolbarStore();
  useEffect(() => () => store.confirmResetAll(false), [store]);
  // Nothing left for it to drop (Overrides went off, or the records went some other way): the
  // view takes it down, and so does the store, so the next change can't stand it again unasked.
  const confirming = useToolbar((state) => state.confirming);
  useEffect(() => {
    if (confirming && footer.confirm === null) store.confirmResetAll(false);
  }, [confirming, footer.confirm, store]);
  useEscape("confirm", footer.confirm !== null, () => {
    // The dialog takes Escape itself (ui/alert-dialog) and hands focus back to ↺; claimed only
    // so no layer beneath it hears the key.
  });
  // Where the confirm hands focus as it closes: after Reset all, ↺ is gone, and focus moves to
  // its Undo, the next thing to do, drawn by the same render; after Cancel or Escape, back to ↺,
  // named, since a click needn't have focused it (Safari, Firefox on macOS); and when the view
  // takes it down with nothing left to reset, ↺ is gone too, so to the view's heading.
  const undoButton = useRef<HTMLButtonElement>(null);
  const resetAllButton = useRef<HTMLButtonElement>(null);
  const [answeredReset, setAnsweredReset] = useState(false);
  const confirmReturn = answeredReset ? undoButton : footer.resetAll.length > 0 ? resetAllButton : heading;
  // Undo goes once it is taken: focus moves back to ↺, which has something to reset again,
  // or to the view's heading when ↺ stays hidden.
  const focusResetAll = useRef(false);
  // Copy Proposal's details stand over the whole footer, or over its bar slot while an undo bar
  // stands there, so they never cover it. The popover reads which again whenever it changes,
  // should the bar go while the details stand.
  const frame = useRef<HTMLElement>(null);
  const slot = useRef<HTMLDivElement>(null);
  const detailsOver = offer !== null ? slot : frame;
  useEffect(() => {
    const button = resetAllButton.current;
    if (!focusResetAll.current || offer !== null) return;
    // The view catches up with the restored records a frame later: wait for ↺ to come back.
    if (!button && debug.records().length > 0) return;
    focusResetAll.current = false;
    if (button) button.focus();
    else if (frame.current) focusHeading(frame.current);
  });
  return (
    <PanelFooter
      ref={frame}
      slotRef={slot}
      footer={footer}
      words={FOOTER_WORDS}
      undo={offer?.text ?? null}
      toast={<CopyLanded flow={copy} />}
      theme={theme}
      resetAllRef={resetAllButton}
      undoRef={undoButton}
      confirmReturnFocus={confirmReturn}
      onResetAll={() => {
        setAnsweredReset(false);
        store.confirmResetAll(true);
      }}
      onConfirm={(answer) => {
        setAnsweredReset(answer);
        store.confirmResetAll(false);
        if (!answer) return;
        // Kept so the footer can put them back: Reset all asks first, and is undoable too.
        const saved = debug.records();
        const count = saved.reduce((sum, record) => sum + Object.keys(record.values).length, 0);
        for (const target of footer.resetAll) debug.discard(target);
        offerUndo(FOOTER_WORDS.offer.reset(count), () => attempt(() => debug.restore(saved)), recordsKey(debug));
      }}
      onUndo={() => {
        focusResetAll.current = true;
        takeUndo();
      }}
      onTheme={onTheme}
      copy={<CopyFlow flow={copy} nothingToCopy={footer.copyEnabled ? null : FOOTER_WORDS.nothingToCopy} over={detailsOver} />}
    />
  );
}
