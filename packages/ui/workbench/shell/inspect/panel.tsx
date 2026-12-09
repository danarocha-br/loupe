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
// `chip-group.css:53`, which opens there too; else "source unclear".
//
// Page DOM, in the page's own colours, outside every board's surface: it changes nothing the
// component draws. Tab reaches its buttons in order; the view's letter keys don't act in it.

import { useEffect, useId, useState, useSyncExternalStore } from "react";
import { CopyGlyph } from "../code.js";
import { builtFromLine, type Part } from "./parts.js";
import type { Read } from "./reading.js";
import { type Cell, type Grouped, type Row, rowsOf, type Segment, tokenName } from "./rows.js";
import { fileName, type Location, openInEditor, partLine, type Sources, tokenLocation } from "./sources.js";

/** Where the part's component is written, once its file has been read: its line, where found. */
function usePartLocation(part: Part, sources: Sources | undefined): Location | undefined {
  const [found, setFound] = useState<{ part: Part; location: Location }>();
  useEffect(() => {
    const file = part.file;
    const reading = file ? sources?.code(file) : undefined;
    if (!file || !reading) return;
    let current = true;
    reading.then(
      (text) => {
        if (current) setFound({ part, location: { file, line: partLine(part, text) ?? 1 } });
      },
      () => {},
    );
    return () => {
      current = false;
    };
  }, [part, sources]);
  if (found?.part === part) return found.location;
  return part.file ? { file: part.file, line: 0 } : undefined;
}

const FORCED = "(forced-colors: active)";

/** Follows forced colours as they turn on or off; off where the page can't ask. */
function subscribeForced(change: () => void): () => void {
  if (typeof matchMedia !== "function") return () => {};
  const query = matchMedia(FORCED);
  query.addEventListener("change", change);
  return () => query.removeEventListener("change", change);
}
const forcedNow = () => typeof matchMedia === "function" && matchMedia(FORCED).matches;
const useForcedColors = () => useSyncExternalStore(subscribeForced, forcedNow, () => false);

/** A location as the panel writes it: `fold.tsx:42`, or the file alone before its line is known. */
const locationText = ({ file, line }: Location) => (line > 0 ? `${fileName(file)}:${line}` : fileName(file));

/** A button that opens `location` in the editor, its words `text`, named for what it opens. */
function OpenButton({ location, text, label, onOpen }: { location: Location | undefined; text: string; label: string; onOpen(location: Location): void }) {
  if (!location) return <code className="wb-part-code">{text}</code>;
  return (
    <button type="button" className="wb-part-open" aria-label={label} onClick={() => onOpen({ ...location, line: Math.max(location.line, 1) })}>
      {text}
    </button>
  );
}

/** One theme's value: its swatch, for a colour, and its words. */
function Value({ cell }: { cell: Cell }) {
  return (
    <>
      {cell.swatch && <span className="wb-part-swatch" style={{ background: cell.swatch }} aria-hidden="true" />}
      <span className="wb-part-value">{cell.text}</span>
    </>
  );
}

/** What a row's token cell holds: its tokens as buttons and the words between them, `laid out`, a literal's findings, or `system colour`. */
function TokenWords({ row, sources, onOpen }: { row: Row; sources: Sources | undefined; onOpen(location: Location): void }) {
  const { token } = row;
  if (token.kind === "laid-out") return <span className="wb-part-muted">laid out</span>;
  if (token.kind === "system") return <span className="wb-part-muted">system colour</span>;
  if (token.kind === "literal") {
    const { source, equals } = token;
    const where = source?.file ? { file: source.file, line: source.line ?? 1 } : undefined;
    return (
      <span className="wb-part-literal">
        <span className="wb-part-muted">literal</span>
        {equals.length > 0 && <span className="wb-part-equals">= {equals.map(tokenName).join(", ")}, not the token</span>}
        {where ? (
          <OpenButton location={where} text={locationText(where)} label={`Open ${locationText(where)} in the editor`} onOpen={onOpen} />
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
          <OpenButton key={at} location={sources && tokenLocation(segment.token, sources.tokens)} text={segment.text} label={`Open ${segment.text} in the editor`} onOpen={onOpen} />
        ),
      )}
    </span>
  );
}

/** The part's values as a table, grouped, with its tokens to open and its CSS to copy. */
function Values({ groups, sources, onOpen, onCopy }: { groups: readonly Grouped[]; sources: Sources | undefined; onOpen(location: Location): void; onCopy(css: string): void }) {
  // Light and Dark only where a row differs: else one Value column.
  const split = groups.some(({ rows }) => rows.some((row) => row.differs));
  const columns = split ? 4 : 3;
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
            const { token } = row;
            return (
              <tr key={row.property}>
                <th scope="row">{row.property}</th>
                {split && row.differs ? (
                  <>
                    <td>
                      <Value cell={row.light} />
                    </td>
                    <td>
                      <Value cell={row.dark} />
                    </td>
                  </>
                ) : (
                  <td colSpan={split ? 2 : 1}>
                    <Value cell={row.light} />
                  </td>
                )}
                <td>
                  <span className="wb-part-token">
                    <TokenWords row={row} sources={sources} onOpen={onOpen} />
                    {token.kind === "tokens" && (
                      <button type="button" className="wb-part-copy" aria-label={`Copy ${token.css}`} title={`Copy ${token.css}`} onClick={() => onCopy(token.css)}>
                        <CopyGlyph size={14} stroke={1.5} />
                      </button>
                    )}
                  </span>
                </td>
              </tr>
            );
          })}
        </tbody>
      ))}
    </table>
  );
}

/**
 * The Part panel of the pinned `part`, from its reading on each board. `sources` are the
 * workbench's files, for its lines; `say` speaks in the view's status region.
 */
export function PartPanel({ part, light, dark, sources, say }: { part: Part; light: Read | undefined; dark: Read | undefined; sources: Sources | undefined; say(words: string): void }) {
  const headingId = useId();
  const location = usePartLocation(part, sources);
  const built = builtFromLine(part);
  const open = (where: Location) => {
    openInEditor(where).catch(() => say(`Couldn't open ${fileName(where.file)}: the dev server didn't answer`));
  };
  const copy = (css: string) => {
    const done = navigator.clipboard?.writeText(css);
    if (!done) {
      say(`Couldn't copy ${css}`);
      return;
    }
    done.then(
      () => say(`Copied ${css}`),
      () => say(`Couldn't copy ${css}`),
    );
  };
  const forced = useForcedColors();
  // A board whose component has no such part (its own state drifted) reads as the other's.
  const lightReading = light?.reading ?? dark?.reading;
  const darkReading = dark?.reading ?? light?.reading;
  const groups = lightReading && darkReading ? rowsOf(lightReading, darkReading, { forced, svg: part.element instanceof SVGElement }) : undefined;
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
                <OpenButton
                  location={location}
                  text={locationText(location)}
                  label={`Open ${locationText(location)} in the editor`}
                  onOpen={open}
                />
              </dd>
            </div>
          )}
        </dl>
      </header>
      {groups ? (
        groups.length > 0 ? (
          <Values groups={groups} sources={sources} onOpen={open} onCopy={copy} />
        ) : (
          <p className="wb-part-note">It draws nothing of its own.</p>
        )
      ) : (
        (light || dark) && <p className="wb-part-note">Its values couldn't be read on this page.</p>
      )}
    </section>
  );
}
