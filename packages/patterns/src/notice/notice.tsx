// Notice and InstanceNote (ADR 0003, DESIGN.md "Notices and status"). A notice is a card
// over the panel's content: the Product layer missing, in another format, or changed since
// `generate`; components it has never read; Overrides off. Its glyph says which, its wash
// how bad (red stops Loupe working, amber may be out of date), its rows name what it is
// about, and its command fixes it, for the reader to run. An Instance's note is a row of
// the Inspector's card, not a card (One Card Deep): why nothing on it can change, said once.
//
// Both draw `panelView()`'s words and build none; the copy is the view's (`onCopy`). The
// panel says each notice through its live regions, so the card carries no role. See notice.md.

import type { ReactNode } from "react";
import type { CommandWords, InstanceNoteGlyph, InstanceNoteView, NoticeGlyph, NoticeView } from "../view.js";
import { Card, CardHead, CardOffIcon, CircleSlashIcon, LayersDashedIcon, Row, RowLine, RowMeta, ServerIcon, WarningIcon } from "@loupe/ui";
import { CommandLine } from "../command/command.js";
import { Meta } from "../marks/marks.js";

/** A notice's glyph by its kind, as `panelView()` decided it. */
const NOTICE_GLYPHS: Record<NoticeGlyph, ReactNode> = {
  "layers-dashed": <LayersDashedIcon size={18} />,
  warning: <WarningIcon size={18} />,
  "circle-slash": <CircleSlashIcon size={18} />,
};

export type NoticeProps = {
  notice: NoticeView;
  /** The command's Copy. */
  words: CommandWords;
  /** Put the command on the clipboard; rejects when the clipboard refuses it. */
  onCopy(text: string): Promise<void>;
};

export function Notice({ notice, words, onCopy }: NoticeProps) {
  return (
    <Card variant="divided" data-notice={notice.kind} data-tone={notice.tone} data-testid={`${notice.kind}-notice`}>
      <Row glyph={NOTICE_GLYPHS[notice.glyph]} data-notice-content="">
        <CardHead>
          {/* A level-2 heading, as every list card's title is: the list's outline is flat. */}
          <h2>{notice.title}</h2>
          {notice.meta && <Meta>{notice.meta}</Meta>}
        </CardHead>
        <p data-notice-body="">{notice.body}</p>
        {notice.rows.length > 0 && (
          <ul role="list" data-notice-rows="">
            {notice.rows.map((row) => (
              <Row as="li" variant="ruled" key={row.key}>
                <RowLine>
                  {row.value === null ? (
                    row.text
                  ) : (
                    <>
                      <span>{row.text}</span> <RowMeta title={row.valueTitle ?? undefined}>{row.value}</RowMeta>
                    </>
                  )}
                </RowLine>
              </Row>
            ))}
          </ul>
        )}
        {notice.command && <CommandLine text={notice.command} words={words} onCopy={onCopy} />}
      </Row>
    </Card>
  );
}

/** An Instance note's glyph by its reason, as `panelView()` decided it; a reason with none of its own draws the warning. */
const NOTE_GLYPHS: Record<InstanceNoteGlyph, ReactNode> = {
  server: <ServerIcon size={18} />,
  "no-adapter": <CardOffIcon size={18} />,
  other: <WarningIcon size={18} />,
};

export type InstanceNoteProps = {
  /** Why nothing on the Instance can change: its reason's glyph, its kind's title, and the sentence. */
  note: InstanceNoteView;
};

/** An Instance's note: a row with its reason's glyph, its title over its paragraph, read as a note. */
export function InstanceNote({ note }: InstanceNoteProps) {
  return (
    <Row glyph={NOTE_GLYPHS[note.glyph]} role="note" data-instance-note="">
      <div data-instance-note-text="">
        <h3>{note.title}</h3>
        <p>{note.body}</p>
      </div>
    </Row>
  );
}
