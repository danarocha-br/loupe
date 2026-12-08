import { Button, type ButtonLook, type ButtonSize } from "../../src/index.js";
import { Frame, Glyph, States } from "../shell/frame.js";

const LOOKS: { look: ButtonLook; words: string }[] = [
  { look: "primary", words: "Copy with these details" },
  { look: "secondary", words: "Cancel" },
  { look: "soft", words: "Discard" },
  { look: "select", words: "Widen to All on page · 7" },
];

const SIZES: ButtonSize[] = ["md", "lg"];

/** Button's states, each drawn without a click: the five looks at `md` and `lg`, round, icon only, the tool in its 28px box, and disabled, out of the tab order or focusable. */
export function ButtonStates() {
  return (
    <States>
      {SIZES.map((size) => (
        <Frame key={size} title={size === "md" ? "md: 28px, md corners, Control words" : "lg: 36px, lg corners, Body Strong words"}>
          {LOOKS.map(({ look, words }) => (
            <div key={look} className="wb-line">
              <Button look={look} size={size}>
                {words}
              </Button>
              <Button look={look} size={size}>
                <Glyph />
                {words}
              </Button>
            </div>
          ))}
        </Frame>
      ))}
      <Frame title="Round: full corners at any width (Undo, a switch row's Reset)">
        <div className="wb-line">
          <Button round size="lg">
            Undo
          </Button>
          <Button look="primary" round size="lg">
            <Glyph />
            Copy
          </Button>
          <Button look="tool" round iconOnly title="Reset">
            <Glyph />
            <span className="sr-only">Reset</span>
          </Button>
        </div>
      </Frame>
      <Frame title="Icon only: square at its height, md and lg">
        <div className="wb-line">
          <Button iconOnly title="Reset">
            <Glyph />
            <span className="sr-only">Reset</span>
          </Button>
          <Button look="secondary" iconOnly size="lg" title="Back">
            <Glyph />
            <span className="sr-only">Back</span>
          </Button>
          <Button look="primary" iconOnly round size="lg" title="Copy">
            <Glyph />
            <span className="sr-only">Copy</span>
          </Button>
        </div>
      </Frame>
      <Frame title="Tool: a bare glyph in its 28px box at md, 36px at lg">
        <div className="wb-line">
          <Button look="tool" iconOnly title="Hide the panel">
            <Glyph />
            <span className="sr-only">Hide panel</span>
          </Button>
          <Button look="tool" iconOnly title="Reset all">
            <Glyph />
            <span className="sr-only">Reset all</span>
          </Button>
          <Button look="tool" iconOnly size="lg" title="Hide the panel">
            <Glyph />
            <span className="sr-only">Hide panel</span>
          </Button>
        </div>
      </Frame>
      <Frame title="Disabled: each look at 45%">
        <div className="wb-line">
          {LOOKS.map(({ look, words }) => (
            <Button key={look} look={look} disabled>
              {words}
            </Button>
          ))}
          <Button look="tool" iconOnly disabled title="Hide the panel">
            <Glyph />
            <span className="sr-only">Hide panel</span>
          </Button>
        </div>
      </Frame>
      <Frame title="Disabled and focusable: the same look, still a tab stop">
        <div className="wb-line">
          <Button look="tool" disabled focusableWhenDisabled>
            <Glyph />
            Clear
          </Button>
          <Button look="secondary" disabled focusableWhenDisabled>
            Try again
          </Button>
        </div>
      </Frame>
    </States>
  );
}
