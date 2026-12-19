// The Part panel (the inspect plan's slice 5b; its tickets 05, point 2, 06, points 1 to 5, and 07,
// point 5): on the right of the boards while a part is pinned, what the part is and every value it
// draws, traced to its tokens.
//
// A region headed with the part's name; under it, on one line, its kind, what else its box is built
// from, and the file its component is written in, at the line, which opens there in the editor.
// Then a table of its values (`rows.ts`), in sections, Layout, Type, Shape, Colour and Motion, a
// row each, made to be found by sight and read token first: a small picture drawn from the value
// (`glyphs.tsx`) and a quiet label, the token, the darkest word of the row, then the value at its
// end. Where the two themes draw apart, the light value then the dark one, the dark one quieter;
// where their tokens differ too (`lift-card`, `edge`), a line each. A text style written whole is
// its font and role on one row, its size, line height and weight together on the next.
//
// A token opens `tokens.ts` at the line it is written on, and a row's copy button, seen as the row
// is pointed at or the button focused, copies the CSS that writes it, `var(--space-lg)`, said in
// the view's status region. A literal says the tokens it equals, "= radius-2xs, not the token", and
// the rule it is written in, `chip-group.css:53`, which opens there too; a literal by design its
// home, the line of its component's `.tsx` that writes it, `icon.tsx:35`; "inline style" for its
// element's own `style`; else "source unclear". A board the part isn't read on (its component drew
// no such part, or its values couldn't be read) is a dash in its place, and a note says which and why.
//
// Page DOM, in the page's own colours, outside every board's surface: it changes nothing the
// component draws. Tab reaches its buttons in order; the view's letter keys don't act in it.
//
// In the isolated view, its head has the Tweak switch, and the rows their fields once it is on
// (`tweak.tsx`): Tweak mode. Then, above the table, the State section first (`states/`): the
// forced states, Replay and Slow ×4; then the part's props (`props.tsx`), shown whenever it is
// pinned.

import { Fragment, type ReactNode, useEffect, useId, useState } from "react";
import type { Theme } from "../../../src/surface/index.js";
import { CopyGlyph } from "../code.js";
import { FORCED_COLORS, useMedia } from "../media.js";
import { RowPicture, ThemeGlyph } from "./glyphs.js";
import { builtFromLine, type Part } from "./parts.js";
import type { Read } from "./reading.js";
import type { Dot } from "./labels.js";
import { type Cell, type Group, type Grouped, type Row, rowCovers, rowLabel, rowsOf, type Segment, segmentsText, TEXT_UNIT, type TokenCell, tokenName } from "./rows.js";
import { fileName, type Location, openInEditor, partLine, type Sources, tokenLocation } from "./sources.js";
import { PropsSection } from "./props.js";
import { type Staging, StateSection } from "./states/section.js";
import { copyAndSay, fieldInPlace, hasSteps, RowEdits, rowTweaked, sharedEdits, SwapChip, SwapNote, swapOf, TweakHead, type Tweaking } from "./tweak.js";

/** Where the part's component is written, once its file has been read: its line, where found; the file alone (line 0) where not. */
function usePartLocation(part: Part, sources: Sources | undefined): Location | undefined {
  const [found, setFound] = useState<{ part: Part; location: Location }>();
  useEffect(() => {
    const { source } = part;
    const reading = source ? sources?.code(source.file) : undefined;
    if (!source || !reading) return;
    let current = true;
    reading.then(
      (text) => {
        if (current) setFound({ part, location: { file: source.file, line: partLine(source, text) ?? 0 } });
      },
      () => {},
    );
    return () => {
      current = false;
    };
  }, [part, sources]);
  if (found?.part === part) return found.location;
  return part.source ? { file: part.source.file, line: 0 } : undefined;
}

/** A location as the panel writes it: `collapsible.tsx:42`, or the file alone before its line is known. */
const locationText = ({ file, line }: Location) => (line > 0 ? `${fileName(file)}:${line}` : fileName(file));

/** A button that opens `location` in the editor, its words `text`, named by them: "Open button.tsx:4 in the editor". */
function OpenButton({ location, text, onOpen }: { location: Location | undefined; text: string; onOpen(location: Location): void }) {
  if (!location) return <code className="wb-part-code">{text}</code>;
  return (
    <button type="button" className="wb-part-open" aria-label={`Open ${text} in the editor`} onClick={() => onOpen({ ...location, line: Math.max(location.line, 1) })}>
      {text}
    </button>
  );
}

/** What a token cell holds: its tokens as buttons and the words between them, `laid out`, a literal's findings, or `system colour`. In a swap's chip (`plain`) they are words alone, since the chip is what is pressed. */
function TokenWords({ token, sources, onOpen, plain }: { token: TokenCell; sources: Sources | undefined; onOpen(location: Location): void; plain?: boolean }) {
  if (token.kind === "laid-out") return <span className="wb-part-muted">laid out</span>;
  if (token.kind === "system") return <span className="wb-part-muted">system colour</span>;
  if (token.kind === "literal") return <span className="wb-part-muted">literal</span>;
  return (
    <span className="wb-part-tokens">
      {token.segments.map((segment: Segment, at) =>
        plain || segment.token === undefined ? (
          // Its index is its key: a sign may come twice.
          <span key={at}>{segment.text}</span>
        ) : (
          <OpenButton key={at} location={sources && tokenLocation(segment.token, sources.tokens)} text={segment.text} onOpen={onOpen} />
        ),
      )}
    </span>
  );
}

/** What was found of a literal: the tokens it equals and isn't, and where it is written, a rule or its home, which opens there. */
function LiteralFindings({ token, onOpen }: { token: Extract<TokenCell, { kind: "literal" }>; onOpen(location: Location): void }) {
  const { source, equals, inline, home } = token;
  // A literal by design's home, its component's `.tsx`; else its rule's `.css`.
  const where = home ?? (source?.file ? { file: source.file, line: source.line ?? 1 } : undefined);
  return (
    <span className="wb-part-literal">
      {equals.length > 0 && <span className="wb-part-equals">= {equals.map(tokenName).join(", ")}, not the token</span>}
      {where ? (
        <OpenButton location={where} text={locationText(where)} onOpen={onOpen} />
      ) : inline ? (
        <span className="wb-part-muted">inline style</span>
      ) : source ? (
        <code className="wb-part-code" title="A rule written in TypeScript: no file">
          {source.selector}
        </code>
      ) : (
        <span className="wb-part-muted">source unclear</span>
      )}
    </span>
  );
}

/** What each row of the table reads and does: the panel's own, the same for every row. */
type Table = {
  sources: Sources | undefined;
  onOpen(location: Location): void;
  onCopy(css: string): void;
  tweaking: Tweaking | undefined;
  /** The values more than one row changes (`sharedEdits`). */
  shared: ReadonlySet<string>;
  say(words: string): void;
  /** Whether the part is drawn in SVG, whose `color` is no text's. */
  svg: boolean;
};

/**
 * A token and what is found of it, its copy button beside it where it has CSS to copy, seen as the
 * row is pointed at or the button focused; with `options`, the token as the chip that swaps it.
 */
function Token({ token, row, options, table }: { token: TokenCell; row: Row; options?: readonly string[]; table: Table }) {
  const { sources, onOpen, onCopy, tweaking } = table;
  const css = token.kind === "tokens" ? token.css : undefined;
  return (
    <>
      <span className="wb-part-token">
        {options && tweaking ? (
          <SwapChip row={row} tweaking={tweaking} options={options}>
            <TokenWords token={token} sources={sources} onOpen={onOpen} plain />
          </SwapChip>
        ) : (
          <TokenWords token={token} sources={sources} onOpen={onOpen} />
        )}
        {css && (
          <button type="button" className="wb-part-copy" aria-label={`Copy ${css}`} title={`Copy ${css}`} onClick={() => onCopy(css)}>
            <CopyGlyph size={14} stroke={1.5} />
          </button>
        )}
      </span>
      {token.kind === "literal" && <LiteralFindings token={token} onOpen={onOpen} />}
    </>
  );
}

/** A value's words: those its picture or its token already says are kept for assistive technology alone. */
function Words({ cell, row, tweaked, hidden }: { cell: Cell; row: Row; tweaked: boolean; hidden: boolean }) {
  const text = row.property === "font-family" ? cell.text.replace(/^__loupe-/, "") : cell.text;
  return (
    <span className={hidden ? "wb-part-value sr-only" : "wb-part-value"} data-kind={cell.swatch === undefined ? undefined : "colour"} data-tweaked={tweaked ? "" : undefined} title={cell.exact}>
      {text}
    </span>
  );
}

/** One theme's value where the two differ, after its theme's name, said aloud alone. */
function ThemedWords({ theme, children }: { theme: Theme; children: ReactNode }) {
  return (
    <span className="wb-part-themed" data-of={theme}>
      <span className="sr-only">{theme === "light" ? "Light" : "Dark"} </span>
      {children}
    </span>
  );
}

/** Whether a row is a shadow a token gives, which its picture says better than its string. */
const isTokenShadow = (row: Row): boolean => row.property === "box-shadow" && row.token.kind === "tokens";

/**
 * A row's value as drawn: one where both themes agree, else the light one then the dark one, each
 * over its own token where the tokens differ. A shadow a token gives is its token's to say: its
 * string is its picture's, and where the themes' tokens differ each line says its theme.
 */
function Drawn({ row, tweaked, placed }: { row: Row; tweaked: boolean; placed: boolean }) {
  if (isTokenShadow(row)) {
    if (!row.darkToken) return null;
    return (["light", "dark"] as const).map((theme) => (
      <span key={theme} className="wb-part-themed" data-of={theme} title={row[theme].text}>
        <ThemeGlyph theme={theme} />
        {theme}
      </span>
    ));
  }
  // A curve's token is named for it (`ease-out`), and a field in its place says the value itself, but for a text size in a text unit that isn't 1px.
  const named = row.token.kind === "tokens" && row.token.segments.length === 1 && row.token.segments[0]?.text === row.light.text;
  const unit = row.token.kind === "tokens" ? row.token.segments.find((segment) => segment.token === TEXT_UNIT)?.text : undefined;
  const scaled = unit !== undefined && unit !== `size(${row.light.text})`;
  if (!row.differs) return <Words cell={row.light} row={row} tweaked={tweaked} hidden={named || (placed && !scaled)} />;
  return (["light", "dark"] as const).map((theme) => (
    <ThemedWords key={theme} theme={theme}>
      <Words cell={row[theme]} row={row} tweaked={tweaked} hidden={false} />
    </ThemedWords>
  ));
}

/** The numbers of the dots on the board that mark the row of `property`, in order. */
const dotsOf = (property: string, dots: readonly Dot[]) => {
  const covers = rowCovers(property);
  return dots.filter((dot) => dot.properties.some((each) => covers.includes(each))).map((dot) => dot.number);
};

/**
 * One value: its picture and its label, its token, then its value at the row's end; with Tweak on,
 * each to change where it stands (`tweak.tsx`). A row a dot on the board marks leads with the
 * dot's number in its picture's place. `brief`: one of a type role's numbers, beside the others.
 */
function ValueRow({ row, dots, table, label, brief }: { row: Row; dots: readonly Dot[]; table: Table; label?: string; brief?: boolean }) {
  const { tweaking, shared, say, svg } = table;
  const [open, setOpen] = useState(false);
  const stepsId = useId();
  const tweaked = tweaking !== undefined && rowTweaked(row, tweaking.tweaks, tweaking.swaps);
  const { tweak: swapped, options } = swapOf(row, tweaking);
  const steps = tweaking?.on === true && hasSteps(row);
  const placed = tweaking?.on === true && fieldInPlace(row);
  const drawn = <Drawn row={row} tweaked={tweaked} placed={placed} />;
  const numbers = dotsOf(row.property, dots);
  // The board's dots are hidden from assistive technology, so their numbers here are too.
  const dot = (number: number) => (
    <span key={number} className="wb-part-dot" aria-hidden="true">
      {number}
    </span>
  );
  return (
    <tr role="row" className="wb-part-row" data-property={row.property} data-lines={row.darkToken ? "" : undefined} data-tweaked={tweaked ? "" : undefined}>
      <th role="rowheader" scope="row" title={row.property}>
        {numbers.length > 0 ? <span className="wb-part-picture">{dot(numbers[0] as number)}</span> : !brief && <RowPicture row={row} />}
        <span className="wb-part-label">
          {tweaked && <span className="wb-tweak-dot" aria-hidden="true" />}
          {label ?? rowLabel(row.property, svg)}
          {tweaked && <span className="sr-only">, tweaked</span>}
          {numbers.slice(1).map(dot)}
        </span>
      </th>
      <td role="cell" className="wb-part-cell-token">
        {brief ? (
          <span className="sr-only">{row.token.kind === "tokens" && segmentsText(row.token.segments)}</span>
        ) : (
          <>
            <span className="wb-part-stack">
              <Token token={row.token} row={row} options={row.darkToken ? undefined : options} table={table} />
              {row.darkToken && <Token token={row.darkToken} row={row} table={table} />}
            </span>
            {swapped && tweaking && <SwapNote row={row} tweaking={tweaking} say={say} />}
          </>
        )}
      </td>
      <td role="cell" className="wb-part-cell-value">
        {steps ? (
          <button type="button" className="wb-part-stack wb-tweak-open" aria-expanded={open} aria-controls={stepsId} onClick={() => setOpen(!open)}>
            <span className="sr-only">Change {row.property} </span>
            {isTokenShadow(row) && !row.darkToken ? "change" : drawn}
          </button>
        ) : (
          <span className="wb-part-stack">{drawn}</span>
        )}
        {tweaking && (
          <div id={stepsId} className="wb-tweak-edits">
            <RowEdits row={row} shared={shared} tweaking={tweaking} say={say} open={open} label={label} />
          </div>
        )}
      </td>
    </tr>
  );
}

/** The groups as the panel heads them: a part's sizes and its spacing are one, its layout. */
const SECTIONS: readonly { name: string; groups: readonly Group[] }[] = [
  { name: "Layout", groups: ["Size", "Spacing"] },
  { name: "Type", groups: ["Type"] },
  { name: "Shape", groups: ["Shape"] },
  { name: "Colour", groups: ["Colour"] },
  { name: "Motion", groups: ["Motion"] },
];

/** A type role's numbers, beside one another under its font: each property, and its label there. */
const ROLE: readonly (readonly [string, string])[] = [
  ["font-size", "size"],
  ["line-height", "line"],
  ["font-weight", "weight"],
];

/** The type role a row's token names, `font-control`, where it names one alone. */
const roleIn = (row: Row | undefined): string | undefined =>
  row && !row.differs && !row.darkToken && row.token.kind === "tokens" ? row.token.segments.find((segment) => segment.token?.startsWith("font-"))?.token : undefined;

/**
 * A text style written whole, `font: var(--font-body-strong)`: the role's font, then its size, line
 * height and weight, where all four come of one role; undefined where any is written apart.
 */
function roleRows(rows: readonly Row[]): { font: Row; numbers: readonly (readonly [Row, string])[]; rest: readonly Row[] } | undefined {
  const find = (property: string) => rows.find((row) => row.property === property);
  const font = find("font-family");
  const role = roleIn(font);
  const numbers = ROLE.flatMap(([property, label]) => {
    const row = find(property);
    return row && roleIn(row) === role ? [[row, label] as const] : [];
  });
  if (!font || role === undefined || numbers.length < ROLE.length) return undefined;
  return { font, numbers, rest: rows.filter((row) => row !== font && !numbers.some(([one]) => one === row)) };
}

/**
 * The part's values as a table, in sections, a row each: what it is, its token, its value. A type
 * role's four values are one font and, in a row group of their own, its three numbers on one line.
 * Laid out as grids, so each element says its role itself.
 */
function Values({ groups, dots, table }: { groups: readonly Grouped[]; dots: readonly Dot[]; table: Omit<Table, "shared"> }) {
  const rowsTable: Table = { ...table, shared: sharedEdits(groups.flatMap(({ rows }) => rows)) };
  const draw = (rows: readonly Row[]) => rows.map((row) => <ValueRow key={row.property} row={row} dots={dots} table={rowsTable} />);
  return (
    <table role="table" className="wb-part-table">
      <caption className="sr-only">
        Values
      </caption>
      <thead role="rowgroup" className="sr-only">
        <tr role="row">
          <th role="columnheader" scope="col">
            Property
          </th>
          <th role="columnheader" scope="col">
            Token
          </th>
          <th role="columnheader" scope="col">
            Value
          </th>
        </tr>
      </thead>
      {SECTIONS.map(({ name, groups: held }) => {
        const rows = held.flatMap((group) => groups.find((each) => each.group === group)?.rows ?? []);
        if (rows.length === 0) return null;
        const role = name === "Type" ? roleRows(rows) : undefined;
        return (
          <Fragment key={name}>
            <tbody role="rowgroup" className="wb-part-section">
              <tr role="row">
                <th role="rowheader" scope="rowgroup" colSpan={3} className="wb-part-title">
                  {name}
                </th>
              </tr>
              {draw(role ? [role.font, ...role.rest] : rows)}
            </tbody>
            {role && (
              <tbody role="rowgroup" className="wb-part-role">
                {role.numbers.map(([row, label]) => (
                  <ValueRow key={row.property} row={row} dots={dots} table={rowsTable} label={label} brief />
                ))}
              </tbody>
            )}
          </Fragment>
        );
      })}
    </table>
  );
}

/** What the panel says of a board the part isn't read on; nothing for one it is. */
function missingWords(theme: Theme, read: Read): string | undefined {
  const board = theme === "light" ? "the light board" : "the dark board";
  if (read === "absent") return `Not on ${board}: its component drew no such part.`;
  if (read === "unreadable") return `Its values couldn't be read on ${board}.`;
  return undefined;
}

/** The panel's rows of `part`, from its reading on each board; none where neither board read its values. */
export function panelRows(part: Part, light: Read | undefined, dark: Read | undefined, forced: boolean): Grouped[] | undefined {
  const values = (read: Read | undefined) => (typeof read === "object" ? read : undefined);
  return values(light) || values(dark) ? rowsOf(values(light), values(dark), { forced, svg: part.element instanceof SVGElement }) : undefined;
}

/** How many values the panel lists: its rows. */
export const valueCount = (groups: readonly Grouped[]): number => groups.reduce((count, { rows }) => count + rows.length, 0);

/**
 * The Part panel of the pinned `part`, from its reading on each board. `sources` are the
 * workbench's files, for its lines; `say` speaks in the view's status region; `dots` are the
 * numbered dots on the board, each marking its row; `tweaking`, where given, makes it editable
 * behind its Tweak switch, and `staging` gives it the State section while the switch is on.
 */
export function PartPanel({
  part,
  light,
  dark,
  sources,
  say,
  dots = [],
  tweaking,
  staging,
}: {
  part: Part;
  light: Read | undefined;
  dark: Read | undefined;
  sources: Sources | undefined;
  say(words: string): void;
  dots?: readonly Dot[];
  tweaking?: Tweaking;
  staging?: Staging;
}) {
  const headingId = useId();
  const location = usePartLocation(part, sources);
  const built = builtFromLine(part);
  const open = (where: Location) => {
    openInEditor(where).catch(() => say(`Couldn't open ${fileName(where.file)}: the dev server didn't answer`));
  };
  const copy = (css: string) => copyAndSay(css, css, say);
  const forced = useMedia(FORCED_COLORS);
  const groups = panelRows(part, light, dark, forced);
  // A board the part isn't read on, said once both have reported: which, and why.
  const missing = light && dark ? (["light", "dark"] as const).flatMap((theme) => missingWords(theme, theme === "light" ? light : dark) ?? []) : [];
  const facts = (
    <dl className="wb-part-facts">
      <div>
        <dt className="sr-only">Kind</dt>
        <dd>{part.kind}</dd>
      </div>
      {built && (
        <div>
          <dt>
            <span className="sr-only">Built </span>on
          </dt>
          <dd>{built}</dd>
        </div>
      )}
      {location && (
        <div data-file="">
          <dt className="sr-only">File</dt>
          <dd>
            <OpenButton location={location} text={locationText(location)} onOpen={open} />
          </dd>
        </div>
      )}
    </dl>
  );
  return (
    <section className="wb-part-panel" aria-labelledby={headingId}>
      <header className="wb-part-head">
        <h3 id={headingId} className="wb-part-name">
          {part.name}
        </h3>
        {tweaking ? (
          <TweakHead tweaking={tweaking} say={say}>
            {facts}
          </TweakHead>
        ) : (
          facts
        )}
      </header>
      {tweaking?.on && staging && <StateSection staging={staging} />}
      {tweaking && <PropsSection part={part} tweaking={tweaking} sources={sources} say={say} />}
      {groups && missing.map((words) => (
        <p key={words} className="wb-part-note">
          {words}
        </p>
      ))}
      {groups ? (
        groups.length > 0 ? (
          <Values groups={groups} dots={dots} table={{ sources, onOpen: open, onCopy: copy, tweaking, say, svg: part.element instanceof SVGElement }} />
        ) : (
          <p className="wb-part-note">It draws nothing of its own.</p>
        )
      ) : (
        (light || dark) && <p className="wb-part-note">Its values couldn't be read on this page.</p>
      )}
    </section>
  );
}
