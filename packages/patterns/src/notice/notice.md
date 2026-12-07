# Notice and InstanceNote

A notice is a card over the panel's content that says something the reader should know before they change anything (DESIGN.md "Notices and status"): the Product layer missing or in another format (red), sources changed since `generate` or components it has never read (amber), and Overrides off (red, PER-184). Its glyph says which; its rows name what it is about; its command fixes it, for the reader to run.

An Instance's note is not a card (One Card Deep): a row of the Inspector's card, with its reason's glyph, that says once why nothing on the Instance can change.

```tsx
{view.notices.map((notice) => <Notice key={notice.kind} notice={notice} words={commandWords} onCopy={copyToClipboard} />)}
{body.note && <InstanceNote note={body.note} />}
```

## Interface

- `Notice`:
  - `notice`: `panelView()`'s `NoticeView`: `kind`, `tone` (`alert` or `amber`), `glyph` (its kind's: `layers-dashed` for the Product layer missing, `circle-slash` for Overrides off, and `warning` for the rest), `title`, `meta`, `body`, `rows` (`{ key, text, value, valueTitle }`, `key` telling the lines apart, a value at the line's right with its tooltip), `command`.
  - `words` and `onCopy`: the command's, as CommandLine takes them.
- `InstanceNote`: `note`, `panelView()`'s `{ glyph, title, body }`. `glyph` is its reason's: `server` (a server), `no-adapter` (a card struck through), and `other`, for a reason with no glyph of its own (Overrides off, props spread, no prop metadata, no Editable prop), the warning.

## States

| Attribute | Draws |
| --- | --- |
| `data-notice` (its kind) | Card `divided` holding one Row, its parts 8px apart. |
| `data-notice-content` | The Row: its glyph column 18px, the title, the sentence, the rows and the command in the column after it, 42px in. |
| Its glyph | The kind's glyph, 18px, in the Row's hidden glyph part, in its tone: `changed` for an amber notice, `error` for a red one (colour only: Row sizes and places it). |
| `data-tone="alert"` | A red notice lies on `error-wash` over the card's white (a layer in `background-image`); its words stay `ink` and `muted`, its glyph is `error`. Forced colours drop the wash. An amber one stays on the card. |
| `CardHead`, Marks' `Meta` | The title (a level-2 heading) at 500; what counts it at the head's right. |
| `data-notice-body` | 12px on a 17px line (`--font-small`), muted. |
| `data-notice-rows` | A list with no bullets, a Row `ruled` each: its text, then a file in `RowMeta` (faint mono small) at the right. |
| `data-instance-note` | Row `inset` with its reason's glyph, 18px in `icon`: its title (`h3`) over its paragraph, 4px apart. |

## ARIA and keys

- A notice's card carries no role and no `aria-live`: the cards come and go with the view, so the panel says what they say through its live regions (`view.said`), a missing or other-format layer as an alert.
- A notice's title is a level-2 heading, as every list card's is (the outline is flat), drawn in the card's text at 500 rather than the ground's heading. Its glyph is hidden: the title says what it says.
- `data-testid` is `<kind>-notice`, for the views' tests.
- The note's row is `role="note"`; its glyph is hidden; its title is a level-3 heading.
- The only control is the command's Copy.

## Tests

`notice.test.tsx`: an amber notice's title, count, sentence, rows and command; a red one; each kind's glyph, hidden; one with no rows or command; the note's role, heading and glyph per reason; and axe.
