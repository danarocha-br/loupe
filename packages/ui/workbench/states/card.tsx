import { type ReactNode, useState } from "react";
import { Badge, Button, Card, CardHead, type CardVariant, Chip, ChipGroup, Dot, HalfCircleIcon, ResetIcon, ResizeIcon, Row, RowAction, RowLine, RowMeta, RowName, RowValue, Switch, Tag, ToggleIcon, WarningIcon } from "../../src/index.js";
import { Example, playground } from "../shell/doc.js";

const SIZES = ["sm", "md", "lg"];

/** A Switch in a row holds its own state here, so the card's code reads as a caller's. */
function OpenSwitch() {
  const [open, setOpen] = useState(true);
  return <Switch label="open" checked={open} onCheckedChange={setOpen} />;
}

/** What each variant is made for in the Toolbar, drawn and as the code line writes it. */
const PARTS: Record<CardVariant, { node: ReactNode; code: string }> = {
  plain: {
    node: (
      <>
        <CardHead>
          <h3>Pick a component</h3>
          <span className="wb-note">2 tools</span>
        </CardHead>
        <p className="wb-note">Click one on the page to change it.</p>
      </>
    ),
    code: "<CardHead>…</CardHead><p>…</p>",
  },
  list: {
    node: (
      <>
        <CardHead>
          <h3>Appears on interaction</h3>
          <span className="wb-note">2</span>
        </CardHead>
        <ul className="wb-list">
          <Row as="li" variant="item">
            Dialog
          </Row>
          <Row as="li" variant="item">
            Tooltip
          </Row>
        </ul>
      </>
    ),
    code: '<CardHead>…</CardHead><ul><Row as="li" variant="item">…</Row></ul>',
  },
  divided: {
    node: (
      <>
        <Row glyph={<ResizeIcon size={18} />}>
          <RowLine>
            <RowName>size</RowName>
            <RowValue>"md"</RowValue>
          </RowLine>
        </Row>
        <Row glyph={<HalfCircleIcon size={18} />}>
          <RowLine>
            <RowName>variant</RowName>
            <RowValue>"ghost"</RowValue>
          </RowLine>
        </Row>
      </>
    ),
    code: "<Row glyph={<ResizeIcon size={18} />}>…</Row><Row glyph={<HalfCircleIcon size={18} />}>…</Row>",
  },
};

type PlaygroundProps = { variant: CardVariant };

/** A Card whose variant the reader presses, holding the rows that variant is made for. Its default is Card's own, so the code line is what a caller writes. */
export const CARD_PLAYGROUND = playground<PlaygroundProps>({
  name: "Card",
  controls: [{ prop: "variant", values: ["plain", "list", "divided"], default: "plain" }],
  render: ({ variant }) => (
    <div style={{ width: 320, maxWidth: "100%" }}>
      <Card variant={variant}>{PARTS[variant].node}</Card>
    </div>
  ),
  children: ({ variant }) => PARTS[variant].code,
});

/** Card's examples, one variant each with the rows it is made for, and its head. */
export const CARD_EXAMPLES = [
  <Example key="plain" title="Plain" width={360} note="The default variant is `plain`: padded 14px on top and at the sides and 12px at the foot, its parts 6px apart, for content that keeps the card's padding: the start card's tools, the status strip under the header. A card whose parts reach both edges, as a wash does, is `divided`.">
    <Card variant="plain">
      <CardHead>
        <h3>Pick a component</h3>
        <span className="wb-note">2 tools</span>
      </CardHead>
      <ChipGroup variant="bare" label="Tool" value="one" onChoose={() => {}}>
        <Chip value="one">Select one</Chip>
        <Chip value="many">Select multiple</Chip>
      </ChipGroup>
      <p className="wb-note">Click a component on the page to change it.</p>
    </Card>
  </Example>,
  <Example key="list" title="List" width={360} note={"Not the default variant. `variant=\"list\"` has no side padding, so its item rows run edge to edge on their hairlines and their hover reaches both edges, the text 14px in. Its head keeps the text's 14px and sits 4px over the first row: the change list, Appears on interaction."}>
    <Card variant="list">
      <CardHead>
        <h3>Appears on interaction</h3>
        <span className="wb-note">Not on screen yet</span>
      </CardHead>
      <ul className="wb-list">
        <Row as="li" variant="item">
          Dialog
          <span className="wb-note">A line under the name, 2px apart.</span>
        </Row>
        <Row as="li" variant="item">
          Tooltip
          <span className="wb-note">A line under the name, 2px apart.</span>
        </Row>
      </ul>
    </Card>
  </Example>,
  <Example key="divided" title="Divided" width={360} note={"Not the default variant. `variant=\"divided\"` has no padding: its parts are flush, each after the first on a hairline, and each pads itself, as an inset Row does on its 18px glyph column. The Inspector; a note in it is a Row, never a card on a card."}>
    <Card variant="divided">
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
            <OpenSwitch />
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
        <Row variant="pair">
          <RowLine>
            <RowName>aria-label</RowName>
            <RowValue>"More actions"</RowValue>
          </RowLine>
        </Row>
        <Row variant="pair">
          <RowLine>
            <RowName>onSelect</RowName>
            <RowValue>ƒ handleSelect</RowValue>
          </RowLine>
        </Row>
      </div>
    </Card>
  </Example>,
  <Example key="head" title="Head" width={360} note="No head by default. `CardHead` lays out the view's own heading at the left and what counts it at the right, on one baseline, 12px apart at least; the card adds no heading of its own.">
    <Card>
      <CardHead>
        <h3>A card</h3>
        <span className="wb-note">3</span>
      </CardHead>
    </Card>
  </Example>,
];
