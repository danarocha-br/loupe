// The Part panel (the inspect plan's slice 5b; its tickets 05, point 2, 06, points 1 to 5, and 07,
// point 5): on the right of the boards while a part is pinned, what the part is and every value it
// draws, traced to its tokens.
//
// A region headed with the part's name: its kind, what else its box is built from, and the file
// its component is written in, at the line, which opens there in the editor. Under it, a table of
// its values (`rows.ts`), a `<tbody>` a group with its row header: Property, then Light and Dark
// where any row differs (one cell over both where a row agrees; one Value column where none
// differs), then Token. A token opens `tokens.ts` at the line it is written on, and a row's copy
// button copies the CSS that writes it, `var(--space-lg)`, said in the view's status region. A
// literal says the tokens it equals, "= radius-2xs, not the token", and the rule it is written in,
// `chip-group.css:53`, which opens there too; a literal by design its home, the line of its
// component's `.tsx` that writes it, `icon.tsx:35`; "inline style" for its element's own `style`;
// else "source unclear". Where the two themes' tokens differ (`lift-card`, `edge`), it gives each.
// A board the part isn't read on (its component drew no such part, or its values couldn't be
// read) is a dash in its column, and a note says which and why.
//
// Page DOM, in the page's own colours, outside every board's surface: it changes nothing the
// component draws. Tab reaches its buttons in order; the view's letter keys don't act in it.
//
// In the isolated view, its head has the Tweak switch, and the rows their fields once it is on
// (`tweak.tsx`): Tweak mode. Then, above the table, the State section first (`states/`): the
// forced states, Replay and Slow ×4; then the part's props (`props.tsx`), shown whenever it is
// pinned.

import { useEffect, useId, useState } from "react";
import type { Theme } from "../../../src/surface/index.js";
import { CopyGlyph } from "../code.js";
import { FORCED_COLORS, useMedia } from "../media.js";
import { builtFromLine, type Part } from "./parts.js";
import type { Read } from "./reading.js";
import type { Dot } from "./labels.js";
import { type Cell, type Grouped, rowCovers, rowsOf, type Segment, type TokenCell, tokenName } from "./rows.js";
import { fileName, type Location, openInEditor, partLine, type Sources, tokenLocation } from "./sources.js";
import { PropsSection } from "./props.js";
import { type Staging, StateSection } from "./states/section.js";
import { copyAndSay, RowEdits, rowTweaked, sharedEdits, TweakHead, type Tweaking } from "./tweak.js";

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

/** A location as the panel writes it: `fold.tsx:42`, or the file alone before its line is known. */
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

/** One theme's value: its swatch, for a colour, and its words. */
function Value({ cell, tweaked }: { cell: Cell; tweaked?: boolean }) {
  return (
    <>
      {cell.swatch && <span className="wb-part-swatch" style={{ background: cell.swatch }} aria-hidden="true" />}
      <span className="wb-part-value" data-tweaked={tweaked ? "" : undefined}>
        {cell.text}
      </span>
    </>
  );
}

/** What a token cell holds: its tokens as buttons and the words between them, `laid out`, a literal's findings, or `system colour`. */
function TokenWords({ token, sources, onOpen }: { token: TokenCell; sources: Sources | undefined; onOpen(location: Location): void }) {
  if (token.kind === "laid-out") return <span className="wb-part-muted">laid out</span>;
  if (token.kind === "system") return <span className="wb-part-muted">system colour</span>;
  if (token.kind === "literal") {
    const { source, equals, inline, home } = token;
    // A literal by design's home, its component's `.tsx`; else its rule's `.css`.
    const where = home ?? (source?.file ? { file: source.file, line: source.line ?? 1 } : undefined);
    return (
      <span className="wb-part-literal">
        <span className="wb-part-muted">literal</span>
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
  return (
    <span className="wb-part-tokens">
      {token.segments.map((segment: Segment, at) =>
        segment.token === undefined ? (
          // Its index is its key: a sign may come twice.
          <span key={at}>{segment.text}</span>
        ) : (
          <OpenButton key={at} location={sources && tokenLocation(segment.token, sources.tokens)} text={segment.text} onOpen={onOpen} />
        ),
      )}
    </span>
  );
}

/** A row's token cell, and its copy button where it has CSS to copy; for one theme, where the two themes' tokens differ, named by it. */
function Token({ token, theme, sources, onOpen, onCopy }: { token: TokenCell; theme?: Theme; sources: Sources | undefined; onOpen(location: Location): void; onCopy(css: string): void }) {
  const css = token.kind === "tokens" ? token.css : undefined;
  return (
    <span className="wb-part-token">
      {theme && <span className="wb-part-muted">{theme === "light" ? "Light" : "Dark"}</span>}
      <TokenWords token={token} sources={sources} onOpen={onOpen} />
      {css && (
        <button type="button" className="wb-part-copy" aria-label={`Copy ${css}`} title={`Copy ${css}`} onClick={() => onCopy(css)}>
          <CopyGlyph size={14} stroke={1.5} />
        </button>
      )}
    </span>
  );
}

/** The numbers of the dots on the board that mark the row of `property`, in order. */
const dotsOf = (property: string, dots: readonly Dot[]) => {
  const covers = rowCovers(property);
  return dots.filter((dot) => dot.properties.some((each) => covers.includes(each))).map((dot) => dot.number);
};

/**
 * The part's values as a table, grouped, with its tokens to open and its CSS to copy; a row a dot
 * on the board marks bears its number; in Tweak mode, its values to change.
 */
function Values({
  groups,
  dots,
  sources,
  onOpen,
  onCopy,
  tweaking,
  say,
}: {
  groups: readonly Grouped[];
  dots: readonly Dot[];
  sources: Sources | undefined;
  onOpen(location: Location): void;
  onCopy(css: string): void;
  tweaking?: Tweaking;
  say(words: string): void;
}) {
  // Light and Dark only where a row differs: else one Value column.
  const split = groups.some(({ rows }) => rows.some((row) => row.differs));
  const columns = split ? 4 : 3;
  const shared = sharedEdits(groups.flatMap(({ rows }) => rows));
  return (
    <table className="wb-part-table">
      <caption className="sr-only">Values</caption>
      <thead>
        <tr>
          <th scope="col">Property</th>
          {split ? (
            <>
              <th scope="col">Light</th>
              <th scope="col">Dark</th>
            </>
          ) : (
            <th scope="col">Value</th>
          )}
          <th scope="col">Token</th>
        </tr>
      </thead>
      {groups.map(({ group, rows }) => (
        <tbody key={group}>
          <tr className="wb-part-group">
            <th scope="rowgroup" colSpan={columns}>
              {group}
            </th>
          </tr>
          {rows.map((row) => {
            const tweaked = tweaking !== undefined && rowTweaked(row, tweaking.tweaks, tweaking.swaps);
            return (
              <tr key={row.property}>
                <th scope="row">
                  {tweaked && <span className="wb-tweak-dot" aria-hidden="true" />}
                  {row.property}
                  {tweaked && <span className="sr-only">, tweaked</span>}
                  {/* The board's dots are hidden from assistive technology, so their numbers here are too. */}
                  {dotsOf(row.property, dots).map((number) => (
                    <span key={number} className="wb-part-dot" aria-hidden="true">
                      {number}
                    </span>
                  ))}
                </th>
                {split && row.differs ? (
                  <>
                    <td>
                      <Value cell={row.light} tweaked={tweaked} />
                    </td>
                    <td>
                      <Value cell={row.dark} tweaked={tweaked} />
                    </td>
                  </>
                ) : (
                  <td colSpan={split ? 2 : 1}>
                    <Value cell={row.light} tweaked={tweaked} />
                  </td>
                )}
                <td>
                  {row.darkToken ? (
                    <>
                      <Token token={row.token} theme="light" sources={sources} onOpen={onOpen} onCopy={onCopy} />
                      <Token token={row.darkToken} theme="dark" sources={sources} onOpen={onOpen} onCopy={onCopy} />
                    </>
                  ) : (
                    <Token token={row.token} sources={sources} onOpen={onOpen} onCopy={onCopy} />
                  )}
                  {tweaking && <RowEdits row={row} shared={shared} tweaking={tweaking} say={say} />}
                </td>
              </tr>
            );
          })}
        </tbody>
      ))}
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
  return (
    <section className="wb-part-panel" aria-labelledby={headingId}>
      <header className="wb-part-head">
        <h3 id={headingId} className="wb-part-name">
          {part.name}
        </h3>
        <dl className="wb-part-facts">
          <div>
            <dt>Kind</dt>
            <dd>{part.kind}</dd>
          </div>
          {built && (
            <div>
              <dt>Built from</dt>
              <dd>{built}</dd>
            </div>
          )}
          {location && (
            <div>
              <dt>File</dt>
              <dd>
                <OpenButton location={location} text={locationText(location)} onOpen={open} />
              </dd>
            </div>
          )}
        </dl>
        {tweaking && <TweakHead tweaking={tweaking} say={say} />}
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
          <Values groups={groups} dots={dots} sources={sources} onOpen={open} onCopy={copy} tweaking={tweaking} say={say} />
        ) : (
          <p className="wb-part-note">It draws nothing of its own.</p>
        )
      ) : (
        (light || dark) && <p className="wb-part-note">Its values couldn't be read on this page.</p>
      )}
    </section>
  );
}
