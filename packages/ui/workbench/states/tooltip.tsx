import { Button, Chip, ChipGroup, CloseIcon, EyeIcon, Toggle, Tooltip } from "../../src/index.js";
import { Frame, States } from "../shell/frame.js";

/**
 * Tooltip's states: glyph tools whose words show on hover and on keyboard focus (Tab to them);
 * one open as it is drawn, 6px over its control; a longer description, wrapping at 240px; and
 * words that name a control with no name of its own.
 */
export function TooltipStates() {
  return (
    <States>
      <Frame title="Hover or Tab to a tool: its words show over it, one at a time">
        <div className="wb-line">
          <ChipGroup look="bare" label="Size" value="sm" onChoose={() => {}}>
            <Tooltip words="Small: 28px">
              <Chip value="sm">S</Chip>
            </Tooltip>
            <Tooltip words="Large: 36px">
              <Chip value="lg">L</Chip>
            </Tooltip>
          </ChipGroup>
          <Tooltip words="Hide the panel">
            <Button look="tool" iconOnly>
              <CloseIcon size={18} />
              <span className="sr-only">Hide panel</span>
            </Button>
          </Tooltip>
        </div>
      </Frame>
      <Frame title="Open: 6px over its control, on the inverse slab">
        <div className="wb-line wb-tooltip-room">
          <Tooltip words="Hide the panel" defaultOpen>
            <Button look="tool" iconOnly>
              <CloseIcon size={18} />
              <span className="sr-only">Hide panel</span>
            </Button>
          </Tooltip>
        </div>
      </Frame>
      <Frame title="A longer description wraps at 240px">
        <div className="wb-line wb-tooltip-room">
          <Tooltip words="Hide marks: take the outlines off the page, to judge the change as it will ship. The selection stays." defaultOpen>
            <Toggle look="tool" iconOnly pressed={false} onPressedChange={() => {}}>
              <EyeIcon size={18} />
              <span className="sr-only">Hide marks</span>
            </Toggle>
          </Tooltip>
        </div>
      </Frame>
      <Frame title="Words that name a control with no name of its own">
        <div className="wb-line">
          <Tooltip words="Close" names>
            <Button look="tool" iconOnly>
              <CloseIcon size={14} />
            </Button>
          </Tooltip>
        </div>
      </Frame>
    </States>
  );
}
