import { useState } from "react";
import { Badge, Button, Card, CardHead, Chip, ChipGroup, Dot, HalfCircleIcon, ResetIcon, ResizeIcon, Row, RowAction, RowLine, RowMeta, RowName, RowValue, Switch, Tag, ToggleIcon, WarningIcon } from "../../src/index.js";
import { Frame, States } from "../shell/frame.js";

const SIZES = ["sm", "md", "lg"];

/** Card's three looks, each with the rows it is made for: divided, list and plain. */
export function CardStates() {
  const [open, setOpen] = useState(true);
  return (
    <States>
      <Frame title="Divided: parts on hairlines, inset rows on an 18px glyph column">
        <Card look="divided">
          <Row glyph={<ResizeIcon size={18} />}>
            <RowLine>
              <Badge n={2} label="Change 2" />
              <RowName>size</RowName>
              <RowAction>
                <Button>
                  <ResetIcon size={14} />
                  Reset
                </Button>
              </RowAction>
            </RowLine>
            <ChipGroup label="Size" value="md" onChoose={() => {}}>
              {SIZES.map((size) => (
                <Chip key={size} value={size}>
                  {size}
                </Chip>
              ))}
            </ChipGroup>
          </Row>
          <Row glyph={<HalfCircleIcon size={18} />}>
            <RowLine>
              <RowName>accessibilityLabelWhenCollapsed</RowName>
              <RowValue>"ghost"</RowValue>
            </RowLine>
          </Row>
          <Row glyph={<ToggleIcon size={18} />}>
            <RowLine>
              <RowName>open</RowName>
              <Tag>State prop</Tag>
              <RowAction>
                <Switch label="open" checked={open} onCheckedChange={setOpen} />
              </RowAction>
            </RowLine>
          </Row>
          <Row glyph={<WarningIcon size={18} />} role="note">
            <div className="wb-note-text">
              <h3>Rendered on the server</h3>
              <p>Its props can't change here. A note is a Row, not a card on a card.</p>
            </div>
          </Row>
          <div className="wb-pairs">
            <Row look="pair">
              <RowLine>
                <RowName>aria-label</RowName>
                <RowValue>"More actions"</RowValue>
              </RowLine>
            </Row>
            <Row look="pair">
              <RowLine>
                <RowName>onSelect</RowName>
                <RowValue>ƒ handleSelect</RowValue>
              </RowLine>
            </Row>
          </div>
        </Card>
      </Frame>
      <Frame title="List, with item rows: edge to edge on their hairline, the text 14px in">
        <Card look="list">
          <CardHead>
            <h3>Appears on interaction</h3>
            <span className="wb-note">Not on screen yet</span>
          </CardHead>
          <ul className="wb-list">
            <Row as="li" look="item">
              Dialog
              <span className="wb-note">A line under the name, 2px apart.</span>
            </Row>
            <Row as="li" look="item">
              Tooltip
              <span className="wb-note">A line under the name, 2px apart.</span>
            </Row>
          </ul>
        </Card>
      </Frame>
      <Frame title="Plain, with ruled rows: a name in mono, a value, an action">
        <Card>
          <CardHead>
            <h3>Feature flags</h3>
            <span className="wb-note">2 declared · 1 previewing</span>
          </CardHead>
          <Row look="ruled">
            <RowLine>
              <Dot tone="changed" small />
              <RowName>showBetaFeature</RowName>
              <RowAction>
                <Button>
                  <ResetIcon size={14} />
                  Clear
                </Button>
              </RowAction>
            </RowLine>
            <p className="wb-note">Previewing On</p>
          </Row>
          <ul className="wb-list">
            <Row as="li" look="ruled">
              <RowLine>
                <span>Button, ButtonGroup, ButtonGroupSeparator</span>
                <RowMeta title="ui/button.tsx">ui/button.tsx</RowMeta>
              </RowLine>
            </Row>
          </ul>
        </Card>
      </Frame>
      <Frame title="Plain, a head alone">
        <Card>
          <CardHead>
            <h3>A card</h3>
            <span className="wb-note">3</span>
          </CardHead>
        </Card>
      </Frame>
    </States>
  );
}
