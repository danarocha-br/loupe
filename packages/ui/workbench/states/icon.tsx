import type { ComponentType, ReactNode } from "react";
import * as system from "../../src/index.js";
import type { ChevronDirection, IconProps, IconSize } from "../../src/index.js";
import { Frame, States } from "../shell/frame.js";

/** The glyphs outside the rule, each until its slice: the wordmark (3.2) and the tree's elbow (3.17). */
const OUTSIDE = ["Wordmark", "ElbowIcon"];

/** Every glyph on the rule, by its name: `ResetIcon`, `ChevronIcon`. */
const GLYPHS: [string, ComponentType<IconProps>][] = Object.entries(system)
  .filter(([name]) => /Icon$/.test(name) && !OUTSIDE.includes(name))
  .map(([name, icon]): [string, ComponentType<IconProps>] => [name, icon as ComponentType<IconProps>])
  .sort(([a], [b]) => a.localeCompare(b));

const STEPS: IconSize[] = [12, 14, 16, 18];
const DIRECTIONS: ChevronDirection[] = ["right", "down", "left", "up"];

function Swatch({ name, children }: { name: string; children: ReactNode }) {
  return (
    <figure className="wb-icon">
      <span className="wb-icon-glyph">{children}</span>
      <figcaption>{name}</figcaption>
    </figure>
  );
}

/** Every glyph at each step, in ink and in muted; the chevron's four directions; the two outside the rule. */
export function IconStates() {
  return (
    <States>
      {STEPS.map((size) => (
        <Frame key={size} title={`At ${size}: every glyph, in the ink it sits in`}>
          <div className="wb-icons">
            {GLYPHS.map(([name, Glyph]) => (
              <Swatch key={name} name={name}>
                <Glyph size={size} />
              </Swatch>
            ))}
          </div>
        </Frame>
      ))}
      <Frame title="ChevronIcon's directions, at 14">
        <div className="wb-icons">
          {DIRECTIONS.map((direction) => (
            <Swatch key={direction} name={direction}>
              <system.ChevronIcon size={14} direction={direction} />
            </Swatch>
          ))}
        </div>
      </Frame>
      <Frame title="In muted, at 18: each takes the colour it sits in">
        <div className="wb-icons wb-muted">
          {GLYPHS.slice(0, 8).map(([name, Glyph]) => (
            <Swatch key={name} name={name}>
              <Glyph size={18} />
            </Swatch>
          ))}
        </div>
      </Frame>
      <Frame title="Outside the rule, until their slices: the wordmark and the tree's elbow">
        <div className="wb-icons">
          <Swatch name="Wordmark">
            <system.Wordmark />
          </Swatch>
          <Swatch name="ElbowIcon">
            <system.ElbowIcon />
          </Swatch>
        </div>
      </Frame>
    </States>
  );
}
