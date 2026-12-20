// ScopeSection (ADR 0003, DESIGN.md "Scope (Select multiple)"): who a group or page change
// reaches. The scope's name and a meter, a dot for each of the component's Instances on
// the page in the component's hue (filled where the scope reaches, ringed where one is left
// out, dashed for one rendered on the server, an empty ring for the rest, beyond the scope);
// how far it reaches in words; Widen (or Narrow), and its Instances folded behind their
// count. Opened at a call site, they are a part of their own, "Instances" with how many are
// picked, a box to leave each one out, and the hint at its foot. At the page, each call site
// is a part with its box at the right, its Instances as Toggle chips that press in or out, and a
// server-rendered Instance a row of its own after them.
// `ScopeReset` is Reset this scope, a row the Inspector sets at its card's foot.
//
// It draws `MembersView` in the Inspector's words, and builds none: a box, a chip, Widen and
// Reset go out through its callbacks. See scope-section.md.

import { useState } from "react";
import type { InspectorWords, MemberItem, MembersView, Scope, ScopeMove, SiteItem } from "../view.js";
import { ArrowsInIcon, ArrowsOutIcon, Button, Checkbox, ChevronIcon, Collapsible, CollapsiblePanel, CollapsibleTrigger, Dot, FileIcon, LayersIcon, ResetIcon, RowsIcon, ServerIcon, Toggle } from "@loupe/ui";
import { Breakable, hovering, Meta, TagChip } from "../marks/marks.js";

/** As many dots as the meter can show: past this, the words alone say how far it reaches. */
export const METER_MAX = 12;

/**
 * The meter's dot at `index`: reached, left out, rendered on the server (the scope counts it
 * but never changes it), or beyond the scope.
 */
function reachTone(index: number, { included, total }: MembersView["reach"], server: number) {
  if (index < included) return "current";
  if (index < total) return "current-ring";
  return index < total + server ? "dashed" : "off";
}

export type ScopeSectionProps = {
  members: MembersView;
  /** The Instance in hand: its row reads at 500, followed by "picked". */
  selected: string;
  words: InspectorWords;
  /** The app's language, for the names it wrote. */
  nameLang?: string;
  /** Widen or Narrow pressed. */
  onScope(scope: Scope): void;
  /** A box ticked or unticked, or a chip pressed: bring these back into the scope, or leave them out. */
  onToggle(action: "include" | "exclude", ids: readonly string[]): void;
  /** Outline these Instances on the page while the pointer or focus is on what names them; none clears. */
  onHover(ids: string[]): void;
};

/** Moves the selection to another scope: "Widen to All on page · 7", in Button's `select` variant, wrapping, since a scope's name can be long; its arrows out to the page, in to a call site. */
export function ScopeMoveButton({ move, onScope }: { move: ScopeMove; onScope(scope: Scope): void }) {
  return (
    <Button variant="select" wrap data-scope-move="" data-scope={move.scope} title={move.title} onClick={() => onScope(move.scope)}>
      {/* Where it moves to says which way: a call site widens to the page, the page narrows back to a call site. */}
      {move.scope === "page" ? <ArrowsOutIcon size={12} /> : <ArrowsInIcon size={12} />}
      {move.text}
    </Button>
  );
}

/**
 * Reset this scope: a row at the Inspector card's foot while the scope holds a record, its
 * glyph, its words and what the record holds ("1 change · 3 Instances"). Nothing while it
 * holds none.
 */
export function ScopeReset({ reset, words, onReset }: { reset: MembersView["reset"]; words: InspectorWords; onReset(target: MembersView["reset"]["target"]): void }) {
  if (!reset.enabled) return null;
  return (
    <button type="button" data-scope-reset="" onClick={() => onReset(reset.target)}>
      <span data-scope-reset-glyph="" aria-hidden="true">
        <ResetIcon size={18} />
      </span>
      <span data-scope-reset-title="">{words.resetScope}</span>{" "}
      <Meta mono>{reset.meta}</Meta>
    </button>
  );
}

export function ScopeSection({ members, selected, words, nameLang, onScope, onToggle, onHover }: ScopeSectionProps) {
  const { reach } = members;
  // Open while one is left out, as Figma keeps layers out of the properties until asked.
  const leftOut = members.members.some((member) => member.out);
  // The meter's dots change in turn, outwards from where the reach ended before: Widen fills the
  // new ones one after another, and Narrow empties them from the far end.
  const [meter, setMeter] = useState({ included: reach.included, from: reach.included });
  if (meter.included !== reach.included) setMeter({ included: reach.included, from: meter.included });
  const stepOf = (index: number) => Math.max(0, reach.included >= meter.from ? index - meter.from : meter.from - 1 - index);
  const name = (member: MemberItem) => member.name ?? member.label;
  const memberRow = (member: MemberItem) => {
    const picked = member.id === selected;
    return (
      <li key={member.id} {...hovering(onHover, [member.id])}>
        <Checkbox
          data-member={member.id}
          checked={!member.out}
          disabled={members.suspended}
          onCheckedChange={() => onToggle(member.toggle, [member.id])}
        >
          <span data-scope-row="">
            {/* By name only: the key that tells Instances apart is for engineers, in the tooltip. */}
            <span data-scope-who="" data-out={member.out ? "" : undefined} data-picked={picked ? "" : undefined} title={member.id} dir="auto" lang={member.name ? nameLang : undefined}>
              {name(member)}
            </span>
            {member.tag && <TagChip tag={member.tag} />}
            {picked && <Meta mono>{words.picked}</Meta>}
          </span>
        </Checkbox>
      </li>
    );
  };
  // At the page, an Instance is a chip, a Toggle pressed while it is in the scope, its name the button's.
  // Pressed draws nothing of the Toggle's own: in and out are the chip's look, sunk or dashed.
  const memberChip = (member: MemberItem) => {
    const picked = member.id === selected;
    return (
      <li key={member.id}>
        <Toggle
          variant="soft"
          marksPressed={false}
          // An Instance's name can be long: its words wrap inside the card.
          wrap
          data-scope-chip={member.id}
          data-out={member.out ? "" : undefined}
          data-picked={picked ? "" : undefined}
          // The Instance in hand: its weight shows it; a screen reader hears it as current.
          aria-current={picked ? "true" : undefined}
          pressed={!member.out}
          onPressedChange={() => onToggle(member.toggle, [member.id])}
          disabled={members.suspended}
          title={member.id}
          {...hovering(onHover, [member.id])}
        >
          <span dir="auto" lang={member.name ? nameLang : undefined}>
            {name(member)}
          </span>
        </Toggle>
      </li>
    );
  };
  const site = (item: SiteItem) => {
    const ids = item.members.map((member) => member.id);
    return (
      <fieldset key={item.anchor} data-scope-site="">
        {/* The pointer or focus on the site's box outlines its Instances: focus events bubble to the legend. */}
        <legend {...hovering(onHover, ids)}>
          <span data-scope-glyph="" aria-hidden="true">
            <FileIcon size={18} />
          </span>
          <Checkbox data-site={item.anchor} checked={item.allIn} disabled={members.suspended} boxAt="end" onCheckedChange={() => onToggle(item.toggle.action, item.toggle.ids)}>
            <span data-scope-who="" title={item.anchor}>
              {/* No-break spaces hold the count to the file's line, so a long call site never leaves "· 1" alone on a line. */}
              {item.label}
              {"\u00a0"}
              <span data-scope-count-of="">{`·\u00a0${item.count}`}</span>
            </span>
          </Checkbox>
        </legend>
        <ul role="list" data-scope-chips="">
          {item.members.map(memberChip)}
        </ul>
      </fieldset>
    );
  };
  return (
    <Collapsible defaultOpen={leftOut} data-scope-section="">
      <div data-scope-head="" data-testid="members">
        <div data-scope-title="">
          <div data-scope-lead="">
            <LayersIcon size={18} />
            <h3 title={members.nameTitle ?? undefined}>
              <Breakable text={members.name} />
            </h3>
          </div>
          {reach.page <= METER_MAX && (
            // Another component's meter is another one: its dots are drawn as they are, with nothing to change from.
            <span key={members.hue} data-scope-meter="" data-hue={members.hue ?? undefined} aria-hidden="true">
              {Array.from({ length: reach.page }, (_, index) => (
                <Dot key={index} small tone={reachTone(index, reach, members.server.length)} step={stepOf(index)} />
              ))}
            </span>
          )}
        </div>
        <p data-scope-reach="">
          {reach.lead} <b>{reach.countText}</b>
          {reach.moreText && <> · {reach.moreText}</>}
          {reach.serverText && <> · {reach.serverText}</>}
        </p>
        <div data-scope-actions="">
          {members.widen && <ScopeMoveButton move={members.widen} onScope={onScope} />}
          <CollapsibleTrigger inline data-scope-count="">
            {members.instancesText}
            <ChevronIcon size={12} />
          </CollapsibleTrigger>
        </div>
      </div>
      <CollapsiblePanel>
        <div data-scope-members="">
          {members.sites === null ? (
            <div data-scope-part="" data-scope-instances="">
              <span data-scope-glyph="" aria-hidden="true">
                <RowsIcon size={18} />
              </span>
              <div data-scope-body="">
                <div data-scope-instances-head="">
                  <h4>{words.instances}</h4>{" "}
                  <Meta mono>{members.pickedText}</Meta>
                </div>
                <ul role="list" data-scope-list="">
                  {members.members.map(memberRow)}
                </ul>
                <p data-scope-hint="">{words.untick}</p>
              </div>
            </div>
          ) : (
            // At the page no hint: each chip says itself that it presses in or out.
            members.sites.map(site)
          )}
          {members.server.length > 0 && (
            <ul role="list" data-scope-server-list="" aria-label={words.serverRendered}>
              {members.server.map((server) => (
                <li key={server.id}>
                  <span data-scope-glyph="" aria-hidden="true">
                    <ServerIcon size={18} />
                  </span>
                  <span data-scope-server="" title={server.id}>
                    {server.label}
                  </span>{" "}
                  <Meta mono>{server.tag.text}</Meta>
                </li>
              ))}
            </ul>
          )}
          {members.outUnmounted.length > 0 && (
            <ul role="list" data-scope-out-list="" aria-label={words.leftOutUnmounted}>
              {members.outUnmounted.map((out) => (
                <li key={out.id}>
                  <span data-scope-out="">{out.id}</span> <TagChip tag={out.tag} />
                </li>
              ))}
            </ul>
          )}
        </div>
      </CollapsiblePanel>
    </Collapsible>
  );
}
