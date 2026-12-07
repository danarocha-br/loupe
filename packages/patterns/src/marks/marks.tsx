// Marks (ADR 0003, DESIGN.md "Layers"): the small marks the Inspector's patterns and the
// list share. A change's number and an Instance's row of them, a verdict's status chip, a
// tag in `panelView()`'s words, a name that breaks only between its words, a held record's
// values, a card title that leads with a dot, and the count or word beside a title or a
// name. Primitives composed: Badge, Dot, Tag and the status chips' glyphs. A component's hue is CSS
// alone (`[data-hue]`). And `hovering()`, the handlers that outline what a row names on the
// page while it is pointed at or focused. See marks.md.

import { Fragment, type ReactNode } from "react";
import type { InspectorWords, NoticeView, StatusText, Tag as TagText } from "../view.js";
import { Badge, CheckIcon, Dot, type DotTone, EyeIcon, Tag, type TagLook, WarningIcon } from "@loupe/ui";

/**
 * A prop's or a component's name, free to break only where its words meet:
 * `focusable·When·Disabled`, `AlertDialog·Content`, never mid-word.
 */
export function Breakable({ text }: { text: string }) {
  const parts = text.split(/(?<=[a-z0-9])(?=[A-Z])/);
  return (
    <>
      {parts.map((part, index) => (
        <Fragment key={index}>
          {index > 0 && <wbr />}
          {part}
        </Fragment>
      ))}
    </>
  );
}

/** One change's number, the one the Proposal's change id shows: read as "Change 1", never a bare "1". `disabled`: what it numbers isn't mounted. */
export function ChangeKey({ n, words, disabled }: { n: number; words: Pick<InspectorWords, "change">; disabled?: boolean }) {
  const { label, title } = words.change(n);
  return <Badge n={n} label={label} title={title} disabled={disabled} />;
}

/** An Instance's or a row's change numbers, side by side; nothing when none reach it. */
export function Keys({ keys, words }: { keys: readonly number[]; words: Pick<InspectorWords, "change"> }) {
  if (keys.length === 0) return null;
  return (
    <span data-keys="">
      {keys.map((n) => (
        <ChangeKey key={n} n={n} words={words} />
      ))}
    </span>
  );
}

/** A status in words: a verdict, or a plain one ("Not on the page now") when it has no kind. `panelView()`'s `StatusText`. */
export type Status = StatusText;

/** Each status's look and the mark it leads with: Supported in `ok` after a tick; the others plain, after a warning, an eye, or an off ring for a plain status. */
const STATUS_CHIP: Record<NonNullable<Status["kind"]> | "plain", { look: TagLook; mark: ReactNode }> = {
  supported: { look: "ok", mark: <CheckIcon size={12} /> },
  "not-generated": { look: "plain", mark: <WarningIcon size={12} /> },
  "inspect-only": { look: "plain", mark: <EyeIcon size={12} /> },
  plain: { look: "plain", mark: <Dot tone="off" /> },
};

/** A verdict in words, a status chip on Tag, led by its kind's mark. */
export function StatusChip({ status }: { status: Status }) {
  const kind = status.kind ?? "plain";
  const { look, mark } = STATUS_CHIP[kind];
  return (
    <Tag look={look} icon={mark}>
      {status.text}
    </Tag>
  );
}

const TAG_LOOK: Record<TagText["kind"], TagLook> = {
  server: "plain",
  suspended: "idle",
  "not-mounted": "dashed",
  stale: "plain",
  "left-out": "plain",
  "left-out-unmounted": "dashed",
  "not-visible": "dashed",
};

/** One of `panelView()`'s tags, in the look its kind takes: dashed for what isn't there now, an idle ring for what is held aside. */
export function TagChip({ tag }: { tag: TagText }) {
  return <Tag look={TAG_LOOK[tag.kind]}>{tag.text}</Tag>;
}

/** A held record's values, a line each, in small mono: what it would set, beside what the app last showed. */
export function HeldValues({ values }: { values: readonly string[] }) {
  return (
    <ul role="list" data-held-values="" data-testid="held-values">
      {values.map((value, index) => (
        <li key={index}>{value}</li>
      ))}
    </ul>
  );
}

/**
 * What counts a card's title, at the head's right: "9 components", "2 · apply to nothing".
 * `mono`: small mono, for a word that says why or which, a prop's reason ("FUNCTION") or the member that is "picked", and for the counts of On this page and Held for review.
 */
export function Meta({ mono, children }: { mono?: boolean; children: ReactNode }) {
  return <span data-meta={mono ? "mono" : ""}>{children}</span>;
}

/** The dot a notice's tone draws: a failure's `error`, a warning's `changed`. The contract's tones stay what `panelView()` names them. A notice now leads with its kind's glyph, so nothing draws this. */
export const NOTICE_DOT = { alert: "error", amber: "changed" } as const satisfies Record<NoticeView["tone"], DotTone>;

/** A card's title that leads with a dot. Its words may be a heading. */
export function DotTitle({ tone, children }: { tone: DotTone; children: ReactNode }) {
  return (
    <div data-dot-title="">
      {/* Dot's props are a union, an idle ring taking no size: each branch names its own. */}
      {tone === "idle" ? <Dot tone="idle" /> : <Dot tone={tone} />}
      {children}
    </div>
  );
}

/**
 * Pointing at or focusing what names some Instances outlines them on the page, and leaving
 * it clears them. Spread on the element: `onMouseOver`, never `onMouseEnter`, which React
 * drops for a pointer that comes straight from an App Router page.
 */
export function hovering(onHover: (ids: string[]) => void, ids: string[]) {
  return {
    onMouseOver: () => onHover(ids),
    onMouseLeave: () => onHover([]),
    onFocus: () => onHover(ids),
    onBlur: () => onHover([]),
  };
}
