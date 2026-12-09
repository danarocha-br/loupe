import { Button, Chip, ChipGroup, CloseIcon, EyeIcon, PointerBoxIcon, PointerIcon, Toggle, Tooltip } from "../../src/index.js";
import { Example, playground, Variant, Variants } from "../shell/doc.js";

const SHORT = "Hide the panel";
const LONG = "Hide marks: take the outlines off the page, to judge the change as it will ship. The selection stays.";

type PlaygroundProps = { words: string; names: boolean };

/** A Tooltip round a glyph tool, whose words and naming the reader presses. Hover the tool, or Tab to it, to open it. */
export const TOOLTIP_PLAYGROUND = playground<PlaygroundProps>({
  name: "Tooltip",
  controls: [
    { prop: "words", values: [SHORT, "Close"], default: SHORT, required: true },
    { prop: "names", values: [false, true], default: false },
  ],
  render: ({ words, names }) => (
    <Tooltip words={words} names={names}>
      <Button look="tool" iconOnly>
        <CloseIcon size={18} />
        {names ? null : <span className="sr-only">Hide panel</span>}
      </Button>
    </Tooltip>
  ),
  children: ({ names }) => (names ? "<Button look=\"tool\" iconOnly><CloseIcon /></Button>" : "<Button look=\"tool\" iconOnly><CloseIcon /><span className=\"sr-only\">Hide panel</span></Button>"),
});

/** Tooltip's examples: on glyph tools, open as it is drawn, a long description, and words that name. */
export const TOOLTIP_EXAMPLES = [
  <Example key="on-glyph-tools" title="On glyph tools" note="Hover a tool, or Tab to it: its words show over it, one tooltip at a time. A Button, a Toggle, a Chip or a plain button takes one, as the one child. Give the control no `title`.">
    <Variants>
      <Variant label="<Chip> in a bare ChipGroup">
        <ChipGroup look="bare" label="Tool" value="one" onChoose={() => {}}>
          <Tooltip words="Pick one item">
            <Chip value="one">
              <PointerIcon size={18} />
              <span className="sr-only">Pick one</span>
            </Chip>
          </Tooltip>
          <Tooltip words="Pick by drawing a box">
            <Chip value="box">
              <PointerBoxIcon size={18} />
              <span className="sr-only">Pick by box</span>
            </Chip>
          </Tooltip>
        </ChipGroup>
      </Variant>
      <Variant label={'<Button look="tool" iconOnly>'}>
        <Tooltip words="Hide the panel">
          <Button look="tool" iconOnly>
            <CloseIcon size={18} />
            <span className="sr-only">Hide panel</span>
          </Button>
        </Tooltip>
      </Variant>
    </Variants>
  </Example>,
  <Example key="open" title="Open" note="Closed by default. `defaultOpen` draws it open from the first draw, as here: 6px over its control on the inverse slab, flipping below it where there's no room above.">
    <div className="wb-tooltip-room">
      <Tooltip words="Hide the panel" defaultOpen>
        <Button look="tool" iconOnly>
          <CloseIcon size={18} />
          <span className="sr-only">Hide panel</span>
        </Button>
      </Tooltip>
    </div>
  </Example>,
  <Example key="long-words" title="Long words" note="A longer description wraps at 240px, never wider than the window less 8px a side.">
    <div className="wb-tooltip-room">
      <Tooltip words={LONG} defaultOpen>
        <Toggle look="tool" iconOnly pressed={false} onPressedChange={() => {}}>
          <EyeIcon size={18} />
          <span className="sr-only">Hide marks</span>
        </Toggle>
      </Tooltip>
    </div>
  </Example>,
  <Example key="names" title="Words that name" note="Not by default: the words describe a control that keeps its own name. With `names`, a control with no name of its own, only a glyph, takes the words as its name.">
    <Variants>
      <Variant label="names={false}">
        <Tooltip words="Hide the panel">
          <Button look="tool" iconOnly>
            <CloseIcon size={14} />
            <span className="sr-only">Hide panel</span>
          </Button>
        </Tooltip>
      </Variant>
      <Variant label="names">
        <Tooltip words="Close" names>
          <Button look="tool" iconOnly>
            <CloseIcon size={14} />
          </Button>
        </Tooltip>
      </Variant>
    </Variants>
  </Example>,
];
