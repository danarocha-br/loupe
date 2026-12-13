// FlagsCard and FlagRow (ADR 0003, DESIGN.md "Notices and status"): the Feature flags card,
// the MVP's only rule preview. Each flag the app declares, its options
// as one radio group, and what shows now at the right of its line; Clear on a flag previewed,
// and Clear flag previews under them all. While previews are off, one line says so, and why
// once opened.
//
// It draws `panelView()`'s `FlagsCardView` and builds no words. It writes nothing: a preview
// and a clear go out through its callbacks, which ask the flags store, in the view; `busy`
// is the view's while a write is out. See flags-card.md.

import type { ReactNode, Ref } from "react";
import type { CommandWords, FlagRowView, FlagsCardView, FlagValue } from "../view.js";
import {
  Button,
  Card,
  CardHead,
  Chip,
  ChipGroup,
  ChevronIcon,
  ClockIcon,
  Collapsible,
  CollapsiblePanel,
  CollapsibleTrigger,
  Dot,
  FlagIcon,
  LockIcon,
  ResetIcon,
  Row,
  RowLine,
  RowMeta,
  RowName,
  TagIcon,
  ToggleIcon,
} from "@loupe/ui";
import { CommandLine } from "../command/command.js";
import { Meta } from "../marks/marks.js";

export type FlagsCardProps = {
  flags: FlagsCardView;
  /** A write is out: another press waits its turn. */
  busy: boolean;
  /** The card's element, for the view that moves focus within it. */
  ref?: Ref<HTMLDivElement>;
  /** An option chosen: preview the flag at its value. */
  onPreview(key: string, value: FlagValue): void;
  /** A flag's Clear pressed, given the button, so focus can move on once it has gone. */
  onClear(key: string, from: HTMLElement): void;
  /** Clear flag previews pressed, given the button. */
  onClearAll(from: HTMLElement): void;
  /** The fix's Copy. */
  words: CommandWords;
  onCopy(text: string): Promise<void>;
};

export function FlagsCard({ flags, busy, ref, onPreview, onClear, onClearAll, words, onCopy }: FlagsCardProps) {
  return (
    <Card variant="divided" data-flags="" ref={ref}>
      <CardHead glyph={<FlagIcon size={18} />}>
        <h2>{flags.title}</h2>
        {flags.meta && <Meta mono>{flags.meta}</Meta>}
      </CardHead>
      {flags.loading && <div data-flags-muted="">{flags.loading}</div>}
      {flags.off && (
        // One line until it's opened: the fix is an engineer's, and the list comes first.
        <Collapsible data-flags-off="">
          <CollapsibleTrigger>
            <LockIcon size={18} />
            {flags.off.title}
            <span data-flags-muted="">{flags.off.why}</span>
            <ChevronIcon size={14} />
          </CollapsibleTrigger>
          <CollapsiblePanel>
            <div data-flags-why="">
              <div data-flags-reason="">{flags.off.reason}</div>
              {/* The one fix the reader makes in a file: say which and where. */}
              {flags.off.fix && <CommandLine text={flags.off.fix.text} copy={flags.off.fix.copy} prompt={false} words={words} onCopy={onCopy} />}
            </div>
          </CollapsiblePanel>
        </Collapsible>
      )}
      {flags.empty && <div data-flags-muted="">{flags.empty}</div>}
      {flags.rows.map((row) => (
        <FlagRow key={row.key} row={row} busy={busy} onPreview={(value) => onPreview(row.key, value)} onClear={(from) => onClear(row.key, from)} />
      ))}
      {flags.error && (
        // A failure marks in `error` and its words stay ink: the wash and the dot say it failed.
        <div data-flags-error="">
          <Dot tone="error" />
          {flags.error}
        </div>
      )}
      {(flags.lasts || flags.clearAll) && (
        <Row glyph={<ClockIcon size={18} />} data-flags-lasts="">
          {flags.lasts && <div data-flags-muted="">{flags.lasts}</div>}
          {flags.clearAll && (
            <Button
              variant="secondary"
              size="lg"
              data-flags-clear-all=""
              disabled={busy || !flags.clearAll.enabled}
              // Pressed, it keeps focus while the write runs; with nothing to clear, it leaves the Tab order.
              focusableWhenDisabled={busy && flags.clearAll.enabled}
              onClick={(event) => onClearAll(event.currentTarget)}
            >
              <ResetIcon size={14} />
              {flags.clearAll.label}
            </Button>
          )}
        </Row>
      )}
    </Card>
  );
}

export type FlagRowProps = {
  row: FlagRowView;
  busy: boolean;
  onPreview(value: FlagValue): void;
  /** Given the Clear button, so focus can move on once it has gone. */
  onClear(from: HTMLElement): void;
};

/** A flag's glyph, as `panelView()` decided it: a toggle for on or off, a tag for other options. */
const FLAG_GLYPHS: Record<FlagRowView["glyph"], ReactNode> = {
  toggle: <ToggleIcon size={18} />,
  tag: <TagIcon size={18} />,
};

/** One flag: its glyph, its key, what shows now and Clear while previewed, what it does, and its options as one radio group. */
export function FlagRow({ row, busy, onPreview, onClear }: FlagRowProps) {
  return (
    <Row
      glyph={FLAG_GLYPHS[row.glyph]}
      data-flag={row.key}
      data-flag-glyph={row.glyph}
      data-previewing={row.previewing ? "" : undefined}
    >
      <RowLine>
        <RowName>{row.key}</RowName>
        <Dot tone={row.previewing ? "changed" : "off"} small />
        <RowMeta data-flag-state="">{row.state}</RowMeta>
        {row.clear && (
          <Button variant="tool" data-flag-clear="" disabled={busy} focusableWhenDisabled onClick={(event) => onClear(event.currentTarget)}>
            <ResetIcon size={14} />
            {row.clear}
          </Button>
        )}
      </RowLine>
      {row.description && <div data-flags-muted="">{row.description}</div>}
      {row.note && <div data-flags-muted="">{row.note}</div>}
      {row.options.length > 0 && (
        // One of a flag's options, or none while the app decides: a radio group with nothing checked.
        <ChipGroup
          label={row.key}
          value={row.checked === null ? null : String(row.checked)}
          busy={busy}
          data-flag-options=""
          onChoose={(index) => {
            const option = row.options[Number(index)];
            if (option) onPreview(option.value);
          }}
        >
          {/* Chips take string values: each option by its place in the list. */}
          {row.options.map((option, index) => (
            <Chip key={JSON.stringify(option.value)} value={String(index)}>
              {option.label}
            </Chip>
          ))}
        </ChipGroup>
      )}
    </Row>
  );
}
