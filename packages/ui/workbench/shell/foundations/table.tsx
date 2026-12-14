// What a Foundations page draws inside its surface: a table of tokens, each row led by the
// token's name (a press copies `var(--name)`), its description, who reads it and any token of
// its family with the same value; then what it looks like, drawn from the token's own custom
// property where one value serves both themes, else from each theme's value. Its CSS is
// `foundations.css`, in the workbench's top layer.
//
// Never shipped, nothing from Loupe.

import { type CSSProperties, type ReactNode, useState } from "react";
import { Button } from "../../../src/button/button.js";
import { useCopy } from "../code.js";
import { inline } from "../markdown.js";
import { curvePath } from "./curve.js";

/** What every token's row says of it. */
export type TokenInfo = {
  /** Its custom property's name, without the `--`. */
  name: string;
  /** Its doc comment in `tokens.ts`; empty where it has none. */
  description: string;
  /** Who reads it: `Button`, `Surface`. */
  usedBy: readonly string[];
  /** The other tokens of its family with the same value, in both themes where it has two. */
  sameAs: readonly string[];
};

export type TokenRow = { token: TokenInfo; cells: readonly ReactNode[] };

/** A press copies `var(--name)`, and the button says so for a moment. */
function TokenName({ name }: { name: string }) {
  const { copied, copy } = useCopy(`var(--${name})`);
  return (
    <span className="wb-tok-head">
      <button type="button" className="wb-tok-name" onClick={copy} aria-label={copied ? `Copied var(--${name})` : `Copy var(--${name})`}>
        --{name}
      </button>
      {copied && (
        <span className="wb-tok-copied" aria-hidden="true">
          Copied
        </span>
      )}
    </span>
  );
}

/** `--ink`, `--card` as code, a comma between. */
const names = (list: readonly string[]) =>
  list.map((name, index) => (
    <span key={name}>
      {index > 0 && ", "}
      <code>--{name}</code>
    </span>
  ));

export function TokenTable({ columns, rows }: { columns: readonly string[]; rows: readonly TokenRow[] }) {
  return (
    <div className="wb-tok">
      <table>
        <thead>
          <tr>
            <th scope="col">Token</th>
            {columns.map((column) => (
              <th key={column} scope="col">
                {column}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map(({ token, cells }) => (
            <tr key={token.name} data-token={token.name}>
              <th scope="row">
                <TokenName name={token.name} />
                <p className="wb-tok-about">{inline(token.description)}</p>
                <p className="wb-tok-meta">{token.usedBy.length > 0 ? `Used by ${token.usedBy.join(", ")}` : "No primitive"}</p>
                {token.sameAs.length > 0 && <p className="wb-tok-meta">Same value as {names(token.sameAs)}</p>}
              </th>
              {cells.map((cell, index) => (
                <td key={columns[index]}>{cell}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** A value as words, in mono. */
export const Value = ({ children }: { children: ReactNode }) => <span className="wb-tok-value">{children}</span>;

/** A colour of one theme: its swatch over that theme's card, its value and its ramp step. */
export function ColorSample({ value, step, under, ring }: { value: string; step: string; under: string; ring: string }) {
  return (
    <div className="wb-tok-color">
      <span className="wb-tok-swatch" style={{ background: under, boxShadow: `0 0 0 1px ${ring}` }}>
        <span style={{ background: value }} />
      </span>
      <Value>{value}</Value>
      {step && <span className="wb-tok-meta">{step}</span>}
    </div>
  );
}

/** A lift of one theme: a card on that theme's ground. */
export function ShadowSample({ value, ground, card }: { value: string; ground: string; card: string }) {
  return (
    <div className="wb-tok-color">
      <span className="wb-tok-ground" style={{ background: ground }}>
        <span style={{ background: card, boxShadow: value }} />
      </span>
      <Value>{value}</Value>
    </div>
  );
}

/**
 * A dot that crosses its track once at each press of Play, for `duration` on `easing`, both as
 * CSS values. Under reduced motion it fades out and in at the far end instead (`foundations.css`).
 */
export function Motion({ name, duration, easing }: { name: string; duration: string; easing: string }) {
  const [runs, setRuns] = useState(0);
  return (
    <div className="wb-tok-motion">
      <Button size="md" aria-label={`Play ${name}`} onClick={() => setRuns((count) => count + 1)}>
        Play
      </Button>
      <span className="wb-tok-track" style={{ "--wb-duration": duration, "--wb-easing": easing } as CSSProperties} aria-hidden="true">
        {/* A new dot at each press, so its run starts again. */}
        <span key={runs} className="wb-tok-dot" data-run={runs > 0 ? "" : undefined} />
      </span>
    </div>
  );
}

/** An easing as a curve, time across; nothing for a form `curvePath` doesn't draw. */
export function Curve({ easing }: { easing: string }) {
  const path = curvePath(easing);
  if (!path) return null;
  return (
    <svg className="wb-tok-curve" viewBox="-4 -16 108 124" aria-hidden="true" focusable="false">
      <path className="wb-tok-curve-axes" d="M 0 0 V 100 H 100" />
      <path className="wb-tok-curve-end" d="M 0 0 H 100" />
      <path className="wb-tok-curve-line" d={path} />
    </svg>
  );
}
